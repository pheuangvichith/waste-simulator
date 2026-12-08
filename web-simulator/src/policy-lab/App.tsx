import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Globe2,
  ShieldCheck,
  SlidersHorizontal,
  Wind,
  Info,
  X,
} from 'lucide-react';
import { REAL_POLICY_LAB_ARTIFACTS } from './data/artifactsAdapter';
import { applyMcfTrapFix, runAllScenarios } from './engine/simulator';
import type {
  AnalysisTabId,
  CalibrationId,
  Language,
  ModelVersion,
  PolicyParams,
  ScenarioId,
  SpatialScopeId,
} from './engine/types';
import { useSimulation } from '../context/SimulationContext';
import { TRANSLATIONS } from './i18n/translations';
import { cn } from './lib/cn';
import { TopBar } from './components/TopBar';
import { HeroScenarioCards } from './components/HeroScenarioCards';
import { KpiSummaryStrip } from './components/KpiSummaryStrip';
import { PolicySidebar } from './components/PolicySidebar';
import { ExportModal } from './components/ExportModal';
import { EmissionsTab } from './components/tabs/EmissionsTab';
import { LandfillMassFlowTab } from './components/tabs/LandfillMassFlowTab';
import { Pm25SeasonalityTab } from './components/tabs/Pm25SeasonalityTab';
import { GlobalBenchmarkTab } from './components/tabs/GlobalBenchmarkTab';
import { ScientificAuditTab } from './components/tabs/ScientificAuditTab';

const artifacts = REAL_POLICY_LAB_ARTIFACTS;

export default function App() {
  const {
    lang: workspaceLang,
    gwpProfile,
    scope,
    setScope,
    setPolicyLabPresentationMode,
    setPolicyLabDarkMode,
  } = useSimulation();
  const lang: Language = workspaceLang;
  const [darkMode, setDarkMode] = useState(false);
  const [modelVersion, setModelVersion] = useState<ModelVersion>('v2.2.0');
  const [calibration, setCalibration] = useState<CalibrationId>('field_2024');
  const [spatialScope, setSpatialScope] = useState<SpatialScopeId>('prefecture');
  const [activeScenario, setActiveScenario] = useState<ScenarioId>('integrated');
  const [customParams, setCustomParams] = useState<PolicyParams>(() => ({
    ...artifacts.presets.integrated,
  }));
  const [activeTab, setActiveTab] = useState<AnalysisTabId>('emissions');
  const [presentationMode, setPresentationMode] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [disclaimerDismissed, setDisclaimerDismissed] = useState(false);

  const t = TRANSLATIONS[lang];

  // Policy Lab is Vientiane-only; keep the shared scope in sync so the URL
  // does not stay on scope=global when this page is open.
  useEffect(() => {
    if (scope === 'global') setScope('vientiane');
  }, [scope, setScope]);

  useLayoutEffect(() => {
    setPolicyLabPresentationMode(presentationMode);
    setPolicyLabDarkMode(darkMode);
  }, [darkMode, presentationMode, setPolicyLabDarkMode, setPolicyLabPresentationMode]);

  useLayoutEffect(() => () => {
    setPolicyLabPresentationMode(false);
    setPolicyLabDarkMode(false);
  }, [setPolicyLabDarkMode, setPolicyLabPresentationMode]);

  // Keyboard shortcuts: P toggles Presentation Mode, Escape closes overlays/presentation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        if (exportOpen) setExportOpen(false);
        else if (drawerOpen) setDrawerOpen(false);
        else if (presentationMode) setPresentationMode(false);
        return;
      }

      if (!isInput && (e.key === 'p' || e.key === 'P') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setPresentationMode((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen, exportOpen, presentationMode]);

  const activeParams: PolicyParams = useMemo(() => {
    if (activeScenario === 'custom') return customParams;
    return artifacts.presets[activeScenario];
  }, [activeScenario, customParams]);

  const simulationResults = useMemo(
    () =>
      runAllScenarios(customParams, artifacts, {
        calibration,
        spatialScope,
        modelVersion,
        gwpProfile,
      }),
    [calibration, customParams, gwpProfile, modelVersion, spatialScope],
  );

  const activeResult = simulationResults[activeScenario];
  const bauResult = simulationResults.bau;

  const handleSelectScenario = useCallback((id: ScenarioId) => {
    setActiveScenario(id);
    if (id !== 'custom') {
      setCustomParams({ ...artifacts.presets[id] });
    }
  }, []);

  const handleChangeParam = useCallback(
    <K extends keyof PolicyParams>(key: K, value: PolicyParams[K]) => {
      setCustomParams((prev) => ({
        ...(activeScenario === 'custom' ? prev : artifacts.presets[activeScenario]),
        [key]: value,
      }));
      setActiveScenario('custom');
    },
    [activeScenario],
  );

  const handleApplyMcfFix = useCallback(() => {
    const base = activeScenario === 'custom' ? customParams : artifacts.presets[activeScenario];
    setCustomParams(applyMcfTrapFix(base));
    setActiveScenario('custom');
  }, [activeScenario, customParams]);

  const handleResetPreset = useCallback(() => {
    const fallback = activeScenario === 'custom' ? 'integrated' : activeScenario;
    setActiveScenario(fallback);
    setCustomParams({ ...artifacts.presets[fallback] });
  }, [activeScenario]);

  const tabs: Array<{ id: AnalysisTabId; label: string; icon: typeof Activity }> = [
    { id: 'emissions', label: t.tabs.emissions, icon: Activity },
    { id: 'landfill', label: t.tabs.landfill, icon: BarChart3 },
    { id: 'pm25', label: t.tabs.pm25, icon: Wind },
    { id: 'benchmark', label: t.tabs.benchmark, icon: Globe2 },
    { id: 'audit', label: t.tabs.audit, icon: ShieldCheck },
  ];

  return (
    <div
      className={cn(
        'policy-lab-root min-h-full flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-150',
        darkMode && 'dark',
      )}
      data-presentation-mode={presentationMode ? 'true' : 'false'}
    >
      <TopBar
        t={t}
        modelVersion={modelVersion}
        onModelVersionChange={setModelVersion}
        calibration={calibration}
        onCalibrationChange={setCalibration}
        spatialScope={spatialScope}
        onSpatialScopeChange={setSpatialScope}
        exceedsP95={activeResult.exceedsP95Extrapolation}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((v) => !v)}
        presentationMode={presentationMode}
        onTogglePresentationMode={() => setPresentationMode((v) => !v)}
        onOpenExport={() => setExportOpen(true)}
      />

      {/* Split-Pane Main Shell */}
      <div className="flex-1 max-w-[1600px] w-full mx-auto flex">
        {/* Desktop Sticky Left Sidebar (>= 1280px, hidden in Presentation Mode) */}
        {!presentationMode && (
          <aside
            aria-label="Policy simulation controls"
            className="hidden xl:block w-[340px] shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sticky top-24 h-[calc(100dvh-9.5rem)]"
          >
            <PolicySidebar
              t={t}
              params={activeParams}
              pathways={activeResult.pathways}
              isMcfTrapActive={activeResult.isMcfTrapActive}
              onChangeParam={handleChangeParam}
              onApplyMcfFix={handleApplyMcfFix}
              onResetPreset={handleResetPreset}
            />
          </aside>
        )}

        {/* Right Fluid Workspace */}
        <div className="flex-1 min-w-0 p-4 lg:p-6 space-y-5">
          <HeroScenarioCards
            t={t}
            activeScenario={activeScenario}
            results={simulationResults}
            onSelectScenario={handleSelectScenario}
          />

          <KpiSummaryStrip
            t={t}
            active={activeResult}
            bau={bauResult}
            presentationMode={presentationMode}
          />

          <section
            aria-label="Policy Analysis Visualizations"
            className="scroll-mt-24 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
          >
            {/* Tab Bar */}
            <div
              role="tablist"
              aria-label="Analysis views"
              className="border-b border-slate-200 dark:border-slate-800 px-3 pt-2 flex flex-wrap items-center gap-1 bg-slate-50/60 dark:bg-slate-900"
            >
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isSelected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    id={`tab-${tab.id}`}
                    aria-selected={isSelected}
                    aria-controls={`panel-${tab.id}`}
                    onClick={() => setActiveTab(tab.id)}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                      isSelected
                        ? 'border-blue-600 text-blue-700 dark:text-blue-400 dark:border-blue-400 bg-white dark:bg-slate-900 rounded-t-lg'
                        : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200',
                    )}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Active Tab Panel */}
            <div
              role="tabpanel"
              id={`panel-${activeTab}`}
              aria-labelledby={`tab-${activeTab}`}
              className="scroll-mt-24 p-4 sm:p-5 lg:p-6"
            >
              {activeTab === 'emissions' && (
                <EmissionsTab
                  t={t}
                  lang={lang}
                  activeScenario={activeScenario}
                  results={simulationResults}
                  artifacts={artifacts}
                  spatialScope={spatialScope}
                  darkMode={darkMode}
                  presentationMode={presentationMode}
                />
              )}
              {activeTab === 'landfill' && (
                <LandfillMassFlowTab
                  t={t}
                  active={activeResult}
                  bau={bauResult}
                  artifacts={artifacts}
                  darkMode={darkMode}
                />
              )}
              {activeTab === 'pm25' && (
                <Pm25SeasonalityTab
                  t={t}
                  activeScenario={activeScenario}
                  results={simulationResults}
                  darkMode={darkMode}
                />
              )}
              {activeTab === 'benchmark' && (
                <GlobalBenchmarkTab
                  t={t}
                  activeScenario={activeScenario}
                  active={activeResult}
                  artifacts={artifacts}
                  darkMode={darkMode}
                />
              )}
              {activeTab === 'audit' && <ScientificAuditTab t={t} artifacts={artifacts} />}
            </div>
          </section>

          {!disclaimerDismissed && (
            <footer className="scroll-mt-24 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex items-center gap-2 min-w-0">
                <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>{t.directionalDisclaimer}</span>
              </div>
              <button
                type="button"
                onClick={() => setDisclaimerDismissed(true)}
                aria-label="Dismiss scientific disclaimer"
                className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </footer>
          )}
        </div>
      </div>

      {/* Tablet / Mobile Floating Policy Controls Button (< 1280px) */}
      {!presentationMode && (
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="xl:hidden fixed bottom-4 right-4 z-30 inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-lg transition-transform active:scale-95 cursor-pointer"
        >
          <SlidersHorizontal className="w-4 h-4" />
          <span>{t.sidebar.adjustSlidersBtn}</span>
        </button>
      )}

      {/* Tablet / Mobile Slide-Over Drawer */}
      {drawerOpen && (
        <div className="xl:hidden fixed inset-0 z-40 flex justify-end">
          <div
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
          />
          <aside
            aria-label="Policy controls drawer"
            className="relative z-10 w-full max-w-[360px] h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl"
          >
            <PolicySidebar
              t={t}
              params={activeParams}
              pathways={activeResult.pathways}
              isMcfTrapActive={activeResult.isMcfTrapActive}
              onChangeParam={handleChangeParam}
              onApplyMcfFix={handleApplyMcfFix}
              onResetPreset={handleResetPreset}
              isDrawer
              onCloseDrawer={() => setDrawerOpen(false)}
            />
          </aside>
        </div>
      )}

      {/* Export Snapshot & Report Modal */}
      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        t={t}
        active={activeResult}
        bau={bauResult}
        calibration={calibration}
        spatialScope={spatialScope}
        modelVersion={modelVersion}
        gwpProfile={gwpProfile}
        artifacts={artifacts}
      />
    </div>
  );
}
