#!/usr/bin/env python3
"""
Step 09: Export Waste Simulator v2.1.0 Web Data Bundle
Generates strict JSON (`web-simulator/src/data/v2_model_bundle.json`) for the
100% client-side Data Science Dashboard without altering v1.7 artifacts.
"""

from __future__ import annotations

import json
import math
import sys
from dataclasses import asdict, is_dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np

ROOT_DIR = Path(__file__).resolve().parents[2]
DS_PIPELINE = ROOT_DIR / "ds-pipeline"
if str(DS_PIPELINE) not in sys.path:
    sys.path.insert(0, str(DS_PIPELINE))

from waste_model import (  # noqa: E402
    CLIMATE_PRESETS,
    GLOBAL_10_CITY_SPECS,
    GWP_PROFILES,
    MODEL_VERSION,
    PM25_OPEN_BURN_EF_RANGE_KG_PER_TON,
    SCHEMA_VERSION,
    VIENTIANE_SCENARIOS,
    WASTE_FRACTIONS,
    CityProfile,
    PolicyScenario,
    WasteDynamicModel,
    compare_climate_sources_126,
    compare_spinup_modes_126,
    compute_multi_denominator_profile,
    load_climatetrace_snapshot,
    run_global_10_city_stress_test,
    run_oat_tornado,
    run_rank_sensitivity,
    triangulate_laos_inventories,
)
from waste_model.benchmark import _evaluate_126_countries  # noqa: E402
from waste_model.cli import (  # noqa: E402
    _collect_dataset_checksums,
    _get_git_commit,
    _get_package_versions,
)
from waste_model.config import (  # noqa: E402
    AIR_OPEN_BURN_EF_KG_PER_TON,
    BIO_ORGANIC_POOLS,
    BIO_TREATMENT_EF,
    BIODEGRADABLE_POOLS,
    C_TO_CH4,
    C_TO_CO2,
    F_CH4,
    FRACTION_ORDER,
    IPCC_K_RATES,
    MCF_DEFAULTS,
    OX_DEFAULTS,
    THERMAL_EF,
    WTE_PM25_KG_PER_TON,
)


def _sanitize_json(obj: Any) -> Any:
    """Recursively enforce strict JSON values (zero NaN/Inf, zero -0.0, tuples -> lists)."""
    if is_dataclass(obj) and not isinstance(obj, type):
        return _sanitize_json(asdict(obj))
    if isinstance(obj, dict):
        return {str(k): _sanitize_json(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [_sanitize_json(v) for v in obj]
    if isinstance(obj, bool):
        return obj
    if isinstance(obj, (np.integer, int)):
        return int(obj)
    if isinstance(obj, (np.floating, float)):
        val = float(obj)
        if not math.isfinite(val):
            raise ValueError(f"Non-finite float encountered in JSON export: {val!r}")
        return 0.0 if val == 0.0 else val
    return obj


def _stochastic_with_annual_fan(
    model: WasteDynamicModel,
    city: CityProfile,
    scenario: PolicyScenario,
    years: int = 15,
    n_paths: int = 150,
    seed: int = 42,
) -> dict[str, Any]:
    """Compute scalar stochastic summary plus per-year P05/P50/P95 GHG density fan."""
    rng = np.random.default_rng(seed)
    g = city.growth_rate if scenario.growth_rate is None else scenario.growth_rate
    c = city.per_capita_growth if scenario.per_capita_growth is None else scenario.per_capita_growth
    mu_g = (1.0 + g) * (1.0 + c) - 1.0

    ghg_dens = np.zeros((n_paths, years + 1), dtype=float)
    pm25_dry = np.zeros((n_paths, years + 1), dtype=float)
    overflow_years: list[int] = []

    for i in range(n_paths):
        k_m = float(np.clip(rng.normal(1.0, 0.20), 0.50, 1.60))
        df_m = float(np.clip(rng.normal(1.0, 0.15), 0.65, 1.35))
        ob_m = float(np.clip(rng.normal(1.0, 0.20), 0.40, 1.60))
        pm_m = float(np.clip(math.exp(rng.normal(0.0, 0.35)), 0.40, 2.50))

        annual_g = rng.normal(mu_g, 0.015, size=years)
        jumps = (rng.random(size=years) < 0.069) * rng.normal(0.0, 0.045, size=years)
        g_seq = (annual_g + jumps).tolist()

        out = model.simulate(
            city,
            scenario,
            years=years,
            k_mult=k_m,
            doc_f_mult=df_m,
            open_burn_mult=ob_m,
            ef_pm25_mult=pm_m,
            growth_overrides=g_seq,
        )
        ghg_dens[i, :] = [pt["ghg_density_t_km2_yr"] for pt in out.trajectory]
        pm25_dry[i, :] = [pt["pm25_box_dry_peak_delta_c_ug_m3"] for pt in out.trajectory]
        if out.first_overflow_year is not None:
            overflow_years.append(out.first_overflow_year)

    return {
        "n_paths": n_paths,
        "seed": seed,
        "prob_capacity_overflow": round(len(overflow_years) / float(n_paths), 4),
        "median_overflow_year": float(np.median(overflow_years)) if overflow_years else None,
        "yr15_ghg_density_p05": round(float(np.percentile(ghg_dens[:, -1], 5)), 3),
        "yr15_ghg_density_p50": round(float(np.percentile(ghg_dens[:, -1], 50)), 3),
        "yr15_ghg_density_p95": round(float(np.percentile(ghg_dens[:, -1], 95)), 3),
        "yr15_dry_peak_dc_p05": round(float(np.percentile(pm25_dry[:, -1], 5)), 4),
        "yr15_dry_peak_dc_p50": round(float(np.percentile(pm25_dry[:, -1], 50)), 4),
        "yr15_dry_peak_dc_p95": round(float(np.percentile(pm25_dry[:, -1], 95)), 4),
        "annual_ghg_density_p05": [round(float(x), 3) for x in np.percentile(ghg_dens, 5, axis=0)],
        "annual_ghg_density_p50": [round(float(x), 3) for x in np.percentile(ghg_dens, 50, axis=0)],
        "annual_ghg_density_p95": [round(float(x), 3) for x in np.percentile(ghg_dens, 95, axis=0)],
    }


def main() -> None:
    clean_csv = DS_PIPELINE / "data" / "processed" / "clean_merged_dataset.csv"
    coords_json = DS_PIPELINE / "data" / "processed" / "country_coords.json"
    nasa_126_cache = DS_PIPELINE / "data" / "raw" / "nasa_power" / "nasa_power_126_countries.json"
    nasa_10_cache = DS_PIPELINE / "data" / "raw" / "nasa_power" / "nasa_power_10_global_cities.json"
    eurostat_cache = DS_PIPELINE / "data" / "raw" / "eurostat" / "eurostat_eu_landfill_history.json"
    ct_json = DS_PIPELINE / "data" / "raw" / "climate_trace" / "climatetrace_lao_waste.json"
    wb_city_csv = DS_PIPELINE / "data" / "raw" / "worldbank_what_a_waste" / "wb_what_a_waste_city.csv"
    lp_city_json = DS_PIPELINE / "waste_model" / "cities" / "luang_prabang_urban_2024.json"

    model = WasteDynamicModel(gwp_profile="AR5", spin_up_years=100, spin_up_mode="piecewise")

    city_presets = {
        "vientiane_prefecture_field_2024": CityProfile.from_preset("vientiane_prefecture_field_2024").to_dict(),
        "vientiane_urban_core_field_2024": CityProfile.from_preset("vientiane_urban_core_field_2024").to_dict(),
        "vientiane_wb2015_legacy": CityProfile.from_preset("vientiane_wb2015_legacy").to_dict(),
        "luang_prabang_urban_2024": CityProfile.from_json(lp_city_json).to_dict(),
    }

    # Precompute Vientiane Prefecture (5 scenarios x stochastic fan + OAT + PRCC)
    vte_city = CityProfile.from_preset("vientiane_prefecture_field_2024")
    precomputed_vientiane: dict[str, Any] = {}
    for sk, sc in VIENTIANE_SCENARIOS.items():
        out = model.simulate(vte_city, sc, years=15)
        precomputed_vientiane[sk] = {
            "scenario_id": sk,
            "label": sc.label,
            "first_overflow_year": out.first_overflow_year,
            "cumulative_ghg_t_co2e": out.cumulative_ghg_t_co2e,
            "cumulative_scope1_ghg_t_co2e": out.cumulative_scope1_ghg_t_co2e,
            "cumulative_scope3_ghg_t_co2e": out.cumulative_scope3_ghg_t_co2e,
            "cumulative_pm25_tons": out.cumulative_pm25_tons,
            "cumulative_overflow_tons": out.cumulative_overflow_tons,
            "multi_denominator_yr_end": compute_multi_denominator_profile(out, -1),
            "trajectory": out.trajectory,
            "stochastic": _stochastic_with_annual_fan(model, vte_city, sc, years=15, n_paths=150, seed=42),
            "sensitivity_oat_tornado": run_oat_tornado(model, vte_city, sc, years=15),
            "sensitivity_rank_prcc": run_rank_sensitivity(model, vte_city, sc, years=15, n_paths=150, seed=42),
        }

    # Precompute Luang Prabang parity check scenarios
    lp_city = CityProfile.from_json(lp_city_json)
    precomputed_luang_prabang: dict[str, Any] = {}
    for sk in ("bau_km32_overflow", "integrated_policy_action"):
        sc = VIENTIANE_SCENARIOS[sk]
        out_lp = model.simulate(lp_city, sc, years=15)
        precomputed_luang_prabang[sk] = {
            "scenario_id": sk,
            "first_overflow_year": out_lp.first_overflow_year,
            "cumulative_ghg_t_co2e": out_lp.cumulative_ghg_t_co2e,
            "cumulative_overflow_tons": out_lp.cumulative_overflow_tons,
            "trajectory": out_lp.trajectory,
        }

    # 126-country zero-fit validation + A/B checks
    val_summary, val_countries = _evaluate_126_countries(
        clean_csv,
        coords_json,
        gwp_profile="AR5",
        nasa_power_cache=nasa_126_cache,
        eurostat_cache=eurostat_cache,
        spin_up_mode="piecewise",
    )
    climate_ab_full = compare_climate_sources_126(
        clean_csv,
        coords_json,
        nasa_126_cache,
        gwp_profile="AR5",
        eurostat_cache=eurostat_cache,
        spin_up_mode="piecewise",
    )
    spinup_ab_full = compare_spinup_modes_126(
        clean_csv,
        coords_json,
        gwp_profile="AR5",
        nasa_power_cache=nasa_126_cache,
        eurostat_cache=eurostat_cache,
    )

    # Triangulation & Lao Climate TRACE dumpsite points
    tri_lao = triangulate_laos_inventories(clean_csv, coords_json, ct_json, gwp_profile="AR5")
    ct_raw = load_climatetrace_snapshot(ct_json)
    dumpsite_points: list[dict[str, Any]] = []
    for asset in ct_raw.get("dumpsite_assets", []):
        geom = (asset.get("Centroid") or {}).get("Geometry") or [None, None]
        co2e_row = next((e for e in asset.get("EmissionsSummary", []) if e.get("Gas") == "co2e_100yr"), {})
        dumpsite_points.append(
            {
                "id": int(asset["Id"]),
                "name": str(asset.get("Name", "")),
                "lon": round(float(geom[0]), 6) if geom[0] is not None else None,
                "lat": round(float(geom[1]), 6) if geom[1] is not None else None,
                "emissions_co2e_100yr_t_yr": round(
                    float(co2e_row.get("EmissionsQuantity", co2e_row.get("Emissions", 0.0)) or 0.0), 1
                ),
                "detected_area_m2": round(float(co2e_row.get("Capacity", 0.0) or 0.0), 1),
                "activity_tons": round(float(co2e_row.get("Activity", 0.0) or 0.0), 1),
            }
        )

    # 10 Global stress-test cities enriched with coordinates + area
    g10 = run_global_10_city_stress_test(wb_city_csv, nasa_10_cache=nasa_10_cache, years=15, gwp_profile="AR5")
    spec_by_id = {s["city_id"]: s for s in GLOBAL_10_CITY_SPECS}
    for row in g10["cities"]:
        sp = spec_by_id.get(row["city_id"], {})
        row["lat"] = float(sp["lat"])
        row["lon"] = float(sp["lon"])
        row["area_km2"] = float(sp["area_km2"])

    bundle = {
        "meta": {
            "model_version": MODEL_VERSION,
            "schema_version": SCHEMA_VERSION,
            "generated_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "git_commit": _get_git_commit(ROOT_DIR),
            "package_versions": _get_package_versions(),
            "dataset_checksums": _collect_dataset_checksums(ROOT_DIR),
            "primary_validation_metric": "All 126 countries (zero statistical parameter fitting)",
        },
        "constants": {
            "FRACTION_ORDER": list(FRACTION_ORDER),
            "BIODEGRADABLE_POOLS": list(BIODEGRADABLE_POOLS),
            "BIO_ORGANIC_POOLS": list(BIO_ORGANIC_POOLS),
            "WASTE_FRACTIONS": {k: asdict(v) for k, v in WASTE_FRACTIONS.items()},
            "MCF_DEFAULTS": MCF_DEFAULTS,
            "OX_DEFAULTS": OX_DEFAULTS,
            "IPCC_K_RATES": IPCC_K_RATES,
            "BIO_TREATMENT_EF": BIO_TREATMENT_EF,
            "THERMAL_EF": THERMAL_EF,
            "AIR_OPEN_BURN_EF_KG_PER_TON": AIR_OPEN_BURN_EF_KG_PER_TON,
            "PM25_OPEN_BURN_EF_RANGE_KG_PER_TON": PM25_OPEN_BURN_EF_RANGE_KG_PER_TON,
            "WTE_PM25_KG_PER_TON": WTE_PM25_KG_PER_TON,
            "GWP_PROFILES": GWP_PROFILES,
            "F_CH4": F_CH4,
            "C_TO_CH4": C_TO_CH4,
            "C_TO_CO2": C_TO_CO2,
        },
        "climate_presets": {k: asdict(v) for k, v in CLIMATE_PRESETS.items()},
        "city_presets": city_presets,
        "scenarios": {k: asdict(v) for k, v in VIENTIANE_SCENARIOS.items()},
        "precomputed_vientiane": precomputed_vientiane,
        "precomputed_luang_prabang": precomputed_luang_prabang,
        "validation_126": {
            "summary": val_summary,
            "countries": val_countries,
            "climate_ab": {
                "delta_r2_log1p": climate_ab_full["delta_r2_log1p"],
                "delta_median_ape_pct": climate_ab_full["delta_median_ape_pct"],
                "n_zone_reclassified": climate_ab_full["n_zone_reclassified"],
                "proxy_r2_log1p": climate_ab_full["latitude_proxy"]["zero_fit_r2_log1p"],
                "proxy_median_ape_pct": climate_ab_full["latitude_proxy"]["zero_fit_median_ape_pct"],
                "nasa_r2_log1p": climate_ab_full["nasa_power_merra2"]["zero_fit_r2_log1p"],
                "nasa_median_ape_pct": climate_ab_full["nasa_power_merra2"]["zero_fit_median_ape_pct"],
                "reclassified_examples": climate_ab_full["reclassified_examples"],
            },
            "spinup_ab": {
                "delta_r2_log1p": spinup_ab_full["delta_r2_log1p"],
                "delta_median_ape_pct": spinup_ab_full["delta_median_ape_pct"],
                "piecewise_r2_log1p": spinup_ab_full["piecewise"]["zero_fit_r2_log1p"],
                "constant_r2_log1p": spinup_ab_full["constant"]["zero_fit_r2_log1p"],
                "piecewise_median_ape_pct": spinup_ab_full["piecewise"]["zero_fit_median_ape_pct"],
                "constant_median_ape_pct": spinup_ab_full["constant"]["zero_fit_median_ape_pct"],
            },
        },
        "triangulation_lao": {
            **tri_lao,
            "dumpsite_points": dumpsite_points,
        },
        "global_10_cities": g10,
    }

    clean_bundle = _sanitize_json(bundle)
    out_path = ROOT_DIR / "web-simulator" / "src" / "data" / "v2_model_bundle.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    serialized = json.dumps(clean_bundle, indent=2, allow_nan=False) + "\n"
    out_path.write_text(serialized, encoding="utf-8")
    print(f"[OK] Exported v2.1.0 web bundle -> {out_path} ({len(serialized):,} bytes)")


if __name__ == "__main__":
    main()
