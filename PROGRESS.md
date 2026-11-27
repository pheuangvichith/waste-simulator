# Project Progress & Baseline Checkpoint (`sic-waste-simulator`)

**โปรเจกต์:** Cross-Regional Waste Density & Waste-Sector Emission Simulator (ศูนย์ SIC 2026 — *"Innovation for Better Society"*)
**Baseline Tag:** `v0.2-ds-baseline` (Branch: `main`)

---

## 1. สถานะรายเฟส (Milestone Status)

| เฟส | สถานะ | ผลลัพธ์สำคัญ |
|---|---|---|
| **Phase 1: Data Acquisition & Scale Gate** | **Done** | ดึงข้อมูลจริง 100% จาก World Bank (*What a Waste 2.0* + Open Data API 2015–2024) และ EDGAR 2025 AR5 GHG / CH4 + v8.1 AP PM2.5 (`4.C`) พร้อมรายงาน [phase1_data_gate_report.md](ds-pipeline/data/processed/phase1_data_gate_report.md) |
| **Phase 2: Cleaning, Modeling & 6-Axis Stress Test** | **Done** | เทรน K-Means (`k=3`) + Ridge (`B_phys_5`) + IPCC/Wiedinmyer PM2.5 Physics Engine + ตรวจสอบความทนทาน 6 แกน + ส่งออก `model_artifacts.json` และกราฟ 300 DPI 8 รูป |
| **Phase 3: Interactive Web Simulator (`web-simulator/`)** | **Pending** | สร้าง React + TypeScript + Vite + Tailwind Client-Side Simulator อ่านจาก `web-simulator/src/data/model_artifacts.json` |
| **Phase 4: QA, Deployment & Slide Summary** | **Pending** | Unit Test เทียบเลข Python == TypeScript, Deploy พร้อมโหมด Offline และสรุป `presentation-assets/summary_report.md` |

---

## 2. ตัวเลขฐานที่ยืนยันแล้ว (Verified Baseline Metrics — `v0.2-ds-baseline`)

- **ชุดข้อมูลคลีน:** `ds-pipeline/data/processed/clean_merged_dataset.csv` = **`126` ประเทศ × `38` คอลัมน์** (`81` ประเทศมีข้อมูล EDGAR v8.1 PM2.5 `4.C`)
- **K-Means Clustering (`k=3`, `C2_4feat_core`):**
  - Silhouette Score = **`0.3277`** | PCA 2D Variance Explained = **`85.0%`** (`57.6% + 27.5%`)
  - Cluster 0 (`Best-Case`, $n=28$): `JPN, KOR, SGP`
  - Cluster 1 (`Transition`, $n=47$): `LAO, KHM, IND`
  - Cluster 2 (`Critical`, $n=51$): `THA, VNM, PHL, IDN`
  - **Critical Tipping Point (Cluster 2 Median):** **`29.40` tons CO2e / km2 / yr** (Early Warning P25 = **`17.12`**)
- **Primary Model (`Ridge`, $\alpha=2.0$, `log1p`, 5-Fold Repeated CV 10 รอบ):**
  - `CV R² (log)` = **`0.7761 ± 0.0642`** (`Train R² = 0.8237`, `CV Med APE = 42.4%`)
  - Standardized Coefs: `log_waste_density` **`+1.3762`**, `pct_controlled` **`-0.2771`**, `collection_rate` `+0.2436`, `pct_landfill` `+0.1216`, `pct_open_dump` `+0.0856`
  - **Leave-Laos-Out:** จริง `0.6388` vs ทำนาย `0.6468` (พลาด **`1.25%`**)
  - **Leave-EAS-Out (ถอดเอเชียตะวันออก/อาเซียน 22 ประเทศ):** `LORO R² = 0.8892`, ทำนายลาวแบบ Blind พลาด **`6.84%`**
- **Open-Burning PM2.5 Physics Layer (EF = `9.8 kg PM2.5 / ton`):**
  - สอบเทียบกับ สปป.ลาว EDGAR v8.1 `4.C`: จริง `3.747` vs ฟิสิกส์ `3.810 kg/km2/yr` (พลาด **`1.68%`**)
- **6-Axis Volatility Stress Test:**
  - Noise ±20%: Ridge `CV R² = 0.7598` (ที่ ±50%: `0.6453`)
  - Bootstrap (`B=1,000`): `log_waste_density` sign stability `100.0%`, `pct_controlled` `99.4%`, Tipping Point 95% CI `[19.71, 41.43]`
  - Cluster 80% Subsample ARI = **`0.8029`** (ที่ Noise ±20%: ARI `0.812`, `LAO` retention `100.0%`)
  - Temporal Drift (2018 -> 2022 -> 2024): `R² = 0.8281 -> 0.8013 -> 0.7881`
  - Vientiane 15-Year Projections (`3,920 km2`, `997k` pop, `162.5 kg/km2/day`): BAU ชน Tipping Point ใน **`5.96` ปี** (Monte Carlo 2,000 เส้นทาง Moderate Volatility: โอกาสชนใน 15 ปี = **`84.5%`** vs Policy Action = **`30.5%`**)

---

## 3. โครงสร้างไฟล์หลักที่มีอยู่ตอนนี้

- **Plan & Scripts:** `PROJECT_PLAN.md`, `ds-pipeline/requirements.txt`, `ds-pipeline/scripts/00_fetch_raw_data.py`, `ds-pipeline/scripts/01_data_gate_audit.py`, `ds-pipeline/scripts/01_prepare_data.py`, `ds-pipeline/scripts/02_train_and_export.py`, `ds-pipeline/scripts/03_stress_test_volatility.py`
- **Processed Outputs & Reports:** `ds-pipeline/data/processed/clean_merged_dataset.csv`, `vientiane_reference.json`, `stress_test_results.json`, `phase1_data_gate_report.md`, `phase2_modeling_report.md`, `phase2_stress_test_report.md`
- **Web Artifact:** `web-simulator/src/data/model_artifacts.json`
- **Presentation Charts (`presentation-assets/`):** `01_eda_waste_vs_emissions.png` ถึง `08_stress_test_vientiane_montecarlo_fan.png` (8 ไฟล์ 300 DPI)

---

## 4. Audit Watchlist (จุดที่พร้อมแตก Branch แก้/ต่อยอด)

1. **Waste Stock & Legacy Decay ($W_{\text{cum}}(t)$ / อายุขยะในหลุม):** เพิ่มการคำนวณขยะสะสมตามสมการข้อ 3.2 และ First-Order Decay ($t_{1/2} \approx 4\text{–}10$ ปี) รวมถึงยอดสะสม GHG ตลอด 15 ปี
2. **Unified `t = 0` Start + Policy Ramp-Up:** ปรับเส้น Vientiane 3 ระดับ (Low / Mid / High) ให้เริ่มจากจุดฐานจริงเดียวกันที่ปี 0 แล้วค่อยๆ ปรับนโยบายในช่วงปีที่ 1–5
3. **Data Vintage Sensitivity Check:** ทดสอบตัดประเทศที่ข้อมูล *What a Waste 2.0* เก่ากว่าปี 2013 เพื่อยืนยันความเสถียรของโมเดล
4. **Stress-Test Precision Fixes:** ปรับ Noise 0% ใน Axis 1 ให้ใช้ 30 fold splits เท่ากับระดับ 5%–50%, และล็อกเงื่อนไข Simplex (`sum <= 1.0`) ใน Axis 6 Monte Carlo
5. **Simulator UX Guardrail for `collection_rate`:** ในหน้าเว็บต้องผูกการขยายอัตราเก็บขยะควบคู่กับระบบคัดแยก/ฝังกลบมาตรฐาน เพื่อไม่ให้เกิดภาพลวงตาเมื่อขยับ Slider เดี่ยว
