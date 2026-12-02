# Phase 2 Scientific Hardening Report (`v1.7-ds-hardened`)
Generated (UTC): 2026-12-02T03:28:20.523224+00:00

## 1. Area-Decoupled & Confounder Sensitivity Audit (`N = 126`, `5x10` Nested `RidgeCV`)
| Specification | Features | CV R2 (log1p) | Std | CV Med APE (%) | `pct_controlled` Coef | `collection_rate` Coef |
|---|---:|---:|---:|---:|---:|---:|
| Per-km2 Density Baseline: log1p(GHG/km2) ~ log1p(WD) + mgmt4 | 5 | 0.7761 | 0.0642 | 42.4% | -0.2771 | +0.2436 |
| Area-Decoupled Totals (NO Area Divisor): log1p(Total GHG) ~ log1p(Total MSW) + mgmt4 | 5 | 0.8401 | 0.0536 | 39.8% | -0.2720 | +0.2252 |
| Total Volume + Area Offset: log1p(Total GHG) ~ log1p(Total MSW) + log1p(Area) + mgmt4 | 6 | 0.8381 | 0.0633 | 40.2% | -0.2424 | +0.2761 |
| Density + Country Scale: log1p(GHG/km2) ~ log1p(WD) + log1p(Area) + mgmt4 | 6 | 0.7796 | 0.0624 | 41.4% | -0.2281 | +0.2367 |
| Mass-Normalized Intensity Only: log1p(GHG/ton) ~ mgmt4 | 4 | 0.1307 | 0.1465 | 42.4% | -0.1052 | +0.0937 |
| Mass-Normalized Intensity + Area: log1p(GHG/ton) ~ mgmt4 + log1p(Area) | 5 | 0.1209 | 0.1631 | 41.8% | -0.0846 | +0.0723 |
| Income-Controlled Density: log1p(GHG/km2) ~ log1p(WD) + mgmt4 + Income Tiers | 8 | 0.7821 | 0.0617 | 42.4% | -0.2921 | +0.0977 |
| Region-Controlled Density: log1p(GHG/km2) ~ log1p(WD) + mgmt4 + WB Regions | 11 | 0.7594 | 0.0644 | 45.0% | -0.2516 | +0.2019 |
| GDP-Controlled Density: log1p(GHG/km2) ~ log1p(WD) + mgmt4 + log1p(GDP/cap) | 6 | 0.7841 | 0.0688 | 42.6% | -0.3699 | +0.1086 |
| Measurement-Controlled Density: log1p(GHG/km2) ~ log1p(WD) + mgmt4 + DisposalOnly + WhereMissing + VintageGap | 8 | 0.7686 | 0.0664 | 46.8% | -0.1968 | +0.2148 |
| Full Confounder Controls: log1p(GHG/km2) ~ log1p(WD) + mgmt4 + log1p(GDP) + DisposalOnly + WhereMissing + VintageGap | 9 | 0.7832 | 0.0692 | 45.6% | -0.2908 | +0.0659 |

- **Note:** Removing land area completely (Total GHG ~ Total MSW + mgmt4) raises nested RidgeCV R2 from 0.7761 (+/-0.0642) to 0.8401 (+/-0.0536; Pearson r=0.9094), which reduces concern about shared-denominator coupling (note: totals still co-vary with country scale; partial r controlling for log1p(Area) = 0.7926; non-microstate >=5,000 km2 n=107 r=0.8564 vs small/microstate n=19 r=0.8508). Under Income controls (CV R2=0.7821) and WB Region controls (CV R2=0.7594), pct_controlled remains strongly negative (-0.2921 and -0.2516 vs baseline -0.2771), whereas collection_rate attenuates by 59.9% under Income controls (+0.2436 -> +0.0977) and by 72.9% under continuous log1p(GDP)+DisposalOnly+Vintage controls (CV R2=0.7832, coef=+0.0659; GDP-only coef=+0.1086, Disposal+Vintage CV R2=0.7686). Pure per-ton intensity CV R2=0.1307 further underscores that policy sliders represent empirical scenario associations rather than RCT causal estimates.
- **Laos Measurement & Vintage Gap:** National WAW (`At disposal site`): `0.1447 kg/cap/day` vs Vientiane city survey: `0.6389` (`4.42x` higher); `19` countries measure at disposal/landfill site only, `28` surveys pre-2013.

## 2. True IPCC 2006 Tier-2 Stoichiometric FOD Cross-Check & Uncertainty Decomposition
- **Laos National Wood-Pool Mass-Conserved Check** (`food=16.9%`, `yard=1.2%`, `paper=2.8%`, `wood=38.2%`, `DOC_wood=0.43`, `k_wood=0.035/yr`): IPCC Process `0.7746` (`CH4=0.5996` + `Burn=0.1750`; `effective_disposal=0.6450`, `effective_burn=0.2550`) vs EDGAR Actual `0.6388 t CO2e/km2/yr` (`+21.26%`).
- **Scope Note:** Covers IPCC 4.A solid waste disposal CH4 + 4.C open burning; omits 4.B biological treatment & 4.C controlled WTE fossil CO2 (conservative lower bound on controlled scenarios).
- **Uncertainty Bands:** Deterministic `Ridge Point` (`alpha=2.0`) | `95% Param CI` (bootstrap of conditional median, `B=1,000`) | `Full 95% Pred PI` (combining bootstrap parameters + `1260` nested `RidgeCV` OOF `log1p` residuals, `std=0.7102`, `q025=-1.6054`, `q975=1.2624`).

| Spatial View | Scenario | IPCC Tier-2 Yr0 -> Yr15 (`t/km2/yr`) | Ridge Point Yr15 | 95% Param CI Yr15 | Full 95% Pred PI Yr15 | 15-Yr Process Avoided GHG (Policy vs BAU) |
|---|---|---:|---:|---|---|---|
| Prefecture (3,920 km2) | LOW | 33.25 -> 31.01 | 30.21 | [24.23–36.89] | [5.19–112.82] | `944,171 t` (~`13,684 cars/yr`) |
| Prefecture (3,920 km2) | MID | 33.25 -> 62.07 | 45.60 | [34.69–59.38] | [8.42–169.17] | - |
| Prefecture (3,920 km2) | HIGH | 33.25 -> 80.82 | 55.28 | [39.12–77.60] | [9.56–211.65] | - |
| Urban Core (348 km2) | LOW | 142.75 -> 133.12 | 102.88 | [76.73–134.34] | [19.42–366.03] | `359,853 t` (~`5,215 cars/yr`) |
| Urban Core (348 km2) | MID | 142.75 -> 266.48 | 154.24 | [108.11–219.82] | [29.31–585.27] | - |
| Urban Core (348 km2) | HIGH | 142.75 -> 346.98 | 186.58 | [121.51–286.23] | [35.84–727.74] | - |

## 3. Training Extrapolation Bounds, City Presets & Vientiane P95 Crossings
- **Training Distribution (`N=126`):** Min `1.02`, P50 `72.12`, **P95 Guard = `1014.49`**, Max `31472.87 kg/km2/day`.
- **Countries Above P95 (7):** `MAC, HKG, SGP, BMU, MLT, MDV, BRB` (all island/city microstates < 1,100 km2). Highest non-microstate (>= 5,000 km2): `NLD` (Netherlands, `716.47 kg/km2/day`, `33,670.0 km2`).

### City Presets Classification
| City Preset | Waste Density (`kg/km2/d`) | Training %ile | Status |
|---|---:|---:|---|
| Vientiane Prefecture (3,920 km2) | 162.50 | 69.8% | `within_training_p95` |
| Vientiane 4-District Core (348 km2) | 697.65 | 93.7% | `within_training_p95` |
| Bangkok Metropolitan (THA) | 7,317.81 | 98.4% | `high_density_extrapolation_warning` |
| Hanoi Municipality (VNM) | 1,949.99 | 96.0% | `high_density_extrapolation_warning` |
| Seattle City (USA) | 9,101.75 | 98.4% | `high_density_extrapolation_warning` |
| Berlin City-State (DEU) | 4,149.25 | 96.8% | `high_density_extrapolation_warning` |
| Stockholm Municipality (SWE) | 5,816.57 | 97.6% | `high_density_extrapolation_warning` |
| Moscow Metropolis (RUS) | 6,000.99 | 97.6% | `high_density_extrapolation_warning` |
| Kemerovo, Siberia (RUS) | 1,763.62 | 95.2% | `high_density_extrapolation_warning` |
| Yokohama City (JPN) | 7,409.24 | 98.4% | `high_density_extrapolation_warning` |

### Vientiane 15-Year Trajectory P95 Crossing Audit
| Spatial View | Scenario | Year 0 WD (`kg/km2/d`) | Year 15 WD (`kg/km2/d`) | Crosses P95 (`1,014.49`)? | First Year Above P95 |
|---|---|---:|---:|---|---|
| Prefecture (3,920 km2) | LOW | 162.50 | 235.69 | No | `Never (<= Yr 15)` |
| Prefecture (3,920 km2) | MID | 162.50 | 325.59 | No | `Never (<= Yr 15)` |
| Prefecture (3,920 km2) | HIGH | 162.50 | 429.03 | No | `Never (<= Yr 15)` |
| Urban Core (348 km2) | LOW | 697.65 | 1,011.88 | No | `Never (<= Yr 15)` |
| Urban Core (348 km2) | MID | 697.65 | 1,397.82 | YES | `Year 9` |
| Urban Core (348 km2) | HIGH | 697.65 | 1,841.93 | YES | `Year 6` |

## 4. Original-Scale Retransformation Bias & Gamma/Tweedie GLM Benchmark (`5x10` Nested CV)
- **Duan's Smearing Estimator (fold-safe `mean(exp(resid))`):** `1.2161 ± 0.0179`
- **Interpretation:** Raw np.expm1(pred_log) estimates the conditional MEDIAN of solid_waste_ghg_t_km2_yr; multiplying by fold-safe Duan's Smearing Estimator (mean=1.2161) estimates the conditional MEAN (~+21.6%). On non-microstates (area >= 1,000 km2, n=112), Duan improves pooled R2_orig (0.5084 -> 0.5979); across all 126 countries, log-residual heteroscedasticity and extreme microstate leverage (e.g. MAC) degrade pooled all-126 R2_orig, so median estimates remain primary for Laos/Vientiane relative scenario curves calibrated at t=0.

| Estimator | CV R2 (log1p) | CV R2 Orig (Fold Mean) | Pooled OOF R2 Orig | OOF RMSE | OOF MAE | OOF MAPE (%) | OOF Med APE (%) |
|---|---:|---:|---:|---:|---:|---:|---:|
| RidgeCV log1p -> expm1 (Conditional Median) | 0.7761 | -1.7577 | 0.0136 | 367.14 | 70.08 | 106.4% | 42.7% |
| RidgeCV log1p -> Duan Smearing (Conditional Mean) | 0.7598 | -3.0404 | -0.1781 | 401.25 | 73.00 | 135.2% | 47.4% |
| Gamma GLM (Log Link, Inner 3-Fold Alpha CV) | 0.7091 | -6.0175 | -1.0576 | 530.28 | 90.98 | 161.2% | 53.8% |
| Tweedie GLM (Power=1.5, Log Link, Inner 3-Fold CV) | 0.4223 | -31.8612 | -5.9602 | 975.28 | 137.81 | 329.8% | 93.0% |

### 10-Peer LOCO Comparison (% Abs Error)
| ISO3 | Actual | Ridge Med Err | Duan Mean Err | Gamma GLM Err | Tweedie p=1.5 Err |
|---|---:|---:|---:|---:|---:|
| LAO | 0.64 | 1.3% | 57.7% | 376.9% | 1417.9% |
| THA | 23.54 | 23.9% | 6.3% | 21.6% | 19.3% |
| VNM | 25.03 | 58.1% | 48.2% | 49.7% | 40.2% |
| KHM | 3.58 | 28.1% | 6.2% | 39.4% | 323.3% |
| IDN | 7.31 | 131.3% | 184.5% | 125.3% | 373.2% |
| PHL | 16.97 | 4.2% | 28.4% | 14.7% | 152.0% |
| IND | 8.21 | 305.4% | 392.7% | 336.0% | 545.5% |
| JPN | 18.08 | 71.4% | 109.8% | 150.3% | 336.8% |
| KOR | 80.05 | 34.7% | 20.2% | 17.1% | 28.6% |
| SGP | 1081.31 | 71.2% | 64.8% | 63.1% | 77.4% |
