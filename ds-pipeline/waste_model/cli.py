"""CLI entry point for the v2.0 Unified Closed-Loop Dynamic Waste Model."""

from __future__ import annotations

import argparse
from pathlib import Path

from .benchmark import (
    compute_multi_denominator_profile,
    triangulate_laos_inventories,
    validate_physics_against_126_countries,
)
from .climate import CLIMATE_PRESETS, ClimateProfile
from .dynamics import CityProfile, VIENTIANE_SCENARIOS, WasteDynamicModel
from .external_data import fetch_nasa_power_climate


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Waste Simulator v2.0 Unified Dynamic Model")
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
    parser.add_argument("--validate-126", action="store_true")
    parser.add_argument("--triangulate-lao", action="store_true")
    parser.add_argument("--compare-climates", action="store_true")
    args = parser.parse_args(argv)

    climate_override: ClimateProfile | None = None
    if args.fetch_climate_latlon:
        lat_s, lon_s = args.fetch_climate_latlon.split(",", maxsplit=1)
        climate_override = fetch_nasa_power_climate(float(lat_s.strip()), float(lon_s.strip()))

    if args.city_config:
        city = CityProfile.from_json(args.city_config, climate_override=climate_override)
    else:
        base_city = CityProfile.from_preset(args.preset)
        if climate_override is not None:
            city = CityProfile(
                preset_id=base_city.preset_id,
                name=base_city.name,
                spatial_scale=base_city.spatial_scale,
                area_km2=base_city.area_km2,
                population=base_city.population,
                msw_tons_per_day=base_city.msw_tons_per_day,
                composition=base_city.composition,
                base_routing=base_city.base_routing,
                climate=climate_override,
                growth_rate=base_city.growth_rate,
                per_capita_growth=base_city.per_capita_growth,
                hist_growth_rate=base_city.hist_growth_rate,
                landfill_inside_boundary=base_city.landfill_inside_boundary,
                landfill_remaining_capacity_tons=base_city.landfill_remaining_capacity_tons,
                landfill_mcf_key=base_city.landfill_mcf_key,
                landfill_ox_key=base_city.landfill_ox_key,
                base_lfg_capture_efficiency=base_city.base_lfg_capture_efficiency,
                open_dump_mcf_key=base_city.open_dump_mcf_key,
            )
        else:
            city = base_city

    model = WasteDynamicModel(gwp_profile=args.gwp, spin_up_years=100)
    print(
        f"=== City: {city.name} (scale={city.spatial_scale}, area={city.area_km2} km2, "
        f"MSW={city.msw_tons_per_day} t/d, cap={city.landfill_remaining_capacity_tons}) ==="
    )
    print(
        f"    Climate: {city.climate.name} | MAT={city.climate.mat_c}C, MAP={city.climate.map_mm}mm/yr, "
        f"VC_ann={city.climate.vc_harmonic_m2_s}, VC_dry={city.climate.dry_season_vc_harmonic_m2_s} [{city.climate.source}]"
    )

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
        if args.stochastic > 0:
            st = model.run_stochastic(city, sc, years=args.years, n_paths=args.stochastic, seed=42)
            print(
                f"  Stochastic({args.stochastic}): P(overflow)={st['prob_capacity_overflow']:.1%} "
                f"(med yr={st['median_overflow_year']}) | Yr15 GHG [P05/P50/P95]={st['yr15_ghg_density_p05']}/{st['yr15_ghg_density_p50']}/{st['yr15_ghg_density_p95']}"
            )

    if args.compare_climates:
        print("\n=== Climate & Box-Model Relocation Check (BAU Annual vs Dry-Season Peak) ===")
        sc_bau = VIENTIANE_SCENARIOS["bau_km32_overflow"]
        for ckey, cprof in CLIMATE_PRESETS.items():
            c_city = CityProfile(
                preset_id=f"{city.preset_id}_{ckey}",
                name=f"{city.preset_id} @ {cprof.name}",
                spatial_scale=city.spatial_scale,
                area_km2=city.area_km2,
                population=city.population,
                msw_tons_per_day=city.msw_tons_per_day,
                composition=city.composition,
                base_routing=city.base_routing,
                climate=cprof,
                growth_rate=city.growth_rate,
                per_capita_growth=city.per_capita_growth,
                hist_growth_rate=city.hist_growth_rate,
                landfill_inside_boundary=city.landfill_inside_boundary,
                landfill_remaining_capacity_tons=city.landfill_remaining_capacity_tons,
            )
            out_c = model.simulate(c_city, sc_bau, years=args.years)
            pt15 = out_c.trajectory[-1]
            print(
                f"  {ckey:24s}: Yr15 GHG={pt15['ghg_density_t_km2_yr']:6.2f} t/km2/yr | "
                f"Ann dC={pt15['pm25_box_delta_c_ug_m3']:5.2f} | DryPeak dC={pt15['pm25_box_dry_peak_delta_c_ug_m3']:5.2f} ug/m3"
            )

    root = Path(__file__).resolve().parents[2]
    if args.validate_126:
        res126 = validate_physics_against_126_countries(
            root / "ds-pipeline" / "data" / "processed" / "clean_merged_dataset.csv",
            root / "ds-pipeline" / "data" / "processed" / "country_coords.json",
            gwp_profile=args.gwp,
        )
        print("\n=== Zero-Fit IPCC 2019 Validation on 126 Countries vs EDGAR AR5 (4A-4C) ===")
        print(f"  {res126}")

    if args.triangulate_lao:
        tri = triangulate_laos_inventories(
            root / "ds-pipeline" / "data" / "processed" / "clean_merged_dataset.csv",
            root / "ds-pipeline" / "data" / "processed" / "country_coords.json",
            root / "ds-pipeline" / "data" / "raw" / "climate_trace" / "climatetrace_lao_waste.json",
            gwp_profile=args.gwp,
        )
        print("\n=== 3-Way Lao PDR & Vientiane Inventory Triangulation ===")
        print(f"  {tri}")

    return 0
