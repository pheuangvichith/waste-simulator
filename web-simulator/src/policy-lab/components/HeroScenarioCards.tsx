import { AlertTriangle, CheckCircle2, Flame, SlidersHorizontal } from 'lucide-react';
import type { ScenarioId, ScenarioSimulationResult } from '../engine/types';
import type { Translations } from '../i18n/translations';
import { cn } from '../lib/cn';

interface HeroScenarioCardsProps {
  t: Translations;
  activeScenario: ScenarioId;
  results: Record<ScenarioId, ScenarioSimulationResult>;
  onSelectScenario: (id: ScenarioId) => void;
}

const SCENARIO_META: Record<
  ScenarioId,
  {
    color: string;
    activeBorder: string;
    activeSurface: string;
    labelColor: string;
    icon: typeof Flame;
  }
> = {
  bau: {
    color: '#DC2626',
    activeBorder: 'border-red-600 dark:border-red-500 ring-1 ring-red-600/20',
    activeSurface: 'bg-red-50/40 dark:bg-red-950/20',
    labelColor: 'text-red-700 dark:text-red-400',
    icon: Flame,
  },
  mcf_trap: {
    color: '#9333EA',
    activeBorder: 'border-purple-600 dark:border-purple-500 ring-1 ring-purple-600/20',
    activeSurface: 'bg-purple-50/40 dark:bg-purple-950/20',
    labelColor: 'text-purple-700 dark:text-purple-400',
    icon: AlertTriangle,
  },
  integrated: {
    color: '#059669',
    activeBorder: 'border-emerald-600 dark:border-emerald-500 ring-1 ring-emerald-600/20',
    activeSurface: 'bg-emerald-50/40 dark:bg-emerald-950/20',
    labelColor: 'text-emerald-700 dark:text-emerald-400',
    icon: CheckCircle2,
  },
  custom: {
    color: '#2563EB',
    activeBorder: 'border-blue-600 dark:border-blue-500 ring-1 ring-blue-600/20',
    activeSurface: 'bg-blue-50/40 dark:bg-blue-950/20',
    labelColor: 'text-blue-700 dark:text-blue-400',
    icon: SlidersHorizontal,
  },
};

export function HeroScenarioCards({
  t,
  activeScenario,
  results,
  onSelectScenario,
}: HeroScenarioCardsProps) {
  const order: ScenarioId[] = ['bau', 'mcf_trap', 'integrated', 'custom'];

  return (
    <section aria-label="Policy Scenarios" className="scroll-mt-24">
      <div className="flex sm:grid sm:grid-cols-2 xl:grid-cols-4 gap-3 overflow-x-auto pb-1 sm:pb-0 snap-x snap-mandatory">
        {order.map((id) => {
          const isActive = activeScenario === id;
          const meta = SCENARIO_META[id];
          const Icon = meta.icon;
          const res = results[id];
          const copy = t.scenarios[id];

          const deltaStr =
            id === 'bau'
              ? 'Baseline'
              : `${res.year15GhgDeltaVsBauPct > 0 ? '+' : ''}${res.year15GhgDeltaVsBauPct.toFixed(1)}%`;

          const overflowSummary =
            res.overflowYear === null
              ? `${t.kpis.zeroOverflow} (0 Mt)`
              : `KM32 Yr ${res.overflowYear} (${res.cumulativeOverflowMt.toFixed(2)} Mt)`;

          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectScenario(id)}
              aria-pressed={isActive}
              className={cn(
                'min-w-[260px] sm:min-w-0 snap-start text-left rounded-xl border p-4 transition-all duration-150 cursor-pointer flex flex-col justify-between gap-3 relative overflow-hidden',
                isActive
                  ? cn(meta.activeBorder, meta.activeSurface, 'bg-white dark:bg-slate-900')
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
              )}
            >
              {/* Thin top semantic color hairline */}
              <span
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-1"
                style={{ backgroundColor: meta.color, opacity: isActive ? 1 : 0.45 }}
              />

              <div className="space-y-1.5 pt-0.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                  <span
                    className={cn(
                      'inline-flex min-w-0 items-start gap-1.5 text-xs font-semibold leading-snug tracking-tight',
                      meta.labelColor
                    )}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="min-w-0 wrap-break-word">{copy.badge}</span>
                  </span>
                  <span className="font-mono tabular-nums text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {deltaStr}
                  </span>
                </div>

                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50 leading-snug">
                  {copy.title}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-300 leading-relaxed line-clamp-2">
                  {copy.subtitle}
                </p>
              </div>

              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 text-xs">
                <span className="text-slate-600 dark:text-slate-300 font-medium">
                  {overflowSummary}
                </span>
                <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0">
                  {res.year15Ghg.toFixed(2)}
                  <span className="text-[10px] font-normal text-slate-500 dark:text-slate-300 ml-1">GHG</span>
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
