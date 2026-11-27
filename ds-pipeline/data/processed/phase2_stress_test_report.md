# Phase 2 Full-Scale Volatility & Robustness Stress-Test Report
Generated (UTC): 2026-11-26T23:40:09.902814+00:00 | Runtime: `147.3s`

## Executive Scorecard
- **Axis 1 (Measurement Noise Sweep 0%–50%):** Ridge CV R2 = `0.7446` (0% noise) -> **`0.7598` (20% noise)** -> `0.6453` (50% extreme noise). Verdict: **PASS**
- **Axis 2 (1,000 Bootstrap Replicates):** Tipping Point 95% CI = `[19.71, 41.43]` (P50 `29.4`); `log_waste_density` & `pct_controlled` sign stability = `100.0%` / `99.4%`. Verdict: **PASS**
- **Axis 3 (K-Means Cluster Stability):** 80% Subsample ARI = **`0.8029`**; at 20% noise ARI = `0.812` (LAO retention `100.0%`, JPN `100.0%`, SGP `98.0%`). Verdict: **PASS**
- **Axis 4 (Structural & Cross-Regional LORO):** Leave-EAS-Out blind LAO prediction = `0.5951` vs actual `0.6388` (error `6.84%`).
- **Axis 5 (Temporal Drift 2018->2024):** R2 across 2018/2022/2024 = `0.8281` / `0.8013` / `0.7881` (LAO LLO err `1.6%` -> `22.07%`). Verdict: **PASS**
- **Axis 6 (Vientiane 2,000-Path Monte Carlo, Moderate Volatility):** 15-Year Tipping Point Breach Prob (`>= 29.40`): Low (Policy Action) = **`30.5%`**, Median (BAU) = **`84.5%`**, High (Urban Stress) = **`99.9%`**.

## Axis 1: Measurement Noise Sweep (0% – 50%)

| Noise Sigma | Model | CV R2 (log) | Std | CV RMSE (log) | CV Med APE (%) | LAO LLO Med Err (%) |
|---:|---|---:|---:|---:|---:|---:|
| ±0% | LinearRegression | 0.7434 | 0.0742 | 0.7166 | 41.4% | - |
| ±0% | Ridge | 0.7446 | 0.0764 | 0.7149 | 40.8% | 1.25% |
| ±0% | Lasso | 0.7441 | 0.0793 | 0.7151 | 42.4% | - |
| ±0% | RandomForestShallow | 0.6677 | 0.1627 | 0.7900 | 47.3% | - |
| ±5% | LinearRegression | 0.7752 | 0.0961 | 0.6937 | 42.7% | - |
| ±5% | Ridge | 0.7765 | 0.0949 | 0.6921 | 42.4% | 14.58% |
| ±5% | Lasso | 0.7758 | 0.0969 | 0.6929 | 42.3% | - |
| ±5% | RandomForestShallow | 0.7081 | 0.1392 | 0.7936 | 45.0% | - |
| ±10% | LinearRegression | 0.7719 | 0.0974 | 0.6985 | 44.2% | - |
| ±10% | Ridge | 0.7732 | 0.0962 | 0.6971 | 44.0% | 20.63% |
| ±10% | Lasso | 0.7725 | 0.0984 | 0.6976 | 43.9% | - |
| ±10% | RandomForestShallow | 0.7042 | 0.1366 | 0.8015 | 46.1% | - |
| ±20% | LinearRegression | 0.7587 | 0.0939 | 0.7206 | 46.2% | - |
| ±20% | Ridge | 0.7598 | 0.0924 | 0.7196 | 46.3% | 32.8% |
| ±20% | Lasso | 0.7590 | 0.0941 | 0.7205 | 45.9% | - |
| ±20% | RandomForestShallow | 0.6845 | 0.1373 | 0.8285 | 48.7% | - |
| ±30% | LinearRegression | 0.7310 | 0.1076 | 0.7597 | 49.8% | - |
| ±30% | Ridge | 0.7321 | 0.1065 | 0.7588 | 50.0% | 57.18% |
| ±30% | Lasso | 0.7323 | 0.1076 | 0.7583 | 49.6% | - |
| ±30% | RandomForestShallow | 0.6552 | 0.1444 | 0.8648 | 50.7% | - |
| ±50% | LinearRegression | 0.6438 | 0.1356 | 0.8761 | 57.2% | - |
| ±50% | Ridge | 0.6453 | 0.1334 | 0.8752 | 57.3% | 103.79% |
| ±50% | Lasso | 0.6463 | 0.1349 | 0.8736 | 56.9% | - |
| ±50% | RandomForestShallow | 0.5626 | 0.1578 | 0.9795 | 60.2% | - |

## Axis 2: Bootstrap Parameter & Threshold Uncertainty (B = 1,000)

| Feature | Baseline Coef | Bootstrap P50 | 95% CI | Sign Stability |
|---|---:|---:|---|---:|
| Log Waste Density | +1.3762 | +1.3688 | [+1.1182, +1.6088] | 100.0% |
| Open Dumping (%) | +0.0856 | +0.0818 | [-0.0790, +0.2672] | 83.3% |
| Landfill Disposal (%) | +0.1216 | +0.1306 | [-0.0829, +0.3039] | 89.8% |
| Controlled Recovery & WTE (%) | -0.2771 | -0.2613 | [-0.5167, -0.0517] | 99.4% |
| Waste Collection Rate (%) | +0.2436 | +0.2305 | [+0.0588, +0.4310] | 99.8% |

- **Laos Prediction 95% CI:** `{'p025': 0.2225, 'p50': 0.63, 'p975': 1.0961}` (Actual = `0.6388`)
- **Vientiane BAU Yr0 / Yr15 95% CI:** Yr0 `{'p025': 19.04, 'p50': 24.94, 'p975': 31.64}` | Yr15 `{'p025': 28.75, 'p50': 38.66, 'p975': 50.43}`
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
| Calm (Low Volatility) | LOW | 1.8% | 8.5% | 22.4% | 26.4 [20.7–32.8] | 35.9 [2.2–74.7] |
| Calm (Low Volatility) | MID | 44.1% | 80.8% | 95.2% | 38.8 [29.6–50.3] | 228.2 [165.2–301.7] |
| Calm (Low Volatility) | HIGH | 99.4% | 100.0% | 100.0% | 61.2 [48.4–78.0] | 542.0 [420.7–681.5] |
| Realistic (Moderate Volatility) | LOW | 9.3% | 18.6% | 30.5% | 26.0 [17.5–38.8] | 33.0 [0.0–127.4] |
| Realistic (Moderate Volatility) | MID | 46.1% | 70.2% | 84.5% | 38.3 [24.8–58.6] | 220.1 [96.5–405.1] |
| Realistic (Moderate Volatility) | HIGH | 96.0% | 99.5% | 99.9% | 60.7 [41.9–90.4] | 525.8 [285.9–892.8] |
| Shock (High Volatility) | LOW | 22.3% | 32.1% | 41.1% | 26.1 [12.5–53.3] | 28.8 [0.0–267.9] |
| Shock (High Volatility) | MID | 45.7% | 61.1% | 71.0% | 37.7 [17.0–77.9] | 191.9 [0.0–677.8] |
| Shock (High Volatility) | HIGH | 77.0% | 87.1% | 92.2% | 56.8 [25.9–115.3] | 475.2 [131.0–1339.9] |

### Tornado Sensitivity (±30% Single-Parameter Swing around Vientiane BAU Year 15)

| Parameter | Nominal | Year 15 GHG Swing (±30%) | Year 15 PM2.5 Swing (±30%) |
|---|---:|---:|---:|
| Base Waste Density | 162.5 | 19.48 t/km2/yr | 137.89 kg/km2/yr |
| Urban Growth Rate | 0.035 | 9.87 t/km2/yr | 70.16 kg/km2/yr |
| Controlled Recovery & WTE (%) | 0.1 | 2.09 t/km2/yr | 0.00 kg/km2/yr |
| Waste Collection Rate (%) | 0.48 | 11.70 t/km2/yr | 0.00 kg/km2/yr |
| Landfill Disposal (%) | 0.5 | 4.17 t/km2/yr | 0.00 kg/km2/yr |
| Open Dumping (%) | 0.2 | 1.27 t/km2/yr | 0.00 kg/km2/yr |
| Open Burning Share (%) | 0.236 | 0.00 t/km2/yr | 137.89 kg/km2/yr |
| Open-Burning PM2.5 EF | 0.0098 | 0.00 t/km2/yr | 137.89 kg/km2/yr |
