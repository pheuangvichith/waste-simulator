import modelArtifactsRaw from '../../data/model_artifacts.json';
import v2BundleRaw from '../../data/v2_model_bundle.json';
import {
  computeBoxModelPm25Increment,
  computeDrySeasonPeakBoxPm25,
} from '../../engine/v2/climate';
import { FRACTION_ORDER, WTE_PM25_KG_PER_TON } from '../../engine/v2/config';
import { WasteDynamicModel } from '../../engine/v2/dynamics';
import { allocateWasteMass } from '../../engine/v2/massBalance';
import type {
  CityProfile,
  FractionKey,
  GwpProfile,
  PolicyScenario,
  PrecomputedScenarioData,
  RampMode,
  TreatmentRouting,
} from '../../engine/v2/types';
import type {
  CalibrationId,
  ModelArtifacts,
  ModelVersion,
  PathwayShare,
  PolicyParams,
  SankeyLink,
  ScenarioId,
  ScenarioSimulationResult,
  SpatialScopeId,
  YearlySimulationPoint,
} from './types';

export interface SimulationContext {
  calibration: CalibrationId;
  spatialScope: SpatialScopeId;
  modelVersion: ModelVersion;
  gwpProfile: GwpProfile;
}

interface SelectedRidgeModel {
  intercept: number;
  scaler_mean: {
    log_waste_density: number;
    pct_open_dump: number;
    pct_landfill: number;
    pct_controlled: number;
    collection_rate: number;
  };
  scaler_std: {
    log_waste_density: number;
    pct_open_dump: number;
    pct_landfill: number;
    pct_controlled: number;
    collection_rate: number;
  };
  coefficients: {
    log_waste_density: number;
    pct_open_dump: number;
    pct_landfill: number;
    pct_controlled: number;
    collection_rate: number;
  };
}

interface RawArtifactsJson {
  selected_model: SelectedRidgeModel;
}

interface RawV2Bundle {
  city_presets: {
    vientiane_prefecture_field_2024: CityProfile;
    vientiane_urban_core_field_2024: CityProfile;
    vientiane_wb2015_legacy: CityProfile;
  };
  scenarios: Record<string, PolicyScenario>;
  precomputed_vientiane: Record<string, PrecomputedScenarioData>;
}

const rawArtifacts = modelArtifactsRaw as unknown as RawArtifactsJson;
const rawBundle = v2BundleRaw as unknown as RawV2Bundle;
const HORIZON_YEARS = 15;
const CAR_TONNES_CO2E_PER_YEAR = 4.6;

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function formatScientificValue(
  value: number | null | undefined,
  decimals = 2,
  naLabel = 'N/A (Not Reported)',
): string {
  if (value === null || value === undefined || Number.isNaN(value) || !Number.isFinite(value)) {
    return naLabel;
  }
  return value.toFixed(decimals);
}

function lerp(a: number, b: number, alpha: number): number {
  return a + alpha * (b - a);
}

function interpAlpha(t: number, rampYears: number, mode: RampMode): number {
  if (rampYears <= 0) return t > 0 ? 1.0 : 0.0;
  if (t <= 0) return 0.0;
  if (t >= rampYears) return 1.0;
  const x = t / rampYears;
  if (mode === 'linear') return x;
  const kSteep = 6.0;
  const s0 = 1.0 / (1.0 + Math.exp(0.5 * kSteep));
  const s1 = 1.0 / (1.0 + Math.exp(-0.5 * kSteep));
  const st = 1.0 / (1.0 + Math.exp(-kSteep * (x - 0.5)));
  return Math.min(Math.max((st - s0) / (s1 - s0), 0.0), 1.0);
}

function interpolateRouting(
  base: TreatmentRouting,
  tgt: TreatmentRouting,
  alpha: number,
): TreatmentRouting {
  const keys = new Set([
    ...Object.keys(base.informal_capture),
    ...Object.keys(tgt.informal_capture),
  ]);
  const infCap: Record<string, number> = {};
  for (const k of keys) {
    infCap[k] = lerp(base.informal_capture[k] ?? 0.0, tgt.informal_capture[k] ?? 0.0, alpha);
  }
  return {
    formal_collection_rate: lerp(base.formal_collection_rate, tgt.formal_collection_rate, alpha),
    informal_capture: infCap,
    food_animal_feed_share: lerp(base.food_animal_feed_share, tgt.food_animal_feed_share, alpha),
    compost_share_of_collected_bio: lerp(
      base.compost_share_of_collected_bio,
      tgt.compost_share_of_collected_bio,
      alpha,
    ),
    ad_share_of_collected_bio: lerp(base.ad_share_of_collected_bio, tgt.ad_share_of_collected_bio, alpha),
    wte_share_of_collected_residual: lerp(
      base.wte_share_of_collected_residual,
      tgt.wte_share_of_collected_residual,
      alpha,
    ),
    open_burn_share_of_uncollected: lerp(
      base.open_burn_share_of_uncollected,
      tgt.open_burn_share_of_uncollected,
      alpha,
    ),
    overflow_burn_share: lerp(base.overflow_burn_share, tgt.overflow_burn_share, alpha),
    aerobic_scattered_share_of_uncollected: lerp(
      base.aerobic_scattered_share_of_uncollected ?? 0.0,
      tgt.aerobic_scattered_share_of_uncollected ?? 0.0,
      alpha,
    ),
  };
}

function evaluateV17Ridge(
  wasteDensityKgKm2Day: number,
  pctOpenDump: number,
  pctLandfill: number,
  pctControlled: number,
  collectionRate: number,
): number {
  const { intercept, scaler_mean: sm, scaler_std: ss, coefficients: coef } =
    rawArtifacts.selected_model;
  const logWd = Math.log1p(Math.max(0, wasteDensityKgKm2Day));
  const zLogWd = (logWd - sm.log_waste_density) / ss.log_waste_density;
  const zOpenDump = (pctOpenDump - sm.pct_open_dump) / ss.pct_open_dump;
  const zLandfill = (pctLandfill - sm.pct_landfill) / ss.pct_landfill;
  const zControlled = (pctControlled - sm.pct_controlled) / ss.pct_controlled;
  const zCollection = (collectionRate - sm.collection_rate) / ss.collection_rate;

  const log1pPred =
    intercept +
    coef.log_waste_density * zLogWd +
    coef.pct_open_dump * zOpenDump +
    coef.pct_landfill * zLandfill +
    coef.pct_controlled * zControlled +
    coef.collection_rate * zCollection;

  return Math.max(0, Math.expm1(log1pPred));
}

const URBAN_CORE_SCALE =
  rawBundle.city_presets.vientiane_urban_core_field_2024.msw_tons_per_day /
  rawBundle.city_presets.vientiane_prefecture_field_2024.msw_tons_per_day;

function getCityPreset(context: SimulationContext): CityProfile {
  const base =
    context.spatialScope === 'urban_core'
      ? rawBundle.city_presets.vientiane_urban_core_field_2024
      : rawBundle.city_presets.vientiane_prefecture_field_2024;
  if (context.calibration === 'wb_2015') {
    const wb = rawBundle.city_presets.vientiane_wb2015_legacy;
    const scale = context.spatialScope === 'urban_core' ? URBAN_CORE_SCALE : 1;
    return {
      ...base,
      preset_id: `${base.preset_id}_wb2015`,
      msw_tons_per_day: wb.msw_tons_per_day * scale,
      growth_rate: wb.growth_rate,
    };
  }
  return base;
}

const POLICY_LAB_SCENARIO_MAP: Record<Exclude<ScenarioId, 'custom'>, string> = {
  bau: 'bau_km32_overflow',
  mcf_trap: 'pwmp_sanitary_no_lfg_trap',
  integrated: 'integrated_zero_overflow',
};

function buildScenarioFromPolicy(
  scenarioId: ScenarioId,
  params: PolicyParams,
  city: CityProfile,
  spatialScope: SpatialScopeId,
): PolicyScenario {
  const capacityScale = spatialScope === 'urban_core' ? URBAN_CORE_SCALE : 1;

  if (scenarioId !== 'custom') {
    const bundleKey = POLICY_LAB_SCENARIO_MAP[scenarioId];
    const preset = rawBundle.scenarios[bundleKey];
    return {
      ...preset,
      expansion_capacity_tons: preset.expansion_capacity_tons * capacityScale,
    };
  }

  const bauTemplate = rawBundle.scenarios.bau_km32_overflow;
  const formal = clamp(params.collectionRate, 10, 100) / 100;
  const baseOpenBurn = city.base_routing.open_burn_share_of_uncollected || 0.55;
  const openBurn = baseOpenBurn * (1 - clamp(params.openBurningReduction, 0, 100) / 100);

  // Scale informal capture around base Vientiane recycling rate (~11%)
  const recycleRatio = clamp(params.recyclingRate, 0, 45) / 11;
  const informalCapture: Record<string, number> = {};
  for (const [k, v] of Object.entries(city.base_routing.informal_capture)) {
    informalCapture[k] = clamp(v * recycleRatio, 0, 0.85);
  }

  const bioTotal = clamp(params.compostAdRate, 0, 65) / 100;
  const wteFrac = clamp(params.wteShare, 0, 40) / 100;
  const routing: TreatmentRouting = {
    formal_collection_rate: formal,
    informal_capture: informalCapture,
    food_animal_feed_share: 0,
    compost_share_of_collected_bio: bioTotal * 0.65,
    ad_share_of_collected_bio: bioTotal * 0.35,
    wte_share_of_collected_residual: wteFrac,
    open_burn_share_of_uncollected: clamp(openBurn, 0, 1),
    overflow_burn_share: clamp(openBurn * 0.45, 0.05, 0.5),
    aerobic_scattered_share_of_uncollected: 0,
  };

  const expansionTons = clamp(params.phase2CapacityMt, 0, 5) * 1_000_000 * capacityScale;
  const useSanitaryMcf = params.sanitaryLandfillShare >= 50 || expansionTons > 0;
  const mcfKey =
    params.sanitaryLandfillShare >= 50
      ? 'managed_anaerobic'
      : params.sanitaryLandfillShare >= 20
      ? 'managed_semi_aerobic_well'
      : 'unmanaged_deep';
  const oxKey = params.lfgCaptureEfficiency > 0 ? 'managed_covered' : 'unmanaged';

  return {
    ...bauTemplate,
    scenario_id: 'custom',
    label: 'custom',
    target_routing: routing,
    ramp_years: 5,
    ramp_mode: 's_curve',
    capacity_expansion_year: expansionTons > 0 ? 2 : null,
    expansion_capacity_tons: expansionTons,
    expansion_mcf_key: useSanitaryMcf ? mcfKey : null,
    expansion_ox_key: oxKey,
    target_lfg_capture_efficiency: clamp(params.lfgCaptureEfficiency, 0, 85) / 100,
    lfg_ramp_years: 3,
    legacy_capping_lfg_efficiency: (clamp(params.lfgCaptureEfficiency, 0, 85) / 100) * 0.4,
    legacy_capping_ox_key: oxKey,
    legacy_closure_policy: 'fill_legacy_first',
  };
}

interface PathwayDef {
  id: PathwayShare['id'];
  label: string;
  color: string;
  getFractionTons: (
    alloc: ReturnType<typeof allocateWasteMass>,
    f: FractionKey,
    legFrac: number,
    sanFrac: number,
    lfgSan: number,
  ) => number;
}

const PATHWAY_DEFS: PathwayDef[] = [
  {
    id: 'recycled',
    label: 'Recycled',
    color: '#059669',
    getFractionTons: (a, f) => a.recycled[f] + a.animal_feed[f],
  },
  {
    id: 'composted',
    label: 'Composted',
    color: '#10B981',
    getFractionTons: (a, f) => a.composted[f],
  },
  {
    id: 'anaerobic_digestion',
    label: 'Anaerobic Digestion (AD)',
    color: '#14B8A6',
    getFractionTons: (a, f) => a.anaerobic_digested[f],
  },
  {
    id: 'wte',
    label: 'Waste-to-Energy (WtE)',
    color: '#0284C7',
    getFractionTons: (a, f) => a.wte_incinerated[f],
  },
  {
    id: 'sanitary_lfg_captured',
    label: 'Sanitary Landfill (LFG Captured)',
    color: '#2563EB',
    getFractionTons: (a, f, _leg, san, lfg) => a.landfilled[f] * san * lfg,
  },
  {
    id: 'sanitary_vented',
    label: 'Sanitary Landfill (Vented)',
    color: '#9333EA',
    getFractionTons: (a, f, _leg, san, lfg) => a.landfilled[f] * san * (1 - lfg),
  },
  {
    id: 'controlled_open_dump',
    label: 'KM32 Legacy / Unmanaged Dump',
    color: '#F59E0B',
    getFractionTons: (a, f, leg) => a.landfilled[f] * leg,
  },
  {
    id: 'uncollected_open_burned',
    label: 'Open Burning (Uncoll. & Ovf.)',
    color: '#DC2626',
    getFractionTons: (a, f) => a.open_burned[f],
  },
  {
    id: 'uncollected_dumped',
    label: 'Open Dumped / Scattered',
    color: '#94A3B8',
    getFractionTons: (a, f) => a.open_dumped[f] + a.aerobic_scattered[f],
  },
];

function computeYear15MassAllocationAndSankey(
  city: CityProfile,
  scenario: PolicyScenario,
  artifacts: ModelArtifacts,
  lastPt: {
    msw_generated_tons_yr: number;
    landfilled_tons_yr: number;
    landfilled_legacy_tons_yr: number;
    landfilled_sanitary_tons_yr: number;
    overflow_tons_yr: number;
    lfg_capture_sanitary: number;
  },
): { pathways: PathwayShare[]; sankeyLinks: SankeyLink[] } {
  const alphaLast = interpAlpha(HORIZON_YEARS, scenario.ramp_years, scenario.ramp_mode);
  const lastRouting = interpolateRouting(city.base_routing, scenario.target_routing, alphaLast);
  // When KM32 overflows in Year 15, capacity available for Year 15 landfilling equals landfilled_tons_yr
  const capForAlloc = lastPt.overflow_tons_yr > 1e-6 ? lastPt.landfilled_tons_yr : null;
  const alloc = allocateWasteMass(
    lastPt.msw_generated_tons_yr,
    city.composition,
    lastRouting,
    capForAlloc,
  );

  const totalTons = Math.max(1e-6, alloc.total_generated_tons);
  const totalMt = totalTons / 1_000_000;
  const totalLf = lastPt.landfilled_tons_yr;
  const legFrac = totalLf > 1e-9 ? clamp(lastPt.landfilled_legacy_tons_yr / totalLf, 0, 1) : 1;
  const sanFrac = 1 - legFrac;
  const lfgSan = clamp(lastPt.lfg_capture_sanitary, 0, 1);

  const compLabelById = new Map(artifacts.compositions.map((c) => [c.id, c.label] as const));
  const sankeyLinks: SankeyLink[] = [];

  const pathways: PathwayShare[] = PATHWAY_DEFS.map((def) => {
    let pathwayTons = 0;
    for (const f of FRACTION_ORDER) {
      const fTons = def.getFractionTons(alloc, f, legFrac, sanFrac, lfgSan);
      pathwayTons += fTons;
      const pctFlow = (fTons / totalTons) * 100;
      if (fTons > 0) {
        sankeyLinks.push({
          source: compLabelById.get(f) ?? f,
          target: def.label,
          value: round3(pctFlow),
          tons: roundDigits1(fTons),
        });
      }
    }
    const pct = (pathwayTons / totalTons) * 100;
    return {
      id: def.id,
      label: def.label,
      color: def.color,
      pct,
      massMtYr15: (totalMt * pct) / 100,
    };
  });

  return { pathways, sankeyLinks };
}

function getStochasticBundleKey(
  scenarioId: ScenarioId,
  params: PolicyParams,
  isMcfTrapActive: boolean,
): string {
  if (scenarioId !== 'custom') return POLICY_LAB_SCENARIO_MAP[scenarioId];
  if (isMcfTrapActive) return 'pwmp_sanitary_no_lfg_trap';
  if (params.lfgCaptureEfficiency >= 45 || params.compostAdRate >= 25 || params.wteShare >= 10) {
    return 'integrated_zero_overflow';
  }
  return 'bau_km32_overflow';
}

export function runScenarioSimulation(
  scenarioId: ScenarioId,
  params: PolicyParams,
  artifacts: ModelArtifacts,
  context: SimulationContext,
  bauBaseline?: ScenarioSimulationResult,
): ScenarioSimulationResult {
  const scope = artifacts.spatialScopes[context.spatialScope];
  const city = getCityPreset(context);
  const scenario = buildScenarioFromPolicy(scenarioId, params, city, context.spatialScope);

  const engine = new WasteDynamicModel(context.gwpProfile, 100, 'piecewise');
  const out = engine.simulate(city, scenario, HORIZON_YEARS);
  const totalCapacityMt =
    ((city.landfill_remaining_capacity_tons ?? 1_050_000) + scenario.expansion_capacity_tons) /
    1_000_000;

  let cumulativeGhgMtCo2e = 0;
  let cumulativeUncollectedMt = 0;

  const baseSeries = out.trajectory.map((pt, year) => {
    const totalWasteMt = pt.msw_generated_tons_yr / 1_000_000;
    const wasteDensity = pt.waste_density_kg_km2_day;
    const ghgV220 = pt.ghg_density_t_km2_yr;

    const alphaPol = interpAlpha(year, scenario.ramp_years, scenario.ramp_mode);
    const formalCollection = lerp(
      city.base_routing.formal_collection_rate,
      scenario.target_routing.formal_collection_rate,
      alphaPol,
    );
    const msw = Math.max(pt.msw_generated_tons_yr, 1e-6);
    const pctOpenDump =
      (pt.open_dumped_tons_yr + pt.open_burned_tons_yr + pt.aerobic_scattered_tons_yr) / msw;
    const pctLandfill = pt.landfilled_tons_yr / msw;
    const pctControlled =
      (pt.recycled_tons_yr + pt.animal_feed_tons_yr + pt.compost_ad_tons_yr + pt.wte_tons_yr) / msw;

    const ghgLegacyV17 = evaluateV17Ridge(
      wasteDensity,
      pctOpenDump,
      pctLandfill,
      pctControlled,
      formalCollection,
    );

    const activeGhg = context.modelVersion === 'v2.2.0' ? ghgV220 : ghgLegacyV17;

    if (year > 0) {
      cumulativeGhgMtCo2e += (activeGhg * city.area_km2) / 1_000_000;
      cumulativeUncollectedMt +=
        (pt.open_burned_tons_yr + pt.open_dumped_tons_yr + pt.aerobic_scattered_tons_yr) /
        1_000_000;
    }

    const remMt = (pt.remaining_capacity_tons ?? 0) / 1_000_000;
    const inflowMt = pt.landfilled_tons_yr / 1_000_000;
    const ovAnnualMt = pt.overflow_tons_yr / 1_000_000;
    const ovCumMt = out.trajectory
      .slice(0, year + 1)
      .reduce((acc, row) => acc + row.overflow_tons_yr / 1_000_000, 0);

    return {
      year,
      totalWasteMt,
      wasteDensity: round2(wasteDensity),
      activeGhg,
      ghgLegacyV17: round2(ghgLegacyV17),
      km32RemainingMt: round3(Math.max(0, remMt)),
      km32AnnualInflowMt: round3(inflowMt),
      km32OverflowAnnualMt: round3(ovAnnualMt),
      km32OverflowCumulativeMt: round2(ovCumMt),
      pm25LoadingCentral: round2(pt.pm25_loading_kg_km2_yr),
      pm25LoadingLow: round2(pt.pm25_loading_ef_low_kg_km2_yr),
      pm25LoadingHigh: round2(pt.pm25_loading_ef_high_kg_km2_yr),
      boxModelDeltaC: round2(pt.pm25_box_delta_c_ug_m3),
      boxModelDryPeakDeltaC: round2(pt.pm25_box_dry_peak_delta_c_ug_m3),
      exceedsP95: wasteDensity > scope.trainingP95WasteDensity,
    };
  });

  const lastTrajectoryPt = out.trajectory[out.trajectory.length - 1];
  const yr15GhgRounded = round2(baseSeries[baseSeries.length - 1].activeGhg);
  const bauYr15Ghg = bauBaseline ? bauBaseline.year15Ghg : yr15GhgRounded;

  const isMcfTrapActive =
    lastTrajectoryPt.landfill_mcf_active > 0.85 &&
    lastTrajectoryPt.lfg_capture_sanitary < 0.25 &&
    yr15GhgRounded > bauYr15Ghg;

  const mcKey = getStochasticBundleKey(scenarioId, params, isMcfTrapActive);
  const pv = rawBundle.precomputed_vientiane[mcKey];

  const series: YearlySimulationPoint[] = baseSeries.map((pt, year) => {
    const detRef = Math.max(pv.trajectory[year]?.ghg_density_t_km2_yr ?? pt.activeGhg, 1e-6);
    const p05Ref = pv.stochastic.annual_ghg_density_p05[year] ?? detRef * 0.78;
    const p95Ref = pv.stochastic.annual_ghg_density_p95[year] ?? detRef * 1.22;

    const useExactBundlePi =
      scenarioId !== 'custom' &&
      context.modelVersion === 'v2.2.0' &&
      context.spatialScope === 'prefecture' &&
      context.calibration === 'field_2024' &&
      context.gwpProfile === 'AR5';

    const ghgLower95 = useExactBundlePi ? p05Ref : Math.max(0, pt.activeGhg * (p05Ref / detRef));
    const ghgUpper95 = useExactBundlePi ? p95Ref : pt.activeGhg * (p95Ref / detRef);

    return {
      year: pt.year,
      totalWasteMt: pt.totalWasteMt,
      wasteDensity: pt.wasteDensity,
      ghgIntensity: round2(pt.activeGhg),
      ghgLower95: round2(ghgLower95),
      ghgUpper95: round2(ghgUpper95),
      ghgLegacyV17: pt.ghgLegacyV17,
      km32RemainingMt: pt.km32RemainingMt,
      km32AnnualInflowMt: pt.km32AnnualInflowMt,
      km32OverflowAnnualMt: pt.km32OverflowAnnualMt,
      km32OverflowCumulativeMt: pt.km32OverflowCumulativeMt,
      pm25LoadingCentral: pt.pm25LoadingCentral,
      pm25LoadingLow: pt.pm25LoadingLow,
      pm25LoadingHigh: pt.pm25LoadingHigh,
      boxModelDeltaC: pt.boxModelDeltaC,
      boxModelDryPeakDeltaC: pt.boxModelDryPeakDeltaC,
      exceedsP95: pt.exceedsP95,
    };
  });

  const yr0 = series[0];
  const yr15 = series[series.length - 1];

  // Year-15 Annual & Dry-Season Peak Box Model ΔC bounds using open-burning EF [7.0, 25.0] + non-seasonal WtE
  const wtePm25Loading = (lastTrajectoryPt.wte_tons_yr * WTE_PM25_KG_PER_TON) / city.area_km2;
  const obLowLoading = Math.max(
    0,
    lastTrajectoryPt.pm25_loading_ef_low_kg_km2_yr - wtePm25Loading,
  );
  const obHighLoading = Math.max(
    0,
    lastTrajectoryPt.pm25_loading_ef_high_kg_km2_yr - wtePm25Loading,
  );

  const year15BoxAnnualLow = round2(
    computeBoxModelPm25Increment(
      lastTrajectoryPt.pm25_loading_ef_low_kg_km2_yr,
      city.area_km2,
      city.climate.vc_harmonic_m2_s,
    ).delta_c_ug_m3,
  );
  const year15BoxAnnualHigh = round2(
    computeBoxModelPm25Increment(
      lastTrajectoryPt.pm25_loading_ef_high_kg_km2_yr,
      city.area_km2,
      city.climate.vc_harmonic_m2_s,
    ).delta_c_ug_m3,
  );
  const year15BoxDryPeakLow = round2(
    computeDrySeasonPeakBoxPm25(obLowLoading, city.area_km2, city.climate, wtePm25Loading)
      .delta_c_ug_m3,
  );
  const year15BoxDryPeakHigh = round2(
    computeDrySeasonPeakBoxPm25(obHighLoading, city.area_km2, city.climate, wtePm25Loading)
      .delta_c_ug_m3,
  );

  const { pathways, sankeyLinks } = computeYear15MassAllocationAndSankey(
    city,
    scenario,
    artifacts,
    lastTrajectoryPt,
  );

  const year15GhgDeltaVsBauPct =
    bauYr15Ghg > 0 ? round1(((yr15.ghgIntensity - bauYr15Ghg) / bauYr15Ghg) * 100) : 0;

  const bauCumGhgMt = bauBaseline ? bauBaseline.cumulativeGhgMtCo2e : cumulativeGhgMtCo2e;
  const cumulativeGhgAvoidedTCo2e = Math.round((bauCumGhgMt - cumulativeGhgMtCo2e) * 1_000_000);
  const carsEquivalentPerYear = Math.round(
    cumulativeGhgAvoidedTCo2e / HORIZON_YEARS / CAR_TONNES_CO2E_PER_YEAR,
  );

  const cumulativeUnmanagedMt = round3(cumulativeUncollectedMt);
  const bauUnmanagedMt = bauBaseline ? bauBaseline.cumulativeUnmanagedMt : cumulativeUnmanagedMt;
  const cumulativeUncollectedAvoidedMt = round2(Math.max(0, bauUnmanagedMt - cumulativeUnmanagedMt));

  return {
    scenarioId,
    params,
    series,
    year0Ghg: yr0.ghgIntensity,
    year15Ghg: yr15.ghgIntensity,
    year15GhgLower95: yr15.ghgLower95,
    year15GhgUpper95: yr15.ghgUpper95,
    year15GhgDeltaVsBauPct,
    overflowYear: out.first_overflow_year,
    year15OverflowMt: round3(lastTrajectoryPt.overflow_tons_yr / 1_000_000),
    cumulativeOverflowMt: round2(out.cumulative_overflow_tons / 1_000_000),
    totalCapacityMt: round2(totalCapacityMt),
    cumulativeGhgMtCo2e: round3(cumulativeGhgMtCo2e),
    cumulativeGhgAvoidedTCo2e,
    carsEquivalentPerYear,
    cumulativeUnmanagedMt,
    cumulativeUncollectedAvoidedMt,
    year15Pm25Loading: yr15.pm25LoadingCentral,
    year15Pm25Low: yr15.pm25LoadingLow,
    year15Pm25High: yr15.pm25LoadingHigh,
    year15BoxDeltaC: yr15.boxModelDeltaC,
    year15BoxAnnualLow,
    year15BoxAnnualHigh,
    year15BoxDryPeakDeltaC: yr15.boxModelDryPeakDeltaC,
    year15BoxDryPeakLow,
    year15BoxDryPeakHigh,
    pathways,
    sankeyLinks,
    isMcfTrapActive,
    exceedsP95Extrapolation: series.some((pt) => pt.exceedsP95),
  };
}

export function runAllScenarios(
  customParams: PolicyParams,
  artifacts: ModelArtifacts,
  context: SimulationContext,
): Record<ScenarioId, ScenarioSimulationResult> {
  const bau = runScenarioSimulation('bau', artifacts.presets.bau, artifacts, context);
  const mcf_trap = runScenarioSimulation('mcf_trap', artifacts.presets.mcf_trap, artifacts, context, bau);
  const integrated = runScenarioSimulation('integrated', artifacts.presets.integrated, artifacts, context, bau);
  const custom = runScenarioSimulation('custom', customParams, artifacts, context, bau);
  return { bau, mcf_trap, integrated, custom };
}

export function applyMcfTrapFix(params: PolicyParams): PolicyParams {
  return {
    ...params,
    lfgCaptureEfficiency: Math.max(params.lfgCaptureEfficiency, 70),
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function roundDigits1(n: number): number {
  return Math.round(n * 10) / 10;
}
