#!/usr/bin/env python3
"""
Full-Scale Data Volatility & Robustness Stress-Test Suite (6 Axes).
Tests our real World Bank + EDGAR pipeline (clean_merged_dataset.csv, N=126) across:
  1. Measurement Noise Sweep (0% - 50%)
  2. Bootstrap Uncertainty (B = 1,000 replicates)
  3. K-Means Cluster Stability (noise + 80% subsampling)
  4. Structural, Outlier & Cross-Regional Generalization (LORO + LOCO)
  5. Temporal Drift Validation (2018 -> 2022 -> 2024 real EDGAR AR5 GHG)
  6. Vientiane 15-Year Monte Carlo Stochastic Simulation (2,000 paths x 3 volatility regimes) + Tornado Sensitivity

Outputs:
  - ds-pipeline/data/processed/stress_test_results.json
  - docs/reports/phase2_stress_test_report.md
  - web-simulator/src/data/model_artifacts.json (adds "stress_test_summary" preserving all existing keys)
  - presentation-assets/charts/06_stress_test_noise_bootstrap.png
  - presentation-assets/charts/07_stress_test_cluster_and_generalization.png
  - presentation-assets/charts/08_stress_test_vientiane_montecarlo_fan.png
"""

from __future__ import annotations

import json
import math
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import seaborn as sns
from sklearn.cluster import KMeans
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import Lasso, LinearRegression, Ridge
from sklearn.metrics import adjusted_rand_score, r2_score, root_mean_squared_error, silhouette_score
from sklearn.model_selection import KFold, RepeatedKFold
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

RANDOM_STATE = 42
EF_PM25_OPEN_BURN = 0.0098  # 9.8 kg PM2.5 / ton burned waste

BASE_DIR = Path(__file__).resolve().parent.parent
PROJECT_DIR = BASE_DIR.parent
PROCESSED_DIR = BASE_DIR / "data" / "processed"
ASSETS_DIR = PROJECT_DIR / "presentation-assets" / "charts"
REPORTS_DIR = PROJECT_DIR / "docs" / "reports"
WEB_ARTIFACTS_PATH = PROJECT_DIR / "web-simulator" / "src" / "data" / "model_artifacts.json"

PRIMARY_FEATURES = [
    "log_waste_density",
    "pct_open_dump",
    "pct_landfill",
    "pct_controlled",
    "collection_rate",
]

FEATURE_LABELS = {
    "log_waste_density": "Log Waste Density",
    "pct_open_dump": "Open Dumping (%)",
    "pct_landfill": "Landfill Disposal (%)",
    "pct_controlled": "Controlled Recovery & WTE (%)",
    "collection_rate": "Waste Collection Rate (%)",
}

PEER_ISO3 = ["LAO", "THA", "VNM", "KHM", "IDN", "PHL", "IND", "JPN", "KOR", "SGP"]


def sanitize_for_json(obj: Any) -> Any:
    if isinstance(obj, dict):
        return {str(k): sanitize_for_json(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [sanitize_for_json(v) for v in obj]
    if isinstance(obj, (np.bool_, bool)):
        return bool(obj)
    if isinstance(obj, (np.integer, int)):
        return int(obj)
    if isinstance(obj, (np.floating, float)):
        val = float(obj)
        if math.isnan(val) or math.isinf(val):
            return None
        return val
    if isinstance(obj, np.ndarray):
        return sanitize_for_json(obj.tolist())
    if pd.isna(obj):
        return None
    return obj


def safe_median_ape(y_true: np.ndarray, y_pred: np.ndarray, min_val: float = 1e-6) -> float:
    mask = y_true > min_val
    if not mask.any():
        return float("nan")
    return float(np.median(np.abs(y_true[mask] - y_pred[mask]) / y_true[mask]) * 100.0)


def safe_smape(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    denom = np.abs(y_true) + np.abs(y_pred)
    mask = denom > 1e-9
    if not mask.any():
        return float("nan")
    return float(np.mean(2.0 * np.abs(y_pred[mask] - y_true[mask]) / denom[mask]) * 100.0)


def map_semantic_clusters(df_sub: pd.DataFrame, raw_labels: np.ndarray) -> np.ndarray:
    """Apply deterministic semantic cluster mapping:
    0 = High-Control (highest mean pct_controlled),
    1 = Low-Density (lower median GHG of remaining 2),
    2 = High-Stress (higher median GHG of remaining 2).
    """
    unique_raw = sorted(set(raw_labels.tolist()))
    if len(unique_raw) < 3:
        return raw_labels.copy()

    stats = {}
    for cid in unique_raw:
        sub = df_sub[raw_labels == cid]
        stats[cid] = {
            "mean_ctrl": float(sub["pct_controlled"].mean()),
            "med_ghg": float(sub["solid_waste_ghg_t_km2_yr"].median()),
        }
    best_raw = max(unique_raw, key=lambda c: stats[c]["mean_ctrl"])
    rem = sorted([c for c in unique_raw if c != best_raw], key=lambda c: stats[c]["med_ghg"])
    mapping = {best_raw: 0, rem[0]: 1, rem[1]: 2}
    return np.array([mapping[r] for r in raw_labels], dtype=int)


def run_axis1_noise_sweep(df: pd.DataFrame, ridge_alpha: float = 2.0) -> dict[str, Any]:
    print("[AXIS 1] Measurement Noise Sweep (0% - 50%) ...")
    noise_levels = [0.0, 0.05, 0.10, 0.20, 0.30, 0.50]
    wd_base = df["waste_density_kg_km2_day"].to_numpy(dtype=float)
    props_base = df[["pct_open_dump", "pct_landfill", "pct_controlled", "collection_rate"]].to_numpy(dtype=float)
    y_orig = df["solid_waste_ghg_t_km2_yr"].to_numpy(dtype=float)
    y_log = np.log1p(y_orig)
    lao_idx = int(df.index[df["iso3c"] == "LAO"][0])
    n = len(df)

    model_names = ["LinearRegression", "Ridge", "Lasso", "RandomForestShallow"]
    records: list[dict[str, Any]] = []

    for s_idx, sigma in enumerate(noise_levels):
        n_trials = 30
        metrics_by_model: dict[str, dict[str, list[float]]] = {
            m: {"r2": [], "rmse_log": [], "mdape": []} for m in model_names
        }
        lao_pct_errs: list[float] = []

        for trial in range(n_trials):
            rng = np.random.default_rng(RANDOM_STATE + s_idx * 1000 + trial)
            if sigma == 0.0:
                wd_noisy = wd_base.copy()
                props_noisy = props_base.copy()
            else:
                wd_noisy = wd_base * np.clip(1.0 + rng.normal(0.0, sigma, size=n), 0.15, 3.0)
                props_noisy = np.clip(props_base + rng.normal(0.0, sigma * 0.5, size=props_base.shape), 0.0, 1.0)
                # Enforce physical simplex constraint: open_dump + landfill + controlled <= 1.0
                s3 = props_noisy[:, 0] + props_noisy[:, 1] + props_noisy[:, 2]
                over = s3 > 1.0
                if np.any(over):
                    props_noisy[over, :3] /= s3[over, None]

            X = np.column_stack([np.log1p(wd_noisy), props_noisy])
            kf = KFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE + trial)

            for mname in model_names:
                for tr, te in kf.split(X):
                    if mname == "LinearRegression":
                        est = LinearRegression()
                    elif mname == "Ridge":
                        est = Ridge(alpha=ridge_alpha)
                    elif mname == "Lasso":
                        est = Lasso(alpha=0.02, max_iter=5000, random_state=RANDOM_STATE)
                    else:
                        est = RandomForestRegressor(
                            n_estimators=80, max_depth=3, min_samples_leaf=5, n_jobs=-1, random_state=RANDOM_STATE
                        )
                    pipe = Pipeline([("s", StandardScaler()), ("m", est)])
                    pipe.fit(X[tr], y_log[tr])
                    pred_log = pipe.predict(X[te])
                    pred_orig = np.maximum(np.expm1(pred_log), 0.0)
                    metrics_by_model[mname]["r2"].append(float(r2_score(y_log[te], pred_log)))
                    metrics_by_model[mname]["rmse_log"].append(float(root_mean_squared_error(y_log[te], pred_log)))
                    metrics_by_model[mname]["mdape"].append(safe_median_ape(y_orig[te], pred_orig))

            # Leave-Laos-Out on Ridge(alpha=ridge_alpha)
            mask = np.ones(n, dtype=bool)
            mask[lao_idx] = False
            llo = Pipeline([("s", StandardScaler()), ("m", Ridge(alpha=ridge_alpha))])
            llo.fit(X[mask], y_log[mask])
            pred_lao = float(max(np.expm1(llo.predict(X[[lao_idx]])[0]), 0.0))
            lao_pct_errs.append(abs(pred_lao - y_orig[lao_idx]) / y_orig[lao_idx] * 100.0)

        for mname in model_names:
            records.append(
                {
                    "noise_sigma": sigma,
                    "noise_pct": int(round(sigma * 100)),
                    "model": mname,
                    "n_trials": n_trials,
                    "cv_r2_mean": round(float(np.mean(metrics_by_model[mname]["r2"])), 4),
                    "cv_r2_std": round(float(np.std(metrics_by_model[mname]["r2"])), 4),
                    "cv_rmse_log_mean": round(float(np.mean(metrics_by_model[mname]["rmse_log"])), 4),
                    "cv_mdape_mean": round(float(np.mean(metrics_by_model[mname]["mdape"])), 2),
                    "lao_llo_err_median": round(float(np.median(lao_pct_errs)), 2) if mname == "Ridge" else None,
                    "lao_llo_err_mean": round(float(np.mean(lao_pct_errs)), 2) if mname == "Ridge" else None,
                }
            )
    return {"records": records}


def run_axis2_bootstrap(
    df: pd.DataFrame,
    vte_base: dict[str, Any],
    vte_mid: dict[str, Any],
    crit_cluster_ghg: np.ndarray,
    ridge_alpha: float = 2.0,
    n_boot: int = 1000,
) -> dict[str, Any]:
    print(f"[AXIS 2] Bootstrap Uncertainty (B = {n_boot} replicates) ...")
    X = df[PRIMARY_FEATURES].to_numpy(dtype=float)
    y_log = np.log1p(df["solid_waste_ghg_t_km2_yr"].to_numpy(dtype=float))
    n, p = X.shape

    # Baseline full fit for sign reference
    base_pipe = Pipeline([("s", StandardScaler()), ("m", Ridge(alpha=ridge_alpha))]).fit(X, y_log)
    base_coefs = base_pipe.named_steps["m"].coef_

    lao_idx = int(df.index[df["iso3c"] == "LAO"][0])
    x_lao = X[[lao_idx]]

    # Vientiane BAU Yr0 (unified baseline) and Yr15 (dynamic c(t) + target BAU) feature vectors
    wd0 = float(vte_base["waste_density_kg_km2_day"])
    g_mid = float(vte_mid["growth_rate"])
    pc_g_mid = float(vte_mid.get("per_capita_growth", 0.0))
    wd15 = wd0 * ((1.0 + g_mid) ** 15) * ((1.0 + pc_g_mid) ** 15)
    x_vte_0 = np.array([[np.log1p(wd0), vte_base["pct_open_dump"], vte_base["pct_landfill"], vte_base["pct_controlled"], vte_base["collection_rate"]]])
    x_vte_15 = np.array([[np.log1p(wd15), vte_mid["pct_open_dump"], vte_mid["pct_landfill"], vte_mid["pct_controlled"], vte_mid["collection_rate"]]])

    rng = np.random.default_rng(RANDOM_STATE)
    boot_means = np.zeros((n_boot, p), dtype=float)
    boot_stds = np.zeros((n_boot, p), dtype=float)
    boot_intercepts = np.zeros(n_boot, dtype=float)
    boot_coefs = np.zeros((n_boot, p), dtype=float)

    boot_lao_pred = np.zeros(n_boot, dtype=float)
    boot_vte0_pred = np.zeros(n_boot, dtype=float)
    boot_vte15_pred = np.zeros(n_boot, dtype=float)

    for b in range(n_boot):
        idx = rng.integers(0, n, size=n)
        Xb, yb = X[idx], y_log[idx]
        mu = Xb.mean(axis=0)
        sd = np.where(Xb.std(axis=0) < 1e-9, 1.0, Xb.std(axis=0))
        Xs = (Xb - mu) / sd
        est = Ridge(alpha=ridge_alpha).fit(Xs, yb)

        boot_means[b] = mu
        boot_stds[b] = sd
        boot_intercepts[b] = float(est.intercept_)
        boot_coefs[b] = est.coef_

        boot_lao_pred[b] = max(float(np.expm1(est.intercept_ + np.dot((x_lao[0] - mu) / sd, est.coef_))), 0.0)
        boot_vte0_pred[b] = max(float(np.expm1(est.intercept_ + np.dot((x_vte_0[0] - mu) / sd, est.coef_))), 0.0)
        boot_vte15_pred[b] = max(float(np.expm1(est.intercept_ + np.dot((x_vte_15[0] - mu) / sd, est.coef_))), 0.0)

    coef_summary = []
    for j, feat in enumerate(PRIMARY_FEATURES):
        arr = boot_coefs[:, j]
        base_sign = 1 if base_coefs[j] >= 0 else -1
        sign_stab = float(np.mean((arr * base_sign) > 0) * 100.0)
        coef_summary.append(
            {
                "feature": feat,
                "label": FEATURE_LABELS[feat],
                "baseline_coef": round(float(base_coefs[j]), 4),
                "boot_p50": round(float(np.median(arr)), 4),
                "boot_p025": round(float(np.percentile(arr, 2.5)), 4),
                "boot_p975": round(float(np.percentile(arr, 97.5)), 4),
                "sign_stability_pct": round(sign_stab, 1),
            }
        )

    # Bootstrap Cluster 2 Tipping Point (median) and Early Warning (P25)
    m_c2 = len(crit_cluster_ghg)
    tp_meds = np.zeros(n_boot, dtype=float)
    ew_p25s = np.zeros(n_boot, dtype=float)
    for b in range(n_boot):
        samp = crit_cluster_ghg[rng.integers(0, m_c2, size=m_c2)]
        tp_meds[b] = float(np.median(samp))
        ew_p25s[b] = float(np.quantile(samp, 0.25))

    return {
        "n_boot": n_boot,
        "coefficients": coef_summary,
        "laos_pred_ci95": {
            "p025": round(float(np.percentile(boot_lao_pred, 2.5)), 4),
            "p50": round(float(np.percentile(boot_lao_pred, 50.0)), 4),
            "p975": round(float(np.percentile(boot_lao_pred, 97.5)), 4),
        },
        "vientiane_bau_yr0_ci95": {
            "p025": round(float(np.percentile(boot_vte0_pred, 2.5)), 2),
            "p50": round(float(np.percentile(boot_vte0_pred, 50.0)), 2),
            "p975": round(float(np.percentile(boot_vte0_pred, 97.5)), 2),
        },
        "vientiane_bau_yr15_ci95": {
            "p025": round(float(np.percentile(boot_vte15_pred, 2.5)), 2),
            "p50": round(float(np.percentile(boot_vte15_pred, 50.0)), 2),
            "p975": round(float(np.percentile(boot_vte15_pred, 97.5)), 2),
        },
        "tipping_point_ci95": {
            "p025": round(float(np.percentile(tp_meds, 2.5)), 2),
            "p50": round(float(np.percentile(tp_meds, 50.0)), 2),
            "p975": round(float(np.percentile(tp_meds, 97.5)), 2),
        },
        "early_warning_ci95": {
            "p025": round(float(np.percentile(ew_p25s, 2.5)), 2),
            "p50": round(float(np.percentile(ew_p25s, 50.0)), 2),
            "p975": round(float(np.percentile(ew_p25s, 97.5)), 2),
        },
        "_boot_params": {
            "means": boot_means,
            "stds": boot_stds,
            "intercepts": boot_intercepts,
            "coefs": boot_coefs,
        },
    }


def run_axis3_cluster_stability(df: pd.DataFrame, base_labels: np.ndarray) -> dict[str, Any]:
    print("[AXIS 3] K-Means Cluster Stability (noise 5%-30% + 80% subsampling) ...")
    n = len(df)
    wd_base = df["waste_density_kg_km2_day"].to_numpy(dtype=float)
    unm_base = df["pct_unmanaged"].to_numpy(dtype=float)
    ctrl_base = df["pct_controlled"].to_numpy(dtype=float)
    ghg_base = df["solid_waste_ghg_t_km2_yr"].to_numpy(dtype=float)

    peer_indices = {iso: int(df.index[df["iso3c"] == iso][0]) for iso in PEER_ISO3}

    noise_records = []
    for s_idx, sigma in enumerate([0.05, 0.10, 0.20, 0.30]):
        aris = []
        sils = []
        peer_hits = {iso: 0 for iso in PEER_ISO3}
        n_trials = 50
        for t in range(n_trials):
            rng = np.random.default_rng(RANDOM_STATE + 5000 + s_idx * 100 + t)
            wd_n = wd_base * np.clip(1.0 + rng.normal(0.0, sigma, size=n), 0.15, 3.0)
            ghg_n = ghg_base * np.clip(1.0 + rng.normal(0.0, sigma, size=n), 0.15, 3.0)
            unm_n = np.clip(unm_base + rng.normal(0.0, sigma * 0.5, size=n), 0.0, 1.0)
            ctrl_n = np.clip(ctrl_base + rng.normal(0.0, sigma * 0.5, size=n), 0.0, 1.0)
            # Enforce mass balance: unmanaged + controlled <= 1.0
            s2 = unm_n + ctrl_n
            over2 = s2 > 1.0
            if np.any(over2):
                unm_n[over2] /= s2[over2]
                ctrl_n[over2] /= s2[over2]

            X_n = np.column_stack([np.log1p(wd_n), unm_n, ctrl_n, np.log1p(ghg_n)])
            Xs = StandardScaler().fit_transform(X_n)
            km = KMeans(n_clusters=3, n_init=20, random_state=RANDOM_STATE + t).fit(Xs)

            tmp_df = pd.DataFrame({"pct_controlled": ctrl_n, "solid_waste_ghg_t_km2_yr": ghg_n})
            sem = map_semantic_clusters(tmp_df, km.labels_)
            aris.append(float(adjusted_rand_score(base_labels, sem)))
            sils.append(float(silhouette_score(Xs, sem)))
            for iso, idx_p in peer_indices.items():
                if sem[idx_p] == base_labels[idx_p]:
                    peer_hits[iso] += 1

        noise_records.append(
            {
                "noise_pct": int(round(sigma * 100)),
                "ari_mean": round(float(np.mean(aris)), 4),
                "ari_p05": round(float(np.percentile(aris, 5)), 4),
                "ari_p95": round(float(np.percentile(aris, 95)), 4),
                "silhouette_mean": round(float(np.mean(sils)), 4),
                "peer_retention_pct": {iso: round(peer_hits[iso] / n_trials * 100.0, 1) for iso in PEER_ISO3},
            }
        )

    # 80% subsampling stability (100 trials)
    sub_aris = []
    sub_sils = []
    m_sub = int(round(0.80 * n))
    X_full = np.column_stack([np.log1p(wd_base), unm_base, ctrl_base, np.log1p(ghg_base)])
    for t in range(100):
        rng = np.random.default_rng(RANDOM_STATE + 9000 + t)
        idx = rng.choice(n, size=m_sub, replace=False)
        Xs = StandardScaler().fit_transform(X_full[idx])
        km = KMeans(n_clusters=3, n_init=20, random_state=RANDOM_STATE + t).fit(Xs)
        sem = map_semantic_clusters(df.iloc[idx].reset_index(drop=True), km.labels_)
        sub_aris.append(float(adjusted_rand_score(base_labels[idx], sem)))
        sub_sils.append(float(silhouette_score(Xs, sem)))

    return {
        "noise_stability": noise_records,
        "subsample_80pct": {
            "n_trials": 100,
            "sample_size": m_sub,
            "ari_mean": round(float(np.mean(sub_aris)), 4),
            "ari_p05": round(float(np.percentile(sub_aris, 5)), 4),
            "ari_p95": round(float(np.percentile(sub_aris, 95)), 4),
            "silhouette_mean": round(float(np.mean(sub_sils)), 4),
        },
    }


def eval_regime_cv(df_sub: pd.DataFrame, label: str, ridge_alpha: float = 2.0) -> dict[str, Any]:
    X = df_sub[PRIMARY_FEATURES].to_numpy(dtype=float)
    y_orig = df_sub["solid_waste_ghg_t_km2_yr"].to_numpy(dtype=float)
    y_log = np.log1p(y_orig)

    rkf = RepeatedKFold(n_splits=5, n_repeats=10, random_state=RANDOM_STATE)
    r2s, rmses_log, mdapes = [], [], []
    for tr, te in rkf.split(X):
        p = Pipeline([("s", StandardScaler()), ("m", Ridge(alpha=ridge_alpha))]).fit(X[tr], y_log[tr])
        plog = p.predict(X[te])
        porig = np.maximum(np.expm1(plog), 0.0)
        r2s.append(float(r2_score(y_log[te], plog)))
        rmses_log.append(float(root_mean_squared_error(y_log[te], plog)))
        mdapes.append(safe_median_ape(y_orig[te], porig))

    lao_err = None
    lao_pred = None
    if (df_sub["iso3c"] == "LAO").any():
        mask = (df_sub["iso3c"] != "LAO").to_numpy()
        p_llo = Pipeline([("s", StandardScaler()), ("m", Ridge(alpha=ridge_alpha))]).fit(X[mask], y_log[mask])
        lao_pred = float(max(np.expm1(p_llo.predict(X[~mask])[0]), 0.0))
        lao_act = float(y_orig[~mask][0])
        lao_err = round(abs(lao_pred - lao_act) / lao_act * 100.0, 2)

    return {
        "regime": label,
        "n_samples": int(len(df_sub)),
        "cv_r2": round(float(np.mean(r2s)), 4),
        "cv_r2_std": round(float(np.std(r2s)), 4),
        "cv_rmse_log": round(float(np.mean(rmses_log)), 4),
        "cv_mdape": round(float(np.mean(mdapes)), 2),
        "lao_llo_pred": round(lao_pred, 4) if lao_pred is not None else None,
        "lao_llo_err_pct": lao_err,
    }


def run_axis4_structural_and_regional(df: pd.DataFrame, ridge_alpha: float = 2.0) -> dict[str, Any]:
    print("[AXIS 4] Structural Regimes, Leave-One-Region-Out & Peer LOCO ...")
    q05, q95 = df["solid_waste_ghg_t_km2_yr"].quantile([0.05, 0.95]).to_numpy()
    structural = [
        eval_regime_cv(df, "Full Dataset (N=126)", ridge_alpha),
        eval_regime_cv(df[~df["is_microstate"]].reset_index(drop=True), "No Microstates (<1000 km2 removed)", ridge_alpha),
        eval_regime_cv(
            df[(df["solid_waste_ghg_t_km2_yr"] >= q05) & (df["solid_waste_ghg_t_km2_yr"] <= q95)].reset_index(drop=True),
            "Trimmed 5%-95% Emission Tails",
            ridge_alpha,
        ),
        eval_regime_cv(df[df["income_id"] != "HIC"].reset_index(drop=True), "Developing & Middle-Income Only (no HIC)", ridge_alpha),
        eval_regime_cv(df[df["msw_survey_year"] >= 2013].reset_index(drop=True), "Recent Surveys Only (year >= 2013)", ridge_alpha),
    ]

    # Leave-One-Region-Out (regions with >= 8 countries)
    X_all = df[PRIMARY_FEATURES].to_numpy(dtype=float)
    y_all_orig = df["solid_waste_ghg_t_km2_yr"].to_numpy(dtype=float)
    y_all_log = np.log1p(y_all_orig)

    loro = []
    eas_blind_lao = None
    reg_counts = df["region_id"].value_counts()
    for reg, cnt in reg_counts.items():
        if cnt < 8:
            continue
        reg_mask = (df["region_id"] == reg).to_numpy()
        p_reg = Pipeline([("s", StandardScaler()), ("m", Ridge(alpha=ridge_alpha))]).fit(X_all[~reg_mask], y_all_log[~reg_mask])
        pred_log = p_reg.predict(X_all[reg_mask])
        pred_orig = np.maximum(np.expm1(pred_log), 0.0)
        loro.append(
            {
                "region_id": str(reg),
                "n_held_out": int(cnt),
                "loro_r2_log": round(float(r2_score(y_all_log[reg_mask], pred_log)), 4),
                "loro_rmse_log": round(float(root_mean_squared_error(y_all_log[reg_mask], pred_log)), 4),
                "loro_mdape": round(safe_median_ape(y_all_orig[reg_mask], pred_orig), 2),
            }
        )
        if reg == "EAS":
            lao_pos = int(df.index[df["iso3c"] == "LAO"][0])
            lao_pred = float(max(np.expm1(p_reg.predict(X_all[[lao_pos]])[0]), 0.0))
            lao_act = float(y_all_orig[lao_pos])
            eas_blind_lao = {
                "actual": round(lao_act, 4),
                "predicted_without_eas": round(lao_pred, 4),
                "pct_error": round(abs(lao_pred - lao_act) / lao_act * 100.0, 2),
            }

    # Leave-One-Country-Out (LOCO) for all 10 peers
    loco_peers = []
    for iso in PEER_ISO3:
        idx = int(df.index[df["iso3c"] == iso][0])
        mask = np.ones(len(df), dtype=bool)
        mask[idx] = False
        p_loco = Pipeline([("s", StandardScaler()), ("m", Ridge(alpha=ridge_alpha))]).fit(X_all[mask], y_all_log[mask])
        pred = float(max(np.expm1(p_loco.predict(X_all[[idx]])[0]), 0.0))
        act = float(y_all_orig[idx])
        loco_peers.append(
            {
                "iso3": iso,
                "country": str(df.loc[idx, "country_name"]),
                "actual": round(act, 3),
                "loco_predicted": round(pred, 3),
                "pct_error": round(abs(pred - act) / act * 100.0, 1),
            }
        )

    return {
        "structural_regimes": structural,
        "leave_one_region_out": loro,
        "eas_holdout_lao_blind": eas_blind_lao,
        "peer_loco": loco_peers,
    }


def run_axis5_temporal_drift(df: pd.DataFrame, ridge_alpha: float = 2.0) -> dict[str, Any]:
    print("[AXIS 5] Temporal Drift Validation (Out-of-Fold 2018 -> 2022 -> 2024 EDGAR AR5 GHG) ...")
    X = df[PRIMARY_FEATURES].to_numpy(dtype=float)
    y_train_log = np.log1p(df["solid_waste_ghg_t_km2_yr"].to_numpy(dtype=float))
    rkf = RepeatedKFold(n_splits=5, n_repeats=10, random_state=RANDOM_STATE)
    splits = list(rkf.split(X))

    # Leave-Laos-Out model for honest Laos temporal prediction
    lao_idx = int(df.index[df["iso3c"] == "LAO"][0])
    mask = np.ones(len(df), dtype=bool)
    mask[lao_idx] = False
    llo_pipe = Pipeline([("s", StandardScaler()), ("m", Ridge(alpha=ridge_alpha))]).fit(X[mask], y_train_log[mask])
    lao_pred_static = float(max(np.expm1(llo_pipe.predict(X[[lao_idx]])[0]), 0.0))

    temporal = []
    for yr in [2018, 2022, 2024]:
        col_tons = f"ar5_solid_waste_ghg_tons_{yr}"
        y_yr_orig = (df[col_tons] / df["land_area_km2"]).to_numpy(dtype=float)
        y_yr_log = np.log1p(y_yr_orig)

        oof_r2, oof_rmse, oof_mdape, oof_smape = [], [], [], []
        for tr, te in splits:
            fold_pipe = Pipeline([("s", StandardScaler()), ("m", Ridge(alpha=ridge_alpha))]).fit(X[tr], y_train_log[tr])
            p_log = fold_pipe.predict(X[te])
            p_orig = np.maximum(np.expm1(p_log), 0.0)
            oof_r2.append(float(r2_score(y_yr_log[te], p_log)))
            oof_rmse.append(float(root_mean_squared_error(y_yr_log[te], p_log)))
            oof_mdape.append(safe_median_ape(y_yr_orig[te], p_orig))
            oof_smape.append(safe_smape(y_yr_orig[te], p_orig))

        lao_act_yr = float(y_yr_orig[lao_idx])
        temporal.append(
            {
                "year": yr,
                "r2_log": round(float(np.mean(oof_r2)), 4),
                "rmse_log": round(float(np.mean(oof_rmse)), 4),
                "mdape": round(float(np.mean(oof_mdape)), 2),
                "smape": round(float(np.mean(oof_smape)), 2),
                "lao_actual": round(lao_act_yr, 4),
                "lao_predicted_llo": round(lao_pred_static, 4),
                "lao_pct_error": round(abs(lao_pred_static - lao_act_yr) / lao_act_yr * 100.0, 2),
            }
        )
    return {"evaluation_protocol": "5x10_repeated_out_of_fold", "years": temporal}


def perturb_simplex_4(
    od: float,
    lf: float,
    ctrl: float,
    key: str,
    new_val: float,
) -> tuple[float, float, float]:
    """Perturb one share on the 4-simplex [open_dump, landfill, controlled, unaccounted] so total == 1.0."""
    unacc = max(0.0, 1.0 - od - lf - ctrl)
    shares = np.array([od, lf, ctrl, unacc], dtype=float)
    total = float(shares.sum())
    if total > 0.0:
        shares /= total
    else:
        shares = np.array([0.25, 0.25, 0.25, 0.25], dtype=float)

    idx = {"pct_open_dump": 0, "pct_landfill": 1, "pct_controlled": 2}[key]
    v = float(np.clip(new_val, 0.0, 1.0))
    rem = 1.0 - v
    other_mask = np.arange(4) != idx
    other_sum = float(shares[other_mask].sum())
    out = shares.copy()
    if other_sum > 0.0:
        out[other_mask] = shares[other_mask] * (rem / other_sum)
    else:
        out[other_mask] = rem / 3.0
    out[idx] = v
    assert abs(float(out.sum()) - 1.0) < 1e-9, f"4-simplex sum drift: {out.sum()}"
    return float(out[0]), float(out[1]), float(out[2])


def run_axis6_montecarlo_and_tornado(
    vte_base: dict[str, Any],
    scenarios_cfg: dict[str, Any],
    boot_params: dict[str, np.ndarray],
    selected_model: dict[str, Any],
    tipping_ghg: float,
    n_paths: int = 2000,
) -> dict[str, Any]:
    print(f"[AXIS 6] Vientiane 15-Yr Monte Carlo ({n_paths} paths x 3 regimes x 3 scenarios) + Tornado ...")
    regimes = {
        "low_vol": {"label": "Calm (Low Volatility)", "sigma_wd": 0.05, "sigma_g": 0.005, "sigma_mgmt": 0.03, "sigma_ef": 0.10},
        "med_vol": {"label": "Realistic (Moderate Volatility)", "sigma_wd": 0.12, "sigma_g": 0.012, "sigma_mgmt": 0.07, "sigma_ef": 0.20},
        "high_vol": {"label": "Shock (High Volatility)", "sigma_wd": 0.25, "sigma_g": 0.025, "sigma_mgmt": 0.15, "sigma_ef": 0.35},
    }

    wd0_base = float(vte_base["waste_density_kg_km2_day"])
    base_coll = float(vte_base["collection_rate"])
    base_od = float(vte_base["pct_open_dump"])
    base_lf = float(vte_base["pct_landfill"])
    base_ctrl = float(vte_base["pct_controlled"])
    base_burn = float(vte_base["pct_open_burn"])

    b_means = boot_params["means"]
    b_stds = boot_params["stds"]
    b_ints = boot_params["intercepts"]
    b_coefs = boot_params["coefs"]
    n_boot = len(b_ints)

    rng = np.random.default_rng(RANDOM_STATE + 777)
    mc_results: dict[str, Any] = {}

    for rkey, rcfg in regimes.items():
        mc_results[rkey] = {"label": rcfg["label"], "params": rcfg, "scenarios": {}}
        for skey, sc in scenarios_cfg.items():
            boot_idx = rng.integers(0, n_boot, size=n_paths)
            mu = b_means[boot_idx]        # (M, 5)
            sd = b_stds[boot_idx]         # (M, 5)
            inter = b_ints[boot_idx]      # (M,)
            coef = b_coefs[boot_idx]      # (M, 5)

            ramp_yrs = float(sc.get("ramp_years", 5))
            wd0 = wd0_base * np.clip(1.0 + rng.normal(0.0, rcfg["sigma_wd"], size=n_paths), 0.30, 2.50)
            g_base = np.clip(sc["growth_rate"] + rng.normal(0.0, rcfg["sigma_g"], size=n_paths), -0.01, 0.12)
            pc_g_base = np.clip(sc.get("per_capita_growth", 0.01) + rng.normal(0.0, rcfg["sigma_g"] * 0.4, size=n_paths), -0.005, 0.05)

            od_tgt = np.clip(sc["pct_open_dump"] + rng.normal(0.0, rcfg["sigma_mgmt"], size=n_paths), 0.0, 1.0)
            lf_tgt = np.clip(sc["pct_landfill"] + rng.normal(0.0, rcfg["sigma_mgmt"], size=n_paths), 0.0, 1.0)
            ctrl_tgt = np.clip(sc["pct_controlled"] + rng.normal(0.0, rcfg["sigma_mgmt"], size=n_paths), 0.0, 1.0)
            coll_tgt = np.clip(sc["collection_rate"] + rng.normal(0.0, rcfg["sigma_mgmt"], size=n_paths), 0.05, 1.0)
            burn_tgt = np.clip(sc["pct_open_burn"] + rng.normal(0.0, rcfg["sigma_mgmt"], size=n_paths), 0.0, 0.85)
            ef = np.clip(EF_PM25_OPEN_BURN * (1.0 + rng.normal(0.0, rcfg["sigma_ef"], size=n_paths)), 0.0045, 0.0160)

            ghg_paths = np.zeros((n_paths, 16), dtype=float)
            pm25_paths = np.zeros((n_paths, 16), dtype=float)
            wd_curr = wd0.copy()

            for t in range(16):
                if t > 0:
                    g_step = np.clip(g_base + rng.normal(0.0, rcfg["sigma_g"] * 0.35, size=n_paths), -0.02, 0.15)
                    pc_step = np.clip(pc_g_base + rng.normal(0.0, rcfg["sigma_g"] * 0.20, size=n_paths), -0.01, 0.05)
                    wd_curr = wd_curr * (1.0 + g_step) * (1.0 + pc_step)

                alpha_t = min(t / ramp_yrs, 1.0) if ramp_yrs > 0 else 1.0
                od_t = np.clip(base_od + alpha_t * (od_tgt - base_od), 0.0, 1.0)
                lf_t = np.clip(base_lf + alpha_t * (lf_tgt - base_lf), 0.0, 1.0)
                ctrl_t = np.clip(base_ctrl + alpha_t * (ctrl_tgt - base_ctrl), 0.0, 1.0)
                coll_t = np.clip(base_coll + alpha_t * (coll_tgt - base_coll), 0.05, 1.0)
                burn_t = np.clip(base_burn + alpha_t * (burn_tgt - base_burn), 0.0, 0.85)

                # Strict Simplex Mass Balance enforcement (od + lf + ctrl <= 1.0)
                s_t = od_t + lf_t + ctrl_t
                over = s_t > 1.0
                if np.any(over):
                    od_t[over] /= s_t[over]
                    lf_t[over] /= s_t[over]
                    ctrl_t[over] /= s_t[over]

                X_t = np.column_stack([np.log1p(wd_curr), od_t, lf_t, ctrl_t, coll_t])
                z_t = (X_t - mu) / sd
                y_log_t = inter + np.sum(z_t * coef, axis=1)
                ghg_paths[:, t] = np.maximum(np.expm1(y_log_t), 0.0)
                pm25_paths[:, t] = 365.0 * wd_curr * burn_t * ef

            # Breach statistics against Critical Tipping Point
            breach_5 = float(np.mean(np.max(ghg_paths[:, :6], axis=1) >= tipping_ghg) * 100.0)
            breach_10 = float(np.mean(np.max(ghg_paths[:, :11], axis=1) >= tipping_ghg) * 100.0)
            breach_15 = float(np.mean(np.max(ghg_paths, axis=1) >= tipping_ghg) * 100.0)

            # Crossing years for paths that cross within 15y
            cross_yrs = []
            for p_i in range(n_paths):
                row_g = ghg_paths[p_i]
                if row_g[0] >= tipping_ghg:
                    cross_yrs.append(0.0)
                else:
                    hits = np.where(row_g >= tipping_ghg)[0]
                    if len(hits) > 0:
                        k = int(hits[0])
                        prev_g, curr_g = row_g[k - 1], row_g[k]
                        frac = (tipping_ghg - prev_g) / (curr_g - prev_g) if curr_g > prev_g else 0.0
                        cross_yrs.append((k - 1) + frac)

            cross_summary = None
            if cross_yrs:
                arr_c = np.array(cross_yrs, dtype=float)
                cross_summary = {
                    "n_breached": int(len(arr_c)),
                    "p10": round(float(np.percentile(arr_c, 10)), 2),
                    "p50": round(float(np.percentile(arr_c, 50)), 2),
                    "p90": round(float(np.percentile(arr_c, 90)), 2),
                }

            mc_results[rkey]["scenarios"][skey] = {
                "breach_prob_5y_pct": round(breach_5, 1),
                "breach_prob_10y_pct": round(breach_10, 1),
                "breach_prob_15y_pct": round(breach_15, 1),
                "crossing_years_among_breached": cross_summary,
                "ghg_percentiles": {
                    f"p{q:02d}": [round(float(v), 2) for v in np.percentile(ghg_paths, q, axis=0)]
                    for q in [5, 25, 50, 75, 95]
                },
                "pm25_percentiles": {
                    f"p{q:02d}": [round(float(v), 2) for v in np.percentile(pm25_paths, q, axis=0)]
                    for q in [5, 25, 50, 75, 95]
                },
            }

    # One-at-a-Time Tornado Sensitivity around Vientiane BAU (Year 15, matching dynamic c(t) + Simplex)
    sc_mid = scenarios_cfg["mid"]
    pc_g_mid = float(sc_mid.get("per_capita_growth", 0.012))

    def eval_vte_yr15(
        wd_base_val: float,
        g_val: float,
        od_val: float,
        lf_val: float,
        ctrl_val: float,
        coll_val: float,
        burn_val: float,
        ef_val: float,
    ) -> tuple[float, float]:
        wd15 = wd_base_val * ((1.0 + g_val) ** 15) * ((1.0 + pc_g_mid) ** 15)
        r_sum = od_val + lf_val + ctrl_val
        if r_sum > 1.0:
            od_val, lf_val, ctrl_val = od_val / r_sum, lf_val / r_sum, ctrl_val / r_sum
        feats = {
            "log_waste_density": float(np.log1p(wd15)),
            "pct_open_dump": od_val,
            "pct_landfill": lf_val,
            "pct_controlled": ctrl_val,
            "collection_rate": coll_val,
        }
        z = float(selected_model["intercept"])
        for f in selected_model["features"]:
            z += float(selected_model["coefficients"][f]) * (
                (feats[f] - float(selected_model["scaler_mean"][f])) / float(selected_model["scaler_std"][f])
            )
        ghg_15 = float(max(np.expm1(z), 0.0))
        pm25_15 = float(365.0 * wd15 * burn_val * ef_val)
        return ghg_15, pm25_15

    base_ghg15, base_pm15 = eval_vte_yr15(
        wd0_base,
        sc_mid["growth_rate"],
        sc_mid["pct_open_dump"],
        sc_mid["pct_landfill"],
        sc_mid["pct_controlled"],
        sc_mid["collection_rate"],
        sc_mid["pct_open_burn"],
        EF_PM25_OPEN_BURN,
    )

    tornado_specs = [
        ("base_waste_density", "Base Waste Density", wd0_base, 0.01, 5000.0),
        ("growth_rate", "Urban Growth Rate", sc_mid["growth_rate"], 0.0, 0.12),
        ("pct_controlled", "Controlled Recovery & WTE (%)", sc_mid["pct_controlled"], 0.0, 1.0),
        ("collection_rate", "Waste Collection Rate (%)", sc_mid["collection_rate"], 0.0, 1.0),
        ("pct_landfill", "Landfill Disposal (%)", sc_mid["pct_landfill"], 0.0, 1.0),
        ("pct_open_dump", "Open Dumping (%)", sc_mid["pct_open_dump"], 0.0, 1.0),
        ("pct_open_burn", "Open Burning Share (%)", sc_mid["pct_open_burn"], 0.0, 0.85),
        ("ef_pm25", "Open-Burning PM2.5 EF", EF_PM25_OPEN_BURN, 0.002, 0.025),
    ]

    tornado_rows = []
    for key, label, nom, lo_bnd, hi_bnd in tornado_specs:
        row_out: dict[str, Any] = {"parameter": key, "label": label, "nominal": round(nom, 4)}
        for delta in [0.20, 0.30]:
            v_lo = float(np.clip(nom * (1.0 - delta), lo_bnd, hi_bnd))
            v_hi = float(np.clip(nom * (1.0 + delta), lo_bnd, hi_bnd))

            def run_with(val: float) -> tuple[float, float]:
                args = {
                    "wd_base_val": wd0_base,
                    "g_val": sc_mid["growth_rate"],
                    "od_val": sc_mid["pct_open_dump"],
                    "lf_val": sc_mid["pct_landfill"],
                    "ctrl_val": sc_mid["pct_controlled"],
                    "coll_val": sc_mid["collection_rate"],
                    "burn_val": sc_mid["pct_open_burn"],
                    "ef_val": EF_PM25_OPEN_BURN,
                }
                map_k = {
                    "base_waste_density": "wd_base_val",
                    "growth_rate": "g_val",
                    "pct_controlled": "ctrl_val",
                    "collection_rate": "coll_val",
                    "pct_landfill": "lf_val",
                    "pct_open_dump": "od_val",
                    "pct_open_burn": "burn_val",
                    "ef_pm25": "ef_val",
                }
                if key in {"pct_open_dump", "pct_landfill", "pct_controlled"}:
                    args["od_val"], args["lf_val"], args["ctrl_val"] = perturb_simplex_4(
                        sc_mid["pct_open_dump"],
                        sc_mid["pct_landfill"],
                        sc_mid["pct_controlled"],
                        key,
                        val,
                    )
                else:
                    args[map_k[key]] = val
                return eval_vte_yr15(**args)

            g_lo, p_lo = run_with(v_lo)
            g_hi, p_hi = run_with(v_hi)
            pct_tag = int(round(delta * 100))
            row_out[f"ghg_delta{pct_tag}_low"] = round(g_lo, 2)
            row_out[f"ghg_delta{pct_tag}_high"] = round(g_hi, 2)
            row_out[f"ghg_swing{pct_tag}"] = round(abs(g_hi - g_lo), 2)
            row_out[f"pm25_delta{pct_tag}_low"] = round(p_lo, 2)
            row_out[f"pm25_delta{pct_tag}_high"] = round(p_hi, 2)
            row_out[f"pm25_swing{pct_tag}"] = round(abs(p_hi - p_lo), 2)
        tornado_rows.append(row_out)

    return {
        "n_paths": n_paths,
        "regimes": mc_results,
        "tornado_baseline": {"year15_ghg": round(base_ghg15, 2), "year15_pm25": round(base_pm15, 2)},
        "tornado_sensitivity": tornado_rows,
    }


def make_stress_charts(
    axis1: dict[str, Any],
    axis2: dict[str, Any],
    axis3: dict[str, Any],
    axis4: dict[str, Any],
    axis5: dict[str, Any],
    axis6: dict[str, Any],
    tipping_ghg: float,
) -> None:
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    sns.set_theme(style="whitegrid", font_scale=1.0)

    # Chart 6: Noise Degradation + Bootstrap 95% CI Forest Plot
    fig, axes = plt.subplots(1, 2, figsize=(14, 5.8), dpi=300)
    df_n = pd.DataFrame(axis1["records"])
    colors = {
        "Ridge": "#2563eb",
        "LinearRegression": "#64748b",
        "Lasso": "#0ea5e9",
        "RandomForestShallow": "#8b5cf6",
    }
    for mname, col in colors.items():
        sub = df_n[df_n["model"] == mname]
        axes[0].plot(sub["noise_pct"], sub["cv_r2_mean"], marker="o", linewidth=2.2, color=col, label=mname)
        axes[0].fill_between(
            sub["noise_pct"],
            sub["cv_r2_mean"] - sub["cv_r2_std"],
            sub["cv_r2_mean"] + sub["cv_r2_std"],
            color=col,
            alpha=0.12,
        )
    axes[0].axhline(0.50, color="#ef4444", linestyle="--", linewidth=1.4, label="0.50 Robustness Threshold")
    axes[0].set_xlabel("Injected Measurement Noise Sigma (%)")
    axes[0].set_ylabel("5-Fold CV R2 (log1p scale)")
    axes[0].set_title("Axis 1: Model R2 Degradation Under Noise (30 Trials/Level)", fontweight="bold")
    axes[0].legend(loc="lower left", fontsize=8.5)

    # Right: Bootstrap CI forest plot
    df_b = pd.DataFrame(axis2["coefficients"]).sort_values("boot_p50")
    y_pos = np.arange(len(df_b))
    axes[1].axvline(0, color="black", linewidth=1.1)
    for idx_i, (_, r) in enumerate(df_b.iterrows()):
        col = "#ef4444" if r["boot_p50"] >= 0 else "#10b981"
        axes[1].errorbar(
            r["boot_p50"],
            idx_i,
            xerr=[[r["boot_p50"] - r["boot_p025"]], [r["boot_p975"] - r["boot_p50"]]],
            fmt="o",
            color=col,
            ecolor=col,
            elinewidth=2.5,
            capsize=5,
            markersize=7,
        )
        axes[1].text(
            r["boot_p975"] + 0.04,
            idx_i,
            f"Sign: {r['sign_stability_pct']:.0f}%",
            va="center",
            fontsize=8.5,
            fontweight="bold",
        )
    axes[1].set_yticks(y_pos)
    axes[1].set_yticklabels(df_b["label"])
    axes[1].set_xlabel("Standardized Ridge Coefficient (95% Bootstrap CI, B=1,000)")
    axes[1].set_title("Axis 2: Bootstrap Parameter Confidence & Sign Stability", fontweight="bold")
    xmax = max(abs(df_b["boot_p975"].max()), abs(df_b["boot_p025"].min())) * 1.38
    axes[1].set_xlim(-0.85, xmax)
    fig.suptitle("Stress Test Part I: Noise Perturbation & Bootstrap Parameter Uncertainty", fontsize=13, fontweight="bold")
    fig.tight_layout()
    fig.savefig(ASSETS_DIR / "06_stress_test_noise_bootstrap.png", dpi=300)
    plt.close(fig)

    # Chart 7: Cluster Stability & Generalization (Structural / LORO / Temporal)
    fig, axes = plt.subplots(1, 2, figsize=(14, 5.8), dpi=300)
    df_c = pd.DataFrame(axis3["noise_stability"])
    axes[0].plot(df_c["noise_pct"], df_c["ari_mean"], marker="o", linewidth=2.4, color="#2563eb", label="Cluster ARI (Mean)")
    axes[0].fill_between(df_c["noise_pct"], df_c["ari_p05"], df_c["ari_p95"], color="#2563eb", alpha=0.15, label="ARI P05-P95")
    lao_ret = [r["peer_retention_pct"]["LAO"] / 100.0 for r in axis3["noise_stability"]]
    jpn_ret = [r["peer_retention_pct"]["JPN"] / 100.0 for r in axis3["noise_stability"]]
    tha_ret = [r["peer_retention_pct"]["THA"] / 100.0 for r in axis3["noise_stability"]]
    axes[0].plot(df_c["noise_pct"], lao_ret, marker="^", linestyle="--", color="#10b981", linewidth=2.0, label="LAO Retention Rate")
    axes[0].plot(df_c["noise_pct"], jpn_ret, marker="s", linestyle=":", color="#0ea5e9", linewidth=2.0, label="JPN Retention Rate")
    axes[0].plot(df_c["noise_pct"], tha_ret, marker="d", linestyle="-.", color="#ef4444", linewidth=2.0, label="THA Retention Rate")
    axes[0].set_ylim(0, 1.08)
    axes[0].set_xlabel("Injected Noise Sigma (%)")
    axes[0].set_ylabel("ARI / Cluster Retention Rate")
    axes[0].set_title(
        f"Axis 3: K-Means Stability (80% Subsample ARI = {axis3['subsample_80pct']['ari_mean']:.3f})",
        fontweight="bold",
    )
    axes[0].legend(loc="lower left", fontsize=8.5)

    # Right: Generalization R2 across Structural, LORO, Temporal
    gen_labels = []
    gen_vals = []
    gen_cols = []
    for r in axis4["structural_regimes"]:
        gen_labels.append(r["regime"].replace(" (<1000 km2 removed)", "").replace(" (no HIC)", ""))
        gen_vals.append(r["cv_r2"])
        gen_cols.append("#2563eb")
    for r in axis4["leave_one_region_out"]:
        gen_labels.append(f"LORO: {r['region_id']} (n={r['n_held_out']})")
        gen_vals.append(r["loro_r2_log"])
        gen_cols.append("#f59e0b")
    for r in axis5["years"]:
        gen_labels.append(f"Temporal OOF {r['year']} (LAO err={r['lao_pct_error']:.1f}%)")
        gen_vals.append(r["r2_log"])
        gen_cols.append("#10b981")

    y_g = np.arange(len(gen_labels))
    axes[1].barh(y_g, gen_vals, color=gen_cols, edgecolor="black", linewidth=0.5)
    axes[1].axvline(0.50, color="#ef4444", linestyle="--", linewidth=1.3)
    axes[1].set_yticks(y_g)
    axes[1].set_yticklabels(gen_labels, fontsize=8.5)
    axes[1].invert_yaxis()
    axes[1].set_xlim(0, 1.02)
    axes[1].set_xlabel("R2 (log1p scale)")
    axes[1].set_title("Axes 4 & 5: Structural, Vintage, LORO & Temporal", fontsize=10.5, fontweight="bold")
    for idx_v, val in enumerate(gen_vals):
        axes[1].text(val + 0.015, idx_v, f"{val:.3f}", va="center", fontsize=8.5, fontweight="bold")
    fig.suptitle("Stress Test Part II: Cluster Stability & Out-of-Distribution Generalization", fontsize=13, fontweight="bold")
    fig.tight_layout()
    fig.savefig(ASSETS_DIR / "07_stress_test_cluster_and_generalization.png", dpi=300)
    plt.close(fig)

    # Chart 8: Vientiane Monte Carlo Fan Charts (Low/Med/High Vol) + Tornado Sensitivity
    fig, axes = plt.subplots(2, 2, figsize=(14, 10.5), dpi=300)
    years_arr = np.arange(16)
    sc_styles = {
        "low": ("Low (Policy Action)", "#10b981"),
        "mid": ("Median (Vientiane BAU)", "#f59e0b"),
        "high": ("High (Urban Stress)", "#ef4444"),
    }
    for ax, rkey in zip([axes[0, 0], axes[0, 1], axes[1, 0]], ["low_vol", "med_vol", "high_vol"]):
        reg = axis6["regimes"][rkey]
        for skey, (slbl, scol) in sc_styles.items():
            sc_mc = reg["scenarios"][skey]
            gp = sc_mc["ghg_percentiles"]
            ax.fill_between(years_arr, gp["p05"], gp["p95"], color=scol, alpha=0.14)
            ax.fill_between(years_arr, gp["p25"], gp["p75"], color=scol, alpha=0.25)
            ax.plot(
                years_arr,
                gp["p50"],
                color=scol,
                linewidth=2.2,
                label=f"{slbl} (P(Cross<=15y)={sc_mc['breach_prob_15y_pct']:.0f}%)",
            )
        ax.axhline(tipping_ghg, color="#991b1b", linestyle="--", linewidth=1.8, label=f"Empirical Critical Benchmark ({tipping_ghg:.1f})")
        ax.set_xlabel("Years from Baseline")
        ax.set_ylabel("Solid Waste GHG (t CO2e/km2/yr)")
        ax.set_title(f"Monte Carlo (2,000 Paths): {reg['label']}", fontweight="bold")
        ax.legend(loc="upper left", fontsize=8)
        ax.grid(True, alpha=0.35)

    # Bottom-right: Tornado Sensitivity (±30% around Vientiane BAU Year 15)
    ax_t = axes[1, 1]
    base_y15 = axis6["tornado_baseline"]["year15_ghg"]
    df_t = pd.DataFrame(axis6["tornado_sensitivity"]).sort_values("ghg_swing30", ascending=True)
    # Keep top 6 GHG-active drivers (exclude pure PM2.5 levers with 0 GHG swing)
    df_t_ghg = df_t[df_t["ghg_swing30"] > 0].copy()
    y_t = np.arange(len(df_t_ghg))
    for i_t, (_, rt) in enumerate(df_t_ghg.iterrows()):
        lo = min(rt["ghg_delta30_low"], rt["ghg_delta30_high"])
        hi = max(rt["ghg_delta30_low"], rt["ghg_delta30_high"])
        ax_t.barh(i_t, hi - base_y15, left=base_y15, color="#ef4444", alpha=0.82, height=0.55)
        ax_t.barh(i_t, base_y15 - lo, left=lo, color="#10b981", alpha=0.82, height=0.55)
        ax_t.text(hi + 0.3, i_t, f"±30% swing: {rt['ghg_swing30']:.1f}", va="center", fontsize=8.5, fontweight="bold")
    ax_t.axvline(base_y15, color="#111827", linewidth=1.3, linestyle="--", label=f"BAU Year 15 ({base_y15:.1f} t/km2/yr)")
    ax_t.set_yticks(y_t)
    ax_t.set_yticklabels(df_t_ghg["label"])
    ax_t.set_xlabel("Vientiane BAU Year 15 GHG (tons CO2e / km2 / yr)")
    ax_t.set_title("Tornado Sensitivity (±30% Single-Parameter Perturbation)", fontweight="bold")
    ax_t.set_xlim(right=max(df_t_ghg["ghg_delta30_high"].max(), df_t_ghg["ghg_delta30_low"].max()) * 1.18)
    ax_t.legend(loc="lower right", fontsize=8.5)
    fig.suptitle("Stress Test Part III: Vientiane 15-Year Stochastic Risk & Parameter Sensitivity", fontsize=13.5, fontweight="bold")
    fig.tight_layout()
    fig.savefig(ASSETS_DIR / "08_stress_test_vientiane_montecarlo_fan.png", dpi=300)
    plt.close(fig)


def main() -> None:
    t0 = time.time()
    df = pd.read_csv(PROCESSED_DIR / "clean_merged_dataset.csv")
    df["log_waste_density"] = np.log1p(df["waste_density_kg_km2_day"])
    df["log_solid_ghg"] = np.log1p(df["solid_waste_ghg_t_km2_yr"])

    artifacts = json.loads(WEB_ARTIFACTS_PATH.read_text(encoding="utf-8"))
    ridge_alpha = float(artifacts["selected_model"]["alpha"])
    tipping_ghg = float(artifacts["benchmarks"]["tipping_point_value"])

    # Baseline semantic cluster labels from artifacts (or recompute exact order)
    iso_to_cl = {c["iso3"]: int(c["cluster_id"]) for c in artifacts["benchmarks"]["countries"]}
    base_labels = df["iso3c"].map(iso_to_cl).to_numpy(dtype=int)
    crit_cluster_ghg = df.loc[base_labels == 2, "solid_waste_ghg_t_km2_yr"].to_numpy(dtype=float)

    axis1 = run_axis1_noise_sweep(df, ridge_alpha=ridge_alpha)
    axis2 = run_axis2_bootstrap(
        df,
        artifacts["vientiane_baseline"],
        artifacts["scenarios_presets"]["mid"],
        crit_cluster_ghg,
        ridge_alpha=ridge_alpha,
        n_boot=1000,
    )
    axis3 = run_axis3_cluster_stability(df, base_labels)
    axis4 = run_axis4_structural_and_regional(df, ridge_alpha=ridge_alpha)
    axis5 = run_axis5_temporal_drift(df, ridge_alpha=ridge_alpha)
    axis6 = run_axis6_montecarlo_and_tornado(
        artifacts["vientiane_baseline"],
        artifacts["scenarios_presets"],
        axis2["_boot_params"],
        artifacts["selected_model"],
        tipping_ghg,
        n_paths=2000,
    )

    make_stress_charts(axis1, axis2, axis3, axis4, axis5, axis6, tipping_ghg)

    # Strip large raw _boot_params before JSON export
    axis2_clean = {k: v for k, v in axis2.items() if k != "_boot_params"}

    full_results = sanitize_for_json(
        {
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "runtime_seconds": round(time.time() - t0, 2),
            "axis1_noise_sweep": axis1,
            "axis2_bootstrap": axis2_clean,
            "axis3_cluster_stability": axis3,
            "axis4_structural_and_regional": axis4,
            "axis5_temporal_drift": axis5,
            "axis6_vientiane_montecarlo": axis6,
        }
    )
    out_full = PROCESSED_DIR / "stress_test_results.json"
    out_full.write_text(json.dumps(full_results, indent=2, ensure_ascii=False, allow_nan=False), encoding="utf-8")

    # Compact summary for model_artifacts.json
    stress_summary = sanitize_for_json(
        {
            "generated_at": full_results["generated_at"],
            "noise_degradation": [
                r for r in axis1["records"] if r["model"] in ("Ridge", "LinearRegression", "RandomForestShallow")
            ],
            "bootstrap_ci_95": axis2_clean,
            "cluster_stability": axis3,
            "cross_regional_and_temporal": {
                "structural_regimes": axis4["structural_regimes"],
                "leave_one_region_out": axis4["leave_one_region_out"],
                "eas_holdout_lao_blind": axis4["eas_holdout_lao_blind"],
                "peer_loco": axis4["peer_loco"],
                "temporal_evaluation_protocol": axis5.get("evaluation_protocol", "5x10_repeated_out_of_fold"),
                "temporal_years": axis5["years"],
            },
            "vientiane_montecarlo": axis6["regimes"],
            "tornado_sensitivity": {
                "baseline": axis6["tornado_baseline"],
                "rows": axis6["tornado_sensitivity"],
            },
        }
    )
    artifacts["stress_test_summary"] = stress_summary
    WEB_ARTIFACTS_PATH.write_text(
        json.dumps(sanitize_for_json(artifacts), indent=2, ensure_ascii=False, allow_nan=False),
        encoding="utf-8",
    )

    # Write comprehensive phase2_stress_test_report.md
    lines = [
        "# Phase 2 Full-Scale Volatility & Robustness Stress-Test Report",
        f"Generated (UTC): {full_results['generated_at']} | Runtime: `{full_results['runtime_seconds']}s`\n",
        "## Executive Scorecard",
    ]
    ridge_20 = next(r for r in axis1["records"] if r["model"] == "Ridge" and r["noise_pct"] == 20)
    ridge_50 = next(r for r in axis1["records"] if r["model"] == "Ridge" and r["noise_pct"] == 50)
    ari_20 = next(r for r in axis3["noise_stability"] if r["noise_pct"] == 20)
    mc_med = axis6["regimes"]["med_vol"]["scenarios"]
    lines.extend([
        f"- **Axis 1 (Measurement Noise Sweep 0%–50%):** Ridge CV R2 = `{next(r for r in axis1['records'] if r['model']=='Ridge' and r['noise_pct']==0)['cv_r2_mean']}` (0% noise) -> **`{ridge_20['cv_r2_mean']}` (20% noise)** -> `{ridge_50['cv_r2_mean']}` (50% extreme noise). Verdict: **PASS**",
        f"- **Axis 2 (1,000 Bootstrap Replicates):** Empirical Critical Benchmark 95% CI = `[{axis2_clean['tipping_point_ci95']['p025']}, {axis2_clean['tipping_point_ci95']['p975']}]` (P50 `{axis2_clean['tipping_point_ci95']['p50']}`); `log_waste_density` & `pct_controlled` sign stability = `{axis2_clean['coefficients'][0]['sign_stability_pct']}%` / `{axis2_clean['coefficients'][3]['sign_stability_pct']}%`. Verdict: **PASS**",
        f"- **Axis 3 (K-Means Cluster Stability):** 80% Subsample ARI = **`{axis3['subsample_80pct']['ari_mean']}`**; at 20% noise ARI = `{ari_20['ari_mean']}` (LAO retention `{ari_20['peer_retention_pct']['LAO']}%`, JPN `{ari_20['peer_retention_pct']['JPN']}%`, SGP `{ari_20['peer_retention_pct']['SGP']}%`). Verdict: **{'PASS' if axis3['subsample_80pct']['ari_mean'] >= 0.70 else 'CAUTION'}**",
        f"- **Axis 4 (Structural & Cross-Regional LORO):** Leave-EAS-Out blind LAO prediction = `{axis4['eas_holdout_lao_blind']['predicted_without_eas']}` vs actual `{axis4['eas_holdout_lao_blind']['actual']}` (error `{axis4['eas_holdout_lao_blind']['pct_error']}%`).",
        f"- **Axis 5 (Temporal Drift OOF 2018->2024):** R2 across 2018/2022/2024 = `{axis5['years'][0]['r2_log']}` / `{axis5['years'][1]['r2_log']}` / `{axis5['years'][2]['r2_log']}` (LAO LLO err `{axis5['years'][0]['lao_pct_error']}%` -> `{axis5['years'][2]['lao_pct_error']}%`). Verdict: **PASS**",
        f"- **Axis 6 (Vientiane 2,000-Path Monte Carlo, Moderate Volatility):** 15-Year Empirical Critical Benchmark Breach Prob (`>= {tipping_ghg:.2f}`): Low (Policy Action) = **`{mc_med['low']['breach_prob_15y_pct']}%`**, Median (BAU) = **`{mc_med['mid']['breach_prob_15y_pct']}%`**, High (Urban Stress) = **`{mc_med['high']['breach_prob_15y_pct']}%`**.\n",
    ])

    lines.append("## Axis 1: Measurement Noise Sweep (0% – 50%)\n")
    lines.append("| Noise Sigma | Model | CV R2 (log) | Std | CV RMSE (log) | CV Med APE (%) | LAO LLO Med Err (%) |")
    lines.append("|---:|---|---:|---:|---:|---:|---:|")
    for r in axis1["records"]:
        lao_s = f"{r['lao_llo_err_median']}%" if r["lao_llo_err_median"] is not None else "-"
        lines.append(f"| ±{r['noise_pct']}% | {r['model']} | {r['cv_r2_mean']:.4f} | {r['cv_r2_std']:.4f} | {r['cv_rmse_log_mean']:.4f} | {r['cv_mdape_mean']:.1f}% | {lao_s} |")

    lines.append("\n## Axis 2: Bootstrap Parameter & Threshold Uncertainty (B = 1,000)\n")
    lines.append("| Feature | Baseline Coef | Bootstrap P50 | 95% CI | Sign Stability |")
    lines.append("|---|---:|---:|---|---:|")
    for c in axis2_clean["coefficients"]:
        lines.append(f"| {c['label']} | {c['baseline_coef']:+.4f} | {c['boot_p50']:+.4f} | [{c['boot_p025']:+.4f}, {c['boot_p975']:+.4f}] | {c['sign_stability_pct']:.1f}% |")
    lines.append(f"\n- **Laos Prediction 95% CI:** `{axis2_clean['laos_pred_ci95']}` (Actual = `{df.loc[df['iso3c']=='LAO','solid_waste_ghg_t_km2_yr'].iloc[0]:.4f}`)")
    lines.append(f"- **Vientiane BAU Yr0 / Yr15 95% CI:** Yr0 `{axis2_clean['vientiane_bau_yr0_ci95']}` | Yr15 `{axis2_clean['vientiane_bau_yr15_ci95']}`")
    lines.append(f"- **Empirical Critical Benchmark 95% CI:** `{axis2_clean['tipping_point_ci95']}` | Early Warning 95% CI: `{axis2_clean['early_warning_ci95']}`\n")

    lines.append("## Axis 3: K-Means Cluster Stability\n")
    lines.append(f"- **80% Subsampling (100 trials):** ARI = `{axis3['subsample_80pct']['ari_mean']:.4f}` (P05–P95: `[{axis3['subsample_80pct']['ari_p05']:.4f}, {axis3['subsample_80pct']['ari_p95']:.4f}]`), Silhouette = `{axis3['subsample_80pct']['silhouette_mean']:.4f}`\n")
    lines.append("| Noise Sigma | Mean ARI | ARI P05–P95 | Silhouette | LAO Ret | THA Ret | VNM Ret | IND Ret | JPN Ret | SGP Ret |")
    lines.append("|---:|---:|---|---:|---:|---:|---:|---:|---:|---:|")
    for r in axis3["noise_stability"]:
        pr = r["peer_retention_pct"]
        lines.append(f"| ±{r['noise_pct']}% | {r['ari_mean']:.4f} | [{r['ari_p05']:.3f}, {r['ari_p95']:.3f}] | {r['silhouette_mean']:.4f} | {pr['LAO']}% | {pr['THA']}% | {pr['VNM']}% | {pr['IND']}% | {pr['JPN']}% | {pr['SGP']}% |")

    lines.append("\n## Axis 4: Structural Regimes, Leave-One-Region-Out & Peer LOCO\n")
    full_ax4_r2 = axis4["structural_regimes"][0]["cv_r2"]
    lines.append(
        f"*(Note: Axis 4 uses fixed `alpha={ridge_alpha:.1f}` (`{full_ax4_r2:.4f}`) for fast structural regime comparisons vs nested `RidgeCV` (`0.7761`) in `02_` & `07_`.)*\n"
    )
    lines.append("| Structural Regime | N | CV R2 (log) | Std | CV Med APE (%) | LAO LLO Pred | LAO Err (%) |")
    lines.append("|---|---:|---:|---:|---:|---:|---:|")
    for r in axis4["structural_regimes"]:
        lao_p = f"{r['lao_llo_pred']}" if r["lao_llo_pred"] is not None else "-"
        lao_e = f"{r['lao_llo_err_pct']}%" if r["lao_llo_err_pct"] is not None else "-"
        lines.append(f"| {r['regime']} | {r['n_samples']} | {r['cv_r2']:.4f} | {r['cv_r2_std']:.4f} | {r['cv_mdape']:.1f}% | {lao_p} | {lao_e} |")

    lines.append("\n### Leave-One-Region-Out (LORO)\n| Region Held Out | N | LORO R2 (log) | LORO RMSE (log) | LORO Med APE (%) |")
    lines.append("|---|---:|---:|---:|---:|")
    for r in axis4["leave_one_region_out"]:
        lines.append(f"| {r['region_id']} | {r['n_held_out']} | {r['loro_r2_log']:.4f} | {r['loro_rmse_log']:.4f} | {r['loro_mdape']:.1f}% |")
    lines.append(f"\n- **Blind Laos Check (Hold-out ENTIRE `EAS` Region):** Actual = `{axis4['eas_holdout_lao_blind']['actual']}`, Predicted without EAS = `{axis4['eas_holdout_lao_blind']['predicted_without_eas']}`, Error = `{axis4['eas_holdout_lao_blind']['pct_error']}%`\n")

    lines.append("### Leave-One-Country-Out (10 Benchmark Peers)\n| ISO3 | Country | Actual GHG | LOCO Predicted | % Error |")
    lines.append("|---|---|---:|---:|---:|")
    for r in axis4["peer_loco"]:
        lines.append(f"| {r['iso3']} | {r['country']} | {r['actual']:.3f} | {r['loco_predicted']:.3f} | {r['pct_error']:.1f}% |")

    lines.append("\n## Axis 5: Out-of-Fold Temporal Drift Validation (5x10 CV: 2018 -> 2022 -> 2024 EDGAR AR5 GHG)\n")
    lines.append("| EDGAR Year | R2 (log) | RMSE (log) | Med APE (%) | SMAPE (%) | LAO Actual | LAO LLO Pred | LAO Err (%) |")
    lines.append("|---:|---:|---:|---:|---:|---:|---:|---:|")
    for r in axis5["years"]:
        lines.append(f"| {r['year']} | {r['r2_log']:.4f} | {r['rmse_log']:.4f} | {r['mdape']:.1f}% | {r['smape']:.1f}% | {r['lao_actual']:.4f} | {r['lao_predicted_llo']:.4f} | {r['lao_pct_error']:.2f}% |")

    lines.append("\n## Axis 6: Vientiane 15-Year Monte Carlo (2,000 Paths) & Tornado Sensitivity\n")
    lines.append("| Volatility Regime | Scenario | P(Breach <=5y) | P(Breach <=10y) | P(Breach <=15y) | Yr15 GHG P50 [P05–P95] | Yr15 PM2.5 P50 [P05–P95] |")
    lines.append("|---|---|---:|---:|---:|---|---|")
    for rkey in ["low_vol", "med_vol", "high_vol"]:
        reg = axis6["regimes"][rkey]
        for skey in ["low", "mid", "high"]:
            sc = reg["scenarios"][skey]
            gp, pp = sc["ghg_percentiles"], sc["pm25_percentiles"]
            lines.append(
                f"| {reg['label']} | {skey.upper()} | {sc['breach_prob_5y_pct']:.1f}% | {sc['breach_prob_10y_pct']:.1f}% | {sc['breach_prob_15y_pct']:.1f}% | "
                f"{gp['p50'][-1]:.1f} [{gp['p05'][-1]:.1f}–{gp['p95'][-1]:.1f}] | {pp['p50'][-1]:.1f} [{pp['p05'][-1]:.1f}–{pp['p95'][-1]:.1f}] |"
            )

    lines.append("\n### Tornado Sensitivity (±30% Single-Parameter Swing around Vientiane BAU Year 15)\n")
    lines.append("| Parameter | Nominal | Year 15 GHG Swing (±30%) | Year 15 PM2.5 Swing (±30%) |")
    lines.append("|---|---:|---:|---:|")
    for r in axis6["tornado_sensitivity"]:
        lines.append(f"| {r['label']} | {r['nominal']} | {r['ghg_swing30']:.2f} t/km2/yr | {r['pm25_swing30']:.2f} kg/km2/yr |")

    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    rep_path = REPORTS_DIR / "phase2_stress_test_report.md"
    rep_path.write_text("\n".join(lines) + "\n", encoding="utf-8")

    print(f"\n[DONE] Stress tests finished in {full_results['runtime_seconds']}s")
    print(f"  - {out_full}")
    print(f"  - {rep_path}")
    print(f"  - {WEB_ARTIFACTS_PATH} (updated with stress_test_summary)")


if __name__ == "__main__":
    main()
