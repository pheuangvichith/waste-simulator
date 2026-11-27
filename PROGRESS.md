# Project Progress & Baseline Checkpoint (`sic-waste-simulator`)

**โปรเจกต์:** Cross-Regional Waste Density & Waste-Sector Emission Simulator (ศูนย์ SIC 2026 — *"Innovation for Better Society"*)
**Branches / Tags:** `main` (`v0.2-ds-baseline`) | `feat/ds-v2-full-scope` (`v0.3-ds-v2-full-scope`..`v0.6-entropy-stochastic-math`) | `feat/geo-climate-engine` (`v0.7-geo-climate-engine`)

---

## 1. สถานะรายเฟส (Milestone Status)

| เฟส | สถานะ | ผลลัพธ์สำคัญ |
|---|---|---|
| **Phase 1: Data Acquisition & Scale Gate** | **Done** | ดึงข้อมูลจริง 100% จาก World Bank (*What a Waste 2.0* + Open Data API 2015–2024) และ EDGAR 2025 AR5 GHG / CH4 + v8.1 AP PM2.5 (`4.C`) พร้อมรายงาน [phase1_data_gate_report.md](ds-pipeline/data/processed/phase1_data_gate_report.md) |
| **Phase 2: Cleaning, Modeling & 6-Axis Stress Test (v2 Full-Scope)** | **Done** | อัปเกรด K-Means (`k=3`) + Cross-Regional Benchmark + Ridge (`B_phys_5`) + Unified `t=0` + 5-Yr Policy Ramp-Up + Mass Balance + IPCC FOD Legacy Decay + Multi-Pollutant Air Layer (`PM2.5/PM10/BC/CO` + Dry-Season `2.0x`) + Dual Vientiane Spatial Views + 6-Axis Stress Test |
| **Advanced Math: Entropy & Field-Calibrated Jump-Diffusion SDE** | **Done** | วิเคราะห์ Shannon Entropy (`126` ประเทศ), JSD Distance สู่ Best-Case, Mutual Information (bits), 55-Yr EDGAR Dynamics (`1970–2024`, PE3/Spectral/Hurst R/S) และ Merton Jump-Diffusion + OU SDE `5,000` เส้นทาง × `180` เดือน (`VaR_95`, `CVaR_95`, Survival `S(t)`, Vasicek `h(E_t)`, Lyapunov) ใน [phase2_entropy_stochastic_report.md](ds-pipeline/data/processed/phase2_entropy_stochastic_report.md) |
| **Portable Geo-Climate Engine (`feat/geo-climate-engine`)** | **Done** | แยกโมดูล [geo_waste_engine.py](ds-pipeline/engine/geo_waste_engine.py) (`Core_5` คงที่ + 6 ตัวแปรภูมิภาค: IPCC `k`, องค์ประกอบท้องถิ่น, `LFG Capture`, `WTE` vs เผา, ฤดูกาล/หิมะ/ซีกโลก, `SP.URB.GROW`) ทดสอบ `10` เมืองโลก + `126/126` ประเทศผ่านครบ & ตรงกับเวียงจันทน์เดิม `100%` (`<= 0.005`) |
| **Web Handoff Package (`web-simulator/`)** | **Done (Ready for Web Dev)** | ส่งมอบ [model_artifacts.json](web-simulator/src/data/model_artifacts.json) (ไม่ถูกแก้ใน branch นี้) + [geo_engine_presets.json](web-simulator/src/data/geo_engine_presets.json) + [WEB_HANDOFF_SPEC.md](web-simulator/WEB_HANDOFF_SPEC.md) |
| **Presentation Script, Charts & Team Zip Bundle** | **Done** | กราฟ 300 DPI `12` รูป (`01_`–`12_`) + [presentation_script_10slides.md](presentation-assets/presentation_script_10slides.md) + [summary_report.md](presentation-assets/summary_report.md) |
| **Phase 3: Interactive Web Simulator UI** | **Delegated** | อยู่ระหว่างการพัฒนาโดยทีมเว็บของผู้ใช้งานโดยอ้างอิงจาก `WEB_HANDOFF_SPEC.md` และ `model_artifacts.json` |

---

## 2. ตัวเลขฐานที่ยืนยันแล้ว (Verified v2 Metrics — `v0.3-ds-v2-full-scope`)

- **ชุดข้อมูลคลีน:** [clean_merged_dataset.csv](ds-pipeline/data/processed/clean_merged_dataset.csv) = **`126` ประเทศ × `42` คอลัมน์** (`81` ประเทศมี EDGAR v8.1 PM2.5 `4.C`; `98` ประเทศมี `msw_survey_year >= 2013`; `119` ประเทศมีองค์ประกอบขยะอินทรีย์)
- **K-Means Clustering (`k=3`, `C2_4feat_core`):**
  - Silhouette Score = **`0.3277`** | PCA 2D Variance Explained = **`85.0%`** (`57.57% + 27.47%`) | 80% Subsample ARI = **`0.8029`**
  - Cluster 0 (`Best-Case`, $n=28$): `JPN, KOR, SGP` (Median GHG = `21.231`)
  - Cluster 1 (`Transition`, $n=47$): `LAO, KHM, IND` (Median GHG = `2.754`)
  - Cluster 2 (`Critical`, $n=51$): `THA, VNM, PHL, IDN` (Median GHG = `29.398`)
  - **Critical Tipping Point (Cluster 2 Median):** **`29.398` tons CO2e / km2 / yr** (Early Warning P25 = **`17.122`**)
  - **Cross-Regional Benchmark (`benchmarks.regional_summary`):** ครอบคลุม 7 ภูมิภาค World Bank + กลุ่ม `ASEAN_PEERS`
- **Primary Model (`Ridge`, $\alpha=2.0$, `log1p`, 5-Fold Repeated CV 10 รอบ):**
  - `CV R² (log)` = **`0.7761 ± 0.0642`** (`Train R² = 0.8237`, `CV Med APE = 42.4%`)
  - Standardized Coefs: `log_waste_density` **`+1.3762`**, `pct_controlled` **`-0.2771`**, `collection_rate` `+0.2436`, `pct_landfill` `+0.1216`, `pct_open_dump` `+0.0856`
  - **Leave-Laos-Out:** จริง `0.6388` vs ทำนาย `0.6468` (พลาด **`1.25%`**)
  - **Leave-EAS-Out (ถอดเอเชียตะวันออก/อาเซียน 22 ประเทศ):** `LORO R² = 0.8892`, ทำนายลาวแบบ Blind พลาด **`6.84%`**
- **Multi-Pollutant Open-Burning Air Layer (`Wiedinmyer 2014 / IPCC 2006`):**
  - Emission Factors (per ton burned waste): **`PM2.5` = `9.8 kg`**, **`PM10` = `11.9 kg`**, **`BC` = `0.65 kg`**, **`CO` = `38.0 kg`** + **Dry-Season Peak = `2.0x`**
  - สอบเทียบ `PM2.5` กับ สปป.ลาว EDGAR v8.1 `4.C`: จริง `3.747` vs ฟิสิกส์ `3.810 kg/km2/yr` (พลาด **`1.68%`**)
- **Vientiane 15-Year v2 Simulations (Unified `t=0`, 5-Yr Ramp-Up, Mass Balance `od+lf+ctrl <= 1.0`, Dynamic `c(t)`, IPCC FOD `t1/2 = 4y/12y`):**
  - **Vientiane Prefecture (`3,920 km²`, `997,000` pop, `162.5 kg/km²/day`):**
    - Unified `t=0`: **`24.68 t CO2e/km²/yr`**, **`137.18 kg PM2.5/km²/yr`**
    - Year 15 Ridge (`Legacy FOD` / Tipping Year / PM2.5 / Dry Peak):
      - **Low (`Policy Action`):** `30.21` (`28.58` / **`13.71y`** / `33.7` / `67.4`)
      - **Mid (`Vientiane BAU`):** `45.60` (`48.18` / **`3.94y`** / `274.9` / `549.7`)
      - **High (`Urban Stress`):** `55.28` (`61.72` / **`3.35y`** / `644.6` / `1,289.1`)
    - **Social Co-Benefits (`Low Policy` vs `BAU`, 15y):** **`+9.77 ปี` bought back**, **`604,778 t CO2e`** (`~8,765 cars/yr`), **`9,305 t PM2.5`**, **`1,671,998 t` uncollected waste avoided**
  - **4-District Urban Core (`348 km²`, `380,000` pop, `697.65 kg/km²/day`):**
    - Unified `t=0`: **`84.39 t CO2e/km²/yr`** (เกิน Tipping Point ตั้งแต่ปี 0), **`588.93 kg PM2.5/km²/yr`**
    - Year 15 Ridge (`Legacy FOD` / PM2.5 / Dry Peak): Low `102.88` (`97.46` / `144.8` / `289.6`), BAU `154.24` (`163.63` / `1,180.0` / `2,360.0`), High `186.58` (`209.42` / `2,767.2` / `5,534.4`)
    - **Social Co-Benefits (`Low Policy` vs `BAU`, 15y):** **`181,110 t CO2e`** (`~2,625 cars/yr`), **`3,546.4 t PM2.5`**, **`637,254 t` uncollected waste avoided**
- **6-Axis Volatility Stress Test (`v2`):**
  - Noise Sweep (30 trials/level): Ridge `CV R²` = `0.7778` (`±0%`) → `0.7765` (`±5%`) → **`0.7598` (`±20%`)** → `0.6453` (`±50%`)
  - Bootstrap (`B=1,000`): `log_waste_density` sign `100.0%`, `pct_controlled` `99.4%`, Tipping Point 95% CI `[19.71, 41.43]`
  - Recent Vintage Only (`msw_survey_year >= 2013`, $N=98$): `CV R² = 0.7341`, LAO LLO error `13.01%`
  - Temporal Drift (2018 → 2022 → 2024): `R² = 0.8281 → 0.8013 → 0.7881`
  - Vientiane Monte Carlo (`2,000` paths, Moderate Volatility, Simplex + Ramp-Up + Dynamic `c(t)`): 15-Yr Breach Prob = Low **`60.1%`**, BAU **`95.0%`**, High **`98.6%`**
- **Information-Theoretic Entropy & Merton Jump-Diffusion + OU SDE (`5,000` Paths × `180` Months, สอบเทียบจาก EDGAR `1995–2024` & WB `2015–2024`):**
  - **Vientiane Baseline Entropy (`[0.20, 0.50, 0.10, 0.20]`):** `1.7610 bits` (norm `0.8805`); Policy Action ลด JSD สู่ Best-Case จาก `0.4065 → 0.053 bits` ใน 5 ปี
  - **Mutual Information (`I(X; log1p(GHG))`):** `Log Waste Density = 1.1989 bits` (`|r|=0.8736`), `Open Burning Proxy = 0.2592 bits`, `Collection Rate = 0.2280 bits`
  - **55-Yr EDGAR Dynamics (`LAO 1970–2024`):** `8.65 → 191.57 Gg` (`22.15x`), Modern Drift `+6.14%/yr`, Modern Vol `1.74%/yr`, `PE3 = 0.8688`, `Hurst R/S = 0.9579` (`lag1 AC = +0.752`)
  - **Calibrated SDE Params (`ASEAN 1995–2024`):** `sigma_W = 2.92%/yr`, Jump Rate `lambda = 0.069/yr`, `mu_J = +0.06%`, `sigma_J = 4.47%`, `OU(theta=0.80, sigma=2.5%)`
  - **SDE Survival `S(t < 29.40)` & Tail Risk (Yr 15):** Low `S(5y)=99.24%, S(15y)=30.9%` (`VaR95=35.80, CVaR95=37.51, Lambda=+0.0131`) | BAU `S(5y)=16.90%, S(15y)=0.0%` (`Cross P50=3.75y, VaR95=53.83, CVaR95=56.37, Lambda=+0.0399`) | High `S(5y)=6.54%, S(15y)=0.0%` (`Cross P50=3.25y, VaR95=65.62, CVaR95=68.93, Lambda=+0.0526`)
  - **Vasicek Differential Entropy Growth (`t=1 → 15`):** Low `1.94 → 3.75 bits`, BAU `2.02 → 4.31 bits`, High `2.01 → 4.60 bits`
- **Portable Geo-Climate Engine (`v0.7-geo-climate-engine`, [phase2_geo_climate_engine_report.md](ds-pipeline/data/processed/phase2_geo_climate_engine_report.md)):**
  - **Leave-One-Climate-Zone-Out (`Core_5`):** Tropical `R² = 0.8148`, Arid `0.8408`, Temperate `0.7195`, Boreal `0.4791`
  - **Teleportation Counterfactual (Yr 15 Stock / Decay Flux):** Tropical `324.8 t/km²` (`21.4 t/y`), Temperate `428.6` (`17.1`), Arid `504.6` (`14.1`), Boreal Siberia `610.0 t/km²` (`10.2 t/y`)
  - **10 Global Cities + Global Smoke Test:** `126/126` ประเทศรันผ่านครบ, `Policy Yr15 <= BAU Yr15` ทุกเมือง (`Moscow 844.7 → 568.7`, `Kemerovo Siberia 318.9 → 209.8`, `Seattle 752.8 → 584.4`, `Bangkok 512.6 → 483.9`, `Hanoi 343.6 → 283.7`), และเวียงจันทน์คงค่าเดิม `100%` (`<= 0.005`)

---

## 3. โครงสร้างไฟล์หลักที่มีอยู่ตอนนี้

- **Plan, Engine & Scripts:** [PROJECT_PLAN.md](PROJECT_PLAN.md), [geo_waste_engine.py](ds-pipeline/engine/geo_waste_engine.py), `ds-pipeline/scripts/00_`..`05_`, [06_run_geo_climate_engine.py](ds-pipeline/scripts/06_run_geo_climate_engine.py)
- **Processed Outputs & Reports:** `clean_merged_dataset.csv`, `vientiane_reference.json`, `stress_test_results.json`, `entropy_stochastic_results.json`, `geo_climate_engine_results.json`, `phase1_..phase2_*.md`
- **Web Handoff:** [model_artifacts.json](web-simulator/src/data/model_artifacts.json) (ไม่ถูกแก้), [geo_engine_presets.json](web-simulator/src/data/geo_engine_presets.json) (`10` เมืองโลก), [WEB_HANDOFF_SPEC.md](web-simulator/WEB_HANDOFF_SPEC.md)
- **Presentation Assets (`presentation-assets/`):** `01_`–`12_geo_climate_engine_portability.png` (`12` ไฟล์ 300 DPI) + `presentation_script_10slides.md` + `summary_report.md` + `story_and_methodology_plain.md`
- **Team Handoff Export (reproducible via `04_`):** `handoff-bundle/` และ `sic-waste-simulator-handoff.zip`
