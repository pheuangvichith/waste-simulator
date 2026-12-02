"""CLI entry point for the v2.1 Unified Closed-Loop Dynamic Waste Model."""

from __future__ import annotations

import argparse
import hashlib
import importlib.metadata
import json
import platform
import subprocess
from dataclasses import asdict, replace
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .benchmark import (
    compare_climate_sources_126,
    compare_spinup_modes_126,
    compute_multi_denominator_profile,
    triangulate_laos_inventories,
    validate_physics_against_126_countries,
)
from .climate import CLIMATE_PRESETS, ClimateProfile
from .config import MODEL_VERSION, SCHEMA_VERSION
from .dynamics import CityProfile, VIENTIANE_SCENARIOS, WasteDynamicModel
from .external_data import fetch_nasa_power_climate
from .global_cities import run_global_10_city_stress_test
from .sensitivity import run_oat_tornado, run_rank_sensitivity


def _get_git_commit(root: Path) -> str:
    try:
        out = subprocess.check_output(
            ["git", "rev-parse", "--short", "HEAD"],
            cwd=root,
            text=True,
            stderr=subprocess.DEVNULL,
        )
        return out.strip() or "unknown"
    except Exception:
        return "unknown"


def _get_git_dirty(root: Path) -> bool:
    try:
        out = subprocess.check_output(
            ["git", "status", "--porcelain"],
            cwd=root,
            text=True,
            stderr=subprocess.DEVNULL,
        )
        return bool(out.strip())
    except Exception:
        return False


def _get_package_versions() -> dict[str, str]:
    pkgs = ("numpy", "pandas", "scikit-learn", "scipy")
    out: dict[str, str] = {}
    for pkg in pkgs:
        try:
            out[pkg] = importlib.metadata.version(pkg)
        except importlib.metadata.PackageNotFoundError:
            out[pkg] = "not_installed"
    return out


def _collect_dataset_checksums(root: Path) -> dict[str, str]:
    targets = {
        "clean_merged_dataset.csv": root / "ds-pipeline" / "data" / "processed" / "clean_merged_dataset.csv",
        "country_coords.json": root / "ds-pipeline" / "data" / "processed" / "country_coords.json",
        "nasa_power_126_countries.json": root / "ds-pipeline" / "data" / "raw" / "nasa_power" / "nasa_power_126_countries.json",
        "nasa_power_10_global_cities.json": root / "ds-pipeline" / "data" / "raw" / "nasa_power" / "nasa_power_10_global_cities.json",
        "eurostat_eu_landfill_history.json": root / "ds-pipeline" / "data" / "raw" / "eurostat" / "eurostat_eu_landfill_history.json",
        "climatetrace_lao_waste.json": root / "ds-pipeline" / "data" / "raw" / "climate_trace" / "climatetrace_lao_waste.json",
        "wb_what_a_waste_country.csv": root / "ds-pipeline" / "data" / "raw" / "worldbank_what_a_waste" / "wb_what_a_waste_country.csv",
        "wb_what_a_waste_city.csv": root / "ds-pipeline" / "data" / "raw" / "worldbank_what_a_waste" / "wb_what_a_waste_city.csv",
    }
    checksums: dict[str, str] = {}
    for name, path in targets.items():
        if path.exists():
            h = hashlib.sha256()
            with path.open("rb") as fh:
                for chunk in iter(lambda: fh.read(65536), b""):
                    h.update(chunk)
            checksums[name] = h.hexdigest()
    return checksums


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=f"Waste Simulator v{MODEL_VERSION} Unified Dynamic Model")
    parser.add_argument("--preset", default="vientiane_prefecture_field_2024")
    parser.add_argument("--city-config", default=None, help="Path to custom city JSON config")
    parser.add_argument(
        "--fetch-climate-latlon",
        default=None,
        help="Optional 'LAT,LON' to fetch live NASA POWER climatology and override city climate",
    )
    parser.add_argument("--scenario", default="integrated_policy_action")
    parser.add_argument("--all-scenarios", action="store_true")
    parser.add_argument("--years", type=int, default=15)
    parser.add_argument("--gwp", choices=["AR5", "AR6"], default="AR5")
    parser.add_argument("--stochastic", type=int, default=0, help="Number of stochastic ensemble paths")
    parser.add_argument("--sensitivity", action="store_true", help="Run OAT Tornado + Spearman/PRCC rank sensitivity")
    parser.add_argument("--validate-126", action="store_true")
    parser.add_argument("--compare-climate-126", action="store_true", help="A/B compare proxy vs NASA POWER on 126 countries")
    parser.add_argument("--compare-spinup-126", action="store_true", help="A/B compare piecewise vs constant 100-yr spin-up on 126 countries")
    parser.add_argument("--triangulate-lao", action="store_true")
    parser.add_argument("--compare-climates", action="store_true")
    parser.add_argument("--global-10-cities", action="store_true", help="Run 10-city global stress test (WB + NASA POWER)")
    parser.add_argument("--export-json", default=None, help="Write strict JSON report to path")
    args = parser.parse_args(argv)

    climate_override: ClimateProfile | None = None
    if args.fetch_climate_latlon:
        lat_s, lon_s = args.fetch_climate_latlon.split(",", maxsplit=1)
        climate_override = fetch_nasa_power_climate(float(lat_s.strip()), float(lon_s.strip()))

    if args.city_config:
        city = CityProfile.from_json(args.city_config, climate_override=climate_override)
    else:
        base_city = CityProfile.from_preset(args.preset)
        city = replace(base_city, climate=climate_override) if climate_override is not None else base_city

    root = Path(__file__).resolve().parents[2]
    model = WasteDynamicModel(gwp_profile=args.gwp, spin_up_years=100)
    print(
        f"=== City: {city.name} (scale={city.spatial_scale}, area={city.area_km2} km2, "
        f"MSW={city.msw_tons_per_day} t/d, cap={city.landfill_remaining_capacity_tons}) ==="
    )
    print(
        f"    Climate: {city.climate.name} | MAT={city.climate.mat_c}C, MAP={city.climate.map_mm}mm/yr, "
        f"VC_ann={city.climate.vc_harmonic_m2_s}, VC_dry={city.climate.dry_season_vc_harmonic_m2_s} [{city.climate.source}]"
    )

    report: dict[str, Any] = {
        "model_version": MODEL_VERSION,
        "schema_version": SCHEMA_VERSION,
        "generated_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "git_commit": _get_git_commit(root),
        "git_dirty": _get_git_dirty(root),
        "python_version": platform.python_version(),
        "package_versions": _get_package_versions(),
        "dataset_checksums": _collect_dataset_checksums(root),
        "gwp_profile": args.gwp,
        "years": args.years,
        "city": city.to_dict(),
        "scenarios": {},
    }

    sc_keys = list(VIENTIANE_SCENARIOS.keys()) if args.all_scenarios else [args.scenario]
    for sk in sc_keys:
        sc = VIENTIANE_SCENARIOS[sk]
        out = model.simulate(city, sc, years=args.years)
        p0, p15 = out.trajectory[0], out.trajectory[-1]
        prof15 = compute_multi_denominator_profile(out, -1)
        print(
            f"\n[{sk}] {sc.label}\n"
            f"  Overflow Yr : {out.first_overflow_year} | Cum Overflow: {out.cumulative_overflow_tons:,.0f} t\n"
            f"  GHG Density : Yr0={p0['ghg_density_t_km2_yr']:.2f} -> Yr{args.years}={p15['ghg_density_t_km2_yr']:.2f} t CO2e/km2/yr "
            f"(Cum={out.cumulative_ghg_t_co2e:,.0f} t, MCF={p15['landfill_mcf_active']}, "
            f"LFG_leg={p15['lfg_capture_legacy']:.0%}/LFG_san={p15['lfg_capture_sanitary']:.0%})\n"
            f"  LF 4A Split : Leg={p15['ghg_4a_landfill_legacy_t_co2e']:,.0f} + San={p15['ghg_4a_landfill_sanitary_t_co2e']:,.0f} = "
            f"{p15['ghg_4a_landfill_t_co2e']:,.0f} t CO2e/yr\n"
            f"  PM2.5 Load  : Yr0={p0['pm25_loading_kg_km2_yr']:.1f} -> Yr{args.years}={p15['pm25_loading_kg_km2_yr']:.1f} kg/km2/yr "
            f"(EF=[{p15['pm25_loading_ef_low_kg_km2_yr']:.1f}..{p15['pm25_loading_ef_high_kg_km2_yr']:.1f}])\n"
            f"  Dispersion  : Ann Box dC={p15['pm25_box_delta_c_ug_m3']:.2f} ug/m3 ({p15['stagnation_risk']}) | "
            f"DryPeak dC={p15['pm25_box_dry_peak_delta_c_ug_m3']:.2f} ug/m3 ({p15['dry_peak_stagnation_risk']}) | Cum PM2.5={out.cumulative_pm25_tons:,.1f} t\n"
            f"  Multi-Denom : {prof15['t_co2e_per_ton_msw']:.4f} t/tMSW | {prof15['t_co2e_per_capita_yr']:.4f} t/cap/yr | "
            f"Rec+Bio={prof15['pct_material_and_bio_recovery']}% | Scope1={prof15['scope1_in_boundary_share_pct']}%"
        )
        sc_entry: dict[str, Any] = {
            "label": sc.label,
            "first_overflow_year": out.first_overflow_year,
            "cumulative_ghg_t_co2e": out.cumulative_ghg_t_co2e,
            "cumulative_scope1_ghg_t_co2e": out.cumulative_scope1_ghg_t_co2e,
            "cumulative_scope3_ghg_t_co2e": out.cumulative_scope3_ghg_t_co2e,
            "cumulative_pm25_tons": out.cumulative_pm25_tons,
            "cumulative_overflow_tons": out.cumulative_overflow_tons,
            "multi_denominator_yr_end": prof15,
            "trajectory": out.trajectory,
        }
        if args.stochastic > 0:
            st = model.run_stochastic(city, sc, years=args.years, n_paths=args.stochastic, seed=42)
            sc_entry["stochastic"] = st
            print(
                f"  Stochastic({args.stochastic}): P(overflow)={st['prob_capacity_overflow']:.1%} "
                f"(med yr={st['median_overflow_year']}) | Yr15 GHG [P05/P50/P95]={st['yr15_ghg_density_p05']}/{st['yr15_ghg_density_p50']}/{st['yr15_ghg_density_p95']}"
            )
        if args.sensitivity:
            n_mc = max(args.stochastic, 150)
            oat = run_oat_tornado(model, city, sc, years=args.years)
            rank_s = run_rank_sensitivity(model, city, sc, years=args.years, n_paths=n_mc, seed=42)
            sc_entry["sensitivity_oat_tornado"] = oat
            sc_entry["sensitivity_rank_prcc"] = rank_s
            top_ghg = ", ".join(f"{r['parameter']}({r['abs_swing']:.2f})" for r in oat["ghg_tornado"][:4])
            top_pm = ", ".join(f"{r['parameter']}({r['abs_swing']:.3f})" for r in oat["pm25_dry_peak_tornado"][:4])
            prcc_ghg = ", ".join(f"{r['driver']}({r['prcc']:+.2f})" for r in rank_s["yr15_ghg_density_drivers"][:4])
            prcc_pm = ", ".join(f"{r['driver']}({r['prcc']:+.2f})" for r in rank_s["yr15_pm25_dry_peak_drivers"][:4])
            print(
                f"  OAT Tornado : GHG swings=[{top_ghg}]\n"
                f"                PM2.5 DryPeak swings=[{top_pm}]\n"
                f"  PRCC({n_mc})   : GHG=[{prcc_ghg}]\n"
                f"                PM2.5 DryPeak=[{prcc_pm}]"
            )
        report["scenarios"][sk] = sc_entry

    if args.compare_climates:
        print("\n=== Climate & Box-Model Relocation Check (BAU Annual vs Dry-Season Peak) ===")
        sc_bau = VIENTIANE_SCENARIOS["bau_km32_overflow"]
        reloc: dict[str, Any] = {}
        for ckey, cprof in CLIMATE_PRESETS.items():
            c_city = replace(
                city,
                preset_id=f"{city.preset_id}_{ckey}",
                name=f"{city.preset_id} @ {cprof.name}",
                climate=cprof,
            )
            out_c = model.simulate(c_city, sc_bau, years=args.years)
            pt15 = out_c.trajectory[-1]
            reloc[ckey] = {
                "climate": asdict(cprof),
                "yr_end_ghg_density_t_km2_yr": pt15["ghg_density_t_km2_yr"],
                "yr_end_ann_box_delta_c_ug_m3": pt15["pm25_box_delta_c_ug_m3"],
                "yr_end_dry_peak_box_delta_c_ug_m3": pt15["pm25_box_dry_peak_delta_c_ug_m3"],
            }
            print(
                f"  {ckey:24s}: Yr15 GHG={pt15['ghg_density_t_km2_yr']:6.2f} t/km2/yr | "
                f"Ann dC={pt15['pm25_box_delta_c_ug_m3']:5.2f} | DryPeak dC={pt15['pm25_box_dry_peak_delta_c_ug_m3']:5.2f} ug/m3"
            )
        report["climate_relocation"] = reloc

    clean_csv = root / "ds-pipeline" / "data" / "processed" / "clean_merged_dataset.csv"
    coords_json = root / "ds-pipeline" / "data" / "processed" / "country_coords.json"
    nasa_cache = root / "ds-pipeline" / "data" / "raw" / "nasa_power" / "nasa_power_126_countries.json"
    eurostat_cache = root / "ds-pipeline" / "data" / "raw" / "eurostat" / "eurostat_eu_landfill_history.json"
    ct_json = root / "ds-pipeline" / "data" / "raw" / "climate_trace" / "climatetrace_lao_waste.json"

    if args.validate_126:
        res126 = validate_physics_against_126_countries(
            clean_csv,
            coords_json,
            gwp_profile=args.gwp,
            nasa_power_cache=nasa_cache if nasa_cache.exists() else None,
            eurostat_cache=eurostat_cache if eurostat_cache.exists() else None,
        )
        report["validation_126"] = res126
        print(f"\n=== Zero-Fit IPCC 2019 Validation on 126 Countries (climate={res126['climate_source']}) ===")
        print(f"  {res126}")

    if args.compare_climate_126:
        cmp126 = compare_climate_sources_126(
            clean_csv,
            coords_json,
            nasa_cache,
            gwp_profile=args.gwp,
            eurostat_cache=eurostat_cache if eurostat_cache.exists() else None,
        )
        report["climate_comparison_126"] = cmp126
        lp = cmp126["latitude_proxy"]
        npw = cmp126["nasa_power_merra2"]
        print("\n=== 126-Country A/B: Latitude Proxy vs Real NASA POWER MERRA-2 ===")
        print(
            f"  Lat Proxy   : R2(log1p)={lp['zero_fit_r2_log1p']:.4f} | r={lp['zero_fit_pearson_r_log1p']:.4f} | "
            f"MedAPE={lp['zero_fit_median_ape_pct']:.2f}% | MedRatio={lp['zero_fit_median_pred_over_actual_ratio']:.3f}"
        )
        print(
            f"  NASA POWER  : R2(log1p)={npw['zero_fit_r2_log1p']:.4f} | r={npw['zero_fit_pearson_r_log1p']:.4f} | "
            f"MedAPE={npw['zero_fit_median_ape_pct']:.2f}% | MedRatio={npw['zero_fit_median_pred_over_actual_ratio']:.3f} | "
            f"ZoneReclassified={cmp126['n_zone_reclassified']} | EurostatEU={npw['eurostat_history_applied_n']}"
        )
        print(f"  QC-Clean({npw['qc_clean_subset']['n_countries']}): {npw['qc_clean_subset']} | Flags: {npw['data_quality_flags']}")
        print(f"  By IPCC Zone: {npw['by_ipcc_climate_zone']}")
        print(f"  By Income   : {npw['by_income_tier']}")
        print(f"  Reclassified: {cmp126['reclassified_examples'][:6]}")

    if args.compare_spinup_126:
        spin126 = compare_spinup_modes_126(
            clean_csv,
            coords_json,
            gwp_profile=args.gwp,
            nasa_power_cache=nasa_cache if nasa_cache.exists() else None,
            eurostat_cache=eurostat_cache if eurostat_cache.exists() else None,
        )
        report["spinup_comparison_126"] = spin126
        print(
            f"\n=== 126-Country A/B: Piecewise vs Constant 100-yr Spin-Up ==="
            f"\n  Piecewise R2(log1p)={spin126['piecewise']['zero_fit_r2_log1p']:.4f} | "
            f"Constant R2(log1p)={spin126['constant']['zero_fit_r2_log1p']:.4f} | "
            f"Delta={spin126['delta_r2_log1p']:+.4f}"
        )

    if args.triangulate_lao:
        tri = triangulate_laos_inventories(clean_csv, coords_json, ct_json, gwp_profile=args.gwp)
        report["triangulation_lao"] = tri
        print("\n=== 3-Way Lao PDR & Vientiane Inventory Triangulation ===")
        print(f"  {tri}")

    if args.global_10_cities:
        wb_city_csv = root / "ds-pipeline" / "data" / "raw" / "worldbank_what_a_waste" / "wb_what_a_waste_city.csv"
        nasa_10_cache = root / "ds-pipeline" / "data" / "raw" / "nasa_power" / "nasa_power_10_global_cities.json"
        g10 = run_global_10_city_stress_test(
            wb_city_csv,
            nasa_10_cache=nasa_10_cache if nasa_10_cache.exists() else None,
            years=args.years,
            gwp_profile=args.gwp,
        )
        report["global_10_cities"] = g10
        print(
            f"\n=== 10-City Global Stress Test (zones={len(g10['ipcc_zones_covered'])}, "
            f"tiers={len(g10['income_tiers_covered'])}, all_ok={g10['all_invariants_passed']}) ==="
        )
        for c in g10["cities"]:
            print(
                f"  {c['city_id']:10s} ({c['income_id']}/{c['ipcc_zone']:20s}): "
                f"MSW={c['msw_t_per_day']:7.1f}t/d | BAU Yr15 GHG={c['bau_yr15_ghg_t_km2_yr']:7.1f} t/km2/yr "
                f"({c['bau_t_co2e_per_t_msw']:.3f} t/tMSW, Pol {c['policy_ghg_delta_pct']:+.1f}%) | "
                f"PM2.5={c['bau_yr15_pm25_kg_km2_yr']:7.1f} (Ann={c['bau_yr15_ann_box_dc_ug_m3']:.2f}, "
                f"DryPk={c['bau_yr15_dry_peak_dc_ug_m3']:.2f} ug/m3, Pol {c['policy_pm25_delta_pct']:+.1f}%) | ok={c['invariants_ok']}"
            )

    if args.export_json:
        out_path = Path(args.export_json)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(json.dumps(report, indent=2, allow_nan=False) + "\n", encoding="utf-8")
        print(f"\nExported strict JSON report -> {out_path}")

    return 0
