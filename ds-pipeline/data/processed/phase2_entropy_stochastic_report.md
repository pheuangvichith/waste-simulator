# Phase 2 Advanced Math: Entropy, 55-Yr EDGAR Dynamics & Jump-Diffusion SDE Report
Generated (UTC): 2026-11-27T15:22:40.873299+00:00

## 1. Field Empirical Calibration (Real EDGAR 1995-2024 & WB 2015-2024)
- **Laos EDGAR Modern Drift (`1995-2024`):** `+6.14%/yr` vs Vientiane Scenario Compounded Growth (`Low +2.51%`, `BAU +4.74%`, `High +6.69%`)
- **Laos EDGAR Volatility (`1995-2024`):** `1.74%/yr` | ASEAN Median EDGAR Vol: `1.24%/yr` | ASEAN WB Urban Growth Std: `0.46%/yr`
- **Calibrated SDE Diffusion (`sigma_W`):** `2.92%/yr` | **Jump Rate (`lambda`):** `0.069/yr` | **Jump Size (`mu_J, sigma_J`):** `(+0.06%, 4.47%)`

## 2. Information Theory: Waste-Mix Shannon Entropy & Mutual Information (N = 126)
- **Vientiane Baseline Entropy (`[0.20, 0.50, 0.10, 0.20]`):** `1.761 bits` (normalized `0.8805`), JSD to Best-Case = `0.4065 bits`
- **Inter-Cluster Emission Separation JSD (KDE `log1p GHG`):** `best_case_vs_transition_bits=0.392`, `transition_vs_critical_bits=0.6068`, `best_case_vs_critical_bits=0.0514`

| Cluster | Countries | Mean Shannon H (bits) | Median H (bits) | IQR [P25-P75] |
|---|---:|---:|---:|---|
| Best-Case | 28 | 0.66 | 0.7082 | [0.2975, 0.9984] |
| Transition | 47 | 0.8084 | 0.9294 | [0.3746, 1.1885] |
| Critical | 51 | 0.834 | 0.9427 | [0.4518, 1.1399] |

### Top Drivers by Non-Linear Mutual Information `I(X; log1p(GHG))` vs `|Pearson r|`
| Feature | N | Mutual Info (bits) | Gaussian Linear MI (bits) | Non-Linear Surplus (bits) | `|r|` |
|---|---:|---:|---:|---:|---:|
| Log Waste Density | 126 | 1.1989 | 1.0393 | 0.1596 | 0.8736 |
| Open Burning Proxy (%) | 126 | 0.2592 | 0.1625 | 0.0967 | 0.4491 |
| Collection Rate (%) | 126 | 0.228 | 0.1404 | 0.0876 | 0.4205 |
| Landfill Disposal (%) | 126 | 0.1023 | 0.0283 | 0.074 | 0.1961 |
| Total Unmanaged (%) | 126 | 0.0996 | 0.0731 | 0.0265 | 0.3105 |
| Waste-Mix Shannon Entropy | 126 | 0.0566 | 0.0097 | 0.0469 | 0.1154 |
| Controlled Recovery (%) | 126 | 0.0 | 0.0181 | 0.0 | 0.1575 |
| Open Dumping (%) | 126 | 0.0 | 0.0283 | 0.0 | 0.1962 |
| Organic Composition (%) | 119 | 0.0 | 0.0018 | 0.0 | 0.0506 |

## 3. 55-Year Real EDGAR Solid-Waste GHG Dynamics (`1970-2024`) across 10 Peers
| ISO3 | Country | 1970->2024 (Gg) | 55y Mult | Modern Drift | Modern Vol | PE3 (norm) | Spectral H | Hurst R/S | Lag-1 AC |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| LAO | Lao PDR | 8.65->191.57 | 22.15x | +6.14% | 1.74% | 0.8688 | 0.6322 | 0.9579 | +0.752 |
| THA | Thailand | 1430.12->15568.56 | 10.89x | +4.26% | 1.85% | 0.8565 | 0.8981 | 0.7845 | +0.606 |
| VNM | Vietnam | 785.79->10907.89 | 13.88x | +5.46% | 0.84% | 0.8865 | 0.9098 | 0.8435 | +0.452 |
| KHM | Cambodia | 147.44->938.53 | 6.37x | +5.72% | 1.50% | 0.8597 | 0.7704 | 0.7462 | +0.649 |
| IDN | Indonesia | 920.79->17978.31 | 19.52x | +4.54% | 1.17% | 0.904 | 0.9177 | 0.8156 | +0.428 |
| PHL | Philippines | 819.44->6589.68 | 8.04x | +2.92% | 1.33% | 0.8638 | 0.7507 | 0.9354 | +0.563 |
| IND | India | 3171.79->29797.28 | 9.39x | +4.00% | 0.52% | 0.8865 | 0.9909 | 0.5631 | +0.241 |
| JPN | Japan | 10793.94->5401.52 | 0.5x | -3.68% | 3.06% | 0.8811 | 0.7276 | 0.9176 | +0.338 |
| KOR | Korea, Rep. | 1462.82->8344.64 | 5.7x | +0.86% | 2.30% | 0.8565 | 0.6682 | 0.9806 | +0.687 |
| SGP | Singapore | 225.78->872.27 | 3.86x | +2.50% | 0.76% | 0.8857 | 0.9348 | 0.7364 | +0.395 |

## 4. Field-Calibrated Jump-Diffusion + OU SDE Results (`5,000` Paths x `180` Months)
| Scenario | Lyapunov Lambda_15 | S(5y) | S(10y) | S(15y) | Crossing Yr P50 [P10-P90] | Yr15 P50 | Yr15 VaR95 | Yr15 CVaR95 | h(Yr1)->h(Yr15) Vasicek |
|---|---:|---:|---:|---:|---|---:|---:|---:|---|
| Low (Policy Action) | +0.0131 | 99.24% | 74.4% | 30.9% | 12.67y [8.17y–>15y] | 30.101 | 35.796 | 37.511 | 1.9373->3.7491b |
| Median (Vientiane BAU) | +0.0399 | 16.9% | 0.06% | 0.0% | 3.75y [2.42y–5.58y] | 45.221 | 53.832 | 56.365 | 2.0228->4.3057b |
| High (Urban Stress) | +0.0526 | 6.54% | 0.0% | 0.0% | 3.25y [2.08y–4.75y] | 54.882 | 65.616 | 68.925 | 2.013->4.6039b |
