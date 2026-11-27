# Phase 2 Full-Scale Volatility & Robustness Stress-Test Report
Generated (UTC): 2026-11-27T03:24:04.828299+00:00 | Runtime: `374.33s`

## Executive Scorecard
- **Axis 1 (Measurement Noise Sweep 0%–50%):** Ridge CV R2 = `0.7778` (0% noise) -> **`0.7598` (20% noise)** -> `0.6453` (50% extreme noise). Verdict: **PASS**
- **Axis 2 (1,000 Bootstrap Replicates):** Tipping Point 95% CI = `[19.71, 41.43]` (P50 `29.4`); `log_waste_density` & `pct_controlled` sign stability = `100.0%` / `99.4%`. Verdict: **PASS**
- **Axis 3 (K-Means Cluster Stability):** 80% Subsample ARI = **`0.8029`**; at 20% noise ARI = `0.812` (LAO retention `100.0%`, JPN `100.0%`, SGP `98.0%`). Verdict: **PASS**
- **Axis 4 (Structural & Cross-Regional LORO):** Leave-EAS-Out blind LAO prediction = `0.5951` vs actual `0.6388` (error `6.84%`).
- **Axis 5 (Temporal Drift 2018->2024):** R2 across 2018/2022/2024 = `0.8281` / `0.8013` / `0.7881` (LAO LLO err `1.6%` -> `22.07%`). Verdict: **PASS**
- **Axis 6 (Vientiane 2,000-Path Monte Carlo, Moderate Volatility):** 15-Year Tipping Point Breach Prob (`>= 29.40`): Low (Policy Action) = **`60.1%`**, Median (BAU) = **`95.0%`**, High (Urban Stress) = **`98.6%`**.

## Axis 1: Measurement Noise Sweep (0% – 50%)

| Noise Sigma | Model | CV R2 (log) | Std | CV RMSE (log) | CV Med APE (%) | LAO LLO Med Err (%) |
|---:|---|---:|---:|---:|---:|---:|
| ±0% | LinearRegression | 0.7765 | 0.0936 | 0.6923 | 42.3% | - |
| ±0% | Ridge | 0.7778 | 0.0926 | 0.6907 | 42.1% | 1.25% |
| ±0% | Lasso | 0.7770 | 0.0946 | 0.6916 | 42.0% | - |
| ±0% | RandomForestShallow | 0.7076 | 0.1345 | 0.7952 | 45.2% | - |
| ±5% | LinearRegression | 0.7752 | 0.0961 | 0.6937 | 42.7% | - |
| ±5% | Ridge | 0.7765 | 0.0949 | 0.6921 | 42.4% | 14.58% |
| ±5% | Lasso | 0.7758 | 0.0969 | 0.6929 | 42.3% | - |
| ±5% | RandomForestShallow | 0.7086 | 0.1406 | 0.7927 | 45.0% | - |
| ±10% | LinearRegression | 0.7719 | 0.0974 | 0.6985 | 44.2% | - |
| ±10% | Ridge | 0.7732 | 0.0962 | 0.6971 | 44.0% | 20.63% |
| ±10% | Lasso | 0.7725 | 0.0984 | 0.6976 | 43.9% | - |
| ±10% | RandomForestShallow | 0.7045 | 0.1382 | 0.8007 | 46.1% | - |
| ±20% | LinearRegression | 0.7587 | 0.0939 | 0.7206 | 46.2% | - |
| ±20% | Ridge | 0.7598 | 0.0924 | 0.7196 | 46.3% | 32.8% |
| ±20% | Lasso | 0.7590 | 0.0941 | 0.7205 | 45.9% | - |
| ±20% | RandomForestShallow | 0.6844 | 0.1382 | 0.8285 | 48.8% | - |
| ±30% | LinearRegression | 0.7310 | 0.1076 | 0.7597 | 49.8% | - |
| ±30% | Ridge | 0.7321 | 0.1065 | 0.7588 | 50.0% | 57.18% |
| ±30% | Lasso | 0.7323 | 0.1076 | 0.7583 | 49.6% | - |
| ±30% | RandomForestShallow | 0.6560 | 0.1444 | 0.8638 | 50.7% | - |
| ±50% | LinearRegression | 0.6438 | 0.1356 | 0.8761 | 57.2% | - |
| ±50% | Ridge | 0.6453 | 0.1334 | 0.8752 | 57.3% | 103.79% |
| ±50% | Lasso | 0.6463 | 0.1349 | 0.8736 | 56.9% | - |
| ±50% | RandomForestShallow | 0.5641 | 0.1554 | 0.9780 | 60.3% | - |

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
- **Critical Tipping Point 95% CI:** `{'p025': 19.71, 'p50': 29.4, 'p975': 41.43}` | Early Warning 95% CI: `{'p025': 15.64, 'p50': 17.12, 'p975': 22.86}`

## Axis 3: K-Means Cluster Stability

- **80% Subsampling (100 trials):** ARI = `0.8029` (P05–P95: `[0.3571, 1.0000]`), Silhouette = `0.3371`

| Noise Sigma | Mean ARI | ARI P05–P95 | Silhouette | LAO Ret | THA Ret | VNM Ret | IND Ret | JPN Ret | SGP Ret |
|---:|---:|---|---:|---:|---:|---:|---:|---:|---:|
| ±5% | 0.9801 | [0.902, 1.000] | 0.3264 | 100.0% | 100.0% | 100.0% | 92.0% | 100.0% | 100.0% |
| ±10% | 0.8758 | [0.769, 0.979] | 0.3252 | 100.0% | 100.0% | 100.0% | 56.0% | 100.0% | 100.0% |
| ±20% | 0.8120 | [0.723, 0.907] | 0.3228 | 100.0% | 98.0% | 78.0% | 72.0% | 100.0% | 98.0% |
| ±30% | 0.6652 | [0.318, 0.822] | 0.3179 | 98.0% | 76.0% | 60.0% | 74.0% | 100.0% | 88.0% |

## Axis 4: Structural Regimes, Leave-One-Region-Out & Peer LOCO

| Structural Regime | N | CV R2 (log) | Std | CV Med APE (%) | LAO LLO Pred | LAO Err (%) |
|---|---:|---:|---:|---:|---:|---:|
| Full Dataset (N=126) | 126 | 0.7776 | 0.0646 | 42.2% | 0.6468 | 1.25% |
| No Microstates (<1000 km2 removed) | 112 | 0.7061 | 0.1606 | 43.4% | 0.555 | 13.13% |
| Trimmed 5%-95% Emission Tails | 112 | 0.6871 | 0.1144 | 39.7% | None | None% |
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

## Axis 5: Temporal Drift Validation (2018 -> 2022 -> 2024 EDGAR AR5 GHG)

| EDGAR Year | R2 (log) | RMSE (log) | Med APE (%) | SMAPE (%) | LAO Actual | LAO LLO Pred | LAO Err (%) |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 2018 | 0.8281 | 0.6486 | 40.8% | 54.9% | 0.6366 | 0.6468 | 1.60% |
| 2022 | 0.8013 | 0.7018 | 39.3% | 57.5% | 0.7737 | 0.6468 | 16.40% |
| 2024 | 0.7881 | 0.7297 | 41.5% | 58.8% | 0.8300 | 0.6468 | 22.07% |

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
| Controlled Recovery & WTE (%) | 0.12 | 2.98 t/km2/yr | 0.00 kg/km2/yr |
| Waste Collection Rate (%) | 0.52 | 15.05 t/km2/yr | 0.00 kg/km2/yr |
| Landfill Disposal (%) | 0.5 | 4.95 t/km2/yr | 0.00 kg/km2/yr |
| Open Dumping (%) | 0.2 | 1.51 t/km2/yr | 0.00 kg/km2/yr |
| Open Burning Share (%) | 0.236 | 0.00 t/km2/yr | 164.91 kg/km2/yr |
| Open-Burning PM2.5 EF | 0.0098 | 0.00 t/km2/yr | 164.91 kg/km2/yr |
