# Phase 2 Modeling & Validation Report (Real Data Only)
Generated (UTC): 2026-11-26T17:33:55.648578+00:00

## 1. Dataset Scope & Dual-Engine Design
- Clean dataset: `ds-pipeline/data/processed/clean_merged_dataset.csv` (`N = 126` countries; `N = 81` with EDGAR v8.1 PM2.5 `4.C`)
- Microstates (`< 1,000 km2`): `14` countries (retained in primary run and checked in sensitivity analysis below)
- **Primary Statistical Target (`y1`):** `solid_waste_ghg_t_km2_yr` — EDGAR AR5 GHG `4.A + 4.B + 4.C` (2017–2019 mean, excluding `4.D Wastewater`), unit `tons CO2e / km2 / yr`
- **Air-Pollution Layer (`y2`):** Open-Burning $PM_{2.5}$ Physics Engine (`EF = 9.8 kg PM2.5 / ton burned waste`, IPCC 2006 / Wiedinmyer et al. 2014), validated directly against Laos EDGAR v8.1 `4.C` (`3.810` vs `3.747 kg/km2/yr`, error `1.7%`).

## 2. K-Means Clustering (`k=3`, `C2_4feat_core`) & Tipping Point
- Silhouette Score (`k=3`): `0.3277`
- PCA 2D Explained Variance: `57.6% + 27.5% = 85.0%`

| k | Inertia | Silhouette |
|---:|---:|---:|
| 2 | 314.87 | 0.3359 |
| 3 | 233.28 | 0.3277 |
| 4 | 178.04 | 0.3440 |
| 5 | 142.79 | 0.3479 |
| 6 | 120.73 | 0.3408 |

### Cluster Centroids (Semantic Assignment)
| Cluster ID | Label | Count | Med Waste Dens (kg/km2/d) | Mean Coll | Mean Unmanaged | Mean Controlled | Med Solid GHG (t/km2/yr) | P25 Solid GHG |
|---:|---|---:|---:|---:|---:|---:|---:|---:|
| 0 | Best-Case | 28 | 188.06 | 0.981 | 0.028 | 0.765 | 21.231 | 13.966 |
| 1 | Transition | 47 | 17.93 | 0.647 | 0.649 | 0.082 | 2.754 | 1.359 |
| 2 | Critical | 51 | 115.3 | 0.823 | 0.305 | 0.104 | 29.398 | 17.122 |

- **Critical Tipping Point (Cluster 2 Median):** `29.398 tons CO2e / km2 / yr`
- **Early Warning Threshold (Cluster 2 P25):** `17.122 tons CO2e / km2 / yr`

### Peer Country Cluster Assignments
| ISO3 | Country | Cluster | Waste Dens (kg/km2/d) | Coll | Controlled | Unmanaged | Solid GHG (t/km2/yr) | Pred GHG |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| JPN | Japan | 0 | 321.10 | 1.00 | 0.86 | 0.13 | 18.083 | 30.322 |
| KOR | Korea, Rep. | 0 | 574.60 | 1.00 | 0.84 | 0.00 | 80.051 | 53.134 |
| SGP | Singapore | 0 | 7181.51 | 1.00 | 0.98 | 0.00 | 1081.306 | 366.507 |
| IND | India | 1 | 174.85 | 0.78 | 0.23 | 0.77 | 8.212 | 31.418 |
| KHM | Cambodia | 1 | 16.90 | 0.50 | 0.00 | 1.00 | 3.584 | 2.649 |
| LAO | Lao PDR | 1 | 4.18 | 0.55 | 0.10 | 0.60 | 0.639 | 0.647 |
| IDN | Indonesia | 2 | 95.14 | 0.45 | 0.07 | 0.24 | 7.312 | 16.158 |
| PHL | Philippines | 2 | 134.44 | 0.70 | 0.28 | 0.72 | 16.970 | 17.660 |
| THA | Thailand | 2 | 144.01 | 0.37 | 0.20 | 0.54 | 23.541 | 18.257 |
| VNM | Vietnam | 2 | 83.66 | 0.72 | 0.38 | 0.62 | 25.029 | 10.817 |

## 3. Primary Model: `B_phys_5` Solid Waste GHG (4A–4C) (`N = 126`)

| Model | CV R2 (log) | Std | Train R2 (log) | CV RMSE (log) | CV RMSE (orig) | CV R2 (orig) | CV MAPE (%) | CV Med APE (%) | CV SMAPE (%) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| LinearRegression | 0.7752 | 0.0663 | 0.8240 | 0.7031 | 267.18 | -2.4961 | 105.7% | 42.7% | 58.1% |
| Ridge | 0.7761 | 0.0642 | 0.8237 | 0.7028 | 259.86 | -1.7577 | 106.2% | 42.4% | 58.1% |
| Lasso | 0.7753 | 0.0660 | 0.8226 | 0.7039 | 253.33 | -1.6353 | 105.7% | 42.3% | 57.9% |
| RandomForestShallow | 0.7125 | 0.1147 | 0.8331 | 0.7915 | 220.15 | 0.1639 | 120.5% | 46.6% | 58.8% |

- **Selected Model:** `Ridge` (`alpha = 2.0`, `target_transform = log1p`)
- **Leave-Laos-Out Validation:** `{'actual': 0.6388, 'predicted_leave_laos_out': 0.6468, 'actual_log1p': 0.494, 'predicted_log1p': 0.4989, 'abs_error': 0.008, 'pct_error': 1.25}`

| Feature | Standardized Coef | Permutation Importance (R2 drop) |
|---|---:|---:|
| `log_waste_density` (Log Waste Density (kg/km2/day)) | +1.3762 | 1.5847 ± 0.1520 |
| `pct_controlled` (Controlled Recovery & WTE (%)) | -0.2771 | 0.0639 ± 0.0150 |
| `collection_rate` (Waste Collection Rate (%)) | +0.2436 | 0.0495 ± 0.0124 |
| `pct_landfill` (Landfill Disposal (%)) | +0.1216 | 0.0118 ± 0.0055 |
| `pct_open_dump` (Open Dumping (%)) | +0.0856 | 0.0060 ± 0.0040 |

- **Sensitivity Check (Excluding Microstates `<1000 km2`, `N=112`):** Ridge `cv_r2 = 0.7046`, `cv_median_ape = 43.6%`, `cv_rmse_orig = 143.84`

## 4. Open-Burning PM2.5 Physics Layer & EDGAR 4.C Diagnostic

- **Laos EDGAR 4.C vs Physics EF (9.8 kg/t):** Actual = `3.747 kg/km2/yr`, Physics = `3.810 kg/km2/yr`, **Error = `1.68%`**
- **Honest Cross-Country EDGAR 4.C Regression Diagnostic (`N = 81`):** Rejected for extrapolation because Ridge `cv_r2 = -0.1362` (HIC filtered incinerators vs microstate hubs + omitted IND).

## 5. Vientiane Capital 15-Year 3-Level Scenarios

| Scenario | Year 0 GHG (t/km2/yr) | Year 15 GHG (t/km2/yr) | Years to Early Warning (17.12) | Years to Critical Tipping (29.40) | Year 0 PM2.5 (kg/km2/yr) | Year 15 PM2.5 (kg/km2/yr) |
|---|---:|---:|---:|---:|---:|---:|
| Low (Policy Action) | 21.58 | 26.13 | 0.0 | None | 29.1 | 36.3 |
| Median (Vientiane BAU) | 24.68 | 38.28 | 0.0 | 5.96 | 137.2 | 229.8 |
| High (Urban Stress) | 32.90 | 60.94 | 0.0 | 0.0 | 261.6 | 543.8 |
