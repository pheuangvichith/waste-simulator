"""10-City Global Stress Test across 4 IPCC climate zones, 4 income tiers, and 6 regions."""

from __future__ import annotations

import math
from dataclasses import replace
from pathlib import Path
from typing import Any

import pandas as pd

from .benchmark import compute_multi_denominator_profile
from .climate import ClimateProfile, classify_ipcc_climate
from .config import FRACTION_ORDER, INCOME_FALLBACK_COMPOSITION
from .dynamics import CityProfile, PolicyScenario, WasteDynamicModel
from .external_data import (
    climate_profile_from_cache_entry,
    fetch_nasa_power_climate,
    load_nasa_power_cache,
)
from .mass_balance import TreatmentRouting, validate_composition

# 10 diverse cities spanning EAS, SAS, MEA, SSF, ECS, LCN, NAC and LIC/LMC/UMC/HIC
GLOBAL_10_CITY_SPECS: tuple[dict[str, Any], ...] = (
    {
        "city_id": "vientiane",
        "wb_iso3": "LAO",
        "wb_city_name": None,  # Uses Field 2024 prefecture preset
        "area_km2": 3920.0,
        "lat": 17.9757,
        "lon": 102.6331,
        "landfill_mcf_key": "unmanaged_deep",
        "landfill_ox_key": "unmanaged",
        "base_lfg_capture_efficiency": 0.0,
        "growth_rate": 0.035,
        "per_capita_growth": 0.012,
    },
    {
        "city_id": "bangkok",
        "wb_iso3": "THA",
        "wb_city_name": "Bangkok",
        "area_km2": 1568.7,
        "lat": 13.7563,
        "lon": 100.5018,
        "landfill_mcf_key": "managed_anaerobic",
        "landfill_ox_key": "managed_covered",
        "base_lfg_capture_efficiency": 0.35,
        "growth_rate": 0.018,
        "per_capita_growth": 0.006,
    },
    {
        "city_id": "dhaka",
        "wb_iso3": "BGD",
        "wb_city_name": "Dhaka",
        "area_km2": 306.4,
        "lat": 23.8103,
        "lon": 90.4125,
        "landfill_mcf_key": "unmanaged_deep",
        "landfill_ox_key": "unmanaged",
        "base_lfg_capture_efficiency": 0.0,
        "growth_rate": 0.032,
        "per_capita_growth": 0.010,
    },
    {
        "city_id": "delhi",
        "wb_iso3": "IND",
        "wb_city_name": "Delhi",
        "area_km2": 1484.0,
        "lat": 28.6139,
        "lon": 77.2090,
        "landfill_mcf_key": "unmanaged_deep",
        "landfill_ox_key": "unmanaged",
        "base_lfg_capture_efficiency": 0.0,
        "growth_rate": 0.025,
        "per_capita_growth": 0.010,
    },
    {
        "city_id": "riyadh",
        "wb_iso3": "SAU",
        "wb_city_name": "Riyadh",
        "area_km2": 1973.0,
        "lat": 24.7136,
        "lon": 46.6753,
        "landfill_mcf_key": "managed_anaerobic",
        "landfill_ox_key": "managed_covered",
        "base_lfg_capture_efficiency": 0.10,
        "growth_rate": 0.024,
        "per_capita_growth": 0.005,
    },
    {
        "city_id": "nairobi",
        "wb_iso3": "KEN",
        "wb_city_name": "Nairobi",
        "area_km2": 696.0,
        "lat": -1.2921,
        "lon": 36.8219,
        "landfill_mcf_key": "unmanaged_deep",
        "landfill_ox_key": "unmanaged",
        "base_lfg_capture_efficiency": 0.0,
        "growth_rate": 0.036,
        "per_capita_growth": 0.008,
    },
    {
        "city_id": "kampala",
        "wb_iso3": "UGA",
        "wb_city_name": "Kampala",
        "area_km2": 189.0,
        "lat": 0.3476,
        "lon": 32.5825,
        "landfill_mcf_key": "unmanaged_deep",
        "landfill_ox_key": "unmanaged",
        "base_lfg_capture_efficiency": 0.0,
        "growth_rate": 0.042,
        "per_capita_growth": 0.008,
    },
    {
        "city_id": "stockholm",
        "wb_iso3": "SWE",
        "wb_city_name": "Stockholm",
        "area_km2": 188.0,
        "lat": 59.3293,
        "lon": 18.0686,
        "landfill_mcf_key": "managed_anaerobic",
        "landfill_ox_key": "managed_covered",
        "base_lfg_capture_efficiency": 0.50,
        "growth_rate": 0.010,
        "per_capita_growth": 0.000,
    },
    {
        "city_id": "santiago",
        "wb_iso3": "CHL",
        "wb_city_name": "Santiago De Chile",
        "area_km2": 641.0,
        "lat": -33.4489,
        "lon": -70.6693,
        "landfill_mcf_key": "managed_anaerobic",
        "landfill_ox_key": "managed_covered",
        "base_lfg_capture_efficiency": 0.45,
        "growth_rate": 0.012,
        "per_capita_growth": 0.004,
    },
    {
        "city_id": "toronto",
        "wb_iso3": "CAN",
        "wb_city_name": "Toronto",
        "area_km2": 630.2,
        "lat": 43.6532,
        "lon": -79.3832,
        "landfill_mcf_key": "managed_anaerobic",
        "landfill_ox_key": "managed_covered",
        "base_lfg_capture_efficiency": 0.50,
        "growth_rate": 0.011,
        "per_capita_growth": 0.002,
    },
)


def _fval(row: pd.Series, col: str) -> float | None:
    v = row.get(col)
    if v is None or pd.isna(v):
        return None
    return float(v)


def _wb_row_to_composition(row: pd.Series) -> dict[str, float]:
    inc = str(row.get("income_id", "LMC"))
    fb = INCOME_FALLBACK_COMPOSITION.get(inc, INCOME_FALLBACK_COMPOSITION["LMC"])

    raw: dict[str, float] = {}
    food_v = _fval(row, "composition_food_organic_waste_percent")
    garden_v = _fval(row, "composition_yard_garden_green_waste_percent")
    wood_v = _fval(row, "composition_wood_percent")
    paper_v = _fval(row, "composition_paper_cardboard_percent")
    plastic_v = _fval(row, "composition_plastic_percent")
    rubber_v = _fval(row, "composition_rubber_leather_percent")
    glass_v = _fval(row, "composition_glass_percent")
    metal_v = _fval(row, "composition_metal_percent")
    other_v = _fval(row, "composition_other_percent")

    raw["food"] = (food_v / 100.0) if food_v is not None else fb["food"]
    raw["garden"] = (garden_v / 100.0) if garden_v is not None else (0.0 if food_v is not None and food_v > 65.0 else fb["garden"])
    raw["wood"] = (wood_v / 100.0) if wood_v is not None else fb["wood"]
    raw["paper"] = (paper_v / 100.0) if paper_v is not None else fb["paper"]
    raw["textiles"] = (rubber_v / 100.0) if rubber_v is not None else fb["textiles"]
    raw["plastic"] = (plastic_v / 100.0) if plastic_v is not None else fb["plastic"]

    inerts = [v / 100.0 for v in (glass_v, metal_v, other_v) if v is not None]
    raw["other_inert"] = sum(inerts) if inerts else fb["other_inert"]

    tot = sum(max(raw[k], 0.0) for k in FRACTION_ORDER)
    normed = {k: max(raw[k], 0.0) / tot for k in FRACTION_ORDER}
    return validate_composition(normed)


def _wb_row_to_routing(row: pd.Series, comp: dict[str, float]) -> TreatmentRouting:
    inc = str(row.get("income_id", "LMC"))
    rec_pct = (_fval(row, "waste_treatment_recycling_percent") or 0.0) / 100.0
    compost_pct = (_fval(row, "waste_treatment_compost_percent") or 0.0) / 100.0
    wte_pct = (_fval(row, "waste_treatment_incineration_percent") or 0.0) / 100.0
    open_dump_pct = (_fval(row, "waste_treatment_open_dump_percent") or 0.0) / 100.0
    unacc_pct = (_fval(row, "waste_treatment_unaccounted_for_percent") or 0.0) / 100.0

    coll_cov = _fval(row, "waste_collection_coverage_total_percent_of_waste_percent_of_waste")
    if coll_cov is None:
        coll_cov = _fval(row, "waste_collection_coverage_total_percent_of_population_percent_of_population")
    if coll_cov is not None:
        coll = min(max(coll_cov / 100.0, 0.15), 0.99)
    else:
        inferred = 1.0 - max(open_dump_pct, 0.0) if inc == "HIC" else 1.0 - min(open_dump_pct + unacc_pct, 0.85)
        coll = min(max(inferred, 0.95 if inc == "HIC" else 0.40), 0.99)

    rec_pool = max(comp["plastic"] + comp["paper"] + comp["other_inert"] + comp["textiles"], 1e-6)
    rec_capture = min(rec_pct / rec_pool, 0.95)
    inf_cap = {k: rec_capture for k in ("plastic", "paper", "other_inert", "textiles")}

    rem_after_rec = max(1.0 - rec_pct, 1e-6)
    coll_rem = min(max(coll, 0.15), 0.99)

    bio_share = max(comp["food"] + comp["garden"], 1e-6)
    compost_of_bio = min(compost_pct / max(coll_rem * bio_share, 1e-6), 0.90)

    coll_non_bio = max(coll_rem * max(rem_after_rec - compost_pct, 1e-6), 1e-6)
    wte_of_res = min(wte_pct / coll_non_bio, 0.95)

    burn_share = 0.05 if inc == "HIC" else (0.30 if inc == "UMC" else 0.55)
    return TreatmentRouting(
        formal_collection_rate=coll_rem,
        informal_capture=inf_cap,
        compost_share_of_collected_bio=compost_of_bio,
        wte_share_of_collected_residual=wte_of_res,
        open_burn_share_of_uncollected=burn_share,
        overflow_burn_share=0.25,
    )


def build_global_10_city_profiles(
    wb_city_csv: Path,
    nasa_10_cache: Path | None = None,
) -> tuple[list[CityProfile], dict[str, dict[str, Any]]]:
    """Build 10 diverse CityProfile instances from WB city survey + Vientiane field data + NASA POWER."""
    df = pd.read_csv(wb_city_csv)
    cached_countries: dict[str, dict[str, Any]] = {}
    if nasa_10_cache is not None and Path(nasa_10_cache).exists():
        cached_countries = dict(load_nasa_power_cache(nasa_10_cache).get("countries", {}))

    profiles: list[CityProfile] = []
    meta_by_id: dict[str, dict[str, Any]] = {}

    for spec in GLOBAL_10_CITY_SPECS:
        cid = str(spec["city_id"])
        if cid in cached_countries:
            clim: ClimateProfile = climate_profile_from_cache_entry(cid, cached_countries[cid])
        else:
            clim = fetch_nasa_power_climate(float(spec["lat"]), float(spec["lon"]), name=cid)

        if spec["wb_city_name"] is None:
            vte = CityProfile.from_preset("vientiane_prefecture_field_2024")
            city = replace(vte, preset_id=cid, climate=clim)
            inc, reg = "LMC", "EAS"
        else:
            matches = df[(df["iso3c"] == spec["wb_iso3"]) & (df["city_name"] == spec["wb_city_name"])]
            if matches.empty:
                raise ValueError(f"City {spec['wb_city_name']} ({spec['wb_iso3']}) not found in {wb_city_csv}")
            row = matches.iloc[0]
            inc = str(row.get("income_id", "LMC"))
            reg = str(row.get("region_id", ""))
            comp = _wb_row_to_composition(row)
            routing = _wb_row_to_routing(row, comp)
            city = CityProfile(
                preset_id=cid,
                name=f"{row['city_name']}, {row['country_name']}",
                spatial_scale="urban_municipality",
                area_km2=float(spec["area_km2"]),
                population=int(round(float(row["population_population_number_of_people"]))),
                msw_tons_per_day=float(row["total_msw_total_msw_generated_tons_year"]) / 365.0,
                composition=comp,
                base_routing=routing,
                climate=clim,
                growth_rate=float(spec["growth_rate"]),
                per_capita_growth=float(spec["per_capita_growth"]),
                hist_growth_rate=float(spec["growth_rate"]),
                landfill_inside_boundary=True,
                landfill_remaining_capacity_tons=None,
                landfill_mcf_key=str(spec["landfill_mcf_key"]),
                landfill_ox_key=str(spec["landfill_ox_key"]),
                base_lfg_capture_efficiency=float(spec["base_lfg_capture_efficiency"]),
            )
        profiles.append(city)
        meta_by_id[cid] = {
            "income_id": inc,
            "region_id": reg,
            "ipcc_zone": classify_ipcc_climate(clim.mat_c, clim.map_mm),
            "lat": float(spec["lat"]),
            "lon": float(spec["lon"]),
        }

    return profiles, meta_by_id


def _build_policy_upgrade_scenario(city: CityProfile) -> PolicyScenario:
    base = city.base_routing
    new_inf = {
        k: min(max(base.informal_capture.get(k, 0.0), 0.15) + 0.15, 0.85)
        for k in ("plastic", "paper", "other_inert", "textiles")
    }
    target = TreatmentRouting(
        formal_collection_rate=min(base.formal_collection_rate + 0.20, 0.98),
        informal_capture=new_inf,
        food_animal_feed_share=base.food_animal_feed_share,
        compost_share_of_collected_bio=max(base.compost_share_of_collected_bio, 0.25),
        ad_share_of_collected_bio=max(base.ad_share_of_collected_bio, 0.10),
        wte_share_of_collected_residual=base.wte_share_of_collected_residual,
        open_burn_share_of_uncollected=round(base.open_burn_share_of_uncollected * 0.40, 4),
        overflow_burn_share=0.15,
    )
    return PolicyScenario(
        scenario_id="policy_upgrade",
        label="6-yr S-curve Diversion + Open-Burn -60% + 50% LFG Upgrade",
        target_routing=target,
        ramp_years=6,
        ramp_mode="s_curve",
        per_capita_growth=min(city.per_capita_growth, 0.005),
        expansion_mcf_key="managed_anaerobic",
        expansion_ox_key="managed_covered",
        target_lfg_capture_efficiency=max(city.base_lfg_capture_efficiency, 0.50),
        lfg_ramp_years=3,
    )


def run_global_10_city_stress_test(
    wb_city_csv: Path,
    nasa_10_cache: Path | None = None,
    years: int = 15,
    gwp_profile: str = "AR5",
) -> dict[str, Any]:
    """Run 15-yr BAU vs Policy stress test across 10 diverse global cities and verify physical invariants."""
    profiles, meta_by_id = build_global_10_city_profiles(wb_city_csv, nasa_10_cache=nasa_10_cache)
    model = WasteDynamicModel(gwp_profile=gwp_profile, spin_up_years=100)

    results: list[dict[str, Any]] = []
    all_ok = True
    zones_seen: set[str] = set()
    incomes_seen: set[str] = set()

    for city in profiles:
        meta = meta_by_id[city.preset_id]
        zones_seen.add(meta["ipcc_zone"])
        incomes_seen.add(meta["income_id"])

        sc_bau = PolicyScenario(scenario_id="bau", label="BAU", target_routing=city.base_routing, ramp_years=1)
        sc_pol = _build_policy_upgrade_scenario(city)

        out_bau = model.simulate(city, sc_bau, years=years)
        out_pol = model.simulate(city, sc_pol, years=years)
        p15_b, p15_p = out_bau.trajectory[-1], out_pol.trajectory[-1]
        prof_b = compute_multi_denominator_profile(out_bau, -1)

        anomalies: list[str] = []
        for out in (out_bau, out_pol):
            for pt in out.trajectory:
                for k in ("total_ghg_t_co2e", "ghg_density_t_km2_yr", "pm25_loading_kg_km2_yr", "pm25_box_delta_c_ug_m3", "pm25_box_dry_peak_delta_c_ug_m3"):
                    val = float(pt[k])
                    if not math.isfinite(val) or val < 0.0:
                        anomalies.append(f"invalid_{k}={val}")
                if pt["pm25_box_dry_peak_delta_c_ug_m3"] + 1e-6 < pt["pm25_box_delta_c_ug_m3"]:
                    anomalies.append("dry_peak_below_annual")

        if not (0.02 <= prof_b["t_co2e_per_ton_msw"] <= 2.0):
            anomalies.append(f"t_co2e_per_ton_out_of_range={prof_b['t_co2e_per_ton_msw']}")
        if p15_p["pm25_loading_kg_km2_yr"] > p15_b["pm25_loading_kg_km2_yr"] + 1e-6:
            anomalies.append("policy_pm25_exceeds_bau")

        ok = len(anomalies) == 0
        if not ok:
            all_ok = False

        ghg_b = float(p15_b["ghg_density_t_km2_yr"])
        ghg_p = float(p15_p["ghg_density_t_km2_yr"])
        pm_b = float(p15_b["pm25_loading_kg_km2_yr"])
        pm_p = float(p15_p["pm25_loading_kg_km2_yr"])

        results.append(
            {
                "city_id": city.preset_id,
                "name": city.name,
                "income_id": meta["income_id"],
                "region_id": meta["region_id"],
                "ipcc_zone": meta["ipcc_zone"],
                "mat_c": city.climate.mat_c,
                "map_mm": city.climate.map_mm,
                "vc_ann_m2_s": city.climate.vc_harmonic_m2_s,
                "vc_dry_m2_s": city.climate.dry_season_vc_harmonic_m2_s,
                "msw_t_per_day": round(city.msw_tons_per_day, 1),
                "area_km2": city.area_km2,
                "bau_yr15_ghg_t_km2_yr": round(ghg_b, 2),
                "policy_yr15_ghg_t_km2_yr": round(ghg_p, 2),
                "policy_ghg_delta_pct": round((ghg_p - ghg_b) / max(ghg_b, 1e-6) * 100.0, 1),
                "bau_t_co2e_per_t_msw": prof_b["t_co2e_per_ton_msw"],
                "bau_t_co2e_per_cap_yr": prof_b["t_co2e_per_capita_yr"],
                "bau_yr15_pm25_kg_km2_yr": round(pm_b, 2),
                "policy_yr15_pm25_kg_km2_yr": round(pm_p, 2),
                "policy_pm25_delta_pct": round((pm_p - pm_b) / max(pm_b, 1e-6) * 100.0, 1),
                "bau_yr15_ann_box_dc_ug_m3": float(p15_b["pm25_box_delta_c_ug_m3"]),
                "bau_yr15_dry_peak_dc_ug_m3": float(p15_b["pm25_box_dry_peak_delta_c_ug_m3"]),
                "invariants_ok": ok,
                "anomalies": anomalies,
            }
        )

    return {
        "n_cities": len(results),
        "years": years,
        "gwp_profile": gwp_profile,
        "all_invariants_passed": all_ok,
        "ipcc_zones_covered": sorted(zones_seen),
        "income_tiers_covered": sorted(incomes_seen),
        "cities": results,
    }
