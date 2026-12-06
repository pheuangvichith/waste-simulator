import { useSimulation } from '../context/SimulationContext';
import { Km32CapacityTank } from '../components/charts/Km32CapacityTank';
import { MassFlowSankey } from '../components/charts/MassFlowSankey';
import { PRESET_ARTIFACTS } from '../simulation/presets';

export function LandfillMassFlowPage() {
  const { run, bauRun, currentPoint, selectedYear, setSelectedYear, scope } = useSimulation();

  const isGlobal = scope === 'global';
  const capDiv = isGlobal ? 1_000_000 : 1_000;
  const capUnit = isGlobal ? 'Gt' : 'Mt';
  const ovDiv = isGlobal ? 1_000 : 1;
  const ovUnit = isGlobal ? 'Mt/yr' : 'kt/yr';

  const activeColor =
    run.presetId === 'custom' ? '#0D7A5F' : PRESET_ARTIFACTS[run.presetId].color;

  // Build KM32 Remaining Capacity (Mt) & Annual Overflow (kt/yr) SVG trajectory (2025..2040)
  const w = 640;
  const h = 230;
  const pad = { top: 24, right: 28, bottom: 32, left: 54 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const maxCap = Math.max(
    1,
    ...run.series.map((p) => p.landfillCapacity.remainingCapacityKt / capDiv),
    ...bauRun.series.map((p) => p.landfillCapacity.remainingCapacityKt / capDiv),
  );
  const yMax = Math.ceil(maxCap * 1.15 * 10) / 10;

  const maxOverflow = Math.max(
    1,
    ...run.series.map((p) => p.landfillCapacity.annualOverflowKt / ovDiv),
    ...bauRun.series.map((p) => p.landfillCapacity.annualOverflowKt / ovDiv),
  );

  const xScale = (idx: number) => pad.left + (idx / Math.max(1, run.series.length - 1)) * plotW;
  const yScale = (val: number) => pad.top + plotH - (val / Math.max(1e-6, yMax)) * plotH;

  const activeCapPath = run.series
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'} ${xScale(i).toFixed(1)},${yScale(
          p.landfillCapacity.remainingCapacityKt / capDiv,
        ).toFixed(1)}`,
    )
    .join(' ');

  const bauCapPath = bauRun.series
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'} ${xScale(i).toFixed(1)},${yScale(
          p.landfillCapacity.remainingCapacityKt / capDiv,
        ).toFixed(1)}`,
    )
    .join(' ');

  const selectedIdx = Math.max(0, Math.min(run.series.length - 1, selectedYear - 2025));
  const hasExpansion = run.params.km32ExpansionPct > 0;
  const cap2027 = run.series[2]?.landfillCapacity.remainingCapacityKt / capDiv;

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <div className="text-xs text-slate-500">
          Environmental Models · Closed-Loop Mass Accounting &amp; Landfill Capacity
        </div>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
          Landfill Capacity &amp; Mass Flow
        </h1>
      </div>

      {/* Split Row FIRST: KM32 Capacity Tank + Remaining Capacity & Overflow Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <div className="xl:col-span-5">
          <Km32CapacityTank
            point={currentPoint}
            breachYear={run.km32BreachYear}
            expansionPct={run.params.km32ExpansionPct}
            scope={scope}
          />
        </div>

        {/* KM32 Remaining Capacity & Annual Overflow Panel */}
        <section
          aria-label="KM32 remaining capacity and annual overflow trajectory"
          className="xl:col-span-7 rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between"
        >
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  {isGlobal ? 'Global Engineered Capacity' : 'KM32 Remaining Capacity'} ({capUnit}) &amp; Annual Overflow ({ovUnit})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Nonlinear remaining legacy + sanitary cell depletion (Active vs BAU) with annual overflow bars after saturation
                </p>
              </div>
              <span className="font-mono text-xs text-slate-500">{capUnit} / {ovUnit}</span>
            </div>

            {/* Real Capacity & Overflow Readouts */}
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-y border-slate-200 py-3">
              <div className="pb-3 sm:pb-0 sm:pr-4">
                <div className="text-[11px] font-medium text-slate-600">
                  Remaining Engineered Void ({selectedYear})
                </div>
                <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                  {(currentPoint.landfillCapacity.remainingCapacityKt / capDiv).toFixed(2)}{' '}
                  <span className="text-xs font-normal text-slate-500">
                    / {(currentPoint.landfillCapacity.activeCapacityKt / capDiv).toFixed(2)} {capUnit}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
                  Legacy: {(currentPoint.landfillCapacity.legacyRemainingKt / capDiv).toFixed(2)} {capUnit} · Sanitary:{' '}
                  {(currentPoint.landfillCapacity.sanitaryRemainingKt / capDiv).toFixed(2)} {capUnit}
                </div>
              </div>

              <div className="pt-3 sm:pt-0 sm:pl-4">
                <div className="text-[11px] font-medium text-red-700">
                  Uncontrolled Overflow ({selectedYear})
                </div>
                <div
                  className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
                    currentPoint.landfillCapacity.annualOverflowKt > 0.1 ? 'text-red-600' : 'text-[#0D7A5F]'
                  }`}
                >
                  {(currentPoint.landfillCapacity.annualOverflowKt / ovDiv).toFixed(1)}{' '}
                  <span className="text-xs font-normal text-slate-500">{ovUnit}</span>
                </div>
                <div className="mt-1 text-[11px] text-slate-600 font-mono tabular-nums">
                  Cumulative 2025–{selectedYear}:{' '}
                  {(currentPoint.landfillCapacity.cumulativeOverflowKt / ovDiv).toFixed(1)} {isGlobal ? 'Mt' : 'kt'}
                </div>
              </div>
            </div>
          </div>

          {/* Remaining Capacity & Overflow SVG Chart */}
          <div className="mt-4 w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${w} ${h}`}
              role="img"
              aria-label={`Remaining capacity in ${capUnit} and annual overflow in ${ovUnit} from 2025 to 2040`}
              className="w-full h-auto min-w-[440px] cursor-pointer select-none"
            >
              {[0, 0.25, 0.5, 0.75, 1].map((frac, idx) => {
                const y = pad.top + plotH - frac * plotH;
                return (
                  <g key={idx}>
                    <line
                      x1={pad.left}
                      x2={w - pad.right}
                      y1={y}
                      y2={y}
                      stroke={idx === 0 ? '#DC2626' : '#E2E8F0'}
                      strokeDasharray={idx === 0 ? '4 3' : '3 3'}
                    />
                    <text
                      x={pad.left - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      className="fill-slate-500 font-mono text-[10px]"
                    >
                      {(frac * yMax).toFixed(1)}
                    </text>
                  </g>
                );
              })}

              <text x={pad.left} y={14} className="fill-slate-500 font-mono text-[10px]">
                {capUnit} remaining
              </text>

              {/* Annual Overflow Bars (Active Scenario) */}
              {run.series.map((pt, idx) => {
                const ov = pt.landfillCapacity.annualOverflowKt / ovDiv;
                if (ov <= 0) return null;
                const barH = (ov / maxOverflow) * (plotH * 0.42);
                const barW = Math.max(7, plotW / 24);
                return (
                  <rect
                    key={`ov-${pt.year}`}
                    x={xScale(idx) - barW / 2}
                    y={yScale(0) - barH}
                    width={barW}
                    height={barH}
                    rx={1.5}
                    fill="#DC2626"
                    fillOpacity={0.22}
                    stroke="#DC2626"
                    strokeOpacity={0.45}
                    strokeWidth={0.8}
                  />
                );
              })}

              {/* BAU Remaining Capacity Dashed Reference */}
              <path
                d={bauCapPath}
                fill="none"
                stroke="#DC2626"
                strokeWidth={run.presetId === 'bau' ? 2.5 : 1.6}
                strokeDasharray={run.presetId === 'bau' ? undefined : '5 4'}
              />

              {/* Active Remaining Capacity Line */}
              {run.presetId !== 'bau' && (
                <path
                  d={activeCapPath}
                  fill="none"
                  stroke={activeColor}
                  strokeWidth={2.6}
                  strokeLinejoin="round"
                />
              )}

              {/* Phase-2 Expansion Step Annotation at 2027 */}
              {hasExpansion && (
                <g>
                  <line
                    x1={xScale(2)}
                    x2={xScale(2)}
                    y1={pad.top}
                    y2={h - pad.bottom}
                    stroke="#0D7A5F"
                    strokeOpacity={0.35}
                    strokeDasharray="3 3"
                  />
                  <text
                    x={xScale(2) + 5}
                    y={Math.max(pad.top + 11, yScale(cap2027) - 6)}
                    className="fill-[#0D7A5F] font-mono text-[9.5px] font-semibold"
                  >
                    2027 Phase-2 (+{run.params.km32ExpansionPct}%)
                  </text>
                </g>
              )}

              {/* Selected year hairline & dots */}
              <line
                x1={xScale(selectedIdx)}
                x2={xScale(selectedIdx)}
                y1={pad.top}
                y2={h - pad.bottom}
                stroke="#0F172A"
                strokeOpacity={0.25}
              />
              <circle
                cx={xScale(selectedIdx)}
                cy={yScale(bauRun.series[selectedIdx].landfillCapacity.remainingCapacityKt / capDiv)}
                r={3.5}
                fill="#FFFFFF"
                stroke="#DC2626"
                strokeWidth={1.8}
              />
              {run.presetId !== 'bau' && (
                <circle
                  cx={xScale(selectedIdx)}
                  cy={yScale(currentPoint.landfillCapacity.remainingCapacityKt / capDiv)}
                  r={4.8}
                  fill={activeColor}
                  stroke="#FFFFFF"
                  strokeWidth={1.8}
                />
              )}

              {[2025, 2030, 2035, 2040].map((yr) => (
                <text
                  key={yr}
                  x={xScale(yr - 2025)}
                  y={h - 10}
                  textAnchor="middle"
                  className={`font-mono text-[10px] ${
                    yr === selectedYear ? 'fill-[#0D7A5F] font-semibold' : 'fill-slate-500'
                  }`}
                >
                  {yr}
                </text>
              ))}

              {/* Clickable year columns */}
              {run.series.map((pt, idx) => {
                const colW = plotW / Math.max(1, run.series.length - 1);
                return (
                  <rect
                    key={pt.year}
                    x={xScale(idx) - colW / 2}
                    y={pad.top}
                    width={colW}
                    height={plotH + pad.bottom}
                    fill="transparent"
                    onClick={() => setSelectedYear(pt.year)}
                  />
                );
              })}
            </svg>
          </div>
        </section>
      </div>

      {/* Closed-Loop Sankey Diagram */}
      <MassFlowSankey
        mass={currentPoint.mass}
        unitMass={run.unitMass}
        massDivisor={run.massDivisor}
        year={selectedYear}
        scopeLabel={scope === 'vientiane' ? 'Vientiane Capital' : 'Global MSW Aggregate'}
      />
    </div>
  );
}
