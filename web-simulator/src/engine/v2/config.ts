import type {
  BiodegradablePool,
  FractionKey,
  GwpProfile,
  IpccZone,
  WasteFractionParams,
} from "./types.ts";

export const MODEL_VERSION = "2.2.0";
export const SCHEMA_VERSION = "2.2.0";

export const FRACTION_ORDER: readonly FractionKey[] = [
  "food",
  "garden",
  "wood",
  "paper",
  "textiles",
  "plastic",
  "other_inert",
];

export const BIODEGRADABLE_POOLS: readonly BiodegradablePool[] = [
  "food",
  "garden",
  "paper",
  "wood",
  "textiles",
];

export const BIO_ORGANIC_POOLS: ReadonlySet<FractionKey> = new Set(["food", "garden"]);

export const GWP_PROFILES: Record<
  GwpProfile,
  { ch4_biogenic: number; ch4_fossil: number; n2o: number }
> = {
  // AR5 follows UNFCCC / EDGAR reporting convention (excludes AR5 Table 8.A.1 fossil CH4=30)
  AR5: { ch4_biogenic: 28.0, ch4_fossil: 28.0, n2o: 265.0 },
  // AR6 follows IPCC AR6 WGI Errata (Oct 2025) GWP100 values
  AR6: { ch4_biogenic: 25.3, ch4_fossil: 28.1, n2o: 267.0 },
};

export const WASTE_FRACTIONS: Record<FractionKey, WasteFractionParams> = {
  food: { dm: 0.40, doc_wet: 0.15, doc_f: 0.70, cf: 0.38, fcf: 0.00 },
  garden: { dm: 0.40, doc_wet: 0.20, doc_f: 0.70, cf: 0.49, fcf: 0.00 },
  paper: { dm: 0.90, doc_wet: 0.40, doc_f: 0.50, cf: 0.46, fcf: 0.01 },
  wood: { dm: 0.85, doc_wet: 0.43, doc_f: 0.10, cf: 0.50, fcf: 0.00 },
  textiles: { dm: 0.80, doc_wet: 0.24, doc_f: 0.50, cf: 0.50, fcf: 0.20 },
  plastic: { dm: 1.00, doc_wet: 0.00, doc_f: 0.00, cf: 0.75, fcf: 1.00 },
  other_inert: { dm: 1.00, doc_wet: 0.00, doc_f: 0.00, cf: 0.00, fcf: 0.00 },
};

export const MCF_DEFAULTS: Record<string, number> = {
  managed_anaerobic: 1.00,
  managed_semi_aerobic_well: 0.50,
  managed_semi_aerobic_poor: 0.70,
  managed_active_aeration_well: 0.40,
  managed_active_aeration_poor: 0.70,
  unmanaged_deep: 0.80,
  unmanaged_shallow: 0.40,
  uncategorized: 0.60,
};

export const OX_DEFAULTS: Record<string, number> = {
  managed_covered: 0.10,
  unmanaged: 0.00,
};

export const IPCC_K_RATES: Record<IpccZone, Record<BiodegradablePool, number>> = {
  tropical_wet: { food: 0.400, garden: 0.170, paper: 0.070, wood: 0.035, textiles: 0.070 },
  tropical_dry: { food: 0.085, garden: 0.065, paper: 0.045, wood: 0.025, textiles: 0.045 },
  temperate_boreal_wet: { food: 0.185, garden: 0.100, paper: 0.060, wood: 0.030, textiles: 0.060 },
  temperate_boreal_dry: { food: 0.060, garden: 0.050, paper: 0.040, wood: 0.020, textiles: 0.040 },
};

export const BIO_TREATMENT_EF = {
  compost_ch4_t_per_t_wet: 0.004,
  compost_n2o_t_per_t_wet: 0.00024,
  ad_ch4_t_per_t_wet: 0.0008,
  ad_n2o_t_per_t_wet: 0.0,
};

export const THERMAL_EF = {
  open_burn_of: 0.71,
  wte_of: 1.00,
  open_burn_ch4_t_per_t_wet: 0.0065,
  open_burn_n2o_t_per_t_dry: 0.00015,
  wte_ch4_t_per_t_wet: 0.0000002,
  wte_n2o_t_per_t_wet: 0.00005,
};

export const AIR_OPEN_BURN_EF_KG_PER_TON = {
  pm25: 9.8,
  pm10: 11.9,
  bc: 0.65,
  co: 38.0,
};

export const PM25_OPEN_BURN_EF_RANGE_KG_PER_TON = {
  low_flaming: 7.0,
  base_wiedinmyer: 9.8,
  high_smoldering_damp: 25.0,
};

export const WTE_PM25_KG_PER_TON = 0.02;

export const F_CH4 = 0.50;
export const C_TO_CH4 = 16.0 / 12.0;
export const C_TO_CO2 = 44.0 / 12.0;

export function roundDigits(val: number, digits: number): number {
  const factor = Math.pow(10, digits);
  const rounded = Math.round((val + Number.EPSILON) * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}
