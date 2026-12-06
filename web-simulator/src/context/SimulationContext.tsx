import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { GwpProfile } from '../engine/v2/types';
import type { WorkspaceLang } from '../i18n/workspaceCopy';
import { PRESET_ARTIFACTS, SIMULATION_YEARS } from '../simulation/presets';
import { runSimulation, simulationToCsv } from '../simulation/model';
import {
  InspectorMode,
  PageRoute,
  PresetId,
  ScopeId,
  SimulationParams,
  SimulationRun,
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

const VALID_PRESETS: CalibratedPresetId[] = ['bau', 'moderate', 'circular', 'max_diversion'];
const VALID_LANGS: WorkspaceLang[] = ['lo', 'en', 'th'];

interface ParsedHashState {
  route: PageRoute;
  hasQuery: boolean;
  scope: ScopeId;
  presetId: CalibratedPresetId;
  rawPreset: string | null;
  year: number;
  lang: WorkspaceLang;
  gwpProfile: GwpProfile;
}

function parseHashState(): ParsedHashState {
  if (typeof window === 'undefined') {
    return {
      route: '/',
      hasQuery: false,
      scope: 'vientiane',
      presetId: 'moderate',
      rawPreset: null,
      year: 2035,
      lang: 'en',
      gwpProfile: 'AR5',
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
  const presetId: CalibratedPresetId = VALID_PRESETS.includes(rawPreset as CalibratedPresetId)
    ? (rawPreset as CalibratedPresetId)
    : 'moderate';

  const rawYear = qs.get('year');
  const parsedYear = rawYear ? Number.parseInt(rawYear, 10) : Number.NaN;
  const year = Number.isFinite(parsedYear) ? Math.min(2040, Math.max(2025, parsedYear)) : 2035;

  return {
    route,
    hasQuery: qIdx >= 0,
    scope,
    presetId,
    rawPreset,
    year,
    lang,
    gwpProfile,
  };
}

function buildShareQuery(
  scope: ScopeId,
  presetId: PresetId,
  year: number,
  lang: WorkspaceLang,
  gwpProfile: GwpProfile,
): string {
  const qs = new URLSearchParams({
    scope,
    preset: presetId,
    year: String(year),
    lang,
    gwp: gwpProfile,
  });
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
  // Simulation inputs
  scope: ScopeId;
  setScope: (scope: ScopeId) => void;
  presetId: PresetId;
  params: SimulationParams;
  applyPreset: (id: Exclude<PresetId, 'custom'>) => void;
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

  const [scope, setScope] = useState<ScopeId>(initialHash.scope);
  const [presetId, setPresetId] = useState<PresetId>(initialHash.presetId);
  const [params, setParams] = useState<SimulationParams>(() => ({
    ...PRESET_ARTIFACTS[initialHash.presetId].params,
  }));

  const [selectedYear, setSelectedYear] = useState<number>(initialHash.year);
  const [isPlaying, setIsPlaying] = useState(false);
  const [selectedPinId, setSelectedPinId] = useState<string>('pin-km32');

  // Sync HTML lang attribute
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // Sync HashRouter with browser hashchange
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
          setPresetId(parsed.presetId);
          setParams({ ...PRESET_ARTIFACTS[parsed.presetId].params });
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
      const qs = buildShareQuery(scope, presetId, selectedYear, lang, gwpProfile);
      const targetHash = `#${to}?${qs}`;
      if (window.location.hash !== targetHash) {
        window.location.hash = targetHash;
      }
    },
    [gwpProfile, lang, presetId, scope, selectedYear],
  );

  const copyShareLink = useCallback(async (): Promise<boolean> => {
    if (typeof window === 'undefined') return false;
    const qs = buildShareQuery(scope, presetId, selectedYear, lang, gwpProfile);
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
  }, [gwpProfile, lang, presetId, route, scope, selectedYear]);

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
    setParams({ ...PRESET_ARTIFACTS[id].params });
  }, []);

  const updateParam = useCallback(
    <K extends keyof SimulationParams>(key: K, value: SimulationParams[K]) => {
      setPresetId('custom');
      setParams((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  const resetToBaseline = useCallback(() => {
    setPresetId('bau');
    setParams({ ...PRESET_ARTIFACTS.bau.params });
    setSelectedYear(2035);
  }, []);

  const allPresetRuns = useMemo(() => {
    return {
      bau: runSimulation(scope, PRESET_ARTIFACTS.bau.params, 'bau', gwpProfile),
      moderate: runSimulation(scope, PRESET_ARTIFACTS.moderate.params, 'moderate', gwpProfile),
      circular: runSimulation(scope, PRESET_ARTIFACTS.circular.params, 'circular', gwpProfile),
      max_diversion: runSimulation(
        scope,
        PRESET_ARTIFACTS.max_diversion.params,
        'max_diversion',
        gwpProfile,
      ),
    };
  }, [gwpProfile, scope]);

  const bauRun = allPresetRuns.bau;

  const run = useMemo(() => {
    if (presetId !== 'custom') {
      return allPresetRuns[presetId];
    }
    return runSimulation(scope, params, 'custom', gwpProfile);
  }, [allPresetRuns, gwpProfile, params, presetId, scope]);

  const currentPoint = useMemo(() => {
    const idx = Math.max(0, Math.min(SIMULATION_YEARS.length - 1, selectedYear - 2025));
    return run.series[idx];
  }, [run.series, selectedYear]);

  const exportScenarioJson = useCallback(() => {
    const payload = {
      exportedAt: new Date().toISOString(),
      model: 'pheuangvichith/waste-simulator (Web Climate Platform)',
      scope: run.scope,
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
  }, [gwpProfile, run, selectedYear]);

  const exportTrajectoryCsv = useCallback(() => {
    const csv = simulationToCsv(run);
    triggerDownload(`waste-simulator-${run.scope}-${run.presetId}.csv`, csv, 'text/csv;charset=utf-8');
  }, [run]);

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
    scope,
    setScope,
    presetId,
    params,
    applyPreset,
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
