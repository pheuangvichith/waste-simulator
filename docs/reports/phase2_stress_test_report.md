# Phase 2 Full-Scale Volatility & Robustness Stress-Test Report
Generated (UTC): 2026-12-02T03:25:37.092611+00:00 | Runtime: `379.68s`

## Executive Scorecard
- **Axis 1 (Measurement Noise Sweep 0%–50%):** Ridge CV R2 = `0.7778` (0% noise) -> **`0.7595` (20% noise)** -> `0.6462` (50% extreme noise). Verdict: **PASS**
- **Axis 2 (1,000 Bootstrap Replicates):** Empirical Critical Benchmark 95% CI = `[19.71, 41.43]` (P50 `29.4`); `log_waste_density` & `pct_controlled` sign stability = `100.0%` / `99.4%`. Verdict: **PASS**
- **Axis 3 (K-Means Cluster Stability):** 80% Subsample ARI = **`0.8029`**; at 20% noise ARI = `0.7898` (LAO retention `100.0%`, JPN `100.0%`, SGP `94.0%`). Verdict: **PASS**
- **Axis 4 (Structural & Cross-Regional LORO):** Leave-EAS-Out blind LAO prediction = `0.5951` vs actual `0.6388` (error `6.84%`).
- **Axis 5 (Temporal Drift OOF 2018->2024):** R2 across 2018/2022/2024 = `0.7773` / `0.7453` / `0.7292` (LAO LLO err `1.6%` -> `22.07%`). Verdict: **PASS**
- **Axis 6 (Vientiane 2,000-Path Monte Carlo, Moderate Volatility):** 15-Year Empirical Critical Benchmark Breach Prob (`>= 29.40`): Low (Policy Action) = **`60.1%`**, Median (BAU) = **`95.0%`**, High (Urban Stress) = **`98.6%`**.

## Axis 1: Measurement Noise Sweep (0% – 50%)

| Noise Sigma | Model | CV R2 (log) | Std | CV RMSE (log) | CV Med APE (%) | LAO LLO Med Err (%) |
|---:|---|---:|---:|---:|---:|---:|
| ±0% | LinearRegression | 0.7765 | 0.0936 | 0.6923 | 42.3% | - |
| ±0% | Ridge | 0.7778 | 0.0926 | 0.6907 | 42.1% | 1.25% |
| ±0% | Lasso | 0.7770 | 0.0946 | 0.6916 | 42.0% | - |
| ±0% | RandomForestShallow | 0.7076 | 0.1345 | 0.7952 | 45.2% | - |
| ±5% | LinearRegression | 0.7752 | 0.0964 | 0.6936 | 42.5% | - |
| ±5% | Ridge | 0.7766 | 0.0952 | 0.6920 | 42.3% | 13.85% |
| ±5% | Lasso | 0.7758 | 0.0971 | 0.6928 | 42.3% | - |
| ±5% | RandomForestShallow | 0.7087 | 0.1406 | 0.7925 | 45.0% | - |
| ±10% | LinearRegression | 0.7713 | 0.0988 | 0.6991 | 44.2% | - |
| ±10% | Ridge | 0.7727 | 0.0975 | 0.6976 | 44.1% | 19.91% |
| ±10% | Lasso | 0.7721 | 0.0995 | 0.6981 | 43.8% | - |
| ±10% | RandomForestShallow | 0.7049 | 0.1381 | 0.8003 | 46.1% | - |
| ±20% | LinearRegression | 0.7583 | 0.0938 | 0.7213 | 46.1% | - |
| ±20% | Ridge | 0.7595 | 0.0924 | 0.7200 | 46.1% | 34.81% |
| ±20% | Lasso | 0.7589 | 0.0941 | 0.7206 | 46.0% | - |
| ±20% | RandomForestShallow | 0.6847 | 0.1389 | 0.8278 | 48.9% | - |
| ±30% | LinearRegression | 0.7307 | 0.1092 | 0.7599 | 49.8% | - |
| ±30% | Ridge | 0.7320 | 0.1080 | 0.7588 | 50.0% | 53.24% |
| ±30% | Lasso | 0.7322 | 0.1081 | 0.7584 | 49.6% | - |
| ±30% | RandomForestShallow | 0.6555 | 0.1443 | 0.8645 | 51.0% | - |
| ±50% | LinearRegression | 0.6446 | 0.1352 | 0.8756 | 57.5% | - |
| ±50% | Ridge | 0.6462 | 0.1328 | 0.8746 | 57.4% | 111.53% |
| ±50% | Lasso | 0.6473 | 0.1341 | 0.8728 | 57.2% | - |
| ±50% | RandomForestShallow | 0.5629 | 0.1540 | 0.9792 | 60.1% | - |

## Axis 2: Bootstrap Parameter & Threshold Uncertainty (B = 1,000)

| Feature | Baseline Coef | Bootstrap P50 | 95% CI | Sign Stability |
|---|---:|---:|---|---:|
| Log Waste Density | +1.3762 | +1.3688 | [+1.1182, +1.6088] | 100.0% |
| Open Dumping (%) | +0.0856 | +0.0818 | [-0.0790, +0.2672] | 83.3% |
| Landfill Disposal (%) | +0.1216 | +0.1306 | [-0.0829, +0.3039] | 89.8% |
| Controlled Recovery & WTE (%) | -0.2771 | -0.2613 | [-0.5167, -0.0517] | 99.4% |
| Waste Collection Rate (%) | +0.2436 | +0.2305 | [+0.0588, +0.4310] | 99.8% |

- **Laos Prediction 95% CI:** `{'p025': 0.2225, 'p50': 0.63, 'p975': 1.0961}` (Actual = `0.6388`)
- **Vientiane BAU Yr0 / Yr15 95% CI:** Yr0 `{'p025': 19.04, 'p50': 24.94, 'p975': 31.64}` | Yr15 `{'p025': 34.69, 'p50': 45.94, 'p975': 59.38}`
- **Empirical Critical Benchmark 95% CI:** `{'p025': 19.71, 'p50': 29.4, 'p975': 41.43}` | Early Warning 95% CI: `{'p025': 15.64, 'p50': 17.12, 'p975': 22.86}`

## Axis 3: K-Means Cluster Stability

- **80% Subsampling (100 trials):** ARI = `0.8029` (P05–P95: `[0.3571, 1.0000]`), Silhouette = `0.3371`

| Noise Sigma | Mean ARI | ARI P05–P95 | Silhouette | LAO Ret | THA Ret | VNM Ret | IND Ret | JPN Ret | SGP Ret |
|---:|---:|---|---:|---:|---:|---:|---:|---:|---:|
| ±5% | 0.9734 | [0.909, 1.000] | 0.3270 | 100.0% | 100.0% | 100.0% | 86.0% | 100.0% | 100.0% |
| ±10% | 0.8725 | [0.778, 0.973] | 0.3262 | 100.0% | 100.0% | 100.0% | 60.0% | 100.0% | 100.0% |
| ±20% | 0.7898 | [0.510, 0.907] | 0.3254 | 100.0% | 94.0% | 82.0% | 68.0% | 100.0% | 94.0% |
| ±30% | 0.6764 | [0.372, 0.845] | 0.3204 | 100.0% | 72.0% | 58.0% | 64.0% | 100.0% | 84.0% |

## Axis 4: Structural Regimes, Leave-One-Region-Out & Peer LOCO

*(Note: Axis 4 uses fixed `alpha=2.0` (`0.7776`) for fast structural regime comparisons vs nested `RidgeCV` (`0.7761`) in `02_` & `07_`.)*

| Structural Regime | N | CV R2 (log) | Std | CV Med APE (%) | LAO LLO Pred | LAO Err (%) |
|---|---:|---:|---:|---:|---:|---:|
| Full Dataset (N=126) | 126 | 0.7776 | 0.0646 | 42.2% | 0.6468 | 1.25% |
| No Microstates (<1000 km2 removed) | 112 | 0.7061 | 0.1606 | 43.4% | 0.555 | 13.13% |
| Trimmed 5%-95% Emission Tails | 112 | 0.6871 | 0.1144 | 39.7% | - | - |
| Developing & Middle-Income Only (no HIC) | 76 | 0.7114 | 0.1202 | 47.4% | 0.6749 | 5.65% |
| Recent Surveys Only (year >= 2013) | 98 | 0.7341 | 0.1818 | 40.8% | 0.5557 | 13.01% |

### Leave-One-Region-Out (LORO)
| Region Held Out | N | LORO R2 (log) | LORO RMSE (log) | LORO Med APE (%) |
|---|---:|---:|---:|---:|
| ECS | 38 | 0.5941 | 0.5980 | 25.7% |
| LCN | 31 | 0.7435 | 0.7118 | 39.4% |
| EAS | 22 | 0.8892 | 0.7003 | 51.5% |
| SSF | 13 | 0.6649 | 0.7345 | 73.5% |
| MEA | 13 | 0.7416 | 0.8582 | 47.2% |

- **Blind Laos Check (Hold-out ENTIRE `EAS` Region):** Actual = `0.6388`, Predicted without EAS = `0.5951`, Error = `6.84%`

### Leave-One-Country-Out (10 Benchmark Peers)
| ISO3 | Country | Actual GHG | LOCO Predicted | % Error |
|---|---|---:|---:|---:|
| LAO | Lao PDR | 0.639 | 0.647 | 1.3% |
| THA | Thailand | 23.541 | 17.904 | 23.9% |
| VNM | Vietnam | 25.029 | 10.482 | 58.1% |
| KHM | Cambodia | 3.584 | 2.577 | 28.1% |
| IDN | Indonesia | 7.312 | 16.911 | 131.3% |
| PHL | Philippines | 16.970 | 17.690 | 4.2% |
| IND | India | 8.212 | 33.291 | 305.4% |
| JPN | Japan | 18.083 | 30.994 | 71.4% |
| KOR | Korea, Rep. | 80.051 | 52.244 | 34.7% |
| SGP | Singapore | 1081.306 | 330.902 | 69.4% |

## Axis 5: Out-of-Fold Temporal Drift Validation (5x10 CV: 2018 -> 2022 -> 2024 EDGAR AR5 GHG)

| EDGAR Year | R2 (log) | RMSE (log) | Med APE (%) | SMAPE (%) | LAO Actual | LAO LLO Pred | LAO Err (%) |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 2018 | 0.7773 | 0.7002 | 42.8% | 58.0% | 0.6366 | 0.6468 | 1.60% |
| 2022 | 0.7453 | 0.7526 | 43.2% | 60.4% | 0.7737 | 0.6468 | 16.40% |
| 2024 | 0.7292 | 0.7793 | 44.4% | 61.4% | 0.8300 | 0.6468 | 22.07% |

## Axis 6: Vientiane 15-Year Monte Carlo (2,000 Paths) & Tornado Sensitivity

| Volatility Regime | Scenario | P(Breach <=5y) | P(Breach <=10y) | P(Breach <=15y) | Yr15 GHG P50 [P05–P95] | Yr15 PM2.5 P50 [P05–P95] |
|---|---|---:|---:|---:|---|---|
| Calm (Low Volatility) | LOW | 16.7% | 35.9% | 64.2% | 30.8 [24.1–38.5] | 31.8 [0.0–76.2] |
| Calm (Low Volatility) | MID | 64.8% | 94.8% | 99.2% | 46.0 [34.7–59.3] | 275.1 [198.7–371.5] |
| Calm (Low Volatility) | HIGH | 73.4% | 97.5% | 100.0% | 56.4 [40.8–76.7] | 641.9 [493.0–824.9] |
| Realistic (Moderate Volatility) | LOW | 25.9% | 44.0% | 60.1% | 30.9 [20.4–45.6] | 29.1 [0.0–142.0] |
| Realistic (Moderate Volatility) | MID | 59.6% | 84.5% | 95.0% | 45.2 [29.5–69.6] | 259.1 [112.9–509.1] |
| Realistic (Moderate Volatility) | HIGH | 65.2% | 92.4% | 98.6% | 55.2 [35.0–85.3] | 622.7 [335.4–1052.2] |
| Shock (High Volatility) | LOW | 39.5% | 49.6% | 59.1% | 31.0 [14.7–63.1] | 28.9 [0.0–309.4] |
| Shock (High Volatility) | MID | 54.4% | 71.4% | 81.2% | 43.4 [21.0–97.7] | 234.0 [0.0–845.8] |
| Shock (High Volatility) | HIGH | 57.0% | 76.7% | 87.5% | 52.8 [22.8–115.2] | 577.6 [152.7–1695.8] |

### Tornado Sensitivity (±30% Single-Parameter Swing around Vientiane BAU Year 15)

| Parameter | Nominal | Year 15 GHG Swing (±30%) | Year 15 PM2.5 Swing (±30%) |
|---|---:|---:|---:|
| Base Waste Density | 162.5 | 23.13 t/km2/yr | 164.91 kg/km2/yr |
| Urban Growth Rate | 0.035 | 11.72 t/km2/yr | 83.91 kg/km2/yr |
| Controlled Recovery & WTE (%) | 0.12 | 3.86 t/km2/yr | 0.00 kg/km2/yr |
| Waste Collection Rate (%) | 0.52 | 15.05 t/km2/yr | 0.00 kg/km2/yr |
| Landfill Disposal (%) | 0.5 | 6.42 t/km2/yr | 0.00 kg/km2/yr |
| Open Dumping (%) | 0.2 | 1.02 t/km2/yr | 0.00 kg/km2/yr |
| Open Burning Share (%) | 0.236 | 0.00 t/km2/yr | 164.91 kg/km2/yr |
| Open-Burning PM2.5 EF | 0.0098 | 0.00 t/km2/yr | 164.91 kg/km2/yr |
