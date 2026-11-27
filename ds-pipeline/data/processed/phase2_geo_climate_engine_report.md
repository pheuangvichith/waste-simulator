# Geo-Adaptive Portable Waste Emission Engine Report (`feat/geo-climate-engine`)
Generated (UTC): 2026-11-27T08:33:54.662967+00:00

## 1. Engine Design (Invariant Statistical Core + 6-Trait Location/Climate Adapter)
1. **IPCC Table 3.3 Climate Kinetics (`k_fast`, `k_slow`):** Tropical Wet (`4y/12y`), Temperate (`6.5y/14y`), Arid (`9y/16y`), Boreal/Siberia (`14y/26y`).
2. **Local Waste Composition (`organic_share`, `paper_share`):** Sourced per city/country from World Bank *What a Waste 2.0*.
3. **Landfill Gas Capture Efficiency (`R` factor):** USA `40%`, Western/Northern Europe `45%`, Japan `40%` vs Laos/Russia `0–5%`.
4. **Filtered WTE vs Informal Open Burning:** Clean WTE (`0.02 kg PM2.5/t`) separated from open burning (`9.8 kg PM2.5/t`).
5. **Hemisphere Phase Flip & Winter Snow Suppression:** Southern Hemisphere `+6 mo` inversion + Boreal winter snow dampening.
6. **Local Urban & Per-Capita Growth Maturity:** Country-level `SP.URB.GROW` (`latest`) + income-tier saturation.

## 2. Experiment A: Climate-Invariance Proof (Leave-One-Climate-Zone-Out)
| Held-Out Climate Zone | Countries (n) | Core_5 Invariant R2 | Naive Core_5 + Climate k R2 |
|---|---:|---:|---:|
| Tropical Wet (Indochina / Monsoon) | 57 | 0.8148 | 0.7821 |
| Arid / Dry (Middle East / Steppe) | 10 | 0.8408 | 0.8434 |
| Temperate Wet (USA / W. Europe / Japan) | 51 | 0.7195 | 0.703 |
| Boreal / Subarctic (Northern Russia / Nordics) | 8 | 0.4791 | 0.5759 |

## 3. Experiment B: Teleportation Counterfactual (Identical Vientiane BAU Load in 4 Climates)
| Climate Zone | t1/2 fast (y) | k_fast (/y) | Yr0 Decay Flux (t/km2/y) | Yr15 Un-Decayed Stock (t/km2) | Yr15 Legacy GHG |
|---|---:|---:|---:|---:|---:|
| Tropical Wet (Laos / ASEAN) | 4.0 | 0.1733 | 21.43 | 324.84 | 48.1766 |
| Temperate Wet (USA / W. Europe) | 6.5 | 0.1066 | 17.15 | 428.59 | 49.9047 |
| Arid Dry (Middle East / Steppe) | 9.0 | 0.077 | 14.14 | 504.61 | 51.287 |
| Boreal Cold (N. Russia / Siberia) | 14.0 | 0.0495 | 10.24 | 610.0 | 53.1724 |

## 4. Experiment C: 10 Real Global Cities Simulation (BAU vs Circular Policy)
| City Preset | Climate Zone | WD0 (kg/km2/d) | Org/Pap (%) | LFG Cap | Urb Growth | Yr0 GHG | BAU Yr15 GHG | Policy Yr15 GHG | BAU Tip Yr |
|---|---|---:|---|---:|---:|---:|---:|---:|---:|
| Vientiane Prefecture (3,920 km2) | tropical_wet | 162.5 | 64.0%/7.0% | 0% | 3.50% | 24.68 | 45.60 | 30.21 | 3.94 |
| Vientiane 4-District Core (348 km2) | tropical_wet | 697.6468550000001 | 64.0%/7.0% | 0% | 3.50% | 84.39 | 154.24 | 102.88 | 0.0 |
| Bangkok Metropolitan (THA) | tropical_wet | 7317.81 | 48.7%/15.2% | 5% | 1.47% | 386.99 | 512.57 | 483.89 | 0.0 |
| Hanoi Municipality (VNM) | tropical_wet | 1949.99 | 61.7%/5.9% | 5% | 1.57% | 243.93 | 343.55 | 283.65 | 0.0 |
| Seattle City (USA) | temperate_wet | 9101.75 | 53.8%/20.3% | 40% | 1.03% | 646.81 | 752.81 | 584.44 | 0.0 |
| Berlin City-State (DEU) | temperate_wet | 4149.25 | 44.0%/10.0% | 45% | 0.42% | 235.38 | 254.21 | 252.24 | 0.0 |
| Stockholm Municipality (SWE) | boreal_subarctic | 5816.57 | 40.4%/24.8% | 45% | 0.57% | 322.36 | 354.56 | 350.85 | 0.0 |
| Moscow Metropolis (RUS) | boreal_subarctic | 6000.99 | 22.0%/17.0% | 5% | 0.07% | 758.83 | 844.68 | 568.66 | 0.0 |
| Kemerovo, Siberia (RUS) | boreal_subarctic | 1763.62 | 17.0%/45.0% | 0% | 0.07% | 286.41 | 318.87 | 209.81 | 0.0 |
| Yokohama City (JPN) | temperate_wet | 7409.24 | 44.0%/25.6% | 40% | 0.00% | 400.75 | 410.84 | 406.15 | 0.0 |

## 5. Full Global Smoke Test & Backward Compatibility
- **126-Country Engine Smoke Test:** `126/126` simulated cleanly across `{'temperate_wet': 51, 'tropical_wet': 57, 'arid_dry': 10, 'boreal_subarctic': 8}`.
- **Vientiane Prefecture & 4-District Urban Core v2 Parity Check:** Exact match within `<= 0.005` (`0.000` deviation on Prefecture).
