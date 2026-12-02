import { IPCC_K_RATES, roundDigits } from "./config.ts";
import type { BiodegradablePool, ClimateProfile, IpccZone } from "./types.ts";

const KG_KM2_YR_TO_UG_M2_S = 1e9 / (1e6 * 365.0 * 86400.0);

const MONTHS = [
  "JAN", "FEB", "MAR", "APR", "MAY", "JUN",
  "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
] as const;

export function classifyIpccClimate(
  matC: number,
  mapMm: number,
  mapPetRatio: number | null = null,
): IpccZone {
  if (!Number.isFinite(matC) || !Number.isFinite(mapMm) || mapMm < 0) {
    throw new Error(`Invalid climate parameters: mat_c=${matC}, map_mm=${mapMm}`);
  }
  if (matC > 20.0) {
    return mapMm >= 1000.0 ? "tropical_wet" : "tropical_dry";
  }
  if (mapPetRatio !== null) {
    return mapPetRatio > 1.0 ? "temperate_boreal_wet" : "temperate_boreal_dry";
  }
  return mapMm >= 500.0 ? "temperate_boreal_wet" : "temperate_boreal_dry";
}

export function getDecayRates(climate: ClimateProfile): Record<BiodegradablePool, number> {
  const zone = classifyIpccClimate(climate.mat_c, climate.map_mm);
  return { ...IPCC_K_RATES[zone] };
}

export interface BoxModelResult {
  dispersion_tier: "screening_level_box_model";
  delta_c_ug_m3: number;
  vc_harmonic_m2_s: number;
  fetch_length_km: number;
  holzworth_stagnation_risk: "high" | "moderate" | "low";
  burn_intensity_mult?: number;
}

export function computeBoxModelPm25Increment(
  pm25LoadingKgKm2Yr: number,
  areaKm2: number,
  vcHarmonicM2S: number,
): BoxModelResult {
  if (pm25LoadingKgKm2Yr < 0 || !Number.isFinite(pm25LoadingKgKm2Yr)) {
    throw new Error(`Invalid pm25LoadingKgKm2Yr: ${pm25LoadingKgKm2Yr}`);
  }
  if (areaKm2 <= 0 || !Number.isFinite(areaKm2)) {
    throw new Error(`Invalid areaKm2: ${areaKm2}`);
  }
  if (vcHarmonicM2S <= 0 || !Number.isFinite(vcHarmonicM2S)) {
    throw new Error(`Invalid vcHarmonicM2S: ${vcHarmonicM2S}`);
  }

  const fetchM = Math.sqrt(areaKm2 * 1e6);
  const fluxUgM2S = pm25LoadingKgKm2Yr * KG_KM2_YR_TO_UG_M2_S;
  const deltaCUgM3 = (fluxUgM2S * fetchM) / vcHarmonicM2S;

  let risk: "high" | "moderate" | "low" = "low";
  if (vcHarmonicM2S < 6000.0) risk = "high";
  else if (vcHarmonicM2S < 12000.0) risk = "moderate";

  return {
    dispersion_tier: "screening_level_box_model",
    delta_c_ug_m3: roundDigits(deltaCUgM3, 4),
    vc_harmonic_m2_s: roundDigits(vcHarmonicM2S, 1),
    fetch_length_km: roundDigits(fetchM / 1000.0, 2),
    holzworth_stagnation_risk: risk,
  };
}

export function computeDrySeasonPeakBoxPm25(
  pm25LoadingKgKm2Yr: number,
  areaKm2: number,
  climate: ClimateProfile,
  wtePm25LoadingKgKm2Yr = 0.0,
): BoxModelResult {
  if (wtePm25LoadingKgKm2Yr < 0 || !Number.isFinite(wtePm25LoadingKgKm2Yr)) {
    throw new Error(`Invalid wtePm25LoadingKgKm2Yr: ${wtePm25LoadingKgKm2Yr}`);
  }
  const vcDry =
    climate.dry_season_vc_harmonic_m2_s !== null && climate.dry_season_vc_harmonic_m2_s !== undefined
      ? climate.dry_season_vc_harmonic_m2_s
      : climate.vc_harmonic_m2_s * 0.6;
  const qPeak =
    pm25LoadingKgKm2Yr * climate.dry_season_burn_intensity_mult + wtePm25LoadingKgKm2Yr;
  const res = computeBoxModelPm25Increment(qPeak, areaKm2, vcDry);
  res.burn_intensity_mult = roundDigits(climate.dry_season_burn_intensity_mult, 2);
  return res;
}

export function parseNasaPowerClimatology(
  payload: Record<string, unknown>,
  name: string,
  lat: number,
  lon: number,
  mixingHeightM = 720.0,
  dryMixingHeightM = 420.0,
): ClimateProfile {
  const props = payload.properties as { parameter: Record<string, Record<string, number>> };
  const params = props.parameter;
  const t2m = params.T2M;
  const precip = params.PRECTOTCORR;
  const ws10m = params.WS10M;

  const matC = Number(t2m.ANN);
  const annPrecipMmDay = Number(precip.ANN);
  const mapMm = annPrecipMmDay * 365.0;
  const windAnn = Number(ws10m.ANN);
  const geom = payload.geometry as { coordinates?: number[] } | undefined;
  const coords = geom?.coordinates ?? [lon, lat, 150.0];
  const elevM = coords.length >= 3 ? Number(coords[2]) : 150.0;

  const monthlyP = MONTHS.map((m) => Number(precip[m]));
  const monthlyWs = MONTHS.map((m) => Number(ws10m[m]));
  const driest3 = [...MONTHS].sort((a, b) => Number(precip[a]) - Number(precip[b])).slice(0, 3);
  const dryPMean = driest3.reduce((acc, m) => acc + Number(precip[m]), 0) / 3.0;

  const invAnn = MONTHS.reduce(
    (acc, m) => acc + 1.0 / Math.max(Number(ws10m[m]) * mixingHeightM, 100.0),
    0,
  );
  const invDry = driest3.reduce(
    (acc, m) => acc + 1.0 / Math.max(Number(ws10m[m]) * dryMixingHeightM, 80.0),
    0,
  );
  const vcAnn = MONTHS.length / invAnn;
  const vcDry = driest3.length / invDry;

  const seasonalityRatio = dryPMean / Math.max(annPrecipMmDay, 1e-6);
  let burnMult = 1.0;
  if (seasonalityRatio < 0.25) burnMult = 1.8;
  else if (seasonalityRatio < 0.55) burnMult = 1.2;

  return {
    name,
    mat_c: roundDigits(matC, 2),
    map_mm: roundDigits(mapMm, 1),
    elevation_m: roundDigits(elevM, 1),
    wind_speed_ms: roundDigits(windAnn, 2),
    mixing_height_m: roundDigits(mixingHeightM, 1),
    vc_harmonic_m2_s: roundDigits(vcAnn, 1),
    source: `NASA POWER MERRA-2 Climatology (lat=${lat.toFixed(4)}, lon=${lon.toFixed(4)})`,
    dry_season_vc_harmonic_m2_s: roundDigits(vcDry, 1),
    dry_season_burn_intensity_mult: burnMult,
    monthly_precip_mm_day: monthlyP,
    monthly_ws10m_ms: monthlyWs,
  };
}

export async function fetchNasaPowerClimate(
  lat: number,
  lon: number,
  name?: string,
  signal?: AbortSignal,
): Promise<ClimateProfile> {
  const qs = new URLSearchParams({
    parameters: "T2M,PRECTOTCORR,WS10M",
    community: "RE",
    longitude: lon.toFixed(4),
    latitude: lat.toFixed(4),
    format: "JSON",
  });
  const url = `https://power.larc.nasa.gov/api/temporal/climatology/point?${qs.toString()}`;
  const resp = await fetch(url, { signal });
  if (!resp.ok) {
    throw new Error(`NASA POWER HTTP ${resp.status}`);
  }
  const payload = (await resp.json()) as Record<string, unknown>;
  const label = name ?? `NASA POWER Site (${lat.toFixed(3)}, ${lon.toFixed(3)})`;
  return parseNasaPowerClimatology(payload, label, lat, lon);
}
