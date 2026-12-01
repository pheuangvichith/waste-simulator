# Phase 2 Modeling & Validation Report (v2 Full-Scope, Real Data Only)
Generated (UTC): 2026-12-01T13:57:18.380968+00:00

## 1. Dataset Scope & v2 Enhancements
- Clean dataset: `ds-pipeline/data/processed/clean_merged_dataset.csv` (`N = 126` countries x `42` cols; `N = 78` with EDGAR v8.1 PM2.5 `4.C`)
- **Primary Statistical Target (`y1`):** `solid_waste_ghg_t_km2_yr` — EDGAR AR5 GHG `4.A + 4.B + 4.C` (2017–2019 mean, excluding `4.D Wastewater`), `tons CO2e / km2 / yr`
- **Multi-Pollutant Air-Pollution Layer (`y2`):** Bottom-up open-burning physical accounting via Wiedinmyer et al. (2014) (`PM2.5` 9.8 kg/t, `PM10` 11.9 kg/t, `BC` 0.65 kg/t, `CO` 38.0 kg/t + Dry-Season Peak `2.0x`), adopted after raw EDGAR `4.C` regression failed CV (`R2 = -0.2097`). Note: bottom-up physical totals differ systematically from national EDGAR inventories across peers (`~5.25x` global median; Laos check `3.81` vs EDGAR `3.75` reflects Laos's lower national MSW-at-disposal intensity).
- **Unified `t=0` + 5-Yr Ramp-Up + FOD Legacy Decay:** Uses Vientiane's real composition (`64%` organic, `7%` paper) with `t1/2 = 4y / 12y`, `100-yr` steady-state spin-up, and dynamic `c(t)`.

## 2. K-Means Clustering (`k=3`) & Cross-Regional Benchmarks
- Silhouette (`k=3`): `0.3277` | PCA 2D Variance: `85.0%`
- Global Empirical Critical Benchmark: **`29.398 t CO2e/km2/yr`** (Cluster 2 Median) | Early Warning: **`17.122`** (Cluster 2 P25)

| Region | N | Med Waste Dens | Mean Coll | Mean Controlled | Mean Open Burn | Med Solid GHG |
|---|---:|---:|---:|---:|---:|---:|
| Middle East & North Africa | 13 | 67.14 | 84.2% | 8.9% | 11.2% | 21.603 |
| Europe & Central Asia | 38 | 113.84 | 91.4% | 49.5% | 3.6% | 17.25 |
| Latin America & Caribbean | 31 | 70.48 | 82.5% | 5.2% | 8.3% | 16.854 |
| East Asia & Pacific | 22 | 89.4 | 70.5% | 26.8% | 15.2% | 15.604 |
| North America | 3 | 79.44 | 99.7% | 54.3% | 0.0% | 14.285 |
| South Asia | 6 | 142.09 | 66.0% | 9.4% | 20.9% | 12.193 |
| Sub-Saharan Africa | 13 | 18.96 | 47.4% | 7.1% | 32.9% | 2.055 |
| ASEAN Countries (in Dataset) | 9 | 95.14 | 64.9% | 24.3% | 19.6% | 16.97 |

## 3. Primary Model: `B_phys_5` Solid Waste GHG (4A–4C) (`N = 126`)

| Model | CV R2 (log) | Std | Train R2 (log) | CV RMSE (log) | CV Med APE (%) |
|---|---:|---:|---:|---:|---:|
| LinearRegression | 0.7752 | 0.0663 | 0.8240 | 0.7031 | 42.7% |
| Ridge | 0.7761 | 0.0642 | 0.8237 | 0.7028 | 42.4% |
| Lasso | 0.7753 | 0.0660 | 0.8226 | 0.7039 | 42.3% |
| RandomForestShallow | 0.7125 | 0.1147 | 0.8331 | 0.7915 | 46.6% |

- **Leave-Laos-Out Validation:** `{'actual': 0.6388, 'predicted_leave_laos_out': 0.6468, 'actual_log1p': 0.494, 'predicted_log1p': 0.4989, 'abs_error': 0.008, 'pct_error': 1.25}`
- **Methodological Notes:** (1) On the unlogged raw scale across all 126 countries including extreme-density microstates (`SGP/HKG/MAC`), Ridge `cv_r2_orig = -1.7577` and `cv_mape = 106.2%`, motivating the `log1p` formulation and microstate sensitivity check; (2) `collection_rate` has a positive standardized coefficient (`+0.2436`) while `pct_controlled` is negative (`-0.2771`), indicating collection must be coupled with controlled recovery rather than routing organics into open dumps/uncontrolled landfills; (3) `cumulative_ghg_t_km2`, `cumulative_pm25_kg_km2`, and `cumulative_uncollected_tons_km2` accumulate over `t = 0..15` inclusive (`16` annual points), whereas `Policy vs BAU` Social Co-Benefits cancel `t=0` identically to yield exact `15`-year avoided totals.

## 4. Vientiane 15-Year v2 Scenarios (Unified t=0, 5y Ramp-Up, Legacy + Multi-Pollutant)

### Vientiane Prefecture (3,920 km2, 997k pop)
| Scenario | Yr0 -> Yr15 GHG (Ridge) | Yr15 GHG (Legacy) | Benchmark Yr | Yr15 Cum GHG | Yr0 -> Yr15 PM2.5 | Yr15 Dry Peak PM2.5 | Yr15 W_cum (t/km2) |
|---|---:|---:|---:|---:|---:|---:|---:|
| Low (Policy Action) | 24.68 -> 30.21 | 27.65 | 13.71 | 404.9 | 137.2 -> 33.7 | 67.4 | 240.6 |
| Median (Vientiane BAU) | 24.68 -> 45.60 | 46.08 | 3.94 | 550.5 | 137.2 -> 274.9 | 549.7 | 667.2 |
| High (Urban Stress) | 24.68 -> 55.28 | 58.74 | 3.35 | 627.1 | 137.2 -> 644.6 | 1289.1 | 951.4 |
- **Social Co-Benefits (Policy vs BAU, 15y):** `{'exposed_population': 997000, 'area_km2': 3920.0, 'years_bought_back': 9.77, 'ghg_avoided_15yr_tons': 570909.0, 'equivalent_cars_removed_per_yr': 8274.0, 'pm25_avoided_15yr_tons': 9305.0, 'uncollected_waste_avoided_15yr_tons': 1671998.0}`

### Vientiane 4-District Urban Core (348 km2, 380k pop)
| Scenario | Yr0 -> Yr15 GHG (Ridge) | Yr15 GHG (Legacy) | Benchmark Yr | Yr15 Cum GHG | Yr0 -> Yr15 PM2.5 | Yr15 Dry Peak PM2.5 | Yr15 W_cum (t/km2) |
|---|---:|---:|---:|---:|---:|---:|---:|
| Low (Policy Action) | 84.39 -> 102.88 | 94.29 | 0.0 | 1383.1 | 588.9 -> 144.8 | 289.6 | 1033.1 |
| Median (Vientiane BAU) | 84.39 -> 154.24 | 156.47 | 0.0 | 1874.1 | 588.9 -> 1180.0 | 2360.0 | 2864.3 |
| High (Urban Stress) | 84.39 -> 186.58 | 199.25 | 0.0 | 2133.1 | 588.9 -> 2767.2 | 5534.4 | 4084.4 |
- **Social Co-Benefits (Policy vs BAU, 15y):** `{'exposed_population': 380000, 'area_km2': 348.0, 'years_bought_back': 0.0, 'ghg_avoided_15yr_tons': 170844.0, 'equivalent_cars_removed_per_yr': 2476.0, 'pm25_avoided_15yr_tons': 3546.5, 'uncollected_waste_avoided_15yr_tons': 637258.0}`

