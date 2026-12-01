#!/usr/bin/env python3
"""
Phase 2 - Step 01: Clean, merge, and engineer spatial & compositional waste features
from real World Bank (What a Waste 2.0 + Open Data API) and EDGAR datasets.

Outputs:
  - ds-pipeline/data/processed/clean_merged_dataset.csv
  - ds-pipeline/data/processed/vientiane_reference.json (city preset metadata only)
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

import numpy as np
import openpyxl
import pandas as pd

BASE_DIR = Path(__file__).resolve().parent.parent
RAW_DIR = BASE_DIR / "data" / "raw"
PROCESSED_DIR = BASE_DIR / "data" / "processed"

TREATMENT_COLS = [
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
]

COLLECTION_PRIORITY = [
    "waste_collection_coverage_total_percent_of_waste",
    "waste_collection_coverage_total_percent_of_population",
    "waste_collection_coverage_total_percent_of_households",
    "waste_collection_coverage_urban_percent_of_waste",
    "waste_collection_coverage_urban_percent_of_population",
    "waste_collection_coverage_urban_percent_of_households",
]

ALPHA_OPEN_BURN_BY_INCOME = {
    "LIC": 0.60,
    "LMC": 0.50,
    "UMC": 0.30,
    "HIC": 0.05,
}

PEER_ISO3 = ["LAO", "THA", "VNM", "KHM", "IDN", "PHL", "IND", "JPN", "KOR", "SGP"]


def read_edgar_ipcc_sheet(path: Path, sheet_name: str = "IPCC 2006") -> pd.DataFrame:
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    ws = wb[sheet_name]
    header_idx: int | None = None
    header: list[str] = []
    for idx, row in enumerate(ws.iter_rows(max_row=20, values_only=True)):
        row_strs = [str(v).strip() if v is not None else "" for v in row]
        if "Country_code_A3" in row_strs:
            header_idx = idx
            header = row_strs
            break
    if header_idx is None:
        wb.close()
        raise RuntimeError(f"Could not find header row in {path.name}:{sheet_name}")

    rows = [
        list(row)
        for row in ws.iter_rows(min_row=header_idx + 2, values_only=True)
        if any(row)
    ]
    wb.close()
    df = pd.DataFrame(rows, columns=header)
    df["iso3c"] = df["Country_code_A3"].astype(str).str.strip().str.upper()
    return df


def extract_edgar_subset(
    df: pd.DataFrame,
    ipcc_codes: set[str],
    prefix: str,
    years: list[int],
    unit_scale_to_tons: float = 1000.0,
) -> pd.DataFrame:
    sub = df[df["ipcc_code_2006_for_standard_report"].astype(str).str.strip().isin(ipcc_codes)].copy()
    year_cols = []
    for y in years:
        col = f"Y_{y}" if f"Y_{y}" in sub.columns else str(y)
        sub[f"{prefix}_{y}"] = pd.to_numeric(sub[col], errors="coerce") * unit_scale_to_tons
        year_cols.append(f"{prefix}_{y}")

    grouped = sub.groupby("iso3c", as_index=False)[year_cols].sum(min_count=1)
    if all(y in years for y in (2017, 2018, 2019)):
        grouped[f"{prefix}_2017_2019_mean"] = grouped[
            [f"{prefix}_2017", f"{prefix}_2018", f"{prefix}_2019"]
        ].mean(axis=1)
    return grouped


def extract_vientiane_reference(waw_city: pd.DataFrame) -> dict[str, Any]:
    vte = waw_city[
        (waw_city["iso3c"] == "LAO")
        & (waw_city["city_name"].astype(str).str.contains("Vientiane", case=False, na=False))
    ]
    if vte.empty:
        raise RuntimeError("Vientiane row not found in wb_what_a_waste_city.csv")
    row = vte.iloc[0]
    pop = float(row["population_population_number_of_people"])
    msw_tons_yr = float(row["total_msw_total_msw_generated_tons_year"])
    col_candidates = [
        "waste_collection_coverage_total_percent_of_waste_percent_of_waste",
        "waste_collection_coverage_total_percent_of_population_percent_of_population",
        "waste_collection_coverage_total_percent_of_households_percent_of_households",
    ]
    coll_val = next(
        (float(row[c]) for c in col_candidates if c in row.index and pd.notna(row[c])),
        np.nan,
    )
    coll = coll_val / 100.0
    msw_kg_cap_day = (msw_tons_yr * 1000.0) / (pop * 365.0)

    def pct_val(col_name: str) -> float:
        v = row.get(col_name)
        return float(v) / 100.0 if pd.notna(v) else 0.0

    pct_unmanaged = pct_val("waste_treatment_open_dump_percent") + pct_val(
        "waste_treatment_unaccounted_for_percent"
    )
    pct_landfill = (
        pct_val("waste_treatment_controlled_landfill_percent")
        + pct_val("waste_treatment_landfill_unspecified_percent")
        + pct_val("waste_treatment_sanitary_landfill_landfill_gas_system_percent")
    )
    pct_recycle = (
        pct_val("waste_treatment_recycling_percent")
        + pct_val("waste_treatment_compost_percent")
        + pct_val("waste_treatment_anaerobic_digestion_percent")
    )
    alpha_lmc = ALPHA_OPEN_BURN_BY_INCOME["LMC"]
    pct_open_burn = float(
        np.clip(alpha_lmc * (0.60 * (1.0 - coll) + 0.40 * pct_unmanaged), 0.0, 0.85)
    )

    comp_vte = {
        "food_organic": pct_val("composition_food_organic_waste_percent"),
        "yard_garden": pct_val("composition_yard_garden_green_waste_percent"),
        "organic_total": round(
            pct_val("composition_food_organic_waste_percent")
            + pct_val("composition_yard_garden_green_waste_percent"),
            4,
        ),
        "plastic": pct_val("composition_plastic_percent"),
        "paper_cardboard": pct_val("composition_paper_cardboard_percent"),
        "glass": pct_val("composition_glass_percent"),
        "rubber_leather": pct_val("composition_rubber_leather_percent"),
        "metal": pct_val("composition_metal_percent"),
        "other": pct_val("composition_other_percent"),
    }
    dist_km = row.get("transportation_distance_from_city_center_to_main_landfill_or_dumpsite_km")

    non_null_raw = {
        k: (float(v) if isinstance(v, (int, float, np.number)) and pd.notna(v) else str(v))
        for k, v in row.items()
        if pd.notna(v)
    }
    return {
        "source": "World Bank What a Waste 2.0 (city_level_data_0_0.csv)",
        "iso3c": "LAO",
        "city_name": str(row["city_name"]),
        "population": int(round(pop)),
        "total_msw_tons_year": msw_tons_yr,
        "msw_kg_per_capita_day": round(msw_kg_cap_day, 4),
        "collection_rate": round(coll, 4),
        "pct_open_dump": round(pct_val("waste_treatment_open_dump_percent"), 4),
        "pct_unaccounted": round(pct_val("waste_treatment_unaccounted_for_percent"), 4),
        "pct_unmanaged": round(pct_unmanaged, 4),
        "pct_landfill": round(pct_landfill, 4),
        "pct_recycle": round(pct_recycle, 4),
        "pct_open_burn_proxy": round(pct_open_burn, 4),
        "composition": comp_vte,
        "transport_distance_km": float(dist_km) if pd.notna(dist_km) else None,
        "urban_core_4_districts": {
            "source": "Lao Population and Housing Census / JICA Vientiane Urban Master Plan",
            "districts": ["Chanthabouly", "Sisattanak", "Sikhottabong", "Xaysettha"],
            "area_km2": 348.0,
            "population": 380000,
            "pop_density_km2": round(380000.0 / 348.0, 2),
        },
        "raw_non_null_fields": non_null_raw,
    }


def require_raw_files(paths: list[Path]) -> None:
    missing = [p for p in paths if not p.exists()]
    if missing:
        missing_str = ", ".join(
            str(p.relative_to(RAW_DIR)) if RAW_DIR in p.parents else p.name for p in missing
        )
        print(
            f"Missing gitignored raw archive(s): {missing_str}. "
            "Run 'python ds-pipeline/scripts/00_fetch_raw_data.py' first to download raw datasets "
            "(or run tests / scripts 02, 03, 06, 07, 08 directly offline).",
            file=sys.stderr,
        )
        raise SystemExit(2)


def main() -> None:
    require_raw_files([
        RAW_DIR / "worldbank_what_a_waste/wb_what_a_waste_country_codebook.csv",
        RAW_DIR / "edgar_jrc/edgar_ar5_ghg/EDGAR_AR5_GHG_1970_2024.xlsx",
        RAW_DIR / "edgar_jrc/edgar_ch4/EDGAR_CH4_1970_2024.xlsx",
        RAW_DIR / "edgar_jrc/edgar_pm25_v81/EDGAR_PM2.5_1970_2022.xlsx",
    ])
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Load World Bank datasets
    waw_country = pd.read_csv(RAW_DIR / "worldbank_what_a_waste/wb_what_a_waste_country.csv")
    waw_country["iso3c"] = waw_country["iso3c"].astype(str).str.strip().str.upper()

    waw_city = pd.read_csv(RAW_DIR / "worldbank_what_a_waste/wb_what_a_waste_city.csv")
    waw_city["iso3c"] = waw_city["iso3c"].astype(str).str.strip().str.upper()

    wb_open = pd.read_csv(RAW_DIR / "worldbank_open_data/wb_open_data_latest.csv")
    wb_open["iso3c"] = wb_open["iso3c"].astype(str).str.strip().str.upper()

    cb = pd.read_csv(RAW_DIR / "worldbank_what_a_waste/wb_what_a_waste_country_codebook.csv", low_memory=False)
    cb["iso3c"] = cb["iso3c"].astype(str).str.strip().str.upper()
    cb_msw = (
        cb[cb["measurement"].astype(str).str.strip() == "total_msw_total_msw_generated_tons_year"]
        .assign(msw_survey_year=lambda d: pd.to_numeric(d["year"], errors="coerce"))
        .groupby("iso3c", as_index=False)["msw_survey_year"]
        .first()
    )

    vte_ref = extract_vientiane_reference(waw_city)
    vte_path = PROCESSED_DIR / "vientiane_reference.json"
    vte_path.write_text(json.dumps(vte_ref, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"[SAVE] {vte_path.name}: Vientiane pop={vte_ref['population']:,}, "
          f"msw={vte_ref['msw_kg_per_capita_day']:.3f} kg/cap/day, coll={vte_ref['collection_rate']*100:.1f}%")

    # 2. Load and aggregate EDGAR datasets (Gg -> metric tons via * 1000)
    print("[READ] EDGAR AR5 GHG, CH4, and v8.1 PM2.5 ...")
    df_ar5 = read_edgar_ipcc_sheet(RAW_DIR / "edgar_jrc/edgar_ar5_ghg/EDGAR_AR5_GHG_1970_2024.xlsx")
    df_ch4 = read_edgar_ipcc_sheet(RAW_DIR / "edgar_jrc/edgar_ch4/EDGAR_CH4_1970_2024.xlsx")
    df_pm25 = read_edgar_ipcc_sheet(RAW_DIR / "edgar_jrc/edgar_pm25_v81/EDGAR_PM2.5_1970_2022.xlsx")

    ghg_years = [2017, 2018, 2019, 2022, 2024]
    pm_years = [2017, 2018, 2019, 2022]

    edgar_solid_ghg = extract_edgar_subset(df_ar5, {"4.A", "4.B", "4.C"}, "ar5_solid_waste_ghg_tons", ghg_years)
    edgar_wastewater_ghg = extract_edgar_subset(df_ar5, {"4.D"}, "ar5_wastewater_ghg_tons", ghg_years)
    edgar_ch4_4a = extract_edgar_subset(df_ch4, {"4.A"}, "ch4_4a_tons", ghg_years)
    edgar_ch4_solid = extract_edgar_subset(df_ch4, {"4.A", "4.B", "4.C"}, "ch4_solid_waste_tons", ghg_years)
    edgar_pm25_4c = extract_edgar_subset(df_pm25, {"4.C"}, "pm25_4c_tons", pm_years)

    # 3. Merge on iso3c (strict inner join for WAW + WB Open Data + EDGAR AR5 GHG; left join PM2.5 4C & codebook year)
    merged = (
        waw_country.merge(wb_open, on="iso3c", how="inner")
        .merge(cb_msw, on="iso3c", how="left")
        .merge(edgar_solid_ghg, on="iso3c", how="inner")
        .merge(edgar_wastewater_ghg, on="iso3c", how="left")
        .merge(edgar_ch4_4a, on="iso3c", how="left")
        .merge(edgar_ch4_solid, on="iso3c", how="left")
        .merge(edgar_pm25_4c, on="iso3c", how="left")
    )
    print(f"[MERGE] Base inner join rows: {len(merged)}")

    # 4. Clean treatment shares via structural-zero rule (reported sum in 90-110%)
    treat_num = merged[TREATMENT_COLS].apply(pd.to_numeric, errors="coerce")
    treat_any = treat_num.notna().any(axis=1)
    treat_raw_sum = treat_num.fillna(0.0).sum(axis=1)
    valid_treat = treat_any & (treat_raw_sum >= 90.0) & (treat_raw_sum <= 110.0)

    treat_clean = treat_num.copy()
    for c in TREATMENT_COLS:
        treat_clean.loc[valid_treat, c] = treat_clean.loc[valid_treat, c].fillna(0.0)
    # Rescale valid treatment percentages proportionally to sum to exact 100.0%
    treat_clean.loc[valid_treat, :] = (
        treat_clean.loc[valid_treat, :].div(treat_raw_sum.loc[valid_treat], axis=0) * 100.0
    )

    # Coalesce collection rate (0..1)
    coll_pct = pd.Series(np.nan, index=merged.index)
    for col in COLLECTION_PRIORITY:
        coll_pct = coll_pct.fillna(pd.to_numeric(merged[col], errors="coerce"))
    collection_rate = (coll_pct / 100.0).clip(0.0, 1.0)

    # Filter strictly observed complete primary modeling rows
    pop_waw = pd.to_numeric(merged["population_population_number_of_people"], errors="coerce")
    total_msw_tons_yr = pd.to_numeric(merged["total_msw_total_msw_generated_tons_year"], errors="coerce")
    land_area_km2 = merged["land_area_km2_2018"].fillna(merged["land_area_km2_latest"])
    pop_density = merged["pop_density_2018"].fillna(merged["pop_density_latest"])
    urban_growth_pct = merged["urban_pop_growth_pct_2018"].fillna(merged["urban_pop_growth_pct_latest"])
    gdp_per_capita_usd = merged["gdp_per_capita_usd_2018"].fillna(merged["gdp_per_capita_usd_latest"])
    urban_pop_pct = merged["urban_pop_pct_2018"].fillna(merged["urban_pop_pct_latest"])

    keep_mask = (
        (land_area_km2 > 0)
        & (total_msw_tons_yr > 0)
        & (pop_waw > 0)
        & valid_treat
        & collection_rate.notna()
        & (merged["ar5_solid_waste_ghg_tons_2017_2019_mean"] > 0)
    )
    print(f"[FILTER] Complete observed countries kept: {int(keep_mask.sum())} / {len(merged)}")

    # Build clean engineered dataframe
    tc = treat_clean.loc[keep_mask]
    m = merged.loc[keep_mask].copy()
    col_rate = collection_rate.loc[keep_mask]
    area = land_area_km2.loc[keep_mask]
    msw_t = total_msw_tons_yr.loc[keep_mask]
    pop_w = pop_waw.loc[keep_mask]

    pct_open_dump = tc["waste_treatment_open_dump_percent"] / 100.0
    pct_unaccounted = (
        tc["waste_treatment_unaccounted_for_percent"]
        + tc["waste_treatment_other_percent"]
        + tc["waste_treatment_waterways_marine_percent"]
    ) / 100.0
    pct_unmanaged = (pct_open_dump + pct_unaccounted).clip(0.0, 1.0)
    pct_landfill = (
        tc["waste_treatment_controlled_landfill_percent"]
        + tc["waste_treatment_landfill_unspecified_percent"]
        + tc["waste_treatment_sanitary_landfill_landfill_gas_system_percent"]
    ) / 100.0
    pct_recycle = (
        tc["waste_treatment_recycling_percent"]
        + tc["waste_treatment_compost_percent"]
        + tc["waste_treatment_anaerobic_digestion_percent"]
    ) / 100.0
    pct_incineration = (tc["waste_treatment_incineration_percent"] / 100.0).clip(0.0, 1.0)
    pct_controlled = (pct_recycle + pct_incineration).clip(0.0, 1.0)

    alpha_income = m["income_id"].map(ALPHA_OPEN_BURN_BY_INCOME).fillna(0.35)
    pct_open_burn = (alpha_income * (0.60 * (1.0 - col_rate) + 0.40 * pct_unmanaged)).clip(0.0, 0.85)

    waste_density = (msw_t * 1000.0) / (area * 365.0)
    msw_kg_cap_day = (msw_t * 1000.0) / (pop_w * 365.0)

    # Real waste composition columns (NaN if underlying raw components are all missing)
    food_org = pd.to_numeric(m["composition_food_organic_waste_percent"], errors="coerce")
    yard_org = pd.to_numeric(m["composition_yard_garden_green_waste_percent"], errors="coerce")
    both_org_na = food_org.isna() & yard_org.isna()
    comp_organic_pct = ((food_org.fillna(0.0) + yard_org.fillna(0.0)) / 100.0).clip(0.0, 1.0)
    comp_organic_pct = comp_organic_pct.where(~both_org_na, np.nan)

    comp_plastic_pct = (pd.to_numeric(m["composition_plastic_percent"], errors="coerce") / 100.0).clip(0.0, 1.0)

    paper_c = pd.to_numeric(m["composition_paper_cardboard_percent"], errors="coerce")
    wood_c = pd.to_numeric(m["composition_wood_percent"], errors="coerce")
    both_pw_na = paper_c.isna() & wood_c.isna()
    comp_paper_wood_pct = ((paper_c.fillna(0.0) + wood_c.fillna(0.0)) / 100.0).clip(0.0, 1.0)
    comp_paper_wood_pct = comp_paper_wood_pct.where(~both_pw_na, np.nan)

    clean = pd.DataFrame(
        {
            "iso3c": m["iso3c"].values,
            "country_name": m["country_name"].values,
            "region_id": m["region_id"].values,
            "income_id": m["income_id"].values,
            "where_measured": m["where_where_is_this_data_measured"].fillna("").values,
            "msw_survey_year": pd.to_numeric(m["msw_survey_year"], errors="coerce").values,
            "population_waw": pop_w.values,
            "land_area_km2": area.values,
            "is_microstate": (area < 1000.0).values,
            "pop_density": pop_density.loc[keep_mask].values,
            "urban_growth_rate": (urban_growth_pct.loc[keep_mask] / 100.0).values,
            "urban_pop_pct": (urban_pop_pct.loc[keep_mask] / 100.0).values,
            "gdp_per_capita_usd": gdp_per_capita_usd.loc[keep_mask].values,
            "total_msw_tons_year": msw_t.values,
            "msw_kg_per_capita_day": msw_kg_cap_day.values,
            "waste_density_kg_km2_day": waste_density.values,
            "collection_rate": col_rate.values,
            "uncollected_waste_density_kg_km2_day": (waste_density * (1.0 - col_rate)).values,
            "pct_open_dump": pct_open_dump.values,
            "pct_unaccounted": pct_unaccounted.values,
            "pct_unmanaged": pct_unmanaged.values,
            "pct_landfill": pct_landfill.values,
            "pct_recycle": pct_recycle.values,
            "pct_incineration": pct_incineration.values,
            "pct_controlled": pct_controlled.values,
            "pct_open_burn": pct_open_burn.values,
            "burned_waste_density_kg_km2_day": (waste_density * pct_open_burn).values,
            "comp_organic_pct": comp_organic_pct.values,
            "comp_plastic_pct": comp_plastic_pct.values,
            "comp_paper_wood_pct": comp_paper_wood_pct.values,
            "ar5_solid_waste_ghg_tons_2017_2019_mean": m["ar5_solid_waste_ghg_tons_2017_2019_mean"].values,
            "ar5_solid_waste_ghg_tons_2018": m["ar5_solid_waste_ghg_tons_2018"].values,
            "ar5_solid_waste_ghg_tons_2022": m["ar5_solid_waste_ghg_tons_2022"].values,
            "ar5_solid_waste_ghg_tons_2024": m["ar5_solid_waste_ghg_tons_2024"].values,
            "ar5_wastewater_ghg_tons_2017_2019_mean": m["ar5_wastewater_ghg_tons_2017_2019_mean"].values,
            "ch4_4a_tons_2017_2019_mean": m["ch4_4a_tons_2017_2019_mean"].values,
            "pm25_4c_tons_2017_2019_mean": m["pm25_4c_tons_2017_2019_mean"].values,
            "pm25_4c_tons_2018": m["pm25_4c_tons_2018"].values,
            "pm25_4c_tons_2022": m["pm25_4c_tons_2022"].values,
            "solid_waste_ghg_t_km2_yr": (m["ar5_solid_waste_ghg_tons_2017_2019_mean"] / area).values,
            "ch4_4a_t_km2_yr": (m["ch4_4a_tons_2017_2019_mean"] / area).values,
            "pm25_4c_kg_km2_yr": ((m["pm25_4c_tons_2017_2019_mean"] * 1000.0) / area).values,
        }
    )

    clean = clean.sort_values("iso3c").reset_index(drop=True)
    has_4a = set(
        df_ar5.loc[
            df_ar5["ipcc_code_2006_for_standard_report"].astype(str).str.strip() == "4.A",
            "iso3c",
        ]
    )
    missing_4a = sorted(set(clean["iso3c"]) - has_4a)
    assert not missing_4a, f"Countries missing core EDGAR 4.A record: {missing_4a}"
    n_pm25 = int(clean["pm25_4c_kg_km2_yr"].notna().sum())
    print(
        f"[AUDIT] EDGAR 4.A completeness: {len(clean)}/{len(clean)} present | "
        f"PM2.5 4.C genuinely observed (non-NaN): {n_pm25}/{len(clean)} "
        "(all-NaN rows preserved as NaN, not 0.0)"
    )
    out_csv = PROCESSED_DIR / "clean_merged_dataset.csv"
    clean.to_csv(out_csv, index=False)
    print(f"[SAVE] {out_csv} ({clean.shape[0]} rows x {clean.shape[1]} cols)")
    print(f"       PM2.5 4.C non-null rows: {int(clean['pm25_4c_kg_km2_yr'].notna().sum())}")
    print(f"       Microstates (<1000 km2): {int(clean['is_microstate'].sum())}")

    # Verify all primary columns have 0 NaNs
    req_cols = [
        "waste_density_kg_km2_day",
        "collection_rate",
        "pct_open_dump",
        "pct_unmanaged",
        "pct_landfill",
        "pct_recycle",
        "pct_incineration",
        "pct_controlled",
        "pct_open_burn",
        "solid_waste_ghg_t_km2_yr",
    ]
    nan_counts = clean[req_cols].isna().sum()
    if (nan_counts > 0).any():
        raise RuntimeError(f"Unexpected NaNs in primary modeling columns:\n{nan_counts}")

    print("\n=== PEER COUNTRIES SNAPSHOT (clean_merged_dataset.csv) ===")
    peers = clean[clean["iso3c"].isin(PEER_ISO3)].set_index("iso3c").reindex(PEER_ISO3)
    cols_show = [
        "income_id",
        "waste_density_kg_km2_day",
        "collection_rate",
        "pct_open_dump",
        "pct_unmanaged",
        "pct_open_burn",
        "pct_recycle",
        "solid_waste_ghg_t_km2_yr",
        "pm25_4c_kg_km2_yr",
    ]
    print(peers[cols_show].to_string(float_format=lambda x: f"{x:.3f}"))


if __name__ == "__main__":
    main()
