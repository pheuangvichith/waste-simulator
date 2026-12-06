import { Info, CheckCircle2, AlertCircle } from 'lucide-react';
import { useState } from 'react';
import type { ScenarioSimulationResult } from '../engine/types';
import type { Translations } from '../i18n/translations';
import { cn } from '../lib/cn';

interface KpiSummaryStripProps {
  t: Translations;
  active: ScenarioSimulationResult;
  bau: ScenarioSimulationResult;
  presentationMode?: boolean;
}

export function KpiSummaryStrip({
  t,
  active,
  bau,
  presentationMode = false,
}: KpiSummaryStripProps) {
  const [showPiInfo, setShowPiInfo] = useState(false);

  const deltaPct = active.year15GhgDeltaVsBauPct;
  const isWorseThanBau = deltaPct > 0.5;
  const isBetterThanBau = deltaPct < -0.5;

  const year15Point = active.series[active.series.length - 1];
  const filledFraction =
    active.totalCapacityMt > 0
      ? Math.min(1, (active.totalCapacityMt - year15Point.km32RemainingMt) / active.totalCapacityMt)
      : 1;
  const fillPct = Math.round(filledFraction * 100);

  const avoidedPositive = active.cumulativeGhgAvoidedTCo2e >= 0;

  return (
    <section
      aria-label="Key Policy Indicators"
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3"
    >
      {/* KPI 1: Year-15 GHG Intensity */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-2 relative">
        <div className="flex items-start justify-between gap-2">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.kpis.ghgTitle}
          </span>
          <button
            type="button"
            onClick={() => setShowPiInfo((v) => !v)}
            onMouseEnter={() => setShowPiInfo(true)}
            onMouseLeave={() => setShowPiInfo(false)}
            aria-label="Show 95% prediction interval details"
            className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer shrink-0"
          >
            <Info className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-baseline gap-2 flex-wrap">
          <span
            data-testid="kpi-yr15-ghg"
            className={cn(
              'font-mono tabular-nums font-bold tracking-tight text-slate-900 dark:text-slate-50',
              presentationMode ? 'text-3xl' : 'text-2xl sm:text-[28px]'
            )}
          >
            {active.year15Ghg.toFixed(2)}
          </span>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            {t.kpis.ghgUnit}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1 text-xs">
          <span
            className={cn(
              'font-mono tabular-nums font-semibold',
              isWorseThanBau
                ? 'text-purple-700 dark:text-purple-400'
                : isBetterThanBau
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-500 dark:text-slate-400'
            )}
          >
            {active.scenarioId === 'bau'
              ? `BAU (${bau.year15Ghg.toFixed(2)})`
              : `${deltaPct > 0 ? '+' : ''}${deltaPct.toFixed(1)}% ${t.kpis.vsBau}`}
          </span>
          <span className="font-mono tabular-nums text-[11px] text-slate-400 dark:text-slate-500">
            95% PI [{active.year15GhgLower95.toFixed(0)}–{active.year15GhgUpper95.toFixed(0)}]
          </span>
        </div>

        {showPiInfo && (
          <div
            role="tooltip"
            className="absolute right-3 top-10 z-20 w-64 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-900 dark:bg-slate-800 text-slate-100 p-2.5 text-[11px] leading-relaxed shadow-lg"
          >
            <p className="font-mono font-semibold text-blue-300 mb-1">
              95% PI: {active.year15GhgLower95.toFixed(1)} – {active.year15GhgUpper95.toFixed(1)} {t.kpis.ghgUnit}
            </p>
            <p>{t.kpis.piTooltip}</p>
          </div>
        )}
      </div>

      {/* KPI 2: KM32 Landfill Countdown + Horizontal Tank Gauge */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.kpis.km32Title}
          </span>
          <span className="font-mono tabular-nums text-[11px] text-slate-400 dark:text-slate-500">
            {active.totalCapacityMt.toFixed(2)} Mt {t.kpis.km32CapacityLabel}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {active.overflowYear === null ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
          )}
          <span
            data-testid="kpi-km32-status"
            className={cn(
              'font-mono tabular-nums font-bold tracking-tight',
              presentationMode ? 'text-2xl' : 'text-xl sm:text-2xl',
              active.overflowYear === null
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-red-700 dark:text-red-400'
            )}
          >
            {active.overflowYear === null
              ? t.kpis.zeroOverflow
              : `${t.kpis.overflowsInYear} ${active.overflowYear}`}
          </span>
        </div>

        {/* Horizontal Tank Capacity Gauge */}
        <div className="space-y-1">
          <div
            className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
            role="progressbar"
            aria-valuenow={fillPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="KM32 Landfill Capacity Fill Level"
          >
            <div
              className={cn(
                'h-full rounded-full transition-all duration-200',
                active.overflowYear === null
                  ? 'bg-emerald-600 dark:bg-emerald-500'
                  : 'bg-red-600 dark:bg-red-500'
              )}
              style={{ width: `${fillPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>{t.kpis.cumulativeOverflow}</span>
            <span className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-300">
              {active.cumulativeOverflowMt.toFixed(2)} Mt
            </span>
          </div>
        </div>
      </div>

      {/* KPI 3: 15-Year Cumulative Impact */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-2">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {t.kpis.cumulativeImpactTitle}
        </span>

        <div className="flex items-baseline gap-1.5 flex-wrap">
          <span
            data-testid="kpi-cumulative-ghg"
            className={cn(
              'font-mono tabular-nums font-bold tracking-tight',
              presentationMode ? 'text-3xl' : 'text-2xl sm:text-[26px]',
              active.cumulativeGhgAvoidedTCo2e > 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : active.cumulativeGhgAvoidedTCo2e < 0
                  ? 'text-purple-700 dark:text-purple-400'
                  : 'text-slate-900 dark:text-slate-50'
            )}
          >
            {active.scenarioId === 'bau'
              ? '0'
              : `${avoidedPositive ? '-' : '+'}${Math.abs(active.cumulativeGhgAvoidedTCo2e).toLocaleString()}`}
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {avoidedPositive ? t.kpis.ghgAvoided : t.kpis.ghgIncreased}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="font-mono tabular-nums font-medium text-slate-700 dark:text-slate-300 truncate">
            {active.scenarioId === 'bau'
              ? 'Reference trajectory'
              : `≈ ${Math.abs(active.carsEquivalentPerYear).toLocaleString()} ${t.kpis.carsEquivalent} (${t.kpis.epaCarNote})`}
          </span>
          {active.cumulativeUncollectedAvoidedMt > 0 && (
            <span className="font-mono tabular-nums whitespace-nowrap shrink-0 text-emerald-700 dark:text-emerald-400">
              -{active.cumulativeUncollectedAvoidedMt.toFixed(2)} Mt
            </span>
          )}
        </div>
      </div>

      {/* KPI 4: Air Quality Screening (PM2.5) — 2 Strict Lines */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.kpis.pm25Title}
          </span>
          <span className="text-[10px] font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap shrink-0">
            {t.kpis.screeningOnly}
          </span>
        </div>

        {/* Line 1: Emission Loading */}
        <div className="flex items-baseline justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {t.kpis.emissionLoading}
            </div>
            <div className="font-mono tabular-nums text-[10px] text-slate-400 dark:text-slate-500">
              EF [7.0–25.0 kg/t] · [{active.year15Pm25Low.toFixed(1)}–{active.year15Pm25High.toFixed(1)}]
            </div>
          </div>
          <div className="text-right shrink-0">
            <span className="font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-slate-50">
              {active.year15Pm25Loading.toFixed(1)}
            </span>
            <span className="text-[10px] font-mono text-slate-400 ml-1">kg/km²/yr</span>
          </div>
        </div>

        {/* Line 2: Box Model Delta C (Dry-Season Peak + Annual Harmonic) */}
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {t.kpis.boxModelConc} · {t.kpis.drySeasonPeakLabel}
            </div>
            <div className="font-mono tabular-nums text-[10px] text-slate-400 dark:text-slate-500">
              {t.kpis.annualAvgLabel}: {active.year15BoxDeltaC.toFixed(2)} µg/m³
            </div>
          </div>
          <div className="text-right shrink-0">
            <span className="font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-slate-50">
              {active.year15BoxDryPeakDeltaC.toFixed(2)}
            </span>
            <span className="text-[10px] font-mono text-slate-400 ml-1">µg/m³</span>
          </div>
        </div>
      </div>
    </section>
  );
}
