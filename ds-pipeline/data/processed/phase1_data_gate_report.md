# Phase 1 Data Gate Audit Report (Real Data Only)
Generated (UTC): 2026-11-26T17:15:36.838631+00:00

## 1. Raw File Inventory & Real Schemas

- **`wb_what_a_waste_country.csv`**: `217` rows x `51` cols
  - Columns: `iso3c`, `region_id`, `country_name`, `income_id`, `gdp`, `composition_food_organic_waste_percent`, `composition_glass_percent`, `composition_metal_percent`, `composition_other_percent`, `composition_paper_cardboard_percent`, `composition_plastic_percent`, `composition_rubber_leather_percent`, `composition_wood_percent`, `composition_yard_garden_green_waste_percent`, `other_information_information_system_for_solid_waste_management`, `other_information_national_agency_to_enforce_solid_waste_laws_and_regulations`, `other_information_national_law_governing_solid_waste_management_in_the_country`, `other_information_ppp_rules_and_regulations`, `other_information_summary_of_key_solid_waste_information_made_available_to_the_public`, `population_population_number_of_people`, `special_waste_agricultural_waste_tons_year`, `special_waste_construction_and_demolition_waste_tons_year`, `special_waste_e_waste_tons_year`, `special_waste_hazardous_waste_tons_year`, `special_waste_industrial_waste_tons_year`, `special_waste_medical_waste_tons_year`, `total_msw_total_msw_generated_tons_year`, `waste_collection_coverage_rural_percent_of_geographic_area`, `waste_collection_coverage_rural_percent_of_households`, `waste_collection_coverage_rural_percent_of_population`, `waste_collection_coverage_rural_percent_of_waste`, `waste_collection_coverage_total_percent_of_geographic_area`, `waste_collection_coverage_total_percent_of_households`, `waste_collection_coverage_total_percent_of_population`, `waste_collection_coverage_total_percent_of_waste`, `waste_collection_coverage_urban_percent_of_geographic_area`, `waste_collection_coverage_urban_percent_of_households`, `waste_collection_coverage_urban_percent_of_population`, `waste_collection_coverage_urban_percent_of_waste`, `waste_treatment_anaerobic_digestion_percent`, `waste_treatment_compost_percent`, `waste_treatment_controlled_landfill_percent`, `waste_treatment_incineration_percent`, `waste_treatment_landfill_unspecified_percent`, `waste_treatment_open_dump_percent`, `waste_treatment_other_percent`, `waste_treatment_recycling_percent`, `waste_treatment_sanitary_landfill_landfill_gas_system_percent`, `waste_treatment_unaccounted_for_percent`, `waste_treatment_waterways_marine_percent`, `where_where_is_this_data_measured`
- **`wb_what_a_waste_city.csv`**: `367` rows x `113` cols
- **`wb_open_data_latest.csv`**: `217` countries x `26` cols (indicators: `EN.POP.DNST`, `SP.URB.GROW`, `SP.POP.TOTL`, `AG.LND.TOTL.K2`, `NY.GDP.PCAP.CD`, `SP.URB.TOTL.IN.ZS`)
- **`EDGAR_2025_GHG_booklet_2025.xlsx`** (sheet `GHG_by_sector_and_country`, header row index `0`):
  - Sheets: `['info', 'Citations and references', 'GHG_totals_by_country', 'GHG_by_sector_and_country', 'GHG_per_GDP_by_country', 'GHG_per_capita_by_country', 'LULUCF_macroregions', 'LULUCF_countries']`
  - Waste / IPCC `4.*` entries: `[('CO2', 'Waste'), ('GWP_100_AR5_CH4', 'Waste'), ('GWP_100_AR5_N2O', 'Waste')]`
- **`EDGAR_AR5_GHG_1970_2024.xlsx`** (sheet `IPCC 2006`, header row index `9`):
  - Sheets: `['Citations and references', 'IPCC 2006', 'IPCC 1996', 'TOTALS BY COUNTRY']`
  - Unit / Metadata rows: `[['Content:', 'Emissions by country and main source category'], ['Compound:', 'GWP_100_AR5_GHG'], ['Start year:', '1970'], ['End year:', '2024'], ['Unit:', 'Gg'], ['Data download:', 'https://edgar.jrc.ec.europa.eu/dataset_ghg2025']]`
  - Waste / IPCC `4.*` entries: `[('3.C.1', 'Emissions from biomass burning', 'bio'), ('4.A', 'Solid Waste Disposal', 'fossil'), ('4.B', 'Biological Treatment of Solid Waste', 'fossil'), ('4.C', 'Incineration and Open Burning of Waste', 'bio'), ('4.C', 'Incineration and Open Burning of Waste', 'fossil'), ('4.D', 'Wastewater Treatment and Discharge', 'fossil'), ('4.E', 'Other', 'fossil')]`
- **`EDGAR_CH4_1970_2024.xlsx`** (sheet `IPCC 2006`, header row index `9`):
  - Sheets: `['Citations and references', 'IPCC 2006', 'IPCC 1996', 'TOTALS BY COUNTRY']`
  - Unit / Metadata rows: `[['Content:', 'Emissions by country and main source category'], ['Compound:', 'CH4'], ['Start year:', '1970'], ['End year:', '2024'], ['Unit:', 'Gg'], ['Data download:', 'https://edgar.jrc.ec.europa.eu/dataset_ghg2025']]`
  - Waste / IPCC `4.*` entries: `[('3.C.1', 'Emissions from biomass burning', 'bio'), ('4.A', 'Solid Waste Disposal', 'fossil'), ('4.B', 'Biological Treatment of Solid Waste', 'fossil'), ('4.C', 'Incineration and Open Burning of Waste', 'bio'), ('4.C', 'Incineration and Open Burning of Waste', 'fossil'), ('4.D', 'Wastewater Treatment and Discharge', 'fossil'), ('4.E', 'Other', 'fossil')]`
- **`EDGAR_PM2.5_1970_2024.xlsx`** (sheet `IPCC 2006`, header row index `9`):
  - Sheets: `['Citations and references', 'IPCC 2006', 'IPCC 1996', 'TOTALS BY COUNTRY']`
  - Unit / Metadata rows: `[['Content:', 'Emissions by country and main source category'], ['Compound:', 'PM2.5'], ['Start year:', '1970'], ['End year:', '2024'], ['Unit:', 'Gg'], ['Data download:', 'https://edgar.jrc.ec.europa.eu/dataset_ghg2025']]`
  - Waste / IPCC `4.*` entries: `[('3.C.1', 'Emissions from biomass burning', 'bio')]`
- **`EDGAR_PM2.5_1970_2022.xlsx`** (sheet `IPCC 2006`, header row index `9`):
  - Sheets: `['IPCC 2006', 'IPCC 1996', 'TOTALS BY COUNTRY']`
  - Unit / Metadata rows: `[['Content:', 'Emissions by country and main source category'], ['Compound:', 'PM2.5'], ['Start year:', '1970'], ['End year:', '2022'], ['Unit:', 'Gg'], ['Reference: European Commission, Joint Research Centre (EC-JRC). Emissions Database for Global Atmospheric Research (EDGAR), release EDGAR v8.1 (1970 - 2022) of August 2024.'], ['Users of the data are obliged to acknowledge the source of the data with a reference to the EDGARv8.1 air pollutant website'], ['Data download:', 'https://edgar.jrc.ec.europa.eu/index.php/dataset_ap81']]`
  - Waste / IPCC `4.*` entries: `[('3.C.1', 'Emissions from biomass burning', 'bio'), ('4.A', 'Solid Waste Disposal', 'fossil'), ('4.C', 'Incineration and Open Burning of Waste', 'bio'), ('4.C', 'Incineration and Open Burning of Waste', 'fossil')]`

> **Important Schema Finding (PM2.5):** `EDGAR_PM2.5_1970_2024.xlsx` (from `EDGAR_2025_GHG`) covers combustion/process co-emissions only and has **NO Waste sector (`4.*`) codes**. **`EDGAR_PM2.5_1970_2022.xlsx` (from EDGAR v8.1 Air Pollutants, `dataset_ap81`)** DOES contain Waste sector **`4.C` (Incineration and Open Burning of Waste — both `fossil` and `bio`)** and **`4.A` (Solid Waste Disposal)** for 1970–2022 in `Gg` (`1 Gg = 1,000 metric tons`).

> **Important Schema Finding (What a Waste 2.0):** `waste_treatment_open_burn_percent` is **NOT a native column** in `wb_what_a_waste_country.csv`. Available treatment columns are: `anaerobic_digestion`, `compost`, `controlled_landfill`, `incineration`, `landfill_unspecified`, `open_dump`, `other`, `recycling`, `sanitary_landfill_landfill_gas_system`, `unaccounted_for`, `waterways_marine`.

> **Important Schema Finding (GHG Waste Sub-sectors):** Booklet `Sector='Waste'` equals `4.A + 4.B + 4.C + 4.D + 4.E`, where **`4.D` (Wastewater Treatment and Discharge)** accounts for a massive share (e.g. ~78% of Laos's total Waste GHG in 2018!). Using `EDGAR_AR5_GHG_1970_2024.xlsx` lets us cleanly isolate **Solid Waste GHG (`4.A + 4.B + 4.C`)** from Wastewater (`4.D`)!

## 2. Country-Level Join Audit (Join Key: `ISO3`)

- What a Waste 2.0 country rows: **217** (unique ISO3: 217)
- World Bank Open Data API countries: **217** (unique ISO3: 217)
- EDGAR AR5 GHG countries: **225**
- EDGAR v8.1 AP PM2.5 countries: **221**
- **Inner Join (`WAW` ∩ `WB Open Data` ∩ `EDGAR`): `202` countries**
- Dropped from WAW on inner join (15): `['AND', 'CHI', 'CUW', 'IMN', 'LIE', 'MAF', 'MCO', 'MNE', 'PSE', 'SMR', 'SRB', 'SSD', 'SXM', 'TWN', 'XKX']`

### 2.1 Column Completeness on Merged Country Dataset (`N = 202`)

| Column / Derived Feature | Non-Null | Missing % | Passes >=65% Gate? |
|---|---:|---:|:---:|
| `total_msw_total_msw_generated_tons_year` | 201/202 | 0.5% | YES |
| `population_population_number_of_people` | 202/202 | 0.0% | YES |
| `msw_kg_per_capita_day (derived)` | 201/202 | 0.5% | YES |
| `waste_density_kg_km2_day (derived)` | 201/202 | 0.5% | YES |
| `pop_density_2018 (EN.POP.DNST)` | 202/202 | 0.0% | YES |
| `pop_density_latest (EN.POP.DNST)` | 202/202 | 0.0% | YES |
| `land_area_km2 (AG.LND.TOTL.K2)` | 202/202 | 0.0% | YES |
| `urban_pop_growth_pct_2018 (SP.URB.GROW)` | 202/202 | 0.0% | YES |
| `urban_pop_growth_pct_latest (SP.URB.GROW)` | 202/202 | 0.0% | YES |
| `gdp_per_capita_usd_2018 (NY.GDP.PCAP.CD)` | 199/202 | 1.5% | YES |
| `urban_pop_pct_2018 (SP.URB.TOTL.IN.ZS)` | 202/202 | 0.0% | YES |
| `collection_rate_best (coalesced)` | 146/202 | 27.7% | YES |
| `waste_collection_coverage_total_percent_of_waste` | 46/202 | 77.2% | NO |
| `waste_collection_coverage_total_percent_of_population` | 85/202 | 57.9% | NO |
| `waste_collection_coverage_total_percent_of_households` | 12/202 | 94.1% | NO |
| `waste_collection_coverage_total_percent_of_geographic_area` | 1/202 | 99.5% | NO |
| `waste_collection_coverage_urban_percent_of_waste` | 9/202 | 95.5% | NO |
| `waste_collection_coverage_urban_percent_of_population` | 39/202 | 80.7% | NO |
| `waste_collection_coverage_urban_percent_of_households` | 8/202 | 96.0% | NO |
| `waste_collection_coverage_urban_percent_of_geographic_area` | 1/202 | 99.5% | NO |
| `waste_collection_coverage_rural_percent_of_waste` | 8/202 | 96.0% | NO |
| `waste_collection_coverage_rural_percent_of_population` | 22/202 | 89.1% | NO |
| `waste_collection_coverage_rural_percent_of_households` | 8/202 | 96.0% | NO |
| `waste_collection_coverage_rural_percent_of_geographic_area` | 1/202 | 99.5% | NO |
| `ar5_waste_ghg_total_tons_2018` | 202/202 | 0.0% | YES |
| `ar5_solid_waste_ghg_tons_2018 (4A+4B+4C)` | 194/202 | 4.0% | YES |
| `ch4_4a_solid_disposal_tons_2018` | 194/202 | 4.0% | YES |
| `pm25_4c_waste_burning_tons_2018` | 103/202 | 49.0% | NO |
| `pm25_4c_waste_burning_tons_2022` | 103/202 | 49.0% | NO |

### 2.2 Compositional Treatment Columns: Raw vs Structural-Zero Completeness

- Countries reporting at least one treatment column: **162/202**
- Countries with valid treatment breakdown summing to **90%–110%** (blank cells = structural `0%`): **160/202 (79.2%)**
- Countries with partial treatment sum outside 90%–110%: **2/202**
- **Surviving Complete Countries for Solid Waste GHG (`4.A+4.B+4.C`)**: **`126`** (with `collection_rate_best`), **`156`** (with collection imputed/optional)
- **Surviving Complete Countries for PM2.5 Waste Burning (`4.C` v8.1 AP)**: **`81`** (with `collection_rate_best`), **`92`** (without requiring `collection_rate_best`; note `IND` lacks a `4.C` row in EDGAR v8.1 AP)
- **Surviving Complete Countries with BOTH targets + `collection_rate_best`**: **`81`**

| Treatment Column | Raw Non-Null | Raw Missing % | Post-Structural-Zero Non-Null | Post-Struct Missing % |
|---|---:|---:|---:|---:|
| `waste_treatment_anaerobic_digestion_percent` | 2/202 | 99.0% | 160/202 | 20.8% |
| `waste_treatment_compost_percent` | 66/202 | 67.3% | 161/202 | 20.3% |
| `waste_treatment_controlled_landfill_percent` | 40/202 | 80.2% | 160/202 | 20.8% |
| `waste_treatment_incineration_percent` | 44/202 | 78.2% | 160/202 | 20.8% |
| `waste_treatment_landfill_unspecified_percent` | 60/202 | 70.3% | 161/202 | 20.3% |
| `waste_treatment_open_dump_percent` | 65/202 | 67.8% | 162/202 | 19.8% |
| `waste_treatment_other_percent` | 25/202 | 87.6% | 160/202 | 20.8% |
| `waste_treatment_recycling_percent` | 116/202 | 42.6% | 162/202 | 19.8% |
| `waste_treatment_sanitary_landfill_landfill_gas_system_percent` | 28/202 | 86.1% | 161/202 | 20.3% |
| `waste_treatment_unaccounted_for_percent` | 87/202 | 56.9% | 160/202 | 20.8% |
| `waste_treatment_waterways_marine_percent` | 4/202 | 98.0% | 160/202 | 20.8% |

## 3. Laos (`LAO`) + Benchmark Peers Table (Real Values)

| ISO3 | Country | Income | Pop Dens (/km2, 2018) | Urb Growth (%, 2018) | MSW (kg/cap/d) | Waste Dens (kg/km2/d) | Coll (%) | Open Dump (%) | Unacct (%) | Landfill Total (%) | Recycle (%) | Incin (%) | Total Waste GHG 2018 (kt CO2e) | Solid Waste GHG 4A-C 2018 (kt CO2e) | Solid GHG/km2 (t/km2/yr) | CH4 4A 2018 (kt) | PM2.5 4C 2018 (t) | PM2.5 4C/km2 (kg/km2/yr) | PM2.5 4C 2022 (t) |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| LAO | Lao PDR | LMC | 30.9 | 3.54 | 0.145 | 4.18 | 55.0 | 60.0 | 0.0 | 30.0 | 10.0 | 0.0 | 693.9 | 146.9 | 0.637 | 4.08 | 864.7 | 3.747 | 979.1 |
| THA | Thailand | UMC | 139.7 | 10.62 | 1.072 | 144.01 | 37.0 | 53.5 | 0.0 | 27.0 | 19.1 | 0.4 | 24,151.5 | 11,868.9 | 23.232 | 419.88 | 1,336.6 | 2.616 | 1,442.5 |
| VNM | Vietnam | LMC | 307.0 | 2.83 | 0.302 | 83.66 | 72.0 | 0.0 | 62.0 | 0.0 | 23.0 | 0.0 | 15,487.7 | 7,775.7 | 24.808 | 273.67 | 2,890.3 | 9.222 | 3,234.3 |
| KHM | Cambodia | LMC | 92.2 | 8.48 | 0.195 | 16.90 | 50.0 | 0.0 | 82.5 | 0.0 | 0.0 | 0.0 | 1,344.5 | 624.3 | 3.537 | 21.32 | 720.0 | 4.079 | 804.1 |
| IDN | Indonesia | LMC | 143.8 | 2.14 | 0.684 | 95.14 | 45.0 | 10.0 | 0.0 | 69.0 | 7.0 | 0.0 | 49,114.1 | 13,600.5 | 7.244 | 458.85 | 26,812.6 | 14.281 | 29,232.4 |
| PHL | Philippines | LMC | 367.1 | 2.39 | 0.388 | 134.44 | 70.0 | 0.0 | 72.0 | 0.0 | 28.0 | 0.0 | 10,763.8 | 5,009.4 | 16.800 | 166.85 | 8,912.5 | 29.891 | 9,622.3 |
| IND | India | LMC | 462.4 | 2.05 | 0.384 | 174.85 | 78.2 | 77.0 | 0.0 | 0.0 | 5.0 | 0.0 | 137,166.7 | 24,425.2 | 8.215 | 789.66 | NaN | NaN | NaN |
| JPN | Japan | HIC | 347.9 | -0.03 | 0.925 | 321.10 | 99.9 | 0.0 | 0.0 | 1.1 | 4.9 | 80.2 | 13,126.1 | 6,715.1 | 18.423 | 77.61 | 1,935.5 | 5.310 | 1,732.0 |
| KOR | Korea, Rep. | HIC | 529.0 | 0.32 | 1.086 | 574.60 | 99.9 | 0.0 | 0.0 | 16.0 | 58.0 | 25.0 | 18,790.0 | 7,790.1 | 79.883 | 198.88 | 1,112.4 | 11.406 | 1,137.2 |
| SGP | Singapore | HIC | 7,903.9 | 0.47 | 0.898 | 7,181.5 | 100.0 | 0.0 | 0.0 | 2.0 | 61.0 | 37.0 | 4,135.1 | 767.7 | 1,076.1 | 23.64 | 2,541.3 | 3,562.2 | 2,674.9 |

### 3.1 Laos (`LAO`) & Peers Data Completeness Notes

- **LAO (Lao PDR)**: COMPLETE
- **THA (Thailand)**: COMPLETE
- **VNM (Vietnam)**: COMPLETE
- **KHM (Cambodia)**: COMPLETE
- **IDN (Indonesia)**: COMPLETE
- **PHL (Philippines)**: COMPLETE
- **IND (India)**: GAPS: pm25_4c
- **JPN (Japan)**: COMPLETE
- **KOR (Korea, Rep.)**: COMPLETE
- **SGP (Singapore)**: COMPLETE

## 4. City-Level Feasibility Audit (`wb_what_a_waste_city.csv`)

- Total city rows: **367** across **164** countries
- Non-null `total_msw`: **325/367** (88.6%)
- Non-null `population`: **357/367** (97.3%)
- Non-null coalesced `collection_rate`: **251/367** (68.4%)
- Valid `treatment_breakdown (90-110%)`: **222/367** (60.5%)
- **Target Benchmark Cities in `wb_what_a_waste_city.csv`:**
  - `Vientiane` (LAO): pop=997,000.0, msw=232,505 t/yr (0.639 kg/cap/day), coll=48.0%, open_dump=NaN%
  - `Bangkok` (THA): pop=9,270,000.0, msw=4,190,000 t/yr (1.238 kg/cap/day), coll=100.0%, open_dump=NaN%
  - `Hanoi` (VNM): pop=3,629,000.0, msw=2,390,750 t/yr (1.805 kg/cap/day), coll=92.0%, open_dump=NaN%
  - `Ho Chi Minh City` (VNM): pop=7,981,900.0, msw=2,518,500 t/yr (0.864 kg/cap/day), coll=97.0%, open_dump=NaN%
  - `Jakarta` (IDN): pop=9,607,787.0, msw=2,240,735 t/yr (0.639 kg/cap/day), coll=70.0%, open_dump=NaN%
  - `Manila`: **NOT FOUND**
  - `Tokyo`: **NOT FOUND**
  - `Singapore`: **NOT FOUND**

- **EDGAR Tabular Granularity:** EDGAR spreadsheets (`EDGAR_AR5_GHG`, `EDGAR_CH4`, `EDGAR_PM2.5`) provide **Country-level (`Country_code_A3`)** emissions only (city-level emissions are not in tabular CSV/XLSX; only 0.1-degree NetCDF spatial grids exist), AND several key peers (**Manila, Tokyo, Singapore**) are absent from `wb_what_a_waste_city.csv`.

## 5. Scale Gate & Target Recommendation

1. **Lock Primary Training & Clustering Scale = `Country-level`** (`N = 126` complete countries for Solid Waste GHG, or `N = 156` with fold-safe collection imputation; `N = 81`–`92` for PM2.5 `4.C`; plus Vientiane city-level parameters from `wb_what_a_waste_city.csv` (`0.639 kg/cap/day`, `pop=997,000`) & World Bank/GGGI urban density used as Simulator preset with explicit scale transfer assumptions).
2. **Lock Primary & Secondary EDGAR Targets:**
   - **Option A (Solid Waste GHG `4.A+4.B+4.C` Primary, `N=126–156` + PM2.5 `4.C` Secondary, `N=81–92` — Recommended):** Keeps India (`IND`) and ~120–153 countries for the primary regression/clustering (`tons CO2e / km2 / yr`, excluding `4.D Wastewater`), while providing a dedicated `PM2.5 (4.C)` Waste Burning model/sub-view for open-burning air pollution!
   - **Option B (PM2.5 `4.C` Only, `N=81–92`):** Pure air-pollution PM2.5 focus, but note `4.C` is only reported for 109 countries in EDGAR v8.1 AP and excludes `IND`.
   - **Option C (Solid Waste GHG `4.A+4.B+4.C` Only, `N=126–156`):** Maximizes sample size (`>120` countries) and covers all 10 peers including `LAO` and `IND`.
3. **Define `pct_open_burn` transparently:** Since What a Waste 2.0 lacks a native `waste_treatment_open_burn_percent` column, define an explicit, literature-grounded proxy in Phase 2 (e.g., open-burning fraction of uncollected + open-dump/unaccounted waste per income tier following IPCC 2006 Vol. 5 / Wiedinmyer et al. 2014, validated against EDGAR `4.C` PM2.5) and keep raw `pct_open_dump`, `pct_unaccounted`, `pct_landfill`, `pct_recycle`, `pct_incineration` visible.
