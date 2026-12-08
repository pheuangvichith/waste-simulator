import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Minus,
  Plus,
  RotateCcw,
  Sliders,
  X,
} from 'lucide-react';
import { useSimulation } from '../../context/SimulationContext';
import { WORKSPACE_COPY } from '../../i18n/workspaceCopy';
import { clamp } from '../../simulation/model';
import { PRESET_LIST, VIENTIANE_SPATIAL_BASELINES } from '../../simulation/presets';

const VTE_COMPOSITION: Record<string, number> = {
  food: 0.443,
  garden: 0.167,
  wood: 0.06,
  paper: 0.088,
  textiles: 0.04,
  plastic: 0.121,
  other_inert: 0.081,
};

const VTE_BASE_INFORMAL: Record<string, number> = {
  plastic: 0.35,
  paper: 0.3,
  other_inert: 0.3,
  textiles: 0.1,
};

function computeBaselineRecycledFrac(recyclingRatePct: number): number {
  const scaleInf = clamp(clamp(recyclingRatePct, 0, 60) / 100 / 0.11, 0, 4.1);
  let frac = 0;
  for (const [k, baseInf] of Object.entries(VTE_BASE_INFORMAL)) {
    frac += (VTE_COMPOSITION[k] ?? 0) * clamp(baseInf * scaleInf, 0, 0.85);
  }
  return frac;
}

function QuantityStepper({
  id,
  label,
  unit,
  value,
  min,
  max,
  step,
  decimals = 0,
  liveMeta,
  onCommit,
}: {
  id: string;
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  step: number;
  decimals?: number;
  liveMeta: string;
  onCommit: (next: number) => void;
}) {
  const formatted = decimals > 0 ? value.toFixed(decimals) : String(Math.round(value));
  const [draft, setDraft] = useState(formatted);

  useEffect(() => {
    setDraft(decimals > 0 ? value.toFixed(decimals) : String(Math.round(value)));
  }, [value, decimals]);

  const commitDraft = () => {
    const parsed = Number.parseFloat(draft.replace(/,/g, ''));
    if (!Number.isFinite(parsed)) {
      setDraft(formatted);
      return;
    }
    const next = clamp(parsed, min, max);
    if (Math.abs(next - value) > 1e-6) {
      onCommit(next);
    } else {
      setDraft(decimals > 0 ? next.toFixed(decimals) : String(Math.round(next)));
    }
  };

  const bump = (delta: number) => {
    const next = clamp(value + delta, min, max);
    onCommit(Number(next.toFixed(Math.max(decimals, 2))));
  };

  return (
    <div className="rounded-md border border-slate-200 bg-white p-2.5 space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-xs font-medium text-slate-800 leading-tight">
          {label}
        </label>
        <span className="font-mono text-[10px] text-slate-500 shrink-0">{unit}</span>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => bump(-step)}
          aria-label={`Decrease ${label}`}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 active:bg-slate-200 transition-colors"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <input
          id={id}
          type="number"
          step={step}
          min={min}
          max={max}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitDraft}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commitDraft();
              (e.currentTarget as HTMLInputElement).blur();
            }
          }}
          className="h-7 w-full min-w-0 rounded border border-slate-200 bg-white px-2 text-center font-mono text-xs font-semibold text-slate-900 tabular-nums focus:border-[#0D7A5F] focus:outline-none"
        />
        <button
          type="button"
          onClick={() => bump(step)}
          aria-label={`Increase ${label}`}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 active:bg-slate-200 transition-colors"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="font-mono text-[10px] text-slate-500 leading-snug tabular-nums">
        {liveMeta}
      </div>
    </div>
  );
}

export function InspectorDrawer() {
  const {
    lang,
    scope,
    gwpProfile,
    setGwpProfile,
    inspectorOpen,
    setInspectorOpen,
    inspectorMode,
    setInspectorMode,
    presetId,
    applyPreset,
    applySpatialBaseline,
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

  // Derived baseline daily quantities for quantity-first inputs
  const mswBaseTpd = Math.max(10, params.mswTonsPerDay);
  const popDensity = params.population / Math.max(1, params.areaKm2);
  const wasteDensityKgKm2Day = (mswBaseTpd * 1000) / Math.max(1, params.areaKm2);

  const recFrac = computeBaselineRecycledFrac(params.recyclingRatePct);
  const recTpd = mswBaseTpd * recFrac;
  const maxRecFrac = computeBaselineRecycledFrac(60);
  const maxRecTpd = Math.max(1, mswBaseTpd * maxRecFrac);
  const postRecTpd = Math.max(1, mswBaseTpd - recTpd);

  const collectedTpd = postRecTpd * (clamp(params.collectionRatePct, 10, 100) / 100);
  const uncollectedTpd = Math.max(1, postRecTpd - collectedTpd);
  const collectedBioTpd = Math.max(1, collectedTpd * (VTE_COMPOSITION.food + VTE_COMPOSITION.garden));
  const compostTpd = collectedBioTpd * (clamp(params.compostingRatePct, 0, 85) / 100);
  const openBurnTpd = uncollectedTpd * (clamp(params.openBurningShareOfUncollectedPct, 0, 100) / 100);
  const expansionKt = (params.initialCapacityKt * clamp(params.km32ExpansionPct, 0, 250)) / 100;

  return (
    <aside
      aria-label="Simulation parameter inspector"
      className="fixed inset-y-0 right-0 z-40 flex w-80 max-w-[90vw] flex-col border-l border-slate-200 bg-[#F8FAFC] shadow-xl lg:static lg:z-auto lg:w-[340px] lg:shadow-none shrink-0"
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

      {/* Dual-Tier Mode Toggle */}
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

        {/* Mode Content: Quick Presets vs Quantity-First Expert Inputs */}
        {inspectorMode === 'presets' ? (
          <section aria-label="Calibrated Python-artifact presets" className="space-y-2.5">
            <div className="flex items-baseline justify-between">
              <h3 className="text-xs font-semibold text-slate-800">
                {scope === 'global' ? 'Global Policy Scenarios' : 'Calibrated Policy Presets'}
              </h3>
              <span className="text-[11px] text-slate-500">
                {scope === 'global' ? '112-country mean' : 'Python artifacts'}
              </span>
            </div>
            <div className="space-y-2">
              {PRESET_LIST.map((preset) => {
                const isSelected = presetId === preset.id;
                const pRun = allPresetRuns[preset.id];
                const end2040 = pRun.series[pRun.series.length - 1];
                const globalTaglineMap: Record<string, string> = {
                  bau: 'Global 112-country non-microstate baseline (~2.24 Gt/yr MSW, ~78% collection, ~17% recycling, ~12% open burn).',
                  moderate: 'Global sanitary landfill expansion (≥84% collection, deep anaerobic cells) without LFG capture — triggers MCF Trap.',
                  pwmp_lfg: 'Global sanitary landfill expansion with 50% LFG capture and reduced uncollected open burning.',
                  circular: 'Global integrated circular package (90% collection, 40% bio diversion, 12% uncollected burn, 55% LFG).',
                  max_diversion: 'Global zero-overflow diversion (94% collection, 55% bio, 25% WtE, 65% LFG, expanded engineered void).',
                };
                const description = scope === 'global' ? (globalTaglineMap[preset.id] ?? preset.tagline) : preset.tagline;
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
                      {description}
                    </p>
                    <div className="mt-2 flex items-center gap-2 text-[10px] font-mono text-slate-500 tabular-nums">
                      <span>
                        Col {((end2040.mass.collectedTonnesYr / end2040.mass.totalTonnesYr) * 100).toFixed(0)}%
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Div {(end2040.mass.recycledPct + end2040.mass.compostedPct).toFixed(0)}%
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>LFG {end2040.lfgCaptureActivePct.toFixed(0)}%</span>
                    </div>
                  </button>
                );
              })}
            </div>
            {presetId === 'custom' && (
              <p className="text-[11px] text-slate-500">
                Currently viewing a Custom Quantity configuration. Select any preset above to restore calibrated parameters.
              </p>
            )}
          </section>
        ) : (
          <div className="space-y-5">
            {/* GWP Profile Toggle */}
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

            {/* Area & Hypothetical Baseline Inputs */}
            {scope === 'global' ? (
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600 leading-relaxed">
                <strong className="text-slate-900 block mb-0.5">Global 112-Country Weighted Baseline</strong>
                Active scope uses global non-microstate averages (~2.24 Gt/yr MSW, 77.8% formal collection, 16.7% recycling, 12.4% open burning, 1.63%/yr growth). Switch to Vientiane in the top bar to edit city area or KM32 void.
              </div>
            ) : (
              <fieldset className="space-y-2.5">
                <legend className="text-xs font-semibold text-slate-900 pb-1 border-b border-slate-200 w-full">
                  Area Baseline &amp; Population Density
                </legend>

                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'prefecture', label: '3,920 km²' },
                      { id: 'urban_core', label: '348 km²' },
                      { id: 'wb2025', label: 'WB PWMP 2025' },
                    ] as const
                  ).map((item) => {
                    const b = VIENTIANE_SPATIAL_BASELINES[item.id];
                    const active =
                      params.vientianeZone === b.vientianeZone &&
                      Math.abs(params.mswTonsPerDay - b.mswTonsPerDay) < 0.5 &&
                      Math.abs(params.areaKm2 - b.areaKm2) < 0.5;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => applySpatialBaseline(item.id)}
                        aria-pressed={active}
                        className={`rounded border px-1.5 py-1 font-mono text-[10px] font-medium transition-colors ${
                          active
                            ? 'border-[#0D7A5F] bg-[#0D7A5F]/10 text-[#0D7A5F]'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>

                <div className="rounded-md border border-slate-200 bg-slate-100/70 px-2.5 py-2 font-mono text-[11px] text-slate-700 flex items-center justify-between gap-2 tabular-nums">
                  <span>Pop: {popDensity.toFixed(0)} /km²</span>
                  <span aria-hidden="true">·</span>
                  <span>MSW: {wasteDensityKgKm2Day.toFixed(1)} kg/km²/d</span>
                </div>

                <QuantityStepper
                  id="input-population"
                  label="Population"
                  unit="people"
                  value={params.population}
                  min={10000}
                  max={20000000}
                  step={25000}
                  liveMeta={`${(params.mswTonsPerDay * 1000 / Math.max(1, params.population)).toFixed(2)} kg/cap/day at current MSW`}
                  onCommit={(v) => updateParam('population', Math.round(v))}
                />

                <QuantityStepper
                  id="input-area-km2"
                  label="Area Boundary"
                  unit="km²"
                  value={params.areaKm2}
                  min={10}
                  max={50000}
                  step={50}
                  liveMeta={`Box fetch √A = ${Math.sqrt(params.areaKm2).toFixed(1)} km`}
                  onCommit={(v) => updateParam('areaKm2', v)}
                />

                <QuantityStepper
                  id="input-msw-tpd"
                  label="Total Generated MSW"
                  unit="t/day"
                  value={params.mswTonsPerDay}
                  min={50}
                  max={25000}
                  step={25}
                  liveMeta={`${(params.mswTonsPerDay * 365).toLocaleString(undefined, { maximumFractionDigits: 0 })} t/yr at Year 0`}
                  onCommit={(v) => updateParam('mswTonsPerDay', v)}
                />

                <QuantityStepper
                  id="input-init-cap"
                  label="KM32 Remaining Void"
                  unit="kt"
                  value={params.initialCapacityKt}
                  min={50}
                  max={20000}
                  step={50}
                  liveMeta={`${(params.initialCapacityKt / 1000).toFixed(2)} Mt remaining before expansion`}
                  onCommit={(v) => updateParam('initialCapacityKt', v)}
                />
              </fieldset>
            )}

            {/* Policy Quantities (t/day instead of dragging % sliders) */}
            <fieldset className="space-y-2.5">
              <legend className="text-xs font-semibold text-slate-900 pb-1 border-b border-slate-200 w-full">
                Collection &amp; Diversion Quantities
              </legend>

              <QuantityStepper
                id="input-collection-tpd"
                label="Formal Collection Volume"
                unit="t/day (Yr 0 scale)"
                value={collectedTpd}
                min={postRecTpd * 0.1}
                max={postRecTpd * 0.98}
                step={10}
                decimals={1}
                liveMeta={`${params.collectionRatePct.toFixed(1)}% post-rec · ${((collectedTpd / mswBaseTpd) * 100).toFixed(1)}% total MSW (${selectedYear}: ${(mass.collectedTonnesYr / 365).toFixed(1)} t/d)`}
                onCommit={(tpd) => {
                  const pct = clamp((tpd / postRecTpd) * 100, 10, 98);
                  updateParam('collectionRatePct', Number(pct.toFixed(2)));
                }}
              />

              <QuantityStepper
                id="input-recycling-tpd"
                label="Material Recovery (Informal)"
                unit="t/day (Yr 0 scale)"
                value={recTpd}
                min={0}
                max={maxRecTpd}
                step={5}
                decimals={1}
                liveMeta={`${((recTpd / mswBaseTpd) * 100).toFixed(1)}% of total MSW (${selectedYear}: ${(mass.recycledTonnesYr / 365).toFixed(1)} t/d)`}
                onCommit={(tpd) => {
                  const targetTotalFrac = clamp(tpd / mswBaseTpd, 0, maxRecFrac);
                  const baseInfTotalFrac = computeBaselineRecycledFrac(11);
                  const pct = clamp((targetTotalFrac / baseInfTotalFrac) * 11, 0, 60);
                  updateParam('recyclingRatePct', Number(pct.toFixed(2)));
                }}
              />

              <QuantityStepper
                id="input-compost-tpd"
                label="Organic Composting / AD"
                unit="t/day (Yr 0 scale)"
                value={compostTpd}
                min={0}
                max={collectedBioTpd * 0.85}
                step={5}
                decimals={1}
                liveMeta={`${params.compostingRatePct.toFixed(1)}% of collected organics · ${((compostTpd / mswBaseTpd) * 100).toFixed(1)}% total MSW`}
                onCommit={(tpd) => {
                  const pct = clamp((tpd / collectedBioTpd) * 100, 0, 85);
                  updateParam('compostingRatePct', Number(pct.toFixed(2)));
                }}
              />
            </fieldset>

            <fieldset className="space-y-2.5">
              <legend className="text-xs font-semibold text-slate-900 pb-1 border-b border-slate-200 w-full">
                Thermal, Landfill &amp; Growth Quantities
              </legend>

              <QuantityStepper
                id="input-wte-pct"
                label="WtE Thermal Diversion"
                unit="% of collected residual"
                value={params.wteRatePct}
                min={0}
                max={60}
                step={5}
                decimals={0}
                liveMeta={`${params.wteRatePct.toFixed(0)}% of collected residual to controlled WtE`}
                onCommit={(v) => updateParam('wteRatePct', v)}
              />

              <QuantityStepper
                id="input-openburn-tpd"
                label="Open Burning (Uncollected)"
                unit="t/day (Yr 0 scale)"
                value={openBurnTpd}
                min={0}
                max={uncollectedTpd}
                step={5}
                decimals={1}
                liveMeta={`${params.openBurningShareOfUncollectedPct.toFixed(1)}% of uncollected · ${((openBurnTpd / mswBaseTpd) * 100).toFixed(1)}% total MSW (excl. overflow)`}
                onCommit={(tpd) => {
                  const pct = clamp((tpd / uncollectedTpd) * 100, 0, 100);
                  updateParam('openBurningShareOfUncollectedPct', Number(pct.toFixed(2)));
                }}
              />

              <QuantityStepper
                id="input-expansion-kt"
                label={scope === 'vientiane' ? 'KM32 Phase-2 Capacity Added' : 'Engineered Cell Expansion Added'}
                unit={scope === 'vientiane' ? 'kt' : 'kt (scaled)'}
                value={expansionKt}
                min={0}
                max={Math.round(params.initialCapacityKt * 2.5)}
                step={100}
                decimals={0}
                liveMeta={`+${params.km32ExpansionPct.toFixed(0)}% above current ${params.initialCapacityKt.toFixed(0)} kt void (Yr 2)`}
                onCommit={(kt) => {
                  const pct = clamp((kt / Math.max(1, params.initialCapacityKt)) * 100, 0, 250);
                  updateParam('km32ExpansionPct', Number(pct.toFixed(1)));
                }}
              />

              <QuantityStepper
                id="input-lfg-pct"
                label="LFG Methane Capture"
                unit="%"
                value={params.lfgCapturePct}
                min={0}
                max={90}
                step={5}
                decimals={0}
                liveMeta={`Target LFG well recovery (${selectedYear}: ${currentPoint.lfgCaptureActivePct.toFixed(0)}% active)`}
                onCommit={(v) => updateParam('lfgCapturePct', v)}
              />

              <QuantityStepper
                id="input-growth-pct"
                label="Annual Pop + MSW Growth"
                unit="%/yr"
                value={params.annualGrowthPct}
                min={0.5}
                max={8.0}
                step={0.2}
                decimals={1}
                liveMeta={`+${(mswBaseTpd * (params.annualGrowthPct / 100)).toFixed(1)} t/day added in Year 1`}
                onCommit={(v) => updateParam('annualGrowthPct', v)}
              />

              <QuantityStepper
                id="input-mix-h"
                label="Box Mixing Height (H)"
                unit="m"
                value={params.mixingHeightM}
                min={200}
                max={1400}
                step={25}
                decimals={0}
                liveMeta={`Ventilation VC = ${(params.windSpeedMs * params.mixingHeightM).toFixed(0)} m²/s`}
                onCommit={(v) => updateParam('mixingHeightM', v)}
              />

              <QuantityStepper
                id="input-wind-u"
                label="Mean Wind Speed (u)"
                unit="m/s"
                value={params.windSpeedMs}
                min={0.5}
                max={6.0}
                step={0.1}
                decimals={1}
                liveMeta={`Basin stagnation: ${(params.windSpeedMs * params.mixingHeightM) < 6000 ? 'high (<6,000 m²/s)' : 'moderate'}`}
                onCommit={(v) => updateParam('windSpeedMs', v)}
              />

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
            </fieldset>
          </div>
        )}
      </div>
    </aside>
  );
}
