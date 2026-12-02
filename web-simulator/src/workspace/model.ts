import { WasteDynamicModel } from "../engine/v2/dynamics.ts";
import type { CityProfile, GwpProfile, PolicyScenario, SimulationOutput, V2ModelBundle } from "../engine/v2/types.ts";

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
  if (cached) return { trajectory: cached.trajectory, source: "prepared" as const };
  const scenario = presetPolicy(bundle, cityId, scenarioId);
  return { trajectory: run(city, scenario, gwp).trajectory, source: "computed" as const };
}

export function presetPolicy(bundle: V2ModelBundle, cityId: string, scenarioId: string) {
  if (scenarioId === BASELINE && cityId !== DEFAULT_CITY && cityId !== "luang_prabang_urban_2024") {
    return currentPolicy(bundle.city_presets[cityId]);
  }
  return bundle.scenarios[scenarioId];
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
