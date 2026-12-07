import { useState, useRef, useEffect, useCallback } from 'react';
import {
  Check,
  ChevronRight,
  Download,
  Link2,
  Menu,
  PanelRightClose,
  PanelRightOpen,
  Search,
} from 'lucide-react';
import { useSimulation } from '../../context/SimulationContext';
import { WORKSPACE_COPY, WorkspaceLang } from '../../i18n/workspaceCopy';
import { describeBoundary } from '../../simulation/boundary';
import { PRESET_ARTIFACTS } from '../../simulation/presets';

const LANG_OPTIONS: Array<{ code: WorkspaceLang; label: string; ariaLabel: string }> = [
  { code: 'lo', label: 'LA', ariaLabel: 'Switch language to Lao' },
  { code: 'en', label: 'EN', ariaLabel: 'Switch language to English' },
  { code: 'th', label: 'TH', ariaLabel: 'Switch language to Thai' },
];

export function TopBar() {
  const {
    route,
    navigate,
    copyShareLink,
    lang,
    setLang,
    scope,
    setScope,
    params,
    presetId,
    setMobileNavOpen,
    inspectorOpen,
    setInspectorOpen,
    setCommandModalOpen,
    exportScenarioJson,
    exportTrajectoryCsv,
  } = useSimulation();

  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const exportRef = useRef<HTMLDivElement>(null);
  const copiedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  const handleCopyLink = useCallback(async () => {
    const ok = await copyShareLink();
    if (!ok) return;
    setCopied(true);
    if (copiedTimerRef.current !== null) {
      window.clearTimeout(copiedTimerRef.current);
    }
    copiedTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      copiedTimerRef.current = null;
    }, 2000);
  }, [copyShareLink]);

  const copy = WORKSPACE_COPY[lang];
  const currentNav = copy.routes[route] ?? copy.routes['/'];
  const isPolicyLab = route === '/policy-lab';
  const boundary = describeBoundary({ scope, params }, lang);
  const localBoundary = describeBoundary({ scope: 'vientiane', params }, lang);
  const presetLabel =
    presetId === 'custom' ? 'Custom Expert Run' : PRESET_ARTIFACTS[presetId].shortName;

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 lg:px-6">
      {/* Left Zone: Mobile menu + Breadcrumbs */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          aria-label="Open navigation menu"
          className="flex lg:hidden h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50"
        >
          <Menu className="h-4 w-4" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="hidden sm:inline hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
          >
            {copy.topBar.brand}
          </button>
          <ChevronRight className="hidden sm:inline h-3.5 w-3.5 text-slate-400 shrink-0" />
          <span className="hidden 2xl:inline text-slate-500 whitespace-nowrap shrink-0">
            {currentNav.group}
          </span>
          <ChevronRight className="hidden 2xl:inline h-3.5 w-3.5 text-slate-400 shrink-0" />
          <span className="font-display font-semibold text-sm text-slate-900 whitespace-nowrap truncate">
            {currentNav.label}
          </span>
        </nav>
      </div>

      {/* Center / Context Switcher + Quick Jump + Utilities */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Scope Context Switcher (compact toggle even on mobile) */}
        {!isPolicyLab && (
          <button
            type="button"
            onClick={() => setScope(scope === 'vientiane' ? 'global' : 'vientiane')}
            title={boundary.areaFull}
            className="flex sm:hidden h-8 items-center rounded-md border border-slate-200 bg-slate-100 px-2 text-[11px] font-medium text-slate-800 whitespace-nowrap shrink-0"
          >
            {scope === 'vientiane' ? localBoundary.areaShort : copy.topBar.global}
          </button>
        )}
        <div
          role="group"
          aria-label="Simulation geographic scope"
          className={`hidden ${isPolicyLab ? '' : 'sm:flex'} items-center rounded-md bg-slate-100 p-0.5 border border-slate-200`}
        >
          <button
            type="button"
            onClick={() => setScope('vientiane')}
            aria-pressed={scope === 'vientiane'}
            title={localBoundary.areaFull}
            className={`px-2.5 py-1 text-xs font-medium rounded-[5px] transition-colors whitespace-nowrap shrink-0 ${
              scope === 'vientiane'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {localBoundary.areaShort}
          </button>
          <button
            type="button"
            onClick={() => setScope('global')}
            aria-pressed={scope === 'global'}
            className={`px-2.5 py-1 text-xs font-medium rounded-[5px] transition-colors whitespace-nowrap shrink-0 ${
              scope === 'global'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {copy.topBar.global}
          </button>
        </div>

        {/* Active scenario quiet readout on ultra-wide */}
        <div className={`hidden ${isPolicyLab ? '' : '2xl:flex'} items-center gap-1.5 text-xs text-slate-500 whitespace-nowrap shrink-0 px-1`}>
          <span>{copy.topBar.scenario}:</span>
          <span className="font-medium text-slate-800">{presetLabel}</span>
        </div>

        {/* Quick Jump Command Modal Button */}
        <button
          type="button"
          onClick={() => setCommandModalOpen(true)}
          aria-label="Open quick jump command palette"
          className="flex h-9 items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
        >
          <Search className="h-3.5 w-3.5 text-slate-500" />
          <span className="hidden md:inline">{copy.topBar.quickJump}</span>
          <kbd className="hidden md:inline font-mono text-[10px] text-slate-500 border border-slate-300 bg-white rounded px-1 py-0.5">
            ⌘K
          </kbd>
        </button>

        {/* Shareable Link Copy Button */}
        <button
          type="button"
          onClick={handleCopyLink}
          aria-label={copied ? copy.topBar.copied : copy.topBar.copyLink}
          className={`flex h-9 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            copied
              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900'
          }`}
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
          <span className="hidden lg:inline">
            {copied ? copy.topBar.copied : copy.topBar.copyLink}
          </span>
        </button>

        {/* Global Language Segmented Pill Switcher (Always Visible) */}
        <div
          role="group"
          aria-label="Workspace language"
          className="flex items-center rounded-md bg-slate-100 p-0.5 border border-slate-200 shrink-0"
        >
          {LANG_OPTIONS.map((opt) => (
            <button
              key={opt.code}
              type="button"
              onClick={() => setLang(opt.code)}
              aria-pressed={lang === opt.code}
              aria-label={opt.ariaLabel}
              className={`px-2 py-1 text-[11px] font-mono font-semibold rounded-[5px] transition-colors whitespace-nowrap shrink-0 ${
                lang === opt.code
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Export Dropdown */}
        <div className={isPolicyLab ? 'hidden' : 'relative'} ref={exportRef}>
          <button
            type="button"
            onClick={() => setExportMenuOpen((prev) => !prev)}
            aria-expanded={exportMenuOpen}
            aria-haspopup="menu"
            className="flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{copy.topBar.exportBtn}</span>
          </button>
          {exportMenuOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-1.5 w-52 rounded-md border border-slate-200 bg-white py-1 shadow-md z-40"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  exportTrajectoryCsv();
                  setExportMenuOpen(false);
                }}
                className="flex w-full flex-col px-3 py-2 text-left hover:bg-slate-50 transition-colors"
              >
                <span className="text-xs font-medium text-slate-900">{copy.topBar.downloadCsv}</span>
                <span className="text-[11px] text-slate-500">{copy.topBar.downloadCsvSub}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  exportScenarioJson();
                  setExportMenuOpen(false);
                }}
                className="flex w-full flex-col px-3 py-2 text-left hover:bg-slate-50 transition-colors border-t border-slate-100"
              >
                <span className="text-xs font-medium text-slate-900">{copy.topBar.downloadJson}</span>
                <span className="text-[11px] text-slate-500">{copy.topBar.downloadJsonSub}</span>
              </button>
            </div>
          )}
        </div>

        {/* Contextual Inspector Toggle */}
        <button
          type="button"
          onClick={() => setInspectorOpen((prev) => !prev)}
          aria-expanded={inspectorOpen}
          aria-label={inspectorOpen ? 'Hide parameter inspector' : 'Show parameter inspector'}
          className={`${isPolicyLab ? 'hidden' : 'flex'} h-9 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            inspectorOpen
              ? 'bg-[#0D7A5F] text-white hover:bg-[#0B6650]'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          {inspectorOpen ? (
            <PanelRightClose className="h-3.5 w-3.5" />
          ) : (
            <PanelRightOpen className="h-3.5 w-3.5" />
          )}
          <span className="hidden md:inline">{copy.topBar.inspector}</span>
        </button>
      </div>
    </header>
  );
}
