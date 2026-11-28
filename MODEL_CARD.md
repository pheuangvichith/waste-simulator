# Data & Model Card: Cross-Regional Waste Density & Waste-Sector Emission Simulator (`v1.5-clean-structure`)

## 1. Model Identity & Purpose
- **System Name:** Cross-Regional Waste Density & Waste-Sector Emission Simulator
- **Intended Role:** **Empirical Policy Scenario Explorer & Cross-Regional Benchmark** for comparing 15-year municipal solid-waste trajectories across Policy Action, BAU, and Urban Stress regimes.
- **What This System Is NOT:**
  - It is **NOT** an official point forecast or city-calibrated compliance inventory.
  - It is **NOT** a randomized causal inference estimator (`RCT`); slider elasticities reflect cross-country statistical associations paired with IPCC physical process equations.
  - Its air-pollution outputs (`kg PM2.5 / km² / yr`) are **emission loading rates**, **NOT** ambient concentrations (`µg/m³`), AQI, or epidemiological exposure estimates.

---

## 2. Data Sources & Documented Proxies
**100% Real Open-Data Inputs + Explicitly Documented Engineering Proxies:**
1. **Primary Empirical Inputs (`N = 126` countries × `42` columns):**
   - **World Bank *What a Waste 2.0*:** Population, MSW tons/year, waste composition (`organic`, `paper`, `plastic`), collection coverage, and treatment shares (verified SHA-256 in [MANIFEST.json](ds-pipeline/data/raw/MANIFEST.json)).
   - **World Bank Open Data API (`2015–2024`):** `AG.LND.TOTL.K2`, `EN.POP.DNST`, `SP.URB.GROW`, `SP.POP.TOTL`, `NY.GDP.PCAP.CD`, `SP.URB.TOTL.IN.ZS`.
   - **EU JRC EDGAR 2025 AR5 GHG (`1970–2024`) & v8.1 Air Pollutants (`1970–2022`):** Strictly sums `IPCC 4.A + 4.B + 4.C` and excludes **`4.D Wastewater`** (**78.18%** of Laos's headline Waste GHG in 2018; **77.1%** 2017–2019 mean).
2. **Documented Engineering Proxies (Transparently Disclosed):**
   - `pct_open_burn`: Synthetic proxy from income tier (`α`), `(1 - collection_rate)`, and unmanaged waste because WB *What a Waste 2.0* has no direct open-burn column.
   - `emission_with_legacy`: `65% Ridge + 35% FOD` inertia index (supplemented in `v1.1–v1.2` with a **mass-conserved independent True IPCC 2006 Tier-2 FOD process model** using explicit `DOC`, `DOCf=0.5`, `MCF`, `F=0.5`, `16/12`, `GWP=28`, wood pool `DOC=0.43 / k=0.035`, and `od_net + lf_net + ctrl + burn_eff <= 1.0`).
   - Dry-season PM2.5 peak (`2.0×`) / monthly cosine weights, and SDE city sub-national diffusion (`2.3%/yr`) + OU policy priors (`θ=0.80, σ=0.025`).

---

## 3. Honest Validation & Error Profile

| Metric / Test | Result | Honest Interpretation |
|---|---:|---|
| **Primary `Ridge (alpha=2.0)` CV `R² (log1p)` (`5×10`)** | **`0.7761 ± 0.0642`** | Strong multiplicative rank/order fit across orders of magnitude (`N = 126`). |
| **Primary Raw-Scale CV `R²` / `MAPE` / `Median APE`** | `-1.7577` / `106.2%` / **`42.4%`** | Right-tail microstates (`SGP`, `HKG`, `MAC`) skew raw squared error; individual point estimates carry substantial relative uncertainty (`~42%` median APE). |
| **Area-Decoupled Check (Nested `RidgeCV`, `log Total GHG ~ log Total MSW + mgmt4`)** | **`0.8401 ± 0.0536`** | Confirms zero shared-denominator illusion (`r = 0.9094`). |
| **Confounder Checks (`+ Income` / `+ Region`)** | `0.7821` / `0.7594` | `pct_controlled` stays strongly negative (`-0.2921` / `-0.2516`), while `collection_rate` attenuates by `59.9%` (`+0.2436 → +0.0977`) under Income controls (reflecting cross-sectional GDP confounding). Mass-normalized `GHG/ton ~ mgmt4` yields `0.1307`, confirming non-causal limits. |
| **Global Empirical Critical Benchmark (`K-Means k=3`)** | **`29.40 [19.71–41.43]`** | Cluster 2 median (`Silhouette = 0.3277`, 80% subsample `ARI = 0.8029`); treat as empirical benchmark rather than fixed planetary threshold. |
| **Leave-Laos-Out (`2017–2019` / `2024`)** | `1.25%` / **`22.07%`** | Close baseline match (`0.6468` vs `0.6388`), widening under EDGAR 2024 temporal drift (`0.6468` vs `0.8300`). |
| **10-Peer Leave-One-Country-Out Range** | `1.3%` (`LAO`) – `305.4%` (`IND`) | Shows real country-level spread (`PHL 4.2%`, `THA 23.9%`, `KHM 28.1%`, `VNM 58.1%`, `SGP 69.4%`, `JPN 71.4%`, `IDN 131.3%`). |
| **Out-of-Fold Temporal Drift (`5×10`, `2018 → 2022 → 2024`)** | `0.7773 → 0.7453 → 0.7292` | Stable multi-year out-of-fold ranking generalization across `N = 126`. |
| **Uncertainty Decomposition (`Prefecture` Yr 15: `95% Param CI` vs `Full 95% Pred PI`)** | BAU `45.60` (`[34.69–59.38]` vs `[8.42–169.17]`) | `95% Param CI` reflects conditional-median parameter uncertainty (`B=1,000`); `Full 95% Pred PI` adds `1,260` nested `RidgeCV` OOF `log1p` residuals (`std = 0.7102`). Policy Yr 15: Ridge `30.21`, Param CI `[24.23–36.89]`, Full Pred PI `[5.19–112.82]`. |
| **True IPCC Tier-2 Process Cross-Check (Mass-Conserved)** | Laos `0.7746` vs `0.6388` (`+21.26%`); Pref Low `33.25 → 31.01` / BAU `→ 62.07` | Laos national wood+food+yard+paper check agrees within `±30%` of EDGAR; Prefecture process FOD confirms Policy stabilization (`31.01` vs Ridge `30.21`) and steeper BAU growth (`62.07` vs Ridge `45.60`), avoiding `944,171 t CO2e` (`~13,684 cars/yr`; Urban Core `359,853 t`). |

### Distinguishing the 3 Uncertainty Intervals (`Prefecture` BAU Yr 15)
- **Bootstrap 95% Param CI (`[34.69–59.38]`):** Epistemic uncertainty of the conditional median regression curve from resampling `126` countries (`B = 1,000`).
- **Merton SDE `VaR95` (`53.83`) / Monte Carlo Fan:** 15-year forward trajectory volatility around Vientiane's known `t=0` baseline (growth, policy, and jump shocks).
- **Full 95% Cross-Country Pred PI (`[8.42–169.17]`):** Out-of-sample predictive spread for an unseen country without knowing its `t=0` baseline (adds empirical OOF `log1p` residual `std = 0.7102`, `Med APE 42.4%`); Policy vs BAU comparisons evaluate **within-city trajectory shifts** rather than raw unseen-country point predictions.

---

## 4. Training Domain & Extrapolation Bounds
- **Empirical Training Range (`N = 126`):** Min `1.02`, Median `72.12`, **`P95 = 1,014.49`**, Max `31,472.87 kg waste/km²/day`. Only **`7` microstates** exceed `P95` (`MAC, HKG, SGP, BMU, MLT, MDV, BRB`, all `< 1,100 km²`); highest non-microstate (`>= 5,000 km²`) is **Netherlands (`NLD`, `716.47 kg/km²/day`, `33,670.0 km²`)**.
- **Vientiane Status (`t = 0` & 15-Year P95 Crossings):** Both **Prefecture (`162.5`, 69.8th %ile)** and **4-District Urban Core (`697.65`, 93.7th %ile)** start **within `<= P95`** (`within_training_p95`), though applying country-level coefficients to city boundaries remains a **downscaled exploratory scenario**. Over 15 years, **Prefecture** never crosses `P95` (`Yr 15`: `235.69–429.03`); in **Urban Core**, **Policy Action** stays below `P95` (`1,011.88`), whereas **BAU crosses `P95` at Year 9** (`1,397.82` by Yr 15) and **Urban Stress crosses `P95` at Year 6** (`1,841.93` by Yr 15), triggering extrapolation warnings.
- **Global Mega-Cities (`Bangkok 7,318`, `Hanoi 1,950`, `Seattle 9,102`, `Moscow 6,001`):** Exceed `P95` (`high_density_extrapolation_warning`) and carry explicit extrapolation warnings in [geo_engine_presets.json](web-simulator/src/data/geo_engine_presets.json).

---

## 5. Primary Citations
- **World Bank:** Kaza et al. (2018), *What a Waste 2.0: A Global Snapshot of Solid Waste Management to 2050*, & WB Open Data API (`EN.POP.DNST`, `SP.URB.GROW`, `SP.POP.TOTL`, `AG.LND.TOTL.K2`, `NY.GDP.PCAP.CD`).
- **EU JRC EDGAR:** Crippa et al., *EDGAR 2025 AR5 GHG (`1970–2024`)* & *EDGAR v8.1 Air Pollutants (`1970–2022`)*.
- **IPCC (2006):** *2006 IPCC Guidelines for National Greenhouse Gas Inventories, Vol. 5: Waste* (Ch. 3 FOD).
- **Wiedinmyer et al. (2014):** *Global Emissions of Trace Gases, Particulate Matter, and Hazardous Air Pollutants from Open Burning of Domestic Waste*, *Environmental Science & Technology*, 48(16), 9523–9530.
