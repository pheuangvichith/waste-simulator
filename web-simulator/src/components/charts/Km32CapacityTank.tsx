import type { WorkspaceLang } from '../../i18n/workspaceCopy';
import { YearlySimulationPoint, ScopeId } from '../../simulation/types';
import { BoundaryCaption, getBoundaryPrefix } from '../layout/BoundaryCaption';

interface Km32CapacityTankProps {
  point: YearlySimulationPoint;
  breachYear: number | null;
  expansionPct: number;
  scope: ScopeId;
  lang?: WorkspaceLang;
  facilityTitle?: string;
  facilityCaption?: string;
  facilityShort?: string;
}

export function Km32CapacityTank({
  point,
  breachYear,
  expansionPct,
  scope,
  lang = 'en',
  facilityTitle,
  facilityCaption,
  facilityShort,
}: Km32CapacityTankProps) {
  const { activeCapacityKt, remainingCapacityKt, annualOverflowKt } = point.landfillCapacity;
  const depositedActiveKt = Math.max(0, activeCapacityKt - remainingCapacityKt);
  const fillPctActive = activeCapacityKt > 0 ? (depositedActiveKt / activeCapacityKt) * 100 : 0;
  const fillClamped = Math.min(100, Math.max(0, fillPctActive));

  const isBreached = remainingCapacityKt <= 0.5 || annualOverflowKt > 0.1;
  const isWarning = !isBreached && fillPctActive >= 80;

  const fillColor = isBreached ? '#DC2626' : isWarning ? '#D97706' : '#0D7A5F';
  const statusText = isBreached
    ? 'Critical · Capacity Saturated'
    : isWarning
    ? 'Warning · Approaching Saturation'
    : 'Nominal · Engineered Headroom';

  const unit = scope === 'vientiane' ? 'kt' : 'Mt';
  const div = scope === 'vientiane' ? 1 : 1000;

  // Show unexpanded datum line only once Phase-2 expansion is active in activeCapacityKt
  const expansionActive =
    expansionPct > 0 && Math.abs(activeCapacityKt - point.km32CapacityTotalKt) < 1;
  const baseLinePct = expansionActive ? (1 / (1 + expansionPct / 100)) * 100 : 100;

  const resolvedTitle =
    facilityTitle ??
    (scope === 'global'
      ? 'Global Landfill Capacity Horizon'
      : facilityShort && facilityShort !== 'KM32'
      ? `${facilityShort} Capacity Tank`
      : 'KM32 Landfill Capacity Tank');

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between h-full">
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="font-display text-base font-semibold text-slate-900">
            {resolvedTitle}
          </h3>
          <span className="font-mono text-xs text-slate-500 tabular-nums">{point.year}</span>
        </div>
        {facilityCaption && (
          <BoundaryCaption
            label={getBoundaryPrefix(lang, 'facility')}
            text={facilityCaption}
            className="mt-1.5"
          />
        )}
        <p
          className={`mt-1 text-xs font-medium ${
            isBreached ? 'text-red-700' : isWarning ? 'text-amber-700' : 'text-[#0D7A5F]'
          }`}
        >
          {statusText}
        </p>
      </div>

      {/* Calibrated Tank Gauge SVG */}
      <div className="my-5 flex items-center gap-5">
        <div className="relative shrink-0">
          <svg
            width="116"
            height="196"
            viewBox="0 0 116 196"
            role="img"
            aria-label={`Landfill capacity tank at ${fillPctActive.toFixed(1)} percent fill in ${point.year}`}
          >
            {/* Outer Casing */}
            <rect
              x="28"
              y="8"
              width="78"
              height="180"
              rx="6"
              fill="#F1F5F9"
              stroke="#CBD5E1"
              strokeWidth="1.5"
            />
            {/* Liquid/Waste Fill */}
            <rect
              x="30"
              y={186 - (fillClamped / 100) * 176}
              width="74"
              height={(fillClamped / 100) * 176}
              rx="4"
              fill={fillColor}
              fillOpacity={0.85}
            />
            {/* Original Unexpanded Capacity Datum Line (only when Phase-2 is online) */}
            {expansionActive && (
              <g>
                <line
                  x1="24"
                  x2="110"
                  y1={186 - (baseLinePct / 100) * 176}
                  y2={186 - (baseLinePct / 100) * 176}
                  stroke="#0F172A"
                  strokeDasharray="3 2"
                  strokeWidth="1.2"
                />
              </g>
            )}
            {/* Graduated Tick Marks */}
            {[100, 75, 50, 25, 0].map((tick) => {
              const y = 186 - (tick / 100) * 176;
              return (
                <g key={tick}>
                  <line x1="22" x2="28" y1={y} y2={y} stroke="#94A3B8" strokeWidth="1" />
                  <text
                    x="19"
                    y={y + 3}
                    textAnchor="end"
                    className="fill-slate-500 font-mono text-[9px]"
                  >
                    {tick}%
                  </text>
                </g>
              );
            })}
            {/* Center Numeric Readout */}
            <text
              x="67"
              y="102"
              textAnchor="middle"
              className="font-mono text-sm font-semibold"
              fill={fillClamped > 52 ? '#FFFFFF' : '#0F172A'}
            >
              {fillPctActive.toFixed(0)}%
            </text>
          </svg>
        </div>

        {/* Quantitative Metrics */}
        <div className="flex-1 space-y-2.5 min-w-0">
          <div>
            <div className="text-[11px] text-slate-500">Remaining / Active Horizon</div>
            <div className="font-mono text-lg font-semibold text-slate-900 tabular-nums">
              {(remainingCapacityKt / div).toFixed(0)}{' '}
              <span className="text-xs font-normal text-slate-500">
                / {(activeCapacityKt / div).toFixed(0)} {unit}
              </span>
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-500">Annual Overflow Rate</div>
            <div
              className={`font-mono text-base font-semibold tabular-nums ${
                annualOverflowKt > 0.1 ? 'text-red-600' : 'text-slate-900'
              }`}
            >
              {(annualOverflowKt / div).toFixed(1)}{' '}
              <span className="text-xs font-normal text-slate-500">{unit}/yr</span>
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-500">Remaining Operational Lifespan</div>
            <div
              className={`font-mono text-base font-semibold tabular-nums ${
                point.km32RemainingYears < 3 ? 'text-red-600' : 'text-slate-900'
              }`}
            >
              {isBreached ? '0.0' : point.km32RemainingYears.toFixed(1)}{' '}
              <span className="text-xs font-normal text-slate-500">years</span>
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-500">First Overflow Year</div>
            <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
              {breachYear ? `${breachYear} (before 2040)` : 'Beyond 2040 horizon'}
            </div>
          </div>
        </div>
      </div>

      <div className="border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 flex items-center justify-between">
        <span>Active Void ({point.year})</span>
        <span className="font-mono font-medium text-slate-700 tabular-nums">
          {(activeCapacityKt / div).toFixed(0)} {unit}{' '}
          {expansionPct > 0
            ? expansionActive
              ? `(+${expansionPct}% Phase-2 active)`
              : `(Phase-2 +${expansionPct}% at 2027)`
            : '(baseline only)'}
        </span>
      </div>
    </div>
  );
}
