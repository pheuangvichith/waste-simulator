import { WasteDynamicModel } from "../engine/v2/dynamics.ts";
import type { CityProfile, GwpProfile, PolicyScenario, SimulationOutput, V2ModelBundle } from "../engine/v2/types.ts";
import type { PolicyLevers } from "./types.ts";

export const BASELINE = "bau_km32_overflow";
export const DEFAULT_CITY = "vientiane_prefecture_field_2024";
export const DEFAULT_POLICY = "integrated_policy_action";
export const YEARS = 15;

export function prepared(bundle: V2ModelBundle, cityId: string, scenarioId: string) {
  if (cityId === DEFAULT_CITY) return bundle.precomputed_vientiane[scenarioId];
  if (cityId === "luang_prabang_urban_2024") return bundle.precomputed_luang_prabang[scenarioId];
}

export function currentPolicy(city: CityProfile, id = BASELINE): PolicyScenario {
  return {
    scenario_id: id,
    label: id,
    target_routing: city.base_routing,
    ramp_years: 0,
    ramp_mode: "linear",
    growth_rate: null,
    per_capita_growth: null,
    capacity_expansion_year: null,
    expansion_capacity_tons: 0,
    expansion_mcf_key: null,
    expansion_ox_key: null,
    target_lfg_capture_efficiency: city.base_lfg_capture_efficiency,
    lfg_ramp_years: 0,
    legacy_capping_lfg_efficiency: 0,
    legacy_capping_ox_key: null,
  };
}

export function run(city: CityProfile, scenario: PolicyScenario, gwp: GwpProfile = "AR5"): SimulationOutput {
  return new WasteDynamicModel(gwp, 100, "piecewise").simulate(city, scenario, YEARS);
}

export function presetResult(bundle: V2ModelBundle, cityId: string, scenarioId: string, gwp: GwpProfile = "AR5") {
  const city = bundle.city_presets[cityId];
  const cached = gwp === "AR5" ? prepared(bundle, cityId, scenarioId) : undefined;
  const result = cached ?? run(city, presetPolicy(bundle, cityId, scenarioId), gwp);
  return scenarioResult(result, cached ? "prepared" : "computed");
}

export function scenarioResult(
  { trajectory, cumulative_overflow_tons, first_overflow_year, cumulative_ghg_t_co2e }:
    Pick<SimulationOutput, "trajectory" | "cumulative_overflow_tons" | "first_overflow_year" | "cumulative_ghg_t_co2e">,
  source: "prepared" | "computed",
) {
  return { trajectory, cumulative_overflow_tons, first_overflow_year, cumulative_ghg_t_co2e, source };
}

export function presetPolicy(bundle: V2ModelBundle, cityId: string, scenarioId: string) {
  if (scenarioId === BASELINE && cityId !== DEFAULT_CITY && cityId !== "luang_prabang_urban_2024") {
    return currentPolicy(bundle.city_presets[cityId]);
  }
  return bundle.scenarios[scenarioId];
}

export function withLevers(policy: PolicyScenario, { collection, burning, capture }: PolicyLevers): PolicyScenario {
  if (collection === policy.target_routing.formal_collection_rate &&
      burning === policy.target_routing.open_burn_share_of_uncollected &&
      capture === policy.target_lfg_capture_efficiency) return policy;
  return {
    ...policy,
    scenario_id: `${policy.scenario_id}_adjusted`,
    target_lfg_capture_efficiency: capture,
    target_routing: {
      ...policy.target_routing,
      formal_collection_rate: collection,
      open_burn_share_of_uncollected: burning,
    },
  };
}

export function sharedComparison(bundle: V2ModelBundle, cityId: string, scenarioId: string, parameters: string) {
  const [gwp, ...rawValues] = parameters.split(",");
  if ((gwp !== "AR5" && gwp !== "AR6") || rawValues.length !== 3) return null;
  const values = rawValues.map((value) => value.trim() === "" ? NaN : Number(value));
  if (values.some((value) => !Number.isFinite(value) || value < 0 || value > 1)) return null;
  const [collection, burning, capture] = values;
  const preset = presetPolicy(bundle, cityId, scenarioId);
  if (burning + (preset.target_routing.aerobic_scattered_share_of_uncollected ?? 0) > 1 + 1e-9) return null;
  const city = bundle.city_presets[cityId];
  const policy = withLevers(preset, { collection, burning, capture });
  return {
    city, policy, gwp,
    baselinePolicy: presetPolicy(bundle, cityId, BASELINE),
    baseline: presetResult(bundle, cityId, BASELINE, gwp),
    alternative: policy === preset ? presetResult(bundle, cityId, scenarioId, gwp) : scenarioResult(run(city, policy, gwp), "computed"),
  } satisfies PresetComparison;
}

export interface PresetComparison {
  city: CityProfile;
  policy: PolicyScenario;
  baselinePolicy: PolicyScenario;
  gwp: GwpProfile;
  baseline: ReturnType<typeof presetResult>;
  alternative: ReturnType<typeof presetResult>;
}

export function download(filename: string, body: string, type: string) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
