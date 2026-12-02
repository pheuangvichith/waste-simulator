# Waste Simulator v2.1.0 — Unified Closed-Loop Dynamic Model Card

**Package:** `ds-pipeline/waste_model/` (`MODEL_VERSION = "2.1.0"`, `SCHEMA_VERSION = "2.1.0"`, `make run-v2`)  
**Role & Status:** **Primary Closed-Loop Dynamic Physical Model (`v2.1.0` freeze)**. Coexists alongside the legacy `v1.7-ds-hardened` cross-sectional Ridge empirical benchmark (`ds-pipeline/scripts/02_–08_`) for backward compatibility with `web-simulator/model_artifacts.schema.json`.

---

## 1. Model Architecture & Closed Mass Balance

Every metric ton of generated municipal solid waste (MSW) is partitioned across **7 material fractions** (`food`, `garden`, `wood`, `paper`, `textiles`, `plastic`, `other_inert`) into **9 mutually exclusive fates** ([mass_balance.py](mass_balance.py)):

1. `recycled` — informal/formal pre-disposal material pickers targeting `plastic`, `paper`, `other_inert`, and `textiles` only (never organics).
2. `animal_feed` — source-separated `food` diversion.
3. `composted` — formally collected `food` + `garden` routed to composting (`IPCC 4.B`).
4. `anaerobic_digested` — formally collected `food` + `garden` routed to anaerobic digestion (`IPCC 4.B`).
5. `wte_incinerated` — thermal waste-to-energy incineration (`IPCC 4.C`, fossil carbon only; `PM2.5 = 0.02 kg/t`).
6. `landfilled` — formally disposed residual partitioned across **two separate FOD carbon stocks & capacities** ([dynamics.py](dynamics.py)):
   - `ddoc_lf_legacy` (`legacy_remaining_capacity_tons`): unlined/legacy cell stock (`MCF = 0.80`), with `legacy_closure_policy` supporting `"fill_legacy_first"` (default; consumes legacy capacity before diverting spillover to sanitary, and triggers legacy capping once legacy closes) and `"close_on_expansion"` (closes legacy immediately at `capacity_expansion_year`).
   - `ddoc_lf_sanitary` (`sanitary_remaining_capacity_tons`): engineered expansion cell stock (`MCF = 1.00`, `OX = 0.10`, independent `LFG` ramp); total capacity enforces overflow feedback cleanly across both cells.
7. `open_burned` — uncollected open burning plus overflow burning when landfill capacity is exhausted (`IPCC 4.C`, `OF = 0.71`).
8. `open_dumped` — uncollected/municipal shallow open dumping (`MCF = 0.40`).
9. `aerobic_scattered` — dispersed rural surface decomposition (`IPCC Vol. 5 Ch. 3 MCF = 0.0`, zero CH4, zero PM2.5).

Mass conservation is enforced per fraction (`abs(sum_fates - generated[f]) <= max(1e-6, total_tons * 1e-9)`).

---

## 2. Governing Equations & Peer-Reviewed Constants ([config.py](config.py), [climate.py](climate.py))

- **Landfill Methane (IPCC 2019 Vol. 5 Ch. 3 Eq. 3.1–3.6, 1-yr delay, 100-yr FOD spin-up):**  
  Fraction-specific `DOCf` (`food = 0.70`, `garden = 0.70`, `paper = 0.50`, `wood = 0.10`, `textiles = 0.50`, `plastic/other_inert = 0.00`), Table 3.3 climate-zone decay rates `k` (`tropical_wet`, `tropical_dry`, `temperate_boreal_wet`, `temperate_boreal_dry`; uses `MAP >= 500 mm` as an IPCC-aligned cool-climate proxy for `MAP/PET > 1` when PET is unavailable), and piecewise 100-yr backward spin-up (`spin_up_mode = "piecewise"` default vs `"constant"` sensitivity, bounding negative and high historical growth rates across `-1..-24`, `-25..-54`, and `<=-55`).
- **Separated Recovery Streams (`bench` / `126`-country eval):** Reads World Bank raw material recycling (`waste_treatment_recycling_percent`), composting (`waste_treatment_compost_percent`), and anaerobic digestion (`waste_treatment_anaerobic_digestion_percent`) separately rather than routing compost/AD into dry material capture, and anchors Eurostat historical spin-up at `base_year=2018` (zero post-2018 future leakage against 2017–2019 EDGAR targets).
- **Biological Treatment (`4.B`):** IPCC Corrigenda Table 4.1 wet-weight EFs (`compost: 4.0 kg CH4/t, 0.24 kg N2O/t`; `AD: 0.8 kg CH4/t, 0.0 kg N2O/t`).
- **Open Burning (`4.C` & Air):** IPCC 2019 Table 5.2 (`OF = 0.71`), wet `CH4 = 6.5 kg/t` split by fraction fossil carbon (`wf.fcf`) under `AR6` (`29.8` fossil vs `27.0` biogenic), dry `N2O = 0.15 kg/t_dry`; biogenic CO2 reported strictly as `memo_biogenic_co2_t` (excluded from inventory totals).
- **PM2.5 Emission Factors & Bounds:** Baseline dry mixed-MSW `9.8 kg/t` (Wiedinmyer et al. 2014) with literature sensitivity bounds `[7.0..25.0] kg/t` (`low_flaming` to `high_smoldering_damp`, Jayarathne et al. 2018 / Stockwell et al. 2016).
- **Layer-2 Urban Box Model ([climate.py](climate.py)):** Screening-level Apte et al. (2012) & Holzworth (1967) true monthly harmonic-mean Ventilation Coefficient (`VC = 12 / sum(1 / (u_m * H))`, `Delta_C = flux * sqrt(A) / VC`, `dispersion_tier: screening_level_box_model`), computing both annual and dry-season peak screening concentration increments `pm25_box_dry_peak_delta_c_ug_m3` (NOT validated local AQI monitoring).

---

## 3. External Real-World Datasets & SHA-256 Provenance

| Dataset | Local Cache | Scope & Verification |
|---|---|---|
| **NASA POWER MERRA-2 (126 countries)** | [nasa_power_126_countries.json](../data/raw/nasa_power/nasa_power_126_countries.json) | 30-yr monthly `T2M, PRECTOTCORR, WS10M` + true harmonic VC (`sha256: 228823f57c7f07bf58922853c45159a5728d0bff7e2ad2df9b4ef6267df8c7fb`) |
| **NASA POWER MERRA-2 (10 global cities)** | [nasa_power_10_global_cities.json](../data/raw/nasa_power/nasa_power_10_global_cities.json) | City-level climatology covering all 4 IPCC climate zones (`sha256: 248e705c2983849fe19ae8c23a05d828dae15c3b50de8e8c0d7f58cdeedbf08c`) |
| **Eurostat `env_wasmun` (1995–2018 spin-up)** | [eurostat_eu_landfill_history.json](../data/raw/eurostat/eurostat_eu_landfill_history.json) | Official EU/EFTA `DSP_L_OTH / GEN` landfill share history (`base_year=2018` in validation for zero future leakage) (`sha256: b4213a697bdf833c58b8529171cf02eb874d06df9482b5c559900ddafbd84531`) |
| **Climate TRACE v6 (`LAO`)** | [climatetrace_lao_waste.json](../data/raw/climate_trace/climatetrace_lao_waste.json) | 9 Lao dumpsite assets (incl. `ID 46013692` Xaythany/KM32) & national `4.A–4.C` `2021–2024` (`sha256: a803570208b19a0db1d782a55db190fffccd11d18b990531f4a05979ae79549c`) |
| **World Bank What a Waste 2.0 + JRC EDGAR** | [MANIFEST.json](../data/raw/MANIFEST.json) | Base country & city waste surveys (`clean_merged_dataset.csv`, 126 countries) + EDGAR AR5 `4.A–4.C` |
| **City Field Configs** | [cities/vientiane_prefecture_2024.json](cities/vientiane_prefecture_2024.json), [cities/luang_prabang_urban_2024.json](cities/luang_prabang_urban_2024.json) | GGGI (2021), JICA (2019–2023), World Bank PWMP `P510198` (2024–2025), ADB/CDIA |

---

## 4. Verified Benchmark Summary (`v2.1.0`, `AR5` GWP, Zero-Fit Physics)

### A. 126-Country Global Validation vs JRC EDGAR AR5 (`2017–2019` Mean)
- **All 126 Countries — Primary Headline Metric** (NASA POWER + rural `aerobic_scattered` + separated WB recycling/compost/AD + piecewise 100-yr spin-up + Eurostat `<=2018` history on 29 EU countries):
  - `Pearson r(log1p) = 0.8979`, `R2(log1p) = 0.7976`, `Median APE = 41.06%`, `Median Pred/Actual = 0.921`
  - Spin-up A/B sensitivity (`piecewise` vs `constant`): `R2(log1p) = 0.7976` vs `0.7976` (`Median APE 41.06%` vs `40.99%`).
  - `Lao PDR = 0.942x` (`0.6018` vs EDGAR `0.6388 t CO2e/km2/yr`, `-5.79%`).
- **Input-Only Provenance Subset (`115` countries, zero target filtering):** Countries with all three observed WB composition groups (`comp_organic_pct`, `comp_paper_wood_pct`, `comp_plastic_pct`): `r(log1p) = 0.8942`, `R2(log1p) = 0.7912`, `Median APE = 39.17%`, `Median Pred/Actual = 0.916`.
- **QC-Clean Target-Audited Sensitivity (`119` countries, explicitly non-primary):** Excludes `7` rows with post-hoc EDGAR target audit flags (`BLZ, GTM, KWT, MAR, SUR, TTO` with `EDGAR > 2.0 t/t`; `MAC` with unreported disposal vs `0.062 t/t`): `r(log1p) = 0.9108`, `R2(log1p) = 0.8233`, `Median APE = 37.60%`, `Median Pred/Actual = 0.958`. Leave-One-Flag-Group-Out: excluding `edgar_exceeds_msw_carbon_ceiling` (`n=120`) gives `R2 = 0.8153`, `MedAPE = 38.30%`; excluding `hic_unreported_disposal_vs_low_edgar` (`n=125`) gives `R2 = 0.8043`, `MedAPE = 40.24%`.

### B. Vientiane Capital Prefecture (`1,167 t/d`, KM32 `1.05 Mt` remaining) — 15-Year Scenarios (`fill_legacy_first`, `t=1..15`)
- `bau_km32_overflow`: Overflows **Year 6** (`2,360,446 t`), Yr15 GHG `104.26 t/km2/yr` (Cum `5,555,653 t`), DryPeak `ΔC = 3.57 ug/m3` (screening-level).
- `pwmp_sanitary_no_lfg_trap`: Overflows Year 10 (`2,013,684 t`), Yr15 GHG **`123.61 t/km2/yr`** (Cum `6,675,977 t` — confirms `MCF 0.80 -> 1.00` trap after legacy fills), DryPeak `ΔC = 3.01 ug/m3`.
- `pwmp_sanitary_with_lfg`: Overflows Year 10 (`2,013,684 t`), Yr15 GHG `108.01 t/km2/yr` (Cum `5,512,853 t`), DryPeak `ΔC = 2.82 ug/m3`.
- `integrated_policy_action`: Overflows Year 10 (`1,961,377 t`), Yr15 GHG `85.55 t/km2/yr` (Cum `4,764,576 t`), DryPeak `ΔC = 0.80 ug/m3`.
- `integrated_zero_overflow`: **No overflow (`0 t`) across 15 years**, Yr15 GHG `68.05 t/km2/yr` (Cum `4,233,515 t`), DryPeak `ΔC = 0.11 ug/m3`.

### C. 10-City Global Stress Test (`--global-10-cities`)
All `10/10` cities (`vientiane, bangkok, dhaka, delhi, riyadh, nairobi, kampala, stockholm, santiago, toronto`) pass mass conservation, non-negativity, `DryPeak >= Annual`, and `t CO2e/t MSW in [0.234..0.928]` across all 4 IPCC zones and 4 income tiers ([global_cities.py](global_cities.py)).

---

## 5. Limitations & CLI / JSON Handoff

- **Pre-1995 EU history:** Eurostat `env_wasmun` begins in 1995; pre-1995 landfilling for `SWE/FIN/NLD` uses 1995 levels (`0.27x–0.34x` vs EDGAR), omitting earlier 1970s–1980s peaks.
- **WB 2.0 city survey lag (`2015–2018`):** Non-Vientiane cities (e.g. Dhaka `3,903 t/d` in WB vs `7,000+ t/d` current; Toronto residential-only scope) reflect WB survey boundaries unless overridden via `--city-config`.
- **Reproducible CLI & Web-Ready Strict JSON Export:**
```bash
PYTHONPATH=ds-pipeline ds-pipeline/.venv/bin/python -m waste_model \
  --all-scenarios --validate-126 --compare-climate-126 \
  --triangulate-lao --sensitivity --global-10-cities \
  --export-json waste_model_v2_report.json
```
