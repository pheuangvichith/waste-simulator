"""Zero-fit 126-country IPCC 2019 EDGAR validation & Wasteaware/GPC multi-denominator benchmarks."""

from __future__ import annotations

import json
import math
from collections.abc import Callable
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.metrics import r2_score

from .climate import ClimateProfile, classify_ipcc_climate
from .config import FRACTION_ORDER, INCOME_FALLBACK_COMPOSITION
from .dynamics import CityProfile, PolicyScenario, SimulationOutput, VIENTIANE_SCENARIOS, WasteDynamicModel
from .external_data import (
    climate_profile_from_cache_entry,
    load_climatetrace_snapshot,
    load_eurostat_cache,
    load_nasa_power_cache,
)
from .mass_balance import TreatmentRouting, validate_composition


WB_TREATMENT_COLS: tuple[str, ...] = (
    "waste_treatment_anaerobic_digestion_percent",
    "waste_treatment_compost_percent",
    "waste_treatment_controlled_landfill_percent",
    "waste_treatment_incineration_percent",
    "waste_treatment_landfill_unspecified_percent",
    "waste_treatment_open_dump_percent",
    "waste_treatment_other_percent",
    "waste_treatment_recycling_percent",
    "waste_treatment_sanitary_landfill_landfill_gas_system_percent",
    "waste_treatment_unaccounted_for_percent",
    "waste_treatment_waterways_marine_percent",
)


def _load_wb_separated_recovery(clean_csv: Path) -> dict[str, dict[str, float]]:
    """
    Separate material recycling, composting, and anaerobic digestion directly from
    raw World Bank What a Waste 2.0 using the same 90-110% valid-treatment rescale rule.
    """
    raw_wb = clean_csv.resolve().parents[1] / "raw" / "worldbank_what_a_waste" / "wb_what_a_waste_country.csv"
    if not raw_wb.exists():
        return {}
    wb = pd.read_csv(raw_wb)
    if "iso3c" not in wb.columns or not set(WB_TREATMENT_COLS).issubset(wb.columns):
        return {}

    treat_num = wb[list(WB_TREATMENT_COLS)].apply(pd.to_numeric, errors="coerce")
    treat_any = treat_num.notna().any(axis=1)
    treat_raw_sum = treat_num.fillna(0.0).sum(axis=1)
    valid = treat_any & (treat_raw_sum >= 90.0) & (treat_raw_sum <= 110.0)

    out: dict[str, dict[str, float]] = {}
    for idx in wb.index[valid]:
        iso = str(wb.at[idx, "iso3c"]).strip().upper()
        scale = 100.0 / float(treat_raw_sum.at[idx])
        row_t = treat_num.loc[idx].fillna(0.0) * scale
        out[iso] = {
            "mat_rec": float(row_t["waste_treatment_recycling_percent"]) / 100.0,
            "compost": float(row_t["waste_treatment_compost_percent"]) / 100.0,
            "ad": float(row_t["waste_treatment_anaerobic_digestion_percent"]) / 100.0,
        }
    return out


def _row_to_composition(row: pd.Series) -> dict[str, float]:
    inc = str(row.get("income_id", "LMC"))
    base = dict(INCOME_FALLBACK_COMPOSITION.get(inc, INCOME_FALLBACK_COMPOSITION["LMC"]))

    if pd.notna(row.get("comp_organic_pct")):
        org_tot = float(np.clip(float(row["comp_organic_pct"]), 0.02, 0.88))
        fg = max(base["food"] + base["garden"], 1e-6)
        base["food"] = org_tot * (base["food"] / fg)
        base["garden"] = org_tot * (base["garden"] / fg)

    if pd.notna(row.get("comp_paper_wood_pct")):
        pw_tot = float(np.clip(float(row["comp_paper_wood_pct"]), 0.01, 0.65))
        pw = max(base["paper"] + base["wood"], 1e-6)
        base["paper"] = pw_tot * (base["paper"] / pw)
        base["wood"] = pw_tot * (base["wood"] / pw)

    if pd.notna(row.get("comp_plastic_pct")):
        base["plastic"] = float(np.clip(float(row["comp_plastic_pct"]), 0.01, 0.45))

    non_inert = sum(base[k] for k in ("food", "garden", "paper", "wood", "textiles", "plastic"))
    if non_inert >= 0.98:
        scale = 0.95 / non_inert
        for k in ("food", "garden", "paper", "wood", "textiles", "plastic"):
            base[k] *= scale
        base["other_inert"] = 0.05
    else:
        base["other_inert"] = max(1.0 - non_inert, 0.01)

    return validate_composition({k: base[k] for k in FRACTION_ORDER})


def _row_to_climate(row: pd.Series, lat: float) -> ClimateProfile:
    alat = abs(float(lat))
    reg = str(row.get("region_id", ""))
    if reg == "MEA" or (alat >= 18.0 and reg == "SSF"):
        # Tropical/subtropical dry
        return ClimateProfile(
            name=f"{row['iso3c']}_dry",
            mat_c=24.0 if alat < 28.0 else 18.0,
            map_mm=220.0,
            elevation_m=300.0,
            wind_speed_ms=3.5,
            mixing_height_m=1000.0,
            vc_harmonic_m2_s=3500.0,
            source="IPCC Table 3.3 zone proxy",
        )
    if alat < 25.0:
        return ClimateProfile(
            name=f"{row['iso3c']}_tropical_wet",
            mat_c=26.5,
            map_mm=1600.0,
            elevation_m=150.0,
            wind_speed_ms=2.2,
            mixing_height_m=720.0,
            vc_harmonic_m2_s=1584.0,
            source="IPCC Table 3.3 zone proxy",
        )
    return ClimateProfile(
        name=f"{row['iso3c']}_temperate_wet",
        mat_c=11.0,
        map_mm=800.0,
        elevation_m=200.0,
        wind_speed_ms=3.4,
        mixing_height_m=700.0,
        vc_harmonic_m2_s=2380.0,
        source="IPCC Table 3.3 zone proxy",
    )


def _stratify_errors(rows: list[dict[str, Any]], key: str) -> dict[str, dict[str, Any]]:
    groups: dict[str, list[dict[str, Any]]] = {}
    for r in rows:
        groups.setdefault(str(r[key]), []).append(r)
    out: dict[str, dict[str, Any]] = {}
    for gname in sorted(groups):
        items = groups[gname]
        out[gname] = {
            "n": len(items),
            "median_ape_pct": round(float(np.median([x["pct_error"] for x in items])), 2),
            "median_ratio": round(float(np.median([x["ratio"] for x in items])), 3),
        }
    return out


def _interp_year_series(series: dict[str, float], year: int) -> float:
    years = sorted(int(k) for k in series)
    if year <= years[0]:
        return float(series[str(years[0])])
    if year >= years[-1]:
        return float(series[str(years[-1])])
    if str(year) in series:
        return float(series[str(year)])
    for y0, y1 in zip(years, years[1:]):
        if y0 <= year <= y1:
            alpha = (year - y0) / float(y1 - y0)
            return float(series[str(y0)]) + alpha * (float(series[str(y1)]) - float(series[str(y0)]))
    return float(series[str(years[-1])])


def _build_eurostat_spinup_fn(
    base_routing: TreatmentRouting,
    comp: dict[str, float],
    series: dict[str, float],
    base_year: int = 2018,
) -> Callable[[int], TreatmentRouting]:
    filtered_series = {str(k): float(v) for k, v in series.items() if int(k) <= base_year}
    if not filtered_series:
        raise ValueError(f"Eurostat history has no observations <= base_year={base_year}")
    rec_frac = sum(comp[f] * base_routing.informal_capture.get(f, 0.0) for f in FRACTION_ORDER)
    bio_share = comp["food"] + comp["garden"]
    bio_rec_rate = base_routing.compost_share_of_collected_bio + base_routing.ad_share_of_collected_bio
    bio_rec_frac = bio_share * bio_rec_rate

    def _routing_u(u: int) -> TreatmentRouting:
        lf_target = min(max(_interp_year_series(filtered_series, base_year + u), 0.0), 1.0)
        rem_budget = max(1.0 - lf_target, 0.0)
        tot_recovery = rec_frac + bio_rec_frac
        scale = min(1.0, rem_budget / tot_recovery) if tot_recovery > 1e-6 else 1.0

        inf_hist = {k: min(max(v * scale, 0.0), 1.0) for k, v in base_routing.informal_capture.items()}
        comp_hist = min(max(base_routing.compost_share_of_collected_bio * scale, 0.0), 1.0)
        ad_hist = min(max(base_routing.ad_share_of_collected_bio * scale, 0.0), max(1.0 - comp_hist, 0.0))

        coll_after = max(1.0 - (rec_frac * scale) - (bio_rec_frac * scale), 1e-6)
        wte_hist = min(max(1.0 - (lf_target / coll_after), 0.0), 1.0)
        return TreatmentRouting(
            formal_collection_rate=1.0,
            informal_capture=inf_hist,
            food_animal_feed_share=base_routing.food_animal_feed_share,
            compost_share_of_collected_bio=comp_hist,
            ad_share_of_collected_bio=ad_hist,
            wte_share_of_collected_residual=wte_hist,
            open_burn_share_of_uncollected=0.0,
            aerobic_scattered_share_of_uncollected=0.0,
        )

    return _routing_u


def _compute_regression_metrics(act_arr: np.ndarray, pred_arr: np.ndarray) -> dict[str, float]:
    log_act = np.log1p(act_arr)
    log_pred = np.log1p(pred_arr)
    return {
        "zero_fit_pearson_r_log1p": round(float(np.corrcoef(log_act, log_pred)[0, 1]), 4),
        "zero_fit_r2_log1p": round(float(r2_score(log_act, log_pred)), 4),
        "zero_fit_median_ape_pct": round(
            float(np.median(np.abs(pred_arr - act_arr) / np.maximum(act_arr, 1e-6)) * 100.0), 2
        ),
        "zero_fit_median_pred_over_actual_ratio": round(
            float(np.median(pred_arr / np.maximum(act_arr, 1e-6))), 3
        ),
    }


def _evaluate_126_countries(
    clean_csv: Path,
    coords_json: Path,
    gwp_profile: str = "AR5",
    nasa_power_cache: Path | None = None,
    eurostat_cache: Path | None = None,
    spin_up_mode: str = "piecewise",
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    df = pd.read_csv(clean_csv)
    coords = json.loads(coords_json.read_text(encoding="utf-8"))
    wb_recovery = _load_wb_separated_recovery(clean_csv)
    model = WasteDynamicModel(gwp_profile=gwp_profile, spin_up_years=100, spin_up_mode=spin_up_mode)

    nasa_countries: dict[str, dict[str, Any]] = {}
    climate_source = "latitude_proxy"
    if nasa_power_cache is not None and Path(nasa_power_cache).exists():
        cache_data = load_nasa_power_cache(nasa_power_cache)
        nasa_countries = dict(cache_data.get("countries", {}))
        climate_source = "nasa_power_merra2"

    eurostat_countries: dict[str, dict[str, float]] = {}
    if eurostat_cache is not None and Path(eurostat_cache).exists():
        es_data = load_eurostat_cache(eurostat_cache)
        eurostat_countries = {str(k): dict(v) for k, v in es_data.get("countries", {}).items()}

    y_actual: list[float] = []
    y_pred: list[float] = []
    y_pred_incl_wte: list[float] = []
    msw_totals: list[float] = []
    area_totals: list[float] = []
    per_country: list[dict[str, Any]] = []
    qc_flags_list: list[dict[str, Any]] = []
    input_prov_flags: list[bool] = []
    eurostat_applied_n = 0

    for _, row in df.iterrows():
        iso = str(row["iso3c"])
        inc = str(row.get("income_id", "LMC"))
        reg = str(row.get("region_id", ""))
        lat = float(coords.get(iso, [18.0, 102.0])[0])
        comp = _row_to_composition(row)
        has_observed_comp = (
            pd.notna(row.get("comp_organic_pct"))
            and pd.notna(row.get("comp_paper_wood_pct"))
            and pd.notna(row.get("comp_plastic_pct"))
        )
        if iso in nasa_countries:
            climate = climate_profile_from_cache_entry(iso, nasa_countries[iso])
        else:
            climate = _row_to_climate(row, lat)
        ipcc_zone = classify_ipcc_climate(climate.mat_c, climate.map_mm)

        if iso in wb_recovery:
            pct_mat_rec = float(np.clip(wb_recovery[iso]["mat_rec"], 0.0, 0.90))
            pct_compost = float(np.clip(wb_recovery[iso]["compost"], 0.0, 0.90))
            pct_ad = float(np.clip(wb_recovery[iso]["ad"], 0.0, 0.90))
        else:
            pct_mat_rec = float(np.clip(row.get("pct_recycle", 0.0), 0.0, 0.90))
            pct_compost = float(np.clip(row.get("pct_compost", 0.0), 0.0, 0.90))
            pct_ad = float(np.clip(row.get("pct_ad", 0.0), 0.0, 0.90))
        pct_inc = float(np.clip(row.get("pct_incineration", 0.0), 0.0, 0.90))
        pct_ctrl = float(np.clip(row.get("pct_controlled", 0.0), 0.0, 0.95))
        pct_lf = float(np.clip(row.get("pct_landfill", 0.0), 0.0, 1.0))
        pct_burn = float(np.clip(row.get("pct_open_burn", 0.0), 0.0, 0.85))
        coll = float(np.clip(row.get("collection_rate", 0.5), 0.0, 1.0))
        urb_frac = float(np.clip(row.get("urban_pop_pct", 0.5) if pd.notna(row.get("urban_pop_pct")) else 0.5, 0.15, 1.0))

        # Map country shares into component-specific TreatmentRouting without double-counting:
        # 1) Separate material recycling (plastic/paper/inert/textiles) vs biological (food+garden -> compost/AD)
        #    and separate formal disposal (pct_landfill + bio + WTE) from generic collection_rate.
        rec_pool_share = max(comp["plastic"] + comp["paper"] + comp["other_inert"] + comp["textiles"], 1e-6)
        rec_capture = min(pct_mat_rec / rec_pool_share, 1.0)
        inf_cap = {k: rec_capture for k in ("plastic", "paper", "other_inert", "textiles")}
        actual_rec = rec_capture * rec_pool_share

        rem_after_rec = max(1.0 - actual_rec, 1e-6)
        bio_treat_total = pct_compost + pct_ad
        if inc == "HIC" and (pct_lf + pct_ctrl) < 0.05 and coll > 0.8:
            formal_treated_non_rec = coll * rem_after_rec
            coll_rem = min(coll, 1.0)
        else:
            formal_treated_non_rec = min(pct_lf + bio_treat_total + pct_inc, rem_after_rec)
            coll_rem = min(formal_treated_non_rec / rem_after_rec, 1.0)

        bio_share = max((comp["food"] + comp["garden"]), 1e-6)
        bio_denom = max(coll_rem * bio_share, 1e-6)
        if coll_rem > 1e-6:
            raw_comp = pct_compost / bio_denom
            raw_ad = pct_ad / bio_denom
            tot_bio_rate = raw_comp + raw_ad
            if tot_bio_rate > 1.0:
                scale_bio = 1.0 / tot_bio_rate
                compost_of_bio = raw_comp * scale_bio
                ad_of_bio = raw_ad * scale_bio
            else:
                compost_of_bio = raw_comp
                ad_of_bio = raw_ad
        else:
            compost_of_bio = 0.0
            ad_of_bio = 0.0

        actual_bio_treated = coll_rem * bio_share * (compost_of_bio + ad_of_bio)
        coll_non_bio = max(coll_rem * rem_after_rec - actual_bio_treated, 1e-6)
        wte_of_res = min(pct_inc / coll_non_bio, 1.0) if coll_rem > 1e-6 else 0.0

        # 2) On unlandfilled remainder: split open burning, IPCC rural aerobic scattered (MCF=0), and shallow dumps
        # Only truly UNCOLLECTED rural waste scatters aerobically; waste picked up by municipal trucks enters shallow dumps (MCF=0.40).
        uncoll_total = max(rem_after_rec * (1.0 - coll_rem), 1e-6)
        burn_share = min(pct_burn / max(uncoll_total, 0.05), 0.85) if coll_rem < 0.98 else min(pct_burn, 0.25)
        coll_uncontrolled = max(coll * rem_after_rec - formal_treated_non_rec, 0.0) if inc != "HIC" else 0.0
        truly_uncollected_frac_of_rem = max(1.0 - coll_uncontrolled / uncoll_total, 0.0)
        rural_aerobic_share = (
            truly_uncollected_frac_of_rem * max(1.0 - urb_frac, 0.0) if inc != "HIC" else 0.0
        )
        aerobic_share = min(rural_aerobic_share, max(1.0 - burn_share, 0.0))

        routing = TreatmentRouting(
            formal_collection_rate=coll_rem,
            informal_capture=inf_cap,
            compost_share_of_collected_bio=compost_of_bio,
            ad_share_of_collected_bio=ad_of_bio,
            wte_share_of_collected_residual=wte_of_res,
            open_burn_share_of_uncollected=burn_share,
            aerobic_scattered_share_of_uncollected=aerobic_share,
        )

        hist_g = float(np.clip(row.get("urban_growth_rate", 0.02) if pd.notna(row.get("urban_growth_rate")) else 0.02, -0.01, 0.05))
        lfg_eff = 0.40 if (inc == "HIC" and reg == "ECS") else (0.35 if inc == "HIC" else (0.05 if inc == "UMC" else 0.0))
        area_km2 = float(row["land_area_km2"])
        msw_tons_yr = float(row["total_msw_tons_year"])
        city = CityProfile(
            preset_id=f"country_{iso.lower()}",
            name=str(row["country_name"]),
            spatial_scale="national_benchmark",
            area_km2=area_km2,
            population=int(round(float(row["population_waw"]))),
            msw_tons_per_day=msw_tons_yr / 365.0,
            composition=comp,
            base_routing=routing,
            climate=climate,
            growth_rate=hist_g,
            per_capita_growth=0.0,
            hist_growth_rate=hist_g,
            landfill_inside_boundary=True,
            landfill_remaining_capacity_tons=None,
            landfill_mcf_key="managed_anaerobic" if inc == "HIC" else "unmanaged_deep",
            landfill_ox_key="managed_covered" if inc == "HIC" else "unmanaged",
            base_lfg_capture_efficiency=lfg_eff,
        )

        hist_fn = None
        if iso in eurostat_countries and any(int(y) <= 2018 for y in eurostat_countries[iso]):
            hist_fn = _build_eurostat_spinup_fn(routing, comp, eurostat_countries[iso], base_year=2018)
            eurostat_applied_n += 1

        sc = PolicyScenario(scenario_id="steady", label="Steady", target_routing=routing, ramp_years=1, ramp_mode="linear")
        out = model.simulate(city, sc, years=0, historical_routing_fn=hist_fn)
        pred_incl_wte_val = float(out.trajectory[0]["ghg_density_t_km2_yr"])
        # EDGAR solid-waste target covers IPCC Waste 4.A-4.C (excludes 1.A WTE with energy recovery)
        pred_val = round(
            max(float(out.trajectory[0]["total_ghg_t_co2e"]) - float(out.trajectory[0]["ghg_wte_energy_t_co2e"]), 0.0)
            / max(area_km2, 1e-6),
            4,
        )
        act_val = float(row["solid_waste_ghg_t_km2_yr"])
        realized_lf_share = float(out.trajectory[0]["landfilled_tons_yr"]) / max(msw_tons_yr, 1e-6)

        edgar_per_ton = (act_val * area_km2) / max(msw_tons_yr, 1e-6)
        c_flags: list[str] = []
        if edgar_per_ton > 2.0:
            c_flags.append("edgar_exceeds_msw_carbon_ceiling")
        if inc == "HIC" and pct_lf < 0.01 and pct_inc < 0.01 and edgar_per_ton < 0.15:
            c_flags.append("hic_unreported_disposal_vs_low_edgar")
        if c_flags:
            qc_flags_list.append(
                {
                    "iso3": iso,
                    "flags": c_flags,
                    "edgar_t_co2e_per_t_msw": round(edgar_per_ton, 3),
                }
            )

        y_actual.append(act_val)
        y_pred.append(pred_val)
        y_pred_incl_wte.append(pred_incl_wte_val)
        msw_totals.append(msw_tons_yr)
        area_totals.append(area_km2)
        input_prov_flags.append(bool(has_observed_comp))
        per_country.append(
            {
                "iso3": iso,
                "income_id": inc,
                "ipcc_zone": ipcc_zone,
                "actual": round(act_val, 4),
                "predicted": round(pred_val, 4),
                "pct_error": round(abs(pred_val - act_val) / max(act_val, 1e-6) * 100.0, 2),
                "ratio": round(pred_val / max(act_val, 1e-6), 3),
                "qc_flagged": len(c_flags) > 0,
                "qc_flags": c_flags,
                "has_observed_comp": bool(has_observed_comp),
                "reported_landfill_share": round(pct_lf, 4),
                "realized_landfill_share": round(realized_lf_share, 4),
            }
        )

    act_arr = np.asarray(y_actual, dtype=float)
    pred_arr = np.asarray(y_pred, dtype=float)
    pred_incl_wte_arr = np.asarray(y_pred_incl_wte, dtype=float)
    msw_arr = np.asarray(msw_totals, dtype=float)
    area_arr = np.asarray(area_totals, dtype=float)
    all_metrics = _compute_regression_metrics(act_arr, pred_arr)
    direct_system_incl_wte = _compute_regression_metrics(act_arr, pred_incl_wte_arr)

    act_total_arr = act_arr * area_arr
    pred_total_arr = pred_arr * area_arr
    act_per_ton = act_total_arr / np.maximum(msw_arr, 1e-6)
    pred_per_ton = pred_total_arr / np.maximum(msw_arr, 1e-6)
    msw_density_arr = msw_arr / np.maximum(area_arr, 1e-6)
    fixed_05_density = 0.5 * msw_density_arr
    scale_baselines = {
        "raw_density_r2": round(float(r2_score(act_arr, pred_arr)), 4),
        "raw_total_ghg_r2": round(float(r2_score(act_total_arr, pred_total_arr)), 4),
        "per_ton_msw_r2": round(float(r2_score(act_per_ton, pred_per_ton)), 4),
        "fixed_0_5_intensity_r2_log1p": round(
            float(r2_score(np.log1p(act_arr), np.log1p(fixed_05_density))), 4
        ),
        "scope_note": (
            "All 126 zero-fit R2(log1p) reflects cross-sectional spatial inventory agreement driven substantially by "
            "waste volume/density and shared IPCC FOD/World Bank/Eurostat lineage with EDGAR; per-ton intensity skill is low."
        ),
    }

    input_prov_mask = np.asarray(input_prov_flags, dtype=bool)
    input_prov_n = int(np.sum(input_prov_mask))
    input_prov_metrics = (
        _compute_regression_metrics(act_arr[input_prov_mask], pred_arr[input_prov_mask])
        if input_prov_n >= 2
        else {}
    )

    clean_mask = np.asarray([not r["qc_flagged"] for r in per_country], dtype=bool)
    clean_n = int(np.sum(clean_mask))
    qc_clean_metrics = (
        _compute_regression_metrics(act_arr[clean_mask], pred_arr[clean_mask])
        if clean_n >= 2
        else {}
    )

    flag_groups: set[str] = {fl for r in per_country for fl in r["qc_flags"]}
    leave_one_flag_group_out: dict[str, dict[str, Any]] = {}
    for fg in sorted(flag_groups):
        fg_mask = np.asarray([fg not in r["qc_flags"] for r in per_country], dtype=bool)
        fg_n = int(np.sum(fg_mask))
        leave_one_flag_group_out[fg] = {
            "n_countries": fg_n,
            "n_excluded": len(per_country) - fg_n,
            **(_compute_regression_metrics(act_arr[fg_mask], pred_arr[fg_mask]) if fg_n >= 2 else {}),
        }

    lao_row = next((r for r in per_country if r["iso3"] == "LAO"), None)

    by_ratio = sorted(per_country, key=lambda r: r["ratio"])
    summary = {
        "n_countries": len(per_country),
        "gwp_profile": gwp_profile,
        "climate_source": climate_source,
        "spin_up_mode": spin_up_mode,
        "sector_boundary": "IPCC Waste 4.A-4.C (excludes 1.A WTE energy recovery)",
        "eurostat_history_applied_n": eurostat_applied_n,
        **all_metrics,
        "direct_system_incl_wte_sensitivity": direct_system_incl_wte,
        "scale_baselines": scale_baselines,
        "flag_definitions": {
            "edgar_exceeds_msw_carbon_ceiling": "Plausibility screen: EDGAR AR5 solid-waste GHG > 2.0 t CO2e/t MSW (not an absolute physical impossibility cap; pure plastic open-burning exceeds 2.0 t/t).",
            "hic_unreported_disposal_vs_low_edgar": "HIC row with <1% reported landfill & incineration yet EDGAR < 0.15 t CO2e/t MSW.",
        },
        "input_provenance_subset": {
            "role": "input_only_provenance_subset",
            "criterion": (
                "Countries with all three observed World Bank composition groups "
                "(comp_organic_pct, comp_paper_wood_pct, comp_plastic_pct); zero target filtering."
            ),
            "n_countries": input_prov_n,
            **input_prov_metrics,
        },
        "qc_clean_subset": {
            "role": "target_audited_sensitivity_non_primary",
            "note": (
                "Excludes rows with post-hoc EDGAR target audit flags; "
                "reported for sensitivity only, not as primary headline accuracy."
            ),
            "n_countries": clean_n,
            **qc_clean_metrics,
        },
        "leave_one_flag_group_out": leave_one_flag_group_out,
        "data_quality_flags": qc_flags_list,
        "laos_check": lao_row,
        "eurostat_pre1995_examples": {
            iso: next((r["ratio"] for r in per_country if r["iso3"] == iso), None)
            for iso in ("SWE", "FIN", "NLD")
        },
        "by_ipcc_climate_zone": _stratify_errors(per_country, "ipcc_zone"),
        "by_income_tier": _stratify_errors(per_country, "income_id"),
        "top_5_overpredicted": list(reversed(by_ratio[-5:])),
        "top_5_underpredicted": by_ratio[:5],
    }
    return summary, per_country


def validate_physics_against_126_countries(
    clean_csv: Path,
    coords_json: Path,
    gwp_profile: str = "AR5",
    nasa_power_cache: Path | None = None,
    eurostat_cache: Path | None = None,
    spin_up_mode: str = "piecewise",
) -> dict[str, Any]:
    """
    Zero-fit global validation: run pure IPCC 2019 Vol. 5 physics (Year-0 steady-state
    with 100-yr spin-up) across all 126 countries and evaluate against EDGAR AR5 4.A-4.C.
    """
    summary, _ = _evaluate_126_countries(
        clean_csv,
        coords_json,
        gwp_profile=gwp_profile,
        nasa_power_cache=nasa_power_cache,
        eurostat_cache=eurostat_cache,
        spin_up_mode=spin_up_mode,
    )
    return summary


def compare_climate_sources_126(
    clean_csv: Path,
    coords_json: Path,
    nasa_power_cache: Path,
    gwp_profile: str = "AR5",
    eurostat_cache: Path | None = None,
    spin_up_mode: str = "piecewise",
) -> dict[str, Any]:
    """A/B compare 126-country zero-fit physics under latitude proxy vs real NASA POWER MERRA-2 meteorology."""
    proxy_sum, proxy_rows = _evaluate_126_countries(
        clean_csv,
        coords_json,
        gwp_profile=gwp_profile,
        nasa_power_cache=None,
        eurostat_cache=eurostat_cache,
        spin_up_mode=spin_up_mode,
    )
    nasa_sum, nasa_rows = _evaluate_126_countries(
        clean_csv,
        coords_json,
        gwp_profile=gwp_profile,
        nasa_power_cache=nasa_power_cache,
        eurostat_cache=eurostat_cache,
        spin_up_mode=spin_up_mode,
    )

    proxy_by_iso = {r["iso3"]: r for r in proxy_rows}
    reclassified: list[dict[str, Any]] = []
    for nr in nasa_rows:
        pr = proxy_by_iso[nr["iso3"]]
        if pr["ipcc_zone"] != nr["ipcc_zone"]:
            reclassified.append(
                {
                    "iso3": nr["iso3"],
                    "proxy_zone": pr["ipcc_zone"],
                    "nasa_zone": nr["ipcc_zone"],
                    "proxy_ratio": pr["ratio"],
                    "nasa_ratio": nr["ratio"],
                    "actual": nr["actual"],
                }
            )

    return {
        "gwp_profile": gwp_profile,
        "spin_up_mode": spin_up_mode,
        "n_countries": nasa_sum["n_countries"],
        "latitude_proxy": proxy_sum,
        "nasa_power_merra2": nasa_sum,
        "delta_r2_log1p": round(nasa_sum["zero_fit_r2_log1p"] - proxy_sum["zero_fit_r2_log1p"], 4),
        "delta_median_ape_pct": round(nasa_sum["zero_fit_median_ape_pct"] - proxy_sum["zero_fit_median_ape_pct"], 2),
        "n_zone_reclassified": len(reclassified),
        "reclassified_examples": reclassified[:12],
    }


def compare_spinup_modes_126(
    clean_csv: Path,
    coords_json: Path,
    gwp_profile: str = "AR5",
    nasa_power_cache: Path | None = None,
    eurostat_cache: Path | None = None,
) -> dict[str, Any]:
    """A/B sensitivity check comparing piecewise vs constant 100-year FOD historical spin-up."""
    pw_sum, _ = _evaluate_126_countries(
        clean_csv,
        coords_json,
        gwp_profile=gwp_profile,
        nasa_power_cache=nasa_power_cache,
        eurostat_cache=eurostat_cache,
        spin_up_mode="piecewise",
    )
    const_sum, _ = _evaluate_126_countries(
        clean_csv,
        coords_json,
        gwp_profile=gwp_profile,
        nasa_power_cache=nasa_power_cache,
        eurostat_cache=eurostat_cache,
        spin_up_mode="constant",
    )
    return {
        "gwp_profile": gwp_profile,
        "n_countries": pw_sum["n_countries"],
        "piecewise": pw_sum,
        "constant": const_sum,
        "delta_r2_log1p": round(pw_sum["zero_fit_r2_log1p"] - const_sum["zero_fit_r2_log1p"], 4),
        "delta_median_ape_pct": round(pw_sum["zero_fit_median_ape_pct"] - const_sum["zero_fit_median_ape_pct"], 2),
    }


def compute_multi_denominator_profile(sim: SimulationOutput, year_idx: int = -1) -> dict[str, Any]:
    """Compute Wasteaware / GPC multi-denominator metrics avoiding single-area MAUP traps."""
    pt = sim.trajectory[year_idx]
    t = int(pt["year"])
    city = sim.city
    pop_t = city.population * ((1.0 + city.growth_rate) ** t)
    msw_t = float(pt["msw_generated_tons_yr"])
    total_ghg = float(pt["total_ghg_t_co2e"])
    controlled_recovery_t = float(pt["recycled_tons_yr"]) + float(pt["compost_ad_tons_yr"])

    return {
        "scenario_id": sim.scenario_id,
        "year": t,
        "spatial_scale": city.spatial_scale,
        "kg_msw_per_cap_day": round((msw_t * 1000.0 / 365.0) / max(pop_t, 1.0), 3),
        "t_co2e_per_ton_msw": round(total_ghg / max(msw_t, 1e-6), 4),
        "t_co2e_per_capita_yr": round(total_ghg / max(pop_t, 1.0), 4),
        "t_co2e_per_km2_yr": float(pt["ghg_density_t_km2_yr"]),
        "pct_material_and_bio_recovery": round(controlled_recovery_t / max(msw_t, 1e-6) * 100.0, 1),
        "scope1_in_boundary_share_pct": round(float(pt["scope1_ghg_t_co2e"]) / max(total_ghg, 1e-6) * 100.0, 1),
        "pm25_box_delta_c_ug_m3": float(pt["pm25_box_delta_c_ug_m3"]),
        "pm25_box_dry_peak_delta_c_ug_m3": float(pt["pm25_box_dry_peak_delta_c_ug_m3"]),
        "holzworth_stagnation_risk": pt["stagnation_risk"],
    }


def triangulate_laos_inventories(
    clean_csv: Path,
    coords_json: Path,
    climatetrace_json: Path,
    gwp_profile: str = "AR5",
) -> dict[str, Any]:
    """
    3-way inventory triangulation for Lao PDR and Vientiane Capital:
      1) EDGAR AR5 national solid-waste density & implied national total
      2) Live Climate TRACE v6 satellite + country sector totals (9 dumpsites incl. ID 46013692)
      3) v2.0 Zero-Fit IPCC 2019 national physics vs Vientiane WB2015 legacy & Field 2024 presets
    """
    df = pd.read_csv(clean_csv)
    lao_matches = df[df["iso3c"] == "LAO"]
    if lao_matches.empty:
        raise ValueError("LAO row missing from clean_merged_dataset.csv")
    lao_row = lao_matches.iloc[0]
    lao_area_km2 = float(lao_row["land_area_km2"])
    edgar_density = float(lao_row["solid_waste_ghg_t_km2_yr"])
    edgar_total_t = edgar_density * lao_area_km2

    val_126 = validate_physics_against_126_countries(clean_csv, coords_json, gwp_profile=gwp_profile)
    v2_nat_density = float(val_126["laos_check"]["predicted"])

    ct = load_climatetrace_snapshot(climatetrace_json)
    ct_nat_avg_t = float(ct["annual_avg_total_co2e_100yr_t"])
    ct_nat_latest_t = float(ct["latest_year_total_co2e_100yr_t"])
    ct_nat_density = ct_nat_avg_t / lao_area_km2

    asset_46013692 = next(
        (a for a in ct.get("dumpsite_assets", []) if int(a.get("Id", -1)) == 46013692),
        None,
    )
    asset_summary: dict[str, Any] | None = None
    if asset_46013692 is not None:
        em_summary = asset_46013692.get("EmissionsSummary", [])
        co2e_row = next((e for e in em_summary if e.get("Gas") == "co2e_100yr"), {})
        asset_summary = {
            "id": 46013692,
            "name": asset_46013692.get("Name"),
            "detected_area_m2": round(float(co2e_row.get("Capacity", 0.0) or 0.0), 1),
            "emissions_co2e_100yr_t_yr": round(
                float(co2e_row.get("EmissionsQuantity", co2e_row.get("Emissions", 0.0)) or 0.0), 1
            ),
            "activity_tons": round(float(co2e_row.get("Activity", 0.0) or 0.0), 1),
            "coverage_note": "Satellite polygon ~3.45 ha vs full ~50-70 ha KM32 site footprint",
        }

    model = WasteDynamicModel(gwp_profile=gwp_profile, spin_up_years=100)
    sc_bau = VIENTIANE_SCENARIOS["bau_km32_overflow"]
    vte_field = model.simulate(CityProfile.from_preset("vientiane_prefecture_field_2024"), sc_bau, years=0)
    vte_wb2015 = model.simulate(CityProfile.from_preset("vientiane_wb2015_legacy"), sc_bau, years=0)

    return {
        "gwp_profile": gwp_profile,
        "lao_land_area_km2": round(lao_area_km2, 1),
        "edgar_ar5_national_t_km2_yr": round(edgar_density, 4),
        "edgar_ar5_national_total_t_co2e_yr": round(edgar_total_t, 1),
        "climatetrace_v6_national_t_km2_yr": round(ct_nat_density, 4),
        "climatetrace_v6_national_avg_t_co2e_yr": round(ct_nat_avg_t, 1),
        "climatetrace_v6_national_latest_2024_t_co2e_yr": round(ct_nat_latest_t, 1),
        "v2_zero_fit_physics_national_t_km2_yr": round(v2_nat_density, 4),
        "n_dumpsite_assets": int(ct["n_dumpsite_assets"]),
        "vientiane_asset_46013692": asset_summary,
        "vientiane_wb2015_legacy_yr0_t_co2e_yr": float(vte_wb2015.trajectory[0]["total_ghg_t_co2e"]),
        "vientiane_prefecture_field_2024_yr0_t_co2e_yr": float(vte_field.trajectory[0]["total_ghg_t_co2e"]),
        "vientiane_field_vs_wb2015_ratio": round(
            float(vte_field.trajectory[0]["total_ghg_t_co2e"])
            / max(float(vte_wb2015.trajectory[0]["total_ghg_t_co2e"]), 1e-6),
            3,
        ),
    }
