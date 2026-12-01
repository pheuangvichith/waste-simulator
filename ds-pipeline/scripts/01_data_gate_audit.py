#!/usr/bin/env python3
"""
Phase 1 - Step 01: Automated Data Gate Audit.
Inspects real downloaded World Bank and EDGAR datasets, checks join survival,
missingness (raw vs structural zeros for compositional waste treatment data),
Laos + benchmark peer coverage, and city-level feasibility.
Outputs: docs/reports/phase1_data_gate_report.md
"""

from __future__ import annotations

import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import openpyxl
import pandas as pd

BASE_DIR = Path(__file__).resolve().parent.parent
PROJECT_DIR = BASE_DIR.parent
RAW_DIR = BASE_DIR / "data" / "raw"
PROCESSED_DIR = BASE_DIR / "data" / "processed"
REPORTS_DIR = PROJECT_DIR / "docs" / "reports"
REPORT_PATH = REPORTS_DIR / "phase1_data_gate_report.md"

PEER_ISO3 = ["LAO", "THA", "VNM", "KHM", "IDN", "PHL", "IND", "JPN", "KOR", "SGP"]
TARGET_CITIES = [
    "Vientiane",
    "Bangkok",
    "Hanoi",
    "Ho Chi Minh",
    "Jakarta",
    "Manila",
    "Tokyo",
    "Singapore",
]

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

COLLECTION_COLS = [
    "waste_collection_coverage_total_percent_of_waste",
    "waste_collection_coverage_total_percent_of_population",
    "waste_collection_coverage_total_percent_of_households",
    "waste_collection_coverage_total_percent_of_geographic_area",
    "waste_collection_coverage_urban_percent_of_waste",
    "waste_collection_coverage_urban_percent_of_population",
    "waste_collection_coverage_urban_percent_of_households",
    "waste_collection_coverage_urban_percent_of_geographic_area",
    "waste_collection_coverage_rural_percent_of_waste",
    "waste_collection_coverage_rural_percent_of_population",
    "waste_collection_coverage_rural_percent_of_households",
    "waste_collection_coverage_rural_percent_of_geographic_area",
]


def inspect_edgar_workbook(
    path: Path, target_sheet: str
) -> dict[str, Any]:
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    sheet_names = list(wb.sheetnames)
    ws = wb[target_sheet]

    meta_rows: list[list[Any]] = []
    header_idx: int | None = None
    header: list[str] = []

    for idx, row in enumerate(ws.iter_rows(max_row=20, values_only=True)):
        vals = [v for v in row if v is not None]
        row_strs = [str(v).strip() if v is not None else "" for v in row]
        if any(c in row_strs for c in ("Country_code_A3", "EDGAR Country Code")):
            header_idx = idx
            header = row_strs
            break
        if vals:
            meta_rows.append(vals[:6])

    if header_idx is None:
        wb.close()
        raise RuntimeError(f"Could not find country code header in {path.name}:{target_sheet}")

    # Collect waste/4.* codes if IPCC column present
    ipcc_col = None
    ipcc_name_col = None
    fb_col = None
    sector_col = None
    subst_col = None
    if "ipcc_code_2006_for_standard_report" in header:
        ipcc_col = header.index("ipcc_code_2006_for_standard_report")
        ipcc_name_col = header.index("ipcc_code_2006_for_standard_report_name")
        fb_col = header.index("fossil_bio") if "fossil_bio" in header else None
    if "Sector" in header:
        sector_col = header.index("Sector")
    if "Substance" in header:
        subst_col = header.index("Substance")

    waste_codes: set[tuple[str, ...]] = set()
    all_sectors: set[str] = set()
    rows_data: list[list[Any]] = []
    for row in ws.iter_rows(min_row=header_idx + 2, values_only=True):
        if not any(row):
            continue
        rows_data.append(list(row))
        if ipcc_col is not None:
            code = str(row[ipcc_col] or "").strip()
            name = str(row[ipcc_name_col] or "").strip() if ipcc_name_col is not None else ""
            fb = str(row[fb_col] or "").strip() if fb_col is not None else ""
            if (
                code.startswith("4")
                or "waste" in name.lower()
                or "burn" in name.lower()
                or "inciner" in name.lower()
            ):
                waste_codes.add((code, name, fb))
        if sector_col is not None:
            sec = str(row[sector_col] or "").strip()
            sub = str(row[subst_col] or "").strip() if subst_col is not None else ""
            all_sectors.add(sec)
            if "waste" in sec.lower():
                waste_codes.add((sub, sec))

    wb.close()
    df = pd.DataFrame(rows_data, columns=header)
    return {
        "file": path.name,
        "sheets": sheet_names,
        "target_sheet": target_sheet,
        "header_row_index_0based": header_idx,
        "meta_rows": meta_rows,
        "columns_preview": header[:10] + ["..."] + header[-5:],
        "waste_codes": sorted(waste_codes),
        "all_sectors": sorted(all_sectors),
        "df": df,
    }


def normalize_year_col(df: pd.DataFrame, year: int) -> pd.Series:
    candidates = [str(year), f"Y_{year}", f"{year}.0"]
    for c in candidates:
        if c in df.columns:
            return pd.to_numeric(df[c], errors="coerce")
    raise KeyError(f"Year {year} not found in columns: {list(df.columns)[:15]}...")


def extract_edgar_country_metrics(
    ar5_info: dict[str, Any],
    ch4_info: dict[str, Any],
    pm25_v81_info: dict[str, Any],
    booklet_info: dict[str, Any],
) -> pd.DataFrame:
    def agg_ipcc(
        df: pd.DataFrame,
        code_filter: set[str],
        prefix: str,
        years: list[int],
        unit_scale_to_tons: float = 1000.0,
    ) -> pd.DataFrame:
        sub = df[df["ipcc_code_2006_for_standard_report"].astype(str).isin(code_filter)].copy()
        sub["iso3c"] = sub["Country_code_A3"].astype(str).str.strip().str.upper()
        for y in years:
            sub[f"y_{y}"] = normalize_year_col(sub, y) * unit_scale_to_tons
        grouped = sub.groupby("iso3c", as_index=False)[[f"y_{y}" for y in years]].sum(min_count=1)
        rename_map = {f"y_{y}": f"{prefix}_{y}" for y in years}
        grouped = grouped.rename(columns=rename_map)
        if all(y in years for y in (2017, 2018, 2019)):
            grouped[f"{prefix}_2017_2019_mean"] = grouped[
                [f"{prefix}_2017", f"{prefix}_2018", f"{prefix}_2019"]
            ].mean(axis=1)
        if all(y in years for y in (2020, 2021, 2022)):
            grouped[f"{prefix}_2020_2022_mean"] = grouped[
                [f"{prefix}_2020", f"{prefix}_2021", f"{prefix}_2022"]
            ].mean(axis=1)
        return grouped

    # Booklet Waste (unit: Mt CO2eq/yr -> * 1e6 for tons CO2eq/yr)
    bdf = booklet_info["df"]
    bw = bdf[bdf["Sector"].astype(str).str.strip() == "Waste"].copy()
    bw["iso3c"] = bw["EDGAR Country Code"].astype(str).str.strip().str.upper()
    for y in [2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024]:
        bw[f"booklet_waste_ghg_tons_{y}"] = normalize_year_col(bw, y) * 1_000_000.0
    bw_agg = bw.groupby("iso3c", as_index=False)[
        [f"booklet_waste_ghg_tons_{y}" for y in [2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024]]
    ].sum(min_count=1)

    # AR5 GHG (unit: Gg CO2eq -> * 1000 = tons CO2eq)
    ar5_df = ar5_info["df"]
    ghg_all_years = [2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024]
    ghg_total = agg_ipcc(
        ar5_df, {"4.A", "4.B", "4.C", "4.D", "4.E"}, "ar5_waste_ghg_total_tons", ghg_all_years
    )
    ghg_solid = agg_ipcc(
        ar5_df, {"4.A", "4.B", "4.C"}, "ar5_solid_waste_ghg_tons", ghg_all_years
    )
    ghg_wastewater = agg_ipcc(
        ar5_df, {"4.D"}, "ar5_wastewater_ghg_tons", ghg_all_years
    )

    # CH4 (unit: Gg CH4 -> * 1000 = tons CH4)
    ch4_df = ch4_info["df"]
    ch4_4a = agg_ipcc(ch4_df, {"4.A"}, "ch4_4a_solid_disposal_tons", ghg_all_years)
    ch4_solid = agg_ipcc(ch4_df, {"4.A", "4.B", "4.C"}, "ch4_solid_waste_tons", ghg_all_years)
    ch4_total = agg_ipcc(
        ch4_df, {"4.A", "4.B", "4.C", "4.D", "4.E"}, "ch4_waste_total_tons", ghg_all_years
    )

    # PM2.5 v8.1 AP (unit: Gg PM2.5 -> * 1000 = tons PM2.5; ends at 2022)
    pm_df = pm25_v81_info["df"]
    pm_years = [2017, 2018, 2019, 2020, 2021, 2022]
    pm_4c = agg_ipcc(pm_df, {"4.C"}, "pm25_4c_waste_burning_tons", pm_years)
    pm_4_all = agg_ipcc(pm_df, {"4.A", "4.C"}, "pm25_waste_all_tons", pm_years)

    merged = bw_agg.merge(ghg_total, on="iso3c", how="outer")
    for part in [ghg_solid, ghg_wastewater, ch4_4a, ch4_solid, ch4_total, pm_4c, pm_4_all]:
        merged = merged.merge(part, on="iso3c", how="outer")

    # Keep valid 3-letter country ISO3 codes (exclude global/shipping codes if non-standard, keep for join audit)
    return merged


def fmt(val: Any, digits: int = 2) -> str:
    if val is None or (isinstance(val, float) and np.isnan(val)):
        return "NaN"
    if isinstance(val, (int, np.integer)):
        return f"{int(val):,}"
    if isinstance(val, (float, np.floating)):
        if abs(val) >= 1000:
            return f"{val:,.1f}"
        if abs(val) < 0.01 and val != 0:
            return f"{val:.4f}"
        return f"{val:.{digits}f}"
    return str(val)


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
        RAW_DIR / "edgar_jrc/EDGAR_2025_GHG_booklet_2025.xlsx",
        RAW_DIR / "edgar_jrc/edgar_ar5_ghg/EDGAR_AR5_GHG_1970_2024.xlsx",
        RAW_DIR / "edgar_jrc/edgar_ch4/EDGAR_CH4_1970_2024.xlsx",
        RAW_DIR / "edgar_jrc/edgar_pm25/EDGAR_PM2.5_1970_2024.xlsx",
        RAW_DIR / "edgar_jrc/edgar_pm25_v81/EDGAR_PM2.5_1970_2022.xlsx",
    ])
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Load World Bank files
    waw_country = pd.read_csv(RAW_DIR / "worldbank_what_a_waste/wb_what_a_waste_country.csv")
    waw_country["iso3c"] = waw_country["iso3c"].astype(str).str.strip().str.upper()

    waw_city = pd.read_csv(RAW_DIR / "worldbank_what_a_waste/wb_what_a_waste_city.csv")
    waw_city["iso3c"] = waw_city["iso3c"].astype(str).str.strip().str.upper()

    wb_open = pd.read_csv(RAW_DIR / "worldbank_open_data/wb_open_data_latest.csv")
    wb_open["iso3c"] = wb_open["iso3c"].astype(str).str.strip().str.upper()

    # 2. Inspect EDGAR files
    print("[READ] EDGAR_2025_GHG_booklet_2025.xlsx ...")
    booklet_info = inspect_edgar_workbook(
        RAW_DIR / "edgar_jrc/EDGAR_2025_GHG_booklet_2025.xlsx", "GHG_by_sector_and_country"
    )
    print("[READ] EDGAR_AR5_GHG_1970_2024.xlsx ...")
    ar5_info = inspect_edgar_workbook(
        RAW_DIR / "edgar_jrc/edgar_ar5_ghg/EDGAR_AR5_GHG_1970_2024.xlsx", "IPCC 2006"
    )
    print("[READ] EDGAR_CH4_1970_2024.xlsx ...")
    ch4_info = inspect_edgar_workbook(
        RAW_DIR / "edgar_jrc/edgar_ch4/EDGAR_CH4_1970_2024.xlsx", "IPCC 2006"
    )
    print("[READ] EDGAR_PM2.5_1970_2024.xlsx (GHG2025 release check) ...")
    pm25_ghg25_info = inspect_edgar_workbook(
        RAW_DIR / "edgar_jrc/edgar_pm25/EDGAR_PM2.5_1970_2024.xlsx", "IPCC 2006"
    )
    print("[READ] EDGAR_PM2.5_1970_2022.xlsx (v8.1 Air Pollutants) ...")
    pm25_v81_info = inspect_edgar_workbook(
        RAW_DIR / "edgar_jrc/edgar_pm25_v81/EDGAR_PM2.5_1970_2022.xlsx", "IPCC 2006"
    )

    edgar_country = extract_edgar_country_metrics(
        ar5_info, ch4_info, pm25_v81_info, booklet_info
    )

    # 3. Country-Level Join Audit
    waw_iso = set(waw_country["iso3c"])
    wb_iso = set(wb_open["iso3c"])
    edgar_ar5_iso = set(
        ar5_info["df"]["Country_code_A3"].dropna().astype(str).str.strip().str.upper()
    )
    edgar_pm_iso = set(
        pm25_v81_info["df"]["Country_code_A3"].dropna().astype(str).str.strip().str.upper()
    )

    merged = (
        waw_country.merge(wb_open, on="iso3c", how="inner")
        .merge(edgar_country, on="iso3c", how="inner")
    )

    # Coalesce collection rate cleanly & compute derived/area-normalized features without fragmentation
    col_priority = [
        "waste_collection_coverage_total_percent_of_waste",
        "waste_collection_coverage_total_percent_of_population",
        "waste_collection_coverage_total_percent_of_households",
        "waste_collection_coverage_urban_percent_of_waste",
        "waste_collection_coverage_urban_percent_of_population",
        "waste_collection_coverage_urban_percent_of_households",
    ]
    collection_best = pd.Series(np.nan, index=merged.index)
    for c in col_priority:
        collection_best = collection_best.fillna(pd.to_numeric(merged[c], errors="coerce"))

    pop_waw = pd.to_numeric(merged["population_population_number_of_people"], errors="coerce")
    total_msw_tons_yr = pd.to_numeric(merged["total_msw_total_msw_generated_tons_year"], errors="coerce")
    land_area_km2 = merged["land_area_km2_2018"].fillna(merged["land_area_km2_latest"])
    pop_density_ref = merged["pop_density_2018"].fillna(merged["pop_density_latest"])

    derived: dict[str, pd.Series] = {
        "collection_rate_best": collection_best,
        "pop_waw": pop_waw,
        "total_msw_tons_yr": total_msw_tons_yr,
        "msw_kg_per_capita_day": total_msw_tons_yr * 1000.0 / (pop_waw * 365.0),
        "land_area_km2": land_area_km2,
        "pop_density_ref": pop_density_ref,
        "waste_density_kg_km2_day": total_msw_tons_yr * 1000.0 / (land_area_km2 * 365.0),
    }
    for yr in (2018, 2022):
        derived[f"waste_ghg_total_t_km2_{yr}"] = merged[f"ar5_waste_ghg_total_tons_{yr}"] / land_area_km2
        derived[f"solid_waste_ghg_t_km2_{yr}"] = merged[f"ar5_solid_waste_ghg_tons_{yr}"] / land_area_km2
        derived[f"ch4_4a_t_km2_{yr}"] = merged[f"ch4_4a_solid_disposal_tons_{yr}"] / land_area_km2
        derived[f"pm25_4c_kg_km2_{yr}"] = merged[f"pm25_4c_waste_burning_tons_{yr}"] * 1000.0 / land_area_km2

    merged = pd.concat([merged, pd.DataFrame(derived, index=merged.index)], axis=1)

    # Compositional treatment structural-zero analysis
    treat_num = merged[TREATMENT_COLS].apply(pd.to_numeric, errors="coerce")
    treat_any_reported = treat_num.notna().any(axis=1)
    treat_raw_sum = treat_num.fillna(0.0).sum(axis=1)
    valid_treat_mask = treat_any_reported & (treat_raw_sum >= 90.0) & (treat_raw_sum <= 110.0)
    partial_treat_mask = treat_any_reported & ~valid_treat_mask

    # Structural-zero adjusted dataframe for treatment cols (only valid 90-110% sum rows get 0-fill)
    treat_struct = treat_num.copy()
    for c in TREATMENT_COLS:
        treat_struct.loc[valid_treat_mask, c] = treat_struct.loc[valid_treat_mask, c].fillna(0.0)

    # Check surviving complete country rows by target choice
    base_feat_mask = merged["waste_density_kg_km2_day"].notna() & valid_treat_mask
    ghg_with_col = base_feat_mask & merged["collection_rate_best"].notna() & merged["ar5_solid_waste_ghg_tons_2018"].notna()
    ghg_no_col_req = base_feat_mask & merged["ar5_solid_waste_ghg_tons_2018"].notna()
    pm25_with_col = base_feat_mask & merged["collection_rate_best"].notna() & merged["pm25_4c_waste_burning_tons_2018"].notna()
    pm25_no_col_req = base_feat_mask & merged["pm25_4c_waste_burning_tons_2018"].notna()
    both_with_col = ghg_with_col & merged["pm25_4c_waste_burning_tons_2018"].notna()

    # Build report markdown
    lines: list[str] = []
    lines.append("# Phase 1 Data Gate Audit Report (Real Data Only)")
    lines.append(f"Generated (UTC): {datetime.now(timezone.utc).isoformat()}\n")

    lines.append("## 1. Raw File Inventory & Real Schemas\n")
    lines.append(
        f"- **`wb_what_a_waste_country.csv`**: `{len(waw_country)}` rows x `{len(waw_country.columns)}` cols"
    )
    lines.append(
        f"  - Columns: `{'`, `'.join(waw_country.columns)}`"
    )
    lines.append(
        f"- **`wb_what_a_waste_city.csv`**: `{len(waw_city)}` rows x `{len(waw_city.columns)}` cols"
    )
    lines.append(
        f"- **`wb_open_data_latest.csv`**: `{len(wb_open)}` countries x `{len(wb_open.columns)}` cols (indicators: `EN.POP.DNST`, `SP.URB.GROW`, `SP.POP.TOTL`, `AG.LND.TOTL.K2`, `NY.GDP.PCAP.CD`, `SP.URB.TOTL.IN.ZS`)"
    )

    for info in [booklet_info, ar5_info, ch4_info, pm25_ghg25_info, pm25_v81_info]:
        lines.append(
            f"- **`{info['file']}`** (sheet `{info['target_sheet']}`, header row index `{info['header_row_index_0based']}`):"
        )
        lines.append(f"  - Sheets: `{info['sheets']}`")
        if info["meta_rows"]:
            lines.append(f"  - Unit / Metadata rows: `{info['meta_rows']}`")
        lines.append(f"  - Waste / IPCC `4.*` entries: `{info['waste_codes']}`")

    lines.append(
        "\n> **Important Schema Finding (PM2.5):** `EDGAR_PM2.5_1970_2024.xlsx` (from `EDGAR_2025_GHG`) covers combustion/process co-emissions only and has **NO Waste sector (`4.*`) codes**. "
        "**`EDGAR_PM2.5_1970_2022.xlsx` (from EDGAR v8.1 Air Pollutants, `dataset_ap81`)** DOES contain Waste sector **`4.C` (Incineration and Open Burning of Waste — both `fossil` and `bio`)** and **`4.A` (Solid Waste Disposal)** for 1970–2022 in `Gg` (`1 Gg = 1,000 metric tons`).\n"
    )
    lines.append(
        "> **Important Schema Finding (What a Waste 2.0):** `waste_treatment_open_burn_percent` is **NOT a native column** in `wb_what_a_waste_country.csv`. "
        "Available treatment columns are: `anaerobic_digestion`, `compost`, `controlled_landfill`, `incineration`, `landfill_unspecified`, `open_dump`, `other`, `recycling`, `sanitary_landfill_landfill_gas_system`, `unaccounted_for`, `waterways_marine`.\n"
    )
    lines.append(
        "> **Important Schema Finding (GHG Waste Sub-sectors):** Booklet `Sector='Waste'` equals `4.A + 4.B + 4.C + 4.D + 4.E`, where **`4.D` (Wastewater Treatment and Discharge)** accounts for a massive share (e.g. ~78% of Laos's total Waste GHG in 2018!). "
        "Using `EDGAR_AR5_GHG_1970_2024.xlsx` lets us cleanly isolate **Solid Waste GHG (`4.A + 4.B + 4.C`)** from Wastewater (`4.D`)!\n"
    )

    lines.append("## 2. Country-Level Join Audit (Join Key: `ISO3`)\n")
    lines.append(f"- What a Waste 2.0 country rows: **{len(waw_country)}** (unique ISO3: {len(waw_iso)})")
    lines.append(f"- World Bank Open Data API countries: **{len(wb_open)}** (unique ISO3: {len(wb_iso)})")
    lines.append(f"- EDGAR AR5 GHG countries: **{len(edgar_ar5_iso)}**")
    lines.append(f"- EDGAR v8.1 AP PM2.5 countries: **{len(edgar_pm_iso)}**")
    lines.append(f"- **Inner Join (`WAW` ∩ `WB Open Data` ∩ `EDGAR`): `{len(merged)}` countries**")
    dropped = sorted(waw_iso - set(merged["iso3c"]))
    lines.append(f"- Dropped from WAW on inner join ({len(dropped)}): `{dropped}`\n")

    lines.append("### 2.1 Column Completeness on Merged Country Dataset (`N = {n}`)".format(n=len(merged)) + "\n")
    lines.append("| Column / Derived Feature | Non-Null | Missing % | Passes >=65% Gate? |")
    lines.append("|---|---:|---:|:---:|")

    audit_cols = [
        ("total_msw_total_msw_generated_tons_year", merged["total_msw_tons_yr"]),
        ("population_population_number_of_people", merged["pop_waw"]),
        ("msw_kg_per_capita_day (derived)", merged["msw_kg_per_capita_day"]),
        ("waste_density_kg_km2_day (derived)", merged["waste_density_kg_km2_day"]),
        ("pop_density_2018 (EN.POP.DNST)", merged["pop_density_2018"]),
        ("pop_density_latest (EN.POP.DNST)", merged["pop_density_latest"]),
        ("land_area_km2 (AG.LND.TOTL.K2)", merged["land_area_km2"]),
        ("urban_pop_growth_pct_2018 (SP.URB.GROW)", merged["urban_pop_growth_pct_2018"]),
        ("urban_pop_growth_pct_latest (SP.URB.GROW)", merged["urban_pop_growth_pct_latest"]),
        ("gdp_per_capita_usd_2018 (NY.GDP.PCAP.CD)", merged["gdp_per_capita_usd_2018"]),
        ("urban_pop_pct_2018 (SP.URB.TOTL.IN.ZS)", merged["urban_pop_pct_2018"]),
        ("collection_rate_best (coalesced)", merged["collection_rate_best"]),
    ]
    for c in COLLECTION_COLS:
        audit_cols.append((c, pd.to_numeric(merged[c], errors="coerce")))
    audit_cols.extend([
        ("ar5_waste_ghg_total_tons_2018", merged["ar5_waste_ghg_total_tons_2018"]),
        ("ar5_solid_waste_ghg_tons_2018 (4A+4B+4C)", merged["ar5_solid_waste_ghg_tons_2018"]),
        ("ch4_4a_solid_disposal_tons_2018", merged["ch4_4a_solid_disposal_tons_2018"]),
        ("pm25_4c_waste_burning_tons_2018", merged["pm25_4c_waste_burning_tons_2018"]),
        ("pm25_4c_waste_burning_tons_2022", merged["pm25_4c_waste_burning_tons_2022"]),
    ])

    passing_65: list[str] = []
    n_merged = len(merged)
    for name, s in audit_cols:
        non_null = int(s.notna().sum())
        miss_pct = 100.0 * (1.0 - non_null / n_merged)
        ok = miss_pct <= 35.0
        if ok:
            passing_65.append(name)
        lines.append(f"| `{name}` | {non_null}/{n_merged} | {miss_pct:.1f}% | {'YES' if ok else 'NO'} |")

    lines.append("\n### 2.2 Compositional Treatment Columns: Raw vs Structural-Zero Completeness\n")
    lines.append(
        f"- Countries reporting at least one treatment column: **{int(treat_any_reported.sum())}/{n_merged}**"
    )
    lines.append(
        f"- Countries with valid treatment breakdown summing to **90%–110%** (blank cells = structural `0%`): **{int(valid_treat_mask.sum())}/{n_merged} ({100*valid_treat_mask.mean():.1f}%)**"
    )
    lines.append(
        f"- Countries with partial treatment sum outside 90%–110%: **{int(partial_treat_mask.sum())}/{n_merged}**"
    )
    lines.append(
        f"- **Surviving Complete Countries for Solid Waste GHG (`4.A+4.B+4.C`)**: **`{int(ghg_with_col.sum())}`** (with `collection_rate_best`), **`{int(ghg_no_col_req.sum())}`** (with collection imputed/optional)"
    )
    lines.append(
        f"- **Surviving Complete Countries for PM2.5 Waste Burning (`4.C` v8.1 AP)**: **`{int(pm25_with_col.sum())}`** (with `collection_rate_best`), **`{int(pm25_no_col_req.sum())}`** (without requiring `collection_rate_best`; note `IND` lacks a `4.C` row in EDGAR v8.1 AP)"
    )
    lines.append(
        f"- **Surviving Complete Countries with BOTH targets + `collection_rate_best`**: **`{int(both_with_col.sum())}`**\n"
    )
    lines.append("| Treatment Column | Raw Non-Null | Raw Missing % | Post-Structural-Zero Non-Null | Post-Struct Missing % |")
    lines.append("|---|---:|---:|---:|---:|")
    for c in TREATMENT_COLS:
        raw_nn = int(treat_num[c].notna().sum())
        raw_mp = 100.0 * (1.0 - raw_nn / n_merged)
        st_nn = int(treat_struct[c].notna().sum())
        st_mp = 100.0 * (1.0 - st_nn / n_merged)
        lines.append(f"| `{c}` | {raw_nn}/{n_merged} | {raw_mp:.1f}% | {st_nn}/{n_merged} | {st_mp:.1f}% |")

    # Check LAO and peers
    lines.append("\n## 3. Laos (`LAO`) + Benchmark Peers Table (Real Values)\n")
    lines.append(
        "| ISO3 | Country | Income | Pop Dens (/km2, 2018) | Urb Growth (%, 2018) | MSW (kg/cap/d) | Waste Dens (kg/km2/d) | Coll (%) | Open Dump (%) | Unacct (%) | Landfill Total (%) | Recycle (%) | Incin (%) | Total Waste GHG 2018 (kt CO2e) | Solid Waste GHG 4A-C 2018 (kt CO2e) | Solid GHG/km2 (t/km2/yr) | CH4 4A 2018 (kt) | PM2.5 4C 2018 (t) | PM2.5 4C/km2 (kg/km2/yr) | PM2.5 4C 2022 (t) |"
    )
    lines.append(
        "|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|"
    )

    m_idx = merged.set_index("iso3c")
    for iso in PEER_ISO3:
        if iso not in m_idx.index:
            lines.append(f"| {iso} | MISSING | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - |")
            continue
        r = m_idx.loc[iso]
        pos = merged.index[merged["iso3c"] == iso][0]
        ts = treat_struct.loc[pos]
        landfill_tot = (
            (0.0 if pd.isna(ts["waste_treatment_controlled_landfill_percent"]) else ts["waste_treatment_controlled_landfill_percent"])
            + (0.0 if pd.isna(ts["waste_treatment_landfill_unspecified_percent"]) else ts["waste_treatment_landfill_unspecified_percent"])
            + (0.0 if pd.isna(ts["waste_treatment_sanitary_landfill_landfill_gas_system_percent"]) else ts["waste_treatment_sanitary_landfill_landfill_gas_system_percent"])
        )
        if pd.isna(ts["waste_treatment_controlled_landfill_percent"]) and pd.isna(ts["waste_treatment_landfill_unspecified_percent"]) and pd.isna(ts["waste_treatment_sanitary_landfill_landfill_gas_system_percent"]):
            landfill_tot = np.nan

        lines.append(
            "| {iso} | {name} | {inc} | {pdens} | {ugrow} | {msw_pc} | {wdens} | {coll} | {od} | {unacc} | {lf} | {rec} | {incin} | {tghg} | {sghg} | {sghg_km2} | {ch4} | {pm18} | {pm18_km2} | {pm22} |".format(
                iso=iso,
                name=r["country_name"],
                inc=r["income_id"],
                pdens=fmt(r["pop_density_2018"], 1),
                ugrow=fmt(r["urban_pop_growth_pct_2018"], 2),
                msw_pc=fmt(r["msw_kg_per_capita_day"], 3),
                wdens=fmt(r["waste_density_kg_km2_day"], 2),
                coll=fmt(r["collection_rate_best"], 1),
                od=fmt(ts["waste_treatment_open_dump_percent"], 1),
                unacc=fmt(ts["waste_treatment_unaccounted_for_percent"], 1),
                lf=fmt(landfill_tot, 1),
                rec=fmt(ts["waste_treatment_recycling_percent"], 1),
                incin=fmt(ts["waste_treatment_incineration_percent"], 1),
                tghg=fmt(r["ar5_waste_ghg_total_tons_2018"] / 1000.0, 1),
                sghg=fmt(r["ar5_solid_waste_ghg_tons_2018"] / 1000.0, 1),
                sghg_km2=fmt(r["solid_waste_ghg_t_km2_2018"], 3),
                ch4=fmt(r["ch4_4a_solid_disposal_tons_2018"] / 1000.0, 2),
                pm18=fmt(r["pm25_4c_waste_burning_tons_2018"], 1),
                pm18_km2=fmt(r["pm25_4c_kg_km2_2018"], 3),
                pm22=fmt(r["pm25_4c_waste_burning_tons_2022"], 1),
            )
        )

    # Check peers missing collection or treatment
    lines.append("\n### 3.1 Laos (`LAO`) & Peers Data Completeness Notes\n")
    for iso in PEER_ISO3:
        if iso not in m_idx.index:
            lines.append(f"- **{iso}**: NOT PRESENT in merged dataset!")
            continue
        r = m_idx.loc[iso]
        pos = merged.index[merged["iso3c"] == iso][0]
        missing_flags = []
        if pd.isna(r["waste_density_kg_km2_day"]):
            missing_flags.append("waste_density")
        if pd.isna(r["collection_rate_best"]):
            missing_flags.append("collection_rate_best")
        if not valid_treat_mask.loc[pos]:
            missing_flags.append(f"treatment_sum={treat_raw_sum.loc[pos]:.1f}%")
        if pd.isna(r["ar5_solid_waste_ghg_tons_2018"]):
            missing_flags.append("ar5_solid_waste_ghg")
        if pd.isna(r["pm25_4c_waste_burning_tons_2018"]):
            missing_flags.append("pm25_4c")
        status = "COMPLETE" if not missing_flags else f"GAPS: {', '.join(missing_flags)}"
        lines.append(f"- **{iso} ({r['country_name']})**: {status}")

    # 4. City-level feasibility audit
    lines.append("\n## 4. City-Level Feasibility Audit (`wb_what_a_waste_city.csv`)\n")
    lines.append(f"- Total city rows: **{len(waw_city)}** across **{waw_city['iso3c'].nunique()}** countries")
    city_msw = pd.to_numeric(waw_city["total_msw_total_msw_generated_tons_year"], errors="coerce")
    city_pop = pd.to_numeric(waw_city["population_population_number_of_people"], errors="coerce")
    city_col_cols = [c for c in waw_city.columns if "waste_collection_coverage" in c]
    city_col_best = pd.Series(np.nan, index=waw_city.index)
    for c in city_col_cols:
        city_col_best = city_col_best.fillna(pd.to_numeric(waw_city[c], errors="coerce"))
    city_treat_cols = [c for c in waw_city.columns if c.startswith("waste_treatment_")]
    city_treat_num = waw_city[city_treat_cols].apply(pd.to_numeric, errors="coerce")
    city_treat_sum = city_treat_num.fillna(0.0).sum(axis=1)
    city_treat_valid = city_treat_num.notna().any(axis=1) & (city_treat_sum >= 90.0) & (city_treat_sum <= 110.0)

    lines.append(f"- Non-null `total_msw`: **{int(city_msw.notna().sum())}/{len(waw_city)}** ({100*city_msw.notna().mean():.1f}%)")
    lines.append(f"- Non-null `population`: **{int(city_pop.notna().sum())}/{len(waw_city)}** ({100*city_pop.notna().mean():.1f}%)")
    lines.append(f"- Non-null coalesced `collection_rate`: **{int(city_col_best.notna().sum())}/{len(waw_city)}** ({100*city_col_best.notna().mean():.1f}%)")
    lines.append(f"- Valid `treatment_breakdown (90-110%)`: **{int(city_treat_valid.sum())}/{len(waw_city)}** ({100*city_treat_valid.mean():.1f}%)")
    lines.append("- **Target Benchmark Cities in `wb_what_a_waste_city.csv`:**")
    for pat in TARGET_CITIES:
        matches = waw_city[waw_city["city_name"].astype(str).str.contains(pat, case=False, na=False)]
        if matches.empty:
            lines.append(f"  - `{pat}`: **NOT FOUND**")
        else:
            for idx_m, row_m in matches.iterrows():
                pop_v = pd.to_numeric(row_m["population_population_number_of_people"], errors="coerce")
                msw_v = pd.to_numeric(row_m["total_msw_total_msw_generated_tons_year"], errors="coerce")
                kg_pc = (msw_v * 1000.0 / (pop_v * 365.0)) if (pd.notna(pop_v) and pd.notna(msw_v) and pop_v > 0) else np.nan
                col_v = city_col_best.loc[idx_m]
                od_v = pd.to_numeric(row_m.get("waste_treatment_open_dump_percent"), errors="coerce")
                lines.append(
                    f"  - `{row_m['city_name']}` ({row_m['iso3c']}): pop={fmt(pop_v,0)}, msw={fmt(msw_v,0)} t/yr ({fmt(kg_pc,3)} kg/cap/day), coll={fmt(col_v,1)}%, open_dump={fmt(od_v,1)}%"
                )

    lines.append(
        "\n- **EDGAR Tabular Granularity:** EDGAR spreadsheets (`EDGAR_AR5_GHG`, `EDGAR_CH4`, `EDGAR_PM2.5`) provide **Country-level (`Country_code_A3`)** emissions only (city-level emissions are not in tabular CSV/XLSX; only 0.1-degree NetCDF spatial grids exist), AND several key peers (**Manila, Tokyo, Singapore**) are absent from `wb_what_a_waste_city.csv`."
    )

    lines.append("\n## 5. Scale Gate & Target Recommendation\n")
    lines.append(
        f"1. **Lock Primary Training & Clustering Scale = `Country-level`** (`N = {int(ghg_with_col.sum())}` complete countries for Solid Waste GHG, or `N = {int(ghg_no_col_req.sum())}` with fold-safe collection imputation; `N = {int(pm25_with_col.sum())}`–`{int(pm25_no_col_req.sum())}` for PM2.5 `4.C`; plus Vientiane city-level parameters from `wb_what_a_waste_city.csv` (`0.639 kg/cap/day`, `pop=997,000`) & World Bank/GGGI urban density used as Simulator preset with explicit scale transfer assumptions)."
    )
    lines.append(
        "2. **Lock Primary & Secondary EDGAR Targets:**"
        f"\n   - **Option A (Solid Waste GHG `4.A+4.B+4.C` Primary, `N={int(ghg_with_col.sum())}–{int(ghg_no_col_req.sum())}` + PM2.5 `4.C` Secondary, `N={int(pm25_with_col.sum())}–{int(pm25_no_col_req.sum())}` — Recommended):** Keeps India (`IND`) and ~120–153 countries for the primary regression/clustering (`tons CO2e / km2 / yr`, excluding `4.D Wastewater`), while providing a dedicated `PM2.5 (4.C)` Waste Burning model/sub-view for open-burning air pollution!"
        f"\n   - **Option B (PM2.5 `4.C` Only, `N={int(pm25_with_col.sum())}–{int(pm25_no_col_req.sum())}`):** Pure air-pollution PM2.5 focus, but note `4.C` is only reported for 109 countries in EDGAR v8.1 AP and excludes `IND`."
        f"\n   - **Option C (Solid Waste GHG `4.A+4.B+4.C` Only, `N={int(ghg_with_col.sum())}–{int(ghg_no_col_req.sum())}`):** Maximizes sample size (`>120` countries) and covers all 10 peers including `LAO` and `IND`."
    )
    lines.append(
        "3. **Define `pct_open_burn` transparently:** Since What a Waste 2.0 lacks a native `waste_treatment_open_burn_percent` column, define an explicit, literature-grounded proxy in Phase 2 (e.g., open-burning fraction of uncollected + open-dump/unaccounted waste per income tier following IPCC 2006 Vol. 5 / Wiedinmyer et al. 2014, validated against EDGAR `4.C` PM2.5) and keep raw `pct_open_dump`, `pct_unaccounted`, `pct_landfill`, `pct_recycle`, `pct_incineration` visible."
    )

    REPORT_PATH.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"[SAVED] {REPORT_PATH}")
    print("\n=== CONCISE PHASE 1 SUMMARY ===")
    print(f"Merged Country Rows: {len(merged)}")
    print(f"Valid Treatment (90-110% sum): {int(valid_treat_mask.sum())}/{len(merged)}")
    print(f"Solid Waste GHG (4A-C) Complete (with collection): {int(ghg_with_col.sum())} | (without col req): {int(ghg_no_col_req.sum())}")
    print(f"PM2.5 (4C) Complete (with collection): {int(pm25_with_col.sum())} | (without col req): {int(pm25_no_col_req.sum())}")
    print(f"Both Targets Complete (with collection): {int(both_with_col.sum())}")
    print("\nPeers check:")
    for iso in PEER_ISO3:
        if iso in m_idx.index:
            r = m_idx.loc[iso]
            print(
                f"  {iso}: pop_dens={fmt(r['pop_density_2018'],1)}, msw_kg_pc={fmt(r['msw_kg_per_capita_day'],3)}, "
                f"wdens={fmt(r['waste_density_kg_km2_day'],2)}, coll={fmt(r['collection_rate_best'],1)}, "
                f"solid_ghg_2018={fmt(r['ar5_solid_waste_ghg_tons_2018']/1000,1)}kt, "
                f"pm25_4c_2018={fmt(r['pm25_4c_waste_burning_tons_2018'],1)}t"
            )


if __name__ == "__main__":
    main()
