import {
  computeBoxModelPm25Increment,
  computeDrySeasonPeakBoxPm25,
  getDecayRates,
} from "./climate.ts";
import {
  AIR_OPEN_BURN_EF_KG_PER_TON,
  BIO_TREATMENT_EF,
  BIODEGRADABLE_POOLS,
  C_TO_CH4,
  C_TO_CO2,
  F_CH4,
  FRACTION_ORDER,
  GWP_PROFILES,
  MCF_DEFAULTS,
  OX_DEFAULTS,
  PM25_OPEN_BURN_EF_RANGE_KG_PER_TON,
  THERMAL_EF,
  WASTE_FRACTIONS,
  WTE_PM25_KG_PER_TON,
  roundDigits,
} from "./config.ts";
import { allocateWasteMass, validateComposition } from "./massBalance.ts";
import type {
  BiodegradablePool,
  CityProfile,
  GwpProfile,
  MassAllocation,
  MultiDenominatorProfile,
  PolicyScenario,
  RampMode,
  SimulationOutput,
  SpinUpMode,
  TrajectoryPoint,
  TreatmentRouting,
} from "./types.ts";

function interpAlpha(t: number, rampYears: number, mode: RampMode): number {
  if (rampYears <= 0) return t > 0 ? 1.0 : 0.0;
  if (t <= 0) return 0.0;
  if (t >= rampYears) return 1.0;
  const x = t / rampYears;
  if (mode === "linear") return x;
  const kSteep = 6.0;
  const s0 = 1.0 / (1.0 + Math.exp(0.5 * kSteep));
  const s1 = 1.0 / (1.0 + Math.exp(-0.5 * kSteep));
  const st = 1.0 / (1.0 + Math.exp(-kSteep * (x - 0.5)));
  return Math.min(Math.max((st - s0) / (s1 - s0), 0.0), 1.0);
}

function effectiveRemainingCapacity(
  expandedApplied: boolean,
  closurePolicy: "fill_legacy_first" | "close_on_expansion",
  legacyClosed: boolean,
  legacyRemCap: number | null,
  sanitaryRemCap: number | null,
): number | null {
  if (!expandedApplied) {
    return legacyRemCap;
  }
  if (closurePolicy === "close_on_expansion" || legacyClosed) {
    return sanitaryRemCap;
  }
  if (legacyRemCap === null || sanitaryRemCap === null) {
    return null;
  }
  return legacyRemCap + sanitaryRemCap;
}

function lerp(a: number, b: number, alpha: number): number {
  return a + alpha * (b - a);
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

export class WasteDynamicModel {
  readonly gwpProfile: GwpProfile;
  readonly gwp: { ch4_biogenic: number; ch4_fossil: number; n2o: number };
  readonly spinUpYears: number;
  readonly spinUpMode: SpinUpMode;

  constructor(
    gwpProfile: GwpProfile = "AR5",
    spinUpYears = 100,
    spinUpMode: SpinUpMode = "piecewise",
  ) {
    this.gwpProfile = gwpProfile;
    this.gwp = GWP_PROFILES[gwpProfile];
    this.spinUpYears = spinUpYears;
    this.spinUpMode = spinUpMode;
  }

  private historicalMswSeries(baseMswYr: number, histGrowthRate: number): Map<number, number> {
    const series = new Map<number, number>();
    if (this.spinUpYears <= 0) return series;
    if (this.spinUpMode === "constant") {
      for (let u = -this.spinUpYears; u < 0; u++) {
        series.set(u, baseMswYr * Math.pow(1.0 + histGrowthRate, u));
      }
      return series;
    }
    let cur = baseMswYr;
    for (let u = -1; u >= -this.spinUpYears; u--) {
      let gU: number;
      if (u <= -55) gU = 0.015;
      else if (u <= -25) gU = Math.min(Math.max(histGrowthRate, 0.005), 0.030);
      else gU = Math.max(histGrowthRate, 0.0);
      cur = cur / (1.0 + gU);
      series.set(u, cur);
    }
    return series;
  }

  private computeInstantaneousFluxes(alloc: MassAllocation) {
    const ch44b =
      alloc.total_composted_tons * BIO_TREATMENT_EF.compost_ch4_t_per_t_wet +
      alloc.total_ad_tons * BIO_TREATMENT_EF.ad_ch4_t_per_t_wet;
    const n2o4b =
      alloc.total_composted_tons * BIO_TREATMENT_EF.compost_n2o_t_per_t_wet +
      alloc.total_ad_tons * BIO_TREATMENT_EF.ad_n2o_t_per_t_wet;

    let dryBurnedTons = 0.0;
    let cTotalOb = 0.0;
    let cFossilOb = 0.0;
    let mCombOb = 0.0;
    let cTotalWte = 0.0;
    let cFossilWte = 0.0;
    let mCombWte = 0.0;
    const ofBurn = THERMAL_EF.open_burn_of;
    const ofWte = THERMAL_EF.wte_of;

    for (const f of FRACTION_ORDER) {
      const wf = WASTE_FRACTIONS[f];
      const mb = alloc.open_burned[f];
      const mw = alloc.wte_incinerated[f];
      dryBurnedTons += mb * wf.dm;
      if (wf.cf > 0.0) {
        mCombOb += mb;
        const cObF = mb * wf.dm * wf.cf;
        cTotalOb += cObF;
        cFossilOb += cObF * wf.fcf;

        mCombWte += mw;
        const cWteF = mw * wf.dm * wf.cf;
        cTotalWte += cWteF;
        cFossilWte += cWteF * wf.fcf;
      }
    }

    const ch4ObTotal = mCombOb * THERMAL_EF.open_burn_ch4_t_per_t_wet;
    const fFossilOb = cTotalOb > 0.0 ? cFossilOb / cTotalOb : 0.0;
    const ch4ObFossil = ch4ObTotal * fFossilOb;
    const ch4ObBiogenic = ch4ObTotal * (1.0 - fFossilOb);

    const ch4WteTotal = mCombWte * THERMAL_EF.wte_ch4_t_per_t_wet;
    const fFossilWte = cTotalWte > 0.0 ? cFossilWte / cTotalWte : 0.0;
    const ch4WteFossil = ch4WteTotal * fFossilWte;
    const ch4WteBiogenic = ch4WteTotal * (1.0 - fFossilWte);

    const ch4ToC = 12.0 / 16.0;
    const fossilCo2Ob = Math.max(cFossilOb * ofBurn - ch4ObFossil * ch4ToC, 0.0) * C_TO_CO2;
    const fossilCo2Wte = Math.max(cFossilWte * ofWte - ch4WteFossil * ch4ToC, 0.0) * C_TO_CO2;

    const cBioOb = Math.max(cTotalOb - cFossilOb, 0.0);
    const cBioWte = Math.max(cTotalWte - cFossilWte, 0.0);
    const memoBiogenicCo2 =
      (Math.max(cBioOb * ofBurn - ch4ObBiogenic * ch4ToC, 0.0) +
        Math.max(cBioWte * ofWte - ch4WteBiogenic * ch4ToC, 0.0)) *
      C_TO_CO2;

    const n2oOb = dryBurnedTons * THERMAL_EF.open_burn_n2o_t_per_t_dry;
    const n2oWte = alloc.total_wte_tons * THERMAL_EF.wte_n2o_t_per_t_wet;

    const ghg4cOpenBurn =
      fossilCo2Ob +
      ch4ObFossil * this.gwp.ch4_fossil +
      ch4ObBiogenic * this.gwp.ch4_biogenic +
      n2oOb * this.gwp.n2o;
    const ghgWteEnergy =
      fossilCo2Wte +
      ch4WteFossil * this.gwp.ch4_fossil +
      ch4WteBiogenic * this.gwp.ch4_biogenic +
      n2oWte * this.gwp.n2o;

    const pm25ObKg = dryBurnedTons * AIR_OPEN_BURN_EF_KG_PER_TON.pm25;
    const pm25WteKg = alloc.total_wte_tons * WTE_PM25_KG_PER_TON;

    return {
      ghg_4b_co2e_t: ch44b * this.gwp.ch4_biogenic + n2o4b * this.gwp.n2o,
      ghg_4c_open_burn_co2e_t: ghg4cOpenBurn,
      ghg_wte_energy_co2e_t: ghgWteEnergy,
      ghg_4c_co2e_t: ghg4cOpenBurn + ghgWteEnergy,
      memo_biogenic_co2_t: memoBiogenicCo2,
      pm25_kg: pm25ObKg + pm25WteKg,
      pm25_ob_kg: pm25ObKg,
      pm25_wte_kg: pm25WteKg,
    };
  }

  simulate(city: CityProfile, scenario: PolicyScenario, years = 15): SimulationOutput {
    const closurePolicy = scenario.legacy_closure_policy ?? "fill_legacy_first";
    if (!Number.isFinite(scenario.expansion_capacity_tons) || scenario.expansion_capacity_tons < 0.0) {
      throw new Error(`Invalid expansion_capacity_tons: ${scenario.expansion_capacity_tons}`);
    }
    const kRates = getDecayRates(city.climate);
    const keep = {} as Record<BiodegradablePool, number>;
    const decompFrac = {} as Record<BiodegradablePool, number>;
    const ddocLfLegacy = {} as Record<BiodegradablePool, number>;
    const ddocLfSanitary = {} as Record<BiodegradablePool, number>;
    const ddocOd = {} as Record<BiodegradablePool, number>;
    for (const p of BIODEGRADABLE_POOLS) {
      keep[p] = Math.exp(-kRates[p]);
      decompFrac[p] = 1.0 - keep[p];
      ddocLfLegacy[p] = 0.0;
      ddocLfSanitary[p] = 0.0;
      ddocOd[p] = 0.0;
    }

    const mcfLfBase = MCF_DEFAULTS[city.landfill_mcf_key];
    const mcfOd = MCF_DEFAULTS[city.open_dump_mcf_key];
    const oxLfBase = OX_DEFAULTS[city.landfill_ox_key];
    const mcfSanitary =
      scenario.expansion_mcf_key !== null ? MCF_DEFAULTS[scenario.expansion_mcf_key] : mcfLfBase;

    const baseMswYr = city.msw_tons_per_day * 365.0;
    const comp = validateComposition(city.composition);

    const histMsw = this.historicalMswSeries(baseMswYr, city.hist_growth_rate);
    for (let u = -this.spinUpYears; u < 0; u++) {
      const mU = histMsw.get(u) ?? baseMswYr;
      const allocU = allocateWasteMass(mU, comp, city.base_routing, null);
      for (const p of BIODEGRADABLE_POOLS) {
        const wf = WASTE_FRACTIONS[p];
        ddocLfLegacy[p] = ddocLfLegacy[p] * keep[p] + allocU.landfilled[p] * wf.doc_wet * wf.doc_f * mcfLfBase;
        ddocOd[p] = ddocOd[p] * keep[p] + allocU.open_dumped[p] * wf.doc_wet * wf.doc_f * mcfOd;
      }
    }

    const g = scenario.growth_rate === null ? city.growth_rate : scenario.growth_rate;
    const c = scenario.per_capita_growth === null ? city.per_capita_growth : scenario.per_capita_growth;

    let legacyRemCap: number | null = city.landfill_remaining_capacity_tons;
    let sanitaryRemCap: number | null = null;
    let expandedApplied = false;
    let legacyClosed = false;
    let legacyClosedYear: number | null = null;
    let firstOverflowYear: number | null = null;
    let mCur = baseMswYr;

    const baseObEf = PM25_OPEN_BURN_EF_RANGE_KG_PER_TON.base_wiedinmyer;
    const efLowRatio = PM25_OPEN_BURN_EF_RANGE_KG_PER_TON.low_flaming / baseObEf;
    const efHighRatio = PM25_OPEN_BURN_EF_RANGE_KG_PER_TON.high_smoldering_damp / baseObEf;

    const traj: TrajectoryPoint[] = [];
    let cumGhg = 0.0;
    let cumS1 = 0.0;
    let cumS3 = 0.0;
    let cumPm25T = 0.0;
    let cumOv = 0.0;

    for (let t = 0; t <= years; t++) {
      if (t > 0) {
        mCur = mCur * (1.0 + g) * (1.0 + c);
      }

      if (
        !expandedApplied &&
        scenario.capacity_expansion_year !== null &&
        t >= scenario.capacity_expansion_year
      ) {
        expandedApplied = true;
        if (closurePolicy === "close_on_expansion") {
          legacyRemCap = 0.0;
          legacyClosed = true;
          legacyClosedYear = t;
          sanitaryRemCap = scenario.expansion_capacity_tons;
        } else if (scenario.expansion_capacity_tons > 0.0 || legacyRemCap !== null) {
          sanitaryRemCap = scenario.expansion_capacity_tons;
        }
      }

      if (
        expandedApplied &&
        !legacyClosed &&
        legacyRemCap !== null &&
        legacyRemCap <= 1e-6
      ) {
        legacyClosed = true;
        legacyClosedYear = t;
      }

      const startLfg = scenario.capacity_expansion_year ?? 0;
      let lfgSanitaryCur: number;
      if (scenario.target_lfg_capture_efficiency > city.base_lfg_capture_efficiency && t >= startLfg) {
        const aSan = interpAlpha(t - startLfg, scenario.lfg_ramp_years, "linear");
        lfgSanitaryCur = lerp(city.base_lfg_capture_efficiency, scenario.target_lfg_capture_efficiency, aSan);
      } else {
        lfgSanitaryCur = city.base_lfg_capture_efficiency;
      }

      let lfgLegacyCur: number;
      let oxLegacyCur: number;
      if (scenario.capacity_expansion_year === null) {
        lfgLegacyCur = lfgSanitaryCur;
        oxLegacyCur = scenario.expansion_ox_key !== null ? OX_DEFAULTS[scenario.expansion_ox_key] : oxLfBase;
      } else {
        if (
          legacyClosed &&
          legacyClosedYear !== null &&
          scenario.legacy_capping_lfg_efficiency > city.base_lfg_capture_efficiency &&
          t >= legacyClosedYear
        ) {
          const aLeg = interpAlpha(t - legacyClosedYear, scenario.lfg_ramp_years, "linear");
          lfgLegacyCur = lerp(city.base_lfg_capture_efficiency, scenario.legacy_capping_lfg_efficiency, aLeg);
        } else {
          lfgLegacyCur = city.base_lfg_capture_efficiency;
        }
        oxLegacyCur =
          legacyClosed && scenario.legacy_capping_ox_key !== null
            ? OX_DEFAULTS[scenario.legacy_capping_ox_key]
            : oxLfBase;
      }

      const oxSanitaryCur =
        expandedApplied && scenario.expansion_ox_key !== null
          ? OX_DEFAULTS[scenario.expansion_ox_key]
          : oxLfBase;

      const alphaPol = interpAlpha(t, scenario.ramp_years, scenario.ramp_mode);
      const curRouting = interpolateRouting(city.base_routing, scenario.target_routing, alphaPol);

      const decompLfLegacy = {} as Record<BiodegradablePool, number>;
      const decompLfSanitary = {} as Record<BiodegradablePool, number>;
      const decompOd = {} as Record<BiodegradablePool, number>;
      for (const p of BIODEGRADABLE_POOLS) {
        decompLfLegacy[p] = ddocLfLegacy[p] * decompFrac[p];
        decompLfSanitary[p] = ddocLfSanitary[p] * decompFrac[p];
        decompOd[p] = ddocOd[p] * decompFrac[p];
      }

      const totalRemCap = effectiveRemainingCapacity(
        expandedApplied,
        closurePolicy,
        legacyClosed,
        legacyRemCap,
        sanitaryRemCap,
      );

      const enforceCapNow = t > 0 || (expandedApplied && scenario.capacity_expansion_year === 0);
      const capForAlloc = enforceCapNow ? totalRemCap : null;
      const alloc = allocateWasteMass(mCur, comp, curRouting, capForAlloc);
      const totalLf = alloc.total_landfilled_tons;
      let landfilledLegacy = 0.0;
      let landfilledSanitary = 0.0;

      if (t === 0 && !enforceCapNow) {
        if (expandedApplied && closurePolicy === "close_on_expansion") {
          landfilledLegacy = 0.0;
          landfilledSanitary = totalLf;
        } else {
          landfilledLegacy = totalLf;
          landfilledSanitary = 0.0;
        }
      } else if (!expandedApplied) {
        landfilledLegacy = totalLf;
        landfilledSanitary = 0.0;
        if (legacyRemCap !== null) {
          legacyRemCap = Math.max(legacyRemCap - landfilledLegacy, 0.0);
        }
      } else if (legacyClosed || (legacyRemCap !== null && legacyRemCap <= 1e-6)) {
        landfilledLegacy = 0.0;
        landfilledSanitary = totalLf;
        if (sanitaryRemCap !== null) {
          sanitaryRemCap = Math.max(sanitaryRemCap - landfilledSanitary, 0.0);
        }
      } else if (legacyRemCap !== null) {
        landfilledLegacy = Math.min(totalLf, legacyRemCap);
        landfilledSanitary = Math.max(totalLf - landfilledLegacy, 0.0);
        legacyRemCap = Math.max(legacyRemCap - landfilledLegacy, 0.0);
        if (sanitaryRemCap !== null) {
          sanitaryRemCap = Math.max(sanitaryRemCap - landfilledSanitary, 0.0);
        }
      } else {
        landfilledLegacy = totalLf;
        landfilledSanitary = 0.0;
      }

      if (enforceCapNow && alloc.landfill_overflow_tons > 1e-6 && firstOverflowYear === null) {
        firstOverflowYear = t;
      }

      const remCap = effectiveRemainingCapacity(
        expandedApplied,
        closurePolicy,
        legacyClosed,
        legacyRemCap,
        sanitaryRemCap,
      );

      let legFrac: number;
      let mcfLfActive: number;
      let lfgActive: number;
      if (totalLf > 1e-9) {
        legFrac = landfilledLegacy / totalLf;
        mcfLfActive = (landfilledLegacy * mcfLfBase + landfilledSanitary * mcfSanitary) / totalLf;
        lfgActive = (landfilledLegacy * lfgLegacyCur + landfilledSanitary * lfgSanitaryCur) / totalLf;
      } else {
        legFrac = expandedApplied && legacyClosed ? 0.0 : 1.0;
        mcfLfActive = expandedApplied && legacyClosed ? mcfSanitary : mcfLfBase;
        lfgActive = expandedApplied && legacyClosed ? lfgSanitaryCur : lfgLegacyCur;
      }
      const sanFrac = 1.0 - legFrac;

      for (const p of BIODEGRADABLE_POOLS) {
        const wf = WASTE_FRACTIONS[p];
        const lfDep = alloc.landfilled[p] * wf.doc_wet * wf.doc_f;
        ddocLfLegacy[p] = ddocLfLegacy[p] * keep[p] + lfDep * legFrac * mcfLfBase;
        ddocLfSanitary[p] = ddocLfSanitary[p] * keep[p] + lfDep * sanFrac * mcfSanitary;
        ddocOd[p] = ddocOd[p] * keep[p] + alloc.open_dumped[p] * wf.doc_wet * wf.doc_f * mcfOd;
      }

      const sumPool = (rec: Record<BiodegradablePool, number>) =>
        BIODEGRADABLE_POOLS.reduce((acc, p) => acc + rec[p], 0);

      const ch4LfLegEmit = Math.max(sumPool(decompLfLegacy) * F_CH4 * C_TO_CH4 * (1.0 - lfgLegacyCur), 0.0) * (1.0 - oxLegacyCur);
      const ch4LfSanEmit = Math.max(sumPool(decompLfSanitary) * F_CH4 * C_TO_CH4 * (1.0 - lfgSanitaryCur), 0.0) * (1.0 - oxSanitaryCur);
      const ch4OdEmit = sumPool(decompOd) * F_CH4 * C_TO_CH4;

      const ghg4aLfLegT = ch4LfLegEmit * this.gwp.ch4_biogenic;
      const ghg4aLfSanT = ch4LfSanEmit * this.gwp.ch4_biogenic;
      const ghg4aLfT = ghg4aLfLegT + ghg4aLfSanT;
      const ghg4aOdT = ch4OdEmit * this.gwp.ch4_biogenic;
      const ghg4aT = ghg4aLfT + ghg4aOdT;

      const inst = this.computeInstantaneousFluxes(alloc);
      const totalGhgT = ghg4aT + inst.ghg_4b_co2e_t + inst.ghg_4c_co2e_t;
      const scope3T = city.landfill_inside_boundary ? 0.0 : ghg4aLfT;
      const scope1T = city.landfill_inside_boundary ? totalGhgT : totalGhgT - scope3T;

      const pm25ObLoadingKm2 = inst.pm25_ob_kg / city.area_km2;
      const pm25WteLoadingKm2 = inst.pm25_wte_kg / city.area_km2;
      const pm25LoadingKm2 = pm25ObLoadingKm2 + pm25WteLoadingKm2;
      const pm25LowKm2 = (inst.pm25_ob_kg * efLowRatio + inst.pm25_wte_kg) / city.area_km2;
      const pm25HighKm2 = (inst.pm25_ob_kg * efHighRatio + inst.pm25_wte_kg) / city.area_km2;

      const box = computeBoxModelPm25Increment(pm25LoadingKm2, city.area_km2, city.climate.vc_harmonic_m2_s);
      const boxDry = computeDrySeasonPeakBoxPm25(
        pm25ObLoadingKm2,
        city.area_km2,
        city.climate,
        pm25WteLoadingKm2,
      );

      if (t > 0) {
        cumGhg += totalGhgT;
        cumS1 += scope1T;
        cumS3 += scope3T;
        cumPm25T += inst.pm25_kg / 1000.0;
        cumOv += alloc.landfill_overflow_tons;
      }

      traj.push({
        year: t,
        msw_generated_tons_yr: roundDigits(mCur, 1),
        waste_density_kg_km2_day: roundDigits((mCur * 1000.0 / 365.0) / city.area_km2, 3),
        landfilled_tons_yr: roundDigits(alloc.total_landfilled_tons, 1),
        landfilled_legacy_tons_yr: roundDigits(landfilledLegacy, 1),
        landfilled_sanitary_tons_yr: roundDigits(landfilledSanitary, 1),
        overflow_tons_yr: roundDigits(alloc.landfill_overflow_tons, 1),
        remaining_capacity_tons: remCap !== null ? roundDigits(remCap, 1) : null,
        legacy_remaining_capacity_tons: legacyRemCap !== null ? roundDigits(legacyRemCap, 1) : null,
        sanitary_remaining_capacity_tons: sanitaryRemCap !== null ? roundDigits(sanitaryRemCap, 1) : null,
        open_burned_tons_yr: roundDigits(alloc.total_open_burned_tons, 1),
        open_dumped_tons_yr: roundDigits(alloc.total_open_dumped_tons, 1),
        recycled_tons_yr: roundDigits(alloc.total_recycled_tons, 1),
        compost_ad_tons_yr: roundDigits(alloc.total_composted_tons + alloc.total_ad_tons, 1),
        animal_feed_tons_yr: roundDigits(alloc.total_animal_feed_tons, 1),
        wte_tons_yr: roundDigits(alloc.total_wte_tons, 1),
        aerobic_scattered_tons_yr: roundDigits(alloc.total_aerobic_scattered_tons, 1),
        landfill_mcf_active: roundDigits(mcfLfActive, 2),
        lfg_capture_active: roundDigits(lfgActive, 3),
        lfg_capture_legacy: roundDigits(lfgLegacyCur, 3),
        lfg_capture_sanitary: roundDigits(lfgSanitaryCur, 3),
        ghg_4a_landfill_legacy_t_co2e: roundDigits(ghg4aLfLegT, 1),
        ghg_4a_landfill_sanitary_t_co2e: roundDigits(ghg4aLfSanT, 1),
        ghg_4a_landfill_t_co2e: roundDigits(ghg4aLfT, 1),
        ghg_4a_open_dump_t_co2e: roundDigits(ghg4aOdT, 1),
        ghg_4b_bio_t_co2e: roundDigits(inst.ghg_4b_co2e_t, 1),
        ghg_4c_open_burn_t_co2e: roundDigits(inst.ghg_4c_open_burn_co2e_t, 1),
        ghg_wte_energy_t_co2e: roundDigits(inst.ghg_wte_energy_co2e_t, 1),
        ghg_4c_thermal_t_co2e: roundDigits(inst.ghg_4c_co2e_t, 1),
        total_ghg_t_co2e: roundDigits(totalGhgT, 1),
        cumulative_ghg_t_co2e: roundDigits(cumGhg, 1),
        ghg_density_t_km2_yr: roundDigits(totalGhgT / city.area_km2, 4),
        scope1_ghg_t_co2e: roundDigits(scope1T, 1),
        scope3_exported_ghg_t_co2e: roundDigits(scope3T, 1),
        memo_biogenic_co2_t: roundDigits(inst.memo_biogenic_co2_t, 1),
        pm25_loading_kg_km2_yr: roundDigits(pm25LoadingKm2, 3),
        pm25_loading_ef_low_kg_km2_yr: roundDigits(pm25LowKm2, 3),
        pm25_loading_ef_high_kg_km2_yr: roundDigits(pm25HighKm2, 3),
        pm25_box_delta_c_ug_m3: box.delta_c_ug_m3,
        stagnation_risk: box.holzworth_stagnation_risk,
        pm25_box_dry_peak_delta_c_ug_m3: boxDry.delta_c_ug_m3,
        dry_peak_stagnation_risk: boxDry.holzworth_stagnation_risk,
      });
    }

    return {
      city,
      scenario_id: scenario.scenario_id,
      gwp_profile: this.gwpProfile,
      trajectory: traj,
      first_overflow_year: firstOverflowYear,
      cumulative_ghg_t_co2e: roundDigits(cumGhg, 1),
      cumulative_scope1_ghg_t_co2e: roundDigits(cumS1, 1),
      cumulative_scope3_ghg_t_co2e: roundDigits(cumS3, 1),
      cumulative_pm25_tons: roundDigits(cumPm25T, 2),
      cumulative_overflow_tons: roundDigits(cumOv, 1),
    };
  }
}

export function computeMultiDenominatorProfile(
  sim: SimulationOutput,
  yearIdx = -1,
): MultiDenominatorProfile {
  const idx = yearIdx < 0 ? sim.trajectory.length + yearIdx : yearIdx;
  const pt = sim.trajectory[idx];
  const t = pt.year;
  const popT = sim.city.population * Math.pow(1.0 + sim.city.growth_rate, t);
  const mswT = pt.msw_generated_tons_yr;
  const totalGhg = pt.total_ghg_t_co2e;
  const controlledRecoveryT = pt.recycled_tons_yr + pt.compost_ad_tons_yr;

  return {
    scenario_id: sim.scenario_id,
    year: t,
    spatial_scale: sim.city.spatial_scale,
    kg_msw_per_cap_day: roundDigits((mswT * 1000.0 / 365.0) / Math.max(popT, 1.0), 3),
    t_co2e_per_ton_msw: roundDigits(totalGhg / Math.max(mswT, 1e-6), 4),
    t_co2e_per_capita_yr: roundDigits(totalGhg / Math.max(popT, 1.0), 4),
    t_co2e_per_km2_yr: pt.ghg_density_t_km2_yr,
    pct_material_and_bio_recovery: roundDigits((controlledRecoveryT / Math.max(mswT, 1e-6)) * 100.0, 1),
    scope1_in_boundary_share_pct: roundDigits((pt.scope1_ghg_t_co2e / Math.max(totalGhg, 1e-6)) * 100.0, 1),
    pm25_box_delta_c_ug_m3: pt.pm25_box_delta_c_ug_m3,
    pm25_box_dry_peak_delta_c_ug_m3: pt.pm25_box_dry_peak_delta_c_ug_m3,
    holzworth_stagnation_risk: pt.stagnation_risk,
  };
}
