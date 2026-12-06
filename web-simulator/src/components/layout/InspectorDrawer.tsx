import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, RotateCcw, Sliders, X } from 'lucide-react';
import { useSimulation } from '../../context/SimulationContext';
import { WORKSPACE_COPY } from '../../i18n/workspaceCopy';
import { PRESET_LIST } from '../../simulation/presets';
import { SimulationParams } from '../../simulation/types';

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

function CommitSlider({
  slider,
  committedValue,
  onCommit,
}: {
  slider: SliderDef;
  committedValue: number;
  onCommit: (val: number) => void;
}) {
  const [draft, setDraft] = useState<number | null>(null);
  const latestDraft = useRef<number | null>(null);

  useEffect(() => {
    latestDraft.current = null;
    setDraft(null);
  }, [committedValue]);

  const commit = useCallback(() => {
    const val = latestDraft.current;
    if (val === null) return;
    latestDraft.current = null;
    setDraft(null);
    if (val !== committedValue) {
      onCommit(val);
    }
  }, [committedValue, onCommit]);

  const val = draft ?? committedValue;
  const inputId = `slider-${slider.key}`;

  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={inputId} className="text-xs font-medium text-slate-700 leading-tight">
          {slider.label}
        </label>
        <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums shrink-0">
          {slider.step < 1 ? val.toFixed(1) : val}
          <span className="text-slate-500 font-normal ml-0.5">{slider.unit}</span>
        </span>
      </div>
      <input
        id={inputId}
        type="range"
        min={slider.min}
        max={slider.max}
        step={slider.step}
        value={val}
        onChange={(e) => {
          const next = Number(e.target.value);
          latestDraft.current = next;
          setDraft(next);
        }}
        onPointerDown={(e) => {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Ignore synthetic test pointers without active capture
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
        className="sim-slider w-full"
      />
      <div className="flex items-center justify-between text-[10px] text-slate-500">
        <span>{slider.hint}</span>
        <span className="font-mono tabular-nums">
          {slider.min}–{slider.max}
        </span>
      </div>
    </div>
  );
}

interface SliderDef {
  key: keyof SimulationParams;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  hint: string;
}

const SLIDER_GROUPS: Array<{ title: string; sliders: SliderDef[] }> = [
  {
    title: 'Collection & Sorting',
    sliders: [
      {
        key: 'collectionRatePct',
        label: 'Formal Collection Coverage',
        unit: '%',
        min: 40,
        max: 98,
        step: 1,
        hint: 'Municipal truck & transfer coverage',
      },
      {
        key: 'recyclingRatePct',
        label: 'Material Recycling Rate',
        unit: '%',
        min: 2,
        max: 45,
        step: 1,
        hint: 'Dry MRF + informal recovery share',
      },
      {
        key: 'compostingRatePct',
        label: 'Organic Composting / AD',
        unit: '%',
        min: 0,
        max: 50,
        step: 1,
        hint: 'Food & market waste diverted from landfill',
      },
    ],
  },
  {
    title: 'Treatment & Thermal',
    sliders: [
      {
        key: 'openBurningShareOfUncollectedPct',
        label: 'Open Burning of Uncollected',
        unit: '%',
        min: 5,
        max: 85,
        step: 1,
        hint: 'Drives PM2.5 & Black Carbon loading',
      },
      {
        key: 'lfgCapturePct',
        label: 'LFG Methane Capture',
        unit: '%',
        min: 0,
        max: 75,
        step: 1,
        hint: 'Active gas wells + flaring / power',
      },
    ],
  },
  {
    title: 'Growth & Dispersion Drivers',
    sliders: [
      {
        key: 'annualGrowthPct',
        label: 'Annual Waste Growth',
        unit: '%/yr',
        min: 0.5,
        max: 6.0,
        step: 0.1,
        hint: 'Population + urban GDP elasticity',
      },
      {
        key: 'km32ExpansionPct',
        label: 'KM32 Capacity Expansion',
        unit: '%',
        min: 0,
        max: 220,
        step: 5,
        hint: 'New engineered cells beyond 1,050 kt',
      },
      {
        key: 'mixingHeightM',
        label: 'Box Mixing Height (H)',
        unit: 'm',
        min: 250,
        max: 1200,
        step: 25,
        hint: 'Urban boundary layer inversion depth',
      },
      {
        key: 'windSpeedMs',
        label: 'Mean Wind Speed (u)',
        unit: 'm/s',
        min: 0.8,
        max: 5.0,
        step: 0.1,
        hint: 'Cross-basin ventilation velocity',
      },
    ],
  },
];

export function InspectorDrawer() {
  const {
    lang,
    gwpProfile,
    setGwpProfile,
    inspectorOpen,
    setInspectorOpen,
    inspectorMode,
    setInspectorMode,
    presetId,
    applyPreset,
    params,
    updateParam,
    resetToBaseline,
    currentPoint,
    run,
    allPresetRuns,
    selectedYear,
  } = useSimulation();

  if (!inspectorOpen) return null;

  const copy = WORKSPACE_COPY[lang];
  const { mass } = currentPoint;

  const massSegments = [
    { label: 'Landfilled', pct: mass.landfilledPct, color: '#475569' },
    { label: 'Recycled', pct: mass.recycledPct, color: '#2563EB' },
    { label: 'Composted', pct: mass.compostedPct, color: '#0D7A5F' },
    ...(mass.wtePct > 0.05 ? [{ label: 'WtE', pct: mass.wtePct, color: '#7C3AED' }] : []),
    { label: 'Open Burned', pct: mass.openBurnedPct, color: '#DC2626' },
    { label: 'Open Dump', pct: mass.uncollectedDumpedPct, color: '#D97706' },
  ];

  return (
    <aside
      aria-label="Simulation parameter inspector"
      className="fixed inset-y-0 right-0 z-40 flex w-80 max-w-[90vw] flex-col border-l border-slate-200 bg-[#F8FAFC] shadow-xl lg:static lg:z-auto lg:w-[330px] lg:shadow-none shrink-0"
    >
      {/* Inspector Header */}
      <div className="flex items-center justify-between h-14 px-4 border-b border-slate-200 bg-white shrink-0">
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-[#0D7A5F]" />
          <h2 className="font-display text-sm font-semibold text-slate-900">
            {copy.inspector.title}
          </h2>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={resetToBaseline}
            title="Reset parameters to BAU 2025"
            aria-label="Reset parameters to BAU 2025"
            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setInspectorOpen(false)}
            aria-label="Close inspector"
            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Dual-Tier Mode Toggle: Quick Presets vs Expert Lab */}
      <div className="px-4 py-3 border-b border-slate-200 bg-white shrink-0">
        <div
          role="tablist"
          aria-label="Parameter control tier"
          className="grid grid-cols-2 gap-1 rounded-md bg-slate-100 p-1 border border-slate-200"
        >
          <button
            type="button"
            role="tab"
            aria-selected={inspectorMode === 'presets'}
            onClick={() => setInspectorMode('presets')}
            className={`py-1.5 px-2 text-xs font-medium rounded-[5px] transition-colors whitespace-nowrap ${
              inspectorMode === 'presets'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {copy.inspector.quickPresets}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={inspectorMode === 'expert'}
            onClick={() => setInspectorMode('expert')}
            className={`py-1.5 px-2 text-xs font-medium rounded-[5px] transition-colors whitespace-nowrap ${
              inspectorMode === 'expert'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {copy.inspector.expertLab}
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
        {/* Closed-Loop Mass Balance Bar (Always Visible) */}
        <section aria-label="Closed-loop mass balance">
          <div className="flex items-baseline justify-between mb-1.5">
            <h3 className="text-xs font-semibold text-slate-800">
              Closed-Loop Mass Balance ({selectedYear})
            </h3>
            <span className="font-mono text-xs font-semibold text-[#0D7A5F] tabular-nums">
              {mass.closureSumPct.toFixed(1)}%
            </span>
          </div>
          <div
            className="flex h-3 w-full overflow-hidden rounded-sm bg-slate-200 border border-slate-300/70"
            role="img"
            aria-label={`Mass balance: ${mass.landfilledPct.toFixed(1)}% landfilled, ${mass.recycledPct.toFixed(1)}% recycled, ${mass.compostedPct.toFixed(1)}% composted, ${mass.openBurnedPct.toFixed(1)}% open burned, ${mass.uncollectedDumpedPct.toFixed(1)}% uncollected dump`}
          >
            {massSegments.map((seg) => (
              <div
                key={seg.label}
                style={{ width: `${Math.max(0, seg.pct)}%`, backgroundColor: seg.color }}
                title={`${seg.label}: ${seg.pct.toFixed(1)}%`}
              />
            ))}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-slate-600">
            {massSegments.map((seg) => (
              <div key={seg.label} className="flex items-center justify-between gap-1">
                <span className="flex items-center gap-1.5 truncate">
                  <span
                    className="h-2 w-2 rounded-[2px] shrink-0"
                    style={{ backgroundColor: seg.color }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{seg.label}</span>
                </span>
                <span className="font-mono font-medium text-slate-800 tabular-nums">
                  {seg.pct.toFixed(1)}%
                </span>
              </div>
            ))}
          </div>
        </section>

        <hr className="border-slate-200" />

        {/* Live Engineering Guardrail Warnings */}
        <section aria-label="Live guardrail warnings" className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-800">Engineering Guardrails</h3>
            <span className="font-mono text-[11px] text-slate-500 tabular-nums">
              {run.warnings.length === 0 ? 'All nominal' : `${run.warnings.length} active`}
            </span>
          </div>

          {run.warnings.length === 0 ? (
            <div className="flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50/70 p-2.5 text-xs text-emerald-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium">Mass balance &amp; capacity within bounds</p>
                <p className="text-[11px] text-emerald-800/90 mt-0.5">
                  No landfill breach or elevated dry-season waste ΔPM₂.₅ projected through 2040.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {run.warnings.map((w) => {
                const styleMap = {
                  critical: 'border-red-200 bg-red-50/80 text-red-950',
                  warning: 'border-amber-200 bg-amber-50/80 text-amber-950',
                  info: 'border-slate-200 bg-white text-slate-800',
                };
                const Icon = w.severity === 'info' ? Info : AlertTriangle;
                const iconColor =
                  w.severity === 'critical'
                    ? 'text-red-600'
                    : w.severity === 'warning'
                    ? 'text-amber-600'
                    : 'text-slate-500';
                return (
                  <div
                    key={w.id}
                    className={`flex items-start gap-2 rounded-md border p-2.5 text-xs ${styleMap[w.severity]}`}
                  >
                    <Icon className={`h-4 w-4 shrink-0 mt-0.5 ${iconColor}`} />
                    <div className="min-w-0">
                      <p className="font-medium leading-snug">{w.title}</p>
                      <p className="text-[11px] opacity-85 mt-0.5 leading-relaxed">{w.detail}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <hr className="border-slate-200" />

        {/* Mode Content: Quick Presets vs Expert Lab 3 Slider Groups */}
        {inspectorMode === 'presets' ? (
          <section aria-label="Calibrated Python-artifact presets" className="space-y-2.5">
            <div className="flex items-baseline justify-between">
              <h3 className="text-xs font-semibold text-slate-800">Calibrated Policy Presets</h3>
              <span className="text-[11px] text-slate-500">Python artifacts</span>
            </div>
            <div className="space-y-2">
              {PRESET_LIST.map((preset) => {
                const isSelected = presetId === preset.id;
                const pRun = allPresetRuns[preset.id];
                const end2040 = pRun.series[pRun.series.length - 1];
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset.id)}
                    aria-pressed={isSelected}
                    className={`w-full rounded-md border p-3 text-left transition-colors ${
                      isSelected
                        ? 'border-[#0D7A5F] bg-white ring-1 ring-[#0D7A5F]'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-xs font-semibold text-slate-900">
                        {preset.shortName}
                      </span>
                      <span
                        className="font-mono text-[11px] font-semibold tabular-nums"
                        style={{ color: preset.color }}
                      >
                        {end2040.ghgTotal.toFixed(1)} {pRun.unitGhg.split(' ')[0]}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600 leading-relaxed">
                      {preset.tagline}
                    </p>
                    <div className="mt-2 flex items-center gap-2 text-[10px] font-mono text-slate-500 tabular-nums">
                      <span>Col {( (end2040.mass.collectedTonnesYr / end2040.mass.totalTonnesYr) * 100 ).toFixed(0)}%</span>
                      <span aria-hidden="true">·</span>
                      <span>Div {(end2040.mass.recycledPct + end2040.mass.compostedPct).toFixed(0)}%</span>
                      <span aria-hidden="true">·</span>
                      <span>LFG {end2040.lfgCaptureActivePct.toFixed(0)}%</span>
                    </div>
                  </button>
                );
              })}
            </div>
            {presetId === 'custom' && (
              <p className="text-[11px] text-slate-500">
                Currently viewing a Custom Expert Lab configuration. Select any preset above to restore calibrated Python artifact parameters.
              </p>
            )}
          </section>
        ) : (
          <div className="space-y-5">
            <div className="rounded-md border border-slate-200 bg-white p-2.5 space-y-1.5">
              <div className="text-[11px] font-medium text-slate-700">
                {copy.inspector.gwpLabel}
              </div>
              <div
                role="group"
                aria-label={copy.inspector.gwpLabel}
                className="grid grid-cols-2 gap-1 rounded-md bg-slate-100 p-0.5 border border-slate-200"
              >
                <button
                  type="button"
                  onClick={() => setGwpProfile('AR5')}
                  aria-pressed={gwpProfile === 'AR5'}
                  className={`py-1 px-2 text-[11px] font-mono font-medium rounded-[4px] transition-colors whitespace-nowrap ${
                    gwpProfile === 'AR5'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {copy.inspector.ar5Label}
                </button>
                <button
                  type="button"
                  onClick={() => setGwpProfile('AR6')}
                  aria-pressed={gwpProfile === 'AR6'}
                  className={`py-1 px-2 text-[11px] font-mono font-medium rounded-[4px] transition-colors whitespace-nowrap ${
                    gwpProfile === 'AR6'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {copy.inspector.ar6Label}
                </button>
              </div>
            </div>

            {SLIDER_GROUPS.map((group) => (
              <fieldset key={group.title} className="space-y-3">
                <legend className="text-xs font-semibold text-slate-900 pb-1 border-b border-slate-200 w-full">
                  {group.title}
                </legend>
                {group.sliders.map((slider) => (
                  <CommitSlider
                    key={slider.key}
                    slider={slider}
                    committedValue={params[slider.key]}
                    onCommit={(nextVal) => updateParam(slider.key, nextVal)}
                  />
                ))}
                {group.title === 'Treatment & Thermal' && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-medium text-slate-700 leading-tight">
                        Cover Soil CH₄ Oxidation (OX)
                      </span>
                      <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {params.methaneOxidationPct >= 8 ? 10 : 0}%
                      </span>
                    </div>
                    <div
                      role="group"
                      aria-label="Cover Soil CH4 Oxidation"
                      className="grid grid-cols-2 gap-1 rounded-md bg-slate-100 p-0.5 border border-slate-200"
                    >
                      <button
                        type="button"
                        onClick={() => updateParam('methaneOxidationPct', 0)}
                        aria-pressed={params.methaneOxidationPct < 8}
                        className={`py-1 px-2 text-[11px] font-mono font-medium rounded-[4px] transition-colors ${
                          params.methaneOxidationPct < 8
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Unmanaged (0%)
                      </button>
                      <button
                        type="button"
                        onClick={() => updateParam('methaneOxidationPct', 10)}
                        aria-pressed={params.methaneOxidationPct >= 8}
                        className={`py-1 px-2 text-[11px] font-mono font-medium rounded-[4px] transition-colors ${
                          params.methaneOxidationPct >= 8
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Managed Cover (10%)
                      </button>
                    </div>
                    <div className="text-[10px] text-slate-500">
                      IPCC OX_DEFAULTS: unmanaged (0.00) vs managed soil cover (0.10)
                    </div>
                  </div>
                )}
              </fieldset>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
