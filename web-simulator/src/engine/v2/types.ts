export type FractionKey =
  | "food"
  | "garden"
  | "wood"
  | "paper"
  | "textiles"
  | "plastic"
  | "other_inert";

export type BiodegradablePool = "food" | "garden" | "paper" | "wood" | "textiles";

export type IpccZone =
  | "tropical_wet"
  | "tropical_dry"
  | "temperate_boreal_wet"
  | "temperate_boreal_dry";

export type GwpProfile = "AR5" | "AR6";
export type SpinUpMode = "piecewise" | "constant";
export type LegacyClosurePolicy = "fill_legacy_first" | "close_on_expansion";
export type RampMode = "linear" | "s_curve";

export interface WasteFractionParams {
  dm: number;
  doc_wet: number;
  doc_f: number;
  cf: number;
  fcf: number;
}

export interface ClimateProfile {
  name: string;
  mat_c: number;
  map_mm: number;
  elevation_m: number;
  wind_speed_ms: number;
  mixing_height_m: number;
  vc_harmonic_m2_s: number;
  source: string;
  dry_season_vc_harmonic_m2_s: number | null;
  dry_season_burn_intensity_mult: number;
  monthly_precip_mm_day?: number[] | null;
  monthly_ws10m_ms?: number[] | null;
}

export interface TreatmentRouting {
  formal_collection_rate: number;
  informal_capture: Record<string, number>;
  food_animal_feed_share: number;
  compost_share_of_collected_bio: number;
  ad_share_of_collected_bio: number;
  wte_share_of_collected_residual: number;
  open_burn_share_of_uncollected: number;
  overflow_burn_share: number;
  aerobic_scattered_share_of_uncollected?: number;
}

export interface CityProfile {
  preset_id: string;
  name: string;
  spatial_scale: string;
  area_km2: number;
  population: number;
  msw_tons_per_day: number;
  composition: Record<FractionKey, number>;
  base_routing: TreatmentRouting;
  climate: ClimateProfile;
  growth_rate: number;
  per_capita_growth: number;
  hist_growth_rate: number;
  landfill_inside_boundary: boolean;
  landfill_remaining_capacity_tons: number | null;
  landfill_mcf_key: string;
  landfill_ox_key: string;
  base_lfg_capture_efficiency: number;
  open_dump_mcf_key: string;
  provenance?: Record<string, string>;
}

export interface PolicyScenario {
  scenario_id: string;
  label: string;
  target_routing: TreatmentRouting;
  ramp_years: number;
  ramp_mode: RampMode;
  growth_rate: number | null;
  per_capita_growth: number | null;
  capacity_expansion_year: number | null;
  expansion_capacity_tons: number;
  expansion_mcf_key: string | null;
  expansion_ox_key: string | null;
  target_lfg_capture_efficiency: number;
  lfg_ramp_years: number;
  legacy_capping_lfg_efficiency: number;
  legacy_capping_ox_key: string | null;
  legacy_closure_policy?: LegacyClosurePolicy;
}

export interface MassAllocation {
  generated: Record<FractionKey, number>;
  recycled: Record<FractionKey, number>;
  animal_feed: Record<FractionKey, number>;
  composted: Record<FractionKey, number>;
  anaerobic_digested: Record<FractionKey, number>;
  wte_incinerated: Record<FractionKey, number>;
  landfilled: Record<FractionKey, number>;
  open_burned: Record<FractionKey, number>;
  open_dumped: Record<FractionKey, number>;
  aerobic_scattered: Record<FractionKey, number>;
  total_generated_tons: number;
  total_landfilled_tons: number;
  landfill_overflow_tons: number;
  total_recycled_tons: number;
  total_open_burned_tons: number;
  total_open_dumped_tons: number;
  total_composted_tons: number;
  total_ad_tons: number;
  total_wte_tons: number;
  total_animal_feed_tons: number;
  total_aerobic_scattered_tons: number;
  residual_landfill_composition: Record<FractionKey, number>;
}

export interface TrajectoryPoint {
  year: number;
  msw_generated_tons_yr: number;
  waste_density_kg_km2_day: number;
  landfilled_tons_yr: number;
  landfilled_legacy_tons_yr: number;
  landfilled_sanitary_tons_yr: number;
  overflow_tons_yr: number;
  remaining_capacity_tons: number | null;
  legacy_remaining_capacity_tons: number | null;
  sanitary_remaining_capacity_tons: number | null;
  open_burned_tons_yr: number;
  open_dumped_tons_yr: number;
  recycled_tons_yr: number;
  compost_ad_tons_yr: number;
  animal_feed_tons_yr: number;
  wte_tons_yr: number;
  aerobic_scattered_tons_yr: number;
  landfill_mcf_active: number;
  lfg_capture_active: number;
  lfg_capture_legacy: number;
  lfg_capture_sanitary: number;
  ghg_4a_landfill_legacy_t_co2e: number;
  ghg_4a_landfill_sanitary_t_co2e: number;
  ghg_4a_landfill_t_co2e: number;
  ghg_4a_open_dump_t_co2e: number;
  ghg_4b_bio_t_co2e: number;
  ghg_4c_open_burn_t_co2e: number;
  ghg_wte_energy_t_co2e: number;
  ghg_4c_thermal_t_co2e: number;
  total_ghg_t_co2e: number;
  cumulative_ghg_t_co2e: number;
  ghg_density_t_km2_yr: number;
  scope1_ghg_t_co2e: number;
  scope3_exported_ghg_t_co2e: number;
  memo_biogenic_co2_t: number;
  pm25_loading_kg_km2_yr: number;
  pm25_loading_ef_low_kg_km2_yr: number;
  pm25_loading_ef_high_kg_km2_yr: number;
  pm25_box_delta_c_ug_m3: number;
  stagnation_risk: string;
  pm25_box_dry_peak_delta_c_ug_m3: number;
  dry_peak_stagnation_risk: string;
}

export interface SimulationOutput {
  city: CityProfile;
  scenario_id: string;
  gwp_profile: GwpProfile;
  trajectory: TrajectoryPoint[];
  first_overflow_year: number | null;
  cumulative_ghg_t_co2e: number;
  cumulative_scope1_ghg_t_co2e: number;
  cumulative_scope3_ghg_t_co2e: number;
  cumulative_pm25_tons: number;
  cumulative_overflow_tons: number;
}

export interface MultiDenominatorProfile {
  scenario_id: string;
  year: number;
  spatial_scale: string;
  kg_msw_per_cap_day: number;
  t_co2e_per_ton_msw: number;
  t_co2e_per_capita_yr: number;
  t_co2e_per_km2_yr: number;
  pct_material_and_bio_recovery: number;
  scope1_in_boundary_share_pct: number;
  pm25_box_delta_c_ug_m3: number;
  pm25_box_dry_peak_delta_c_ug_m3: number;
  holzworth_stagnation_risk: string;
}

export interface Country126Row {
  iso3: string;
  income_id: string;
  ipcc_zone: IpccZone;
  actual: number;
  predicted: number;
  pct_error: number;
  ratio: number;
  qc_flagged: boolean;
  qc_flags: string[];
  has_observed_comp: boolean;
}

export interface Global10CityRow {
  city_id: string;
  income_id: string;
  ipcc_zone: IpccZone;
  msw_t_per_day: number;
  lat: number;
  lon: number;
  area_km2: number;
  bau_yr15_ghg_t_km2_yr: number;
  bau_t_co2e_per_t_msw: number;
  policy_ghg_delta_pct: number;
  bau_yr15_pm25_kg_km2_yr: number;
  bau_yr15_ann_box_dc_ug_m3: number;
  bau_yr15_dry_peak_dc_ug_m3: number;
  policy_pm25_delta_pct: number;
  invariants_ok: boolean;
}

export interface DumpsiteAssetPoint {
  id: number;
  name: string;
  lon: number | null;
  lat: number | null;
  emissions_co2e_100yr_t_yr: number;
  detected_area_m2: number;
  activity_tons: number;
}

export interface TornadoRow {
  parameter: string;
  low_val: number;
  high_val: number;
  abs_swing: number;
}

export interface PrccRow {
  driver: string;
  prcc: number;
}

export interface PrecomputedScenarioData {
  scenario_id: string;
  label: string;
  first_overflow_year: number | null;
  cumulative_ghg_t_co2e: number;
  cumulative_scope1_ghg_t_co2e: number;
  cumulative_scope3_ghg_t_co2e: number;
  cumulative_pm25_tons: number;
  cumulative_overflow_tons: number;
  trajectory: TrajectoryPoint[];
  stochastic: {
    n_paths: number;
    seed: number;
    prob_capacity_overflow: number;
    median_overflow_year: number | null;
    yr15_ghg_density_p05: number;
    yr15_ghg_density_p50: number;
    yr15_ghg_density_p95: number;
    annual_ghg_density_p05: number[];
    annual_ghg_density_p50: number[];
    annual_ghg_density_p95: number[];
  };
  sensitivity_oat_tornado: {
    ghg_tornado: TornadoRow[];
    pm25_dry_peak_tornado: TornadoRow[];
  };
  sensitivity_rank_prcc: {
    yr15_ghg_density_drivers: PrccRow[];
    yr15_pm25_dry_peak_drivers: PrccRow[];
    cumulative_overflow_drivers: PrccRow[];
  };
}

export interface V2ModelBundle {
  meta: {
    model_version: string;
    schema_version: string;
    generated_utc: string;
    git_commit: string;
    package_versions: Record<string, string>;
    dataset_checksums: Record<string, string>;
    primary_validation_metric: string;
  };
  climate_presets: Record<string, ClimateProfile>;
  city_presets: Record<string, CityProfile>;
  scenarios: Record<string, PolicyScenario>;
  precomputed_vientiane: Record<string, PrecomputedScenarioData>;
  precomputed_luang_prabang: Record<string, {
    scenario_id: string;
    first_overflow_year: number | null;
    cumulative_ghg_t_co2e: number;
    cumulative_overflow_tons: number;
    trajectory: TrajectoryPoint[];
  }>;
  validation_126: {
    summary: {
      n_countries: number;
      gwp_profile: string;
      climate_source: string;
      spin_up_mode: SpinUpMode;
      sector_boundary?: string;
      eurostat_history_applied_n: number;
      zero_fit_pearson_r_log1p: number;
      zero_fit_r2_log1p: number;
      zero_fit_median_ape_pct: number;
      zero_fit_median_pred_over_actual_ratio: number;
      direct_system_incl_wte_sensitivity?: {
        zero_fit_pearson_r_log1p: number;
        zero_fit_r2_log1p: number;
        zero_fit_median_ape_pct: number;
        zero_fit_median_pred_over_actual_ratio: number;
      };
      scale_baselines?: {
        raw_density_r2: number;
        raw_total_ghg_r2: number;
        per_ton_msw_r2: number;
        fixed_0_5_intensity_r2_log1p: number;
        scope_note: string;
      };
      flag_definitions?: Record<string, string>;
      eurostat_pre1995_examples?: Record<string, number | null>;
      input_provenance_subset: {
        role: string;
        criterion: string;
        n_countries: number;
        zero_fit_pearson_r_log1p: number;
        zero_fit_r2_log1p: number;
        zero_fit_median_ape_pct: number;
        zero_fit_median_pred_over_actual_ratio: number;
      };
      qc_clean_subset: {
        role: string;
        note: string;
        n_countries: number;
        zero_fit_pearson_r_log1p: number;
        zero_fit_r2_log1p: number;
        zero_fit_median_ape_pct: number;
        zero_fit_median_pred_over_actual_ratio: number;
      };
      leave_one_flag_group_out: Record<string, {
        n_countries: number;
        n_excluded: number;
        zero_fit_pearson_r_log1p: number;
        zero_fit_r2_log1p: number;
        zero_fit_median_ape_pct: number;
        zero_fit_median_pred_over_actual_ratio: number;
      }>;
      data_quality_flags: Array<{
        iso3: string;
        flags: string[];
        edgar_t_co2e_per_t_msw: number;
      }>;
      laos_check: Country126Row;
      by_ipcc_climate_zone: Record<string, { n: number; median_ape_pct: number; median_ratio: number }>;
      by_income_tier: Record<string, { n: number; median_ape_pct: number; median_ratio: number }>;
    };
    countries: Country126Row[];
    climate_ab: {
      delta_r2_log1p: number;
      delta_median_ape_pct: number;
      n_zone_reclassified: number;
      proxy_r2_log1p: number;
      proxy_median_ape_pct: number;
      nasa_r2_log1p: number;
      nasa_median_ape_pct: number;
    };
    spinup_ab: {
      delta_r2_log1p: number;
      delta_median_ape_pct: number;
      piecewise_r2_log1p: number;
      constant_r2_log1p: number;
      piecewise_median_ape_pct: number;
      constant_median_ape_pct: number;
    };
  };
  triangulation_lao: {
    lao_land_area_km2: number;
    edgar_ar5_national_t_km2_yr: number;
    edgar_ar5_national_total_t_co2e_yr: number;
    climatetrace_v6_national_t_km2_yr: number;
    climatetrace_v6_national_avg_t_co2e_yr: number;
    climatetrace_v6_national_latest_2024_t_co2e_yr: number;
    v2_zero_fit_physics_national_t_km2_yr: number;
    n_dumpsite_assets: number;
    vientiane_asset_46013692: {
      id: number;
      name: string;
      detected_area_m2: number;
      emissions_co2e_100yr_t_yr: number;
      activity_tons: number;
      coverage_note: string;
    } | null;
    vientiane_wb2015_legacy_yr0_t_co2e_yr: number;
    vientiane_prefecture_field_2024_yr0_t_co2e_yr: number;
    vientiane_field_vs_wb2015_ratio: number;
    dumpsite_points: DumpsiteAssetPoint[];
  };
  global_10_cities: {
    n_cities: number;
    all_invariants_passed: boolean;
    ipcc_zones_covered: IpccZone[];
    income_tiers_covered: string[];
    cities: Global10CityRow[];
  };
}
