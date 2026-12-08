import modelArtifactsRaw from '../data/model_artifacts.json';
import v2BundleRaw from '../data/v2_model_bundle.json';
import { computeBoxModelPm25Increment, computeDrySeasonPeakBoxPm25 } from '../engine/v2/climate';
import { AIR_OPEN_BURN_EF_KG_PER_TON, WTE_PM25_KG_PER_TON } from '../engine/v2/config';
import { WasteDynamicModel } from '../engine/v2/dynamics';
import type {
  CityProfile,
  GwpProfile,
  PolicyScenario,
  PrecomputedScenarioData,
  TreatmentRouting,
} from '../engine/v2/types';
import { describeBoundary } from './boundary';
import { PRESET_ARTIFACTS, SIMULATION_YEARS } from './presets';
import {
  AirQualitySnapshot,
  GuardrailWarning,
  LandfillCapacitySnapshot,
  MassBalanceBreakdown,
  PresetId,
  ScopeId,
  SimulationParams,
  SimulationRun,
  YearlySimulationPoint,
} from './types';

interface V2BundleData {
  city_presets: {
    vientiane_prefecture_field_2024: CityProfile;
    vientiane_urban_core_field_2024: CityProfile;
  };
  scenarios: Record<string, PolicyScenario>;
  precomputed_vientiane: Record<string, PrecomputedScenarioData>;
}

const v2Bundle = v2BundleRaw as unknown as V2BundleData;
const vteBaseCity = v2Bundle.city_presets.vientiane_prefecture_field_2024;
const vteUrbanCoreCity = v2Bundle.city_presets.vientiane_urban_core_field_2024;
const bauRefScenario = v2Bundle.scenarios.bau_km32_overflow;
const bauPrecomputed = v2Bundle.precomputed_vientiane.bau_km32_overflow;

interface BenchmarkCountryRow {
  is_microstate?: boolean;
  collection_rate?: number | null;
  pct_recycle?: number | null;
  pct_open_burn?: number | null;
  urban_growth_rate?: number | null;
}

function computeGlobalBenchmarkStats() {
  const rows = (
    (modelArtifactsRaw as unknown as { benchmarks?: { countries?: BenchmarkCountryRow[] } })
      .benchmarks?.countries ?? []
  ).filter((c) => !c.is_microstate);

  const meanOf = (vals: Array<number | null | undefined>, fallback: number) => {
    const valid = vals.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    return valid.length > 0 ? valid.reduce((a, b) => a + b, 0) / valid.length : fallback;
  };

  const collectionRate = clamp(meanOf(rows.map((r) => r.collection_rate), 0.7778), 0.2, 0.98);
  const recycleRate = clamp(meanOf(rows.map((r) => r.pct_recycle), 0.1665), 0.02, 0.6);
  const openBurnRate = clamp(meanOf(rows.map((r) => r.pct_open_burn), 0.124), 0.02, 0.6);
  const growthRate = clamp(meanOf(rows.map((r) => r.urban_growth_rate), 0.0163), 0.005, 0.06);
  const uncollectedBase = Math.max(0.05, 1 - recycleRate) * (1 - collectionRate);
  const obShareOfUncollected = clamp(openBurnRate / Math.max(0.05, uncollectedBase), 0.15, 0.65);

  return {
    collectionRate,
    recycleRate,
    openBurnRate,
    growthRate,
    obShareOfUncollected,
    informalScale: clamp(recycleRate / 0.0971, 0.5, 2.2),
  };
}

export const GLOBAL_BENCHMARK_STATS = computeGlobalBenchmarkStats();

function scaleInformalCapture(scaleFactor: number): Record<string, number> {
  const scaled: Record<string, number> = {};
  for (const [k, v] of Object.entries(vteBaseCity.base_routing.informal_capture)) {
    scaled[k] = clamp(v * scaleFactor, 0, 0.85);
  }
  return scaled;
}

export function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

function buildRoutingFromParams(params: SimulationParams): TreatmentRouting {
  const formal = clamp(params.collectionRatePct, 10, 100) / 100;
  const recycleTarget = clamp(params.recyclingRatePct, 0, 60) / 100;
  // Scale informal capture proportionally relative to base Vientiane informal
  // recycling (~11% total). Cap raised 2.2 → 4.1 so the UI slider (up to ~45%)
  // is actually honoured; per-fraction clamp below keeps mass balance valid.
  const scaleInf = clamp(recycleTarget / 0.11, 0, 4.1);
  const baseInf = vteBaseCity.base_routing.informal_capture;
  const informalCapture: Record<string, number> = {};
  for (const [k, v] of Object.entries(baseInf)) {
    informalCapture[k] = clamp(v * scaleInf, 0, 0.85);
  }
  const bioShare = clamp(params.compostingRatePct / 100, 0, 0.85);
  const compostShare = bioShare * 0.65;
  const adShare = bioShare * 0.35;
  const openBurn = clamp(params.openBurningShareOfUncollectedPct, 0, 100) / 100;
  const wteShare = clamp(params.wteRatePct ?? 0, 0, 60) / 100;

  return {
    formal_collection_rate: formal,
    informal_capture: informalCapture,
    food_animal_feed_share: 0,
    compost_share_of_collected_bio: compostShare,
    ad_share_of_collected_bio: adShare,
    wte_share_of_collected_residual: wteShare,
    open_burn_share_of_uncollected: openBurn,
    // No overflow burning when the user explicitly turns open burning off.
    overflow_burn_share: openBurn === 0 ? 0 : clamp(openBurn * 0.45, 0, 0.5),
    aerobic_scattered_share_of_uncollected: 0,
  };
}

const PRESET_TO_BUNDLE_SCENARIO: Record<Exclude<PresetId, 'custom'>, string> = {
  bau: 'bau_km32_overflow',
  moderate: 'pwmp_sanitary_no_lfg_trap',
  pwmp_lfg: 'pwmp_sanitary_with_lfg',
  circular: 'integrated_policy_action',
  max_diversion: 'integrated_zero_overflow',
};

function isMatchingDefaultPrefecture(params: SimulationParams): boolean {
  const baseCapKt = (vteBaseCity.landfill_remaining_capacity_tons ?? 1_050_000) / 1000;
  return (
    params.vientianeZone === 'prefecture' &&
    Math.abs(params.mswTonsPerDay - vteBaseCity.msw_tons_per_day) < 0.01 &&
    Math.abs(params.areaKm2 - vteBaseCity.area_km2) < 0.01 &&
    Math.abs(params.population - vteBaseCity.population) < 1 &&
    Math.abs(params.initialCapacityKt - baseCapKt) < 0.01
  );
}

function buildCityAndScenario(
  scope: ScopeId,
  params: SimulationParams,
  presetId: PresetId,
): { city: CityProfile; scenario: PolicyScenario } {
  const isVientiane = scope === 'vientiane';
  const baseCity =
    isVientiane && params.vientianeZone === 'urban_core' ? vteUrbanCoreCity : vteBaseCity;
  const isDefaultZoneParams =
    isVientiane &&
    ((params.vientianeZone === 'prefecture' && isMatchingDefaultPrefecture(params)) ||
      (params.vientianeZone === 'urban_core' &&
        Math.abs(params.mswTonsPerDay - vteUrbanCoreCity.msw_tons_per_day) < 0.01 &&
        Math.abs(params.areaKm2 - vteUrbanCoreCity.area_km2) < 0.01 &&
        Math.abs(params.population - vteUrbanCoreCity.population) < 1 &&
        Math.abs(
          params.initialCapacityKt -
            (vteUrbanCoreCity.landfill_remaining_capacity_tons ?? 390_000) / 1000,
        ) < 0.01));

  const defaultWind = baseCity.climate.wind_speed_ms;
  const defaultMix = baseCity.climate.mixing_height_m;
  const wind = presetId === 'custom' ? clamp(params.windSpeedMs, 0.5, 8.0) : defaultWind;
  const mixH = presetId === 'custom' ? clamp(params.mixingHeightM, 150, 1500) : defaultMix;
  const vcAnnual =
    presetId === 'custom' ? Math.max(200, wind * mixH) : baseCity.climate.vc_harmonic_m2_s;
  // Keep the dry-season VC source consistent with the chart and guardrails.
  // Only recompute from wind × mixH when the user actually changes them;
  // otherwise reuse the city's published dry-season harmonic VC (830 vs 832).
  const vcDry =
    presetId === 'custom' && (wind !== defaultWind || mixH !== defaultMix)
      ? Math.max(150, vcAnnual * 0.55)
      : baseCity.climate.dry_season_vc_harmonic_m2_s;

  // Global aggregate uses real 112-country non-microstate averages from model_artifacts.json
  // across world urban MSW scale (~2.24 Gt/yr), independent of Vientiane's 40% collection / 9.7% recycle routing.
  const globalScale = isVientiane ? 1 : 5258.7;
  const defaultCapTons = baseCity.landfill_remaining_capacity_tons ?? 1_050_000;
  const chosenCapTons = isVientiane
    ? clamp(params.initialCapacityKt, 10, 50_000) * 1000
    : defaultCapTons * globalScale * 2.4;
  const mswTonsDay = isVientiane
    ? clamp(params.mswTonsPerDay, 10, 50_000)
    : vteBaseCity.msw_tons_per_day * globalScale;
  const areaKm2 = isVientiane
    ? clamp(params.areaKm2, 1, 100_000)
    : vteBaseCity.area_km2 * globalScale;
  const population = isVientiane
    ? Math.round(clamp(params.population, 1000, 50_000_000))
    : vteBaseCity.population * globalScale;

  const globalBaseRouting: TreatmentRouting = {
    ...vteBaseCity.base_routing,
    formal_collection_rate: GLOBAL_BENCHMARK_STATS.collectionRate,
    informal_capture: scaleInformalCapture(GLOBAL_BENCHMARK_STATS.informalScale),
    open_burn_share_of_uncollected: GLOBAL_BENCHMARK_STATS.obShareOfUncollected,
    overflow_burn_share: 0.2,
  };

  const city: CityProfile = {
    ...baseCity,
    preset_id: isVientiane ? baseCity.preset_id : 'global_msw_aggregate',
    name: isVientiane ? baseCity.name : 'Global MSW Aggregate (112-Country Weighted IPCC v2.2.0)',
    msw_tons_per_day: mswTonsDay,
    area_km2: areaKm2,
    population,
    growth_rate:
      presetId === 'custom'
        ? clamp(params.annualGrowthPct, 0.1, 10) / 100
        : isVientiane
        ? baseCity.growth_rate
        : GLOBAL_BENCHMARK_STATS.growthRate,
    // The custom UI label is "Annual Pop + MSW Growth" (combined). Keep per-capita
    // growth at 0 so dynamics.ts does not multiply population growth twice.
    per_capita_growth: presetId === 'custom' ? 0 : baseCity.per_capita_growth,
    landfill_remaining_capacity_tons: chosenCapTons,
    base_routing: isVientiane ? baseCity.base_routing : globalBaseRouting,
    climate: {
      ...baseCity.climate,
      wind_speed_ms: wind,
      mixing_height_m: mixH,
      vc_harmonic_m2_s: vcAnnual,
      dry_season_vc_harmonic_m2_s: vcDry,
    },
  };

  if (presetId !== 'custom') {
    const bundleKey = PRESET_TO_BUNDLE_SCENARIO[presetId];
    const frozenScenario = v2Bundle.scenarios[bundleKey];
    if (isVientiane) {
      const prefBaseCap = vteBaseCity.landfill_remaining_capacity_tons ?? 1_050_000;
      const capScale =
        isDefaultZoneParams && params.vientianeZone === 'prefecture'
          ? 1
          : chosenCapTons / prefBaseCap;
      return {
        city,
        scenario: {
          ...frozenScenario,
          expansion_capacity_tons: frozenScenario.expansion_capacity_tons * capScale,
        },
      };
    }

    // Global calibrated scenarios evolve from the 112-country global baseline (never from Vientiane's 40% routing)
    const expFractionMap: Record<Exclude<PresetId, 'custom'>, number> = {
      bau: 0,
      moderate: 0.45,
      pwmp_lfg: 0.45,
      circular: 0.45,
      max_diversion: 0.85,
    };
    const globalTargets: Record<Exclude<PresetId, 'custom'>, TreatmentRouting> = {
      bau: globalBaseRouting,
      moderate: {
        ...globalBaseRouting,
        formal_collection_rate: Math.max(0.84, GLOBAL_BENCHMARK_STATS.collectionRate),
      },
      pwmp_lfg: {
        ...globalBaseRouting,
        formal_collection_rate: Math.max(0.84, GLOBAL_BENCHMARK_STATS.collectionRate),
        open_burn_share_of_uncollected: GLOBAL_BENCHMARK_STATS.obShareOfUncollected * 0.75,
      },
      circular: {
        ...globalBaseRouting,
        formal_collection_rate: Math.max(0.9, GLOBAL_BENCHMARK_STATS.collectionRate),
        informal_capture: scaleInformalCapture(GLOBAL_BENCHMARK_STATS.informalScale * 1.15),
        compost_share_of_collected_bio: 0.25,
        ad_share_of_collected_bio: 0.15,
        open_burn_share_of_uncollected: 0.12,
      },
      max_diversion: {
        ...globalBaseRouting,
        formal_collection_rate: 0.94,
        informal_capture: scaleInformalCapture(GLOBAL_BENCHMARK_STATS.informalScale * 1.25),
        compost_share_of_collected_bio: 0.35,
        ad_share_of_collected_bio: 0.2,
        wte_share_of_collected_residual: 0.25,
        open_burn_share_of_uncollected: 0.08,
      },
    };
    const lfgMap: Record<Exclude<PresetId, 'custom'>, number> = {
      bau: 0,
      moderate: 0,
      pwmp_lfg: 0.5,
      circular: 0.55,
      max_diversion: 0.65,
    };
    return {
      city,
      scenario: {
        ...frozenScenario,
        growth_rate: GLOBAL_BENCHMARK_STATS.growthRate,
        target_routing: globalTargets[presetId],
        expansion_capacity_tons: chosenCapTons * expFractionMap[presetId],
        target_lfg_capture_efficiency: lfgMap[presetId],
      },
    };
  }

  const expansionFrac = clamp(params.km32ExpansionPct, 0, 250) / 100;
  const expansionTons = expansionFrac * chosenCapTons;
  const lfgEff = clamp(params.lfgCapturePct, 0, 90) / 100;
  // Valid keys in OX_DEFAULTS (engine/v2/config.ts): 'managed_covered' | 'unmanaged'
  const oxKey = params.methaneOxidationPct >= 8 ? 'managed_covered' : 'unmanaged';

  const baseTarget = buildRoutingFromParams(params);
  const scenario: PolicyScenario = {
    ...bauRefScenario,
    scenario_id: 'custom',
    label: 'Custom Policy Lab',
    target_routing: baseTarget,
    ramp_years: 5,
    ramp_mode: 's_curve',
    growth_rate: clamp(params.annualGrowthPct, 0.1, 10) / 100,
    // Combined "Annual Pop + MSW Growth" already includes per-capita growth.
    per_capita_growth: 0,
    capacity_expansion_year: expansionTons > 0 ? 2 : null,
    expansion_capacity_tons: expansionTons,
    expansion_mcf_key: expansionTons > 0 ? 'managed_anaerobic' : null,
    expansion_ox_key: oxKey,
    target_lfg_capture_efficiency: lfgEff,
    lfg_ramp_years: 3,
    legacy_capping_lfg_efficiency: lfgEff * 0.4,
    legacy_capping_ox_key: oxKey,
    legacy_closure_policy: 'fill_legacy_first',
  };

  return { city, scenario };
}

export function evaluateGuardrails(
  params: SimulationParams,
  series: YearlySimulationPoint[],
  scope: ScopeId,
): GuardrailWarning[] {
  const warnings: GuardrailWarning[] = [];
  const endPoint = series[series.length - 1];
  const breachPoint = series.find((p) => p.km32FillPct >= 100);

  if (breachPoint) {
    warnings.push({
      id: 'km32-capacity-breach',
      severity: 'critical',
      code: 'CAPACITY_BREACH',
      title:
        scope === 'vientiane'
          ? `KM32 Landfill reaches 100% capacity in ${breachPoint.year}`
          : `Engineered landfill capacity horizon breached in ${breachPoint.year}`,
      detail: `Cumulative disposal reaches ${breachPoint.km32FillPct.toFixed(0)}% by ${breachPoint.year}. Expand engineered cells or increase organic/material diversion.`,
    });
  } else if (endPoint && endPoint.km32FillPct >= 85) {
    warnings.push({
      id: 'km32-capacity-near',
      severity: 'warning',
      code: 'CAPACITY_NEAR',
      title: `Landfill capacity utilization hits ${endPoint.km32FillPct.toFixed(0)}% by ${endPoint.year}`,
      detail: `Remaining buffer drops to ${endPoint.km32RemainingYears.toFixed(1)} years at ${endPoint.year} disposal rates.`,
    });
  }

  if (params.recyclingRatePct + params.compostingRatePct > params.collectionRatePct) {
    warnings.push({
      id: 'diversion-exceeds-collection',
      severity: 'warning',
      code: 'MASS_CONSTRAINT',
      title: 'Target diversion approaches formal collection coverage',
      detail: `Combined recycling + composting (${params.recyclingRatePct + params.compostingRatePct}%) relies on informal recovery alongside ${params.collectionRatePct}% formal collection.`,
    });
  }

  if (
    endPoint &&
    endPoint.landfillMcfActive > 0.85 &&
    endPoint.lfgCaptureActivePct < 25 &&
    endPoint.ghgTotal > endPoint.bauGhgTotal
  ) {
    warnings.push({
      id: 'mcf-trap-warning',
      severity: 'warning',
      code: 'MCF_TRAP',
      title: 'MCF Trap risk: sanitary expansion with <25% LFG capture',
      detail:
        'Deep anaerobic cells (MCF = 1.0) generate more CH4 than shallow open dumps unless gas capture is active.',
    });
  }

  if (
    endPoint &&
    endPoint.airQuality.dryPeakDeltaPm25UgM3 !== null &&
    (endPoint.airQuality.dryPeakDeltaPm25UgM3 >= 1.0 ||
      endPoint.airQuality.dryPeakStagnationRisk === 'high')
  ) {
    const dryPeak = endPoint.airQuality.dryPeakDeltaPm25UgM3;
    const annDelta = endPoint.airQuality.screeningDeltaPm25UgM3 ?? 0;
    warnings.push({
      id: 'pm25-stagnation-risk',
      severity: dryPeak >= 1.5 ? 'critical' : dryPeak >= 1.0 ? 'warning' : 'info',
      code: 'AIR_QUALITY_RISK',
      title:
        dryPeak >= 1.0
          ? `Dry-season waste ΔPM₂.₅ reaches +${dryPeak.toFixed(2)} µg/m³`
          : `High basin stagnation risk (VC ${endPoint.airQuality.drySeasonVcM2S.toFixed(0)} m²/s)`,
      detail:
        dryPeak >= 1.0
          ? `Dry-season stagnation (${endPoint.airQuality.dryPeakStagnationRisk}, VC ${endPoint.airQuality.drySeasonVcM2S.toFixed(0)} m²/s) amplifies open-burning PM₂.₅ burden (annual ΔC: +${annDelta.toFixed(2)} µg/m³).`
          : `Dry-season waste ΔPM₂.₅ is contained at +${dryPeak.toFixed(2)} µg/m³ (annual ΔC: +${annDelta.toFixed(2)} µg/m³), though low mixing ventilation keeps Holzworth stagnation risk high.`,
    });
  }

  return warnings;
}

export function runSimulation(
  scope: ScopeId,
  params: SimulationParams,
  presetId: PresetId = 'custom',
  gwpProfile: GwpProfile = 'AR5',
): SimulationRun {
  const model = new WasteDynamicModel(gwpProfile, 100, 'piecewise');
  const bauCityParams: SimulationParams = {
    ...PRESET_ARTIFACTS.bau.params,
    vientianeZone: params.vientianeZone,
    population: params.population,
    areaKm2: params.areaKm2,
    mswTonsPerDay: params.mswTonsPerDay,
    initialCapacityKt: params.initialCapacityKt,
  };
  const { city: bauCity, scenario: bauScen } = buildCityAndScenario(
    scope,
    bauCityParams,
    'bau',
  );
  const bauOut = model.simulate(bauCity, bauScen, 15);

  const { city, scenario } = buildCityAndScenario(scope, params, presetId);
  const out = presetId === 'bau' ? bauOut : model.simulate(city, scenario, 15);

  const isVientiane = scope === 'vientiane';
  const ghgDivisor = isVientiane ? 1_000 : 1_000_000;
  const baseCapTons = city.landfill_remaining_capacity_tons ?? 1_050_000;
  const totalCapTons = baseCapTons + scenario.expansion_capacity_tons;
  const km32CapacityTotalKt = totalCapTons / 1000;

  const precompKey = presetId !== 'custom' ? PRESET_TO_BUNDLE_SCENARIO[presetId] : null;
  const precompData =
    isVientiane && isMatchingDefaultPrefecture(params) && precompKey
      ? v2Bundle.precomputed_vientiane[precompKey]
      : null;

  let cumLandfilledTons = 0;
  let cumOverflowTons = 0;

  const series: YearlySimulationPoint[] = out.trajectory.map((pt, i) => {
    const bauPt = bauOut.trajectory[i] ?? pt;
    const year = SIMULATION_YEARS[i] ?? 2025 + i;

    const recycled = pt.recycled_tons_yr + pt.animal_feed_tons_yr;
    const composted = pt.compost_ad_tons_yr;
    const wte = pt.wte_tons_yr;
    const landfilled = pt.landfilled_tons_yr;
    const openBurned = pt.open_burned_tons_yr;
    const uncollectedDumped = pt.open_dumped_tons_yr + pt.aerobic_scattered_tons_yr;
    const totalMass = Math.max(1, pt.msw_generated_tons_yr);

    const collectedTonnesYr = landfilled + wte + composted + pt.overflow_tons_yr;
    const uncollectedTonnesYr = Math.max(0, totalMass - recycled - collectedTonnesYr);

    const rPct = (recycled / totalMass) * 100;
    const cPct = (composted / totalMass) * 100;
    const wPct = (wte / totalMass) * 100;
    const lPct = (landfilled / totalMass) * 100;
    const bPct = (openBurned / totalMass) * 100;
    const uPct = Math.max(0, 100 - (rPct + cPct + wPct + lPct + bPct));

    const mass: MassBalanceBreakdown = {
      totalTonnesYr: totalMass,
      collectedTonnesYr,
      uncollectedTonnesYr,
      recycledTonnesYr: recycled,
      compostedTonnesYr: composted,
      wteTonnesYr: wte,
      landfilledTonnesYr: landfilled,
      landfilledLegacyTonnesYr: pt.landfilled_legacy_tons_yr,
      landfilledSanitaryTonnesYr: pt.landfilled_sanitary_tons_yr,
      overflowTonnesYr: pt.overflow_tons_yr,
      openBurnedTonnesYr: openBurned,
      uncollectedDumpedTonnesYr: uncollectedDumped,
      recycledPct: rPct,
      compostedPct: cPct,
      wtePct: wPct,
      landfilledPct: lPct,
      openBurnedPct: bPct,
      uncollectedDumpedPct: uPct,
      closureSumPct: rPct + cPct + wPct + lPct + bPct + uPct,
    };

    const ghgTotal = pt.total_ghg_t_co2e / ghgDivisor;
    const bauGhgTotal = bauPt.total_ghg_t_co2e / ghgDivisor;
    const ghgLandfillLegacy = pt.ghg_4a_landfill_legacy_t_co2e / ghgDivisor;
    const ghgLandfillSanitary = pt.ghg_4a_landfill_sanitary_t_co2e / ghgDivisor;
    const ghgOpenDump = pt.ghg_4a_open_dump_t_co2e / ghgDivisor;
    const ghgMethaneLandfill = ghgLandfillLegacy + ghgLandfillSanitary + ghgOpenDump;
    const ghgBioTreatment = pt.ghg_4b_bio_t_co2e / ghgDivisor;
    const ghgOpenBurning = pt.ghg_4c_open_burn_t_co2e / ghgDivisor;
    const ghgWteEnergy = pt.ghg_wte_energy_t_co2e / ghgDivisor;
    const memoBiogenicCo2 = pt.memo_biogenic_co2_t / ghgDivisor;

    // Real 150-path Monte Carlo 95% PI from v2_model_bundle.json
    let ghgPiLow: number;
    let ghgPiHigh: number;
    if (precompData && precompData.stochastic.annual_ghg_density_p05[i] !== undefined) {
      const p05Dens = precompData.stochastic.annual_ghg_density_p05[i];
      const p95Dens = precompData.stochastic.annual_ghg_density_p95[i];
      const ar5DensTotal =
        (precompData.trajectory[i]?.ghg_density_t_km2_yr ?? pt.ghg_density_t_km2_yr) *
        city.area_km2;
      const gwpScale =
        gwpProfile === 'AR6' ? pt.total_ghg_t_co2e / Math.max(1e-9, ar5DensTotal) : 1;
      ghgPiLow = Math.max(0, ((p05Dens * city.area_km2) / ghgDivisor) * gwpScale);
      ghgPiHigh = ((p95Dens * city.area_km2) / ghgDivisor) * gwpScale;
    } else {
      const bauTrajDens = Math.max(
        1e-9,
        bauPrecomputed.trajectory[i]?.ghg_density_t_km2_yr ?? 1,
      );
      const lowRatio =
        (bauPrecomputed.stochastic.annual_ghg_density_p05[i] ?? bauTrajDens * 0.8) / bauTrajDens;
      const highRatio =
        (bauPrecomputed.stochastic.annual_ghg_density_p95[i] ?? bauTrajDens * 1.2) / bauTrajDens;
      ghgPiLow = Math.max(0, ghgTotal * lowRatio);
      ghgPiHigh = ghgTotal * highRatio;
    }

    cumLandfilledTons += pt.landfilled_tons_yr;
    cumOverflowTons += pt.overflow_tons_yr;
    const activeHorizonCap =
      scenario.capacity_expansion_year !== null && i >= scenario.capacity_expansion_year
        ? totalCapTons
        : baseCapTons;
    const remTons = pt.remaining_capacity_tons ?? Math.max(0, activeHorizonCap - cumLandfilledTons);
    const filledTons = Math.max(0, activeHorizonCap - remTons);
    const rawFillPct =
      activeHorizonCap > 0
        ? ((filledTons + cumOverflowTons) / activeHorizonCap) * 100
        : 0;
    const km32FillPct = Math.min(250, rawFillPct);
    const km32RemainingYears =
      remTons <= 1 ? 0 : pt.landfilled_tons_yr > 1 ? remTons / pt.landfilled_tons_yr : 99;

    const landfillCapacity: LandfillCapacitySnapshot = {
      activeCapacityKt: activeHorizonCap / 1000,
      remainingCapacityKt: remTons / 1000,
      legacyRemainingKt: (pt.legacy_remaining_capacity_tons ?? 0) / 1000,
      sanitaryRemainingKt: (pt.sanitary_remaining_capacity_tons ?? 0) / 1000,
      annualOverflowKt: pt.overflow_tons_yr / 1000,
      cumulativeOverflowKt: cumOverflowTons / 1000,
    };

    // Real v2.2.0 Air Quality (Open Burning + WtE stack, DRY-basis PM10, CO, Black Carbon)
    const pm25WteKg = pt.wte_tons_yr * WTE_PM25_KG_PER_TON;
    const pm25TotalLoadingKg = pt.pm25_loading_kg_km2_yr * city.area_km2;
    const pm25OpenBurningKg = Math.max(0, pm25TotalLoadingKg - pm25WteKg);
    const dryBurnedTons = pm25OpenBurningKg / AIR_OPEN_BURN_EF_KG_PER_TON.pm25;
    const pm10OpenBurningTonnesYr = (dryBurnedTons * AIR_OPEN_BURN_EF_KG_PER_TON.pm10) / 1000;
    const coOpenBurningTonnesYr = (dryBurnedTons * AIR_OPEN_BURN_EF_KG_PER_TON.co) / 1000;
    const blackCarbonTonnesYr = (dryBurnedTons * AIR_OPEN_BURN_EF_KG_PER_TON.bc) / 1000;

    let screeningDeltaPm25UgM3: number | null = null;
    let screeningLowUgM3: number | null = null;
    let screeningHighUgM3: number | null = null;
    let dryPeakDeltaPm25UgM3: number | null = null;
    let dryPeakLowUgM3: number | null = null;
    let dryPeakHighUgM3: number | null = null;

    if (isVientiane) {
      screeningDeltaPm25UgM3 = pt.pm25_box_delta_c_ug_m3;
      dryPeakDeltaPm25UgM3 = pt.pm25_box_dry_peak_delta_c_ug_m3;

      const wteKm2 = pm25WteKg / city.area_km2;
      const obLowKm2 = Math.max(0, pt.pm25_loading_ef_low_kg_km2_yr - wteKm2);
      const obHighKm2 = Math.max(0, pt.pm25_loading_ef_high_kg_km2_yr - wteKm2);

      screeningLowUgM3 = computeBoxModelPm25Increment(
        pt.pm25_loading_ef_low_kg_km2_yr,
        city.area_km2,
        city.climate.vc_harmonic_m2_s,
      ).delta_c_ug_m3;
      screeningHighUgM3 = computeBoxModelPm25Increment(
        pt.pm25_loading_ef_high_kg_km2_yr,
        city.area_km2,
        city.climate.vc_harmonic_m2_s,
      ).delta_c_ug_m3;

      dryPeakLowUgM3 = computeDrySeasonPeakBoxPm25(
        obLowKm2,
        city.area_km2,
        city.climate,
        wteKm2,
      ).delta_c_ug_m3;
      dryPeakHighUgM3 = computeDrySeasonPeakBoxPm25(
        obHighKm2,
        city.area_km2,
        city.climate,
        wteKm2,
      ).delta_c_ug_m3;
    }

    const drySeasonVcM2S =
      city.climate.dry_season_vc_harmonic_m2_s ?? city.climate.vc_harmonic_m2_s * 0.6;

    const airQuality: AirQualitySnapshot = {
      pm25OpenBurningTonnesYr: pm25OpenBurningKg / 1000,
      pm25WteTonnesYr: pm25WteKg / 1000,
      pm25TotalLoadingTonnesYr: pm25TotalLoadingKg / 1000,
      pm10OpenBurningTonnesYr,
      coOpenBurningTonnesYr,
      blackCarbonTonnesYr,
      pm25LoadingKgKm2Yr: pt.pm25_loading_kg_km2_yr,
      pm25LoadingLowKgKm2Yr: pt.pm25_loading_ef_low_kg_km2_yr,
      pm25LoadingHighKgKm2Yr: pt.pm25_loading_ef_high_kg_km2_yr,
      screeningDeltaPm25UgM3,
      screeningLowUgM3,
      screeningHighUgM3,
      dryPeakDeltaPm25UgM3,
      dryPeakLowUgM3,
      dryPeakHighUgM3,
      stagnationRisk: pt.stagnation_risk,
      dryPeakStagnationRisk: pt.dry_peak_stagnation_risk,
      ventilationCoeffM2S: city.climate.vc_harmonic_m2_s,
      drySeasonVcM2S,
    };

    return {
      year,
      stepIndex: i,
      mass,
      ghgTotal,
      ghgLandfillLegacy,
      ghgLandfillSanitary,
      ghgOpenDump,
      ghgMethaneLandfill,
      ghgBioTreatment,
      ghgOpenBurning,
      ghgWteEnergy,
      memoBiogenicCo2,
      lfgCaptureActivePct: pt.lfg_capture_active * 100,
      landfillMcfActive: pt.landfill_mcf_active,
      ghgPiLow,
      ghgPiHigh,
      bauGhgTotal,
      ghgAbatementVsBau: bauGhgTotal - ghgTotal,
      cumulativeLandfilledKt: filledTons / 1000,
      km32CapacityTotalKt,
      km32FillPct,
      km32RemainingYears: Math.min(99, km32RemainingYears),
      landfillCapacity,
      airQuality,
    };
  });

  const cumulativeAbatement2025To2040 =
    (bauOut.cumulative_ghg_t_co2e - out.cumulative_ghg_t_co2e) / ghgDivisor;
  const km32BreachYear =
    out.first_overflow_year !== null ? 2025 + out.first_overflow_year : null;

  let peakGhgYear = series[0]?.year ?? 2025;
  let peakGhgValue = series[0]?.ghgTotal ?? 0;
  for (const pt of series) {
    if (pt.ghgTotal > peakGhgValue) {
      peakGhgValue = pt.ghgTotal;
      peakGhgYear = pt.year;
    }
  }

  return {
    scope,
    presetId,
    unitGhg: isVientiane ? 'kt CO2e/yr' : 'Mt CO2e/yr',
    unitMass: isVientiane ? 'kt/yr' : 'Mt/yr',
    massDivisor: isVientiane ? 1_000 : 1_000_000,
    params,
    series,
    cumulativeAbatement2025To2040,
    km32BreachYear,
    peakGhgYear,
    peakGhgValue,
    warnings: evaluateGuardrails(params, series, scope),
  };
}

export function isValidNumeric(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function safeMean(values: Array<number | null | undefined>): {
  mean: number | null;
  validCount: number;
  missingCount: number;
} {
  let sum = 0;
  let validCount = 0;
  let missingCount = 0;
  for (const v of values) {
    if (isValidNumeric(v)) {
      sum += v;
      validCount++;
    } else {
      missingCount++;
    }
  }
  return {
    mean: validCount > 0 ? sum / validCount : null,
    validCount,
    missingCount,
  };
}

export function formatMetricOrNA(
  value: number | null | undefined,
  decimals = 1,
  suffix = '',
): string {
  if (!isValidNumeric(value)) return 'N/A';
  return `${value.toFixed(decimals)}${suffix}`;
}

export function simulationToCsv(run: SimulationRun, gwpProfile: GwpProfile = 'AR5'): string {
  const boundary = describeBoundary({ scope: run.scope, params: run.params }, 'en');
  const boundaryNote = `# Boundary: Area="${boundary.areaFull}" | Facility="${boundary.facilityFull}" | area_km2=${run.params.areaKm2} | pop=${run.params.population} | msw_t_d=${run.params.mswTonsPerDay} | init_cap_kt=${run.params.initialCapacityKt}`;
  const gwpNote =
    gwpProfile === 'AR6'
      ? '# GWP100 Profile: AR6 Oct 2025 Errata (CH4_bio=25.3, CH4_fossil=28.1, N2O=267)'
      : '# GWP100 Profile: AR5 (CH4=28, N2O=265)';
  const headers = [
    'year',
    'scope',
    'preset',
    'gwp_profile',
    `total_msw_${run.unitMass.replace('/', '_per_')}`,
    'recycled_pct',
    'composted_pct',
    'wte_pct',
    'landfilled_pct',
    'open_burned_pct',
    'uncollected_dumped_pct',
    `net_ghg_${run.unitGhg.replace(/\s+/g, '_')}`,
    'ghg_pi90_p05_low',
    'ghg_pi90_p95_high',
    'bau_ghg',
    'abatement_vs_bau',
    'remaining_capacity_kt',
    'overflow_kt',
    'km32_fill_pct',
    'pm25_loading_tonnes_yr',
    'pm10_open_burn_tonnes_yr',
    'co_open_burn_tonnes_yr',
    'pm25_box_annual_delta_ug_m3',
    'pm25_box_dry_peak_delta_ug_m3',
  ];

  const rows = run.series.map((p) => [
    p.year,
    run.scope,
    run.presetId,
    gwpProfile,
    (p.mass.totalTonnesYr / run.massDivisor).toFixed(2),
    p.mass.recycledPct.toFixed(2),
    p.mass.compostedPct.toFixed(2),
    p.mass.wtePct.toFixed(2),
    p.mass.landfilledPct.toFixed(2),
    p.mass.openBurnedPct.toFixed(2),
    p.mass.uncollectedDumpedPct.toFixed(2),
    p.ghgTotal.toFixed(2),
    p.ghgPiLow.toFixed(2),
    p.ghgPiHigh.toFixed(2),
    p.bauGhgTotal.toFixed(2),
    p.ghgAbatementVsBau.toFixed(2),
    p.landfillCapacity.remainingCapacityKt.toFixed(1),
    p.landfillCapacity.annualOverflowKt.toFixed(1),
    p.km32FillPct.toFixed(2),
    p.airQuality.pm25TotalLoadingTonnesYr.toFixed(2),
    p.airQuality.pm10OpenBurningTonnesYr.toFixed(2),
    p.airQuality.coOpenBurningTonnesYr.toFixed(2),
    p.airQuality.screeningDeltaPm25UgM3 !== null
      ? p.airQuality.screeningDeltaPm25UgM3.toFixed(4)
      : 'N/A',
    p.airQuality.dryPeakDeltaPm25UgM3 !== null
      ? p.airQuality.dryPeakDeltaPm25UgM3.toFixed(4)
      : 'N/A',
  ]);

  return [boundaryNote, gwpNote, headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
}
