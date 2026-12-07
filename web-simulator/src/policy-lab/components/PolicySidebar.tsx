import { AlertTriangle, ChevronDown, RotateCcw, Wrench, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PathwayShare, PolicyParams } from '../engine/types';
import type { Translations } from '../i18n/translations';
import { cn } from '../lib/cn';

const COMMIT_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
  'PageUp',
  'PageDown',
]);

function roundToSum100(values: number[]): number[] {
  const total = values.reduce((sum, value) => sum + value, 0);
  if (total === 0) return values;

  const quotas = values.map((value) => (value / total) * 100);
  const rounded = quotas.map(Math.floor);
  const remaining = 100 - rounded.reduce((sum, value) => sum + value, 0);
  const remainders = quotas
    .map((quota, index) => ({ index, fraction: quota - rounded[index] }))
    .sort((a, b) => b.fraction - a.fraction);

  for (const { index } of remainders.slice(0, remaining)) {
    rounded[index] += 1;
  }
  return rounded;
}

interface PolicySidebarProps {
  t: Translations;
  params: PolicyParams;
  pathways: PathwayShare[];
  isMcfTrapActive: boolean;
  onChangeParam: <K extends keyof PolicyParams>(key: K, value: PolicyParams[K]) => void;
  onApplyMcfFix: () => void;
  onResetPreset: () => void;
  isDrawer?: boolean;
  onCloseDrawer?: () => void;
}

interface SliderControlProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  accent?: 'default' | 'purple' | 'emerald';
  onChange: (val: number) => void;
}

function SliderControl({
  id,
  label,
  value,
  min,
  max,
  step,
  unit,
  accent = 'default',
  onChange,
}: SliderControlProps) {
  const [draft, setDraft] = useState<number | null>(null);
  const latestDraft = useRef<number | null>(null);

  useEffect(() => {
    latestDraft.current = null;
    setDraft(null);
  }, [value]);

  const commit = useCallback(() => {
    const next = latestDraft.current;
    if (next === null) return;
    latestDraft.current = null;
    setDraft(null);
    if (next !== value) {
      onChange(next);
    }
  }, [onChange, value]);

  const activeVal = draft ?? value;
  const displayVal = step < 1 ? activeVal.toFixed(2) : Math.round(activeVal).toString();
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <label htmlFor={id} className="text-slate-700 dark:text-slate-300 font-medium leading-tight">
          {label}
        </label>
        <span
          className={cn(
            'font-mono tabular-nums font-semibold shrink-0',
            accent === 'purple'
              ? 'text-purple-700 dark:text-purple-400'
              : accent === 'emerald'
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-slate-900 dark:text-slate-100',
          )}
        >
          {displayVal}
          {unit}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={activeVal}
        onChange={(e) => {
          const next = parseFloat(e.target.value);
          latestDraft.current = next;
          setDraft(next);
        }}
        onPointerDown={(e) => {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Ignore synthetic pointers
          }
        }}
        onPointerUp={commit}
        onTouchEnd={commit}
        onBlur={commit}
        onPointerCancel={() => {
          latestDraft.current = null;
          setDraft(null);
        }}
        onKeyUp={(e) => {
          if (COMMIT_KEYS.has(e.key)) commit();
        }}
        className="policy-slider"
      />
      <div className="flex justify-between text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-300">
        <span>
          {min}
          {unit}
        </span>
        <span>
          {max}
          {unit}
        </span>
      </div>
    </div>
  );
}

export function PolicySidebar({
  t,
  params,
  pathways,
  isMcfTrapActive,
  onChangeParam,
  onApplyMcfFix,
  onResetPreset,
  isDrawer = false,
  onCloseDrawer,
}: PolicySidebarProps) {
  const [openGroups, setOpenGroups] = useState({
    collection: true,
    diversion: true,
    landfill: true,
  });

  const toggleGroup = (key: keyof typeof openGroups) => {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Group pathways into clean segments for the compact Closed-Loop Mass Balance bar
  const divertedPct = pathways
    .filter((p) => ['recycled', 'composted', 'anaerobic_digestion'].includes(p.id))
    .reduce((a, b) => a + b.pct, 0);
  const wtePct = pathways
    .filter((p) => p.id === 'wte')
    .reduce((a, b) => a + b.pct, 0);
  const sanitaryPct = pathways
    .filter((p) => ['sanitary_lfg_captured', 'sanitary_vented'].includes(p.id))
    .reduce((a, b) => a + b.pct, 0);
  const openDumpPct = pathways
    .filter((p) => p.id === 'controlled_open_dump')
    .reduce((a, b) => a + b.pct, 0);
  const uncollectedPct = pathways
    .filter((p) => ['uncollected_open_burned', 'uncollected_dumped'].includes(p.id))
    .reduce((a, b) => a + b.pct, 0);
  const [divertedLabel, wteLabel, sanitaryLabel, openDumpLabel, uncollectedLabel] = roundToSum100([
    divertedPct, wtePct, sanitaryPct, openDumpPct, uncollectedPct,
  ]);

  return (
    <div className="flex flex-col h-full">
      {/* Sidebar Header */}
      <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
            {t.sidebar.title}
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-300">
            Closed-Loop IPCC Tier-2 Parameters
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onResetPreset}
            title={t.sidebar.resetPreset}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
          {isDrawer && onCloseDrawer && (
            <button
              type="button"
              onClick={onCloseDrawer}
              aria-label={t.sidebar.closeControls}
              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="p-4 space-y-4 overflow-y-auto flex-1">
        {/* Closed-Loop Mass Balance Indicator */}
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {t.sidebar.massBalanceTitle}
            </span>
            <span className="font-mono tabular-nums text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              {t.sidebar.massBalanceTotal}
            </span>
          </div>

          <div
            className="h-2.5 w-full rounded-full overflow-hidden flex bg-slate-200 dark:bg-slate-700"
            aria-label="Closed-loop 100% waste pathway mass balance"
          >
            <div
              style={{ width: `${divertedPct}%` }}
              className="bg-emerald-600 h-full transition-all duration-150"
              title={`Diverted (Recycle/Compost/AD): ${divertedPct.toFixed(1)}%`}
            />
            <div
              style={{ width: `${wtePct}%` }}
              className="bg-sky-600 h-full transition-all duration-150"
              title={`Waste-to-Energy (WtE): ${wtePct.toFixed(1)}%`}
            />
            <div
              style={{ width: `${sanitaryPct}%` }}
              className="bg-blue-600 h-full transition-all duration-150"
              title={`Sanitary Landfill: ${sanitaryPct.toFixed(1)}%`}
            />
            <div
              style={{ width: `${openDumpPct}%` }}
              className="bg-amber-500 h-full transition-all duration-150"
              title={`KM32 Legacy Dump: ${openDumpPct.toFixed(1)}%`}
            />
            <div
              style={{ width: `${uncollectedPct}%` }}
              className="bg-red-600 h-full transition-all duration-150"
              title={`Uncollected & Overflow Burned/Dumped: ${uncollectedPct.toFixed(1)}%`}
            />
          </div>

          <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[10px] text-slate-600 dark:text-slate-300 font-mono tabular-nums">
            <span className="flex items-center justify-between">
              <span className="truncate">Diverted</span>
              <strong className="text-emerald-700 dark:text-emerald-400">{divertedLabel}%</strong>
            </span>
            <span className="flex items-center justify-between">
              <span className="truncate">WtE</span>
              <strong className="text-sky-700 dark:text-sky-400">{wteLabel}%</strong>
            </span>
            <span className="flex items-center justify-between">
              <span className="truncate">Sanitary</span>
              <strong className="text-blue-700 dark:text-blue-400">{sanitaryLabel}%</strong>
            </span>
            <span className="flex items-center justify-between">
              <span className="truncate">KM32 Dump</span>
              <strong className="text-amber-700 dark:text-amber-400">{openDumpLabel}%</strong>
            </span>
            <span className="flex items-center justify-between col-span-2">
              <span className="truncate">Uncollected / Burned</span>
              <strong className="text-red-700 dark:text-red-400">{uncollectedLabel}%</strong>
            </span>
          </div>
        </div>

        {/* Dynamic MCF Trap Warning Callout */}
        {isMcfTrapActive && (
          <div
            role="alert"
            data-testid="mcf-trap-callout"
            className="rounded-lg border border-purple-300 dark:border-purple-800 bg-purple-50 dark:bg-purple-950/50 p-3 space-y-2.5"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-purple-700 dark:text-purple-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-xs font-bold text-purple-900 dark:text-purple-200">
                  {t.sidebar.mcfAlertTitle}
                </h3>
                <p className="text-[11px] leading-relaxed text-purple-800 dark:text-purple-300">
                  {t.sidebar.mcfAlertBody}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onApplyMcfFix}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-purple-700 hover:bg-purple-800 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>{t.sidebar.mcfFixButton}</span>
            </button>
          </div>
        )}

        {/* Group 1: Collection & Open Burning */}
        <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <button
            type="button"
            onClick={() => toggleGroup('collection')}
            aria-expanded={openGroups.collection}
            className="w-full px-3.5 py-2.5 flex items-center justify-between bg-slate-50/70 dark:bg-slate-800/40 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
          >
            <span>01. {t.sidebar.groupCollection}</span>
            <ChevronDown
              className={cn(
                'w-4 h-4 text-slate-400 transition-transform duration-150',
                openGroups.collection && 'rotate-180'
              )}
            />
          </button>
          {openGroups.collection && (
            <div className="p-3.5 space-y-4 bg-white dark:bg-slate-900">
              <SliderControl
                id="slider-collection-rate"
                label={t.sidebar.collectionRate}
                value={params.collectionRate}
                min={20}
                max={100}
                step={1}
                unit="%"
                onChange={(v) => onChangeParam('collectionRate', v)}
              />
              <SliderControl
                id="slider-burning-reduction"
                label={t.sidebar.openBurningReduction}
                value={params.openBurningReduction}
                min={0}
                max={100}
                step={1}
                unit="%"
                accent="emerald"
                onChange={(v) => onChangeParam('openBurningReduction', v)}
              />
            </div>
          )}
        </div>

        {/* Group 2: Source Diversion */}
        <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <button
            type="button"
            onClick={() => toggleGroup('diversion')}
            aria-expanded={openGroups.diversion}
            className="w-full px-3.5 py-2.5 flex items-center justify-between bg-slate-50/70 dark:bg-slate-800/40 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
          >
            <span>02. {t.sidebar.groupDiversion}</span>
            <ChevronDown
              className={cn(
                'w-4 h-4 text-slate-400 transition-transform duration-150',
                openGroups.diversion && 'rotate-180'
              )}
            />
          </button>
          {openGroups.diversion && (
            <div className="p-3.5 space-y-4 bg-white dark:bg-slate-900">
              <SliderControl
                id="slider-recycling-rate"
                label={t.sidebar.recyclingRate}
                value={params.recyclingRate}
                min={0}
                max={45}
                step={1}
                unit="%"
                accent="emerald"
                onChange={(v) => onChangeParam('recyclingRate', v)}
              />
              <SliderControl
                id="slider-compost-ad"
                label={t.sidebar.compostAdRate}
                value={params.compostAdRate}
                min={0}
                max={65}
                step={1}
                unit="%"
                accent="emerald"
                onChange={(v) => onChangeParam('compostAdRate', v)}
              />
              <SliderControl
                id="slider-wte-share"
                label={t.sidebar.wteShare}
                value={params.wteShare}
                min={0}
                max={40}
                step={1}
                unit="%"
                onChange={(v) => onChangeParam('wteShare', v)}
              />
            </div>
          )}
        </div>

        {/* Group 3: Landfill Engineering (KM32) */}
        <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <button
            type="button"
            onClick={() => toggleGroup('landfill')}
            aria-expanded={openGroups.landfill}
            className="w-full px-3.5 py-2.5 flex items-center justify-between bg-slate-50/70 dark:bg-slate-800/40 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
          >
            <span>03. {t.sidebar.groupLandfill}</span>
            <ChevronDown
              className={cn(
                'w-4 h-4 text-slate-400 transition-transform duration-150',
                openGroups.landfill && 'rotate-180'
              )}
            />
          </button>
          {openGroups.landfill && (
            <div className="p-3.5 space-y-4 bg-white dark:bg-slate-900">
              <SliderControl
                id="slider-sanitary-share"
                label={t.sidebar.sanitaryLandfillShare}
                value={params.sanitaryLandfillShare}
                min={0}
                max={100}
                step={1}
                unit="%"
                accent={isMcfTrapActive ? 'purple' : 'default'}
                onChange={(v) => onChangeParam('sanitaryLandfillShare', v)}
              />
              <SliderControl
                id="slider-lfg-capture"
                label={t.sidebar.lfgCaptureEfficiency}
                value={params.lfgCaptureEfficiency}
                min={0}
                max={85}
                step={1}
                unit="%"
                accent="emerald"
                onChange={(v) => onChangeParam('lfgCaptureEfficiency', v)}
              />
              <SliderControl
                id="slider-phase2-capacity"
                label={t.sidebar.phase2CapacityMt}
                value={params.phase2CapacityMt}
                min={0}
                max={2.5}
                step={0.05}
                unit=" Mt"
                onChange={(v) => onChangeParam('phase2CapacityMt', v)}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
