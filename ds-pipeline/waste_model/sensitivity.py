"""Global Sensitivity & Uncertainty Attribution: OAT Tornado + Monte Carlo Spearman/PRCC."""

from __future__ import annotations

import math
from dataclasses import replace
from typing import Any

import numpy as np
from scipy.stats import rankdata, spearmanr

from .dynamics import CityProfile, PolicyScenario, SimulationOutput, WasteDynamicModel


def _scale_city_scenario_capacity(
    city: CityProfile,
    scenario: PolicyScenario,
    legacy_cap_mult: float,
    sanitary_cap_mult: float | None = None,
) -> tuple[CityProfile, PolicyScenario]:
    san_mult = legacy_cap_mult if sanitary_cap_mult is None else sanitary_cap_mult
    c2 = (
        replace(city, landfill_remaining_capacity_tons=max(city.landfill_remaining_capacity_tons * legacy_cap_mult, 0.0))
        if city.landfill_remaining_capacity_tons is not None
        else city
    )
    s2 = (
        replace(scenario, expansion_capacity_tons=max(scenario.expansion_capacity_tons * san_mult, 0.0))
        if scenario.expansion_capacity_tons > 0.0
        else scenario
    )
    return c2, s2


def _eval_outcomes(out: SimulationOutput) -> tuple[float, float, float]:
    pt = out.trajectory[-1]
    return (
        float(pt["ghg_density_t_km2_yr"]),
        float(pt["pm25_box_dry_peak_delta_c_ug_m3"]),
        float(out.cumulative_overflow_tons),
    )


def run_oat_tornado(
    model: WasteDynamicModel,
    city: CityProfile,
    scenario: PolicyScenario,
    years: int = 15,
    delta_frac: float = 0.20,
) -> dict[str, Any]:
    """Run one-at-a-time +/- delta_frac perturbations across key physical and policy drivers."""
    if not (0.0 < delta_frac < 1.0):
        raise ValueError(f"delta_frac must be in (0, 1), got {delta_frac}")

    base_out = model.simulate(city, scenario, years=years)
    base_ghg, base_dry, _ = _eval_outcomes(base_out)

    eff_growth = city.growth_rate if scenario.growth_rate is None else scenario.growth_rate
    eff_lfg = (
        scenario.target_lfg_capture_efficiency
        if scenario.target_lfg_capture_efficiency > 0.0
        else city.base_lfg_capture_efficiency
    )

    specs: list[tuple[str, float, float, float, Any]] = [
        (
            "k_decay_rate",
            1.0,
            1.0 - delta_frac,
            1.0 + delta_frac,
            lambda mult: model.simulate(city, scenario, years=years, k_mult=mult),
        ),
        (
            "doc_f",
            1.0,
            1.0 - delta_frac,
            1.0 + delta_frac,
            lambda mult: model.simulate(city, scenario, years=years, doc_f_mult=mult),
        ),
        (
            "open_burn_share",
            1.0,
            1.0 - delta_frac,
            1.0 + delta_frac,
            lambda mult: model.simulate(city, scenario, years=years, open_burn_mult=mult),
        ),
        (
            "pm25_emission_factor",
            1.0,
            1.0 - delta_frac,
            1.0 + delta_frac,
            lambda mult: model.simulate(city, scenario, years=years, ef_pm25_mult=mult),
        ),
        (
            "msw_growth_rate",
            eff_growth,
            eff_growth * (1.0 - delta_frac),
            eff_growth * (1.0 + delta_frac),
            lambda g_val: model.simulate(city, replace(scenario, growth_rate=g_val), years=years),
        ),
    ]

    if city.landfill_remaining_capacity_tons is not None or scenario.expansion_capacity_tons > 0.0:
        specs.append(
            (
                "landfill_capacity",
                1.0,
                1.0 - delta_frac,
                1.0 + delta_frac,
                lambda mult: model.simulate(*_scale_city_scenario_capacity(city, scenario, mult), years=years),
            )
        )

    if scenario.target_lfg_capture_efficiency > 0.0 or city.base_lfg_capture_efficiency > 0.0:
        lfg_low = min(max(eff_lfg * (1.0 - delta_frac), 0.0), 0.95)
        lfg_high = min(max(eff_lfg * (1.0 + delta_frac), 0.0), 0.95)
        specs.append(
            (
                "sanitary_lfg_capture",
                eff_lfg,
                lfg_low,
                lfg_high,
                lambda lfg_val: model.simulate(
                    replace(city, base_lfg_capture_efficiency=min(city.base_lfg_capture_efficiency, lfg_val)),
                    replace(scenario, target_lfg_capture_efficiency=lfg_val),
                    years=years,
                ),
            )
        )

    ghg_tornado: list[dict[str, Any]] = []
    pm25_tornado: list[dict[str, Any]] = []
    for pname, base_v, low_v, high_v, runner in specs:
        low_ghg, low_dry, _ = _eval_outcomes(runner(low_v))
        high_ghg, high_dry, _ = _eval_outcomes(runner(high_v))
        ghg_tornado.append(
            {
                "parameter": pname,
                "base_value": round(base_v, 4),
                "low_value": round(low_v, 4),
                "high_value": round(high_v, 4),
                "low_outcome": round(low_ghg, 4),
                "high_outcome": round(high_ghg, 4),
                "abs_swing": round(abs(high_ghg - low_ghg), 4),
            }
        )
        pm25_tornado.append(
            {
                "parameter": pname,
                "base_value": round(base_v, 4),
                "low_value": round(low_v, 4),
                "high_value": round(high_v, 4),
                "low_outcome": round(low_dry, 4),
                "high_outcome": round(high_dry, 4),
                "abs_swing": round(abs(high_dry - low_dry), 4),
            }
        )

    ghg_tornado.sort(key=lambda r: r["abs_swing"], reverse=True)
    pm25_tornado.sort(key=lambda r: r["abs_swing"], reverse=True)

    return {
        "scenario_id": scenario.scenario_id,
        "years": years,
        "delta_frac": delta_frac,
        "base_yr15_ghg_density": round(base_ghg, 4),
        "base_yr15_pm25_dry_peak_delta_c": round(base_dry, 4),
        "ghg_tornado": ghg_tornado,
        "pm25_dry_peak_tornado": pm25_tornado,
    }


def _compute_prcc(X: np.ndarray, y: np.ndarray) -> np.ndarray:
    """Partial Rank Correlation Coefficient for each predictor column in X against y (zero-variance safe)."""
    n, k = X.shape
    if float(np.std(y)) < 1e-12:
        return np.zeros(k, dtype=float)
    rx = np.column_stack([rankdata(X[:, j], method="average") for j in range(k)])
    ry = rankdata(y, method="average")
    if float(np.std(ry)) < 1e-12:
        return np.zeros(k, dtype=float)

    prccs = np.zeros(k, dtype=float)
    ry_norm = float(np.linalg.norm(ry - float(np.mean(ry))))
    for j in range(k):
        if float(np.std(rx[:, j])) < 1e-12:
            prccs[j] = 0.0
            continue
        others = [idx for idx in range(k) if idx != j]
        design = np.column_stack([np.ones(n), rx[:, others]]) if others else np.ones((n, 1))
        beta_x, *_ = np.linalg.lstsq(design, rx[:, j], rcond=None)
        beta_y, *_ = np.linalg.lstsq(design, ry, rcond=None)
        res_x = rx[:, j] - design @ beta_x
        res_y = ry - design @ beta_y
        rx_norm = float(np.linalg.norm(rx[:, j] - float(np.mean(rx[:, j]))))
        if float(np.linalg.norm(res_x)) < 1e-10 * rx_norm or float(np.linalg.norm(res_y)) < 1e-10 * ry_norm:
            prccs[j] = 0.0
            continue
        denom = float(np.linalg.norm(res_x) * np.linalg.norm(res_y))
        if denom < 1e-12:
            prccs[j] = 0.0
        else:
            prccs[j] = float(np.clip(np.dot(res_x, res_y) / denom, -1.0, 1.0))
    return prccs


def _rank_target_drivers(
    X: np.ndarray,
    driver_names: tuple[str, ...],
    y: np.ndarray,
) -> list[dict[str, Any]]:
    y_var_ok = float(np.std(y)) >= 1e-12
    prccs = _compute_prcc(X, y)
    rows: list[dict[str, Any]] = []
    for j, name in enumerate(driver_names):
        col_var_ok = float(np.std(X[:, j])) >= 1e-12
        defined = bool(y_var_ok and col_var_ok)
        if not defined:
            rho = 0.0
            prcc_val = 0.0
        else:
            rho_raw = float(spearmanr(X[:, j], y).statistic)
            rho = 0.0 if not math.isfinite(rho_raw) else rho_raw
            prcc_val = float(prccs[j])
        rows.append(
            {
                "driver": name,
                "spearman_rho": round(rho, 4),
                "prcc": round(prcc_val, 4),
                "defined": defined,
            }
        )
    rows.sort(key=lambda r: abs(r["prcc"]), reverse=True)
    return rows


def run_rank_sensitivity(
    model: WasteDynamicModel,
    city: CityProfile,
    scenario: PolicyScenario,
    years: int = 15,
    n_paths: int = 200,
    seed: int = 42,
) -> dict[str, Any]:
    """Monte Carlo global rank sensitivity (Spearman rho + PRCC) with decoupled legacy/sanitary capacity uncertainty."""
    rng = np.random.default_rng(seed)
    g = city.growth_rate if scenario.growth_rate is None else scenario.growth_rate
    c = city.per_capita_growth if scenario.per_capita_growth is None else scenario.per_capita_growth
    mu_g = (1.0 + g) * (1.0 + c) - 1.0

    driver_names = (
        "k_mult",
        "doc_f_mult",
        "open_burn_mult",
        "ef_pm25_mult",
        "legacy_cap_mult",
        "sanitary_cap_mult",
        "mean_realized_growth",
    )
    X = np.zeros((n_paths, len(driver_names)), dtype=float)
    y_ghg = np.zeros(n_paths, dtype=float)
    y_dry = np.zeros(n_paths, dtype=float)
    y_ov = np.zeros(n_paths, dtype=float)

    has_legacy_cap = city.landfill_remaining_capacity_tons is not None
    has_sanitary_cap = (
        scenario.capacity_expansion_year is not None and scenario.expansion_capacity_tons > 0.0
    )

    for i in range(n_paths):
        k_m = float(np.clip(rng.normal(1.0, 0.20), 0.50, 1.60))
        df_m = float(np.clip(rng.normal(1.0, 0.15), 0.65, 1.35))
        ob_m = float(np.clip(rng.normal(1.0, 0.20), 0.40, 1.60))
        pm_m = float(np.clip(math.exp(rng.normal(0.0, 0.35)), 0.40, 2.50))
        leg_cap_m = float(np.clip(rng.normal(1.0, 0.15), 0.70, 1.30)) if has_legacy_cap else 1.0
        san_cap_m = float(np.clip(rng.normal(1.0, 0.15), 0.70, 1.30)) if has_sanitary_cap else 1.0

        annual_g = rng.normal(mu_g, 0.015, size=years)
        jumps = (rng.random(size=years) < 0.069) * rng.normal(0.0, 0.045, size=years)
        g_seq = (annual_g + jumps).tolist()

        c_i, s_i = _scale_city_scenario_capacity(city, scenario, leg_cap_m, san_cap_m)
        out = model.simulate(
            c_i,
            s_i,
            years=years,
            k_mult=k_m,
            doc_f_mult=df_m,
            open_burn_mult=ob_m,
            ef_pm25_mult=pm_m,
            growth_overrides=g_seq,
        )
        ghg_val, dry_val, ov_val = _eval_outcomes(out)
        X[i, :] = [k_m, df_m, ob_m, pm_m, leg_cap_m, san_cap_m, float(np.mean(g_seq))]
        y_ghg[i] = ghg_val
        y_dry[i] = dry_val
        y_ov[i] = ov_val

    return {
        "scenario_id": scenario.scenario_id,
        "years": years,
        "n_paths": n_paths,
        "seed": seed,
        "outcomes_summary": {
            "yr15_ghg_density_p05_p50_p95": [round(float(v), 3) for v in np.percentile(y_ghg, [5, 50, 95])],
            "yr15_pm25_dry_peak_p05_p50_p95": [round(float(v), 3) for v in np.percentile(y_dry, [5, 50, 95])],
            "cumulative_overflow_p05_p50_p95": [round(float(v), 1) for v in np.percentile(y_ov, [5, 50, 95])],
        },
        "yr15_ghg_density_drivers": _rank_target_drivers(X, driver_names, y_ghg),
        "yr15_pm25_dry_peak_drivers": _rank_target_drivers(X, driver_names, y_dry),
        "cumulative_overflow_drivers": _rank_target_drivers(X, driver_names, y_ov),
    }
