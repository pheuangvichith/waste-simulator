export type Language = 'en' | 'lo' | 'th';

export type ModelVersion = 'v2.2.0' | 'v1.7';

export type CalibrationId = 'field_2024' | 'wb_2015';

export type SpatialScopeId = 'prefecture' | 'urban_core';

export type ScenarioId = 'bau' | 'mcf_trap' | 'integrated' | 'custom';

export type AnalysisTabId = 'emissions' | 'landfill' | 'pm25' | 'benchmark' | 'audit';

export interface PolicyParams {
  collectionRate: number;        // 0..100 %
  openBurningReduction: number;  // 0..100 %
  recyclingRate: number;         // 0..45 %
  compostAdRate: number;         // 0..65 %
  wteShare: number;              // 0..40 %
  sanitaryLandfillShare: number; // 0..100 % (controls MCF)
  lfgCaptureEfficiency: number;  // 0..85 %
  phase2CapacityMt: number;      // 0..2.5 Mt
}

export interface CalibrationConfig {
  id: CalibrationId;
  label: string;
  baseTpd: number;
  source: string;
  annualGrowthRate: number;
}

export interface SpatialScopeConfig {
  id: SpatialScopeId;
  label: string;
  areaKm2: number;
  wasteShare: number;
  trainingP95WasteDensity: number; // kg/km^2/day
}

export interface WasteCompositionItem {
  id: string;
  label: string;
  share: number; // 0..1
  doc: number;   // IPCC degradable organic carbon
  color: string;
}

export interface MeteorologyNorms {
  vcAnnualM2s: number;
  vcDryM2s: number;
  drySeasonBurnMult: number;
  source: string;
}

export type ClusterName = 'High-Control' | 'Low-Density' | 'High-Stress';

export interface CountryBenchmarkRow {
  iso3: string;
  name: string;
  region: string;
  asean: boolean;
  wasteDensity: number;       // kg/km^2/day
  ghgIntensity: number;       // t CO2e/km^2/yr
  pm25Loading: number | null; // kg/km^2/yr (null = Not Reported in EDGAR 4.C)
  cluster: ClusterName;
}

export interface ModelArtifacts {
  schemaVersion: string;
  modelVersion: string;
  legacyVersion: string;
  gitCommit: string;
  sha256: string;
  generatedAt: string;
  km32BaselineCapacityMt: number;
  thresholds: {
    earlyWarningGhg: number;
    criticalReferenceGhg: number;
    trainingP95WasteDensity: number; // kg/km^2/day
    mcfTrapSanitaryMin: number;
    mcfTrapLfgMax: number;
  };
  pm25EmissionFactor: {
    low: number;
    central: number;
    high: number;
  };
  calibrations: Record<CalibrationId, CalibrationConfig>;
  spatialScopes: Record<SpatialScopeId, SpatialScopeConfig>;
  presets: Record<Exclude<ScenarioId, 'custom'>, PolicyParams>;
  compositions: WasteCompositionItem[];
  meteorology: MeteorologyNorms;
  performance: {
    v220: {
      r2Log1p: number;
      pearsonR: number;
      medApePct: number;
      laosRatio: number;
    };
    v17Legacy: {
      ridgeCvR2Mean: number;
      ridgeCvR2Std: number;
    };
    provenance: {
      rawCountries: number;
      filteredCountries: number;
      excludedCategory: string;
      laosWastewaterSharePct: number;
      referenceYear: number;
    };
    audits: Array<{
      id: string;
      title: string;
      metric: string;
      status: string;
      summary: string;
      detail: string;
    }>;
  };
  countries: CountryBenchmarkRow[];
}

export interface YearlySimulationPoint {
  year: number;
  totalWasteMt: number;
  wasteDensity: number;            // kg/km^2/day
  ghgIntensity: number;            // t CO2e/km^2/yr
  ghgLower95: number;              // 95% PI lower bound
  ghgUpper95: number;              // 95% PI upper bound
  ghgLegacyV17: number;            // v1.7 Ridge benchmark estimate
  km32RemainingMt: number;
  km32AnnualInflowMt: number;
  km32OverflowAnnualMt: number;
  km32OverflowCumulativeMt: number;
  pm25LoadingCentral: number;      // kg/km^2/yr
  pm25LoadingLow: number;
  pm25LoadingHigh: number;
  boxModelDeltaC: number;          // ug/m^3 annual harmonic screening
  boxModelDryPeakDeltaC: number;   // ug/m^3 dry-season stagnation peak screening
  exceedsP95: boolean;
}

export interface PathwayShare {
  id:
    | 'recycled'
    | 'composted'
    | 'anaerobic_digestion'
    | 'wte'
    | 'sanitary_lfg_captured'
    | 'sanitary_vented'
    | 'controlled_open_dump'
    | 'uncollected_open_burned'
    | 'uncollected_dumped';
  label: string;
  pct: number; // 0..100, strictly sums to 100
  massMtYr15: number;
  color: string;
}

export interface SankeyLink {
  source: string;
  target: string;
  value: number; // % of total MSW (0..100)
  tons: number;  // t/yr at Year 15
}

export interface ScenarioSimulationResult {
  scenarioId: ScenarioId;
  params: PolicyParams;
  series: YearlySimulationPoint[];
  year0Ghg: number;
  year15Ghg: number;
  year15GhgLower95: number;
  year15GhgUpper95: number;
  year15GhgDeltaVsBauPct: number;
  overflowYear: number | null;
  year15OverflowMt: number;
  cumulativeOverflowMt: number;
  totalCapacityMt: number;
  cumulativeGhgMtCo2e: number;
  cumulativeGhgAvoidedTCo2e: number;
  carsEquivalentPerYear: number;
  cumulativeUnmanagedMt: number;
  cumulativeUncollectedAvoidedMt: number;
  year15Pm25Loading: number;
  year15Pm25Low: number;
  year15Pm25High: number;
  year15BoxDeltaC: number;
  year15BoxAnnualLow: number;
  year15BoxAnnualHigh: number;
  year15BoxDryPeakDeltaC: number;
  year15BoxDryPeakLow: number;
  year15BoxDryPeakHigh: number;
  pathways: PathwayShare[];
  sankeyLinks: SankeyLink[];
  isMcfTrapActive: boolean;
  exceedsP95Extrapolation: boolean;
}
