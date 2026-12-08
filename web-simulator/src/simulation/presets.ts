import v2BundleRaw from '../data/v2_model_bundle.json';
import { PresetArtifact, RegionalBenchmarkRow } from './types';

interface V2BundleGlobalCity {
  city_id: string;
  name: string;
  income_id: string;
  region_id: string;
  msw_t_per_day: number;
  area_km2: number;
  bau_yr15_ghg_t_km2_yr: number;
  bau_t_co2e_per_t_msw: number;
  bau_yr15_ann_box_dc_ug_m3: number;
  boundary_note?: string;
}

interface V2BundleCity {
  area_km2: number;
  population: number;
  msw_tons_per_day: number;
  growth_rate: number;
  landfill_remaining_capacity_tons: number | null;
  climate: { wind_speed_ms: number; mixing_height_m: number };
  base_routing: {
    formal_collection_rate: number;
    open_burn_share_of_uncollected: number;
  };
}

interface V2BundleLike {
  city_presets: {
    vientiane_prefecture_field_2024: V2BundleCity;
    vientiane_urban_core_field_2024: V2BundleCity;
  };
  scenarios: Record<
    string,
    {
      label: string;
      expansion_capacity_tons: number;
      target_lfg_capture_efficiency: number;
      target_routing: {
        formal_collection_rate: number;
        compost_share_of_collected_bio: number;
        ad_share_of_collected_bio: number;
        open_burn_share_of_uncollected: number;
      };
    }
  >;
  precomputed_vientiane: {
    bau_km32_overflow: {
      trajectory: Array<{
        msw_generated_tons_yr: number;
        open_burned_tons_yr: number;
      }>;
    };
  };
  global_10_cities: {
    cities: V2BundleGlobalCity[];
  };
}

const v2Bundle = v2BundleRaw as unknown as V2BundleLike;
const vteCity = v2Bundle.city_presets.vientiane_prefecture_field_2024;
const vteUrbanCore = v2Bundle.city_presets.vientiane_urban_core_field_2024;
const scBau = v2Bundle.scenarios.bau_km32_overflow;
const scPwmp = v2Bundle.scenarios.pwmp_sanitary_no_lfg_trap;
const scPwmpLfg = v2Bundle.scenarios.pwmp_sanitary_with_lfg;
const scIntegrated = v2Bundle.scenarios.integrated_policy_action;
const scZero = v2Bundle.scenarios.integrated_zero_overflow;

const baseCapTons = vteCity.landfill_remaining_capacity_tons ?? 1_050_000;
const baseCityDefaults = {
  vientianeZone: 'prefecture' as const,
  population: vteCity.population,
  areaKm2: vteCity.area_km2,
  mswTonsPerDay: vteCity.msw_tons_per_day,
  initialCapacityKt: Math.round(baseCapTons / 1000),
};

export const VIENTIANE_SPATIAL_BASELINES = {
  prefecture: {
    ...baseCityDefaults,
    label: 'Prefecture (3,920 km²)',
  },
  urban_core: {
    vientianeZone: 'urban_core' as const,
    population: vteUrbanCore.population,
    areaKm2: vteUrbanCore.area_km2,
    mswTonsPerDay: vteUrbanCore.msw_tons_per_day,
    initialCapacityKt: Math.round((vteUrbanCore.landfill_remaining_capacity_tons ?? 390_000) / 1000),
    label: 'Urban Core (348 km²)',
  },
  wb2025: {
    vientianeZone: 'prefecture' as const,
    population: vteCity.population,
    areaKm2: vteCity.area_km2,
    mswTonsPerDay: 1065,
    initialCapacityKt: Math.round(baseCapTons / 1000),
    label: 'WB 2025 Ref (1,065 t/d)',
  },
};
const bauYr0 = v2Bundle.precomputed_vientiane.bau_km32_overflow.trajectory[0];
const vteYr0OpenBurnPct =
  bauYr0 && bauYr0.msw_generated_tons_yr > 0
    ? Number(((bauYr0.open_burned_tons_yr / bauYr0.msw_generated_tons_yr) * 100).toFixed(1))
    : null;

export const SIMULATION_YEARS = Array.from({ length: 16 }, (_, i) => 2025 + i); // 2025..2040

export const PRESET_ARTIFACTS: Record<PresetArtifact['id'], PresetArtifact> = {
  bau: {
    id: 'bau',
    name: scBau.label,
    shortName: 'BAU 2025',
    tagline:
      'Vientiane Capital Field 2024 baseline (1,167 t/d, 40% formal collection, 55% uncollected open burn, KM32 1.05 Mt remaining).',
    artifactSource: 'v2_model_bundle.json · bau_km32_overflow',
    policyHorizon: 'Unmitigated Baseline',
    color: '#DC2626',
    params: {
      collectionRatePct: Math.round(scBau.target_routing.formal_collection_rate * 100),
      recyclingRatePct: 11,
      compostingRatePct: 0,
      openBurningShareOfUncollectedPct: Math.round(
        scBau.target_routing.open_burn_share_of_uncollected * 100,
      ),
      lfgCapturePct: Math.round(scBau.target_lfg_capture_efficiency * 100),
      methaneOxidationPct: 0,
      annualGrowthPct: Number((vteCity.growth_rate * 100).toFixed(1)),
      wteRatePct: 0,
      km32ExpansionPct: 0,
      mixingHeightM: vteCity.climate.mixing_height_m,
      windSpeedMs: vteCity.climate.wind_speed_ms,
      ...baseCityDefaults,
    },
    calibratedNotes:
      'Calibrated to Vientiane Capital Prefecture (Field 2024: GGGI/JICA/WB PWMP, 1,167 t/d, 3,920 km², KM32 1.05 Mt remaining).',
  },
  moderate: {
    id: 'moderate',
    name: scPwmp.label,
    shortName: 'PWMP (No LFG)',
    tagline:
      'Expanded 55% collection & deep anaerobic Phase-2 cells (1.5 Mt) without LFG capture — triggers MCF Trap (+CH4).',
    artifactSource: 'v2_model_bundle.json · pwmp_sanitary_no_lfg_trap',
    policyHorizon: 'PWMP Phase-2 Baseline',
    color: '#D97706',
    params: {
      collectionRatePct: Math.round(scPwmp.target_routing.formal_collection_rate * 100),
      recyclingRatePct: 12,
      compostingRatePct: 0,
      openBurningShareOfUncollectedPct: Math.round(
        scPwmp.target_routing.open_burn_share_of_uncollected * 100,
      ),
      lfgCapturePct: Math.round(scPwmp.target_lfg_capture_efficiency * 100),
      methaneOxidationPct: 10,
      annualGrowthPct: Number((vteCity.growth_rate * 100).toFixed(1)),
      wteRatePct: 0,
      km32ExpansionPct: Math.round((scPwmp.expansion_capacity_tons / baseCapTons) * 100),
      mixingHeightM: vteCity.climate.mixing_height_m,
      windSpeedMs: vteCity.climate.wind_speed_ms,
      ...baseCityDefaults,
    },
    calibratedNotes:
      'Demonstrates IPCC Tier-2 MCF Trap: transitioning open dump to deep anaerobic sanitary cells without LFG capture raises CH4 generation.',
  },
  pwmp_lfg: {
    id: 'pwmp_lfg',
    name: scPwmpLfg.label,
    shortName: 'PWMP + 50% LFG',
    tagline:
      'PWMP package with 55% collection, 1.5 Mt Phase-2 cells, 50% LFG capture, 20% legacy capping & 45% uncollected burn.',
    artifactSource: 'v2_model_bundle.json · pwmp_sanitary_with_lfg',
    policyHorizon: 'PWMP + LFG Package',
    color: '#0284C7',
    params: {
      collectionRatePct: Math.round(scPwmpLfg.target_routing.formal_collection_rate * 100),
      recyclingRatePct: 12,
      compostingRatePct: 0,
      openBurningShareOfUncollectedPct: Math.round(
        scPwmpLfg.target_routing.open_burn_share_of_uncollected * 100,
      ),
      lfgCapturePct: Math.round(scPwmpLfg.target_lfg_capture_efficiency * 100),
      methaneOxidationPct: 10,
      annualGrowthPct: Number((vteCity.growth_rate * 100).toFixed(1)),
      wteRatePct: 0,
      km32ExpansionPct: Math.round((scPwmpLfg.expansion_capacity_tons / baseCapTons) * 100),
      mixingHeightM: vteCity.climate.mixing_height_m,
      windSpeedMs: vteCity.climate.wind_speed_ms,
      ...baseCityDefaults,
    },
    calibratedNotes:
      'Full PWMP LFG package vs no-LFG baseline: combines 50% sanitary LFG recovery, 20% legacy cell capping/cover OX, and 45% uncollected burn.',
  },
  circular: {
    id: 'circular',
    name: scIntegrated.label,
    shortName: 'Integrated Policy',
    tagline:
      '80% formal collection, 35% bio diversion (Compost+AD), 10% open-burn cap, 50% LFG capture & PWMP expansion.',
    artifactSource: 'v2_model_bundle.json · integrated_policy_action',
    policyHorizon: 'Integrated Circular Action',
    color: '#0D7A5F',
    params: {
      collectionRatePct: Math.round(scIntegrated.target_routing.formal_collection_rate * 100),
      recyclingRatePct: 20,
      compostingRatePct: Math.round(
        (scIntegrated.target_routing.compost_share_of_collected_bio +
          scIntegrated.target_routing.ad_share_of_collected_bio) *
          100,
      ),
      openBurningShareOfUncollectedPct: Math.round(
        scIntegrated.target_routing.open_burn_share_of_uncollected * 100,
      ),
      lfgCapturePct: Math.round(scIntegrated.target_lfg_capture_efficiency * 100),
      methaneOxidationPct: 10,
      annualGrowthPct: Number((vteCity.growth_rate * 100).toFixed(1)),
      wteRatePct: 0,
      km32ExpansionPct: Math.round((scIntegrated.expansion_capacity_tons / baseCapTons) * 100),
      mixingHeightM: vteCity.climate.mixing_height_m,
      windSpeedMs: vteCity.climate.wind_speed_ms,
      ...baseCityDefaults,
    },
    calibratedNotes:
      'Balances formal collection expansion, biological organic diversion, open-burn enforcement, and active LFG recovery.',
  },
  max_diversion: {
    id: 'max_diversion',
    name: scZero.label,
    shortName: 'Zero-Overflow Action',
    tagline:
      '55% bio diversion + MRF + 25% WtE + 55% LFG capture + 2.2 Mt Phase-2 cells eliminating KM32 overflow through Year 15.',
    artifactSource: 'v2_model_bundle.json · integrated_zero_overflow',
    policyHorizon: '2040 Zero-Overflow Frontier',
    color: '#2563EB',
    params: {
      collectionRatePct: Math.round(scZero.target_routing.formal_collection_rate * 100),
      recyclingRatePct: 26,
      compostingRatePct: Math.round(
        (scZero.target_routing.compost_share_of_collected_bio +
          scZero.target_routing.ad_share_of_collected_bio) *
          100,
      ),
      openBurningShareOfUncollectedPct: Math.round(
        scZero.target_routing.open_burn_share_of_uncollected * 100,
      ),
      lfgCapturePct: Math.round(scZero.target_lfg_capture_efficiency * 100),
      methaneOxidationPct: 10,
      annualGrowthPct: Number((vteCity.growth_rate * 100).toFixed(1)),
      wteRatePct: 0,
      km32ExpansionPct: Math.round((scZero.expansion_capacity_tons / baseCapTons) * 100),
      mixingHeightM: vteCity.climate.mixing_height_m,
      windSpeedMs: vteCity.climate.wind_speed_ms,
      ...baseCityDefaults,
    },
    calibratedNotes:
      'Full zero-overflow scenario from v2_model_bundle.json keeping cumulative disposal inside KM32 + Phase-2 capacity.',
  },
};

export const PRESET_LIST: PresetArtifact[] = [
  PRESET_ARTIFACTS.bau,
  PRESET_ARTIFACTS.moderate,
  PRESET_ARTIFACTS.pwmp_lfg,
  PRESET_ARTIFACTS.circular,
  PRESET_ARTIFACTS.max_diversion,
];

function mapCluster(regionId: string): RegionalBenchmarkRow['cluster'] {
  if (regionId === 'EAS') return 'Southeast Asia';
  if (regionId === 'ECS') return 'Europe';
  if (regionId === 'SSF') return 'Sub-Saharan Africa';
  if (regionId === 'LCN') return 'Latin America';
  return 'Global Benchmark';
}

function mapIncomeGroup(incomeId: string): RegionalBenchmarkRow['incomeGroup'] {
  if (incomeId === 'LIC' || incomeId === 'LMC' || incomeId === 'UMC' || incomeId === 'HIC') {
    return incomeId;
  }
  return 'LMC';
}

export const REGIONAL_BENCHMARKS: RegionalBenchmarkRow[] = v2Bundle.global_10_cities.cities.map(
  (city) => {
    const isFocus = city.city_id === 'vientiane';
    return {
      id: city.city_id,
      regionOrCity: city.name,
      cluster: isFocus ? 'Southeast Asia' : mapCluster(city.region_id),
      incomeGroup: mapIncomeGroup(city.income_id),
      mswKgPerCapitaDay: null,
      collectionPct: isFocus ? Math.round(vteCity.base_routing.formal_collection_rate * 100) : null,
      recyclingPct: null,
      organicsSharePct: isFocus ? 61 : null,
      openBurningPct: isFocus ? vteYr0OpenBurnPct : null,
      ghgKgCo2ePerTonne: Number.isFinite(city.bau_t_co2e_per_t_msw)
        ? Math.round(city.bau_t_co2e_per_t_msw * 1000)
        : null,
      annualPm25UgM3: Number.isFinite(city.bau_yr15_ann_box_dc_ug_m3)
        ? Number(city.bau_yr15_ann_box_dc_ug_m3.toFixed(2))
        : null,
      dataNote: city.boundary_note ?? 'v2_model_bundle.json global_10_cities stress test.',
      isFocus,
    };
  },
);
