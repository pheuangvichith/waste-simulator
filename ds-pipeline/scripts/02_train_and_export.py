#!/usr/bin/env python3
"""
Phase 2 - Step 02 (v2 Full-Scope Upgrade):
  - K-Means Clustering (k=3, C2_4feat_core) + PCA 2D + Cross-Regional Benchmark Summary
  - Primary Statistical Model: B_phys_5 Ridge on EDGAR Solid Waste GHG (4A+4B+4C)
  - Unified t=0 + 5-Year Policy Ramp-Up + Mass Balance + Dynamic c(t)
  - Blueprint §3.2 Uncollected & Cumulative Waste (W_net, W_cum) + IPCC FOD Legacy Decay
  - Multi-Pollutant Open-Burning Air Pollution Layer (PM2.5, PM10, BC, CO + Dry-Season Peak)
  - Dual Vientiane Spatial Views (Prefecture 3,920 km2 vs 4-District Urban Core 348 km2) + Social Co-Benefits
  - Exports presentation PNGs (01..05, 09) to presentation-assets/charts/, docs/reports/phase2_modeling_report.md, and model_artifacts.json
"""

from __future__ import annotations

import json
import math
import sys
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
from sklearn.decomposition import PCA
from sklearn.ensemble import RandomForestRegressor
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LassoCV, LinearRegression, Ridge, RidgeCV
from sklearn.metrics import r2_score, root_mean_squared_error, silhouette_score
from sklearn.model_selection import RepeatedKFold
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

RANDOM_STATE = 42

# Wiedinmyer et al. (2014) ES&T / IPCC 2006 open-burning EFs (kg pollutant / kg burned waste)
AIR_POLLUTANTS_EF = {
    "pm25": 0.0098,   # 9.8 kg / ton burned
    "pm10": 0.0119,   # 11.9 kg / ton burned
    "bc": 0.00065,    # 0.65 kg / ton burned
    "co": 0.038,      # 38.0 kg / ton burned
}
EF_PM25_OPEN_BURN = AIR_POLLUTANTS_EF["pm25"]
DRY_SEASON_PEAK_MULTIPLIER = 2.0  # Nov-Apr dry-season accumulation factor (~2x annual mean rate)

# IPCC First-Order Decay (FOD) half-lives using Vientiane composition (64% organic, 7% paper)
ORGANIC_FAST_SHARE = 0.64
PAPER_SLOW_SHARE = 0.07
HALF_LIFE_FAST_YRS = 4.0
HALF_LIFE_SLOW_YRS = 12.0
K_FAST = math.log(2.0) / HALF_LIFE_FAST_YRS
K_SLOW = math.log(2.0) / HALF_LIFE_SLOW_YRS

BASE_DIR = Path(__file__).resolve().parent.parent
PROJECT_DIR = BASE_DIR.parent
PROCESSED_DIR = BASE_DIR / "data" / "processed"
ASSETS_DIR = PROJECT_DIR / "presentation-assets" / "charts"
REPORTS_DIR = PROJECT_DIR / "docs" / "reports"
WEB_DATA_DIR = PROJECT_DIR / "web-simulator" / "src" / "data"

PRIMARY_FEATURES = [
    "log_waste_density",
    "pct_open_dump",
    "pct_landfill",
    "pct_controlled",
    "collection_rate",
]

PM25_DIAG_FEATURES = [
    "log_waste_density",
    "pct_open_burn",
    "pct_open_dump",
    "collection_rate",
    "pct_recycle",
    "pct_incineration",
]

FEATURE_LABELS = {
    "log_waste_density": "Log Waste Density (kg/km2/day)",
    "pct_open_dump": "Open Dumping (%)",
    "pct_landfill": "Landfill Disposal (%)",
    "pct_controlled": "Controlled Recovery & WTE (%)",
    "collection_rate": "Waste Collection Rate (%)",
    "pct_open_burn": "Open Burning Proxy (%)",
    "pct_recycle": "Recycling & Composting (%)",
    "pct_incineration": "Controlled Incineration (%)",
}

REGION_LABELS = {
    "EAS": "East Asia & Pacific",
    "ECS": "Europe & Central Asia",
    "LCN": "Latin America & Caribbean",
    "MEA": "Middle East & North Africa",
    "NAC": "North America",
    "SAS": "South Asia",
    "SSF": "Sub-Saharan Africa",
}

PEER_ISO3 = ["LAO", "THA", "VNM", "KHM", "IDN", "PHL", "IND", "JPN", "KOR", "SGP"]
ASEAN_ISO3 = ["LAO", "THA", "VNM", "KHM", "IDN", "PHL", "SGP", "MYS", "BRN", "MMR"]
ASEAN_PM25_PEERS = ["LAO", "KHM", "THA", "VNM", "IDN", "PHL"]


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
    if pd.isna(obj):
        return None
    return obj


def safe_mape(y_true: np.ndarray, y_pred: np.ndarray, min_val: float = 1e-6) -> float:
    mask = y_true > min_val
    if not mask.any():
        return float("nan")
    return float(np.mean(np.abs(y_true[mask] - y_pred[mask]) / y_true[mask]) * 100.0)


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


def evaluate_models_cv(
    df_sub: pd.DataFrame,
    feature_cols: list[str],
    target_col: str,
) -> dict[str, Any]:
    X = df_sub[feature_cols].to_numpy(dtype=float)
    y_orig = df_sub[target_col].to_numpy(dtype=float)
    y_log = np.log1p(y_orig)

    rkf = RepeatedKFold(n_splits=5, n_repeats=10, random_state=RANDOM_STATE)
    alphas = [0.1, 0.5, 1.0, 2.0, 5.0, 10.0, 25.0, 50.0]

    def make_estimators() -> dict[str, Any]:
        return {
            "LinearRegression": LinearRegression(),
            "Ridge": RidgeCV(alphas=alphas),
            "Lasso": LassoCV(cv=5, random_state=RANDOM_STATE, max_iter=5000),
            "RandomForestShallow": RandomForestRegressor(
                n_estimators=200, max_depth=3, min_samples_leaf=5, random_state=RANDOM_STATE
            ),
        }

    comparison: list[dict[str, Any]] = []
    oof_preds_log: dict[str, np.ndarray] = {}

    for model_name in ["LinearRegression", "Ridge", "Lasso", "RandomForestShallow"]:
        fold_r2_log: list[float] = []
        fold_rmse_log: list[float] = []
        fold_r2_orig: list[float] = []
        fold_rmse_orig: list[float] = []
        fold_mape: list[float] = []
        fold_mdape: list[float] = []
        fold_smape: list[float] = []

        oof_sum = np.zeros(len(y_orig), dtype=float)
        oof_cnt = np.zeros(len(y_orig), dtype=float)

        for train_idx, test_idx in rkf.split(X):
            est = make_estimators()[model_name]
            pipe = Pipeline([("scaler", StandardScaler()), ("model", est)])
            pipe.fit(X[train_idx], y_log[train_idx])
            pred_log = pipe.predict(X[test_idx])
            pred_orig = np.maximum(np.expm1(pred_log), 0.0)

            y_te_log = y_log[test_idx]
            y_te_orig = y_orig[test_idx]

            fold_r2_log.append(r2_score(y_te_log, pred_log))
            fold_rmse_log.append(root_mean_squared_error(y_te_log, pred_log))
            fold_r2_orig.append(r2_score(y_te_orig, pred_orig))
            fold_rmse_orig.append(root_mean_squared_error(y_te_orig, pred_orig))
            fold_mape.append(safe_mape(y_te_orig, pred_orig))
            fold_mdape.append(safe_median_ape(y_te_orig, pred_orig))
            fold_smape.append(safe_smape(y_te_orig, pred_orig))

            oof_sum[test_idx] += pred_log
            oof_cnt[test_idx] += 1.0

        oof_preds_log[model_name] = oof_sum / oof_cnt

        full_est = make_estimators()[model_name]
        full_pipe = Pipeline([("scaler", StandardScaler()), ("model", full_est)])
        full_pipe.fit(X, y_log)
        train_r2_log = float(r2_score(y_log, full_pipe.predict(X)))

        comparison.append(
            {
                "name": model_name,
                "cv_r2": round(float(np.mean(fold_r2_log)), 4),
                "cv_r2_std": round(float(np.std(fold_r2_log)), 4),
                "train_r2_log": round(train_r2_log, 4),
                "cv_rmse_log": round(float(np.mean(fold_rmse_log)), 4),
                "cv_r2_orig": round(float(np.mean(fold_r2_orig)), 4),
                "cv_rmse": round(float(np.mean(fold_rmse_orig)), 4),
                "cv_mape": round(float(np.nanmean(fold_mape)), 2),
                "cv_median_ape": round(float(np.nanmean(fold_mdape)), 2),
                "cv_smape": round(float(np.nanmean(fold_smape)), 2),
            }
        )

    ridge_pipe = Pipeline([("scaler", StandardScaler()), ("model", RidgeCV(alphas=alphas))])
    ridge_pipe.fit(X, y_log)
    scaler: StandardScaler = ridge_pipe.named_steps["scaler"]
    ridge_est: RidgeCV = ridge_pipe.named_steps["model"]
    best_alpha = float(ridge_est.alpha_)

    perm = permutation_importance(
        ridge_pipe, X, y_log, n_repeats=30, random_state=RANDOM_STATE, scoring="r2"
    )

    coefs = {f: float(c) for f, c in zip(feature_cols, ridge_est.coef_)}
    scaler_mean = {f: float(m) for f, m in zip(feature_cols, scaler.mean_)}
    scaler_std = {f: float(s) for f, s in zip(feature_cols, scaler.scale_)}

    feat_imp = []
    for f, c, p_mean, p_std in zip(
        feature_cols, ridge_est.coef_, perm.importances_mean, perm.importances_std
    ):
        feat_imp.append(
            {
                "feature": f,
                "label": FEATURE_LABELS.get(f, f),
                "standardized_coef": round(float(c), 4),
                "weight": round(abs(float(c)), 4),
                "direction": "positive" if c >= 0 else "negative",
                "permutation_importance": round(float(p_mean), 4),
                "permutation_std": round(float(p_std), 4),
            }
        )
    feat_imp.sort(key=lambda d: d["weight"], reverse=True)

    lao_mask = df_sub["iso3c"] == "LAO"
    laos_val = None
    if lao_mask.any():
        X_train_nolao = X[~lao_mask]
        y_train_nolao = y_log[~lao_mask]
        X_lao = X[lao_mask]
        y_lao_actual = float(y_orig[lao_mask][0])

        llo_pipe = Pipeline([("scaler", StandardScaler()), ("model", Ridge(alpha=best_alpha))])
        llo_pipe.fit(X_train_nolao, y_train_nolao)
        pred_lao_log = float(llo_pipe.predict(X_lao)[0])
        pred_lao_orig = float(max(np.expm1(pred_lao_log), 0.0))
        abs_err = abs(pred_lao_orig - y_lao_actual)
        pct_err = (abs_err / y_lao_actual * 100.0) if y_lao_actual > 0 else float("nan")
        laos_val = {
            "actual": round(y_lao_actual, 4),
            "predicted_leave_laos_out": round(pred_lao_orig, 4),
            "actual_log1p": round(float(y_log[lao_mask][0]), 4),
            "predicted_log1p": round(pred_lao_log, 4),
            "abs_error": round(abs_err, 4),
            "pct_error": round(pct_err, 2),
        }

    full_pred_orig = np.maximum(np.expm1(ridge_pipe.predict(X)), 0.0)
    oof_ridge_orig = np.maximum(np.expm1(oof_preds_log["Ridge"]), 0.0)

    return {
        "n_samples": int(len(df_sub)),
        "comparison": comparison,
        "selected_model": {
            "name": "Ridge",
            "alpha": best_alpha,
            "target_transform": "log1p",
            "features": feature_cols,
            "intercept": float(ridge_est.intercept_),
            "scaler_mean": scaler_mean,
            "scaler_std": scaler_std,
            "coefficients": coefs,
            "feature_importance": feat_imp,
        },
        "laos_validation": laos_val,
        "full_pred_orig": full_pred_orig,
        "oof_ridge_orig": oof_ridge_orig,
        "oof_preds_log": oof_preds_log,
    }


def predict_ridge_single(model_dict: dict[str, Any], feat_values: dict[str, float]) -> float:
    z_sum = float(model_dict["intercept"])
    for f in model_dict["features"]:
        val = float(feat_values[f])
        mu = float(model_dict["scaler_mean"][f])
        sd = float(model_dict["scaler_std"][f])
        coef = float(model_dict["coefficients"][f])
        z_sum += coef * ((val - mu) / sd)
    return float(max(np.expm1(z_sum), 0.0))


def compute_crossing_year(
    trajectory: list[dict[str, float]],
    threshold: float,
    key: str = "emission",
) -> float | None:
    if not trajectory:
        return None
    if trajectory[0][key] >= threshold:
        return 0.0
    for idx in range(1, len(trajectory)):
        prev_y = trajectory[idx - 1][key]
        curr_y = trajectory[idx][key]
        if curr_y >= threshold and curr_y > prev_y:
            frac = (threshold - prev_y) / (curr_y - prev_y)
            return round((idx - 1) + frac, 2)
    return None


def simulate_v2_trajectory(
    model_dict: dict[str, Any],
    base_waste_density_kg_km2_day: float,
    base_state: dict[str, float],
    target_state: dict[str, float],
    growth_rate: float,
    per_capita_growth: float = 0.01,
    ramp_years: int = 5,
    years: int = 15,
    hist_growth_rate: float = 0.035,
) -> list[dict[str, float]]:
    """
    Simulate 15-year trajectory with:
      - Unified t=0 baseline state + linear 5-year policy ramp-up
      - Mass-balance enforcement (open_dump + landfill + controlled <= 1.0)
      - Dynamic per-capita MSW growth c(t)
      - Blueprint §3.2 W_net & W_cum uncollected waste
      - IPCC First-Order Decay (FOD) organic legacy stock & blended legacy GHG inertia
      - Multi-pollutant open-burning air emissions (PM2.5, PM10, BC, CO + dry-season peak)
    """
    # 100-year pre-baseline legacy spin-up (u = -100..-1) eliminates slow-pool transient
    decay_fast = 1.0 - math.exp(-K_FAST)
    decay_slow = 1.0 - math.exp(-K_SLOW)
    keep_fast = math.exp(-K_FAST)
    keep_slow = math.exp(-K_SLOW)

    disposal_base = min(base_state["pct_landfill"] + base_state["pct_open_dump"], 1.0)
    stock_fast = 0.0
    stock_slow = 0.0
    for u in range(-100, 0):
        wd_u = base_waste_density_kg_km2_day * ((1.0 + hist_growth_rate) ** u)
        d_u = 365.0 * wd_u * disposal_base / 1000.0
        stock_fast = stock_fast * keep_fast + d_u * ORGANIC_FAST_SHARE
        stock_slow = stock_slow * keep_slow + d_u * PAPER_SLOW_SHARE

    series: list[dict[str, float]] = []
    cum_uncollected_tons_km2 = 0.0
    cum_ghg_t_km2 = 0.0
    cum_pm25_kg_km2 = 0.0
    flux_0: float | None = None
    ghg_0: float | None = None

    for t in range(years + 1):
        alpha_t = min(t / float(ramp_years), 1.0) if ramp_years > 0 else 1.0
        coll = float(np.clip(base_state["collection_rate"] + alpha_t * (target_state["collection_rate"] - base_state["collection_rate"]), 0.0, 1.0))
        od = float(np.clip(base_state["pct_open_dump"] + alpha_t * (target_state["pct_open_dump"] - base_state["pct_open_dump"]), 0.0, 1.0))
        lf = float(np.clip(base_state["pct_landfill"] + alpha_t * (target_state["pct_landfill"] - base_state["pct_landfill"]), 0.0, 1.0))
        ctrl = float(np.clip(base_state["pct_controlled"] + alpha_t * (target_state["pct_controlled"] - base_state["pct_controlled"]), 0.0, 1.0))
        burn = float(np.clip(base_state["pct_open_burn"] + alpha_t * (target_state["pct_open_burn"] - base_state["pct_open_burn"]), 0.0, 0.85))

        # Mass-balance enforcement across disposal/recovery routes
        route_sum = od + lf + ctrl
        if route_sum > 1.0:
            scale = 1.0 / route_sum
            od *= scale
            lf *= scale
            ctrl *= scale

        wd = base_waste_density_kg_km2_day * ((1.0 + growth_rate) ** t) * ((1.0 + per_capita_growth) ** t)
        w_net = wd * (1.0 - coll)
        if t > 0:
            cum_uncollected_tons_km2 += 365.0 * w_net / 1000.0

        # IPCC FOD legacy stock update
        d_t = 365.0 * wd * min(lf + od, 1.0) / 1000.0
        stock_fast = stock_fast * keep_fast + d_t * ORGANIC_FAST_SHARE
        stock_slow = stock_slow * keep_slow + d_t * PAPER_SLOW_SHARE
        decay_flux = stock_fast * decay_fast + stock_slow * decay_slow
        if flux_0 is None:
            flux_0 = max(decay_flux, 1e-9)
        legacy_idx = decay_flux / flux_0

        feats = {
            "log_waste_density": float(np.log1p(wd)),
            "pct_open_dump": od,
            "pct_landfill": lf,
            "pct_controlled": ctrl,
            "collection_rate": coll,
        }
        ghg_ridge = predict_ridge_single(model_dict, feats)
        if ghg_0 is None:
            ghg_0 = ghg_ridge
        # Blend instantaneous Ridge equilibrium (65%) with FOD legacy methane inertia (35%)
        ghg_legacy = 0.65 * ghg_ridge + 0.35 * (ghg_0 * legacy_idx)
        if t > 0:
            cum_ghg_t_km2 += ghg_legacy

        # Multi-pollutant open burning air emissions (annual & dry-season rate)
        burned_kg_km2_yr = 365.0 * wd * burn
        pm25 = burned_kg_km2_yr * AIR_POLLUTANTS_EF["pm25"]
        pm10 = burned_kg_km2_yr * AIR_POLLUTANTS_EF["pm10"]
        bc = burned_kg_km2_yr * AIR_POLLUTANTS_EF["bc"]
        co = burned_kg_km2_yr * AIR_POLLUTANTS_EF["co"]
        if t > 0:
            cum_pm25_kg_km2 += pm25

        series.append(
            {
                "year": t,
                "waste_density": round(wd, 3),
                "uncollected_waste_density": round(w_net, 3),
                "cumulative_uncollected_tons_km2": round(cum_uncollected_tons_km2, 2),
                "legacy_stock_tons_km2": round(stock_fast + stock_slow, 2),
                "legacy_decay_index": round(legacy_idx, 4),
                "emission": round(ghg_ridge, 4),
                "emission_with_legacy": round(ghg_legacy, 4),
                "cumulative_ghg_t_km2": round(cum_ghg_t_km2, 2),
                "pm25_kg_km2_yr": round(pm25, 3),
                "pm25_dry_season_rate_kg_km2_yr": round(pm25 * DRY_SEASON_PEAK_MULTIPLIER, 3),
                "pm10_kg_km2_yr": round(pm10, 3),
                "bc_kg_km2_yr": round(bc, 3),
                "co_kg_km2_yr": round(co, 3),
                "cumulative_pm25_kg_km2": round(cum_pm25_kg_km2, 2),
                "collection_rate": round(coll, 4),
                "pct_open_burn": round(burn, 4),
                "pct_controlled": round(ctrl, 4),
            }
        )
    return series


def run_clustering(df: pd.DataFrame) -> dict[str, Any]:
    cluster_features = [
        "log_waste_density",
        "pct_unmanaged",
        "pct_controlled",
        "log_solid_ghg",
    ]
    X_cl = df[cluster_features].to_numpy(dtype=float)
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X_cl)

    diagnostics = []
    km3: KMeans | None = None
    for k in [2, 3, 4, 5, 6]:
        km = KMeans(n_clusters=k, n_init=50, random_state=RANDOM_STATE)
        labels = km.fit_predict(X_scaled)
        sil = float(silhouette_score(X_scaled, labels))
        diagnostics.append(
            {"k": k, "inertia": round(float(km.inertia_), 2), "silhouette": round(sil, 4)}
        )
        if k == 3:
            km3 = km

    assert km3 is not None
    raw_labels = km3.labels_

    stats_by_raw: dict[int, dict[str, float]] = {}
    for cid in [0, 1, 2]:
        sub = df[raw_labels == cid]
        stats_by_raw[cid] = {
            "mean_controlled": float(sub["pct_controlled"].mean()),
            "median_ghg": float(sub["solid_waste_ghg_t_km2_yr"].median()),
        }

    best_raw = max([0, 1, 2], key=lambda c: stats_by_raw[c]["mean_controlled"])
    rem = sorted([c for c in [0, 1, 2] if c != best_raw], key=lambda c: stats_by_raw[c]["median_ghg"])
    trans_raw, crit_raw = rem[0], rem[1]

    raw_to_semantic = {best_raw: 0, trans_raw: 1, crit_raw: 2}
    semantic_labels = np.array([raw_to_semantic[r] for r in raw_labels], dtype=int)

    pca = PCA(n_components=2, random_state=RANDOM_STATE)
    pca_coords = pca.fit_transform(X_scaled)
    centroids_pca = pca.transform(km3.cluster_centers_)

    cluster_meta = [
        {
            "id": 0,
            "raw_id": best_raw,
            "label": "High-Control / High-Density Systems",
            "short_label": "High-Control",
            "color": "#10b981",
        },
        {
            "id": 1,
            "raw_id": trans_raw,
            "label": "Low-Density / Lower-Intensity Transition",
            "short_label": "Low-Density",
            "color": "#f59e0b",
        },
        {
            "id": 2,
            "raw_id": crit_raw,
            "label": "High-Density / Low-Control Stress",
            "short_label": "High-Stress",
            "color": "#ef4444",
        },
    ]

    for cm in cluster_meta:
        sub = df[semantic_labels == cm["id"]]
        pm_sub = sub["pm25_4c_kg_km2_yr"].dropna()
        cm["count"] = int(len(sub))
        cm["pca_x"] = round(float(centroids_pca[cm["raw_id"], 0]), 4)
        cm["pca_y"] = round(float(centroids_pca[cm["raw_id"], 1]), 4)
        cm["centroid"] = {
            "waste_density_median": round(float(sub["waste_density_kg_km2_day"].median()), 2),
            "waste_density_mean": round(float(sub["waste_density_kg_km2_day"].mean()), 2),
            "collection_rate_mean": round(float(sub["collection_rate"].mean()), 4),
            "pct_unmanaged_mean": round(float(sub["pct_unmanaged"].mean()), 4),
            "pct_open_burn_mean": round(float(sub["pct_open_burn"].mean()), 4),
            "pct_controlled_mean": round(float(sub["pct_controlled"].mean()), 4),
            "pct_recycle_mean": round(float(sub["pct_recycle"].mean()), 4),
            "solid_waste_ghg_median": round(float(sub["solid_waste_ghg_t_km2_yr"].median()), 3),
            "solid_waste_ghg_p25": round(float(sub["solid_waste_ghg_t_km2_yr"].quantile(0.25)), 3),
            "solid_waste_ghg_p75": round(float(sub["solid_waste_ghg_t_km2_yr"].quantile(0.75)), 3),
            "pm25_4c_median": round(float(pm_sub.median()), 3) if len(pm_sub) else None,
            "pm25_4c_p25": round(float(pm_sub.quantile(0.25)), 3) if len(pm_sub) else None,
        }

    return {
        "features": cluster_features,
        "diagnostics": diagnostics,
        "silhouette_k3": next(d["silhouette"] for d in diagnostics if d["k"] == 3),
        "pca_explained_variance": [round(float(x), 4) for x in pca.explained_variance_ratio_],
        "semantic_labels": semantic_labels,
        "pca_coords": pca_coords,
        "clusters": cluster_meta,
    }


def build_regional_summary(df: pd.DataFrame) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for reg_id, sub in df.groupby("region_id"):
        pm_sub = sub["pm25_4c_kg_km2_yr"].dropna()
        rows.append(
            {
                "region_id": str(reg_id),
                "label": REGION_LABELS.get(str(reg_id), str(reg_id)),
                "n_countries": int(len(sub)),
                "median_waste_density": round(float(sub["waste_density_kg_km2_day"].median()), 2),
                "mean_collection_rate": round(float(sub["collection_rate"].mean()), 4),
                "mean_pct_controlled": round(float(sub["pct_controlled"].mean()), 4),
                "mean_pct_unmanaged": round(float(sub["pct_unmanaged"].mean()), 4),
                "mean_pct_open_burn": round(float(sub["pct_open_burn"].mean()), 4),
                "median_solid_ghg": round(float(sub["solid_waste_ghg_t_km2_yr"].median()), 3),
                "median_pm25_4c": round(float(pm_sub.median()), 3) if len(pm_sub) else None,
            }
        )
    rows.sort(key=lambda r: r["median_solid_ghg"], reverse=True)

    asean = df[df["iso3c"].isin(ASEAN_ISO3)]
    pm_a = asean["pm25_4c_kg_km2_yr"].dropna()
    rows.append(
        {
            "region_id": "ASEAN_PEERS",
            "label": "ASEAN Countries (in Dataset)",
            "n_countries": int(len(asean)),
            "median_waste_density": round(float(asean["waste_density_kg_km2_day"].median()), 2),
            "mean_collection_rate": round(float(asean["collection_rate"].mean()), 4),
            "mean_pct_controlled": round(float(asean["pct_controlled"].mean()), 4),
            "mean_pct_unmanaged": round(float(asean["pct_unmanaged"].mean()), 4),
            "mean_pct_open_burn": round(float(asean["pct_open_burn"].mean()), 4),
            "median_solid_ghg": round(float(asean["solid_waste_ghg_t_km2_yr"].median()), 3),
            "median_pm25_4c": round(float(pm_a.median()), 3) if len(pm_a) else None,
        }
    )
    return rows


def compute_social_co_benefits(
    proj: dict[str, Any],
    area_km2: float,
    exposed_population: int,
) -> dict[str, Any]:
    traj_low = proj["low"]["trajectory"]
    traj_mid = proj["mid"]["trajectory"]

    cum_ghg_avoided_per_km2 = traj_mid[-1]["cumulative_ghg_t_km2"] - traj_low[-1]["cumulative_ghg_t_km2"]
    ghg_avoided_tons = cum_ghg_avoided_per_km2 * area_km2
    cars_removed_per_yr = (ghg_avoided_tons / 15.0) / 4.6  # EPA standard 4.6 t CO2e/car/yr

    cum_pm25_avoided_kg_km2 = traj_mid[-1]["cumulative_pm25_kg_km2"] - traj_low[-1]["cumulative_pm25_kg_km2"]
    pm25_avoided_tons = (cum_pm25_avoided_kg_km2 * area_km2) / 1000.0

    wcum_avoided_tons_km2 = traj_mid[-1]["cumulative_uncollected_tons_km2"] - traj_low[-1]["cumulative_uncollected_tons_km2"]
    uncollected_avoided_tons = wcum_avoided_tons_km2 * area_km2

    tip_mid = proj["mid"]["years_to_tipping_point"]
    tip_low = proj["low"]["years_to_tipping_point"]
    if tip_mid is None:
        years_bought = "Not Breached in BAU"
    elif tip_low is None:
        years_bought = f"Avoided >15y (vs {tip_mid:.1f}y BAU)"
    else:
        years_bought = round(tip_low - tip_mid, 2)

    return {
        "exposed_population": int(exposed_population),
        "area_km2": float(area_km2),
        "years_bought_back": years_bought,
        "ghg_avoided_15yr_tons": round(ghg_avoided_tons, 0),
        "equivalent_cars_removed_per_yr": round(cars_removed_per_yr, 0),
        "pm25_avoided_15yr_tons": round(pm25_avoided_tons, 1),
        "uncollected_waste_avoided_15yr_tons": round(uncollected_avoided_tons, 0),
    }


def make_charts(
    df: pd.DataFrame,
    cluster_res: dict[str, Any],
    primary_res: dict[str, Any],
    asean_pm25_df: pd.DataFrame,
    regional_summary: list[dict[str, Any]],
    prefecture_proj: dict[str, Any],
    social_pref: dict[str, Any],
    social_core: dict[str, Any],
    tipping_ghg: float,
    early_warning_ghg: float,
    phl_pm25_ref: float,
    phl_physics_pm25_ref: float,
    pm25_ridge_cv_r2: float,
) -> None:
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    sns.set_theme(style="whitegrid", font_scale=1.02)

    palette = {0: "#10b981", 1: "#f59e0b", 2: "#ef4444"}
    cl_names = {c["id"]: c["short_label"] for c in cluster_res["clusters"]}

    # Chart 1: EDA
    fig, axes = plt.subplots(1, 2, figsize=(14, 6), dpi=300)
    ax0 = axes[0]
    for cid in [0, 1, 2]:
        csub = df[df["cluster_id"] == cid]
        ax0.scatter(csub["waste_density_kg_km2_day"], csub["solid_waste_ghg_t_km2_yr"], c=palette[cid], label=cl_names[cid], alpha=0.75, s=48, edgecolors="white", linewidth=0.5)
    ax0.set_xscale("log"); ax0.set_yscale("log")
    ax0.set_xlabel("Waste Density (kg / km2 / day) [log scale]")
    ax0.set_ylabel("Solid Waste GHG 4A-4C (tons CO2e / km2 / yr) [log]")
    ax0.set_title("Waste Density vs. Solid Waste GHG (4A-4C)", fontweight="bold")
    for _, row in df[df["iso3c"].isin(PEER_ISO3)].iterrows():
        is_lao = row["iso3c"] == "LAO"
        ax0.annotate(row["iso3c"], (row["waste_density_kg_km2_day"], row["solid_waste_ghg_t_km2_yr"]), textcoords="offset points", xytext=(5, 4), fontsize=8.5, fontweight="bold" if is_lao else "normal", color="#1d4ed8" if is_lao else "#111827")
    ax0.legend(frameon=True, fontsize=9)

    ax1 = axes[1]
    sub_pm = df.dropna(subset=["pm25_4c_kg_km2_yr"]).copy()
    sub_pm = sub_pm[sub_pm["pm25_4c_kg_km2_yr"] > 0.05]
    for cid in [0, 1, 2]:
        csub = sub_pm[sub_pm["cluster_id"] == cid]
        ax1.scatter(csub["waste_density_kg_km2_day"], csub["pm25_4c_kg_km2_yr"], c=palette[cid], label=cl_names[cid], alpha=0.75, s=48, edgecolors="white", linewidth=0.5)
    ax1.set_xscale("log"); ax1.set_yscale("log")
    ax1.set_xlabel("Waste Density (kg / km2 / day) [log scale]")
    ax1.set_ylabel("EDGAR v8.1 PM2.5 4C (kg / km2 / yr) [log]")
    ax1.set_title("Waste Density vs. Waste Burning/Incin PM2.5 (4C)", fontweight="bold")
    for _, row in sub_pm[sub_pm["iso3c"].isin(PEER_ISO3)].iterrows():
        is_lao = row["iso3c"] == "LAO"
        ax1.annotate(row["iso3c"], (row["waste_density_kg_km2_day"], row["pm25_4c_kg_km2_yr"]), textcoords="offset points", xytext=(5, 4), fontsize=8.5, fontweight="bold" if is_lao else "normal", color="#1d4ed8" if is_lao else "#111827")
    ax1.legend(frameon=True, fontsize=9)
    fig.suptitle("Cross-Regional Empirical Relationship: Waste Density & Direct Waste Emissions", fontsize=13, fontweight="bold")
    fig.tight_layout()
    fig.savefig(ASSETS_DIR / "01_eda_waste_vs_emissions.png", dpi=300)
    plt.close(fig)

    # Chart 2: PCA 2D Cluster Scatter + Elbow/Silhouette
    fig, axes = plt.subplots(1, 2, figsize=(14, 6), dpi=300)
    ax = axes[0]
    for cmeta in cluster_res["clusters"]:
        cid = cmeta["id"]
        csub = df[df["cluster_id"] == cid]
        ax.scatter(csub["pca_x"], csub["pca_y"], c=cmeta["color"], label=f"{cmeta['short_label']} (n={cmeta['count']})", alpha=0.75, s=55, edgecolors="white", linewidth=0.6)
        ax.scatter(cmeta["pca_x"], cmeta["pca_y"], c=cmeta["color"], marker="X", s=220, edgecolors="black", linewidth=1.2, zorder=5)
    pca_offsets = {
        "LAO": (-16, 16),
        "KHM": (-14, -18),
        "IND": (-42, 4),
        "IDN": (6, 9),
        "VNM": (18, 8),
        "PHL": (-4, -26),
        "THA": (38, 6),
        "JPN": (8, 12),
        "KOR": (8, -10),
        "SGP": (-18, 12),
    }
    for _, row in df[df["iso3c"].isin(PEER_ISO3)].iterrows():
        iso = row["iso3c"]
        is_lao = iso == "LAO"
        dx, dy = pca_offsets.get(iso, (6, 4))
        arrow = dict(arrowstyle="-", color="#94a3b8", lw=0.7) if (abs(dx) > 10 or abs(dy) > 10) else None
        ax.annotate(
            iso,
            (row["pca_x"], row["pca_y"]),
            textcoords="offset points",
            xytext=(dx, dy),
            fontsize=9 if is_lao else 8.5,
            fontweight="bold",
            color="#1d4ed8" if is_lao else "#111827",
            arrowprops=arrow,
            zorder=6,
        )
    ev = cluster_res["pca_explained_variance"]
    ax.set_xlabel(f"PCA 1 ({ev[0]*100:.1f}% variance)")
    ax.set_ylabel(f"PCA 2 ({ev[1]*100:.1f}% variance)")
    ax.set_title("K-Means Clustering (k=3) on Core Waste Profiles", fontweight="bold")
    ax.legend(loc="best", fontsize=9)

    ax2 = axes[1]
    ks = [d["k"] for d in cluster_res["diagnostics"]]
    inertias = [d["inertia"] for d in cluster_res["diagnostics"]]
    sils = [d["silhouette"] for d in cluster_res["diagnostics"]]
    l1 = ax2.plot(ks, inertias, marker="o", color="#2563eb", linewidth=2, label="Inertia (Elbow)")
    ax2.set_xlabel("Number of Clusters (k)")
    ax2.set_ylabel("Within-Cluster Inertia", color="#2563eb")
    ax2.tick_params(axis="y", labelcolor="#2563eb")
    ax2b = ax2.twinx()
    l2 = ax2b.plot(ks, sils, marker="s", color="#10b981", linewidth=2, linestyle="--", label="Silhouette Score")
    ax2b.set_ylabel("Silhouette Score", color="#10b981")
    ax2b.tick_params(axis="y", labelcolor="#10b981")
    ax2.axvline(3, color="#ef4444", linestyle=":", linewidth=1.6)
    ax2.set_title(f"Cluster Validity (k=3 Silhouette = {cluster_res['silhouette_k3']:.3f})", fontweight="bold")
    lines_all = l1 + l2
    ax2.legend(lines_all, [l.get_label() for l in lines_all], loc="center right", fontsize=9)
    fig.tight_layout()
    fig.savefig(ASSETS_DIR / "02_clustering_pca_benchmarks.png", dpi=300)
    plt.close(fig)

    # Chart 3: Model Comparison + OOF Actual vs Predicted
    fig, axes = plt.subplots(1, 2, figsize=(14, 6), dpi=300)
    comp_df = pd.DataFrame(primary_res["comparison"])
    bars = axes[0].bar(comp_df["name"], comp_df["cv_r2"], yerr=comp_df["cv_r2_std"], capsize=4, color=["#64748b", "#2563eb", "#0ea5e9", "#8b5cf6"], edgecolor="black", linewidth=0.6)
    axes[0].set_ylim(0, 1.08)
    axes[0].set_ylabel("5-Fold Repeated CV R2 (log1p scale)")
    axes[0].set_title(f"Model Comparison on Solid Waste GHG (N={primary_res['n_samples']})", fontweight="bold")
    axes[0].tick_params(axis="x", rotation=15)
    for bar, val, std in zip(bars, comp_df["cv_r2"], comp_df["cv_r2_std"]):
        axes[0].text(bar.get_x() + bar.get_width() / 2, val + std + 0.025, f"{val:.3f}", ha="center", fontsize=9.5, fontweight="bold")

    ax_sc = axes[1]
    y_act = df["solid_waste_ghg_t_km2_yr"].to_numpy()
    y_oof = primary_res["oof_ridge_orig"]
    pos_mask = (y_act > 0.05) & (y_oof > 0.05)
    ax_sc.scatter(y_act[pos_mask], y_oof[pos_mask], alpha=0.72, c="#2563eb", s=45, edgecolors="white", label="Countries (OOF Ridge)")
    lao_row = df[df["iso3c"] == "LAO"].iloc[0]
    lao_llo = primary_res["laos_validation"]["predicted_leave_laos_out"]
    lao_err = primary_res["laos_validation"]["pct_error"]
    ax_sc.scatter([lao_row["solid_waste_ghg_t_km2_yr"]], [lao_llo], c="#ef4444", s=180, marker="*", zorder=6, label=f"Laos LLO (Act={lao_row['solid_waste_ghg_t_km2_yr']:.3f}, Pred={lao_llo:.3f}, Err={lao_err:.2f}%)")
    lo_lim = max(0.05, float(min(y_act[pos_mask].min(), y_oof[pos_mask].min())) * 0.7)
    hi_lim = float(max(y_act[pos_mask].max(), y_oof[pos_mask].max())) * 1.4
    ax_sc.plot([lo_lim, hi_lim], [lo_lim, hi_lim], "k--", linewidth=1.2, label="1:1 Ideal Line")
    ax_sc.set_xscale("log"); ax_sc.set_yscale("log")
    ax_sc.set_xlim([lo_lim, hi_lim]); ax_sc.set_ylim([lo_lim, hi_lim])
    ax_sc.set_xlabel("Actual Solid Waste GHG (tons CO2e / km2 / yr)")
    ax_sc.set_ylabel("Predicted Solid Waste GHG (tons CO2e / km2 / yr)")
    ax_sc.set_title("Out-of-Fold Actual vs. Predicted + Leave-Laos-Out", fontweight="bold")
    ax_sc.legend(fontsize=8.5)
    fig.tight_layout()
    fig.savefig(ASSETS_DIR / "03_model_comparison_validation.png", dpi=300)
    plt.close(fig)

    # Chart 4: Standardized Coefficients & Laos PM2.5 Physics Validation
    fig, axes = plt.subplots(1, 2, figsize=(14, 5.5), dpi=300)
    fi = pd.DataFrame(primary_res["selected_model"]["feature_importance"]).sort_values("standardized_coef")
    colors = ["#ef4444" if v > 0 else "#10b981" for v in fi["standardized_coef"]]
    axes[0].barh(fi["label"], fi["standardized_coef"], color=colors, edgecolor="black", linewidth=0.5)
    axes[0].axvline(0, color="black", linewidth=1.0)
    axes[0].set_xlabel("Standardized Ridge Coefficient (log1p GHG per +1 SD)")
    axes[0].set_title("Drivers of Solid Waste GHG (4A-4C)", fontweight="bold")
    for idx_b, (_, r_fi) in enumerate(fi.iterrows()):
        v = r_fi["standardized_coef"]
        offset = 0.03 if v >= 0 else -0.03
        axes[0].text(v + offset, idx_b, f"{v:+.3f}", va="center", ha="left" if v >= 0 else "right", fontsize=9, fontweight="bold")
    xmax = max(abs(fi["standardized_coef"].max()), abs(fi["standardized_coef"].min())) * 1.28
    axes[0].set_xlim(-xmax, xmax)

    fi_perm = pd.DataFrame(primary_res["selected_model"]["feature_importance"]).sort_values("permutation_importance")
    axes[1].barh(fi_perm["label"], fi_perm["permutation_importance"], xerr=fi_perm["permutation_std"], capsize=3, color="#2563eb", edgecolor="black", linewidth=0.5)
    axes[1].set_xlabel("Permutation Importance (R2 drop on 30 repeats)")
    axes[1].set_title("Permutation Importance & PM2.5 Layer", fontsize=11, fontweight="bold")
    axes[1].set_xlim(0, 1.95)
    lao_pm_row = asean_pm25_df[asean_pm25_df["iso3c"] == "LAO"].iloc[0]
    callout = (
        f"Bottom-Up Open-Burning PM2.5\n"
        f"(Wiedinmyer 2014 EF = 9.8 kg/t;\n"
        f"adopted after 4.C CV R2 = {pm25_ridge_cv_r2:.2f})\n"
        f"Laos: Physics {lao_pm_row['ef_pm25_kg_km2_yr']:.2f} vs EDGAR {lao_pm_row['pm25_4c_kg_km2_yr']:.2f}\n"
        f"(Note: WAWS totals ~5x EDGAR\n"
        f"inventories across regional peers)"
    )
    axes[1].text(0.97, 0.08, callout, transform=axes[1].transAxes, ha="right", va="bottom", fontsize=7.6, bbox={"boxstyle": "round,pad=0.42", "facecolor": "#eff6ff", "edgecolor": "#2563eb", "alpha": 0.96})
    fig.suptitle("Model Explainability & Physical Calibration", fontsize=13, fontweight="bold")
    fig.tight_layout()
    fig.savefig(ASSETS_DIR / "04_feature_importance.png", dpi=300)
    plt.close(fig)

    # Chart 5 (v2): Unified t=0 + 5-Year Ramp-Up + Legacy Inertia + Dry-Season PM2.5
    fig, axes = plt.subplots(1, 2, figsize=(14.5, 6), dpi=300)
    styles = {
        "low": {"label": "Low (Policy Action)", "color": "#10b981"},
        "mid": {"label": "Median (Vientiane BAU)", "color": "#f59e0b"},
        "high": {"label": "High (Urban Stress)", "color": "#ef4444"},
    }
    ax_ghg, ax_pm = axes[0], axes[1]
    for key, st in styles.items():
        sc = prefecture_proj[key]
        traj = sc["trajectory"]
        yrs = [p["year"] for p in traj]
        ghg_vals = [p["emission"] for p in traj]
        ghg_leg = [p["emission_with_legacy"] for p in traj]
        pm_ann = [p["pm25_kg_km2_yr"] for p in traj]
        pm_dry = [p["pm25_dry_season_rate_kg_km2_yr"] for p in traj]

        cross_tip = sc["years_to_tipping_point"]
        lbl_ghg = st["label"] + (f" (Cross: {cross_tip:.1f}y)" if cross_tip is not None else " (Below Benchmark)")
        ax_ghg.plot(yrs, ghg_vals, marker="o", markersize=4, linewidth=2.4, color=st["color"], label=lbl_ghg)
        ax_ghg.plot(yrs, ghg_leg, linestyle="--", linewidth=1.5, color=st["color"], alpha=0.75)

        ax_pm.plot(yrs, pm_ann, marker="o", markersize=4, linewidth=2.3, color=st["color"], label=f"{st['label']} (Annual Mean)")
        ax_pm.plot(yrs, pm_dry, linestyle=":", linewidth=1.6, color=st["color"], alpha=0.85, label=f"{st['label']} (Dry-Season Peak)" if key == "high" else None)

    ax_ghg.axvspan(0, 5, color="#e2e8f0", alpha=0.45, label="5-Year Policy Ramp-Up Window")
    ax_ghg.axhline(tipping_ghg, color="#991b1b", linestyle="--", linewidth=2.0, label=f"Empirical Critical Benchmark ({tipping_ghg:.1f})")
    ax_ghg.axhline(early_warning_ghg, color="#b45309", linestyle=":", linewidth=1.5, label=f"Early Warning P25 ({early_warning_ghg:.1f})")
    ax_ghg.set_xlabel("Projection Horizon (Years from Unified Baseline t=0)")
    ax_ghg.set_ylabel("Solid Waste GHG (tons CO2e / km2 / yr)")
    ax_ghg.set_title("Vientiane Prefecture: GHG (Solid=Ridge, Dashed=FOD Legacy)", fontweight="bold")
    ax_ghg.legend(loc="upper left", fontsize=8, frameon=True)
    ax_ghg.grid(True, alpha=0.4)

    ax_pm.axvspan(0, 5, color="#e2e8f0", alpha=0.45)
    ax_pm.axhline(phl_physics_pm25_ref, color="#991b1b", linestyle="--", linewidth=1.7, label=f"PHL Physics Benchmark ({phl_physics_pm25_ref:.1f} kg/km2/yr, same EF)")
    ax_pm.set_xlabel("Projection Horizon (Years from Unified Baseline t=0)")
    ax_pm.set_ylabel("Open-Burning PM2.5 Rate (kg / km2 / yr)")
    ax_pm.set_title("Vientiane Open-Burning PM2.5 (Solid=Annual, Dotted=Dry Peak)", fontweight="bold")
    ax_pm.legend(loc="upper left", fontsize=8, frameon=True)
    ax_pm.grid(True, alpha=0.4)

    fig.suptitle("Vientiane Capital 15-Year v2 Simulation (Unified t=0, 5y Ramp-Up, FOD Legacy & Dry-Season PM2.5)", fontsize=12.5, fontweight="bold")
    fig.tight_layout()
    fig.savefig(ASSETS_DIR / "05_vientiane_3level_projection.png", dpi=300)
    plt.close(fig)

    # Chart 9 (New): Cross-Regional Benchmark + Cumulative Uncollected Waste & Social Co-Benefits
    fig, axes = plt.subplots(1, 2, figsize=(14.5, 6), dpi=300)
    reg_df = pd.DataFrame(regional_summary).sort_values("median_solid_ghg", ascending=True)
    y_r = np.arange(len(reg_df))
    bar_cols = ["#1d4ed8" if r == "ASEAN_PEERS" else ("#ef4444" if g >= tipping_ghg else "#64748b") for r, g in zip(reg_df["region_id"], reg_df["median_solid_ghg"])]
    axes[0].barh(reg_df["label"], reg_df["median_solid_ghg"], color=bar_cols, edgecolor="black", linewidth=0.5)
    axes[0].axvline(tipping_ghg, color="#991b1b", linestyle="--", linewidth=1.6, label=f"Empirical Critical Benchmark ({tipping_ghg:.1f})")
    axes[0].set_xlabel("Median Solid Waste GHG (tons CO2e / km2 / yr)")
    axes[0].set_title("Cross-Regional Benchmarking (World Bank Regions + ASEAN)", fontweight="bold")
    for i_r, (_, rr) in enumerate(reg_df.iterrows()):
        axes[0].text(rr["median_solid_ghg"] + 0.8, i_r, f"{rr['median_solid_ghg']:.1f} (n={int(rr['n_countries'])}, Ctrl={rr['mean_pct_controlled']*100:.0f}%)", va="center", fontsize=8.5, fontweight="bold")
    axes[0].set_xlim(0, reg_df["median_solid_ghg"].max() * 1.45)
    axes[0].legend(loc="lower right", fontsize=8.5)

    ax_w = axes[1]
    for key, st in styles.items():
        traj = prefecture_proj[key]["trajectory"]
        yrs = [p["year"] for p in traj]
        w_cum = [p["cumulative_uncollected_tons_km2"] for p in traj]
        ax_w.plot(yrs, w_cum, marker="o", markersize=4, linewidth=2.3, color=st["color"], label=f"{st['label']} (Yr15: {w_cum[-1]:.0f} t/km2)")
    ax_w.set_xlabel("Projection Horizon (Years)")
    ax_w.set_ylabel("Cumulative Uncollected Waste W_cum (tons / km2)")
    ax_w.set_title("Cumulative Uncollected Waste & 15-Yr Social Co-Benefits", fontweight="bold")
    ax_w.legend(loc="upper left", fontsize=8.5)
    ax_w.grid(True, alpha=0.4)

    social_txt = (
        f"Policy Action vs. BAU (15-Yr Cumulative Impact):\n"
        f"• Prefecture (997k pop, 3,920 km2):\n"
        f"  - Avoided GHG: {social_pref['ghg_avoided_15yr_tons']:,.0f} t CO2e (~{social_pref['equivalent_cars_removed_per_yr']:,.0f} cars/yr)\n"
        f"  - Avoided PM2.5: {social_pref['pm25_avoided_15yr_tons']:,.1f} tons | Uncollected: {social_pref['uncollected_waste_avoided_15yr_tons']:,.0f} t\n"
        f"• 4-District Urban Core (380k pop, 348 km2):\n"
        f"  - Avoided GHG: {social_core['ghg_avoided_15yr_tons']:,.0f} t CO2e | Avoided PM2.5: {social_core['pm25_avoided_15yr_tons']:,.1f} tons"
    )
    ax_w.text(0.03, 0.72, social_txt, transform=ax_w.transAxes, ha="left", va="top", fontsize=8, bbox={"boxstyle": "round,pad=0.45", "facecolor": "#ecfdf5", "edgecolor": "#10b981", "alpha": 0.94})
    fig.suptitle("Cross-Regional Benchmarks & Vientiane Social Co-Benefits (Innovation for Better Society)", fontsize=12.5, fontweight="bold")
    fig.tight_layout()
    fig.savefig(ASSETS_DIR / "09_cross_regional_and_social_impact.png", dpi=300)
    plt.close(fig)


def main() -> None:
    WEB_DATA_DIR.mkdir(parents=True, exist_ok=True)
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)

    df = pd.read_csv(PROCESSED_DIR / "clean_merged_dataset.csv")
    n_clean_cols = int(df.shape[1])
    vte_ref = json.loads((PROCESSED_DIR / "vientiane_reference.json").read_text(encoding="utf-8"))

    df["log_waste_density"] = np.log1p(df["waste_density_kg_km2_day"])
    df["log_solid_ghg"] = np.log1p(df["solid_waste_ghg_t_km2_yr"])

    # 1. Clustering & Cross-Regional Summary
    cluster_res = run_clustering(df)
    df["cluster_id"] = cluster_res["semantic_labels"]
    df["pca_x"] = cluster_res["pca_coords"][:, 0]
    df["pca_y"] = cluster_res["pca_coords"][:, 1]
    regional_summary = build_regional_summary(df)

    # 2. Primary Model (B_phys_5)
    primary_res = evaluate_models_cv(df, PRIMARY_FEATURES, "solid_waste_ghg_t_km2_yr")
    df_no_micro = df[~df["is_microstate"]].reset_index(drop=True)
    primary_no_micro = evaluate_models_cv(df_no_micro, PRIMARY_FEATURES, "solid_waste_ghg_t_km2_yr")

    # 3. Honest Diagnostic on raw EDGAR v8.1 PM2.5 4.C
    df_pm = df.dropna(subset=["pm25_4c_kg_km2_yr"]).reset_index(drop=True)
    pm_diag_res = evaluate_models_cv(df_pm, PM25_DIAG_FEATURES, "pm25_4c_kg_km2_yr")

    # 4. Physics-Based Open-Burning PM2.5 Validation on ASEAN + Laos
    asean_pm = df[df["iso3c"].isin(ASEAN_PM25_PEERS)][
        ["iso3c", "country_name", "waste_density_kg_km2_day", "pct_open_burn", "pm25_4c_kg_km2_yr"]
    ].copy()
    asean_pm["ef_pm25_kg_km2_yr"] = (
        365.0 * asean_pm["waste_density_kg_km2_day"] * asean_pm["pct_open_burn"] * EF_PM25_OPEN_BURN
    )
    lao_pm_row = asean_pm[asean_pm["iso3c"] == "LAO"].iloc[0]
    lao_pm_err = abs(lao_pm_row["ef_pm25_kg_km2_yr"] - lao_pm_row["pm25_4c_kg_km2_yr"]) / lao_pm_row["pm25_4c_kg_km2_yr"] * 100.0
    phl_pm25_ref = float(asean_pm[asean_pm["iso3c"] == "PHL"]["pm25_4c_kg_km2_yr"].iloc[0])
    phl_physics_pm25_ref = float(asean_pm[asean_pm["iso3c"] == "PHL"]["ef_pm25_kg_km2_yr"].iloc[0])

    crit_cluster = next(c for c in cluster_res["clusters"] if c["id"] == 2)
    tipping_ghg = float(crit_cluster["centroid"]["solid_waste_ghg_median"])
    early_warning_ghg = float(crit_cluster["centroid"]["solid_waste_ghg_p25"])

    # 5. Unified t=0 + 5-Year Ramp-Up Scenarios for Dual Spatial Views
    base_state = {
        "collection_rate": float(vte_ref["collection_rate"]),      # 0.48
        "pct_open_dump": 0.20,
        "pct_landfill": float(vte_ref["pct_landfill"]),            # 0.50
        "pct_controlled": float(vte_ref["pct_recycle"]),           # 0.10
        "pct_open_burn": float(vte_ref["pct_open_burn_proxy"]),    # 0.236
    }

    scenarios_cfg = {
        "low": {
            "label": "Low (Policy Action)",
            "growth_rate": 0.020,
            "per_capita_growth": 0.005,
            "ramp_years": 5,
            "collection_rate": 0.85,
            "pct_open_burn": 0.04,
            "pct_open_dump": 0.05,
            "pct_landfill": 0.35,
            "pct_controlled": 0.55,
        },
        "mid": {
            "label": "Median (Vientiane BAU)",
            "growth_rate": 0.035,
            "per_capita_growth": 0.012,
            "ramp_years": 5,
            "collection_rate": 0.52,
            "pct_open_burn": float(vte_ref["pct_open_burn_proxy"]),
            "pct_open_dump": 0.20,
            "pct_landfill": 0.50,
            "pct_controlled": 0.12,
        },
        "high": {
            "label": "High (Urban Stress)",
            "growth_rate": 0.048,
            "per_capita_growth": 0.018,
            "ramp_years": 5,
            "collection_rate": 0.40,
            "pct_open_burn": 0.42,
            "pct_open_dump": 0.35,
            "pct_landfill": 0.45,
            "pct_controlled": 0.05,
        },
    }

    vte_area_pref = 3920.0
    vte_wd_pref = round((vte_ref["total_msw_tons_year"] * 1000.0) / (vte_area_pref * 365.0), 2)
    core_meta = vte_ref["urban_core_4_districts"]
    vte_area_core = float(core_meta["area_km2"])
    vte_wd_core = round(float(core_meta["pop_density_km2"]) * float(vte_ref["msw_kg_per_capita_day"]), 2)

    def build_proj_bundle(base_wd: float) -> dict[str, Any]:
        out: dict[str, Any] = {}
        for skey, sc in scenarios_cfg.items():
            traj = simulate_v2_trajectory(
                primary_res["selected_model"],
                base_waste_density_kg_km2_day=base_wd,
                base_state=base_state,
                target_state=sc,
                growth_rate=sc["growth_rate"],
                per_capita_growth=sc["per_capita_growth"],
                ramp_years=sc["ramp_years"],
                years=15,
            )
            out[skey] = {
                "years_to_tipping_point": compute_crossing_year(traj, tipping_ghg, "emission"),
                "years_to_tipping_point_legacy": compute_crossing_year(traj, tipping_ghg, "emission_with_legacy"),
                "years_to_early_warning": compute_crossing_year(traj, early_warning_ghg, "emission"),
                "year0_ghg": traj[0]["emission"],
                "year15_ghg": traj[-1]["emission"],
                "year15_ghg_legacy": traj[-1]["emission_with_legacy"],
                "year15_cumulative_ghg": traj[-1]["cumulative_ghg_t_km2"],
                "year0_pm25": traj[0]["pm25_kg_km2_yr"],
                "year15_pm25": traj[-1]["pm25_kg_km2_yr"],
                "year15_pm25_dry_peak": traj[-1]["pm25_dry_season_rate_kg_km2_yr"],
                "year15_cumulative_uncollected_tons_km2": traj[-1]["cumulative_uncollected_tons_km2"],
                "trajectory": traj,
            }
        return out

    prefecture_proj = build_proj_bundle(vte_wd_pref)
    urban_core_proj = build_proj_bundle(vte_wd_core)

    social_pref = compute_social_co_benefits(prefecture_proj, vte_area_pref, int(vte_ref["population"]))
    social_core = compute_social_co_benefits(urban_core_proj, vte_area_core, int(core_meta["population"]))

    print("=== VIENTIANE PREFECTURE v2 SCENARIOS (Unified t=0, 5y Ramp-Up) ===")
    for skey in ["low", "mid", "high"]:
        sp = prefecture_proj[skey]
        print(
            f"  {skey:4s}: GHG {sp['year0_ghg']:.2f} -> {sp['year15_ghg']:.2f} (legacy: {sp['year15_ghg_legacy']:.2f}) t/km2/yr "
            f"| Tip@{tipping_ghg:.2f}: {sp['years_to_tipping_point']}y | PM2.5 {sp['year0_pm25']:.1f} -> {sp['year15_pm25']:.1f} (dry: {sp['year15_pm25_dry_peak']:.1f})"
        )
    print("\n=== VIENTIANE 4-DISTRICT URBAN CORE v2 SCENARIOS ===")
    for skey in ["low", "mid", "high"]:
        sp = urban_core_proj[skey]
        print(
            f"  {skey:4s}: GHG {sp['year0_ghg']:.2f} -> {sp['year15_ghg']:.2f} t/km2/yr | PM2.5 {sp['year0_pm25']:.1f} -> {sp['year15_pm25']:.1f} kg/km2/yr"
        )
    print("\n=== SOCIAL CO-BENEFITS (Policy vs BAU, 15y) ===")
    print("  Prefecture:", social_pref)
    print("  Urban Core:", social_core)

    df["predicted_emission"] = primary_res["full_pred_orig"]
    df["physics_pm25_kg_km2_yr"] = 365.0 * df["waste_density_kg_km2_day"] * df["pct_open_burn"] * EF_PM25_OPEN_BURN

    # 6. Generate charts (01..05, 09)
    pm25_ridge_cv_r2 = next(r["cv_r2"] for r in pm_diag_res["comparison"] if r["name"] == "Ridge")
    make_charts(
        df,
        cluster_res,
        primary_res,
        asean_pm,
        regional_summary,
        prefecture_proj,
        social_pref,
        social_core,
        tipping_ghg,
        early_warning_ghg,
        phl_pm25_ref,
        phl_physics_pm25_ref,
        pm25_ridge_cv_r2,
    )
    if "--charts-only" in sys.argv[1:]:
        print("[DONE] --charts-only complete (model_artifacts.json & report preserved).")
        return

    # 7. Export model_artifacts.json preserving all Section 4 keys + v2 enrichments
    countries_payload = []
    for _, row in df.iterrows():
        countries_payload.append(
            {
                "iso3": row["iso3c"],
                "name": row["country_name"],
                "region_id": row["region_id"],
                "income_id": row["income_id"],
                "msw_survey_year": int(row["msw_survey_year"]) if pd.notna(row["msw_survey_year"]) else None,
                "is_microstate": bool(row["is_microstate"]),
                "is_peer": row["iso3c"] in PEER_ISO3,
                "cluster_id": int(row["cluster_id"]),
                "pca_x": round(float(row["pca_x"]), 4),
                "pca_y": round(float(row["pca_y"]), 4),
                "pop_density": round(float(row["pop_density"]), 3),
                "urban_growth_rate": round(float(row["urban_growth_rate"]), 5),
                "msw_kg_per_capita_day": round(float(row["msw_kg_per_capita_day"]), 4),
                "waste_density": round(float(row["waste_density_kg_km2_day"]), 3),
                "pct_open_burn": round(float(row["pct_open_burn"]), 4),
                "pct_open_dump": round(float(row["pct_open_dump"]), 4),
                "pct_unmanaged": round(float(row["pct_unmanaged"]), 4),
                "pct_landfill": round(float(row["pct_landfill"]), 4),
                "pct_recycle": round(float(row["pct_recycle"]), 4),
                "pct_incineration": round(float(row["pct_incineration"]), 4),
                "pct_controlled": round(float(row["pct_controlled"]), 4),
                "collection_rate": round(float(row["collection_rate"]), 4),
                "comp_organic_pct": round(float(row["comp_organic_pct"]), 4) if pd.notna(row["comp_organic_pct"]) else None,
                "comp_plastic_pct": round(float(row["comp_plastic_pct"]), 4) if pd.notna(row["comp_plastic_pct"]) else None,
                "actual_emission": round(float(row["solid_waste_ghg_t_km2_yr"]), 4),
                "predicted_emission": round(float(row["predicted_emission"]), 4),
                "actual_pm25": round(float(row["pm25_4c_kg_km2_yr"]), 4) if pd.notna(row["pm25_4c_kg_km2_yr"]) else None,
                "physics_pm25": round(float(row["physics_pm25_kg_km2_yr"]), 4),
            }
        )

    asean_ref_records = [
        {
            "iso3": r["iso3c"],
            "name": r["country_name"],
            "waste_density": round(float(r["waste_density_kg_km2_day"]), 2),
            "pct_open_burn": round(float(r["pct_open_burn"]), 4),
            "edgar_pm25_4c_kg_km2_yr": round(float(r["pm25_4c_kg_km2_yr"]), 3),
            "physics_pm25_kg_km2_yr": round(float(r["ef_pm25_kg_km2_yr"]), 3),
        }
        for _, r in asean_pm.iterrows()
    ]

    lao_row = df[df["iso3c"] == "LAO"].iloc[0]

    artifacts = {
        "meta": {
            "version": "v2-full-scope",
            "scale": "country_level_model_with_dual_vientiane_city_presets",
            "sample_size": int(primary_res["n_samples"]),
            "pm25_edgar_sample_size": int(pm_diag_res["n_samples"]),
            "target_metric": "solid_waste_ghg_t_km2_yr",
            "target_unit": "tons CO2e / km2 / year",
            "target_ipcc_scope": "IPCC 2006 4.A (Solid Waste Disposal) + 4.B (Biological Treatment) + 4.C (Incineration & Open Burning); excludes 4.D Wastewater",
            "secondary_air_pollution_layer": "Multi-Pollutant Open-Burning Physics Engine (PM2.5, PM10, BC, CO; Wiedinmyer et al. 2014 / IPCC 2006), annual + dry-season peak",
            "data_vintage": "World Bank What a Waste 2.0 (~2015-2019) aligned with EDGAR 2017-2019 3-year mean; validated out-of-time on EDGAR 2024",
            "random_state": RANDOM_STATE,
            "generated_at": datetime.now(timezone.utc).isoformat(),
        },
        "model_comparison": primary_res["comparison"],
        "selected_model": primary_res["selected_model"],
        "air_pollutants_ef": {
            "source": "Wiedinmyer et al. (2014) ES&T / IPCC 2006 Vol. 5",
            "kg_per_kg_burned": AIR_POLLUTANTS_EF,
            "kg_per_ton_burned": {k: round(v * 1000.0, 2) for k, v in AIR_POLLUTANTS_EF.items()},
            "dry_season_peak_multiplier": DRY_SEASON_PEAK_MULTIPLIER,
            "pm25_warning_benchmark_kg_km2_yr": round(phl_pm25_ref, 3),
            "pm25_critical_urban_benchmark_kg_km2_yr": 150.0,
        },
        "legacy_decay_config": {
            "method": "IPCC First-Order Decay (FOD) two-pool organic lag + 100-yr pre-baseline spin-up",
            "spin_up_years": 100,
            "organic_fast_share": ORGANIC_FAST_SHARE,
            "paper_slow_share": PAPER_SLOW_SHARE,
            "half_life_fast_yrs": HALF_LIFE_FAST_YRS,
            "half_life_slow_yrs": HALF_LIFE_SLOW_YRS,
            "ridge_equilibrium_weight": 0.65,
            "fod_legacy_weight": 0.35,
            "ramp_years": 5,
        },
        "open_burning_pm25_engine": {
            "formula": "pm25_kg_km2_yr = 365 * waste_density_kg_km2_day * pct_open_burn * ef_pm25_kg_per_kg_burned",
            "ef_pm25_kg_per_kg_burned": EF_PM25_OPEN_BURN,
            "ef_pm25_kg_per_ton_burned": 9.8,
            "source": "Wiedinmyer et al. (2014) ES&T / IPCC 2006 Vol. 5",
            "target_unit": "kg PM2.5 / km2 / year",
            "pm25_reference_high_benchmark": round(phl_pm25_ref, 3),
            "pm25_reference_high_label": "Philippines EDGAR 4.C (29.89 kg PM2.5/km2/yr)",
            "pm25_reference_phl_physics_kg_km2_yr": round(phl_physics_pm25_ref, 3),
            "accounting_note": "Bottom-up Wiedinmyer (2014) physical accounting from World Bank MSW & burn proxy yields ~5.25x global median (3.8x-36.9x across non-LAO ASEAN peers) vs EDGAR 4.C inventories; Laos's close numerical match (3.81 vs 3.75) reflects lower national MSW at disposal site offsetting inventory scale.",
            "laos_physics_validation": {
                "edgar_4c_actual_kg_km2_yr": round(float(lao_pm_row["pm25_4c_kg_km2_yr"]), 4),
                "physics_predicted_kg_km2_yr": round(float(lao_pm_row["ef_pm25_kg_km2_yr"]), 4),
                "pct_error": round(float(lao_pm_err), 2),
            },
            "asean_edgar_reference": asean_ref_records,
        },
        "pm25_regression_diagnostic": {
            "status": "rejected_for_extrapolation_documented_transparently",
            "sample_size": int(pm_diag_res["n_samples"]),
            "reason": "Cross-country EDGAR v8.1 4.C mixes strictly filtered HIC incinerators with microstate hubs (SGP/HKG/MAC) and omits IND, yielding negative cross-validated R2.",
            "model_comparison": pm_diag_res["comparison"],
            "laos_validation": pm_diag_res["laos_validation"],
        },
        "benchmarks": {
            "tipping_point_value": tipping_ghg,
            "early_warning_value": early_warning_ghg,
            "tipping_point_definition": f"Empirical reference benchmark: median Solid Waste GHG (tons CO2e/km2/yr) in High-Density / Low-Control Stress Cluster (Cluster 2); 25th percentile ({early_warning_ghg:.2f}) used as Early Warning reference",
            "empirical_critical_reference": tipping_ghg,
            "empirical_critical_reference_definition": f"Cluster 2 (High-Density / Low-Control Stress) median GHG ({tipping_ghg:.3f} t CO2e/km2/yr); empirical reference benchmark only (K-Means includes log_solid_ghg, so not an exogenous planetary threshold)",
            "clusters": cluster_res["clusters"],
            "regional_summary": regional_summary,
            "countries": countries_payload,
        },
        "scenarios_presets": scenarios_cfg,
        "laos_validation": {
            "country_actual_ghg_t_km2_yr": round(float(lao_row["solid_waste_ghg_t_km2_yr"]), 4),
            "country_actual_pm25_kg_km2_yr": round(float(lao_row["pm25_4c_kg_km2_yr"]), 4),
            "solid_waste_ghg": primary_res["laos_validation"],
            "open_burning_pm25_physics": {
                "actual": round(float(lao_pm_row["pm25_4c_kg_km2_yr"]), 4),
                "predicted_physics": round(float(lao_pm_row["ef_pm25_kg_km2_yr"]), 4),
                "pct_error": round(float(lao_pm_err), 2),
            },
        },
        "vientiane_baseline": {
            "city_name": "Vientiane Capital Prefecture",
            "source": vte_ref["source"],
            "population": vte_ref["population"],
            "administrative_area_km2": vte_area_pref,
            "pop_density_km2": round(vte_ref["population"] / vte_area_pref, 2),
            "msw_kg_per_capita_day": vte_ref["msw_kg_per_capita_day"],
            "waste_density_kg_km2_day": round(vte_wd_pref, 2),
            "collection_rate": base_state["collection_rate"],
            "pct_open_burn": base_state["pct_open_burn"],
            "pct_open_dump": base_state["pct_open_dump"],
            "pct_landfill": base_state["pct_landfill"],
            "pct_controlled": base_state["pct_controlled"],
            "composition": vte_ref["composition"],
            "raw_city_treatment": {
                "controlled_landfill": 0.50,
                "recycling": 0.10,
                "unaccounted_for": 0.40,
                "note": "Half of 40% unaccounted modeled as informal open dumping (0.20) alongside 0.236 open-burning proxy.",
            },
            "urban_growth_rate": round(float(lao_row["urban_growth_rate"]), 5),
            "scenario_projections": prefecture_proj,
        },
        "vientiane_spatial_presets": {
            "prefecture": {
                "label": "Vientiane Capital Prefecture (3,920 km2)",
                "area_km2": vte_area_pref,
                "population": int(vte_ref["population"]),
                "pop_density_km2": round(vte_ref["population"] / vte_area_pref, 2),
                "base_waste_density_kg_km2_day": round(vte_wd_pref, 2),
                "scenario_projections": prefecture_proj,
            },
            "urban_core": {
                "label": "Vientiane 4-District Urban Core (348 km2)",
                "districts": core_meta["districts"],
                "area_km2": vte_area_core,
                "population": int(core_meta["population"]),
                "pop_density_km2": float(core_meta["pop_density_km2"]),
                "base_waste_density_kg_km2_day": round(vte_wd_core, 2),
                "scenario_projections": urban_core_proj,
            },
        },
        "social_impact_comparison": {
            "prefecture": social_pref,
            "urban_core": social_core,
        },
        "clustering_diagnostics": {
            "feature_set": cluster_res["features"],
            "k_sweep": cluster_res["diagnostics"],
            "pca_explained_variance": cluster_res["pca_explained_variance"],
            "sensitivity_no_microstates": {
                "n_samples_primary": primary_no_micro["n_samples"],
                "primary_comparison": primary_no_micro["comparison"],
            },
        },
        "emission_factors": {
            "source_open_burning": "Wiedinmyer et al. (2014) ES&T / IPCC 2006 Vol. 5",
            "pm25_open_burning_kg_per_ton_waste": 9.8,
            "pm10_open_burning_kg_per_ton_waste": 11.9,
            "bc_open_burning_kg_per_ton_waste": 0.65,
            "co_open_burning_kg_per_ton_waste": 38.0,
            "co2e_open_burning_t_per_ton_waste": 0.45,
            "ch4_open_dump_kg_per_ton_waste": 32.0,
        },
    }

    out_json = WEB_DATA_DIR / "model_artifacts.json"
    # Preserve downstream extension keys (e.g., entropy_and_stochastic_analysis from raw-only Step 05)
    # when re-running offline steps (make run-offline) while 03/07 overwrite their own keys cleanly.
    if out_json.exists():
        prev_artifacts = json.loads(out_json.read_text(encoding="utf-8"))
        for ext_key in ("stress_test_summary", "entropy_and_stochastic_analysis", "scientific_hardening"):
            if ext_key in prev_artifacts:
                artifacts[ext_key] = prev_artifacts[ext_key]

    artifacts_clean = sanitize_for_json(artifacts)
    out_json.write_text(
        json.dumps(artifacts_clean, indent=2, ensure_ascii=False, allow_nan=False),
        encoding="utf-8",
    )
    print(f"\n[SAVE] {out_json} ({out_json.stat().st_size:,} bytes)")

    # 8. Update phase2_modeling_report.md
    report_lines = [
        "# Phase 2 Modeling & Validation Report (v2 Full-Scope, Real Data Only)",
        f"Generated (UTC): {datetime.now(timezone.utc).isoformat()}\n",
        "## 1. Dataset Scope & v2 Enhancements",
        f"- Clean dataset: `ds-pipeline/data/processed/clean_merged_dataset.csv` (`N = {primary_res['n_samples']}` countries x `{n_clean_cols}` cols; `N = {pm_diag_res['n_samples']}` with EDGAR v8.1 PM2.5 `4.C`)",
        "- **Primary Statistical Target (`y1`):** `solid_waste_ghg_t_km2_yr` — EDGAR AR5 GHG `4.A + 4.B + 4.C` (2017–2019 mean, excluding `4.D Wastewater`), `tons CO2e / km2 / yr`",
        f"- **Multi-Pollutant Air-Pollution Layer (`y2`):** Bottom-up open-burning physical accounting via Wiedinmyer et al. (2014) (`PM2.5` 9.8 kg/t, `PM10` 11.9 kg/t, `BC` 0.65 kg/t, `CO` 38.0 kg/t + Dry-Season Peak `2.0x`), adopted after raw EDGAR `4.C` regression failed CV (`R2 = {pm25_ridge_cv_r2:.4f}`). Note: bottom-up physical totals differ systematically from national EDGAR inventories across peers (`~5.25x` global median; Laos check `{lao_pm_row['ef_pm25_kg_km2_yr']:.2f}` vs EDGAR `{lao_pm_row['pm25_4c_kg_km2_yr']:.2f}` reflects Laos's lower national MSW-at-disposal intensity).",
        "- **Unified `t=0` + 5-Yr Ramp-Up + FOD Legacy Decay:** Uses Vientiane's real composition (`64%` organic, `7%` paper) with `t1/2 = 4y / 12y`, `100-yr` steady-state spin-up, and dynamic `c(t)`.\n",
        "## 2. K-Means Clustering (`k=3`) & Cross-Regional Benchmarks",
        f"- Silhouette (`k=3`): `{cluster_res['silhouette_k3']:.4f}` | PCA 2D Variance: `{sum(cluster_res['pca_explained_variance'])*100:.1f}%`",
        f"- Global Empirical Critical Benchmark: **`{tipping_ghg:.3f} t CO2e/km2/yr`** (Cluster 2 Median) | Early Warning: **`{early_warning_ghg:.3f}`** (Cluster 2 P25)\n",
        "| Region | N | Med Waste Dens | Mean Coll | Mean Controlled | Mean Open Burn | Med Solid GHG |",
        "|---|---:|---:|---:|---:|---:|---:|",
    ]
    for rr in regional_summary:
        report_lines.append(
            f"| {rr['label']} | {rr['n_countries']} | {rr['median_waste_density']} | {rr['mean_collection_rate']*100:.1f}% | {rr['mean_pct_controlled']*100:.1f}% | {rr['mean_pct_open_burn']*100:.1f}% | {rr['median_solid_ghg']} |"
        )

    report_lines.append(f"\n## 3. Primary Model: `B_phys_5` Solid Waste GHG (4A–4C) (`N = {primary_res['n_samples']}`)\n")
    report_lines.append("| Model | CV R2 (log) | Std | Train R2 (log) | CV RMSE (log) | CV Med APE (%) |")
    report_lines.append("|---|---:|---:|---:|---:|---:|")
    for row in primary_res["comparison"]:
        report_lines.append(
            f"| {row['name']} | {row['cv_r2']:.4f} | {row['cv_r2_std']:.4f} | {row['train_r2_log']:.4f} | {row['cv_rmse_log']:.4f} | {row['cv_median_ape']:.1f}% |"
        )
    ridge_row_cmp = next(r for r in primary_res["comparison"] if r["name"] == "Ridge")
    report_lines.append(f"\n- **Leave-Laos-Out Validation:** `{primary_res['laos_validation']}`")
    report_lines.append(
        f"- **Methodological Notes:** (1) On the unlogged raw scale across all 126 countries including extreme-density microstates (`SGP/HKG/MAC`), Ridge `cv_r2_orig = {ridge_row_cmp['cv_r2_orig']:.4f}` and `cv_mape = {ridge_row_cmp['cv_mape']:.1f}%`, motivating the `log1p` formulation and microstate sensitivity check; "
        "(2) `collection_rate` has a positive standardized coefficient (`+0.2436`) while `pct_controlled` is negative (`-0.2771`), indicating collection must be coupled with controlled recovery rather than routing organics into open dumps/uncontrolled landfills; "
        "(3) `cumulative_ghg_t_km2`, `cumulative_pm25_kg_km2`, and `cumulative_uncollected_tons_km2` equal `0.0` at `t=0` (baseline snapshot) and accumulate strictly over the `15` annual forecast intervals `t = 1..15`.\n"
    )

    report_lines.append("## 4. Vientiane 15-Year v2 Scenarios (Unified t=0, 5y Ramp-Up, Legacy + Multi-Pollutant)\n")
    for title_sp, proj_sp, soc_sp in [
        ("Vientiane Prefecture (3,920 km2, 997k pop)", prefecture_proj, social_pref),
        ("Vientiane 4-District Urban Core (348 km2, 380k pop)", urban_core_proj, social_core),
    ]:
        report_lines.append(f"### {title_sp}")
        report_lines.append("| Scenario | Yr0 -> Yr15 GHG (Ridge) | Yr15 GHG (Legacy) | Benchmark Yr | Yr15 Cum GHG | Yr0 -> Yr15 PM2.5 | Yr15 Dry Peak PM2.5 | Yr15 W_cum (t/km2) |")
        report_lines.append("|---|---:|---:|---:|---:|---:|---:|---:|")
        for skey in ["low", "mid", "high"]:
            sp = proj_sp[skey]
            report_lines.append(
                f"| {scenarios_cfg[skey]['label']} | {sp['year0_ghg']:.2f} -> {sp['year15_ghg']:.2f} | {sp['year15_ghg_legacy']:.2f} | {sp['years_to_tipping_point']} | {sp['year15_cumulative_ghg']:.1f} | {sp['year0_pm25']:.1f} -> {sp['year15_pm25']:.1f} | {sp['year15_pm25_dry_peak']:.1f} | {sp['year15_cumulative_uncollected_tons_km2']:.1f} |"
            )
        report_lines.append(f"- **Social Co-Benefits (Policy vs BAU, 15y):** `{soc_sp}`\n")

    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    rep_path = REPORTS_DIR / "phase2_modeling_report.md"
    rep_path.write_text("\n".join(report_lines) + "\n", encoding="utf-8")
    print(f"[SAVE] {rep_path}")


if __name__ == "__main__":
    main()
