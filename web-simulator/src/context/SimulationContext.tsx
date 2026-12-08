import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { GwpProfile } from '../engine/v2/types';
import type { WorkspaceLang } from '../i18n/workspaceCopy';
import { describeBoundary } from '../simulation/boundary';
import {
  PRESET_ARTIFACTS,
  SIMULATION_YEARS,
  VIENTIANE_SPATIAL_BASELINES,
} from '../simulation/presets';
import { runSimulation, simulationToCsv } from '../simulation/model';
import {
  InspectorMode,
  PageRoute,
  PresetId,
  ScopeId,
  SimulationParams,
  SimulationRun,
  VientianeZoneId,
  YearlySimulationPoint,
} from '../simulation/types';

const VALID_ROUTES: PageRoute[] = [
  '/',
  '/spatial',
  '/policy-lab',
  '/ghg',
  '/landfill',
  '/air-quality',
  '/benchmark',
  '/scenarios',
  '/methodology',
];

type CalibratedPresetId = Exclude<PresetId, 'custom'>;

const VALID_PRESETS: CalibratedPresetId[] = [
  'bau',
  'moderate',
  'pwmp_lfg',
  'circular',
  'max_diversion',
];
const VALID_LANGS: WorkspaceLang[] = ['lo', 'en', 'th'];

interface ParsedHashState {
  route: PageRoute;
  hasQuery: boolean;
  scope: ScopeId;
  presetId: PresetId;
  fallbackPresetId: CalibratedPresetId;
  rawPreset: string | null;
  year: number;
  lang: WorkspaceLang;
  gwpProfile: GwpProfile;
  zone: VientianeZoneId;
  population?: number;
  areaKm2?: number;
  mswTonsPerDay?: number;
  initialCapacityKt?: number;
  km32ExpansionPct?: number;
  wteRatePct?: number;
}

function parseOptionalNumber(raw: string | null, min: number, max: number): number | undefined {
  if (!raw) return undefined;
  const parsed = Number.parseFloat(raw);
  if (!Number.isFinite(parsed)) return undefined;
  return Math.min(max, Math.max(min, parsed));
}

function parseHashState(): ParsedHashState {
  if (typeof window === 'undefined') {
    return {
      route: '/',
      hasQuery: false,
      scope: 'vientiane',
      presetId: 'moderate',
      fallbackPresetId: 'moderate',
      rawPreset: null,
      year: 2035,
      lang: 'en',
      gwpProfile: 'AR5',
      zone: 'prefecture',
    };
  }
  const raw = window.location.hash.replace(/^#/, '') || '/';
  const qIdx = raw.indexOf('?');
  const routePart = (qIdx >= 0 ? raw.slice(0, qIdx) : raw) || '/';
  const queryPart = qIdx >= 0 ? raw.slice(qIdx + 1) : '';
  const route = VALID_ROUTES.includes(routePart as PageRoute) ? (routePart as PageRoute) : '/';

  const qs = new URLSearchParams(queryPart);
  const rawLang = qs.get('lang');
  const lang: WorkspaceLang = VALID_LANGS.includes(rawLang as WorkspaceLang)
    ? (rawLang as WorkspaceLang)
    : 'en';

  const rawGwp = qs.get('gwp');
  const gwpProfile: GwpProfile = rawGwp === 'AR6' ? 'AR6' : 'AR5';

  const rawScope = qs.get('scope');
  const scope: ScopeId = rawScope === 'global' ? 'global' : 'vientiane';

  const rawPreset = qs.get('preset');
  const fallbackPresetId: CalibratedPresetId = VALID_PRESETS.includes(rawPreset as CalibratedPresetId)
    ? (rawPreset as CalibratedPresetId)
    : 'moderate';
  const presetId: PresetId = rawPreset === 'custom' ? 'custom' : fallbackPresetId;

  const rawYear = qs.get('year');
  const parsedYear = rawYear ? Number.parseInt(rawYear, 10) : Number.NaN;
  const year = Number.isFinite(parsedYear) ? Math.min(2040, Math.max(2025, parsedYear)) : 2035;

  const rawZone = qs.get('zone');
  const zone: VientianeZoneId = rawZone === 'urban_core' ? 'urban_core' : 'prefecture';

  return {
    route,
    hasQuery: qIdx >= 0,
    scope,
    presetId,
    fallbackPresetId,
    rawPreset,
    year,
    lang,
    gwpProfile,
    zone,
    population: parseOptionalNumber(qs.get('pop'), 10_000, 10_000_000),
    areaKm2: parseOptionalNumber(qs.get('area'), 10, 50_000),
    mswTonsPerDay: parseOptionalNumber(qs.get('msw'), 50, 20_000),
    initialCapacityKt: parseOptionalNumber(qs.get('cap'), 50, 20_000),
    // Custom mode starts clean: reset inherited Phase-2 expansion unless
    // &phase2= is explicitly supplied.
    km32ExpansionPct:
      presetId === 'custom'
        ? parseOptionalNumber(qs.get('phase2'), 0, 250) ?? (qs.has('cap') ? 0 : undefined)
        : undefined,
    wteRatePct:
      presetId === 'custom' ? parseOptionalNumber(qs.get('wte'), 0, 60) : undefined,
  };
}

function buildShareQuery(
  scope: ScopeId,
  presetId: PresetId,
  year: number,
  lang: WorkspaceLang,
  gwpProfile: GwpProfile,
  params: SimulationParams,
): string {
  const qs = new URLSearchParams({
    scope,
    preset: presetId,
    year: String(year),
    lang,
    gwp: gwpProfile,
  });
  if (scope === 'vientiane') {
    const base =
      params.vientianeZone === 'urban_core'
        ? VIENTIANE_SPATIAL_BASELINES.urban_core
        : VIENTIANE_SPATIAL_BASELINES.prefecture;
    if (params.vientianeZone === 'urban_core') {
      qs.set('zone', 'urban_core');
    }
    if (Math.abs(params.population - base.population) > 1) {
      qs.set('pop', String(Math.round(params.population)));
    }
    if (Math.abs(params.areaKm2 - base.areaKm2) > 0.01) {
      qs.set('area', String(Math.round(params.areaKm2)));
    }
    if (Math.abs(params.mswTonsPerDay - base.mswTonsPerDay) > 0.5) {
      qs.set('msw', String(Math.round(params.mswTonsPerDay)));
    }
    if (Math.abs(params.initialCapacityKt - base.initialCapacityKt) > 1) {
      qs.set('cap', String(Math.round(params.initialCapacityKt)));
    }
    if (presetId === 'custom' && params.km32ExpansionPct > 0) {
      qs.set('phase2', String(Math.round(params.km32ExpansionPct)));
    }
    if (presetId === 'custom' && params.wteRatePct > 0) {
      qs.set('wte', String(Math.round(params.wteRatePct)));
    }
  }
  return qs.toString();
}

export interface SimulationContextValue {
  // Navigation (HashRouter compatible)
  route: PageRoute;
  navigate: (to: PageRoute) => void;
  copyShareLink: () => Promise<boolean>;
  // Localization & GWP basis
  lang: WorkspaceLang;
  setLang: (lang: WorkspaceLang) => void;
  gwpProfile: GwpProfile;
  setGwpProfile: (gwp: GwpProfile) => void;
  // Layout states
  sidebarCollapsed: boolean;
  setSidebarCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  mobileNavOpen: boolean;
  setMobileNavOpen: React.Dispatch<React.SetStateAction<boolean>>;
  inspectorOpen: boolean;
  setInspectorOpen: React.Dispatch<React.SetStateAction<boolean>>;
  inspectorMode: InspectorMode;
  setInspectorMode: React.Dispatch<React.SetStateAction<InspectorMode>>;
  commandModalOpen: boolean;
  setCommandModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  policyLabPresentationMode: boolean;
  setPolicyLabPresentationMode: React.Dispatch<React.SetStateAction<boolean>>;
  policyLabDarkMode: boolean;
  setPolicyLabDarkMode: React.Dispatch<React.SetStateAction<boolean>>;
  // Simulation inputs
  scope: ScopeId;
  setScope: (scope: ScopeId) => void;
  presetId: PresetId;
  params: SimulationParams;
  applyPreset: (id: Exclude<PresetId, 'custom'>) => void;
  applySpatialBaseline: (baseline: 'prefecture' | 'urban_core' | 'wb2025') => void;
  updateParam: <K extends keyof SimulationParams>(key: K, value: SimulationParams[K]) => void;
  resetToBaseline: () => void;
  // Timeline scrubber
  selectedYear: number;
  setSelectedYear: (year: number) => void;
  isPlaying: boolean;
  setIsPlaying: React.Dispatch<React.SetStateAction<boolean>>;
  // Spatial map selected pin (for deep links from Command Modal)
  selectedPinId: string;
  setSelectedPinId: (id: string) => void;
  // Derived simulation outputs
  run: SimulationRun;
  bauRun: SimulationRun;
  allPresetRuns: Record<Exclude<PresetId, 'custom'>, SimulationRun>;
  currentPoint: YearlySimulationPoint;
  // Export actions
  exportScenarioJson: () => void;
  exportTrajectoryCsv: () => void;
}

const SimulationContext = createContext<SimulationContextValue | null>(null);

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function applyParsedSpatialToParams(
  base: SimulationParams,
  parsed: ParsedHashState,
  qs: URLSearchParams,
): SimulationParams {
  const nextZone = qs.has('zone') ? parsed.zone : base.vientianeZone;
  const zoneDefaults =
    nextZone === 'urban_core'
      ? VIENTIANE_SPATIAL_BASELINES.urban_core
      : VIENTIANE_SPATIAL_BASELINES.prefecture;
  return {
    ...base,
    vientianeZone: nextZone,
    population:
      parsed.population ?? (qs.has('zone') ? zoneDefaults.population : base.population),
    areaKm2: parsed.areaKm2 ?? (qs.has('zone') ? zoneDefaults.areaKm2 : base.areaKm2),
    mswTonsPerDay:
      parsed.mswTonsPerDay ?? (qs.has('zone') ? zoneDefaults.mswTonsPerDay : base.mswTonsPerDay),
    initialCapacityKt:
      parsed.initialCapacityKt ??
      (qs.has('zone') ? zoneDefaults.initialCapacityKt : base.initialCapacityKt),
    // Custom cap redefines the void, so expansion resets unless &phase2= is set.
    ...(qs.has('phase2')
      ? {
          km32ExpansionPct: Math.min(250, Math.max(0, Number(qs.get('phase2')) || 0)),
        }
      : qs.has('cap')
        ? { km32ExpansionPct: 0 }
        : {}),
    ...(qs.has('wte')
      ? { wteRatePct: Math.min(60, Math.max(0, Number(qs.get('wte')) || 0)) }
      : {}),
  };
}

export function SimulationProvider({ children }: { children: React.ReactNode }) {
  const [initialHash] = useState<ParsedHashState>(parseHashState);
  const [route, setRoute] = useState<PageRoute>(initialHash.route);
  const [lang, setLang] = useState<WorkspaceLang>(initialHash.lang);
  const [gwpProfile, setGwpProfile] = useState<GwpProfile>(initialHash.gwpProfile);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [inspectorMode, setInspectorMode] = useState<InspectorMode>('presets');
  const [commandModalOpen, setCommandModalOpen] = useState(false);
  const [policyLabPresentationMode, setPolicyLabPresentationMode] = useState(false);
  const [policyLabDarkMode, setPolicyLabDarkMode] = useState(false);

  const [scope, setScope] = useState<ScopeId>(initialHash.scope);
  const [presetId, setPresetId] = useState<PresetId>(initialHash.presetId);
  const [params, setParams] = useState<SimulationParams>(() => {
    const isCustom = initialHash.presetId === 'custom';
    // Custom mode inherits a clean BAU baseline (expansion 0) instead of the
    // previous preset's Phase-2 expansion (e.g. moderate's 143%).
    const base = {
      ...(isCustom
        ? PRESET_ARTIFACTS.bau.params
        : PRESET_ARTIFACTS[initialHash.fallbackPresetId].params),
    };
    const zoneBase =
      initialHash.zone === 'urban_core'
        ? VIENTIANE_SPATIAL_BASELINES.urban_core
        : VIENTIANE_SPATIAL_BASELINES.prefecture;
    return {
      ...base,
      vientianeZone: initialHash.zone,
      population: initialHash.population ?? zoneBase.population,
      areaKm2: initialHash.areaKm2 ?? zoneBase.areaKm2,
      mswTonsPerDay: initialHash.mswTonsPerDay ?? zoneBase.mswTonsPerDay,
      initialCapacityKt: initialHash.initialCapacityKt ?? zoneBase.initialCapacityKt,
      ...(initialHash.km32ExpansionPct !== undefined
        ? { km32ExpansionPct: initialHash.km32ExpansionPct }
        : {}),
      ...(initialHash.wteRatePct !== undefined
        ? { wteRatePct: initialHash.wteRatePct }
        : {}),
    };
  });

  const [selectedYear, setSelectedYear] = useState<number>(initialHash.year);
  const [isPlaying, setIsPlaying] = useState(false);
  const [selectedPinId, setSelectedPinId] = useState<string>('pin-km32');

  // Sync HTML lang attribute
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // Sync HashRouter with browser hashchange without wiping spatial/custom state
  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHashState();
      setRoute(parsed.route);
      if (parsed.hasQuery) {
        const qs = new URLSearchParams(window.location.hash.split('?')[1] ?? '');
        if (qs.has('scope')) setScope(parsed.scope);
        if (qs.has('lang')) setLang(parsed.lang);
        if (qs.has('gwp')) setGwpProfile(parsed.gwpProfile);
        if (qs.has('year')) setSelectedYear(parsed.year);
        if (qs.has('preset') && parsed.rawPreset !== 'custom') {
          const calibratedId = parsed.fallbackPresetId;
          setPresetId(calibratedId);
          setParams((prev) =>
            applyParsedSpatialToParams(
              {
                ...PRESET_ARTIFACTS[calibratedId].params,
                vientianeZone: prev.vientianeZone,
                population: prev.population,
                areaKm2: prev.areaKm2,
                mswTonsPerDay: prev.mswTonsPerDay,
                initialCapacityKt: prev.initialCapacityKt,
              },
              parsed,
              qs,
            ),
          );
        } else if (
          qs.has('zone') ||
          qs.has('pop') ||
          qs.has('area') ||
          qs.has('msw') ||
          qs.has('cap') ||
          qs.has('phase2') ||
          qs.has('wte')
        ) {
          setParams((prev) => applyParsedSpatialToParams(prev, parsed, qs));
        }
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = useCallback(
    (to: PageRoute) => {
      setRoute(to);
      setMobileNavOpen(false);
      const qs = buildShareQuery(scope, presetId, selectedYear, lang, gwpProfile, params);
      const targetHash = `#${to}?${qs}`;
      if (window.location.hash !== targetHash) {
        window.location.hash = targetHash;
      }
    },
    [gwpProfile, lang, params, presetId, scope, selectedYear],
  );

  const copyShareLink = useCallback(async (): Promise<boolean> => {
    if (typeof window === 'undefined') return false;
    const qs = buildShareQuery(scope, presetId, selectedYear, lang, gwpProfile, params);
    const url = `${window.location.origin}${window.location.pathname}#${route}?${qs}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        return true;
      }
    } catch {
      // Fallback to textarea execCommand below
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = url;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  }, [gwpProfile, lang, params, presetId, route, scope, selectedYear]);

  // Global Cmd+K / Ctrl+K shortcut for Quick Jump Command Modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandModalOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Timeline playback loop
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setSelectedYear((prev) => {
        if (prev >= 2040) {
          return 2025;
        }
        return prev + 1;
      });
    }, 650);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  const applyPreset = useCallback((id: Exclude<PresetId, 'custom'>) => {
    setPresetId(id);
    setParams((prev) => ({
      ...PRESET_ARTIFACTS[id].params,
      vientianeZone: prev.vientianeZone,
      population: prev.population,
      areaKm2: prev.areaKm2,
      mswTonsPerDay: prev.mswTonsPerDay,
      initialCapacityKt: prev.initialCapacityKt,
    }));
  }, []);

  const applySpatialBaseline = useCallback(
    (baseline: 'prefecture' | 'urban_core' | 'wb2025') => {
      const target = VIENTIANE_SPATIAL_BASELINES[baseline];
      setScope('vientiane');
      if (baseline === 'wb2025') {
        setPresetId('custom');
      }
      setParams((prev) => ({
        ...prev,
        vientianeZone: target.vientianeZone,
        population: target.population,
        areaKm2: target.areaKm2,
        mswTonsPerDay: target.mswTonsPerDay,
        initialCapacityKt: target.initialCapacityKt,
        // wb2025 is a clean baseline, so drop any inherited Phase-2 expansion.
        ...(baseline === 'wb2025' ? { km32ExpansionPct: 0 } : {}),
      }));
    },
    [],
  );

  const updateParam = useCallback(
    <K extends keyof SimulationParams>(key: K, value: SimulationParams[K]) => {
      setPresetId('custom');
      setParams((prev) => ({
        ...prev,
        [key]: value,
        // Redefining the landfill capacity invalidates any Phase-2 expansion
        // inherited from the preset that was active before custom mode.
        ...(key === 'initialCapacityKt' ? { km32ExpansionPct: 0 } : {}),
      }));
    },
    []
  );

  const resetToBaseline = useCallback(() => {
    setPresetId('bau');
    setParams({ ...PRESET_ARTIFACTS.bau.params });
    setSelectedYear(2035);
  }, []);

  const cityBaseline = useMemo(
    () => ({
      vientianeZone: params.vientianeZone,
      population: params.population,
      areaKm2: params.areaKm2,
      mswTonsPerDay: params.mswTonsPerDay,
      initialCapacityKt: params.initialCapacityKt,
    }),
    [
      params.vientianeZone,
      params.population,
      params.areaKm2,
      params.mswTonsPerDay,
      params.initialCapacityKt,
    ],
  );

  const allPresetRuns = useMemo(() => {
    const withCity = (id: CalibratedPresetId) => ({
      ...PRESET_ARTIFACTS[id].params,
      ...cityBaseline,
    });
    return {
      bau: runSimulation(scope, withCity('bau'), 'bau', gwpProfile),
      moderate: runSimulation(scope, withCity('moderate'), 'moderate', gwpProfile),
      pwmp_lfg: runSimulation(scope, withCity('pwmp_lfg'), 'pwmp_lfg', gwpProfile),
      circular: runSimulation(scope, withCity('circular'), 'circular', gwpProfile),
      max_diversion: runSimulation(scope, withCity('max_diversion'), 'max_diversion', gwpProfile),
    };
  }, [cityBaseline, gwpProfile, scope]);

  const bauRun = allPresetRuns.bau;

  const run = useMemo(() => {
    const matchesPrefectureDefaults =
      cityBaseline.vientianeZone === 'prefecture' &&
      cityBaseline.mswTonsPerDay === PRESET_ARTIFACTS.bau.params.mswTonsPerDay &&
      cityBaseline.areaKm2 === PRESET_ARTIFACTS.bau.params.areaKm2 &&
      cityBaseline.population === PRESET_ARTIFACTS.bau.params.population &&
      cityBaseline.initialCapacityKt === PRESET_ARTIFACTS.bau.params.initialCapacityKt;
    if (presetId !== 'custom' && (matchesPrefectureDefaults || cityBaseline.vientianeZone === 'urban_core')) {
      return allPresetRuns[presetId];
    }
    return runSimulation(scope, params, presetId === 'custom' ? 'custom' : presetId, gwpProfile);
  }, [allPresetRuns, cityBaseline, gwpProfile, params, presetId, scope]);

  const currentPoint = useMemo(() => {
    const idx = Math.max(0, Math.min(SIMULATION_YEARS.length - 1, selectedYear - 2025));
    return run.series[idx];
  }, [run.series, selectedYear]);

  const exportScenarioJson = useCallback(() => {
    const boundary = describeBoundary({ scope: run.scope, params: run.params }, lang);
    const payload = {
      exportedAt: new Date().toISOString(),
      model: 'pheuangvichith/waste-simulator (Web Climate Platform)',
      scope: run.scope,
      boundary: {
        areaKind: boundary.areaKind,
        facilityKind: boundary.facilityKind,
        areaLabel: boundary.areaFull,
        facilityLabel: boundary.facilityFull,
        areaKm2: run.params.areaKm2,
        population: run.params.population,
        mswTonsPerDay: run.params.mswTonsPerDay,
        initialCapacityKt: run.params.initialCapacityKt,
      },
      presetId: run.presetId,
      selectedYear,
      params: run.params,
      summary: {
        unitGhg: run.unitGhg,
        gwpProfile,
        cumulativeAbatement2025To2040: Number(run.cumulativeAbatement2025To2040.toFixed(2)),
        km32BreachYear: run.km32BreachYear,
        warnings: run.warnings,
      },
      series: run.series,
    };
    triggerDownload(
      `waste-simulator-${run.scope}-${run.presetId}.json`,
      JSON.stringify(payload, null, 2),
      'application/json'
    );
  }, [gwpProfile, lang, run, selectedYear]);

  const exportTrajectoryCsv = useCallback(() => {
    const csv = simulationToCsv(run, gwpProfile);
    triggerDownload(`waste-simulator-${run.scope}-${run.presetId}-${gwpProfile.toLowerCase()}.csv`, csv, 'text/csv;charset=utf-8');
  }, [gwpProfile, run]);

  const value: SimulationContextValue = {
    route,
    navigate,
    copyShareLink,
    lang,
    setLang,
    gwpProfile,
    setGwpProfile,
    sidebarCollapsed,
    setSidebarCollapsed,
    mobileNavOpen,
    setMobileNavOpen,
    inspectorOpen,
    setInspectorOpen,
    inspectorMode,
    setInspectorMode,
    commandModalOpen,
    setCommandModalOpen,
    policyLabPresentationMode,
    setPolicyLabPresentationMode,
    policyLabDarkMode,
    setPolicyLabDarkMode,
    scope,
    setScope,
    presetId,
    params,
    applyPreset,
    applySpatialBaseline,
    updateParam,
    resetToBaseline,
    selectedYear,
    setSelectedYear,
    isPlaying,
    setIsPlaying,
    selectedPinId,
    setSelectedPinId,
    run,
    bauRun,
    allPresetRuns,
    currentPoint,
    exportScenarioJson,
    exportTrajectoryCsv,
  };

  return <SimulationContext.Provider value={value}>{children}</SimulationContext.Provider>;
}

export function useSimulation() {
  const ctx = useContext(SimulationContext);
  if (!ctx) throw new Error('useSimulation must be used within SimulationProvider');
  return ctx;
}
