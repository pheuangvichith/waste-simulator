# Web Simulator Developer Handoff Specification (`sic-waste-simulator`)

**Data Artifact Version:** `v1.2-qa-certified` (`model_artifacts.json`, `436,678 bytes`, `18` top-level keys, internal `meta.version: "v2-full-scope"` preserved for backward compatibility, validated by `model_artifacts.schema.json`)
**Companion Engine Artifact:** `geo_engine_presets.json` (`249,190 bytes`, `engine_version: "geo-climate-v1"`, `10` global cities + `extrapolation_bounds`)
**Single Source of Truth:** `web-simulator/src/data/model_artifacts.json` + `web-simulator/src/data/geo_engine_presets.json` + `web-simulator/model_artifacts.schema.json`
**Deployment Constraint:** **100% Client-Side & Offline-Capable** (zero backend API calls, zero runtime dependency on external CDNs — critical for live finals demo reliability).

---

## 1. Architecture & Offline Rules

1. Import `model_artifacts.json` statically into your frontend bundle (e.g., `import artifacts from './data/model_artifacts.json'`). Do not fetch it from an external server at runtime.
2. Bundle all fonts/icons locally (or use system font stacks supporting English, Thai, and Lao: `'Inter', 'Noto Sans Thai', 'Noto Sans Lao', system-ui, sans-serif` + monospace tabular numerals).
3. All simulation recalculations (when moving sliders, switching spatial scale, or changing scenario presets) happen **purely in client-side JS/TS** using the exact equations in Section 3 below.

---

## 2. Exact Schema Map of `model_artifacts.json` (`18` Keys — see `model_artifacts.schema.json`)

| Top-Level Key | Type | Purpose in Web UI |
|---|---|---|
| `meta` | Object | Dataset metadata (`version`, `sample_size: 126`, `pm25_edgar_sample_size: 81`, `target_unit: "tons CO2e / km2 / year"`, `target_ipcc_scope`, `secondary_air_pollution_layer`, `data_vintage`) |
| `model_comparison` | Array(4) | CV comparison table (`LinearRegression`, `Ridge`, `Lasso`, `RandomForestShallow`): `cv_r2`, `cv_r2_std`, `train_r2_log`, `cv_rmse_log`, `cv_r2_orig`, `cv_rmse`, `cv_mape`, `cv_median_ape`, `cv_smape` |
| `selected_model` | Object | Active Ridge model (`alpha: 2.0`, `target_transform: "log1p"`, `features[5]`, `intercept`, `scaler_mean`, `scaler_std`, `coefficients`, `feature_importance`) |
| `air_pollutants_ef` | Object | Open-burning EFs (`kg_per_kg_burned`: `pm25: 0.0098`, `pm10: 0.0119`, `bc: 0.00065`, `co: 0.038`; `dry_season_peak_multiplier: 2.0`) |
| `legacy_decay_config` | Object | IPCC FOD params (`spin_up_years: 100`, `organic_fast_share: 0.64`, `paper_slow_share: 0.07`, `half_life_fast_yrs: 4.0`, `half_life_slow_yrs: 12.0`, `ridge_equilibrium_weight: 0.65`, `fod_legacy_weight: 0.35`, `ramp_years: 5`) |
| `open_burning_pm25_engine` | Object | Bottom-up Wiedinmyer (2014) PM2.5 physical layer (`laos_physics_validation`: `3.8102` vs `3.7474` = `1.68%` single-country consistency check), `pm25_reference_high_benchmark: 29.892` (EDGAR PHL), `pm25_reference_phl_physics_kg_km2_yr: 112.505` (same EF scale), `accounting_note` (`~5.25x` global median; `3.8x–36.9x` ASEAN), `asean_edgar_reference[6]` |
| `pm25_regression_diagnostic` | Object | Honest negative diagnostic (`status: "rejected_for_extrapolation_documented_transparently"`, Ridge CV $R^2 = -0.1362$) for the Model Transparency drawer |
| `benchmarks` | Object | `empirical_critical_reference` / `tipping_point_value: 29.398`, `early_warning_value: 17.122`, `clusters[3]` (`0 High-Control`, `1 Low-Density`, `2 High-Stress`), `regional_summary[8]` (7 WB regions + `ASEAN_PEERS`), `countries[126]` (`pca_x`, `pca_y`, `cluster_id`, `waste_density`, `actual_emission`, `predicted_emission`, `physics_pm25`, etc.) |
| `scenarios_presets` | Object | `low` (`Policy Action`), `mid` (`Vientiane BAU`), `high` (`Urban Stress`) with `growth_rate`, `per_capita_growth`, `ramp_years`, `collection_rate`, `pct_open_burn`, `pct_open_dump`, `pct_landfill`, `pct_controlled` |
| `laos_validation` | Object | Laos country check (`solid_waste_ghg`: actual `0.6388` vs LLO pred `0.6468` = `1.25%` error; `open_burning_pm25_physics`: `3.7474` vs `3.8102` = `1.68%` single-country consistency check) |
| `vientiane_baseline` | Object | Baseline city state (`population: 997000`, `administrative_area_km2: 3920.0`, `waste_density_kg_km2_day: 162.5`, `collection_rate: 0.48`, `pct_open_burn: 0.236`, `pct_open_dump: 0.2`, `pct_landfill: 0.5`, `pct_controlled: 0.1`, `composition`, `scenario_projections`) |
| `vientiane_spatial_presets` | Object | **Dual Spatial Views:** `.prefecture` (`3,920 km2`, `997,000` pop, `base_waste_density_kg_km2_day: 162.5`) and `.urban_core` (`348 km2`, `380,000` pop, `base_waste_density_kg_km2_day: 697.65`) — each contains precomputed `scenario_projections.{low,mid,high}` (`trajectory[0..15]`) |
| `social_impact_comparison` | Object | 15-Year Social Co-Benefits (`Policy Action` vs `BAU`) for `.prefecture` and `.urban_core` (`years_bought_back`, `ghg_avoided_15yr_tons`, `equivalent_cars_removed_per_yr`, `pm25_avoided_15yr_tons`, `uncollected_waste_avoided_15yr_tons`) |
| `clustering_diagnostics` | Object | `k_sweep` (`k=2..6`), `pca_explained_variance: [0.5757, 0.2747]`, `sensitivity_no_microstates` |
| `emission_factors` | Object | Summary pollutant & open-dump factors (`source_open_burning`, `pm25_open_burning_kg_per_ton_waste: 9.8`, `pm10_open_burning_kg_per_ton_waste: 11.9`, `bc_open_burning_kg_per_ton_waste: 0.65`, `co_open_burning_kg_per_ton_waste: 38.0`, `co2e_open_burning_t_per_ton_waste: 0.45`, `ch4_open_dump_kg_per_ton_waste: 32.0`) |
| `stress_test_summary` | Object | 6-axis robustness results: `noise_degradation[18]`, `bootstrap_ci_95`, `cluster_stability`, `cross_regional_and_temporal` (`structural_regimes`, `leave_one_region_out`, `eas_holdout_lao_blind`, `peer_loco`, `temporal_evaluation_protocol`, `temporal_years`), `vientiane_montecarlo.{low_vol,med_vol,high_vol}.scenarios.{low,mid,high}` (`ghg_percentiles`, `pm25_percentiles`, breach probs), `tornado_sensitivity` |
| `entropy_and_stochastic_analysis` | Object | Information theory & Merton Jump-Diffusion + OU SDE (`5,000` paths): `generated_at`, `empirical_calibration`, `vientiane_baseline_entropy`, `cluster_entropy_profiles`, `inter_cluster_emission_jsd_bits`, `vientiane_jsd_trajectories`, `mutual_information_vs_linear`, `peers_55yr_edgar_dynamics`, `sde_specification`, `sde_scenarios.{low,mid,high}` (`lyapunov_exponent_15yr`, `first_passage_summary` with unconditional Kaplan-Meier crossing quantiles, `year15_tail_distribution` VaR95/CVaR95, `entropy_growth`, `survival_yearly`, `annual_quantiles`) |
| `scientific_hardening` | Object | `model_framing` (`Scenario Explorer & Critical Benchmark`), `critical_benchmark_label`, `pm25_unit_clarification` (`kg/km2/yr emission loading, not ug/m3`), `area_decoupled_audit` (8 nested `RidgeCV` sensitivity specs, `Total GHG ~ Total MSW CV R² = 0.8401`, plus `collection_rate` income confounding `+0.2436 -> +0.0977`), `true_ipcc_tier2_process_crosscheck` (mass-conserved CH4+burn FOD process model with 16-pt `trajectory` at `...vientiane_spatial_views.{prefecture,urban_core}.scenarios.{low,mid,high}.trajectory`), `bootstrap_uncertainty_bands_95` (`band_definitions`, `oof_residual_log1p_summary`, `spatial_views.{prefecture,urban_core}.{low,mid,high}[0..15]` with `ridge_point`, `95% Param CI` `p025..p975`, and `Full 95% Pred PI` `pred_pi_p025/pred_pi_p975`), `extrapolation_bounds` (`p95_warning_threshold: 1014.49`, `vientiane_trajectory_p95_crossings`), `city_extrapolation_classifications[10]` |

### 2.1 Companion Geo-Climate Engine Artifact: `geo_engine_presets.json`
Optional Appendix / Downscaled Exploratory City Dataset (`249,190 bytes`, `engine_version: "geo-climate-v1"`):
- `generated_at` (ISO timestamp), `engine_version`: `"geo-climate-v1"`, & `extrapolation_bounds` (`p95_warning_threshold: 1014.49`, `max: 31472.87`)
- `climate_profiles`: `4` IPCC Table 3.3 zones (`tropical_wet`, `temperate_wet`, `arid_dry`, `boreal_subarctic`) with `half_life_fast_yrs`, `half_life_slow_yrs`, `k_fast`, `k_slow`, `seasonal_amplitude`, `winter_snow_suppression`.
- `city_presets`: `10` real global cities — each with `location` (now includes `extrapolation_status` and `training_percentile_rank`), `climate`, `monthly_seasonal_weights[12]`, `bau`, and `policy_action` (`year0`, `year15`, `trajectory[0..15]`).

---

## 3. Exact Client-Side Math Engine (Copy-Paste Reference)

Port this directly to `src/engine/simulator.ts` (matches Python `ds-pipeline/scripts/02_train_and_export.py` lines 305–449 & 592–625 identically):

```ts
export interface WasteState {
  collection_rate: number; // [0, 1]
  pct_open_dump: number;   // [0, 1]
  pct_landfill: number;    // [0, 1]
  pct_controlled: number;  // [0, 1] (recycle + compost + anaerobic + incineration)
  pct_open_burn: number;   // [0, 0.85] heuristic proxy independent of landfill+od+ctrl simplex
}

export function enforceMassBalance(state: WasteState): WasteState {
  let od = Math.min(Math.max(state.pct_open_dump, 0), 1);
  let lf = Math.min(Math.max(state.pct_landfill, 0), 1);
  let ctrl = Math.min(Math.max(state.pct_controlled, 0), 1);
  const sum = od + lf + ctrl;
  if (sum > 1.0) {
    const scale = 1.0 / sum;
    od *= scale;
    lf *= scale;
    ctrl *= scale;
  }
  return {
    collection_rate: Math.min(Math.max(state.collection_rate, 0), 1),
    pct_open_dump: od,
    pct_landfill: lf,
    pct_controlled: ctrl,
    pct_open_burn: Math.min(Math.max(state.pct_open_burn, 0), 0.85),
  };
}

export function predictRidgeSingle(model: SelectedModel, feats: Record<string, number>): number {
  let z = model.intercept;
  for (const f of model.features) {
    const x = feats[f];
    const mu = model.scaler_mean[f];
    const sd = model.scaler_std[f];
    z += model.coefficients[f] * ((x - mu) / sd);
  }
  return Math.max(Math.expm1(z), 0);
}

export function simulateV2Trajectory({
  artifacts,
  baseWasteDensity,   // Prefecture: 162.5 | Urban Core: 697.65
  baseState,          // Always vientiane_baseline rates at t = 0
  targetState,        // Target scenario / custom slider rates after ramp_years
  growthRate,         // Population / urban density growth g (e.g. 0.035)
  perCapitaGrowth,    // Per-capita MSW growth c(t) (e.g. 0.012)
  rampYears = 5,
  years = 15,
  histGrowthRate = 0.035,
}: SimInput) {
  const cfg = artifacts.legacy_decay_config;
  const efs = artifacts.air_pollutants_ef;
  const kFast = Math.LN2 / cfg.half_life_fast_yrs;   // ln(2) / 4.0
  const kSlow = Math.LN2 / cfg.half_life_slow_yrs;   // ln(2) / 12.0
  const decayFast = 1 - Math.exp(-kFast);
  const decaySlow = 1 - Math.exp(-kSlow);
  const keepFast = Math.exp(-kFast);
  const keepSlow = Math.exp(-kSlow);

  // 1) Steady-state pre-baseline legacy spin-up (u = -spin_up_years .. -1)
  const spinUpYears = cfg.spin_up_years ?? 100;
  const disposalBase = Math.min(baseState.pct_landfill + baseState.pct_open_dump, 1.0);
  let stockFast = 0;
  let stockSlow = 0;
  for (let u = -spinUpYears; u <= -1; u++) {
    const wdU = baseWasteDensity * Math.pow(1 + histGrowthRate, u);
    const dU = (365 * wdU * disposalBase) / 1000;
    stockFast = stockFast * keepFast + dU * cfg.organic_fast_share;
    stockSlow = stockSlow * keepSlow + dU * cfg.paper_slow_share;
  }

  let cumUncollected = 0;
  let cumGhg = 0;
  let cumPm25 = 0;
  let flux0: number | null = null;
  let ghg0: number | null = null;
  const trajectory = [];

  for (let t = 0; t <= years; t++) {
    const alphaT = rampYears > 0 ? Math.min(t / rampYears, 1.0) : 1.0;
    const rawState: WasteState = {
      collection_rate: baseState.collection_rate + alphaT * (targetState.collection_rate - baseState.collection_rate),
      pct_open_dump: baseState.pct_open_dump + alphaT * (targetState.pct_open_dump - baseState.pct_open_dump),
      pct_landfill: baseState.pct_landfill + alphaT * (targetState.pct_landfill - baseState.pct_landfill),
      pct_controlled: baseState.pct_controlled + alphaT * (targetState.pct_controlled - baseState.pct_controlled),
      pct_open_burn: baseState.pct_open_burn + alphaT * (targetState.pct_open_burn - baseState.pct_open_burn),
    };
    const st = enforceMassBalance(rawState);

    // Compounded waste generation density
    const wd = baseWasteDensity * Math.pow(1 + growthRate, t) * Math.pow(1 + perCapitaGrowth, t);
    const wNet = wd * (1 - st.collection_rate);
    if (t > 0) cumUncollected += (365 * wNet) / 1000; // tons / km2

    // IPCC FOD legacy update
    const dT = (365 * wd * Math.min(st.pct_landfill + st.pct_open_dump, 1.0)) / 1000;
    stockFast = stockFast * keepFast + dT * cfg.organic_fast_share;
    stockSlow = stockSlow * keepSlow + dT * cfg.paper_slow_share;
    const decayFlux = stockFast * decayFast + stockSlow * decaySlow;
    if (flux0 === null) flux0 = Math.max(decayFlux, 1e-9);
    const legacyIdx = decayFlux / flux0;

    // Ridge equilibrium + FOD legacy blend
    const ghgRidge = predictRidgeSingle(artifacts.selected_model, {
      log_waste_density: Math.log1p(wd),
      pct_open_dump: st.pct_open_dump,
      pct_landfill: st.pct_landfill,
      pct_controlled: st.pct_controlled,
      collection_rate: st.collection_rate,
    });
    if (ghg0 === null) ghg0 = ghgRidge;
    const ghgLegacy = cfg.ridge_equilibrium_weight * ghgRidge + cfg.fod_legacy_weight * (ghg0 * legacyIdx);
    if (t > 0) cumGhg += ghgLegacy;

    // Multi-pollutant open-burning air layer
    const burnedKgKm2Yr = 365 * wd * st.pct_open_burn;
    const pm25 = burnedKgKm2Yr * efs.kg_per_kg_burned.pm25;
    const pm10 = burnedKgKm2Yr * efs.kg_per_kg_burned.pm10;
    const bc = burnedKgKm2Yr * efs.kg_per_kg_burned.bc;
    const co = burnedKgKm2Yr * efs.kg_per_kg_burned.co;
    if (t > 0) cumPm25 += pm25;

    trajectory.push({
      year: t,
      waste_density: wd,
      uncollected_waste_density: wNet,
      cumulative_uncollected_tons_km2: cumUncollected,
      legacy_stock_tons_km2: stockFast + stockSlow,
      legacy_decay_index: legacyIdx,
      emission: ghgRidge,
      emission_with_legacy: ghgLegacy,
      cumulative_ghg_t_km2: cumGhg,
      pm25_kg_km2_yr: pm25,
      pm25_dry_season_rate_kg_km2_yr: pm25 * efs.dry_season_peak_multiplier,
      pm10_kg_km2_yr: pm10,
      bc_kg_km2_yr: bc,
      co_kg_km2_yr: co,
      cumulative_pm25_kg_km2: cumPm25,
      collection_rate: st.collection_rate,
      pct_open_burn: st.pct_open_burn,
      pct_controlled: st.pct_controlled,
    });
  }
  return trajectory;
}
```

### Empirical Critical Benchmark Crossing (`29.398`, JSON key `years_to_tipping_point`) & Social Co-Benefits
- **Empirical Critical Benchmark Crossing (`29.398`, or Early Warning `17.122`; stored in JSON key `years_to_tipping_point`):**
  - If `traj[0].emission >= threshold`, return `0.0` (Urban Core starts at `84.39 >= 29.40`, so `years_to_tipping_point` = `0.0`).
  - Else find first index `i >= 1` where `traj[i].emission >= threshold && traj[i].emission > traj[i - 1].emission` and return `(i - 1) + (threshold - traj[i - 1].emission) / (traj[i].emission - traj[i - 1].emission)`.
- **Social Co-Benefits (`Custom Policy` vs `BAU` over 15 years):**
  - `ghg_avoided_15yr_tons = (bauTraj[15].cumulative_ghg_t_km2 - customTraj[15].cumulative_ghg_t_km2) * areaKm2`
  - `equivalent_cars_removed_per_yr = (ghg_avoided_15yr_tons / 15) / 4.6` *(US EPA 4.6 t CO2e/car/yr)*
  - `pm25_avoided_15yr_tons = ((bauTraj[15].cumulative_pm25_kg_km2 - customTraj[15].cumulative_pm25_kg_km2) * areaKm2) / 1000`
  - `uncollected_waste_avoided_15yr_tons = (bauTraj[15].cumulative_uncollected_tons_km2 - customTraj[15].cumulative_uncollected_tons_km2) * areaKm2`
  - *(Note: Python rounds `cumulative_*` to 2 decimal places before scaling by `areaKm2`; full-float JS differs by `<= 0.01%` relative on scaled 15-yr city tonnages.)*

---

## 4. Recommended 4-Section UI & Crucial Guardrails

1. **Cluster Benchmark View (`benchmarks`):**
   - Scatter plot of all `126` countries colored by `cluster_id` (`0=#10b981 High-Control`, `1=#f59e0b Low-Density`, `2=#ef4444 High-Stress`), toggling between `log(Waste Density) vs log(Solid GHG)` and `PCA 2D (85.0% variance)` + regional comparison bar chart (`benchmarks.regional_summary`).
   - Annotate `is_peer === true` countries (`LAO, THA, VNM, KHM, IDN, PHL, IND, JPN, KOR, SGP`) plus Vientiane Prefecture (`162.5`, `24.68`) & Urban Core (`697.65`, `84.39`).
2. **15-Year Scenario & Uncertainty Band Explorer (`scientific_hardening` + `stress_test_summary`):**
   - Frame clearly as **"Scenario Explorer & Modelled Range" (not official point forecasts)**. Render solid lines for deterministic `ridge_point` (Low / Median BAU / High) + live Custom Policy line + **Bootstrap 95% Param CI (`p025–p975`)** and optional **Full 95% Pred PI (`pred_pi_p025–pred_pi_p975`)** from `scientific_hardening.bootstrap_uncertainty_bands_95.spatial_views.{prefecture,urban_core}.{low,mid,high}` + horizontal **Global Empirical Critical Benchmark (`29.40 [95% CI: 19.71–41.43]`)** & Early Warning (`17.12`).
   - Toggles for: **Spatial Scale** (`Prefecture 3,920 km2` vs `Urban Core 348 km2`), **Metric** (`GHG Ridge` / `True IPCC Tier-2 FOD Cross-Check` via `scientific_hardening.true_ipcc_tier2_process_crosscheck.vientiane_spatial_views.{prefecture,urban_core}.scenarios.{low,mid,high}.trajectory` / `GHG + FOD Legacy` vs `PM2.5 Emission Loading kg/km2/yr Annual & Dry-Season 2x Peak` vs `Cumulative Uncollected W_cum`), and **Uncertainty Fan** (`95% Param CI`, `Full 95% Pred PI`, or `P05–P95` Monte Carlo / SDE). Show an **Extrapolation Warning Banner** whenever simulated `waste_density > scientific_hardening.extrapolation_bounds.p95_warning_threshold` (`1,014.49 kg/km2/day` — note that **Urban Core** starts within P95 at `697.65`, **crosses P95 at Year 9 under BAU** [`1,397.82` by Yr15] and **Year 6 under Urban Stress** [`1,841.93` by Yr15], while **Policy Action** stays below P95 at `1,011.88`, and global mega-cities carry `high_density_extrapolation_warning`).
   - Clarify air-pollution unit everywhere as **Emission Loading (`kg PM2.5 / km2 / yr`)**, NOT ambient `µg/m³` or AQI.
3. **Interactive Policy Sliders & Collection Guardrail (IMPORTANT):**
   - Because Ridge `collection_rate` has a positive cross-sectional coefficient (`+0.2436`, attenuating by `59.9%` to `+0.0977` under Income controls due to GDP confounding, while collecting waste into anaerobic landfills without recovery concentrates methane), and `pct_controlled` stays strongly negative (`-0.2771`, `-0.2921` with Income controls), **enable a "Coupled Recovery Guardrail" toggle ON by default**: increasing `collection_rate` should automatically shift waste toward `pct_controlled` / `pct_landfill` and reduce `pct_open_burn` / `pct_open_dump` while keeping `pct_open_dump + pct_landfill + pct_controlled <= 1.0`.
   - Always render a live **100% Mass Balance bar** beside the sliders (`Controlled + Landfill + Open Dump + Unaccounted Remainder`).
4. **Model Transparency & Stress-Test Drawer:**
   - Always pair `log1p CV R² = 0.7761` with **`Median APE = 42.4%`**, raw-scale `CV R² = -1.7577` / `MAPE = 106.2%`, and **Out-of-Fold Temporal 2024 `R² = 0.7292` (`LAO 2024 err = 22.07%`)**.
   - Display the **10-Peer Leave-One-Country-Out (`peer_loco`) table** (showing full error spread `LAO 1.3%` – `IND 305.4%`), **nested `RidgeCV` `area_decoupled_audit`** (`Total GHG ~ Total MSW CV R² = 0.8401` vs `GHG/ton ~ mgmt = 0.1307`, plus `collection_rate` attenuation `+0.2436 -> +0.0977` under Income controls), `bootstrap_ci_95`, `tornado_sensitivity`, and explicit caveats: *non-causal statistical scenario explorer*; `4.D Wastewater` excluded (`78.18%` in 2018; `77.1%` 2017–2019 mean); documented engineering proxies (`pct_open_burn`, `65/35`, `2.0x`); raw EDGAR `4.C` PM2.5 regression rejected (`CV R²=-0.136`) in favor of bottom-up Wiedinmyer (2014) (`~5.25x` global median vs EDGAR `4.C`).

---

## 5. Exact Parity Test Fixtures (Assert `|Web - Python| <= 0.005` per-km²; `<= 0.01%` scaled tonnages)

Use these exact values from `vientiane_spatial_presets` to unit-test your JS/TS engine:

| Spatial View | Scenario | Year 0 GHG | Year 5 GHG (Ridge / Legacy) | Year 15 GHG (Ridge / Legacy) | Benchmark Yr (Ridge) | Year 0 -> Year 15 PM2.5 (Annual / Dry Peak) | Yr 15 `W_cum` (`t/km²`, `t=1..15`) |
|---|---|---:|---:|---:|---:|---|---:|
| **Prefecture** (`3,920 km²`, `wd0=162.5`) | **Low (Policy)** | `24.6821` | `24.4456` / `24.1464` | `30.2066` / `27.6530` | **`13.71y`** | `137.178` -> `33.723` / `67.446` | `209.80` |
| **Prefecture** (`3,920 km²`, `wd0=162.5`) | **Mid (BAU)** | `24.6821` | `30.8126` / `30.5545` | `45.6011` / `46.0833` | **`3.94y`** | `137.178` -> `274.851` / `549.702` | `636.33` |
| **Prefecture** (`3,920 km²`, `wd0=162.5`) | **High (Stress)** | `24.6821` | `32.0078` / `32.4695` | `55.2836` / `58.7398` | **`3.35y`** | `137.178` -> `644.551` / `1,289.103` | `920.52` |
| **Urban Core** (`348 km²`, `wd0=697.65`) | **Low (Policy)** | `84.3875` | `83.6395` / `82.5952` | `102.8805` / `94.2881` | `0.00y` | `588.937` -> `144.780` / `289.561` | `900.71` |
| **Urban Core** (`348 km²`, `wd0=697.65`) | **Mid (BAU)** | `84.3875` | `104.8551` / `104.1449` | `154.2404` / `156.4733` | `0.00y` | `588.937` -> `1,179.999` / `2,359.997` | `2,731.91` |
| **Urban Core** (`348 km²`, `wd0=697.65`) | **High (Stress)** | `84.3875` | `108.8618` / `110.6407` | `186.5832` / `199.2505` | `0.00y` | `588.937` -> `2,767.208` / `5,534.415` | `3,952.00` |

**Social Co-Benefits (`Low Policy` vs `Mid BAU`, 15 Years `t = 1..15`):**
- **Prefecture (`997k` pop, `3,920 km²`):** `+9.77 yrs` bought back | `570,948 t CO2e` avoided (`~8,275 cars/yr`) | `~6,646–23,737 t PM2.5` loading avoided (`[7.0..25.0 kg/t]`, centered on `9,305.0 t` at `9.8 kg/t`) | `1,671,998 t` uncollected waste avoided.
- **Urban Core (`380k` pop, `348 km²`):** `170,844 t CO2e` avoided (`~2,476 cars/yr`) | `~2,533–9,047 t PM2.5` loading avoided (`[7.0..25.0 kg/t]`, centered on `3,546.5 t` at `9.8 kg/t`) | `637,258 t` uncollected waste avoided.
