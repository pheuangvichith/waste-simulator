export type ScopeId = 'vientiane' | 'global';

export type PresetId =
  | 'bau'
  | 'moderate'
  | 'pwmp_lfg'
  | 'circular'
  | 'max_diversion'
  | 'custom';

export type VientianeZoneId = 'prefecture' | 'urban_core';

export type InspectorMode = 'presets' | 'expert';

export type PageRoute =
  | '/'
  | '/spatial'
  | '/policy-lab'
  | '/ghg'
  | '/landfill'
  | '/air-quality'
  | '/benchmark'
  | '/scenarios'
  | '/methodology';

export interface SimulationParams {
  // Group 1: Collection & Sorting
  collectionRatePct: number; // % of generated MSW formally collected (40-98)
  recyclingRatePct: number; // % of total MSW diverted to material recovery (2-45)
  wteRatePct: number; // % of collected residual routed to controlled WtE (0-60)
  compostingRatePct: number; // % of total MSW diverted to biological composting/AD (0-50)
  // Group 2: Treatment & Thermal
  openBurningShareOfUncollectedPct: number; // % of uncollected waste openly burned (5-85)
  lfgCapturePct: number; // % of landfill methane captured & flared/utilized (0-75)
  methaneOxidationPct: number; // % cover soil methane oxidation factor: binary 0 (unmanaged) or 10 (managed cover)
  // Group 3: Growth & Dispersion Drivers
  annualGrowthPct: number; // Annual waste generation growth rate %/yr (0.5-6.0)
  km32ExpansionPct: number; // Extra engineered cell expansion at KM32 % (0-220)
  mixingHeightM: number; // Screening box model planetary boundary mixing height (m) (250-1200)
  windSpeedMs: number; // Prevailing urban ventilation wind speed (m/s) (0.8-5.0)
  // Group 4: Hypothetical Spatial & Baseline Overrides
  vientianeZone: VientianeZoneId;
  population: number;
  areaKm2: number;
  mswTonsPerDay: number;
  initialCapacityKt: number;
}

export interface PresetArtifact {
  id: Exclude<PresetId, 'custom'>;
  name: string;
  shortName: string;
  tagline: string;
  artifactSource: string;
  policyHorizon: string;
  color: string;
  params: SimulationParams;
  // Calibrated Python-artifact headline summaries (Vientiane 2040 target)
  calibratedNotes: string;
}

export interface MassBalanceBreakdown {
  totalTonnesYr: number;
  collectedTonnesYr: number;
  uncollectedTonnesYr: number;
  recycledTonnesYr: number;
  compostedTonnesYr: number;
  wteTonnesYr: number;
  landfilledTonnesYr: number;
  landfilledLegacyTonnesYr: number;
  landfilledSanitaryTonnesYr: number;
  overflowTonnesYr: number;
  openBurnedTonnesYr: number;
  uncollectedDumpedTonnesYr: number;
  // Percentages summing strictly to 100.0%
  recycledPct: number;
  compostedPct: number;
  wtePct: number;
  landfilledPct: number;
  openBurnedPct: number;
  uncollectedDumpedPct: number;
  closureSumPct: number;
}

export interface LandfillCapacitySnapshot {
  activeCapacityKt: number;
  remainingCapacityKt: number;
  legacyRemainingKt: number;
  sanitaryRemainingKt: number;
  annualOverflowKt: number;
  cumulativeOverflowKt: number;
}

export interface AirQualitySnapshot {
  // Track A: Direct Emission Loading (mass flux, t/yr & kg/km2/yr)
  pm25OpenBurningTonnesYr: number;
  pm25WteTonnesYr: number;
  pm25TotalLoadingTonnesYr: number;
  pm10OpenBurningTonnesYr: number;
  coOpenBurningTonnesYr: number;
  blackCarbonTonnesYr: number;
  pm25LoadingKgKm2Yr: number;
  pm25LoadingLowKgKm2Yr: number;
  pm25LoadingHighKgKm2Yr: number;
  // Track B: Screening-Level Box Model Concentration (ug/m3 incremental urban burden; null in Global scope)
  screeningDeltaPm25UgM3: number | null;
  screeningLowUgM3: number | null;
  screeningHighUgM3: number | null;
  dryPeakDeltaPm25UgM3: number | null;
  dryPeakLowUgM3: number | null;
  dryPeakHighUgM3: number | null;
  stagnationRisk: string;
  dryPeakStagnationRisk: string;
  ventilationCoeffM2S: number;
  drySeasonVcM2S: number;
}

export interface YearlySimulationPoint {
  year: number;
  stepIndex: number; // 0..15
  mass: MassBalanceBreakdown;
  // IPCC 4.A-4.C GHG Emissions (kt CO2e/yr for Vientiane, Mt CO2e/yr for Global)
  ghgTotal: number;
  ghgLandfillLegacy: number;
  ghgLandfillSanitary: number;
  ghgOpenDump: number;
  ghgMethaneLandfill: number; // ghgLandfillLegacy + ghgLandfillSanitary + ghgOpenDump
  ghgBioTreatment: number; // 4.B Composting & AD
  ghgOpenBurning: number; // 4.C Open burning
  ghgWteEnergy: number; // WtE fossil CO2 + CH4 + N2O
  memoBiogenicCo2: number; // IPCC memo item (not added to total)
  lfgCaptureActivePct: number;
  landfillMcfActive: number;
  // 150-path Monte Carlo 90% central Prediction Interval bounds (P05–P95)
  ghgPiLow: number;
  ghgPiHigh: number;
  // BAU comparison for same year
  bauGhgTotal: number;
  ghgAbatementVsBau: number;
  // KM32 Landfill cumulative fill & capacity tracking
  cumulativeLandfilledKt: number;
  km32CapacityTotalKt: number;
  km32FillPct: number;
  km32RemainingYears: number;
  landfillCapacity: LandfillCapacitySnapshot;
  // Air Quality
  airQuality: AirQualitySnapshot;
}

export interface GuardrailWarning {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  code: string;
  title: string;
  detail: string;
}

export interface SimulationRun {
  scope: ScopeId;
  presetId: PresetId;
  unitGhg: 'kt CO2e/yr' | 'Mt CO2e/yr';
  unitMass: 'kt/yr' | 'Mt/yr';
  massDivisor: number; // 1000 for kt, 1_000_000 for Mt
  params: SimulationParams;
  series: YearlySimulationPoint[];
  cumulativeAbatement2025To2040: number;
  km32BreachYear: number | null;
  peakGhgYear: number;
  peakGhgValue: number;
  warnings: GuardrailWarning[];
}

export interface RegionalBenchmarkRow {
  id: string;
  regionOrCity: string;
  cluster: 'Southeast Asia' | 'East Asia' | 'Europe' | 'Sub-Saharan Africa' | 'Latin America' | 'Global Benchmark';
  incomeGroup: 'LIC' | 'LMC' | 'UMC' | 'HIC';
  mswKgPerCapitaDay: number | null;
  collectionPct: number | null;
  recyclingPct: number | null;
  organicsSharePct: number | null;
  openBurningPct: number | null;
  ghgKgCo2ePerTonne: number | null;
  annualPm25UgM3: number | null;
  dataNote: string;
  isFocus?: boolean;
}
