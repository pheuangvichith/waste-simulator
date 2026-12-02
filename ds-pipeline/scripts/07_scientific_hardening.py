#!/usr/bin/env python3
"""
Step 07: Scientific Hardening & Peer-Review Defensibility Suite (v1.7-ds-hardened).

Addresses rigorous scientific & statistical review criteria:
  1. Area-Decoupled & Confounder Sensitivity Audit (N=126, 5x10 Nested RidgeCV):
       Matches 02_train_and_export.py identically with nested RidgeCV across
       Total GHG ~ Total MSW (no shared area denominator), + log(Area),
       intensity GHG/ton, and Income/Region fixed-effect controls.
  2. True IPCC 2006 Tier-2 Stoichiometric Process Cross-Check:
       Independent physics simulation (food/yard/paper/wood DOC pools, DOCf, MCF,
       F=0.5, 16/12, GWP=28, strict mass conservation) across Vientiane Prefecture,
       Urban Core (retaining compact 16-pt trajectories), and Laos national baseline.
  3. Bootstrap 95% Parameter CI & Full 95% Prediction Intervals (B=1,000, t=0..15):
       Computes exact deterministic Ridge point, 95% Param CI [p025..p975] of the
       conditional median (bit-identical to Step 03 Axis 2), and Full 95% Cross-Country
       Prediction Interval [pred_pi_p025, pred_pi_p975] via 10 OOF RidgeCV log1p
       residuals per bootstrap draw (10,000 draws/year).
  4. Training Extrapolation Bounds & City / Trajectory Classification:
       Flags every location and 15-yr Vientiane trajectory against P95 = 1,014.49 kg/km2/day.

Outputs:
  - ds-pipeline/data/processed/scientific_hardening_results.json
  - docs/reports/phase2_scientific_hardening_report.md
  - presentation-assets/charts/13_scientific_hardening_ipcc_and_decoupling.png (300 DPI)
  - web-simulator/src/data/model_artifacts.json (updates ONLY key #18 'scientific_hardening')
  - web-simulator/src/data/geo_engine_presets.json (updates extrapolation_bounds & per-city status)
"""

from __future__ import annotations

import copy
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
from sklearn.impute import SimpleImputer
from sklearn.linear_model import GammaRegressor, Ridge, RidgeCV, TweedieRegressor
from sklearn.metrics import mean_absolute_error, r2_score, root_mean_squared_error
from sklearn.model_selection import KFold, RepeatedKFold
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

BASE_DIR = Path(__file__).resolve().parent.parent
PROJECT_DIR = BASE_DIR.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from engine.ipcc_fod_process import IPCCProcessConfig, simulate_ipcc_tier2_fod

PROCESSED_DIR = BASE_DIR / "data" / "processed"
RAW_DIR = BASE_DIR / "data" / "raw"
ASSETS_DIR = PROJECT_DIR / "presentation-assets" / "charts"
REPORTS_DIR = PROJECT_DIR / "docs" / "reports"
WEB_ARTIFACTS_PATH = PROJECT_DIR / "web-simulator" / "src" / "data" / "model_artifacts.json"
GEO_PRESETS_PATH = PROJECT_DIR / "web-simulator" / "src" / "data" / "geo_engine_presets.json"
CLEAN_CSV = PROCESSED_DIR / "clean_merged_dataset.csv"
RAW_WAW_COUNTRY_CSV = RAW_DIR / "worldbank_what_a_waste" / "wb_what_a_waste_country.csv"
STRESS_JSON = PROCESSED_DIR / "stress_test_results.json"
VIENTIANE_JSON = PROCESSED_DIR / "vientiane_reference.json"

RANDOM_STATE = 42
RIDGE_ALPHAS = [0.1, 0.5, 1.0, 2.0, 5.0, 10.0, 25.0, 50.0]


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
        return 0.0 if val == 0.0 else val
    if isinstance(obj, np.ndarray):
        return sanitize_for_json(obj.tolist())
    if pd.isna(obj):
        return None
    return obj


def _safe_median_ape(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    mask = y_true > 1e-6
    if not np.any(mask):
        return 0.0
    return float(np.median(np.abs(y_pred[mask] - y_true[mask]) / y_true[mask]) * 100.0)


def _safe_mape(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    mask = y_true > 1e-6
    if not np.any(mask):
        return 0.0
    return float(np.mean(np.abs(y_pred[mask] - y_true[mask]) / y_true[mask]) * 100.0)


# ---------------------------------------------------------------------------
# 1. Area-Decoupled & Confounder Sensitivity Audit (Nested RidgeCV)
# ---------------------------------------------------------------------------

def run_area_decoupled_audit(df: pd.DataFrame) -> dict[str, Any]:
    print("[HARDENING 1] Running Area-Decoupled & Confounder Sensitivity Audit (11 specs x 50 nested RidgeCV folds) ...")
    rkf = RepeatedKFold(n_splits=5, n_repeats=10, random_state=RANDOM_STATE)

    mgmt_cols = ["pct_open_dump", "pct_landfill", "pct_controlled", "collection_rate"]
    mgmt = df[mgmt_cols].to_numpy(dtype=float)
    log_wd = np.log1p(df["waste_density_kg_km2_day"].to_numpy(dtype=float))[:, None]
    log_msw = np.log1p(df["total_msw_tons_year"].to_numpy(dtype=float))[:, None]
    log_area = np.log1p(df["land_area_km2"].to_numpy(dtype=float))[:, None]

    log_gdp = np.log1p(np.maximum(pd.to_numeric(df["gdp_per_capita_usd"], errors="coerce"), 0.0)).to_numpy(dtype=float)[:, None]
    where_raw = df["where_measured"].fillna("").astype(str).str.strip()
    where_missing = (where_raw == "").astype(float).to_numpy()[:, None]
    is_disposal_only = (
        where_raw.str.contains("disposal|landfill", case=False)
        & ~where_raw.str.contains("source", case=False)
    ).astype(float).to_numpy()[:, None]
    survey_yr = pd.to_numeric(df["msw_survey_year"], errors="coerce")
    vintage_gap = (2018.0 - survey_yr).to_numpy(dtype=float)[:, None]

    inc_dummies = pd.get_dummies(df["income_id"], prefix="inc", drop_first=True, dtype=float)
    reg_dummies = pd.get_dummies(df["region_id"], prefix="reg", drop_first=True, dtype=float)

    y_dens = df["solid_waste_ghg_t_km2_yr"].to_numpy(dtype=float)
    y_dens_log = np.log1p(y_dens)
    y_tot = (df["solid_waste_ghg_t_km2_yr"] * df["land_area_km2"]).to_numpy(dtype=float)
    y_tot_log = np.log1p(y_tot)
    y_int = y_tot / np.maximum(df["total_msw_tons_year"].to_numpy(dtype=float), 1.0)
    y_int_log = np.log1p(y_int)

    specs = [
        (
            "density_baseline",
            "Per-km2 Density Baseline: log1p(GHG/km2) ~ log1p(WD) + mgmt4",
            np.hstack([log_wd, mgmt]),
            ["log_waste_density", *mgmt_cols],
            y_dens,
            y_dens_log,
        ),
        (
            "total_no_area",
            "Area-Decoupled Totals (NO Area Divisor): log1p(Total GHG) ~ log1p(Total MSW) + mgmt4",
            np.hstack([log_msw, mgmt]),
            ["log_total_msw", *mgmt_cols],
            y_tot,
            y_tot_log,
        ),
        (
            "total_plus_area",
            "Total Volume + Area Offset: log1p(Total GHG) ~ log1p(Total MSW) + log1p(Area) + mgmt4",
            np.hstack([log_msw, log_area, mgmt]),
            ["log_total_msw", "log_area_km2", *mgmt_cols],
            y_tot,
            y_tot_log,
        ),
        (
            "density_plus_area",
            "Density + Country Scale: log1p(GHG/km2) ~ log1p(WD) + log1p(Area) + mgmt4",
            np.hstack([log_wd, log_area, mgmt]),
            ["log_waste_density", "log_area_km2", *mgmt_cols],
            y_dens,
            y_dens_log,
        ),
        (
            "intensity_per_ton_mgmt_only",
            "Mass-Normalized Intensity Only: log1p(GHG/ton) ~ mgmt4",
            mgmt,
            mgmt_cols,
            y_int,
            y_int_log,
        ),
        (
            "intensity_per_ton_plus_area",
            "Mass-Normalized Intensity + Area: log1p(GHG/ton) ~ mgmt4 + log1p(Area)",
            np.hstack([mgmt, log_area]),
            [*mgmt_cols, "log_area_km2"],
            y_int,
            y_int_log,
        ),
        (
            "density_plus_income_controls",
            "Income-Controlled Density: log1p(GHG/km2) ~ log1p(WD) + mgmt4 + Income Tiers",
            np.hstack([log_wd, mgmt, inc_dummies.to_numpy(dtype=float)]),
            ["log_waste_density", *mgmt_cols, *inc_dummies.columns.tolist()],
            y_dens,
            y_dens_log,
        ),
        (
            "density_plus_region_controls",
            "Region-Controlled Density: log1p(GHG/km2) ~ log1p(WD) + mgmt4 + WB Regions",
            np.hstack([log_wd, mgmt, reg_dummies.to_numpy(dtype=float)]),
            ["log_waste_density", *mgmt_cols, *reg_dummies.columns.tolist()],
            y_dens,
            y_dens_log,
        ),
        (
            "density_plus_gdp_control",
            "GDP-Controlled Density: log1p(GHG/km2) ~ log1p(WD) + mgmt4 + log1p(GDP/cap)",
            np.hstack([log_wd, mgmt, log_gdp]),
            ["log_waste_density", *mgmt_cols, "log_gdp_per_capita"],
            y_dens,
            y_dens_log,
        ),
        (
            "density_plus_disposal_and_vintage",
            "Measurement-Controlled Density: log1p(GHG/km2) ~ log1p(WD) + mgmt4 + DisposalOnly + WhereMissing + VintageGap",
            np.hstack([log_wd, mgmt, is_disposal_only, where_missing, vintage_gap]),
            ["log_waste_density", *mgmt_cols, "is_disposal_site_only", "where_measured_missing", "vintage_gap_years"],
            y_dens,
            y_dens_log,
        ),
        (
            "density_plus_full_confounders",
            "Full Confounder Controls: log1p(GHG/km2) ~ log1p(WD) + mgmt4 + log1p(GDP) + DisposalOnly + WhereMissing + VintageGap",
            np.hstack([log_wd, mgmt, log_gdp, is_disposal_only, where_missing, vintage_gap]),
            ["log_waste_density", *mgmt_cols, "log_gdp_per_capita", "is_disposal_site_only", "where_measured_missing", "vintage_gap_years"],
            y_dens,
            y_dens_log,
        ),
    ]

    rows: list[dict[str, Any]] = []
    for spec_id, label, X, feat_names, y_orig, y_log in specs:
        r2s, rmses, mdapes = [], [], []
        for tr, te in rkf.split(X):
            pipe = Pipeline([
                ("imp", SimpleImputer(strategy="median")),
                ("s", StandardScaler()),
                ("m", RidgeCV(alphas=RIDGE_ALPHAS)),
            ]).fit(X[tr], y_log[tr])
            pred_log = pipe.predict(X[te])
            pred_orig = np.maximum(np.expm1(pred_log), 0.0)
            r2s.append(float(r2_score(y_log[te], pred_log)))
            rmses.append(float(root_mean_squared_error(y_log[te], pred_log)))
            mdapes.append(_safe_median_ape(y_orig[te], pred_orig))

        full = Pipeline([
            ("imp", SimpleImputer(strategy="median")),
            ("s", StandardScaler()),
            ("m", RidgeCV(alphas=RIDGE_ALPHAS)),
        ]).fit(X, y_log)
        coef_map = {f: float(c) for f, c in zip(feat_names, full.named_steps["m"].coef_)}
        rows.append(
            {
                "spec_id": spec_id,
                "label": label,
                "n_features": int(X.shape[1]),
                "cv_r2": round(float(np.mean(r2s)), 4),
                "cv_r2_std": round(float(np.std(r2s)), 4),
                "cv_rmse_log": round(float(np.mean(rmses)), 4),
                "cv_median_ape": round(float(np.mean(mdapes)), 1),
                "coef_pct_controlled": round(coef_map["pct_controlled"], 4),
                "coef_collection_rate": round(coef_map["collection_rate"], 4),
                "coef_scale_driver": round(
                    coef_map.get("log_waste_density", coef_map.get("log_total_msw", 0.0)), 4
                ),
            }
        )

    r_total_msw = float(np.corrcoef(log_msw[:, 0], y_tot_log)[0, 1])
    r_dens = float(np.corrcoef(log_wd[:, 0], y_dens_log)[0, 1])

    # Partial correlation controlling for log1p(Area) via OLS residual-on-residual orthogonalization
    design_area = np.column_stack([np.ones(len(df)), log_area[:, 0]])
    res_msw = log_msw[:, 0] - design_area @ np.linalg.lstsq(design_area, log_msw[:, 0], rcond=None)[0]
    res_ghg = y_tot_log - design_area @ np.linalg.lstsq(design_area, y_tot_log, rcond=None)[0]
    r_partial_area = float(np.corrcoef(res_msw, res_ghg)[0, 1])

    non_micro_mask = df["land_area_km2"].to_numpy(dtype=float) >= 5000.0
    r_non_micro = float(np.corrcoef(log_msw[non_micro_mask, 0], y_tot_log[non_micro_mask])[0, 1])
    r_micro = float(np.corrcoef(log_msw[~non_micro_mask, 0], y_tot_log[~non_micro_mask])[0, 1])

    lao_row = df[df["iso3c"] == "LAO"].iloc[0]
    vte_kg_cap = float(json.loads(VIENTIANE_JSON.read_text(encoding="utf-8"))["msw_kg_per_capita_day"]) if VIENTIANE_JSON.exists() else 0.6389
    lao_kg_cap = float(lao_row["msw_kg_per_capita_day"])
    laos_gap = {
        "laos_national_kg_cap_day": round(lao_kg_cap, 4),
        "vientiane_city_kg_cap_day": round(vte_kg_cap, 4),
        "city_to_national_ratio": round(vte_kg_cap / max(lao_kg_cap, 1e-6), 2),
        "laos_where_measured": str(lao_row.get("where_measured", "")),
        "n_disposal_site_only_countries": int(np.sum(is_disposal_only[:, 0] > 0.5)),
        "n_countries_survey_pre_2013": int((survey_yr < 2013).sum()),
    }

    spec_map = {r["spec_id"]: r for r in rows}
    base_row = spec_map["density_baseline"]
    tot_row = spec_map["total_no_area"]
    inc_row = spec_map["density_plus_income_controls"]
    gdp_row = spec_map["density_plus_gdp_control"]
    reg_row = spec_map["density_plus_region_controls"]
    meas_row = spec_map["density_plus_disposal_and_vintage"]
    full_conf_row = spec_map["density_plus_full_confounders"]
    int_row = spec_map["intensity_per_ton_mgmt_only"]
    coll_drop_pct = (1.0 - (inc_row["coef_collection_rate"] / base_row["coef_collection_rate"])) * 100.0
    full_coll_drop_pct = (1.0 - (full_conf_row["coef_collection_rate"] / base_row["coef_collection_rate"])) * 100.0

    interpretation = (
        f"Removing land area completely (Total GHG ~ Total MSW + mgmt4) raises nested RidgeCV R2 from "
        f"{base_row['cv_r2']:.4f} (+/-{base_row['cv_r2_std']:.4f}) to {tot_row['cv_r2']:.4f} "
        f"(+/-{tot_row['cv_r2_std']:.4f}; Pearson r={r_total_msw:.4f}), which reduces concern about "
        f"shared-denominator coupling (note: totals still co-vary with country scale; partial r controlling for "
        f"log1p(Area) = {r_partial_area:.4f}; non-microstate >=5,000 km2 n={int(np.sum(non_micro_mask))} r={r_non_micro:.4f} vs "
        f"small/microstate n={int(np.sum(~non_micro_mask))} r={r_micro:.4f}). Under Income controls "
        f"(CV R2={inc_row['cv_r2']:.4f}) and WB Region controls (CV R2={reg_row['cv_r2']:.4f}), pct_controlled "
        f"remains strongly negative ({inc_row['coef_pct_controlled']:+.4f} and {reg_row['coef_pct_controlled']:+.4f} "
        f"vs baseline {base_row['coef_pct_controlled']:+.4f}), whereas collection_rate attenuates by "
        f"{coll_drop_pct:.1f}% under Income controls ({base_row['coef_collection_rate']:+.4f} -> "
        f"{inc_row['coef_collection_rate']:+.4f}) and by {full_coll_drop_pct:.1f}% under continuous "
        f"log1p(GDP)+DisposalOnly+Vintage controls (CV R2={full_conf_row['cv_r2']:.4f}, coef={full_conf_row['coef_collection_rate']:+.4f}; "
        f"GDP-only coef={gdp_row['coef_collection_rate']:+.4f}, Disposal+Vintage CV R2={meas_row['cv_r2']:.4f}). "
        f"Pure per-ton intensity CV R2={int_row['cv_r2']:.4f} further underscores that policy sliders represent "
        f"empirical scenario associations rather than RCT causal estimates."
    )

    return {
        "n_samples": int(len(df)),
        "cv_protocol": "5-Fold x 10 Repeated K-Fold (Nested RidgeCV alphas=[0.1, 0.5, 1.0, 2.0, 5.0, 10.0, 25.0, 50.0])",
        "pearson_r_log_total_msw_vs_total_ghg": round(r_total_msw, 4),
        "pearson_r_log_waste_density_vs_ghg_density": round(r_dens, 4),
        "partial_r_total_msw_ghg_given_log_area": round(r_partial_area, 4),
        "non_microstate_n": int(np.sum(non_micro_mask)),
        "non_microstate_r_total_msw_ghg": round(r_non_micro, 4),
        "microstate_n": int(np.sum(~non_micro_mask)),
        "microstate_r_total_msw_ghg": round(r_micro, 4),
        "laos_measurement_gap": laos_gap,
        "specifications": rows,
        "interpretation": interpretation,
    }


def run_retransformation_and_glm_benchmark(df: pd.DataFrame) -> dict[str, Any]:
    print("[HARDENING 5] Running Duan Smearing & Gamma/Tweedie GLM Original-Scale Benchmark (5x10 CV + 10-Peer LOCO) ...")
    rkf = RepeatedKFold(n_splits=5, n_repeats=10, random_state=RANDOM_STATE)
    feat_cols = ["pct_open_dump", "pct_landfill", "pct_controlled", "collection_rate"]
    X = np.hstack([
        np.log1p(df["waste_density_kg_km2_day"].to_numpy(dtype=float))[:, None],
        df[feat_cols].to_numpy(dtype=float),
    ])
    y_orig = df["solid_waste_ghg_t_km2_yr"].to_numpy(dtype=float)
    y_log = np.log1p(y_orig)
    y_pos = np.maximum(y_orig, 1e-4)

    glm_alphas = [0.05, 0.2, 0.5, 2.0, 10.0]

    def _fit_best_glm(cls, X_tr: np.ndarray, y_tr: np.ndarray, **kwargs: Any) -> Pipeline:
        inner_cv = KFold(n_splits=3, shuffle=True, random_state=RANDOM_STATE)
        best_alpha = glm_alphas[-1]
        best_rmse = float("inf")
        for alpha in glm_alphas:
            rmses: list[float] = []
            ok = True
            for itr, ival in inner_cv.split(X_tr):
                pipe = Pipeline([
                    ("s", StandardScaler()),
                    ("m", cls(alpha=alpha, max_iter=500, tol=1e-4, **kwargs)),
                ])
                pipe.fit(X_tr[itr], y_tr[itr])
                pred_val = pipe.predict(X_tr[ival])
                if not np.all(np.isfinite(pred_val)) or float(np.max(pred_val)) > 1e7:
                    ok = False
                    break
                rmses.append(float(root_mean_squared_error(y_tr[ival], pred_val)))
            if ok and rmses:
                m_rmse = float(np.mean(rmses))
                if m_rmse < best_rmse:
                    best_rmse = m_rmse
                    best_alpha = alpha
        return Pipeline([
            ("s", StandardScaler()),
            ("m", cls(alpha=best_alpha, max_iter=500, tol=1e-4, **kwargs)),
        ]).fit(X_tr, y_tr)

    model_ids = [
        ("ridge_log1p_median", "RidgeCV log1p -> expm1 (Conditional Median)"),
        ("ridge_log1p_duan_mean", "RidgeCV log1p -> Duan Smearing (Conditional Mean)"),
        ("gamma_glm_log_link", "Gamma GLM (Log Link, Inner 3-Fold Alpha CV)"),
        ("tweedie_glm_p15_log_link", "Tweedie GLM (Power=1.5, Log Link, Inner 3-Fold CV)"),
    ]
    oof_preds: dict[str, list[np.ndarray]] = {mid: [] for mid, _ in model_ids}
    oof_trues: list[np.ndarray] = []
    oof_non_micro: list[np.ndarray] = []
    non_micro_mask = (df["land_area_km2"].to_numpy(dtype=float) >= 1000.0)
    fold_r2_orig: dict[str, list[float]] = {mid: [] for mid, _ in model_ids}
    fold_r2_log: dict[str, list[float]] = {mid: [] for mid, _ in model_ids}
    smearing_factors: list[float] = []

    for tr, te in rkf.split(X):
        oof_trues.append(y_orig[te])
        oof_non_micro.append(non_micro_mask[te])
        ridge_pipe = Pipeline([("s", StandardScaler()), ("m", RidgeCV(alphas=RIDGE_ALPHAS))]).fit(X[tr], y_log[tr])
        pred_tr_log = ridge_pipe.predict(X[tr])
        pred_te_log = ridge_pipe.predict(X[te])

        # Fold-safe Duan smearing estimator E[exp(resid)] computed strictly on training fold
        smear = float(np.mean(np.exp(y_log[tr] - pred_tr_log)))
        smearing_factors.append(smear)

        pred_med = np.maximum(np.expm1(pred_te_log), 0.0)
        pred_duan = np.maximum(smear * np.exp(pred_te_log) - 1.0, 0.0)

        gamma_pipe = _fit_best_glm(GammaRegressor, X[tr], y_pos[tr])
        pred_gamma = np.maximum(gamma_pipe.predict(X[te]), 0.0)

        tweedie_pipe = _fit_best_glm(TweedieRegressor, X[tr], y_pos[tr], power=1.5, link="log")
        pred_tweedie = np.maximum(tweedie_pipe.predict(X[te]), 0.0)

        preds_fold = {
            "ridge_log1p_median": pred_med,
            "ridge_log1p_duan_mean": pred_duan,
            "gamma_glm_log_link": pred_gamma,
            "tweedie_glm_p15_log_link": pred_tweedie,
        }
        # Score RidgeCV log1p R2 on raw unclipped pred_te_log for exact parity with Audit 1 & Script 02
        preds_fold_log = {
            "ridge_log1p_median": pred_te_log,
            "ridge_log1p_duan_mean": np.log1p(pred_duan),
            "gamma_glm_log_link": np.log1p(pred_gamma),
            "tweedie_glm_p15_log_link": np.log1p(pred_tweedie),
        }
        for mid, yhat in preds_fold.items():
            oof_preds[mid].append(yhat)
            fold_r2_orig[mid].append(float(r2_score(y_orig[te], yhat)))
            fold_r2_log[mid].append(float(r2_score(y_log[te], preds_fold_log[mid])))

    y_all = np.concatenate(oof_trues)
    nm_all = np.concatenate(oof_non_micro)
    med_nm_r2 = float(r2_score(y_all[nm_all], np.concatenate(oof_preds["ridge_log1p_median"])[nm_all]))
    duan_nm_r2 = float(r2_score(y_all[nm_all], np.concatenate(oof_preds["ridge_log1p_duan_mean"])[nm_all]))
    model_rows: list[dict[str, Any]] = []
    for mid, label in model_ids:
        yhat_all = np.concatenate(oof_preds[mid])
        row: dict[str, Any] = {
            "model_id": mid,
            "label": label,
            "cv_r2_log1p": round(float(np.mean(fold_r2_log[mid])), 4),
            "cv_r2_orig_fold_mean": round(float(np.mean(fold_r2_orig[mid])), 4),
            "oof_r2_orig_pooled": round(float(r2_score(y_all, yhat_all)), 4),
            "oof_rmse_orig": round(float(root_mean_squared_error(y_all, yhat_all)), 2),
            "oof_mae_orig": round(float(mean_absolute_error(y_all, yhat_all)), 2),
            "oof_mape_pct": round(_safe_mape(y_all, yhat_all), 2),
            "oof_median_ape_pct": round(_safe_median_ape(y_all, yhat_all), 2),
        }
        if mid == "ridge_log1p_duan_mean":
            row["duan_smearing_factor_mean"] = round(float(np.mean(smearing_factors)), 4)
            row["duan_smearing_factor_std"] = round(float(np.std(smearing_factors)), 4)
        model_rows.append(row)

    # 10-Peer Leave-One-Country-Out comparison across all 4 estimators
    peers = ["LAO", "THA", "VNM", "KHM", "IDN", "PHL", "IND", "JPN", "KOR", "SGP"]
    peer_loco: list[dict[str, Any]] = []
    iso_arr = df["iso3c"].to_numpy()
    for iso in peers:
        idx_te = np.where(iso_arr == iso)[0]
        if len(idx_te) == 0:
            continue
        i = int(idx_te[0])
        mask_tr = np.arange(len(df)) != i
        ridge_loco = Pipeline([("s", StandardScaler()), ("m", RidgeCV(alphas=RIDGE_ALPHAS))]).fit(X[mask_tr], y_log[mask_tr])
        smear_loco = float(np.mean(np.exp(y_log[mask_tr] - ridge_loco.predict(X[mask_tr]))))
        pred_log = float(ridge_loco.predict(X[i : i + 1])[0])
        p_med = float(max(np.expm1(pred_log), 0.0))
        p_duan = float(max(smear_loco * math.exp(pred_log) - 1.0, 0.0))
        p_gam = float(max(_fit_best_glm(GammaRegressor, X[mask_tr], y_pos[mask_tr]).predict(X[i : i + 1])[0], 0.0))
        p_twd = float(max(_fit_best_glm(TweedieRegressor, X[mask_tr], y_pos[mask_tr], power=1.5, link="log").predict(X[i : i + 1])[0], 0.0))
        act = float(y_orig[i])
        peer_loco.append(
            {
                "iso3": iso,
                "actual_t_km2_yr": round(act, 4),
                "pred_ridge_median": round(p_med, 4),
                "err_ridge_median_pct": round(abs(p_med - act) / act * 100.0, 1),
                "pred_ridge_duan_mean": round(p_duan, 4),
                "err_ridge_duan_pct": round(abs(p_duan - act) / act * 100.0, 1),
                "pred_gamma_glm": round(p_gam, 4),
                "err_gamma_glm_pct": round(abs(p_gam - act) / act * 100.0, 1),
                "pred_tweedie_glm": round(p_twd, 4),
                "err_tweedie_glm_pct": round(abs(p_twd - act) / act * 100.0, 1),
            }
        )

    duan_full = float(np.mean(smearing_factors))
    return {
        "n_samples": int(len(df)),
        "cv_protocol": "5-Fold x 10 Repeated K-Fold (Strictly fold-safe Duan Smearing & Inner 3-Fold GLM Alpha Selection)",
        "duan_smearing_factor_mean": round(duan_full, 4),
        "duan_smearing_factor_std": round(float(np.std(smearing_factors)), 4),
        "non_microstate_pooled_r2_orig_median": round(med_nm_r2, 4),
        "non_microstate_pooled_r2_orig_duan": round(duan_nm_r2, 4),
        "estimation_note": (
            f"Raw np.expm1(pred_log) estimates the conditional MEDIAN of solid_waste_ghg_t_km2_yr; "
            f"multiplying by fold-safe Duan's Smearing Estimator (mean={duan_full:.4f}) estimates the conditional MEAN "
            f"(~+{(duan_full - 1.0)*100:.1f}%). On non-microstates (area >= 1,000 km2, n={int(non_micro_mask.sum())}), "
            f"Duan improves pooled R2_orig ({med_nm_r2:.4f} -> {duan_nm_r2:.4f}); across all 126 countries, "
            f"log-residual heteroscedasticity and extreme microstate leverage (e.g. MAC) degrade pooled all-126 R2_orig, "
            f"so median estimates remain primary for Laos/Vientiane relative scenario curves calibrated at t=0."
        ),
        "models": model_rows,
        "peer_loco_comparison": peer_loco,
    }


# ---------------------------------------------------------------------------
# 2. True IPCC 2006 Tier-2 Stoichiometric Process Cross-Check
# ---------------------------------------------------------------------------

def run_true_ipcc_tier2_comparison(
    df: pd.DataFrame,
    artifacts: dict[str, Any],
) -> dict[str, Any]:
    print("[HARDENING 2] Computing Mass-Conserved True IPCC 2006 Tier-2 Stoichiometric FOD Cross-Check ...")
    vte_base = artifacts["vientiane_baseline"]
    presets = artifacts["scenarios_presets"]
    vte_cfg = IPCCProcessConfig(
        food_share=0.34,
        yard_share=0.30,
        paper_share=0.07,
        wood_share=0.0,
        mcf_landfill=0.80,
        mcf_open_dump=0.40,
        ox_landfill=0.0,
        ox_open_dump=0.0,
        lfg_recovery_r=0.0,
        spin_up_years=100,
    )

    spatial_out: dict[str, Any] = {}
    for view_key in ["prefecture", "urban_core"]:
        vp = artifacts["vientiane_spatial_presets"][view_key]
        wd0 = float(vp["base_waste_density_kg_km2_day"])
        area = float(vp["area_km2"])
        sc_map: dict[str, Any] = {}
        for skey in ["low", "mid", "high"]:
            sc = presets[skey]
            proc_traj = simulate_ipcc_tier2_fod(
                base_waste_density_kg_km2_day=wd0,
                base_state=vte_base,
                target_state=sc,
                growth_rate=float(sc["growth_rate"]),
                per_capita_growth=float(sc["per_capita_growth"]),
                ramp_years=int(sc["ramp_years"]),
                years=15,
                hist_growth_rate=0.035,
                config=vte_cfg,
            )
            ridge_traj = vp["scenario_projections"][skey]["trajectory"]
            sc_map[skey] = {
                "year0_process_ghg": proc_traj[0]["total_process_ghg_t_km2_yr"],
                "year0_ch4_co2e": proc_traj[0]["ch4_co2e_t_km2_yr"],
                "year0_open_burn_co2e": proc_traj[0]["open_burn_co2e_t_km2_yr"],
                "year15_process_ghg": proc_traj[-1]["total_process_ghg_t_km2_yr"],
                "year15_ch4_co2e": proc_traj[-1]["ch4_co2e_t_km2_yr"],
                "year15_open_burn_co2e": proc_traj[-1]["open_burn_co2e_t_km2_yr"],
                "year15_cumulative_process_ghg": proc_traj[-1]["cumulative_process_ghg_t_km2"],
                "year15_ridge_ghg": ridge_traj[-1]["emission"],
                "year15_ridge_fod_blend_ghg": ridge_traj[-1]["emission_with_legacy"],
                "trajectory": proc_traj,
            }

        avoided_per_km2 = sc_map["mid"]["year15_cumulative_process_ghg"] - sc_map["low"]["year15_cumulative_process_ghg"]
        avoided_tons = avoided_per_km2 * area
        spatial_out[view_key] = {
            "base_waste_density_kg_km2_day": wd0,
            "area_km2": area,
            "scenarios": sc_map,
            "process_ghg_avoided_15yr_tons": round(avoided_tons, 0),
            "process_cars_removed_per_yr": round((avoided_tons / 15.0) / 4.6, 0),
        }

    # National Laos cross-check using exact raw What a Waste composition (food, yard, paper, wood)
    waw_df = pd.read_csv(RAW_WAW_COUNTRY_CSV)
    lao_raw = waw_df[waw_df["iso3c"] == "LAO"].iloc[0]
    lao_food = round(float(lao_raw["composition_food_organic_waste_percent"]) / 100.0, 4)
    lao_yard = round(float(lao_raw["composition_yard_garden_green_waste_percent"]) / 100.0, 4)
    lao_paper = round(float(lao_raw["composition_paper_cardboard_percent"]) / 100.0, 4)
    lao_wood = round(float(lao_raw["composition_wood_percent"]) / 100.0, 4)

    lao = df[df["iso3c"] == "LAO"].iloc[0]
    lao_cfg = IPCCProcessConfig(
        food_share=lao_food,
        yard_share=lao_yard,
        paper_share=lao_paper,
        wood_share=lao_wood,
        mcf_landfill=0.80,
        mcf_open_dump=0.40,
        spin_up_years=100,
    )
    lao_st = {
        "pct_open_dump": float(lao["pct_open_dump"]),
        "pct_landfill": float(lao["pct_landfill"]),
        "pct_controlled": float(lao["pct_controlled"]),
        "pct_open_burn": float(lao["pct_open_burn"]),
    }
    lao_proc = simulate_ipcc_tier2_fod(
        base_waste_density_kg_km2_day=float(lao["waste_density_kg_km2_day"]),
        base_state=lao_st,
        target_state=lao_st,
        growth_rate=0.035,
        per_capita_growth=0.0,
        years=0,
        hist_growth_rate=0.035,
        config=lao_cfg,
    )[0]
    edgar_lao = float(lao["solid_waste_ghg_t_km2_yr"])
    rel_diff_pct = ((lao_proc["total_process_ghg_t_km2_yr"] - edgar_lao) / edgar_lao) * 100.0

    return {
        "parameters": {
            "vientiane_composition": {"food": 0.34, "yard": 0.30, "paper": 0.07, "wood": 0.0},
            "laos_national_composition": {"food": lao_food, "yard": lao_yard, "paper": lao_paper, "wood": lao_wood},
            "doc_defaults": {"food": 0.15, "yard": 0.20, "paper": 0.40, "wood": 0.43},
            "k_tropical_wet_per_yr": {"food": 0.185, "yard": 0.100, "paper": 0.070, "wood": 0.035},
            "doc_f": 0.50,
            "f_ch4": 0.50,
            "mcf_landfill": 0.80,
            "mcf_landfill_basis": "Unmanaged deep (>= 5 m) / high water table (IPCC 2006 Vol. 5 Table 3.1)",
            "mcf_open_dump": 0.40,
            "mcf_open_dump_basis": "Unmanaged shallow (< 5 m) (IPCC 2006 Vol. 5 Table 3.1)",
            "gwp_ch4_ar5": 28.0,
            "open_burn_fossil_co2e_t_per_t": 0.45,
            "open_burn_ef_basis": "Composite open-burning fossil CO2 + CH4 + N2O EF (IPCC 2006 Vol. 5 Ch. 5 + AR5 GWP=28)",
            "mass_conservation_rule": "od_net + lf_net + pct_controlled + burn_eff <= 1.0 (open burning drawn first from unaccounted share, then open dump, then landfill)",
            "scope_note": "Covers IPCC 4.A solid waste disposal CH4 + 4.C open burning; omits 4.B biological treatment & 4.C controlled WTE fossil CO2 (conservative lower bound on controlled scenarios).",
            "reference": "IPCC 2006 Vol. 5 Ch. 3 & Ch. 5 (Eq. 3.1-3.6, Tables 2.4, 3.1, 3.3)",
        },
        "laos_national_cross_check": {
            "edgar_actual_t_km2_yr": round(edgar_lao, 4),
            "ipcc_process_total_t_km2_yr": lao_proc["total_process_ghg_t_km2_yr"],
            "ipcc_ch4_co2e_t_km2_yr": lao_proc["ch4_co2e_t_km2_yr"],
            "ipcc_burn_co2e_t_km2_yr": lao_proc["open_burn_co2e_t_km2_yr"],
            "effective_disposal_share": lao_proc["effective_disposal_share"],
            "effective_open_burn_share": lao_proc["effective_open_burn_share"],
            "relative_diff_pct": round(rel_diff_pct, 2),
        },
        "vientiane_spatial_views": spatial_out,
    }


# ---------------------------------------------------------------------------
# 3. Bootstrap 95% Parameter CI & Full 95% Cross-Country Prediction Interval
# ---------------------------------------------------------------------------

def run_bootstrap_uncertainty_bands(
    df: pd.DataFrame,
    artifacts: dict[str, Any],
    ridge_alpha: float = 2.0,
    n_boot: int = 1000,
) -> dict[str, Any]:
    print(f"[HARDENING 3] Computing Bootstrap 95% Param CI & Full 95% Pred PI (B={n_boot}, 10,000 draws/yr, t=0..15) ...")
    feat_cols = ["log_waste_density", "pct_open_dump", "pct_landfill", "pct_controlled", "collection_rate"]
    df_work = df.copy()
    df_work["log_waste_density"] = np.log1p(df_work["waste_density_kg_km2_day"])
    X = df_work[feat_cols].to_numpy(dtype=float)
    y_log = np.log1p(df_work["solid_waste_ghg_t_km2_yr"].to_numpy(dtype=float))
    n, p = X.shape

    # Empirical 5x10 nested RidgeCV out-of-fold log1p residuals (1,260 residuals)
    rkf = RepeatedKFold(n_splits=5, n_repeats=10, random_state=RANDOM_STATE)
    oof_res_chunks: list[np.ndarray] = []
    for tr, te in rkf.split(X):
        cv_pipe = Pipeline([("s", StandardScaler()), ("m", RidgeCV(alphas=RIDGE_ALPHAS))]).fit(X[tr], y_log[tr])
        oof_res_chunks.append(y_log[te] - cv_pipe.predict(X[te]))
    oof_residuals = np.concatenate(oof_res_chunks)

    # Non-parametric country-bootstrap (bit-identical to Step 03 Axis 2)
    rng = np.random.default_rng(RANDOM_STATE)
    b_means = np.zeros((n_boot, p), dtype=float)
    b_stds = np.zeros((n_boot, p), dtype=float)
    b_ints = np.zeros(n_boot, dtype=float)
    b_coefs = np.zeros((n_boot, p), dtype=float)
    for b in range(n_boot):
        idx = rng.integers(0, n, size=n)
        Xb, yb = X[idx], y_log[idx]
        mu = Xb.mean(axis=0)
        sd = np.where(Xb.std(axis=0) < 1e-9, 1.0, Xb.std(axis=0))
        Xs = (Xb - mu) / sd
        est = Ridge(alpha=ridge_alpha).fit(Xs, yb)
        b_means[b] = mu
        b_stds[b] = sd
        b_ints[b] = float(est.intercept_)
        b_coefs[b] = est.coef_

    rng_resid = np.random.default_rng(4201)
    vte_base = artifacts["vientiane_baseline"]
    presets = artifacts["scenarios_presets"]
    bands_out: dict[str, Any] = {}

    for view_key in ["prefecture", "urban_core"]:
        vp = artifacts["vientiane_spatial_presets"][view_key]
        wd0 = float(vp["base_waste_density_kg_km2_day"])
        bands_out[view_key] = {}
        for skey in ["low", "mid", "high"]:
            sc = presets[skey]
            g = float(sc["growth_rate"])
            c = float(sc["per_capita_growth"])
            ramp = int(sc["ramp_years"])
            ridge_traj = vp["scenario_projections"][skey]["trajectory"]

            yearly_bands: list[dict[str, float]] = []
            for t in range(16):
                alpha_t = min(t / float(ramp), 1.0) if ramp > 0 else 1.0
                od = float(np.clip(vte_base["pct_open_dump"] + alpha_t * (sc["pct_open_dump"] - vte_base["pct_open_dump"]), 0.0, 1.0))
                lf = float(np.clip(vte_base["pct_landfill"] + alpha_t * (sc["pct_landfill"] - vte_base["pct_landfill"]), 0.0, 1.0))
                ctrl = float(np.clip(vte_base["pct_controlled"] + alpha_t * (sc["pct_controlled"] - vte_base["pct_controlled"]), 0.0, 1.0))
                coll = float(np.clip(vte_base["collection_rate"] + alpha_t * (sc["collection_rate"] - vte_base["collection_rate"]), 0.0, 1.0))
                s3 = od + lf + ctrl
                if s3 > 1.0:
                    inv = 1.0 / s3
                    od, lf, ctrl = od * inv, lf * inv, ctrl * inv
                wd = wd0 * ((1.0 + g) ** t) * ((1.0 + c) ** t)

                x_t = np.array([math.log1p(wd), od, lf, ctrl, coll], dtype=float)
                z_t = (x_t[None, :] - b_means) / b_stds
                log_mu_b = b_ints + np.sum(z_t * b_coefs, axis=1)
                preds = np.maximum(np.expm1(log_mu_b), 0.0)

                # Draw 10 OOF residuals per bootstrap replicate -> 10,000 draws/year
                eps = rng_resid.choice(oof_residuals, size=(n_boot, 10), replace=True)
                pred_pi_draws = np.maximum(np.expm1(log_mu_b[:, None] + eps), 0.0).ravel()

                ridge_pt = round(float(ridge_traj[t]["emission"]), 4)
                yearly_bands.append(
                    {
                        "year": int(t),
                        "ridge_point": ridge_pt,
                        "p025": round(float(np.percentile(preds, 2.5)), 2),
                        "p25": round(float(np.percentile(preds, 25.0)), 2),
                        "p50": round(float(np.percentile(preds, 50.0)), 2),
                        "p75": round(float(np.percentile(preds, 75.0)), 2),
                        "p975": round(float(np.percentile(preds, 97.5)), 2),
                        "pred_pi_p025": round(float(np.percentile(pred_pi_draws, 2.5)), 2),
                        "pred_pi_p975": round(float(np.percentile(pred_pi_draws, 97.5)), 2),
                    }
                )
            bands_out[view_key][skey] = yearly_bands

    return {
        "n_boot": n_boot,
        "method": "Non-parametric country-level bootstrap (B=1,000, log1p Ridge alpha=2.0) + 5x10 nested RidgeCV OOF log1p residual resampling (10,000 draws/year)",
        "band_definitions": {
            "ridge_point": "Deterministic full-sample Ridge(alpha=2.0) conditional median trajectory from vientiane_spatial_presets",
            "parameter_ci_95": "p025..p975: Bootstrap 95% confidence interval of the conditional median curve (parameter uncertainty only; bit-identical to Step 03 Axis 2)",
            "prediction_pi_95": "pred_pi_p025..pred_pi_p975: Full 95% cross-country prediction interval combining parameter bootstrap uncertainty with empirical 5x10 nested RidgeCV out-of-fold log1p residual draws (10 draws/replicate = 10,000 draws/year)",
        },
        "oof_residual_log1p_summary": {
            "n_oof_residuals": int(len(oof_residuals)),
            "mean": round(float(np.mean(oof_residuals)), 4),
            "std": round(float(np.std(oof_residuals)), 4),
            "q025": round(float(np.quantile(oof_residuals, 0.025)), 4),
            "q975": round(float(np.quantile(oof_residuals, 0.975)), 4),
        },
        "spatial_views": bands_out,
    }


# ---------------------------------------------------------------------------
# 4. Extrapolation Bounds & City / Trajectory Classification
# ---------------------------------------------------------------------------

def build_extrapolation_bounds_and_annotate_presets(
    df: pd.DataFrame,
    geo_presets: dict[str, Any],
    artifacts: dict[str, Any],
) -> tuple[dict[str, Any], dict[str, Any]]:
    wd_vals = df["waste_density_kg_km2_day"].to_numpy(dtype=float)
    p95 = float(np.percentile(wd_vals, 95))
    p95_thresh = round(p95, 2)
    print(f"[HARDENING 4] Computing training waste-density extrapolation bounds (P95 = {p95_thresh:,.2f} kg/km2/day) ...")

    above_df = df[df["waste_density_kg_km2_day"] > p95].sort_values("waste_density_kg_km2_day", ascending=False)
    countries_above_p95 = [str(iso) for iso in above_df["iso3c"].tolist()]

    non_micro_row = (
        df[df["land_area_km2"] >= 5000.0]
        .sort_values("waste_density_kg_km2_day", ascending=False)
        .iloc[0]
    )
    max_non_micro = {
        "iso3": str(non_micro_row["iso3c"]),
        "country": str(non_micro_row["country_name"]),
        "waste_density": round(float(non_micro_row["waste_density_kg_km2_day"]), 2),
        "land_area_km2": round(float(non_micro_row["land_area_km2"]), 1),
    }

    vte_crossings: dict[str, Any] = {}
    for view_key in ["prefecture", "urban_core"]:
        vp = artifacts["vientiane_spatial_presets"][view_key]
        vte_crossings[view_key] = {}
        for skey in ["low", "mid", "high"]:
            traj = vp["scenario_projections"][skey]["trajectory"]
            above_yrs = [int(pt["year"]) for pt in traj if float(pt["waste_density"]) > p95_thresh]
            vte_crossings[view_key][skey] = {
                "year0_wd": round(float(traj[0]["waste_density"]), 2),
                "year15_wd": round(float(traj[-1]["waste_density"]), 2),
                "crosses_p95": bool(above_yrs),
                "first_year_above_p95": above_yrs[0] if above_yrs else None,
            }

    bounds = {
        "metric": "waste_density_kg_km2_day",
        "n_training_countries": int(len(wd_vals)),
        "min": round(float(np.min(wd_vals)), 2),
        "p05": round(float(np.percentile(wd_vals, 5)), 2),
        "p25": round(float(np.percentile(wd_vals, 25)), 2),
        "p50": round(float(np.median(wd_vals)), 2),
        "p75": round(float(np.percentile(wd_vals, 75)), 2),
        "p90": round(float(np.percentile(wd_vals, 90)), 2),
        "p95_warning_threshold": p95_thresh,
        "p99": round(float(np.percentile(wd_vals, 99)), 2),
        "max": round(float(np.max(wd_vals)), 2),
        "n_countries_above_p95": int(len(countries_above_p95)),
        "countries_above_p95": countries_above_p95,
        "max_non_microstate_country": max_non_micro,
        "vientiane_trajectory_p95_crossings": vte_crossings,
    }

    city_summary: list[dict[str, Any]] = []
    updated_geo = copy.deepcopy(geo_presets)
    for pid, pdata in updated_geo["city_presets"].items():
        wd0 = float(pdata["location"]["base_waste_density_kg_km2_day"])
        pct_rank = round(float(np.mean(wd_vals <= wd0) * 100.0), 1)
        status = "within_training_p95" if wd0 <= p95_thresh else "high_density_extrapolation_warning"
        pdata["location"]["extrapolation_status"] = status
        pdata["location"]["training_percentile_rank"] = pct_rank
        city_summary.append(
            {
                "preset_id": pid,
                "name": pdata["location"]["name"],
                "base_waste_density_kg_km2_day": wd0,
                "training_percentile_rank": pct_rank,
                "extrapolation_status": status,
            }
        )

    updated_geo["extrapolation_bounds"] = bounds
    return {"bounds": bounds, "city_classifications": city_summary}, updated_geo


# ---------------------------------------------------------------------------
# 5. Presentation Chart 13 (300 DPI)
# ---------------------------------------------------------------------------

def _fmt_loco_val(val: float) -> str:
    return f"{val:.2f}" if abs(val) < 1.0 else f"{val:.1f}"


def make_chart13(
    df: pd.DataFrame,
    decoupled: dict[str, Any],
    ipcc_cmp: dict[str, Any],
    boot_bands: dict[str, Any],
    extrap: dict[str, Any],
    stress_res: dict[str, Any],
    benchmark_val: float,
) -> None:
    print("[CHART] Rendering Presentation Chart 13 (300 DPI) ...")
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    sns.set_theme(style="whitegrid", font_scale=0.92)
    fig, axes = plt.subplots(2, 2, figsize=(15.5, 10.6), dpi=300)

    # Panel A: Area-Decoupled & Confounder CV R2 (Nested RidgeCV)
    ax_a = axes[0, 0]
    short_names = {
        "total_no_area": "Total GHG ~ Total MSW\n(NO Area Divisor)",
        "total_plus_area": "Total GHG ~ MSW + log(Area)",
        "density_baseline": "Selected: GHG/km2 ~ WD\n(Per-km2 Density)",
        "density_plus_area": "Density + log(Area)",
        "density_plus_income_controls": "Density + Income Tiers",
        "density_plus_region_controls": "Density + WB Regions",
        "intensity_per_ton_mgmt_only": "Intensity (GHG/ton ~ Mgmt)",
    }
    rows_a = [r for r in decoupled["specifications"] if r["spec_id"] in short_names]
    rows_a.sort(key=lambda r: r["cv_r2"], reverse=False)
    y_a = np.arange(len(rows_a))
    cols_a = [
        "#10b981" if "total" in r["spec_id"] else ("#2563eb" if r["spec_id"] == "density_baseline" else ("#f59e0b" if "intensity" in r["spec_id"] else "#64748b"))
        for r in rows_a
    ]
    ax_a.barh(y_a, [r["cv_r2"] for r in rows_a], xerr=[r["cv_r2_std"] for r in rows_a], capsize=3, color=cols_a, edgecolor="black", linewidth=0.5)
    ax_a.set_yticks(y_a)
    ax_a.set_yticklabels([short_names[r["spec_id"]] for r in rows_a], fontsize=8.3)
    for i, r in enumerate(rows_a):
        ax_a.text(r["cv_r2"] + r["cv_r2_std"] + 0.015, i, f"{r['cv_r2']:.3f}", va="center", fontsize=8.3, fontweight="bold")
    ax_a.set_xlim(0, 1.05)
    ax_a.set_xlabel("5x10 Nested RidgeCV R2 (log1p scale)")
    ax_a.set_title("A. Area-Decoupled & Confounder Sensitivity Audit (N=126)", fontweight="bold")

    # Panel B: Deterministic Ridge + 95% Param CI vs Mass-Conserved True IPCC Tier-2 FOD
    ax_b = axes[0, 1]
    yrs = np.arange(16)
    proc_sc = ipcc_cmp["vientiane_spatial_views"]["prefecture"]["scenarios"]
    bands_pref = boot_bands["spatial_views"]["prefecture"]
    styles = [
        ("low", "Policy Action", "#10b981"),
        ("mid", "Vientiane BAU", "#f59e0b"),
        ("high", "Urban Stress", "#ef4444"),
    ]
    for sk, lbl, col in styles:
        ridge_pt = [b["ridge_point"] for b in bands_pref[sk]]
        p025 = [b["p025"] for b in bands_pref[sk]]
        p975 = [b["p975"] for b in bands_pref[sk]]
        ipcc_y = [pt["total_process_ghg_t_km2_yr"] for pt in proc_sc[sk]["trajectory"]]
        ax_b.fill_between(yrs, p025, p975, color=col, alpha=0.14)
        ax_b.plot(yrs, ridge_pt, color=col, linewidth=2.3, label=f"{lbl}: Ridge + 95% Param CI (Yr15={ridge_pt[-1]:.1f})")
        ax_b.plot(yrs, ipcc_y, color=col, linestyle="--", linewidth=1.8, alpha=0.95, label=f"{lbl}: True IPCC FOD (Yr15={ipcc_y[-1]:.1f})")
    ax_b.axhline(benchmark_val, color="#991b1b", linestyle=":", linewidth=1.6, label=f"Empirical Critical Benchmark ({benchmark_val:.1f})")
    bau15 = bands_pref["mid"][-1]
    note_txt = (
        f"BAU Yr15 Ridge: {bau15['ridge_point']:.2f} t/km2/yr\n"
        f"95% Param CI: [{bau15['p025']:.1f}, {bau15['p975']:.1f}]\n"
        f"Full 95% Pred PI: [{bau15['pred_pi_p025']:.1f}, {bau15['pred_pi_p975']:.1f}]"
    )
    ax_b.text(
        0.98,
        0.04,
        note_txt,
        transform=ax_b.transAxes,
        ha="right",
        va="bottom",
        fontsize=7.4,
        bbox=dict(boxstyle="round,pad=0.35", facecolor="white", edgecolor="#94a3b8", alpha=0.93),
        zorder=7,
    )
    ax_b.set_ylim(7.0, 96.0)
    ax_b.set_xlabel("Projection Horizon (Years)")
    ax_b.set_ylabel("Solid Waste GHG (t CO2e/km2/yr)")
    ax_b.set_title("B. Statistical Ridge (95% Param CI) vs True IPCC Tier-2 FOD", fontweight="bold")
    ax_b.legend(loc="upper left", fontsize=7.0, frameon=True, ncol=1)

    # Panel C: Training Domain Coverage & City / Trajectory P95 Extrapolation Boundary
    ax_c = axes[1, 0]
    wd_all = df["waste_density_kg_km2_day"].to_numpy(dtype=float)
    p95 = extrap["bounds"]["p95_warning_threshold"]
    counts, _, _ = ax_c.hist(np.log10(wd_all), bins=24, color="#93c5fd", edgecolor="#1e3a8a", alpha=0.82, label="126 Training Countries")
    max_hist = float(np.max(counts))
    ax_c.set_ylim(0.0, max_hist * 1.28)
    ax_c.axvline(math.log10(p95), color="#dc2626", linestyle="--", linewidth=2.0, label=f"Training P95 Guard ({p95:,.2f} kg/km2/d)")

    c_lookup = {c["preset_id"]: c for c in extrap["city_classifications"]}
    vte_cross = extrap["bounds"]["vientiane_trajectory_p95_crossings"]["urban_core"]
    bau_yr15_wd = vte_cross["mid"]["year15_wd"]
    bau_cross_yr = vte_cross["mid"]["first_year_above_p95"]
    stress_cross_yr = vte_cross["high"]["first_year_above_p95"]

    city_markers = [
        ("laos_vientiane_prefecture", f"VTE Pref\n({c_lookup['laos_vientiane_prefecture']['base_waste_density_kg_km2_day']:.1f})", 16.5, "#10b981", (7, -2), "left"),
        ("laos_vientiane_urban_core", f"VTE Core ({c_lookup['laos_vientiane_urban_core']['base_waste_density_kg_km2_day']:.2f})", 12.8, "#059669", (-7, 4), "right"),
        ("asean_hanoi", f"Hanoi ({c_lookup['asean_hanoi']['base_waste_density_kg_km2_day']:,.0f})", 9.3, "#f59e0b", (6, 2), "left"),
        ("asean_bangkok", f"Bangkok ({c_lookup['asean_bangkok']['base_waste_density_kg_km2_day']:,.0f})", 6.3, "#ef4444", (6, 2), "left"),
        ("usa_seattle", f"Seattle ({c_lookup['usa_seattle']['base_waste_density_kg_km2_day']:,.0f})", 3.3, "#b91c1c", (6, 2), "left"),
    ]
    for pid, clbl, y_pt, ccol, offset_xy, ha_align in city_markers:
        x_pt = math.log10(c_lookup[pid]["base_waste_density_kg_km2_day"])
        ax_c.scatter([x_pt], [y_pt], color=ccol, s=75, zorder=6, edgecolors="black")
        ax_c.annotate(
            clbl,
            (x_pt, y_pt),
            xytext=offset_xy,
            textcoords="offset points",
            ha=ha_align,
            va="center",
            fontsize=7.8,
            fontweight="bold",
            color=ccol,
            zorder=7,
        )

    # Dashed growth trajectory arrow from VTE Core Yr0 to Yr15 BAU crossing P95
    x_core0 = math.log10(c_lookup["laos_vientiane_urban_core"]["base_waste_density_kg_km2_day"])
    x_core15 = math.log10(bau_yr15_wd)
    y_core = 12.8
    ax_c.scatter([x_core15], [y_core], color="#d97706", marker="D", s=58, zorder=6, edgecolors="black")
    ax_c.annotate(
        "",
        xy=(x_core15, y_core),
        xytext=(x_core0, y_core),
        arrowprops=dict(arrowstyle="->", linestyle="--", color="#047857", linewidth=1.7, shrinkA=5, shrinkB=5),
        zorder=5,
    )
    ax_c.annotate(
        f"Yr15 BAU ({bau_yr15_wd:,.0f})\nP95 @ Yr {bau_cross_yr} (Yr {stress_cross_yr} Stress)",
        (x_core15, y_core),
        xytext=(6, 4),
        textcoords="offset points",
        ha="left",
        va="bottom",
        fontsize=7.4,
        fontweight="bold",
        color="#047857",
        bbox=dict(boxstyle="round,pad=0.22", facecolor="white", edgecolor="#a7f3d0", alpha=0.90),
        zorder=7,
    )

    ax_c.set_xlim(-0.15, 4.95)
    ax_c.set_xlabel("log10(Waste Density kg/km2/day) [log10(100)=2, log10(1000)=3, log10(10000)=4]")
    ax_c.set_ylabel("Number of Training Countries")
    ax_c.set_title("C. Training Domain Coverage & P95 Extrapolation Boundary", fontweight="bold")
    ax_c.legend(loc="upper left", fontsize=8.0, frameon=True)

    # Panel D: Honest Leave-One-Country-Out Error Profile (10 Peers)
    ax_d = axes[1, 1]
    loco_df = pd.DataFrame(stress_res["axis4_structural_and_regional"]["peer_loco"]).sort_values("pct_error", ascending=True)
    y_d = np.arange(len(loco_df))
    d_cols = ["#10b981" if e <= 30 else ("#f59e0b" if e <= 75 else "#ef4444") for e in loco_df["pct_error"]]
    ax_d.axvline(42.4, color="#1d4ed8", linestyle="--", linewidth=1.4, zorder=2, label="Global CV Median APE (42.4%)")
    ax_d.barh(y_d, loco_df["pct_error"], color=d_cols, edgecolor="black", linewidth=0.5, zorder=4)
    ax_d.set_yticks(y_d)
    ax_d.set_yticklabels(
        [f"{r['iso3']} ({_fmt_loco_val(float(r['actual']))} -> {_fmt_loco_val(float(r['loco_predicted']))})" for _, r in loco_df.iterrows()],
        fontsize=8.2,
    )
    for i, (_, r) in enumerate(loco_df.iterrows()):
        ax_d.text(
            r["pct_error"] + 5,
            i,
            f"{r['pct_error']:.1f}%",
            va="center",
            fontsize=8.0,
            fontweight="bold",
            zorder=6,
            bbox=dict(boxstyle="round,pad=0.18", facecolor="white", edgecolor="none", alpha=0.90),
        )
    ax_d.set_xlim(0, loco_df["pct_error"].max() * 1.18)
    ax_d.set_xlabel("Leave-One-Country-Out Absolute % Error (Original Scale)")
    ax_d.set_title("D. Transparent Single-Country Uncertainty (10-Peer LOCO)", fontweight="bold")
    ax_d.legend(loc="lower right", fontsize=8.0, frameon=True)

    fig.suptitle("Scientific Hardening: Area-Decoupling, True IPCC Tier-2 Physics & Honest Error Bounds", fontsize=13.5, fontweight="bold")
    fig.tight_layout()
    fig.savefig(ASSETS_DIR / "13_scientific_hardening_ipcc_and_decoupling.png", dpi=300)
    plt.close(fig)


# ---------------------------------------------------------------------------
# 6. Markdown Report Writer
# ---------------------------------------------------------------------------

def write_report(
    decoupled: dict[str, Any],
    ipcc_cmp: dict[str, Any],
    boot_bands: dict[str, Any],
    extrap: dict[str, Any],
    retrans_glm: dict[str, Any],
) -> None:
    lines = [
        "# Phase 2 Scientific Hardening Report (`v1.7-ds-hardened`)",
        f"Generated (UTC): {datetime.now(timezone.utc).isoformat()}",
        "",
        "## 1. Area-Decoupled & Confounder Sensitivity Audit (`N = 126`, `5x10` Nested `RidgeCV`)",
        "| Specification | Features | CV R2 (log1p) | Std | CV Med APE (%) | `pct_controlled` Coef | `collection_rate` Coef |",
        "|---|---:|---:|---:|---:|---:|---:|",
    ]
    for r in decoupled["specifications"]:
        lines.append(
            f"| {r['label']} | {r['n_features']} | {r['cv_r2']:.4f} | {r['cv_r2_std']:.4f} | "
            f"{r['cv_median_ape']:.1f}% | {r['coef_pct_controlled']:+.4f} | {r['coef_collection_rate']:+.4f} |"
        )
    lg = decoupled["laos_measurement_gap"]
    lines.append(f"\n- **Note:** {decoupled['interpretation']}")
    lines.append(
        f"- **Laos Measurement & Vintage Gap:** National WAW (`{lg['laos_where_measured']}`): "
        f"`{lg['laos_national_kg_cap_day']:.4f} kg/cap/day` vs Vientiane city survey: `{lg['vientiane_city_kg_cap_day']:.4f}` "
        f"(`{lg['city_to_national_ratio']:.2f}x` higher); `{lg['n_disposal_site_only_countries']}` countries measure at disposal/landfill site only, "
        f"`{lg['n_countries_survey_pre_2013']}` surveys pre-2013.\n"
    )

    lao_chk = ipcc_cmp["laos_national_cross_check"]
    lao_comp = ipcc_cmp["parameters"]["laos_national_composition"]
    oof_sum = boot_bands["oof_residual_log1p_summary"]
    lines.extend([
        "## 2. True IPCC 2006 Tier-2 Stoichiometric FOD Cross-Check & Uncertainty Decomposition",
        f"- **Laos National Wood-Pool Mass-Conserved Check** (`food={lao_comp['food']*100:.1f}%`, `yard={lao_comp['yard']*100:.1f}%`, "
        f"`paper={lao_comp['paper']*100:.1f}%`, `wood={lao_comp['wood']*100:.1f}%`, `DOC_wood=0.43`, `k_wood=0.035/yr`): "
        f"IPCC Process `{lao_chk['ipcc_process_total_t_km2_yr']:.4f}` (`CH4={lao_chk['ipcc_ch4_co2e_t_km2_yr']:.4f}` + "
        f"`Burn={lao_chk['ipcc_burn_co2e_t_km2_yr']:.4f}`; `effective_disposal={lao_chk['effective_disposal_share']:.4f}`, "
        f"`effective_burn={lao_chk['effective_open_burn_share']:.4f}`) vs EDGAR Actual `{lao_chk['edgar_actual_t_km2_yr']:.4f} t CO2e/km2/yr` "
        f"(`{lao_chk['relative_diff_pct']:+.2f}%`).",
        f"- **Scope Note:** {ipcc_cmp['parameters']['scope_note']}",
        f"- **Uncertainty Bands:** Deterministic `Ridge Point` (`alpha=2.0`) | `95% Param CI` (bootstrap of conditional median, `B=1,000`) | "
        f"`Full 95% Pred PI` (combining bootstrap parameters + `{oof_sum['n_oof_residuals']}` nested `RidgeCV` OOF `log1p` residuals, `std={oof_sum['std']:.4f}`, `q025={oof_sum['q025']:.4f}`, `q975={oof_sum['q975']:.4f}`).",
        "",
        "| Spatial View | Scenario | IPCC Tier-2 Yr0 -> Yr15 (`t/km2/yr`) | Ridge Point Yr15 | 95% Param CI Yr15 | Full 95% Pred PI Yr15 | 15-Yr Process Avoided GHG (Policy vs BAU) |",
        "|---|---|---:|---:|---|---|---|",
    ])
    for vk, vlabel in [("prefecture", "Prefecture (3,920 km2)"), ("urban_core", "Urban Core (348 km2)")]:
        v_ipcc = ipcc_cmp["vientiane_spatial_views"][vk]
        v_boot = boot_bands["spatial_views"][vk]
        av_str = f"`{v_ipcc['process_ghg_avoided_15yr_tons']:,.0f} t` (~`{v_ipcc['process_cars_removed_per_yr']:,.0f} cars/yr`)"
        for sk in ["low", "mid", "high"]:
            sp = v_ipcc["scenarios"][sk]
            b15 = v_boot[sk][-1]
            lines.append(
                f"| {vlabel} | {sk.upper()} | {sp['year0_process_ghg']:.2f} -> {sp['year15_process_ghg']:.2f} | "
                f"{b15['ridge_point']:.2f} | [{b15['p025']:.2f}–{b15['p975']:.2f}] | "
                f"[{b15['pred_pi_p025']:.2f}–{b15['pred_pi_p975']:.2f}] | {av_str if sk == 'low' else '-'} |"
            )

    b = extrap["bounds"]
    non_m = b["max_non_microstate_country"]
    lines.extend([
        "",
        "## 3. Training Extrapolation Bounds, City Presets & Vientiane P95 Crossings",
        f"- **Training Distribution (`N={b['n_training_countries']}`):** Min `{b['min']}`, P50 `{b['p50']}`, **P95 Guard = `{b['p95_warning_threshold']}`**, Max `{b['max']} kg/km2/day`.",
        f"- **Countries Above P95 ({b['n_countries_above_p95']}):** `{', '.join(b['countries_above_p95'])}` (all island/city microstates < 1,100 km2). Highest non-microstate (>= 5,000 km2): `{non_m['iso3']}` ({non_m['country']}, `{non_m['waste_density']} kg/km2/day`, `{non_m['land_area_km2']:,.1f} km2`).",
        "",
        "### City Presets Classification",
        "| City Preset | Waste Density (`kg/km2/d`) | Training %ile | Status |",
        "|---|---:|---:|---|",
    ])
    for c in extrap["city_classifications"]:
        lines.append(f"| {c['name']} | {c['base_waste_density_kg_km2_day']:,.2f} | {c['training_percentile_rank']:.1f}% | `{c['extrapolation_status']}` |")

    lines.extend([
        "",
        "### Vientiane 15-Year Trajectory P95 Crossing Audit",
        "| Spatial View | Scenario | Year 0 WD (`kg/km2/d`) | Year 15 WD (`kg/km2/d`) | Crosses P95 (`1,014.49`)? | First Year Above P95 |",
        "|---|---|---:|---:|---|---|",
    ])
    for vk, vlabel in [("prefecture", "Prefecture (3,920 km2)"), ("urban_core", "Urban Core (348 km2)")]:
        for sk in ["low", "mid", "high"]:
            cr = b["vientiane_trajectory_p95_crossings"][vk][sk]
            fy = f"Year {cr['first_year_above_p95']}" if cr["first_year_above_p95"] is not None else "Never (<= Yr 15)"
            lines.append(
                f"| {vlabel} | {sk.upper()} | {cr['year0_wd']:,.2f} | {cr['year15_wd']:,.2f} | "
                f"{'YES' if cr['crosses_p95'] else 'No'} | `{fy}` |"
            )

    lines.extend([
        "",
        "## 4. Original-Scale Retransformation Bias & Gamma/Tweedie GLM Benchmark (`5x10` Nested CV)",
        f"- **Duan's Smearing Estimator (fold-safe `mean(exp(resid))`):** `{retrans_glm['duan_smearing_factor_mean']:.4f} ± {retrans_glm['duan_smearing_factor_std']:.4f}`",
        f"- **Interpretation:** {retrans_glm['estimation_note']}",
        "",
        "| Estimator | CV R2 (log1p) | CV R2 Orig (Fold Mean) | Pooled OOF R2 Orig | OOF RMSE | OOF MAE | OOF MAPE (%) | OOF Med APE (%) |",
        "|---|---:|---:|---:|---:|---:|---:|---:|",
    ])
    for mr in retrans_glm["models"]:
        lines.append(
            f"| {mr['label']} | {mr['cv_r2_log1p']:.4f} | {mr['cv_r2_orig_fold_mean']:.4f} | "
            f"{mr['oof_r2_orig_pooled']:.4f} | {mr['oof_rmse_orig']:.2f} | {mr['oof_mae_orig']:.2f} | "
            f"{mr['oof_mape_pct']:.1f}% | {mr['oof_median_ape_pct']:.1f}% |"
        )
    lines.extend(["", "### 10-Peer LOCO Comparison (% Abs Error)", "| ISO3 | Actual | Ridge Med Err | Duan Mean Err | Gamma GLM Err | Tweedie p=1.5 Err |", "|---|---:|---:|---:|---:|---:|"])
    for pr in retrans_glm["peer_loco_comparison"]:
        lines.append(
            f"| {pr['iso3']} | {pr['actual_t_km2_yr']:.2f} | {pr['err_ridge_median_pct']:.1f}% | "
            f"{pr['err_ridge_duan_pct']:.1f}% | {pr['err_gamma_glm_pct']:.1f}% | {pr['err_tweedie_glm_pct']:.1f}% |"
        )

    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    (REPORTS_DIR / "phase2_scientific_hardening_report.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


def main() -> None:
    df = pd.read_csv(CLEAN_CSV)
    artifacts = json.loads(WEB_ARTIFACTS_PATH.read_text(encoding="utf-8"))
    geo_presets = json.loads(GEO_PRESETS_PATH.read_text(encoding="utf-8"))
    stress_res = json.loads(STRESS_JSON.read_text(encoding="utf-8"))

    existing_keys = [k for k in artifacts.keys() if k != "scientific_hardening"]
    snapshot_before = copy.deepcopy({k: artifacts[k] for k in existing_keys})

    ridge_alpha = float(artifacts["selected_model"]["alpha"])
    benchmark_val = float(artifacts["benchmarks"]["tipping_point_value"])

    decoupled = run_area_decoupled_audit(df)
    ipcc_cmp = run_true_ipcc_tier2_comparison(df, artifacts)
    boot_bands = run_bootstrap_uncertainty_bands(df, artifacts, ridge_alpha=ridge_alpha, n_boot=1000)
    extrap, updated_geo = build_extrapolation_bounds_and_annotate_presets(df, geo_presets, artifacts)
    retrans_glm = run_retransformation_and_glm_benchmark(df)

    make_chart13(df, decoupled, ipcc_cmp, boot_bands, extrap, stress_res, benchmark_val)
    write_report(decoupled, ipcc_cmp, boot_bands, extrap, retrans_glm)

    full_out = sanitize_for_json(
        {
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "random_state": RANDOM_STATE,
            "area_decoupled_and_confounder_audit": decoupled,
            "true_ipcc_tier2_process_comparison": ipcc_cmp,
            "bootstrap_uncertainty_bands_95": boot_bands,
            "extrapolation_domain": extrap,
            "retransformation_and_glm_benchmark": retrans_glm,
        }
    )
    out_json = PROCESSED_DIR / "scientific_hardening_results.json"
    out_json.write_text(json.dumps(full_out, indent=2, allow_nan=False), encoding="utf-8")

    # Compact UI-ready IPCC trajectories (16 points x 4 essential fields) on model_artifacts.json
    ipcc_compact = copy.deepcopy(ipcc_cmp)
    for vk in ["prefecture", "urban_core"]:
        for sk in ["low", "mid", "high"]:
            full_traj = ipcc_compact["vientiane_spatial_views"][vk]["scenarios"][sk]["trajectory"]
            ipcc_compact["vientiane_spatial_views"][vk]["scenarios"][sk]["trajectory"] = [
                {
                    "year": int(pt["year"]),
                    "total_process_ghg_t_km2_yr": pt["total_process_ghg_t_km2_yr"],
                    "ch4_co2e_t_km2_yr": pt["ch4_co2e_t_km2_yr"],
                    "open_burn_co2e_t_km2_yr": pt["open_burn_co2e_t_km2_yr"],
                }
                for pt in full_traj
            ]

    artifacts["scientific_hardening"] = sanitize_for_json(
        {
            "generated_at": full_out["generated_at"],
            "model_framing": "Empirical Scenario Explorer & Critical Benchmark (Non-Causal Association + IPCC Physics)",
            "critical_benchmark_label": "Global Empirical Critical Benchmark",
            "pm25_unit_clarification": "Emission loading rate (kg PM2.5 / km2 / year), NOT ambient concentration (ug/m3)",
            "area_decoupled_audit": decoupled,
            "true_ipcc_tier2_process_crosscheck": ipcc_compact,
            "bootstrap_uncertainty_bands_95": boot_bands,
            "extrapolation_bounds": extrap["bounds"],
            "city_extrapolation_classifications": extrap["city_classifications"],
            "retransformation_and_glm_benchmark": retrans_glm,
        }
    )

    for k in existing_keys:
        assert artifacts[k] == snapshot_before[k], f"Pre-existing key mutated: {k}"

    WEB_ARTIFACTS_PATH.write_text(json.dumps(artifacts, indent=2, allow_nan=False), encoding="utf-8")
    GEO_PRESETS_PATH.write_text(json.dumps(sanitize_for_json(updated_geo), indent=2, allow_nan=False), encoding="utf-8")

    print(f"[DONE] Saved {out_json}")
    print(f"[DONE] Saved {REPORTS_DIR / 'phase2_scientific_hardening_report.md'}")
    print(f"[DONE] Saved {ASSETS_DIR / '13_scientific_hardening_ipcc_and_decoupling.png'}")
    print(f"[DONE] Attached 'scientific_hardening' (key #18) to {WEB_ARTIFACTS_PATH} ({WEB_ARTIFACTS_PATH.stat().st_size:,} bytes)")
    print(f"[DONE] Annotated extrapolation bounds on {GEO_PRESETS_PATH} ({GEO_PRESETS_PATH.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
