# SIC Center 2026 — Master Presentation & Verified Numerical Report (`v0.4-ds-handoff-ready`)

**Project Title:** *Cross-Regional Waste Density & Waste-Sector Emission Simulator*
**Competition:** SIC Center 2026 — Theme: *"Innovation for Better Society"* (Faculty of Natural Sciences / Parkson Finals)
**Key Dates:** Deck Submission **04/12/2026** | Semi-Finals Pitch **09/12/2026** (10 min pitch + 5 min Q&A) | Finals **12/12/2026**
**Single Source of Truth:** All numbers in this report match `web-simulator/src/data/model_artifacts.json` and `ds-pipeline/data/processed/stress_test_results.json` 100%.

---

## 1. 10-Slide Pitch Deck Blueprint (10-Minute Structure)

| Slide | Section / Mandatory Criterion | Core Message & Talking Points | Exact Numbers to Highlight | Presentation Visual (`presentation-assets/`) |
|---|---|---|---|---|
| **1** | **Title & Hook** | Frame Vientiane's invisible urban ticking clock: rapid urbanization doubles per-km² waste density faster than collection/treatment infrastructure adapts. | Vientiane Prefecture **`162.5 kg/km²/day`** vs 4-District Urban Core **`697.65 kg/km²/day`** (`4.3x` higher); **BAU Tipping Point in `3.94` years**. | Custom Cover + Web Simulator screenshot |
| **2** | **Problem Significance** | Why cities cannot wait: under Business-As-Usual, unmanaged dumping (`20%`) and informal open burning (`23.6%`) drive compounding methane (`CH4`) and toxic `PM2.5` smoke during the dry season. | Without policy shift, Vientiane's **997,000** residents face **`45.60 t CO2e/km²/yr`** (`48.18` with legacy FOD inertia) and **`549.7 kg PM2.5/km²/yr`** dry-season peaks by Year 15. | [01_eda_waste_vs_emissions.png](01_eda_waste_vs_emissions.png) |
| **3** | **Real Open Data & Strict Hygiene (Data Sources)** | Zero synthetic/mock data. Inner join of **World Bank *What a Waste 2.0*** + **WB Open Data API (2015–2024)** + **EU JRC EDGAR 2025 AR5 GHG (`1970–2024`) & v8.1 PM2.5 (`1970–2022`)**. Critical isolation of Solid Waste (`4.A–4.C`) by stripping out **`4.D Wastewater`** (**78%** of Laos waste GHG). | `217` raw countries -> `202` joined -> **`126`** complete clean countries (`42` columns; `81` with EDGAR `4.C` PM2.5; `98` surveys `>= 2013`). | Summary Data Gate Funnel Table (from `phase1_data_gate_report.md`) |
| **4** | **Cross-Regional Benchmarking (`K-Means k=3`)** | Build an empirical global ruler across 126 countries + **7 WB regions & ASEAN peers** on 4 core normalized variables (`Silhouette = 0.3277`, `PCA 2D = 85.0%` variance, `80% Subsample ARI = 0.8029`). | **Best-Case (`n=28`):** `JPN, KOR, SGP` (`76.6%` controlled) \| **Transition (`n=47`):** `LAO, KHM, IND` \| **Critical (`n=51`):** `THA, VNM, PHL, IDN`. Data-driven **Critical Tipping Point = `29.40 t CO2e/km²/yr`** (Early Warning P25 = **`17.12`**). | [02_clustering_pca_benchmarks.png](02_clustering_pca_benchmarks.png) |
| **5** | **Methodology: Dual-Engine Mathematical Core** | **Engine 1 (GHG):** Regularized **Ridge (`alpha=2.0`, `log1p`)** on `5` physical drivers (`CV R² = 0.7761 ± 0.0642`). **Engine 2 (Air Pollution):** Honest disclosure that raw `4.C` PM2.5 regression failed CV (`-0.1362`), so we built an **IPCC / Wiedinmyer (2014) Multi-Pollutant Open-Burning Physics Engine** (`PM2.5`, `PM10`, `BC`, `CO` + `2.0x` Dry-Season Peak). | **Ridge Drivers:** `log_waste_density` **`+1.3762`** (100% bootstrap sign), `pct_controlled` **`-0.2771`** (99.4% bootstrap sign), `collection_rate` `+0.2436`, `pct_landfill` `+0.1216`, `pct_open_dump` `+0.0856`. | [03_model_comparison_validation.png](03_model_comparison_validation.png) & [04_feature_importance.png](04_feature_importance.png) |
| **6** | **Empirical Proof on Laos & 6-Axis Stress Tests** | Prove generalization out-of-sample, out-of-region, and over time—and run 6 stress tests (measurement noise up to `±50%`, `B=1,000` bootstrap, cluster retention, vintage `>=2013`, 2018→2024 temporal drift, and Monte Carlo). | **Leave-Laos-Out GHG error = `1.25%`** (`0.647` vs `0.639`) \| **Blind Leave-EAS-Out error = `6.84%`** (`LORO R² = 0.889`) \| **Laos PM2.5 Physics vs EDGAR `4.C` = `1.68%` error** (`3.810` vs `3.747`) \| `±20%` noise `CV R² = 0.7598`. | [06_stress_test_noise_bootstrap.png](06_stress_test_noise_bootstrap.png) & [07_stress_test_cluster_and_generalization.png](07_stress_test_cluster_and_generalization.png) |
| **7** | **Vientiane 15-Year Dynamics (Legacy & Dual Scale)** | Realistic physical dynamics: unified `t=0` baseline, **5-year policy ramp-up**, strict **Mass Balance**, **dynamic `c(t)`**, and **IPCC First-Order Decay** (`64%` organic `t1/2 = 4y`, `7%` paper `t1/2 = 12y`) + 4-District Urban Core contrast. | **Prefecture (`3,920 km²`):** BAU tips in **`3.94y`** vs Policy Action **`13.71y`** (**`+9.77 yrs` bought back**). **4-District Urban Core (`348 km²`, `380k` pop):** already at **`84.39 t/km²/yr`** (`Year 0`)! | [05_vientiane_3level_projection.png](05_vientiane_3level_projection.png) |
| **8** | **Probabilistic Risk (`2,000` Monte Carlo Paths)** | Under realistic compounding volatility (`σ_wd=12%`, `σ_g=1.2%`, `σ_mgmt=7%`), quantify exact probability of breaching `29.40 t CO2e/km²/yr` and top policy levers via Tornado Sensitivity. | **15-Yr Breach Prob (Moderate Vol):** High Stress **`98.6%`**, BAU **`95.0%`**, Policy Action **`60.1%`**. **Tornado #1 Levers:** Base Waste Density (`±23.1 t`), Collection Coupling (`±15.1 t`), Urban Growth (`±11.7 t`). | [08_stress_test_vientiane_montecarlo_fan.png](08_stress_test_vientiane_montecarlo_fan.png) |
| **9** | **Results: Innovation for Better Society (Co-Benefits)** | Translate technical emissions into tangible societal impact comparing 15 years of `Policy Action` vs `BAU` across both Prefecture & Urban Core, plus Regional Benchmarks (`ASEAN_PEERS` vs World Bank regions). | **Prefecture (15y Co-Benefits):** **`604,778 t CO2e`** avoided (**`~8,765 cars/yr`** off roads), **`9,305.0 t PM2.5`** avoided, **`1,671,998 t`** uncollected waste prevented. **Urban Core:** `181,110 t CO2e` + `3,546.4 t PM2.5` avoided. | [09_cross_regional_and_social_impact.png](09_cross_regional_and_social_impact.png) |
| **10** | **Live Offline Web Simulator & Policy Takeaways** | Live demo of the 100% client-side interactive policy simulator (zero backend dependency, works offline on competition day). End with 3 clear municipal actions for Vientiane. | 1) Couple **collection (`48% -> 85%`)** with **controlled recovery (`10% -> 55%`)**; 2) Cut open burning (`23.6% -> 4%`); 3) Prioritize **4-District Urban Core** hotspots immediately. | Live Web Simulator Demo |

---

## 2. Master Verified Metrics Reference

### 2.1 Model Comparison (`5-Fold Repeated CV x 10`, Solid Waste GHG `4A–4C`, `N = 126`)

| Model | CV $R^2$ (`log1p`) | Std | Train $R^2$ | CV RMSE (`log1p`) | CV Med APE (%) | CV SMAPE (%) | Selected? |
|---|---:|---:|---:|---:|---:|---:|:---:|
| `LinearRegression` | `0.7752` | `0.0663` | `0.8240` | `0.7031` | `42.71%` | `58.15%` | No |
| **`Ridge (alpha = 2.0)`** | **`0.7761`** | **`0.0642`** | **`0.8237`** | **`0.7028`** | **`42.39%`** | **`58.12%`** | **YES** |
| `Lasso` | `0.7753` | `0.0660` | `0.8226` | `0.7039` | `42.31%` | `57.93%` | No |
| `RandomForestShallow` | `0.7125` | `0.1147` | `0.8331` | `0.7915` | `46.63%` | `58.80%` | No |

### 2.2 Cluster Profiles (`K-Means k = 3`, Silhouette = `0.3277`, 80% Subsample ARI = `0.8029`)

| Cluster | Countries ($n$) | Representative Peers | Median Waste Density (`kg/km²/d`) | Mean Collection (%) | Mean Controlled (%) | Mean Open Burn (%) | Median Solid GHG (`t CO₂e/km²/yr`) |
|---|---:|---|---:|---:|---:|---:|---:|
| **0 — Best-Case** | `28` | `JPN, KOR, SGP` | `188.06` | `98.1%` | `76.6%` | `0.1%` | `21.231` |
| **1 — Transition** | `47` | `LAO, KHM, IND` | `17.93` | `64.7%` | `8.2%` | `21.8%` | `2.754` |
| **2 — Critical** | `51` | `THA, VNM, PHL, IDN` | `115.30` | `82.3%` | `10.4%` | `7.9%` | **`29.398`** *(P25 = `17.122`)* |

### 2.3 Cross-Regional Benchmark Summary (`benchmarks.regional_summary`)

| Region | Countries ($N$) | Median Waste Density | Mean Collection | Mean Controlled | Mean Open Burn | Median Solid GHG (`t CO₂e/km²/yr`) |
|---|---:|---:|---:|---:|---:|---:|
| Middle East & North Africa (`MEA`) | `13` | `67.14` | `84.2%` | `8.9%` | `11.2%` | `21.603` |
| Europe & Central Asia (`ECS`) | `38` | `113.84` | `91.4%` | `49.5%` | `3.6%` | `17.250` |
| **ASEAN Countries (`ASEAN_PEERS`)** | **`9`** | **`95.14`** | **`64.9%`** | **`24.3%`** | **`19.6%`** | **`16.970`** |
| Latin America & Caribbean (`LCN`) | `31` | `70.48` | `82.5%` | `5.2%` | `8.3%` | `16.854` |
| East Asia & Pacific (`EAS`) | `22` | `89.40` | `70.5%` | `26.8%` | `15.2%` | `15.604` |
| North America (`NAC`) | `3` | `79.44` | `99.7%` | `54.3%` | `0.0%` | `14.285` |
| South Asia (`SAS`) | `6` | `142.09` | `66.0%` | `9.4%` | `20.9%` | `12.193` |
| Sub-Saharan Africa (`SSF`) | `13` | `18.96` | `47.4%` | `7.1%` | `32.9%` | `2.055` |

### 2.4 Vientiane 15-Year Projections & Monte Carlo Risk (`t = 0 -> t = 15`)

| Spatial View | Scenario | `t=0` GHG | `t=15` GHG (Ridge / FOD Legacy) | `t=15` Cum GHG | Tipping Yr (Ridge) | `t=0 -> t=15` PM2.5 (`Annual / Dry 2x`) | MC Mod Breach Prob (`<=5y / <=10y / <=15y`) |
|---|---|---:|---|---:|---:|---|---|
| **Prefecture** (`3,920 km²`) | **Low (Policy)** | `24.68` | `30.21` / `28.58` | `414.52` | **`13.71y`** | `137.2` -> `33.7` / `67.4` | `25.9%` / `44.0%` / `60.1%` |
| **Prefecture** (`3,920 km²`) | **Mid (BAU)** | `24.68` | `45.60` / `48.18` | `568.80` | **`3.94y`** | `137.2` -> `274.9` / `549.7` | `59.6%` / `84.5%` / `95.0%` |
| **Prefecture** (`3,920 km²`) | **High (Stress)** | `24.68` | `55.28` / `61.72` | `650.89` | **`3.35y`** | `137.2` -> `644.6` / `1,289.1` | `65.2%` / `92.4%` / `98.6%` |
| **Urban Core** (`348 km²`) | **Low (Policy)** | `84.39` | `102.88` / `97.46` | `1,416.17` | `0.00y` | `588.9` -> `144.8` / `289.6` | *(Pre-Breached at t=0)* |
| **Urban Core** (`348 km²`) | **Mid (BAU)** | `84.39` | `154.24` / `163.63` | `1,936.60` | `0.00y` | `588.9` -> `1,180.0` / `2,360.0` | *(Pre-Breached at t=0)* |
| **Urban Core** (`348 km²`) | **High (Stress)** | `84.39` | `186.58` / `209.42` | `2,214.48` | `0.00y` | `588.9` -> `2,767.2` / `5,534.4` | *(Pre-Breached at t=0)* |

**Multi-Pollutant Air Inventory (Prefecture Year 15):**
- **BAU:** `PM2.5 = 274.9`, `PM10 = 333.7`, `BC = 18.2`, `CO = 1,065.7 kg/km²/yr`
- **Policy Action:** `PM2.5 = 33.7`, `PM10 = 40.9`, `BC = 2.2`, `CO = 130.8 kg/km²/yr` (**87.7% reduction** in open-burning smoke density)

### 2.5 6-Axis Stress-Test & Validation Scorecard

- **Axis 1 (Noise Sweep, 30 trials/level):** Ridge `CV R²` degrades gracefully from `0.7778` (`0%`) -> `0.7765` (`5%`) -> **`0.7598` (`20%`)** -> `0.6453` (`50%`).
- **Axis 2 (Bootstrap `B = 1,000`):** `log_waste_density` sign stability = **`100.0%`**, `pct_controlled` = **`99.4%`**; Tipping Point 95% CI = `[19.71, 41.43]`.
- **Axis 3 (Cluster Stability):** 80% Subsample ARI = **`0.8029`**; at `±20%` noise `LAO` cluster retention = **`100.0%`**, `JPN` = `100.0%`, `SGP` = `98.0%`.
- **Axis 4 (Structural / Vintage / LORO):**
  - Recent Surveys Only (`year >= 2013`, `N=98`): `CV R² = 0.7341`, LAO LLO error `13.01%`.
  - Developing & Middle-Income Only (`N=76`): `CV R² = 0.7114`, LAO LLO error `5.65%`.
  - Blind Leave-EAS-Out (holding out all 22 East Asia/Pacific countries): `LORO R² = 0.8892`, Laos prediction error = **`6.84%`** (`0.5951` vs `0.6388`).
- **Axis 5 (Temporal Drift):** Out-of-time `R² (log1p)` = `0.8281` (2018) -> `0.8013` (2022) -> **`0.7881` (2024)**.

---

## 3. Judge Q&A Cheat Sheet (30-Second Concise Defenses)

1. **Q: ทำไมถึงจำลองกรอบเวลา 15 ปี (Why 15 years?)**
   - **A:** เป็นจุดสมดุล 3 ด้านครับ: (1) ตรงกับ **แผนพัฒนา 5 ปี 3 รอบ (NSEDP)** และอายุโครงสร้างพื้นฐานโรงคัดแยก/ฝังกลบ (สร้าง 3–5 ปี ใช้งาน 10–15 ปี), (2) ขยะเวียงจันทน์มี **อินทรีย์ 64%** (`t1/2 = 4 ปี`) ระยะ 15 ปีครอบคลุมการย่อยสลาย **>92.6%**, และ (3) จับจุดตัดวิกฤตของทั้ง 3 เส้นทาง (`3.35y`, `3.94y`, `13.71y`) ได้ครบโดย **ไม่ลากยาว 30–50 ปี** จนเกิด Structural Break ทางเทคโนโลยีและเศรษฐกิจ
2. **Q: ทำไมตัดหมวด Wastewater (`4.D`) ออกจากข้อมูล EDGAR?**
   - **A:** เพราะในฐานข้อมูล EDGAR Booklet หมวดรวม `'Waste'` มี **น้ำเสีย (`4.D`) กินสัดส่วนถึง 78% ของทั้งประเทศลาว** (`542.5` จาก `693.9 kt CO2e` ในปี 2018) การแยกเฉพาะ `4.A + 4.B + 4.C` จึงวัดผลจาก **ขยะมูลฝอยจริงๆ (`Solid Waste`)** อย่างซื่อสัตย์ ไม่เอาเรื่องน้ำเสียมาปนให้ตัวเลขหลอกตา
3. **Q: ทำไม PM2.5 ถึงใช้สูตรฟิสิกส์ (Wiedinmyer / IPCC EF) แทนการเทรน Regression?**
   - **A:** เราทดลองเทรน Regression บน EDGAR v8.1 `4.C` (`N=81`) แล้วผล `CV R²` ติดลบ (**`-0.1362`**) เพราะข้อมูลดิบเอาเตาเผาขยะสะอาดของยุโรป/สิงคโปร์มาปนกับการเผากลางแจ้งในประเทศกำลังพัฒนา เราจึง **เปิดเผยความจริงข้อนี้ตรงๆ** และใช้สมการ Emission Factor เชิงฟิสิกส์ (`9.8 kg PM2.5/ton`) ซึ่งตรวจสอบกับค่า EDGAR `4.C` จริงของลาวแล้วคลาดเคลื่อนเพียง **`1.68%`** (`3.810` vs `3.747 kg/km²/yr`)
4. **Q: ทำไมในสมการ Ridge ค่าสัมประสิทธิ์ของ `collection_rate` ถึงเป็นบวก (`+0.2436`)? ยิ่งเก็บขยะยิ่งปล่อยก๊าซเพิ่มหรือ?**
   - **A:** ใช่ในเชิงฟิสิกส์ถ้าเก็บมากองรวมกันโดยไม่บำบัดครับ เพราะการเก็บขยะไปอัดแน่นในหลุมฝังกลบแบบไร้อากาศทำให้เกิดมีเทน (`CH4`) เพิ่มขึ้น โมเดลของเราชี้ชัดว่าต้องทำคู่กับ **`pct_controlled` (`-0.2771`, รีไซเคิล/หมักปุ๋ย/WTE)** ถึงจะลดก๊าซได้จริง หน้า Simulator จึงมี Guardrail ผูก 2 ตัวนี้เข้าด้วยกันเป็นค่าเริ่มต้นครับ
5. **Q: ทำไมถึงแสดง Vientiane ทั้ง 2 สเกล (`3,920 km²` และ `348 km²`)?**
   - **A:** นครหลวงเวียงจันทน์ทั้งจังหวัดมีพื้นที่ป่า/เกษตรกว้างมาก ทำให้ความหนาแน่นเฉลี่ยดูเหมือนยังไม่วิกฤต (`24.68 t/km²/yr`) แต่เมื่อซูมดู **แกนเมือง 4 เขต (`348 km²`, `380,000` คน)** ความหนาแน่นพุ่งเป็น `4.3` เท่า (`697.65 kg/km²/day`) และปล่อยก๊าซอยู่ที่ **`84.39 t/km²/yr`** (ทะลุ Tipping Point `29.40` ไปแล้วตั้งแต่ปีที่ 0) พิสูจน์ว่าต้องเร่งแก้จุดวิกฤตในเขตเมืองชั้นในทันที
6. **Q: ถ้านำเสนอหน้างานที่คณะวิทย์ฯ หรือห้าง Parkson แล้วอินเทอร์เน็ตล่ม เว็บยังรันได้ไหม?**
   - **A:** รันได้ **100%** ครับ เพราะสมการคณิตศาสตร์และค่าสัมประสิทธิ์ทั้งหมดอยู่ในไฟล์ `model_artifacts.json` ฝั่ง Client ไม่มีการเรียก Backend API ภายนอกเลยระหว่างการคำนวณ
