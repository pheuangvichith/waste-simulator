# Waste Simulator v2.2.0 — Unified Closed-Loop Dynamic Model Card

**Package:** `ds-pipeline/waste_model/` (`MODEL_VERSION = "2.2.0"`, `SCHEMA_VERSION = "2.2.0"`, `make run-v2`)  
**Role & Status:** **Primary Closed-Loop Dynamic Physical Model (`v2.2.0` freeze)**. Serves as the primary conditional scenario engine. Legacy `v1.7` scripts (`geo_waste_engine.py`, `ipcc_fod_process.py`, and Phase-2 city volatility/SDE forecasts in `03_`–`06_`) are **demoted to historical/reference baselines only** (retained solely for backward compatibility with `web-simulator/model_artifacts.schema.json`, not as operational city forecasts).

---

## 1. Model Architecture & Closed Mass Balance

Every metric ton of generated municipal solid waste (MSW) is partitioned across **7 material fractions** (`food`, `garden`, `wood`, `paper`, `textiles`, `plastic`, `other_inert`) into **9 mutually exclusive fates** ([mass_balance.py](mass_balance.py)):

1. `recycled` — informal/formal pre-disposal material pickers targeting `plastic`, `paper`, `other_inert`, and `textiles` only (never organics).
2. `animal_feed` — source-separated `food` diversion.
3. `composted` — formally collected `food` + `garden` routed to composting (`IPCC 4.B`).
4. `anaerobic_digested` — formally collected `food` + `garden` routed to anaerobic digestion (`IPCC 4.B`).
5. `wte_incinerated` — thermal waste-to-energy incineration with energy recovery (tracked separately as `ghg_wte_energy_t_co2e` aligned with IPCC Energy `1.A`, while retained inside total direct-system thermal reporting `ghg_4c_thermal_t_co2e` for scenario comparison; continuous-stoker CH4 default, `PM2.5 = 0.02 kg/t` controlled-stack nominal).
6. `landfilled` — formally disposed residual partitioned across **two separate FOD carbon stocks & capacities** ([dynamics.py](dynamics.py)):
   - `ddoc_lf_legacy` (`legacy_remaining_capacity_tons`): unlined/legacy cell stock (`MCF = 0.80`), with `legacy_closure_policy` supporting `"fill_legacy_first"` (default; consumes legacy capacity before diverting spillover to sanitary, and triggers legacy capping once legacy closes) and `"close_on_expansion"` (closes legacy immediately at `capacity_expansion_year` and strictly enforces numeric `expansion_capacity_tons` even at `0.0`).
   - `ddoc_lf_sanitary` (`sanitary_remaining_capacity_tons`): engineered expansion cell stock (`MCF = 1.00`, `OX = 0.10`, independent `LFG` ramp); total effective capacity is computed identically for mass allocation and reported `remaining_capacity_tons`.
7. `open_burned` — uncollected open burning plus overflow burning when landfill capacity is exhausted (`IPCC 4.C`, `OF = 0.71`, `ghg_4c_open_burn_t_co2e`).
8. `open_dumped` — uncollected/municipal shallow open dumping (`MCF = 0.40`).
9. `aerobic_scattered` — dispersed rural surface decomposition (`IPCC Vol. 5 Ch. 3 MCF = 0.0`, zero CH4, zero PM2.5).

Mass conservation is enforced per fraction (`abs(sum_fates - generated[f]) <= max(1e-6, total_tons * 1e-9)`) with matching runtime validation in both Python (`mass_balance.py`) and TypeScript (`massBalance.ts`).

---

## 2. Governing Equations & Peer-Reviewed Constants ([config.py](config.py), [climate.py](climate.py))

- **Landfill Methane (IPCC 2019 Vol. 5 Ch. 3 Eq. 3.1–3.6, 1-yr delay, 100-yr FOD spin-up):**  
  Fraction-specific `DOCf` (`food = 0.70`, `garden = 0.70`, `paper = 0.50`, `wood = 0.10`, `textiles = 0.50`, `plastic/other_inert = 0.00`), Table 3.3 climate-zone decay rates `k` (`tropical_wet` for `MAP >= 1000 mm`, `tropical_dry`, `temperate_boreal_wet`, `temperate_boreal_dry`; uses `MAP >= 500 mm` as an IPCC-aligned cool-climate proxy for `MAP/PET > 1` when PET is unavailable), and piecewise 100-yr backward spin-up (`spin_up_mode = "piecewise"` default vs `"constant"` sensitivity, bounding historical growth rates across `-1..-24`, `-25..-54`, and `<=-55`).
- **Separated Recovery Streams & Eurostat Cutoff (`bench` / `126`-country eval):** Reads World Bank raw material recycling, composting, and anaerobic digestion separately (`<= 100%` feasible routing), filters Eurostat `env_wasmun` history strictly to `year <= 2018` *before* interpolation (`base_year=2018`), and exports both reported and realized landfill shares.
- **GWP100 Profiles:**
  - `AR5`: `28 / 28 / 265` (UNFCCC / EDGAR inventory reporting convention, excluding AR5 Table 8.A.1 fossil CH4 = 30).
  - `AR6`: **`25.3 / 28.1 / 267`** per **IPCC AR6 WGI Errata (Oct 2025)** for biogenic CH4, fossil CH4, and N2O.
- **Biological Treatment (`4.B`):** IPCC Corrigenda Table 4.1 wet-weight EFs (`compost: 4.0 kg CH4/t, 0.24 kg N2O/t`; `AD: 0.8 kg CH4/t, 0.0 kg N2O/t`).
- **Thermal Open Burning (`4.C`) & WTE (`1.A` Energy):** Open burning (`OF = 0.71`, wet `CH4 = 6.5 kg/t` on combustible `cf > 0` mass weighted by carbon fossil share, dry `N2O = 0.15 kg/t_dry`) vs WTE (`OF = 1.00`, `CH4 = 0.2 g/t` continuous-stoker default); fossil CO2 deducts emitted fossil CH4 carbon (`12/16 * ch4_fossil`) to avoid double counting. Biogenic CO2 is reported strictly as `memo_biogenic_co2_t` (excluded from inventory totals).
- **PM2.5 Emission Factors & Dry-Mass Basis:** Baseline Wiedinmyer et al. (2014) `9.8 kg/t` (plus `PM10 = 11.9`, `BC = 0.65`, `CO = 38.0 kg/t`) are applied strictly on **dry-matter mass burned (`sum_f m_f * dm_f`)**, with literature sensitivity bounds `[7.0..25.0] kg/t dry` (`low_flaming` to `high_smoldering_damp`, Jayarathne et al. 2018 / Stockwell et al. 2016).
- **Layer-2 Urban Box Model ([climate.py](climate.py)):** Screening-level Apte et al. (2012) & Holzworth (1967) true monthly harmonic-mean Ventilation Coefficient (`VC = 12 / sum(1 / (u_m * H))`, `Delta_C = flux * sqrt(A) / VC`, `dispersion_tier: screening_level_box_model`). Dry-season peak sensitivity scales *only* distributed open-burning flux by `dry_season_burn_intensity_mult` while keeping controlled WTE stack loading unscaled (NOT a validated local ambient AQI monitor).

---

## 3. External Real-World Datasets & SHA-256 Provenance

| Dataset | Local Cache | Scope & Verification |
|---|---|---|
| **NASA POWER MERRA-2 (126 countries)** | [nasa_power_126_countries.json](../data/raw/nasa_power/nasa_power_126_countries.json) | 30-yr monthly `T2M, PRECTOTCORR, WS10M` + true harmonic VC (`sha256: 87f37855f97b122bb3e940a860a33ae03a8838ef6a504840d554f68bd4e826ff`) |
| **NASA POWER MERRA-2 (10 global cities)** | [nasa_power_10_global_cities.json](../data/raw/nasa_power/nasa_power_10_global_cities.json) | City-level climatology covering all 4 IPCC climate zones (`sha256: 3c5652f6295a696c4b6dbb7eddaa58b3008ee0cc9950795ed634b58b7e0b7435`) |
| **Eurostat `env_wasmun` (`<= 2018` spin-up)** | [eurostat_eu_landfill_history.json](../data/raw/eurostat/eurostat_eu_landfill_history.json) | Official EU/EFTA `DSP_L_OTH / GEN` landfill share history filtered `<= 2018` before interpolation (`sha256: c691d6cb4ccf9fccdcecdcc809ed0d642ece557e20351caf63314a34a0ccbcf0`) |
| **Climate TRACE v6 (`LAO`)** | [climatetrace_lao_waste.json](../data/raw/climate_trace/climatetrace_lao_waste.json) | 9 Lao dumpsite assets (incl. `ID 46013692` Xaythany/KM32) & national `4.A–4.C` `2021–2024` (`sha256: f9928b7a88b096f84500bf94c24eac338f8147ebfb9c3fce90944344167972c1`) |
| **World Bank What a Waste 2.0 + JRC EDGAR** | [MANIFEST.json](../data/raw/MANIFEST.json) | Base country & city waste surveys (`clean_merged_dataset.csv`, 126 countries; `wb_what_a_waste_city.csv`) + EDGAR AR5 `4.A–4.C` |
| **City Field Configs** | [cities/vientiane_prefecture_2024.json](cities/vientiane_prefecture_2024.json), [cities/luang_prabang_urban_2024.json](cities/luang_prabang_urban_2024.json) | GGGI (`2024` proj.), PWMP `P510198` (`400 t/d` KM32 receipts, `5–7 yr`), ADB IEE (`2022`, `119 t/d` LPB), JICA (`2014`) with explicit `provenance` separation of measured vs scenario assumptions |

---

## 4. Verified Benchmark Summary (`v2.2.0`, `AR5` GWP, Zero-Fit Physics)

### A. 126-Country Global Validation vs JRC EDGAR AR5 (`2017–2019` Mean, `4.A–4.C` Matched Boundary)
- **All 126 Countries — Primary Headline Metric** (IPCC Waste `4.A–4.C` excluding `1.A` WTE energy recovery; NASA POWER + rural `aerobic_scattered` + separated WB recycling/compost/AD + piecewise 100-yr spin-up + Eurostat `<=2018` history on 29 EU countries):
  - `Pearson r(log1p) = 0.8870`, `R2(log1p) = 0.7776`, `Median APE = 42.88%`, `Median Pred/Actual = 0.817`
  - **Direct-system sensitivity (`4.A–4.C + 1.A WTE`):** `r(log1p) = 0.8973`, `R2(log1p) = 0.7958`, `Median APE = 41.32%`, `Median Pred/Actual = 0.920`.
  - **Scale & Lineage Baselines (same 126 countries, `4.A–4.C`):** `Raw Density R2 = -1.0479`, `Raw Total GHG R2 = 0.6363`, `Per-Ton MSW R2 = 0.0122`, and `Fixed 0.5 tCO2e/t × MSW Density R2(log1p) = 0.7581`. Cross-sectional log-density `R2` reflects spatial inventory agreement driven substantially by waste volume/density and shared IPCC FOD / WB / Eurostat lineage with EDGAR; per-ton intensity skill is low.
  - Spin-up A/B sensitivity (`piecewise` vs `constant`): `R2(log1p) = 0.7776` vs `0.7780` (`Median APE 42.88%` vs `42.93%`, `delta = -0.0004`).
  - Climate source A/B (`NASA POWER` vs `latitude_proxy`): `R2(log1p) = 0.7776` vs `0.7759` (`delta = +0.0017`, `39` countries reclassified).
  - `Lao PDR = 0.907x` (`0.5796` vs EDGAR `0.6388 t CO2e/km2/yr`, `9.27%` APE).
- **Input-Only Provenance Subset (`115` countries, zero target filtering):** Countries with all three observed WB composition groups (`comp_organic_pct`, `comp_paper_wood_pct`, `comp_plastic_pct`): `r(log1p) = 0.8834`, `R2(log1p) = 0.7694`, `Median APE = 41.87%`, `Median Pred/Actual = 0.814`.
- **QC-Clean Target-Audited Sensitivity (`119` countries, explicitly non-primary):** Excludes `7` rows with post-hoc EDGAR plausibility screens (`BLZ, GTM, KWT, MAR, SUR, TTO` with `EDGAR > 2.0 t/t`; `MAC` with unreported disposal vs `0.062 t/t`): `r(log1p) = 0.8964`, `R2(log1p) = 0.8004`, `Median APE = 40.18%`, `Median Pred/Actual = 0.856`. Leave-One-Flag-Group-Out: excluding `edgar_exceeds_msw_carbon_ceiling` (`n=120`) gives `R2 = 0.7935`, `MedAPE = 40.47%`; excluding `hic_unreported_disposal_vs_low_edgar` (`n=125`) gives `R2 = 0.7833`, `MedAPE = 42.34%`.

### B. Vientiane Capital Prefecture (`1,167 t/d` GGGI 2024 proj., KM32 `1.05 Mt` upper-range assumption) — 15-Year Conditional Scenarios (`fill_legacy_first`, `t=1..15`)
- `bau_km32_overflow`: Overflows **Year 6** (`2,360,446 t`), Yr15 GHG `102.90 t/km2/yr` (Cum `5,500,972 t`), DryPeak `ΔC = 2.03 ug/m3` (dry-mass screening-level).
- `pwmp_sanitary_no_lfg_trap`: Overflows Year 10 (`2,013,684 t`), Yr15 GHG **`122.46 t/km2/yr`** (Cum `6,635,690 t` — combined effect of `MCF 0.80 -> 1.00`, higher formal collection `40% -> 55%`, delayed overflow, and absence of LFG capture; `MCF 0.80 -> 1.00` alone accounts for ~`33%` of the cumulative delta vs BAU), DryPeak `ΔC = 1.71 ug/m3`.
- `pwmp_sanitary_with_lfg`: Overflows Year 10 (`2,013,684 t`), Yr15 GHG `106.94 t/km2/yr` (Cum `5,475,379 t`), DryPeak `ΔC = 1.61 ug/m3`.
- `integrated_policy_action`: Overflows Year 10 (`1,961,377 t`), Yr15 GHG `85.22 t/km2/yr` (Cum `4,752,776 t`), DryPeak `ΔC = 0.48 ug/m3`.
- `integrated_zero_overflow`: **No overflow (`0 t`) across 15 years**, Yr15 GHG `68.02 t/km2/yr` (Cum `4,228,687 t`), DryPeak `ΔC = 0.06 ug/m3`.

*(Monte Carlo uncertainty bands include decoupled legacy & sanitary capacity multipliers alongside `k`, `DOCf`, open burn, `EF_PM25`, and growth/jump volatility, conditional on fixed composition, LFG capture schedule, and climatological ventilation.)*

### C. 10-City Global Stress Test (`--global-10-cities`, Synthetic Cross-Climate Stress Test on WB Surveys)
All `10/10` cities (`vientiane, bangkok, dhaka, delhi, riyadh, nairobi, kampala, stockholm, santiago, toronto`) pass mass conservation, non-negativity, `DryPeak >= Annual`, policy non-regression (no collection or recycling decrease), and `t CO2e/t MSW in [0.1815..1.2249]` across all 4 IPCC zones and 4 income tiers, with explicit jurisdictional flags (`toronto` `landfill_inside_boundary = False` due to ~200 km export to Green Lane Landfill; Nairobi `0%` landfill preserved cleanly; Bangkok `48.7%` compost share preserved without fallback wood dilution) ([global_cities.py](global_cities.py)).

---

## 5. Limitations & CLI / JSON Handoff

- **Pre-1995 EU history:** Eurostat `env_wasmun` begins in 1995; pre-1995 landfilling for `SWE/FIN/NLD` uses 1995 levels (`0.428x / 0.639x / 0.232x` vs EDGAR `4.A–4.C`), omitting earlier 1970s–1980s peaks.
- **City survey vintages & boundaries:** Vientiane (`40%` post-recovery collection, `1.05 Mt` KM32 remaining, `1.50 Mt` Yr 2 expansion), Luang Prabang (`ADB 2022 119 t/d` vs older WB `64 t/d`, `180 kt` KM8), and WB 2.0 cities (e.g. Dhaka `3,903 t/d` in WB vs `7,321 t/d` JICA; Toronto Green Lane out-of-boundary export) represent conditional baseline assumptions unless overridden via `--city-config`.
- **Reproducible CLI & Web-Ready Strict JSON Export:**
```bash
PYTHONPATH=ds-pipeline ds-pipeline/.venv/bin/python -m waste_model \
  --all-scenarios --validate-126 --compare-climate-126 --compare-spinup-126 \
  --triangulate-lao --sensitivity --global-10-cities \
  --export-json ds-pipeline/data/processed/waste_model_v2_report.json
```
