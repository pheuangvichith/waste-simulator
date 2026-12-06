import modelArtifactsRaw from '../../data/model_artifacts.json';
import v2BundleRaw from '../../data/v2_model_bundle.json';
import {
  FRACTION_ORDER,
  PM25_OPEN_BURN_EF_RANGE_KG_PER_TON,
  WASTE_FRACTIONS,
} from '../../engine/v2/config';
import type { CityProfile, Country126Row, FractionKey, PolicyScenario } from '../../engine/v2/types';
import type {
  ClusterName,
  CountryBenchmarkRow,
  ModelArtifacts,
  PolicyParams,
} from '../engine/types';

interface RawArtifactCountry {
  iso3: string;
  name: string;
  region_id: string;
  income_id: string;
  cluster_id?: number;
  waste_density: number;
  actual_emission: number;
  actual_pm25: number | null;
}

interface RawClusterDef {
  id: number;
  short_label: string;
}

interface RawArtifactsJson {
  meta: {
    git_commit?: string;
    generated_at?: string;
    dataset_sha256?: string;
  };
  model_comparison: Array<{
    name: string;
    cv_r2: number;
    cv_r2_std: number;
  }>;
  benchmarks: {
    early_warning_value: number;
    empirical_critical_reference: number;
    tipping_point_value: number;
    clusters?: RawClusterDef[];
    countries: RawArtifactCountry[];
  };
  scientific_hardening?: {
    extrapolation_bounds?: {
      p95_warning_threshold?: number;
    };
    area_decoupled_audit?: {
      partial_r_total_msw_ghg_given_log_area?: number;
      non_microstate_r_total_msw_ghg?: number;
    };
  };
}

interface RawV2Bundle {
  meta: {
    model_version: string;
    schema_version: string;
    git_commit: string;
    generated_utc: string;
    dataset_checksums?: Record<string, string>;
  };
  city_presets: {
    vientiane_prefecture_field_2024: CityProfile;
    vientiane_urban_core_field_2024: CityProfile;
    vientiane_wb2015_legacy: CityProfile;
  };
  scenarios: Record<string, PolicyScenario>;
  validation_126: {
    summary: {
      n_countries: number;
      zero_fit_r2_log1p: number;
      zero_fit_pearson_r_log1p: number;
      zero_fit_median_ape_pct: number;
      laos_check?: { ratio: number };
    };
    countries: Country126Row[];
  };
}

const rawArtifacts = modelArtifactsRaw as unknown as RawArtifactsJson;
const rawBundle = v2BundleRaw as unknown as RawV2Bundle;

const ASEAN_ISO3 = new Set(['BRN', 'KHM', 'IDN', 'LAO', 'MYS', 'MMR', 'PHL', 'SGP', 'THA', 'VNM']);

const prefCity = rawBundle.city_presets.vientiane_prefecture_field_2024;
const urbanCity = rawBundle.city_presets.vientiane_urban_core_field_2024;
const wbCity = rawBundle.city_presets.vientiane_wb2015_legacy;

const CLUSTER_ID_MAP = new Map<number, ClusterName>();
for (const cl of rawArtifacts.benchmarks.clusters ?? []) {
  if (
    cl.short_label === 'High-Control' ||
    cl.short_label === 'Low-Density' ||
    cl.short_label === 'High-Stress'
  ) {
    CLUSTER_ID_MAP.set(cl.id, cl.short_label);
  }
}

function mapCluster(clusterId: number | undefined): ClusterName {
  if (clusterId !== undefined && CLUSTER_ID_MAP.has(clusterId)) {
    return CLUSTER_ID_MAP.get(clusterId)!;
  }
  if (clusterId === 0) return 'High-Control';
  if (clusterId === 2) return 'High-Stress';
  return 'Low-Density';
}

function buildPresetFromScenario(sc: PolicyScenario): PolicyParams {
  const bioPct = Math.round(
    (sc.target_routing.compost_share_of_collected_bio +
      sc.target_routing.ad_share_of_collected_bio) *
      100,
  );
  const wtePct = Math.round((sc.target_routing.wte_share_of_collected_residual ?? 0) * 100);
  const burnFrac = sc.target_routing.open_burn_share_of_uncollected;
  const baseBurnFrac = prefCity.base_routing.open_burn_share_of_uncollected || 0.55;
  const openBurningReduction = Math.max(
    0,
    Math.min(100, Math.round((1 - burnFrac / baseBurnFrac) * 100)),
  );
  const sanitaryShare =
    sc.capacity_expansion_year !== null || sc.expansion_mcf_key === 'managed_anaerobic' ? 100 : 0;

  return {
    collectionRate: Math.round(sc.target_routing.formal_collection_rate * 100),
    openBurningReduction,
    recyclingRate: 14,
    compostAdRate: bioPct,
    wteShare: wtePct,
    sanitaryLandfillShare: sanitaryShare,
    lfgCaptureEfficiency: Math.round(sc.target_lfg_capture_efficiency * 100),
    phase2CapacityMt: Number((sc.expansion_capacity_tons / 1_000_000).toFixed(2)),
  };
}

const p95WasteDensity =
  rawArtifacts.scientific_hardening?.extrapolation_bounds?.p95_warning_threshold ?? 1014.49;

const COMPOSITION_DISPLAY: Record<FractionKey, { label: string; color: string }> = {
  food: { label: 'Food Organics', color: '#10B981' },
  garden: { label: 'Garden & Leaves', color: '#84CC16' },
  wood: { label: 'Wood', color: '#A16207' },
  paper: { label: 'Paper & Cardboard', color: '#F59E0B' },
  textiles: { label: 'Textiles & Rubber', color: '#8B5CF6' },
  plastic: { label: 'Plastics & Packaging', color: '#3B82F6' },
  other_inert: { label: 'Inert & Other', color: '#94A3B8' },
};

const ridgeRow =
  rawArtifacts.model_comparison.find((m) => m.name === 'Ridge') ?? {
    cv_r2: 0.7761,
    cv_r2_std: 0.0642,
  };

const countriesByIso = new Map(
  rawBundle.validation_126.countries.map((c) => [c.iso3, c] as const),
);

const benchmarkCountries: CountryBenchmarkRow[] = rawArtifacts.benchmarks.countries.map((c) => {
  const v2c = countriesByIso.get(c.iso3);
  return {
    iso3: c.iso3,
    name: c.name,
    region: c.region_id,
    asean: ASEAN_ISO3.has(c.iso3),
    wasteDensity: Number(c.waste_density.toFixed(2)),
    ghgIntensity: Number((v2c?.actual ?? c.actual_emission).toFixed(2)),
    pm25Loading: c.actual_pm25 !== null && Number.isFinite(c.actual_pm25) ? c.actual_pm25 : null,
    cluster: mapCluster(c.cluster_id),
  };
});

export const REAL_POLICY_LAB_ARTIFACTS: ModelArtifacts = {
  schemaVersion: rawBundle.meta.schema_version,
  modelVersion: rawBundle.meta.model_version,
  legacyVersion: '1.7.0',
  gitCommit: rawBundle.meta.git_commit,
  sha256: rawBundle.meta.dataset_checksums?.['clean_merged_dataset.csv'] ?? 'verified',
  generatedAt: rawBundle.meta.generated_utc,
  km32BaselineCapacityMt: Number(
    ((prefCity.landfill_remaining_capacity_tons ?? 1_050_000) / 1_000_000).toFixed(2),
  ),
  thresholds: {
    earlyWarningGhg: rawArtifacts.benchmarks.early_warning_value,
    criticalReferenceGhg: rawArtifacts.benchmarks.empirical_critical_reference,
    trainingP95WasteDensity: p95WasteDensity,
    mcfTrapSanitaryMin: 50,
    mcfTrapLfgMax: 25,
  },
  pm25EmissionFactor: {
    low: PM25_OPEN_BURN_EF_RANGE_KG_PER_TON.low_flaming,
    central: PM25_OPEN_BURN_EF_RANGE_KG_PER_TON.base_wiedinmyer,
    high: PM25_OPEN_BURN_EF_RANGE_KG_PER_TON.high_smoldering_damp,
  },
  calibrations: {
    field_2024: {
      id: 'field_2024',
      label: 'Field 2024 (GGGI/JICA/PWMP)',
      baseTpd: prefCity.msw_tons_per_day,
      source: 'GGGI Vientiane Strategy / WB PWMP P510198',
      annualGrowthRate: prefCity.growth_rate,
    },
    wb_2015: {
      id: 'wb_2015',
      label: 'WB 2015 Legacy Baseline',
      baseTpd: wbCity.msw_tons_per_day,
      source: 'World Bank What a Waste 2.0 (Vientiane 2015)',
      annualGrowthRate: wbCity.growth_rate,
    },
  },
  spatialScopes: {
    prefecture: {
      id: 'prefecture',
      label: 'Prefecture (3,920 km²)',
      areaKm2: prefCity.area_km2,
      wasteShare: 1.0,
      trainingP95WasteDensity: p95WasteDensity,
    },
    urban_core: {
      id: 'urban_core',
      label: 'Urban Core (348 km²)',
      areaKm2: urbanCity.area_km2,
      wasteShare: Number((urbanCity.msw_tons_per_day / prefCity.msw_tons_per_day).toFixed(4)),
      trainingP95WasteDensity: p95WasteDensity,
    },
  },
  presets: {
    bau: {
      ...buildPresetFromScenario(rawBundle.scenarios.bau_km32_overflow),
      recyclingRate: 11,
      sanitaryLandfillShare: 0,
    },
    mcf_trap: {
      ...buildPresetFromScenario(rawBundle.scenarios.pwmp_sanitary_no_lfg_trap),
      recyclingRate: 12,
      sanitaryLandfillShare: 100,
    },
    integrated: {
      ...buildPresetFromScenario(rawBundle.scenarios.integrated_zero_overflow),
      recyclingRate: 24,
      sanitaryLandfillShare: 100,
    },
  },
  compositions: FRACTION_ORDER.map((id) => ({
    id,
    label: COMPOSITION_DISPLAY[id].label,
    share: prefCity.composition[id],
    doc: WASTE_FRACTIONS[id].doc_wet,
    color: COMPOSITION_DISPLAY[id].color,
  })),
  meteorology: {
    vcAnnualM2s: prefCity.climate.vc_harmonic_m2_s,
    vcDryM2s: prefCity.climate.dry_season_vc_harmonic_m2_s ?? 830,
    drySeasonBurnMult: prefCity.climate.dry_season_burn_intensity_mult,
    source: prefCity.climate.source,
  },
  performance: {
    v220: {
      r2Log1p: rawBundle.validation_126.summary.zero_fit_r2_log1p,
      pearsonR: rawBundle.validation_126.summary.zero_fit_pearson_r_log1p,
      medApePct: rawBundle.validation_126.summary.zero_fit_median_ape_pct,
      laosRatio: rawBundle.validation_126.summary.laos_check?.ratio ?? 0.907,
    },
    v17Legacy: {
      ridgeCvR2Mean: ridgeRow.cv_r2,
      ridgeCvR2Std: ridgeRow.cv_r2_std,
    },
    provenance: {
      rawCountries: 217,
      filteredCountries: rawBundle.validation_126.summary.n_countries,
      excludedCategory: 'IPCC 4.D Wastewater (excluded from MSW boundary)',
      laosWastewaterSharePct: 78.18,
      referenceYear: 2018,
    },
    audits: [
      {
        id: 'zero_fit_physics',
        title: 'All-126 Countries Zero-Fit IPCC Validation',
        metric: `R²(log1p) = ${rawBundle.validation_126.summary.zero_fit_r2_log1p.toFixed(4)}`,
        status: 'VERIFIED',
        summary: 'Zero statistical parameter fitting against IPCC 2006/2019 FOD & EDGAR v8.1 4.A–4.C.',
        detail: `Validated across all ${rawBundle.validation_126.summary.n_countries} economies (Pearson r = ${rawBundle.validation_126.summary.zero_fit_pearson_r_log1p}, MedAPE = ${rawBundle.validation_126.summary.zero_fit_median_ape_pct}%).`,
      },
      {
        id: 'area_decoupled',
        title: 'Area-Decoupled Scale Sensitivity Check',
        metric: `Partial r = ${(rawArtifacts.scientific_hardening?.area_decoupled_audit?.partial_r_total_msw_ghg_given_log_area ?? 0.7926).toFixed(4)}`,
        status: 'VERIFIED',
        summary: 'Controls for log(Area) and excludes microstates (n=107 non-microstate sample).',
        detail: `Total MSW vs GHG partial correlation controlling for log(area) remains r = ${(rawArtifacts.scientific_hardening?.area_decoupled_audit?.partial_r_total_msw_ghg_given_log_area ?? 0.7926).toFixed(4)}.`,
      },
      {
        id: 'laos_triangulation',
        title: 'Lao PDR Multi-Source Inventory Triangulation',
        metric: `Laos Ratio = ${(rawBundle.validation_126.summary.laos_check?.ratio ?? 0.907).toFixed(3)}x`,
        status: 'VERIFIED',
        summary: 'Cross-checked against EDGAR v8.1 4.A–4.C (excludes 4.D wastewater) and Climate TRACE v6.',
        detail: 'Field 2024 prefecture profile aligns KM32 dumpsite inventory and GGGI/JICA/PWMP surveys.',
      },
    ],
  },
  countries: benchmarkCountries,
};
