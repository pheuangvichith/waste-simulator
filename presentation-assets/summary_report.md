# SIC Center 2026 — Master Presentation & Verified Numerical Report (`v2.2.0-model-freeze`)

> **v2.2.0 reconciliation (2026-12-08):** headline numbers now follow the frozen `v2.2.0` model
> (`R2(log1p) = 0.7776`, `MedAPE = 42.88%`, BAU Yr15 `102.90 t CO2e/km²/yr`, Zero-Overflow `68.02`).
> The city engine used by the live web demo is `web-simulator/src/data/v2_model_bundle.json`;
> the Ridge/statistical cross-check layer lives in `model_artifacts.json` + `scientific_hardening_results.json`.
> Where a `Ridge` figure (e.g. `45.60`) appears, it is the *unconstrained density projection* cross-check,
> not the capacity-constrained simulator output.

**Project Title:** *Cross-Regional Waste Density & Waste-Sector Emission Simulator* (**Empirical Scenario Explorer & Critical Benchmark**)
**Competition:** SIC Center 2026 — Theme: *"Innovation for Better Society"* (Faculty of Natural Sciences / Parkson Finals)
**Key Dates:** Deck Submission **04/12/2026** | Semi-Finals Pitch **09/12/2026** (10 min pitch + 5 min Q&A) | Finals **12/12/2026**
**Single Source of Truth:** City/scenario trajectories match `web-simulator/src/data/v2_model_bundle.json` (`model_version = 2.2.0`); statistical layers match `web-simulator/src/data/model_artifacts.json` (`18` keys), `web-simulator/src/data/geo_engine_presets.json`, and `ds-pipeline/data/processed/*_results.json`.
**Methodological Framing:** Tool compares directional policy scenarios & empirical cross-regional benchmarks (not a point forecast or RCT causal estimator). PM2.5 outputs represent **emission loading (`kg/km²/yr`)**, not ambient air concentration (`µg/m³`).

---

## 1. 10-Slide Pitch Deck Blueprint (10-Minute Structure)

| Slide | Section / Mandatory Criterion | Core Message & Talking Points | Exact Numbers to Highlight | Presentation Visual (`presentation-assets/charts/`) |
|---|---|---|---|---|
| **1** | **Title & Hook** | Frame Vientiane's growing waste density using a **Scenario Explorer & Empirical Benchmark**: as cities urbanize, per-km² waste density accelerates faster than treatment capacity. | Vientiane Prefecture **`162.5 kg/km²/day`** (`69.8th` %ile) vs 4-District Urban Core **`697.65 kg/km²/day`** (`4.3x` higher, both within `P95` training bound `1,014.5`); BAU exhausts KM32 capacity in **Year 6** and reaches **`102.90 t CO₂e/km²/yr`** by Yr 15. | Custom Cover + Web Simulator screenshot |
| **2** | **Problem Significance** | Under Business-As-Usual, unmanaged dumping (`20%`) and open burning proxy (`23.6%`) drive rising methane (`CH4`) and **dry-season `PM2.5` emission loading (`kg/km²/yr`)**; KM32 engineered capacity is exhausted by **Year 6**. | Vientiane Prefecture `t=0` = **`75.70 t CO2e/km²/yr`**; BAU Yr 15 = **`102.90 t CO2e/km²/yr`** (Cum `5,500,972 t`; overflow **Year 6**, `2,360,446 t`), Yr 15 PM2.5 loading **`472.1 kg/km²/yr`**, dry-season box peak **`ΔC = 2.03 µg/m³`**. | [01_eda_waste_vs_emissions.png](charts/01_eda_waste_vs_emissions.png) |
| **3** | **Real Open-Data Inputs & Documented Proxies** | **100% real open-data inputs + explicitly documented engineering proxies.** Inner join of **World Bank *What a Waste 2.0*** + **WB Open Data API** + **EU JRC EDGAR 2025 AR5 GHG (`1970–2024`) & v8.1 PM2.5 (`1970–2022`)**. Strips out **`4.D Wastewater`** (**78.18%** in 2018; **77.1%** 2017–2019 mean). | `217` raw -> `202` joined -> **`126`** clean countries (`42` cols; `81` with EDGAR `4.C` PM2.5; `98` surveys `>= 2013`); proxies (`pct_open_burn`, `65/35`, `2.0x`) documented in `MODEL_CARD.md`. | Summary Data Gate Funnel Table (from `phase1_data_gate_report.md`) |
| **4** | **Cross-Regional Benchmarking (`K-Means k=3`)** | Build a **Global Empirical Critical Benchmark** across 126 countries + **7 WB regions & ASEAN peers** on 4 normalized variables (`Silhouette = 0.3277`, `PCA 2D = 85.0%`, `80% Subsample ARI = 0.8029`). | **Best-Case (`n=28`):** `JPN, KOR, SGP` \| **Transition (`n=47`):** `LAO, KHM, IND` \| **Critical (`n=51`):** `THA, VNM, PHL, IDN`. **Empirical Critical Benchmark = `29.40 [95% CI: 19.71–41.43] t CO2e/km²/yr`** (Early Warning P25 = `17.12`). | [02_clustering_pca_benchmarks.png](charts/02_clustering_pca_benchmarks.png) |
| **5** | **Methodology: Statistical Core + True IPCC Process Physics** | **Engine 1 (GHG):** **Zero-Fit IPCC Physics (`All 126`, no fitted target parameters)** `R2(log1p) = 0.7776`, **`Med APE = 42.88%`**; 5-fold CV `Ridge (alpha=2.0, log1p)` spec `CV R² = 0.7761 ± 0.0642`, `Med APE = 42.39%`; + **Nested `RidgeCV` Area-Decoupled Proof (`Total GHG ~ MSW CV R² = 0.8401`, partial `r = 0.7926`)** & **Mass-Conserved True IPCC Tier-2 FOD (`DOC/DOCf/MCF/GWP28`)**. **Engine 2 (Air):** Raw `4.C` regression failed (`CV R²=-0.1362`), so we use **Bottom-Up Wiedinmyer (2014) Physical Accounting** (`kg/km²/yr`). | **Ridge Associations (non-causal, conditional median):** `log_waste_density` **`+1.3762`**, `pct_controlled` **`-0.2771`** (99.4% sign; `-0.2921` w/ Income), `collection_rate` `+0.2436` (attenuates `59.9%` to `+0.0977` under Income controls), `pct_landfill` `+0.1216`, `pct_open_dump` `+0.0856`. | [03_model_comparison_validation.png](charts/03_model_comparison_validation.png) & [04_feature_importance.png](charts/04_feature_importance.png) |
| **6** | **Empirical Proof, Honest Error Profile & 6-Axis Stress Tests** | Honest validation: Zero-fit All-126 (`R2 = 0.7776`, `MedAPE = 42.88%`, Lao `0.907x` / `9.27%` APE), Leave-Laos-Out CV (`1.25%` baseline, `22.07%` 2024 drift), 10-Peer LOCO spread (`1.3%` `LAO` – `305.4%` `IND`), Blind Leave-EAS-Out (`6.84%`), `±50%` Simplex noise, and `5×10` OOF 2018→2024 temporal drift. | **`Zero-fit R2(log1p) = 0.7776`** paired transparently with **`Med APE = 42.88%`** (5-fold CV Ridge `0.7761` / `42.39%`) \| **`Total-MSW Decoupled R² = 0.8401`** \| **`±20%` noise `R² = 0.7595`** \| OOF `2024 R² = 0.7292`. | [06_stress_test_noise_bootstrap.png](charts/06_stress_test_noise_bootstrap.png), [07_stress_test_cluster_and_generalization.png](charts/07_stress_test_cluster_and_generalization.png) & [13_scientific_hardening_ipcc_and_decoupling.png](charts/13_scientific_hardening_ipcc_and_decoupling.png) |
| **7** | **Vientiane 15-Year Dynamics (`v2.2.0` capacity-constrained scenarios)** | Downscaled scenario explorer: unified `t=0` (Field 2024, `1,167 t/d`, `1,028,914` pop, `3,920 km²`), **5-yr ramp-up**, Mass Balance, dynamic `c(t)`, **100-yr FOD spin-up**, `fill_legacy_first`, KM32 `1.05 Mt` capacity, plus **Mass-Conserved True IPCC Tier-2 FOD cross-check**. | `t=0` = **`75.70`**. Yr 15: BAU **`102.90`** (Cum `5,501 kt`, overflow Yr 6) → PWMP+LFG **`106.94`** (Cum `5,475 kt`) → Integrated **`85.22`** (Cum `4,753 kt`) → **Integrated Zero-Overflow `68.02`** (Cum `4,229 kt`, **`0 t` overflow**, 15-yr abatement **`1,272 kt CO₂e`**). | [05_vientiane_3level_projection.png](charts/05_vientiane_3level_projection.png) *(Ridge-layer cross-check; live `v2.2.0` bundle scenario numbers are in the web simulator)* |
| **8** | **Probabilistic Risk (`2,000` Monte Carlo Paths, Ridge layer)** | Quantify risk distribution around `29.4 [19.7–41.4]`: **Policy Action sharply reduces burden and buys time, but still carries `60.1%` 15-yr benchmark-crossing probability** under moderate volatility (vs `95.0%` BAU). | **15-Yr Benchmark Breach Prob (Mod Vol):** High **`98.6%`**, BAU **`95.0%`**, Policy **`60.1%`**. **Tornado (`±30%` input):** Waste Density (`23.13 t swing`), Collection (`15.1 t swing`), Growth (`11.72 t swing`). | [08_stress_test_vientiane_montecarlo_fan.png](charts/08_stress_test_vientiane_montecarlo_fan.png) |
| **9** | **Results: Innovation for Better Society (Co-Benefits)** | Directional 15-yr co-benefits (`Zero-Overflow` vs `BAU`) for Vientiane Prefecture alongside True IPCC Tier-2 FOD physics (`944,171 t` process avoided GHG, `~13,684 cars/yr`) + Regional Benchmarks. | **Prefecture (`v2.2.0` bundle):** 15-yr abatement **`1,272 kt CO₂e`** (`5,501 → 4,229 kt`), overflow **`2.36 Mt → 0 t`**, Yr 15 PM2.5 loading **`472.1 → 14.4 kg/km²/yr`** (dry box `ΔC 2.03 → 0.06 µg/m³`). | [09_cross_regional_and_social_impact.png](charts/09_cross_regional_and_social_impact.png) |
| **10** | **Live Offline Web Simulator & Policy Takeaways** | 100% client-side offline Scenario Explorer (`v2.2.0` bundle + Draft-07 Schema + Node JS parity verified `<= 0.005`), complete with P95 extrapolation warnings & full Model Transparency drawer. | 1) Couple **collection (`40% -> 80%`)** with **recovery (Compost+AD `0% -> 55%`)**; 2) Curb open burning (`55% -> 8–10%`); 3) Add **WtE `0% -> 25%`** & Phase-2 cells (`2.2 Mt`) to reach **0 t overflow**; 4) Target **4-District Urban Core** hotspots early. | Live Web Simulator Demo |

**Appendix / Backup Q&A Visuals (ใช้เปิดโชว์เมื่อกรรมการซักเชิงลึก):**
- **Scientific Hardening (`v2.2.0`):** [13_scientific_hardening_ipcc_and_decoupling.png](charts/13_scientific_hardening_ipcc_and_decoupling.png) (Nested `RidgeCV` Area-Decoupled `CV R²=0.8401`, partial `r=0.7926`, Mass-Conserved True IPCC Tier-2 FOD vs `95% Param CI` & `Full Pred PI` + Laos `0.7746` vs `0.6388`, Training `P95=1,014.49` Extrapolation Guard + Urban Core Yr 6–9 crossings, 10-Peer LOCO error spread).
- **Entropy & 55-Yr EDGAR Alignment (`1970–2024`):** [10_entropy_and_information_theory.png](charts/10_entropy_and_information_theory.png) (`LAO` modern drift `+6.14%/yr`, Hurst `0.9579`, Policy JSD convergence `0.4065 → 0.0531 bits`, Log Density MI `1.1989 bits`).
- **Merton Jump-Diffusion + OU SDE (`5,000` Paths × `180` Months):** [11_stochastic_sde_entropy_and_tail_risk.png](charts/11_stochastic_sde_entropy_and_tail_risk.png) (Low Policy unconditional P50 crossing **`12.67y`**, `S(5y) = 99.24%` vs BAU `16.90%`, `VaR95 = 35.80` vs `53.83 t/km²/yr`).
- **Downscaled Geo-Climate Explorer (`10` Global Cities, `4` IPCC Climate Zones):** [12_geo_climate_engine_portability.png](charts/12_geo_climate_engine_portability.png) (`Tropical R²=0.815`, `Arid 0.836`, `Temperate 0.673`, `Boreal 0.479`; mega-cities flagged `high_density_extrapolation_warning` above `P95`).

---

## 2. Master Verified Metrics Reference

### 2.1 Model Comparison (`5-Fold Repeated CV x 10`, Solid Waste GHG `4A–4C`, `N = 126`)

> **Headline (v2.2.0):** the primary metric is **zero-fit physics on all `126` countries** — `R2(log1p) = 0.7776`, `Pearson r = 0.8870`, `MedAPE = 42.88%`, Lao `0.907x` (`9.27%` APE). The table below is the *fitted* 5-fold CV comparison, retained as the model-selection audit trail.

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

### 2.4 Vientiane 15-Year Projections (`v2.2.0` bundle, `t = 0 -> t = 15`, 100-Yr FOD Spin-Up)

`t=0` = **`75.70 t CO2e/km²/yr`** (Field 2024: `1,167 t/d`, `1,028,914` pop, `3,920 km²`). KM32 remaining capacity `1.05 Mt`, `fill_legacy_first`.

| Scenario | `t=0` GHG | `t=15` GHG | `t=15` Cum | Capacity overflow | Yr 15 PM2.5 loading | Dry box peak `ΔC` |
|---|---:|---:|---:|---|---:|---:|
| **BAU** (`bau_km32_overflow`) | `75.70` | **`102.90`** | `5,501 kt CO₂e` | **Year 6** (`2,360,446 t`) | `472.1 kg/km²/yr` | `2.03 µg/m³` |
| **PWMP Sanitary, no LFG** (`pwmp_sanitary_no_lfg_trap`) | `75.70` | `122.46` | `6,636 kt` | Year 10 (`2,013,684 t`) | `398.0` | `1.71` |
| **PWMP + 50% LFG** (`pwmp_sanitary_with_lfg`) | `75.70` | `106.94` | `5,475 kt` | Year 10 (`2,013,684 t`) | `373.3` | `1.61` |
| **Integrated Policy** (`integrated_policy_action`) | `75.70` | `85.22` | `4,753 kt` | Year 10 (`1,961,377 t`) | `110.4` | `0.48` |
| **Integrated Zero-Overflow** (`integrated_zero_overflow`) | `75.70` | **`68.02`** | `4,229 kt` | **none (`0 t`)** | **`14.4`** | **`0.06`** |

- **15-yr abatement (Zero-Overflow vs BAU):** **`1,272 kt CO₂e`** (`5,501 → 4,229 kt`), overflow `2.36 Mt → 0 t`.
- **Ridge / True-IPCC process cross-check (unconstrained density layer, not capacity-constrained):** Prefecture `t=0` Ridge `24.68`; Yr 15 BAU `45.60` / FOD blend `46.08` / mass-conserved True IPCC Tier-2 `62.07`; Policy `30.21` / `27.65` / `31.01`; 95% Param CI BAU `[34.69–59.38]`, Full Pred PI `[8.42–169.17]`; process-GHG avoided `944,171 t` (`~13,684 cars/yr`, Urban Core `359,853 t`).

**Multi-Pollutant Air Inventory (Ridge layer, Prefecture Year 15):**
- **BAU:** `PM2.5 = 274.9`, `PM10 = 333.7`, `BC = 18.2`, `CO = 1,065.7 kg/km²/yr`
- **Policy Action:** `PM2.5 = 33.7`, `PM10 = 40.9`, `BC = 2.2`, `CO = 130.8 kg/km²/yr` (**87.7% reduction** in open-burning smoke density)

### 2.5 6-Axis Stress-Test & Validation Scorecard

- **Axis 1 (Simplex-Constrained Noise Sweep, 30 trials/level):** Ridge `CV R²` degrades gracefully from `0.7778` (`0%`) -> `0.7766` (`5%`) -> **`0.7595` (`20%`)** -> `0.6462` (`50%`).
- **Axis 2 (Bootstrap `B = 1,000`):** `log_waste_density` sign stability = **`100.0%`**, `pct_controlled` = **`99.4%`**; Empirical Critical Benchmark 95% CI = `[19.71, 41.43]` (`Prefecture` Yr 15 Param CI: Policy `[24.23–36.89]`, BAU `[34.69–59.38]`; Full 95% Pred PI adds `1,260` OOF `log1p` residuals `std = 0.7102`: Policy `[5.19–112.82]`, BAU `[8.42–169.17]`).
- **Axis 3 (Simplex-Constrained Cluster Stability):** 80% Subsample ARI = **`0.8029`**; at `±20%` noise `ARI = 0.7898`, `LAO` retention = **`100.0%`**, `JPN` = `100.0%`, `SGP` = `94.0%`.
- **Axis 4 (Structural / Vintage / LORO):**
  - Recent Surveys Only (`year >= 2013`, `N=98`): `CV R² = 0.7341`, LAO LLO error `13.01%`.
  - Developing & Middle-Income Only (`N=76`): `CV R² = 0.7114`, LAO LLO error `5.65%`.
  - Blind Leave-EAS-Out (holding out all 22 East Asia/Pacific countries): `LORO R² = 0.8892`, Laos prediction error = **`6.84%`** (`0.5951` vs `0.6388`).
- **Axis 5 (Out-of-Fold Temporal Drift, `5x10` Repeated CV):** `R² (log1p)` = `0.7773` (2018) -> `0.7453` (2022) -> **`0.7292` (2024)**.

---

## 3. Judge Q&A Cheat Sheet (30-Second Concise Defenses)

1. **Q: ทำไมถึงจำลองกรอบเวลา 15 ปี (Why 15 years?)**
   - **A:** เป็นจุดสมดุล 3 ด้านครับ: (1) ตรงกับ **แผนพัฒนา 5 ปี 3 รอบ (NSEDP)** และอายุโครงสร้างพื้นฐานโรงคัดแยก/ฝังกลบ (สร้าง 3–5 ปี ใช้งาน 10–15 ปี), (2) ขยะเวียงจันทน์มี **อินทรีย์ 64%** (`t1/2 = 4 ปี`) ระยะ 15 ปีครอบคลุมการย่อยสลาย **`~92.6%`** (`92.57%`), และ (3) ครอบคลุมจุดสำคัญครบทั้งหมดภายในกรอบนี้ — BAU **ล้นความจุ KM32 ที่ปี 6**, และทุกฉากทัศน์ที่แก้ไข (Integrated / Zero-Overflow) แสดงผลครบถึงปี 15 โดย **ไม่ลากยาว 30–50 ปี** จนเกิด Structural Break ทางเทคโนโลยีและเศรษฐกิจ
2. **Q: ทำไมตัดหมวด Wastewater (`4.D`) ออกจากข้อมูล EDGAR?**
   - **A:** เพราะในฐานข้อมูล EDGAR Booklet หมวดรวม `'Waste'` มี **น้ำเสีย (`4.D`) กินสัดส่วนถึง `78.18%` ของทั้งประเทศลาวในปี 2018** (`542.5` จาก `693.9 kt CO2e`, เฉลี่ยปี `2017–2019` อยู่ที่ **`77.1%`**) การแยกเฉพาะ `4.A + 4.B + 4.C` จึงวัดผลจาก **ขยะมูลฝอยจริงๆ (`Solid Waste`)** อย่างซื่อสัตย์ ไม่เอาเรื่องน้ำเสียมาปนให้ตัวเลขหลอกตา
3. **Q: ทำไม PM2.5 ถึงใช้สูตรฟิสิกส์ (Wiedinmyer / IPCC EF) แทนการเทรน Regression?**
   - **A:** เราทดลองเทรน Regression บน EDGAR v8.1 `4.C` (`N=81`) แล้วผล `CV R²` ติดลบ (**`-0.1362`**) เพราะข้อมูลดิบเอาเตาเผาขยะสะอาดของยุโรป/สิงคโปร์มาปนกับการเผากลางแจ้งในประเทศกำลังพัฒนา เราจึง **เปิดเผยความจริงข้อนี้ตรงๆ** และใช้ **บัญชีฟิสิกส์เชิงปริมาณแบบ Bottom-up (Wiedinmyer 2014 / IPCC: `9.8 kg PM2.5/ton`)** โดยระบุชัดเจนว่าหน่วยผลลัพธ์คือ **Emission Loading (`kg/km²/yr`) ไม่ใช่ความเข้มข้นฝุ่นในอากาศ (`µg/m³`)** และฐาน Bottom-up สูงกว่าคลังข้อมูล EDGAR `4.C` ระดับชาติราว `~5.25x` ในประเทศเพื่อนบ้าน (กราฟ 5 จึงเทียบกับฟิลิปปินส์บนสเกลฟิสิกส์เดียวกัน `112.5 kg/km²/yr` อย่างตรงไปตรงมา)
4. **Q: ทำไมในสมการ Ridge ค่าสัมประสิทธิ์ของ `collection_rate` ถึงเป็นบวก (`+0.2436`)? ยิ่งเก็บขยะยิ่งปล่อยก๊าซเพิ่มหรือ?**
   - **A:** ค่าบวกนี้มี 2 เหตุผลที่ต้องพูดอย่างซื่อสัตย์ครับ: (1) ในข้อมูลข้ามประเทศ (`cross-section`) **รายได้/GDP มีผลรบกวน (`income confounding`)** — พอใส่ Income Tiers ควบคุมในการทดสอบ Nested `RidgeCV`, สัมประสิทธิ์ `collection_rate` ลดลง **`59.9%` (`+0.2436 → +0.0977`)** ขณะที่ `pct_controlled` ยังติดลบแข็งแกร่ง (`-0.2921`); และ (2) ในทางฟิสิกส์ การเก็บขยะมารวมในหลุมฝังกลบไร้อากาศโดยไม่คัดแยก/จับก๊าซทำให้เกิดมีเทน (`CH4`) เพิ่มขึ้น ส่วน **Area-Decoupled (`Total GHG ~ Total MSW`) ยืนยัน `CV R² = 0.8401`** (ไม่ได้เกิดจากตัวหารพื้นที่ร่วม) แต่ความเข้มข้นต่อตัน (`GHG/ton ~ mgmt4`) ได้ `CV R² = 0.1307` โมเดลจึงวางสถานะเป็น **Scenario Explorer** (ไม่ใช่ RCT causal effect) และเสริมด้วย **Mass-Conserved True IPCC Tier-2 FOD (`Policy 31.01` vs `BAU 62.07`)** ยืนยันคู่กัน หน้า Simulator จึงเปิด Guardrail ผูกการเก็บควบคู่กับการคัดแยก (`pct_controlled = -0.2771`) เป็นค่าเริ่มต้นครับ
5. **Q: ทำไมถึงแสดง Vientiane ทั้ง 2 สเกล (`3,920 km²` และ `348 km²`)?**
   - **A:** ที่จุดตั้งต้น (`t=0`) ทั้ง 2 สเกลอยู่ในช่วงข้อมูลฝึก (`<= P95 = 1,014.49 kg/km²/day`) นครหลวงเวียงจันทน์ทั้งจังหวัดมีพื้นที่ป่า/เกษตรกว้างมาก ทำให้ความหนาแน่นเฉลี่ยดูเหมือนยังไม่เกินเกณฑ์ (`162.5 kg/km²/day`) แต่เมื่อลงสเกลมาดู **แกนเมือง 4 เขต (`348 km²`, `380,000` คน)** ความหนาแน่นพุ่งเป็น `4.3` เท่า (`697.65 kg/km²/day`) พิสูจน์ว่าต้องเร่งแก้จุดวิกฤตในเขตเมืองชั้นในทันที — โดยบน **city engine (`v2.2.0` bundle)** BAU ล้นความจุ KM32 ที่ปี 6 และไปถึง `102.90 t CO₂e/km²/yr` ที่ปี 15 ส่วน **Integrated Zero-Overflow อยู่ที่ `68.02`** โดยไม่ล้นเลย (`0 t`); ขณะที่ **Urban Core ภายใต้ Ridge layer (`1,011.88`) ยังอยู่ในขอบเขต P95 ตลอด 15 ปี ส่วน BAU ข้าม P95 ที่ Year 9 (`1,397.82`) และ Urban Stress ข้าม P95 ที่ Year 6 (`1,841.93`)** ซึ่งระบบติดป้ายเตือน Extrapolation ไว้ชัดเจน และ Ridge-layer Monte Carlo ยังชี้โอกาสชน benchmark ภายใน 15 ปีที่ `60.1%` (Policy) เทียบ `95.0%` (BAU) คือช่วยซื้อเวลาและลดภาระมหาศาล แต่ต้องทำต่อเนื่องระยะยาว
6. **Q: ถ้านำเสนอหน้างานที่คณะวิทย์ฯ หรือห้าง Parkson แล้วอินเทอร์เน็ตล่ม เว็บยังรันได้ไหม?**
   - **A:** รันได้ **100%** ครับ เพราะสมการคณิตศาสตร์และค่าสัมประสิทธิ์ทั้งหมดอยู่ในไฟล์ `model_artifacts.json` (`18` keys + `model_artifacts.schema.json`) ฝั่ง Client ไม่มีการเรียก Backend API ภายนอกเลยระหว่างการคำนวณ
7. **Q: ทำไมช่วงความไม่แน่นอนในโปรเจกต์มี 3 ค่าที่กว้างไม่เท่ากัน (Ridge-layer BAU ปี 15: Param CI `[34.69–59.38]`, SDE `VaR95 = 53.83`, Full Pred PI `[8.42–169.17]`)?**
   - **A:** ทั้ง 3 ช่วงวัดความไม่แน่นอนคนละคำถามกันครับ:
     - **Bootstrap 95% Param CI (`[34.69–59.38]`):** ความไม่แน่นอนเชิงพารามิเตอร์ (epistemic uncertainty) ของเส้นค่ามัธยฐานแบบมีเงื่อนไข จากการสุ่มตัวอย่างซ้ำ (resampling) `126` ประเทศ (`B = 1,000`) — เป็นชั้น Ridge ไม่ใช่ city engine
     - **Merton SDE `VaR95` (`53.83`) / Monte Carlo Fan:** ความผันผวนของเส้นทางเดินไปข้างหน้า 15 ปีรอบจุดเริ่มต้น `t=0` ที่ทราบค่าของเวียงจันทน์ (รวมแรงกระแทกจากการเติบโต นโยบาย และ jump shocks)
     - **Full 95% Cross-Country Pred PI (`[8.42–169.17]`):** ช่วงพยากรณ์แบบ out-of-sample สำหรับประเทศใหม่ที่ไม่ทราบจุดตั้งต้น `t=0` โดยบวกความคลาดเคลื่อนเชิงประจักษ์ OOF residual (`std = 0.7102`, `Med APE 42.4%` ในชั้น CV) ดังนั้นการเทียบ **Policy vs BAU** บนเมืองเดียวกันเป็นการเทียบ **การเปลี่ยนวิถีภายในเมืองเดิม (within-city trajectory shifts)** ไม่ใช่การทำนายค่าจุดเดียวของประเทศที่ไม่เคยเห็นครับ
