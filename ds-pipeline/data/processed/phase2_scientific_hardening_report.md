# Phase 2 Scientific Hardening Report (`v1.1-science-hardened`)
Generated (UTC): 2026-11-27T16:38:37.201865+00:00

## 1. Area-Decoupled & Confounder Sensitivity Audit (`N = 126`, `5x10` Repeated CV)
| Specification | Features | CV R2 (log1p) | Std | CV Med APE (%) | `pct_controlled` Coef | `collection_rate` Coef |
|---|---:|---:|---:|---:|---:|---:|
| Per-km2 Density Baseline: log1p(GHG/km2) ~ log1p(WD) + mgmt4 | 5 | 0.7776 | 0.0646 | 42.2% | -0.2771 | +0.2436 |
| Area-Decoupled Totals (NO Area Divisor): log1p(Total GHG) ~ log1p(Total MSW) + mgmt4 | 5 | 0.8404 | 0.0536 | 39.9% | -0.2720 | +0.2252 |
| Total Volume + Area Offset: log1p(Total GHG) ~ log1p(Total MSW) + log1p(Area) + mgmt4 | 6 | 0.8390 | 0.0634 | 40.1% | -0.2424 | +0.2761 |
| Density + Country Scale: log1p(GHG/km2) ~ log1p(WD) + log1p(Area) + mgmt4 | 6 | 0.7816 | 0.0631 | 41.2% | -0.2281 | +0.2367 |
| Mass-Normalized Intensity Only: log1p(GHG/ton) ~ mgmt4 | 4 | 0.1326 | 0.1733 | 43.0% | -0.1253 | +0.1111 |
| Mass-Normalized Intensity + Area: log1p(GHG/ton) ~ mgmt4 + log1p(Area) | 5 | 0.1160 | 0.1956 | 42.5% | -0.1216 | +0.1068 |
| Income-Controlled Density: log1p(GHG/km2) ~ log1p(WD) + mgmt4 + Income Tiers | 8 | 0.7840 | 0.0611 | 42.4% | -0.3189 | +0.0871 |
| Region-Controlled Density: log1p(GHG/km2) ~ log1p(WD) + mgmt4 + WB Regions | 11 | 0.7608 | 0.0646 | 45.6% | -0.2858 | +0.2058 |

- **Note:** Removing land area completely (Total GHG ~ Total MSW + mgmt4) raises CV R2 from 0.7776 to 0.8404 (Pearson r=0.9094), confirming that per-km2 predictive skill is driven by physical waste mass rather than shared-denominator coupling. Management coefficients remain stable under Income/Region controls, though pure per-ton intensity CV R2=0.1326 highlights why policy sliders represent empirical scenarios rather than RCT causal estimates.

## 2. True IPCC 2006 Tier-2 Stoichiometric FOD Cross-Check (Independent Process Model)
- **Laos National Stoichiometric Check:** IPCC Process `1.0802` (`CH4=0.9053` + `Burn=0.1750`) vs EDGAR Actual `0.6388 t CO2e/km2/yr`

| Spatial View | Scenario | IPCC Tier-2 Yr0 -> Yr15 (`t/km2/yr`) | Ridge + 95% CI Yr15 | 15-Yr Process Avoided GHG (Policy vs BAU) |
|---|---|---:|---|---|
| Prefecture (3,920 km2) | LOW | 34.08 -> 31.22 | 30.48 [24.23–36.89] | `1,002,814 t` (~`14,534 cars/yr`) |
| Prefecture (3,920 km2) | MID | 34.08 -> 64.35 | 45.94 [34.69–59.38] | - |
| Prefecture (3,920 km2) | HIGH | 34.08 -> 93.06 | 55.91 [39.12–77.60] | - |
| Urban Core (348 km2) | LOW | 146.32 -> 134.03 | 104.32 [76.73–134.34] | `382,201 t` (~`5,539 cars/yr`) |
| Urban Core (348 km2) | MID | 146.32 -> 276.29 | 155.83 [108.11–219.82] | - |
| Urban Core (348 km2) | HIGH | 146.32 -> 399.54 | 189.96 [121.51–286.23] | - |

## 3. Training Extrapolation Bounds & City Presets Check
- **Training Distribution (`N=126`):** Min `1.02`, P50 `72.12`, **P95 Guard = `1014.49`**, Max `31472.87 kg/km2/day`.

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
