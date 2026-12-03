import type { CityProfile, SimulationOutput } from "../engine/v2/types.ts";
import { FRACTION_ORDER } from "../engine/v2/config.ts";
import { allocateWasteMass } from "../engine/v2/massBalance.ts";
import { currentPolicy, run } from "./model.ts";

export const fields = [
  ["population", "people", 1],
  ["area_km2", "km2", 0.000001],
  ["msw_tons_per_day", "t/day", 0],
  ["landfill_remaining_capacity_tons", "t", 0],
  ["growth_rate", "%", -99.9],
  ["base_lfg_capture_efficiency", "%", 0, 100],
  ["base_routing.formal_collection_rate", "%", 0, 100],
  ["base_routing.open_burn_share_of_uncollected", "%", 0, 100],
  ["base_routing.overflow_burn_share", "%", 0, 100],
  ["base_routing.aerobic_scattered_share_of_uncollected", "%", 0, 100],
  ["base_routing.food_animal_feed_share", "%", 0, 100],
  ["base_routing.wte_share_of_collected_residual", "%", 0, 100],
  ["base_routing.compost_share_of_collected_bio", "%", 0, 100],
  ["base_routing.ad_share_of_collected_bio", "%", 0, 100],
  ...FRACTION_ORDER.map((name) => [`composition.${name}`, "%", 0, 100] as const),
] as const;
export type Field = (typeof fields)[number][0];
export type Draft = Record<Field, { value: string; source: string }>;

function get(city: CityProfile, key: Field) {
  const [root, child] = key.split(".");
  if (key === "base_routing.aerobic_scattered_share_of_uncollected") return city.base_routing.aerobic_scattered_share_of_uncollected ?? 0;
  return child ? (city[root as "base_routing" | "composition"] as Record<string, number>)[child]
    : city[root as keyof CityProfile] as number | null;
}

export function draftFrom(city: CityProfile, source: string): Draft {
  return Object.fromEntries(fields.map(([key, unit]) => {
    const value = get(city, key);
    return [key, { value: value === null ? "" : String(unit === "%" ? Number((value * 100).toPrecision(12)) : value), source: city.provenance?.[key] ?? source }];
  })) as Draft;
}

function csvRows(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let closed = false;
  let line = 1;
  for (let index = 0; index <= text.length; index++) {
    const char = text[index] ?? "\n";
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') { field += '"'; index++; }
      else if (char === '"') { quoted = false; closed = true; }
      else field += char;
    } else if (char === '"' && !field && !closed) {
      quoted = true;
    } else if (char === "," || char === "\r" || char === "\n") {
      row.push(field.trim());
      field = "";
      closed = false;
      if (char !== ",") {
        if (row.some(Boolean)) rows.push(row);
        row = [];
        line++;
        if (char === "\r" && text[index + 1] === "\n") index++;
      }
    } else {
      if (closed || char === '"') throw new Error(`CSV · ${line}`);
      field += char;
    }
  }
  if (quoted) throw new Error(`CSV · ${line}`);
  return rows;
}

export function importDraft(text: string, fallback: Draft, source: string): Draft {
  const [header, ...rows] = csvRows(text.replace(/^\uFEFF/, ""));
  if (header?.join(",") !== "field,value,unit,source") throw new Error("field,value,unit,source");
  const next = { ...fallback };
  const seen = new Set<string>();
  for (const [key, value, unit, origin, ...extra] of rows) {
    const field = fields.find(([id]) => id === key);
    if (!field || seen.has(key) || field[1] !== unit || origin === undefined || extra.length) {
      throw new Error(`${key} · ${field?.[1] ?? "field"}`);
    }
    seen.add(key);
    next[field[0]] = { value, source: origin ? `${source} · ${origin}` : source };
  }
  return next;
}

export function prepareCity(base: CityProfile, name: string, draft: Draft) {
  const city: CityProfile = { ...base, name, preset_id: "custom", composition: { ...base.composition },
    base_routing: { ...base.base_routing }, provenance: Object.fromEntries(fields.map(([key]) => [key, draft[key].source])) };
  const invalid: Field[] = [];
  for (const [key, unit, min, max] of fields) {
    const raw = draft[key].value.trim();
    if (!raw && key === "landfill_remaining_capacity_tons") {
      city.landfill_remaining_capacity_tons = null;
      continue;
    }
    const value = Number(raw);
    if (!raw || !Number.isFinite(value) || value < min || (max !== undefined && value > max)) {
      invalid.push(key);
      continue;
    }
    const normalized = unit === "%" ? value / 100 : value;
    const [root, child] = key.split(".");
    const target = child ? city[root as "base_routing" | "composition"] : city;
    (target as unknown as Record<string, number>)[child ?? root] = normalized;
  }
  if (invalid.length) return { invalid };
  try {
    allocateWasteMass(city.msw_tons_per_day, city.composition, city.base_routing, city.landfill_remaining_capacity_tons);
    return { city, invalid };
  } catch {
    return { invalid, allocationError: true };
  }
}

export const policyIds = ["baseline", "collection", "burning", "capture"] as const;
export type PolicyId = (typeof policyIds)[number];
export const levels = ["low", "mid", "high"] as const;
export type Level = (typeof levels)[number];
export type Runs = Partial<Record<Level, Record<PolicyId, SimulationOutput>>>;

export interface Experiment {
  city: CityProfile;
  template: string;
  assumptions: { collection: number; burning: number; capture: number };
  volumes: Partial<Record<Level, number>>;
  runs: Runs;
}

export interface ExperimentDraft {
  path: string;
  template: string;
  draft: Draft;
  name: string;
  low: string;
  high: string;
  targets: Record<keyof Experiment["assumptions"], string>;
  edited: boolean;
  lastRun: Experiment | null;
}

export function compare(city: CityProfile, template: string, assumptions: Experiment["assumptions"], volumes: Experiment["volumes"]): Experiment {
  const runs: Runs = {};
  for (const level of levels) {
    const volume = volumes[level];
    if (volume === undefined) continue;
    const input = { ...city, msw_tons_per_day: volume };
    const baseline = currentPolicy(input, "baseline");
    runs[level] = {
      baseline: run(input, baseline),
      collection: run(input, { ...baseline, scenario_id: "collection",
        target_routing: { ...baseline.target_routing, formal_collection_rate: assumptions.collection / 100 } }),
      burning: run(input, { ...baseline, scenario_id: "burning",
        target_routing: { ...baseline.target_routing, open_burn_share_of_uncollected: assumptions.burning / 100 } }),
      capture: run(input, { ...baseline, scenario_id: "capture",
        target_lfg_capture_efficiency: assumptions.capture / 100 }),
    };
  }
  return { city, template, assumptions, volumes, runs };
}
