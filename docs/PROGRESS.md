# Project Progress & Baseline Checkpoint (`sic-waste-simulator`)

**โปรเจกต์:** Cross-Regional Waste Density & Waste-Sector Emission Simulator (ศูนย์ SIC 2026 — *"Innovation for Better Society"*)
**Branches / Tags:** `main` (`v1.7-ds-hardened` → `v2.0-model-ready` → `v2.1.0` *[superseded]* → **`v2.2.0` Final Freeze**) | See [MODEL_CARD_V2.md](../ds-pipeline/waste_model/MODEL_CARD_V2.md) for the **Primary `v2.2.0` Physical Model** (`make run-v2`)

> **v2.2.0 Model Freeze Verification Summary (`All 126` Primary):** `R²(log1p) = 0.7776`, `Pearson r = 0.887`, `MedAPE = 42.88%`, `Lao PDR = 0.907x`, global median model/observed ratio `0.817x` (input-only provenance `115` countries: `R² = 0.7694`; target-audited non-primary `119` sensitivity: `R² = 0.8004`). Vientiane Field 2024 (`1,167 t/d`, `1,028,914` pop, `3,920 km²`): `BAU` Yr 15 **`102.90 t CO₂e/km²/yr`** (Cum `5,501 kt CO₂e`, overflow Yr 6 `2.36 Mt`); `PWMP No-LFG` `122.46 t CO₂e/km²/yr` (Cum `6,636 kt CO₂e`); `PWMP + 50% LFG` `106.94 t CO₂e/km²/yr` (Cum `5,475 kt CO₂e`); `Integrated Policy` `85.22 t CO₂e/km²/yr` (Cum `4,753 kt CO₂e`); `Integrated Zero-Overflow` **`68.02 t CO₂e/km²/yr`** (Cum `4,229 kt CO₂e`, `0 t` overflow, **15-yr abatement `1,272 kt CO₂e`** vs BAU).
>
> *Superseded `v2.1.0` Freeze Note (historical reference only):* Previously reported `R²(log1p) = 0.7976`, `r = 0.8979`, `MedAPE = 41.06%`, `Lao PDR = 0.942x`, Vientiane `BAU` Yr 15 `104.26 t/km²/yr`, and `Zero-Overflow` `68.05 t/km²/yr`; superseded by `v2.2.0` calibration & full bundle parity (`47` unit, parity, and link checks).

---

## 1. สถานะรายเฟส (Milestone Status)

| เฟส | สถานะ | ผลลัพธ์สำคัญ |
|---|---|---|
| **Phase 1: Data Acquisition & Scale Gate** | **Done** | ดึงข้อมูลจริง 100% จาก World Bank (*What a Waste 2.0* + Open Data API 2015–2024) และ EDGAR 2025 AR5 GHG / CH4 + v8.1 AP PM2.5 (`4.C`) พร้อมรายงาน [phase1_data_gate_report.md](reports/phase1_data_gate_report.md) |
| **Phase 2: Cleaning, Modeling & 6-Axis Stress Test (v2 Full-Scope)** | **Done** | อัปเกรด K-Means (`k=3`) + Cross-Regional Benchmark + Ridge (`B_phys_5`) + Unified `t=0` + 5-Yr Policy Ramp-Up + Mass Balance + IPCC FOD Legacy Decay + Multi-Pollutant Air Layer (`PM2.5/PM10/BC/CO` + Dry-Season `2.0x`) + Dual Vientiane Spatial Views + 6-Axis Stress Test |
| **Advanced Math: Entropy & Field-Calibrated Jump-Diffusion SDE** | **Done** | วิเคราะห์ Shannon Entropy (`126` ประเทศ), JSD Distance สู่ Best-Case, Mutual Information (bits), 55-Yr EDGAR Dynamics (`1970–2024`, PE3/Spectral/Hurst R/S) และ Merton Jump-Diffusion + OU SDE `5,000` เส้นทาง × `180` เดือน (`VaR_95`, `CVaR_95`, Survival `S(t)`, Vasicek `h(E_t)`, Lyapunov) ใน [phase2_entropy_stochastic_report.md](reports/phase2_entropy_stochastic_report.md) |
| **Portable Geo-Climate Engine (`feat/geo-climate-engine`)** | **Done** | แยกโมดูล [geo_waste_engine.py](../ds-pipeline/engine/geo_waste_engine.py) (`Core_5` คงที่ + 6 ตัวแปรภูมิภาค: IPCC `k`, องค์ประกอบท้องถิ่น, `LFG Capture`, `WTE` vs เผา, ฤดูกาล/หิมะ/ซีกโลก, `SP.URB.GROW`) ทดสอบ `10` เมืองโลก + `126/126` ประเทศผ่านครบ & ตรงกับเวียงจันทน์เดิม `100%` (`<= 0.005`) |
| **Web Handoff Package (`web-simulator/`)** | **Done (Schema + Parity Verified)** | ส่งมอบ [model_artifacts.json](../web-simulator/src/data/model_artifacts.json) (`18` keys + `scientific_hardening`, `95% Param CI` + `Full Pred PI`) + [model_artifacts.schema.json](../web-simulator/model_artifacts.schema.json) (Draft-07 nested) + [geo_engine_presets.json](../web-simulator/src/data/geo_engine_presets.json) (`P95` flags) + [WEB_HANDOFF_SPEC.md](../web-simulator/WEB_HANDOFF_SPEC.md) |
| **Scientific Hardening & QA Certification (`v1.1–v1.2`)** | **Done** | เพิ่มโมดูล [ipcc_fod_process.py](../ds-pipeline/engine/ipcc_fod_process.py) (mass-conserved + wood pool), สคริปต์ [07_scientific_hardening.py](../ds-pipeline/scripts/07_scientific_hardening.py) (`Area-Decoupled CV R²=0.8401`, True IPCC Tier-2 + 16-pt trajectories, `95% Param CI` vs `Full Pred PI`, `P95=1,014.49`), [MODEL_CARD.md](../MODEL_CARD.md), กราฟ `13_` และชุดทดสอบอัตโนมัติใน `tests/` |
| **Presentation Charts & Team Zip Bundle** | **Done** | กราฟ 300 DPI `13` รูป (`01_`–`13_`) + [summary_report.md](../presentation-assets/summary_report.md) + [story_and_methodology_plain.md](../presentation-assets/story_and_methodology_plain.md) + แพ็ก `.zip` (ลบบทพูดออกชั่วคราวตามคำสั่ง) |
| **Phase 3: Interactive Web Simulator DS Dashboard (`v2.2.0`)** | **Done** | พัฒนา `web-simulator/` (React 19 + Vite + TypeScript + Tailwind v4 + ECharts + MapLibre GL + EN/ไทย/ລາວ + Offline SVG map fallback + Live NASA POWER click relocation) บน pure-TS engine (`tests/test_web_v2_parity.py` Python↔TS parity; อัปเกรดจาก `v2.1.0` ที่ถูกแทนที่แล้ว) พร้อมส่งออกผ่าน [09_export_v2_web_bundle.py](../ds-pipeline/scripts/09_export_v2_web_bundle.py) โดยคง `WEB_HANDOFF_SPEC.md` & `model_artifacts.schema.json` เดิมครบถ้วน |

---

## 2. ตัวเลขฐานที่ยืนยันแล้ว (Legacy `v1.7-ds-hardened` — superseded by `v2.2.0`)

> [!warning] Legacy reference only
> ตัวเลขในหัวข้อนี้เป็นผลอ้างอิงย้อนหลังของ `v1.7-ds-hardened` เพื่อ audit trail เท่านั้น
> **ค่าที่ใช้จริงคือ `v2.2.0`** (`R²(log1p) = 0.7776`, `MedAPE = 42.88%`, BAU Yr15 `102.90 t CO₂e/km²/yr`, Zero-Overflow `68.02`) — ดูหัว note และ [MODEL_CARD_V2.md](../ds-pipeline/waste_model/MODEL_CARD_V2.md)

- **ชุดข้อมูลคลีน:** [clean_merged_dataset.csv](../ds-pipeline/data/processed/clean_merged_dataset.csv) = **`126` ประเทศ × `42` คอลัมน์** (**`78` ประเทศมี EDGAR v8.1 PM2.5 `4.C`** หลังคงค่า `NaN` แท้จริงแทนการถม `0.0`; `98` ประเทศมี `msw_survey_year >= 2013`; `119` ประเทศมีองค์ประกอบขยะอินทรีย์)
- **K-Means Clustering (`k=3`, `C2_4feat_core`):**
  - Silhouette Score = **`0.3277`** | PCA 2D Variance Explained = **`85.0%`** (`57.57% + 27.47%`) | 80% Subsample ARI = **`0.8029`**
  - Cluster 0 (`High-Control`, $n=28$): `JPN, KOR, SGP` (Median GHG = `21.231`, เลือกจากค่าเฉลี่ย `pct_controlled` สูงสุด)
  - Cluster 1 (`Low-Density`, $n=47$): `LAO, KHM, IND` (Median GHG = `2.754`)
  - Cluster 2 (`High-Stress`, $n=51$): `THA, VNM, PHL, IDN` (Median GHG = `29.398`)
  - **Global Empirical Reference (`empirical_critical_reference`, Cluster 2 Median):** **`29.398` tons CO2e / km2 / yr** (Early Warning P25 = **`17.122`**; ไม่ใช่จุดตัดเชิงทฤษฎีตายตัว)
  - **Cross-Regional Benchmark (`benchmarks.regional_summary`):** ครอบคลุม 7 ภูมิภาค World Bank + กลุ่ม `ASEAN_PEERS`
- **Primary Model (`Ridge`, $\alpha=2.0$, `log1p`, 5-Fold Repeated CV 10 รอบ):**
  - `CV R² (log)` = **`0.7761 ± 0.0642`** (`Train R² = 0.8237`, `CV Med APE = 42.4%`)
  - Standardized Coefs: `log_waste_density` **`+1.3762`**, `pct_controlled` **`-0.2771`**, `collection_rate` `+0.2436`, `pct_landfill` `+0.1216`, `pct_open_dump` `+0.0856`
  - **Leave-Laos-Out:** จริง `0.6388` vs ทำนาย `0.6468` (พลาด **`1.25%`**)
  - **Leave-EAS-Out (ถอดเอเชียตะวันออก/อาเซียน 22 ประเทศ):** `LORO R² = 0.8892`, ทำนายลาวแบบ Blind พลาด **`6.84%`**
- **Multi-Pollutant Open-Burning Air Layer (`Bottom-Up Physics: Wiedinmyer 2014 / IPCC 2006`):**
  - Emission Factors (per ton burned waste): **`PM2.5` = `9.8 kg`**, **`PM10` = `11.9 kg`**, **`BC` = `0.65 kg`**, **`CO` = `38.0 kg`** + **Dry-Season Peak = `2.0x`** (ใช้หลัง EDGAR `4.C` regression ดิบ `N=78` ติดลบ `CV R² = -0.2097`)
  - Single-country consistency check บนข้อมูลลาว: `3.810` vs EDGAR `3.747 kg/km2/yr` (`1.68%`; หมายเหตุ: ไม่ใช่ physics validation เนื่องจากสเกล Bottom-up ให้ค่าสูงกว่า EDGAR `4.C` ในเพื่อนบ้านอาเซียน ~`3.8x–36.9x` และค่ากลางโลก ~`5.25x`)
- **Vientiane 15-Year v2 Simulations (Unified `t=0`, 5-Yr Ramp-Up, Mass Balance `od+lf+ctrl <= 1.0`, Dynamic `c(t)`, IPCC FOD `t1/2 = 4y/12y`, 100-yr Spin-Up):**
  - **Vientiane Prefecture (`3,920 km²`, `997,000` pop, `162.5 kg/km²/day`):**
    - Unified `t=0`: **`24.68 t CO2e/km²/yr`**, **`137.18 kg PM2.5/km²/yr`**
    - Year 15 Ridge (`Legacy FOD` / Benchmark Crossing Yr / PM2.5 / Dry Peak):
      - **Low (`Policy Action`):** `30.21` (`27.65` / **`13.71y`** / `33.7` / `67.4`)
      - **Mid (`Vientiane BAU`):** `45.60` (`46.08` / **`3.94y`** / `274.9` / `549.7`)
      - **High (`Urban Stress`):** `55.28` (`58.74` / **`3.35y`** / `644.6` / `1,289.1`)
    - **Social Co-Benefits (`Low Policy` vs `BAU`, 15y `t=1..15`):** **`+9.77 ปี` bought back**, **`570,948 t CO2e`** (`~8,275 cars/yr`), **`~6,646–23,737 t PM2.5`** (EF `[7.0..25.0 kg/t]`, ค่ากลาง **`9,305.0 t`**), **`1,671,998 t` uncollected waste avoided**
  - **4-District Urban Core (`348 km²`, `380,000` pop, `697.65 kg/km²/day`):**
    - Unified `t=0`: **`84.39 t CO2e/km²/yr`** (เกิน Global Empirical Critical Benchmark `29.398` ตั้งแต่ปี 0), **`588.94 kg PM2.5/km²/yr`**
    - Year 15 Ridge (`Legacy FOD` / PM2.5 / Dry Peak): Low `102.88` (`94.29` / `144.8` / `289.6`), BAU `154.24` (`156.47` / `1,180.0` / `2,360.0`), High `186.58` (`199.25` / `2,767.2` / `5,534.4`)
    - **Social Co-Benefits (`Low Policy` vs `BAU`, 15y `t=1..15`):** **`170,844 t CO2e`** (`~2,476 cars/yr`), **`~2,533–9,047 t PM2.5`** (EF `[7.0..25.0 kg/t]`, ค่ากลาง **`3,546.5 t`**), **`637,258 t` uncollected waste avoided**
- **6-Axis Volatility Stress Test (`v0.8`):**
  - Simplex-Constrained Noise Sweep (30 trials/level): Ridge `CV R²` = `0.7778` (`±0%`) → `0.7766` (`±5%`) → **`0.7595` (`±20%`)** → `0.6462` (`±50%`)
  - Bootstrap (`B=1,000`): `log_waste_density` sign `100.0%`, `pct_controlled` `99.4%`, Global Empirical Critical Benchmark 95% CI `[19.71, 41.43]`
  - Cluster Stability (`±20%` Simplex noise): 80% Subsample `ARI = 0.8029` | Noise `ARI = 0.7898` (`LAO 100%`, `JPN 100%`, `SGP 94%`)
  - Recent Vintage Only (`msw_survey_year >= 2013`, $N=98$): `CV R² = 0.7341`, LAO LLO error `13.01%`
  - **Out-of-Fold Temporal Drift (`5x10` Repeated CV, 2018 → 2022 → 2024):** **`R² = 0.7773 → 0.7453 → 0.7292`**
  - Vientiane Monte Carlo (`2,000` paths, Moderate Volatility, Simplex + Ramp-Up + Dynamic `c(t)`): 15-Yr Breach Prob = Low **`60.1%`**, BAU **`95.0%`**, High **`98.6%`**
- **Information-Theoretic Entropy & Merton Jump-Diffusion + OU SDE (`5,000` Paths × `180` Months, สอบเทียบจาก EDGAR `1995–2024` & WB `2015–2024`):**
  - **Vientiane Baseline Entropy (`[0.20, 0.50, 0.10, 0.20]`):** `1.7610 bits` (norm `0.8805`); Policy Action ลด JSD สู่ Best-Case จาก `0.4065 → 0.0531 bits` ใน 5 ปี
  - **Mutual Information (`I(X; log1p(GHG))`):** `Log Waste Density = 1.1989 bits` (`|r|=0.8736`), `Open Burning Proxy = 0.2592 bits`, `Collection Rate = 0.2280 bits`
  - **55-Yr EDGAR Dynamics (`LAO 1970–2024`):** `8.65 → 191.57 Gg` (`22.15x`), Modern Drift `+6.14%/yr`, Modern Vol `1.74%/yr`, `PE3 = 0.8688`, `Hurst R/S = 0.9579` (`lag1 AC = +0.752`)
  - **Calibrated SDE Params (`ASEAN 1995–2024`):** `sigma_W = 2.92%/yr`, Jump Rate `lambda = 0.069/yr`, `mu_J = +0.06%`, `sigma_J = 4.47%`, `OU(theta=0.80, sigma=2.5%)`
  - **4-Simplex SDE Unconditional Survival `S(t < 29.40)` & Tail Risk (Yr 15, `simplex_invariance_max_err = 4.44e-16`):** Low `S(5y)=98.84%, S(10y)=74.8%, S(15y)=31.38%` (`Cross P50=12.67y [8.08y–>15y], VaR95=35.812, CVaR95=37.528, Lambda=+0.0131`) | BAU `S(5y)=18.24%, S(10y)=0.08%, S(15y)=0.0%` (`Cross P50=3.75y [2.42y–5.67y], VaR95=53.85, CVaR95=56.492, Lambda=+0.0399`) | High `S(5y)=6.08%, S(15y)=0.0%` (`Cross P50=3.17y [2.08y–4.67y], VaR95=65.593, CVaR95=68.901, Lambda=+0.0526`)
  - **Vasicek Differential Entropy Growth (`t=1 → 15`):** Low `1.95 → 3.75 bits`, BAU `2.04 → 4.29 bits`, High `2.02 → 4.62 bits`
- **Portable Geo-Climate Engine (`v0.8-audit-verified`, [phase2_geo_climate_engine_report.md](reports/phase2_geo_climate_engine_report.md)):**
  - **Leave-One-Climate-Zone-Out (`Core_5`):** Tropical (`n=57`) `R² = 0.8148`, Arid (`n=19`) `0.8363`, Temperate (`n=42`) `0.6725`, Boreal (`n=8`) `0.4791`
  - **Teleportation Counterfactual (Yr 15 Un-Decayed Stock / Yr 0 Decay Flux / Yr 15 Legacy GHG, 100-yr Spin-Up):** Tropical `331.0 t/km²` (`Yr0 flux 24.4 t/y`, `Yr15 Legacy 46.08`), Temperate `444.1` (`22.2 t/y`, `45.78`), Arid `536.6` (`20.3 t/y`, `45.59`), Boreal Siberia `689.1 t/km²` (`17.2 t/y`, `45.36`)
  - **10 Global Cities + Global Smoke Test:** `126/126` ประเทศรันผ่านครบ (รวม 14 ประเทศ `disposal=0` ไร้ปัญหา `-35%` cliff / `1e-9` blow-up), `Policy Yr15 <= BAU Yr15` ทุกเมือง (`Moscow 844.7 → 568.7`, `Bangkok 774.4 → 530.5`, `Hanoi 422.4 → 283.7`, `Seattle 752.8 → 584.4`, `Yokohama 394.8 → 392.7`, `Kemerovo Siberia 318.9 → 209.8`), และเวียงจันทน์คงค่าเดิม `100%` (`<= 0.005`)

- **Key caveats (`v1.7` audit, still valid for v2.2.0 validation):** Ridge export = **conditional median** (`expm1`), not conditional mean; Duan smearing audit = **`1.2161 ± 0.0179`**; area-decoupled `Total GHG ~ Total MSW` `CV R² = 0.8401` with **`partial r = 0.7926`** after `log1p(Area)`; per-ton intensity `R² = 0.1307` → **scenario explorer, not causal**.
- **Scientific Hardening (`v1.7-ds-hardened`, [phase2_scientific_hardening_report.md](reports/phase2_scientific_hardening_report.md)):**
  - **Area-Decoupled, `11`-Spec Confounder & Duan/GLM Audits (Nested `RidgeCV`, `5×10` CV):** `Total GHG ~ Total MSW + mgmt4` ได้ **`CV R² = 0.8401 ± 0.0536`** (`r = 0.9094`, ลดความกังวลเรื่อง shared-denominator coupling โดยมี `partial r` หลังคุม `log1p(Area)` = **`0.7926`** และ `non-microstate n=107 r=0.8564`), `+ Income Tiers = 0.7821` (`pct_controlled = -0.2921`, `collection_rate` ลด `59.9%` จาก `+0.2436 → +0.0977`), `+ GDP = 0.7841`, `+ Full Confounders (log1p GDP + DisposalOnly + WhereMissing + VintageGap) = 0.7832` (`collection_rate` ลด `72.9%` เหลือ `+0.0659`), `+ WB Regions = 0.7594`, `Mass Intensity GHG/ton = 0.1307`; พร้อมระบุ **Laos Measurement Gap (`4.42x`)**: ฐานชาติลาว (`At disposal site`) = `0.1447` vs เวียงจันทน์ `0.6389 kg/cap/day` (`19` ประเทศวัดที่บ่อ, `28` สำรวจก่อน `2013`). **Duan Smearing (`1.2161 ± 0.0179`) & GLM Benchmark:** เพิ่ม non-microstate `n=112` `R²_orig` จาก `0.5084 → 0.5979`, แต่บน all-126 เกิด residual heteroscedasticity (`pooled R²_orig`: `Ridge Med +0.0136`, `Duan -0.1781`, `Gamma GLM -1.0576`, `Tweedie p=1.5 -5.9602`) จึงคง conditional median (`expm1`) เป็นหลักสำหรับเส้นเปรียบเทียบเวียงจันทน์ (`Med APE 42.7%`, `CV R² log1p = 0.7761`).
  - **4-Simplex Tornado & Small-Base FOD Guard (`v1.7-ds-hardened`):** Tornado ปรับสัดส่วนบน 4-Simplex `[od, lf, ctrl, unacc] == 1.0`, `geo_waste_engine.py` กันเคส `disposal_base < 0.05` (`DEU/BEL/JPN`) ไม่ให้ดีดตัวจาก `flux_0` เล็กจัด, และ `01_data_gate_audit.py` ใช้ `min_count=1` ตรงกับ `01_prepare_data.py` (`N = 78` PM2.5)
  - **True IPCC Tier-2 FOD Cross-Check (Mass-Conserved `DOC, DOCf=0.5, MCF, F=0.5, 16/12, GWP=28`, wood pool `DOC=0.43, k=0.035`):** Laos national check `0.7746` vs EDGAR `0.6388` (`+21.26%`, ภายใน `±30%`); Prefecture Low `33.25 → 31.01` (vs Ridge **`30.21`**, `95% Param CI [24.23–36.89]`, `Full 95% Pred PI [5.19–112.82]`), BAU `33.25 → 62.07` (vs Ridge **`45.60`**, `95% Param CI [34.69–59.38]`, `Full 95% Pred PI [8.42–169.17]`), High `33.25 → 80.82`, Avoided Process GHG **`944,171 t`** (`~13,684 cars/yr`); Urban Core Avoided **`359,853 t`** (`~5,215 cars/yr`)
  - **Training Domain & Extrapolation Bounds (`N=126`):** `P95 = 1,014.49 kg/km²/day` (มีเพียง `7` microstates เกิน P95: `MAC, HKG, SGP, BMU, MLT, MDV, BRB`; non-microstate สูงสุดคือ `NLD 716.47`) — เวียงจันทน์ทั้ง 2 สเกล (`162.5` & `697.65`) เริ่มต้นในเกณฑ์ `within_training_p95` แต่ **Urban Core ข้าม P95 ที่ Year 9 ใน BAU (`1,397.82`) และ Year 6 ใน Urban Stress (`1,841.93`)** (Policy คงต่ำกว่าที่ `1,011.88`) ส่วนเมืองใหญ่ (`Bangkok/Hanoi/Seattle/Moscow`) ติดป้าย `high_density_extrapolation_warning`

---

## 3. โครงสร้างไฟล์หลักที่มีอยู่ตอนนี้

- **Plan, Model Card, Engine & Scripts:** [PROJECT_PLAN.md](PROJECT_PLAN.md), [MODEL_CARD.md](../MODEL_CARD.md), [geo_waste_engine.py](../ds-pipeline/engine/geo_waste_engine.py), [ipcc_fod_process.py](../ds-pipeline/engine/ipcc_fod_process.py), `ds-pipeline/scripts/00_`..`08_export_handoff_bundle.py`, `Makefile`
- **Data Layout (Separated by Source & Stage — [data/README.md](../ds-pipeline/data/README.md)):**
  - `ds-pipeline/data/raw/worldbank_what_a_waste/` (`wb_what_a_waste_country.csv`, `wb_what_a_waste_city.csv`), `worldbank_open_data/` (`wb_open_data_latest.csv`), `edgar_jrc/` (`EDGAR_*.zip`/`.xlsx`, gitignored) + [MANIFEST.json](../ds-pipeline/data/raw/MANIFEST.json)
  - `ds-pipeline/data/processed/` (`clean_merged_dataset.csv` `126×42` + 6 JSON outputs)
  - `ds-pipeline/data/exports/` (`vientiane_15yr_scenarios.csv`, `cross_regional_benchmarks.csv`, `laos_and_peers_benchmark.csv`, `social_co_benefits_summary.csv`)
- **Google Colab Notebooks (`v1.6-colab-ready`):** `notebooks/` = **`8`** multi-cell Google Colab / Jupyter notebooks (`00_fetch_raw_data`, `01a_data_gate_audit`, `01b_prepare_data`, `02_train_and_export`, `03_stress_test_volatility`, `05_entropy_and_stochastic_math`, `06_run_geo_climate_engine`, `07_scientific_hardening`) พร้อม badge Open in Colab — `02/03/06/07` รัน Offline ได้ทันทีหลัง `git clone`, ส่วน `01a/01b/05` ต้องดึง raw WB/EDGAR ผ่าน `00_` ก่อน
- **Technical Reports:** `docs/reports/phase1_..phase2_*.md`
- **Web Handoff & Schema:** [model_artifacts.json](../web-simulator/src/data/model_artifacts.json) (`18` keys), [model_artifacts.schema.json](../web-simulator/model_artifacts.schema.json), [geo_engine_presets.json](../web-simulator/src/data/geo_engine_presets.json) (`10` เมืองโลก + `P95` bounds), [WEB_HANDOFF_SPEC.md](../web-simulator/WEB_HANDOFF_SPEC.md)
- **Presentation Assets & Tests:** `presentation-assets/charts/01_`–`13_scientific_hardening_ipcc_and_decoupling.png` (`13` ไฟล์ 300 DPI) + [summary_report.md](../presentation-assets/summary_report.md) + [story_and_methodology_plain.md](../presentation-assets/story_and_methodology_plain.md) + `tests/` (`unittest` อัตโนมัติ)
- **Team Handoff Export (reproducible via `08_export_handoff_bundle.py` / `make bundle`):** `handoff-bundle/` และ `sic-waste-simulator-handoff.zip`
