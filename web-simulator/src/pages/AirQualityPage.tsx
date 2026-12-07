import { useState } from 'react';
import { AlertCircle, Sliders } from 'lucide-react';
import { BoundaryCaption, getBoundaryPrefix } from '../components/layout/BoundaryCaption';
import { useSimulation } from '../context/SimulationContext';
import { describeBoundary } from '../simulation/boundary';
import { PRESET_ARTIFACTS } from '../simulation/presets';
import { YearlySimulationPoint } from '../simulation/types';

function resolveTwoLabelY(
  y1: number,
  y2: number,
  minGap = 14,
  minY = 18,
  maxY = 200,
): [number, number] {
  let a = Math.max(minY, Math.min(maxY, y1));
  let b = Math.max(minY, Math.min(maxY, y2));
  if (Math.abs(a - b) < minGap) {
    const mid = (a + b) / 2;
    if (a <= b) {
      a = Math.max(minY, mid - minGap / 2);
      b = Math.min(maxY, a + minGap);
      if (b - a < minGap) a = Math.max(minY, b - minGap);
    } else {
      b = Math.max(minY, mid - minGap / 2);
      a = Math.min(maxY, b + minGap);
      if (a - b < minGap) b = Math.max(minY, a - minGap);
    }
  }
  return [a, b];
}

export function AirQualityPage() {
  const {
    run,
    bauRun,
    currentPoint,
    selectedYear,
    setSelectedYear,
    scope,
    params,
    lang,
    setInspectorOpen,
    setInspectorMode,
  } = useSimulation();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const { airQuality } = currentPoint;
  const isGlobal = scope === 'global';
  const boundary = describeBoundary({ scope, params }, lang);
  const fetchKm = Math.sqrt(Math.max(1, params.areaKm2)).toFixed(2);

  const loadingSources = [
    {
      label: 'Residential & Peri-Urban Open Burning',
      val: airQuality.pm25OpenBurningTonnesYr,
      color: '#DC2626',
      ef: '9.8 kg PM₂.₅ / t dry burned (Wiedinmyer et al., range 7.0–25.0 kg/t)',
    },
    {
      label: 'Waste-to-Energy (WtE) Controlled Stack',
      val: airQuality.pm25WteTonnesYr,
      color: '#7C3AED',
      ef: '0.02 kg PM₂.₅ / t wet incinerated',
    },
  ];

  const maxLoad = Math.max(1, ...loadingSources.map((s) => s.val));

  // 15-Year Waste PM2.5 SVG geometry
  const trendW = 840;
  const trendH = 235;
  const trendPad = { top: 22, right: 98, bottom: 30, left: 56 };
  const plotW = trendW - trendPad.left - trendPad.right;
  const plotH = trendH - trendPad.top - trendPad.bottom;

  const getChartVal = (pt: YearlySimulationPoint) =>
    isGlobal
      ? pt.airQuality.pm25TotalLoadingTonnesYr / 1000
      : pt.airQuality.dryPeakDeltaPm25UgM3 ?? 0;

  const getChartBounds = (pt: YearlySimulationPoint): [number, number] => {
    if (isGlobal) {
      const baseLoad = Math.max(1e-9, pt.airQuality.pm25LoadingKgKm2Yr);
      const loadKt = pt.airQuality.pm25TotalLoadingTonnesYr / 1000;
      return [
        loadKt * (pt.airQuality.pm25LoadingLowKgKm2Yr / baseLoad),
        loadKt * (pt.airQuality.pm25LoadingHighKgKm2Yr / baseLoad),
      ];
    }
    return [
      pt.airQuality.dryPeakLowUgM3 ?? 0,
      pt.airQuality.dryPeakHighUgM3 ?? 0,
    ];
  };

  const allVals: number[] = [];
  for (const p of run.series) {
    const [lo, hi] = getChartBounds(p);
    allVals.push(getChartVal(p), lo, hi);
  }
  for (const p of bauRun.series) {
    allVals.push(getChartVal(p));
  }
  const maxTrendVal = Math.max(isGlobal ? 10 : 2.5, ...allVals);
  const trendYMax = isGlobal
    ? Math.ceil((maxTrendVal * 1.1) / 100) * 100
    : Math.ceil(maxTrendVal * 1.1 * 10) / 10;

  const xScale = (idx: number) =>
    trendPad.left + (idx / Math.max(1, run.series.length - 1)) * plotW;
  const yScale = (val: number) =>
    trendPad.top + plotH - (val / Math.max(1e-6, trendYMax)) * plotH;

  const activeColor =
    run.presetId === 'custom' ? '#0D7A5F' : PRESET_ARTIFACTS[run.presetId].color;

  const activePath = run.series
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xScale(i).toFixed(1)},${yScale(getChartVal(p)).toFixed(1)}`)
    .join(' ');
  const bauPath = bauRun.series
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xScale(i).toFixed(1)},${yScale(getChartVal(p)).toFixed(1)}`)
    .join(' ');
  const annualDeltaPath = !isGlobal
    ? run.series
        .map(
          (p, i) =>
            `${i === 0 ? 'M' : 'L'} ${xScale(i).toFixed(1)},${yScale(
              p.airQuality.screeningDeltaPm25UgM3 ?? 0,
            ).toFixed(1)}`,
        )
        .join(' ')
    : '';

  // EF [7–25] Uncertainty Envelope Polygon
  const efUpper = run.series.map(
    (p, i) => `${xScale(i).toFixed(1)},${yScale(getChartBounds(p)[1]).toFixed(1)}`,
  );
  const efLower = [...run.series]
    .reverse()
    .map(
      (p, revIdx) =>
        `${xScale(run.series.length - 1 - revIdx).toFixed(1)},${yScale(getChartBounds(p)[0]).toFixed(1)}`,
    );
  const efBandPath = `M ${efUpper.join(' L ')} L ${efLower.join(' L ')} Z`;

  const selectedIdx = Math.max(0, Math.min(run.series.length - 1, selectedYear - 2025));
  const inspectedIdx = hoverIdx !== null ? hoverIdx : selectedIdx;
  const inspectedPt = run.series[inspectedIdx];
  const inspectedBauPt = bauRun.series[inspectedIdx] ?? inspectedPt;

  const endActive = getChartVal(run.series[run.series.length - 1]);
  const endBau = getChartVal(bauRun.series[bauRun.series.length - 1]);
  const [labelActiveY, labelBauY] =
    run.presetId === 'bau'
      ? [yScale(endBau), yScale(endBau)]
      : resolveTwoLabelY(
          yScale(endActive),
          yScale(endBau),
          14,
          trendPad.top + 8,
          trendH - trendPad.bottom - 8,
        );

  const yTicks = Array.from({ length: 5 }, (_, i) => (trendYMax * i) / 4);
  const xTickYears = [2025, 2028, 2030, 2033, 2035, 2038, 2040];

  const [inspLo, inspHi] = getChartBounds(inspectedPt);

  // Track B comparison scale (Dry-season vs Annual box ΔC)
  const boxScaleMax = Math.max(
    2.5,
    airQuality.dryPeakHighUgM3 ?? 0,
    airQuality.screeningHighUgM3 ?? 0,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="text-xs text-slate-500">
            Environmental Models · v2.2.0 Separated Emission Loading &amp; Atmospheric Box Dispersion
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
            Air Quality (PM₂.₅) Diagnostics
          </h1>
          <BoundaryCaption
            label={getBoundaryPrefix(lang, 'scope')}
            text={boundary.airQualityCaption}
            className="mt-1.5"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setInspectorOpen(true);
            setInspectorMode('expert');
          }}
          className="flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
        >
          <Sliders className="h-3.5 w-3.5" />
          Adjust Quantities &amp; Dispersion (u, H)
        </button>
      </div>

      {/* 15-Year Waste PM2.5 Dry-Peak vs Annual Box ΔC (or Loading kt/yr for Global) */}
      <section
        aria-label="15-Year Waste PM2.5 Trajectory"
        className="rounded-lg border border-slate-200 bg-white p-5 space-y-3"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              {isGlobal
                ? '15-Year Global Waste PM₂.₅ Emission Loading (2025–2040)'
                : '15-Year Waste PM₂.₅ Dry-Season Stagnation Peak vs Annual Box ΔC (2025–2040)'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isGlobal
                ? 'Total open-burning + WtE PM₂.₅ mass flux (kt/yr) with Wiedinmyer EF [7.0–25.0 kg/t] envelope'
                : 'Thick line: Dry-season peak ΔC (VC = 830 m²/s, 1.8× burn mult) · Thin dashed line: Annual harmonic ΔC (VC = 1,512 m²/s) · Shaded band: EF [7–25]'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums">
            <span className="font-semibold text-slate-900">Year {inspectedPt.year}</span>
            <span>
              Active:{' '}
              <strong style={{ color: activeColor }}>
                {isGlobal
                  ? `${getChartVal(inspectedPt).toFixed(0)} kt/yr`
                  : `+${getChartVal(inspectedPt).toFixed(2)} µg/m³`}
              </strong>
            </span>
            <span>
              BAU:{' '}
              <strong className="text-slate-800">
                {isGlobal
                  ? `${getChartVal(inspectedBauPt).toFixed(0)} kt/yr`
                  : `+${getChartVal(inspectedBauPt).toFixed(2)} µg/m³`}
              </strong>
            </span>
            <span className="text-slate-500">
              EF [7–25]: [{isGlobal ? `${inspLo.toFixed(0)}–${inspHi.toFixed(0)}` : `${inspLo.toFixed(2)}–${inspHi.toFixed(2)}`}]
            </span>
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${trendW} ${trendH}`}
            role="img"
            aria-label="15-Year Waste PM2.5 trajectory with EF [7-25] uncertainty bounds"
            className="w-full h-auto min-w-[540px] cursor-crosshair select-none"
            onMouseLeave={() => setHoverIdx(null)}
          >
            {yTicks.map((tick, idx) => {
              const y = yScale(tick);
              return (
                <g key={idx}>
                  <line
                    x1={trendPad.left}
                    x2={trendW - trendPad.right}
                    y1={y}
                    y2={y}
                    stroke={idx === 0 ? '#94A3B8' : '#E2E8F0'}
                    strokeDasharray={idx === 0 ? undefined : '3 3'}
                  />
                  <text
                    x={trendPad.left - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    className="fill-slate-500 font-mono text-[10px]"
                  >
                    {isGlobal ? tick.toFixed(0) : tick.toFixed(1)}
                  </text>
                </g>
              );
            })}

            <text x={trendPad.left} y={13} className="fill-slate-500 font-mono text-[10px]">
              {isGlobal ? 'kt PM₂.₅/yr' : 'Waste ΔPM₂.₅ (µg/m³)'}
            </text>

            {/* EF [7-25] Shaded Band */}
            <path d={efBandPath} fill={activeColor} fillOpacity={0.13} stroke="none" />

            {/* BAU Reference Curve */}
            <path
              d={bauPath}
              fill="none"
              stroke="#DC2626"
              strokeWidth={run.presetId === 'bau' ? 2.6 : 1.75}
              strokeDasharray={run.presetId === 'bau' ? undefined : '6 4'}
            />

            {/* Annual Harmonic Box ΔC (thin line, Vientiane only) */}
            {!isGlobal && annualDeltaPath && (
              <path
                d={annualDeltaPath}
                fill="none"
                stroke={activeColor}
                strokeOpacity={0.65}
                strokeWidth={1.35}
                strokeDasharray="3 3"
              />
            )}

            {/* Active Policy Curve */}
            {run.presetId !== 'bau' && (
              <path
                d={activePath}
                fill="none"
                stroke={activeColor}
                strokeWidth={2.75}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}

            {/* Direct End Labels */}
            {run.presetId === 'bau' ? (
              <text
                x={xScale(run.series.length - 1) + 10}
                y={labelBauY + 3.5}
                className="fill-red-600 font-mono text-[10px] font-bold"
              >
                BAU ({isGlobal ? `${endBau.toFixed(0)} kt` : `+${endBau.toFixed(2)}`})
              </text>
            ) : (
              <g>
                <text
                  x={xScale(run.series.length - 1) + 10}
                  y={labelBauY + 3.5}
                  className="fill-red-600 font-mono text-[10px] font-semibold"
                >
                  BAU ({isGlobal ? `${endBau.toFixed(0)} kt` : `+${endBau.toFixed(2)}`})
                </text>
                <text
                  x={xScale(run.series.length - 1) + 10}
                  y={labelActiveY + 3.5}
                  fill={activeColor}
                  className="font-mono text-[10px] font-bold"
                >
                  Active ({isGlobal ? `${endActive.toFixed(0)} kt` : `+${endActive.toFixed(2)}`})
                </text>
              </g>
            )}

            {/* Selected Year Vertical Cursor */}
            <line
              x1={xScale(selectedIdx)}
              x2={xScale(selectedIdx)}
              y1={trendPad.top}
              y2={trendH - trendPad.bottom}
              stroke="#0F172A"
              strokeOpacity={0.3}
              strokeWidth={1.25}
            />

            {hoverIdx !== null && hoverIdx !== selectedIdx && (
              <line
                x1={xScale(hoverIdx)}
                x2={xScale(hoverIdx)}
                y1={trendPad.top}
                y2={trendH - trendPad.bottom}
                stroke="#64748B"
                strokeOpacity={0.3}
                strokeDasharray="2 2"
              />
            )}

            <circle
              cx={xScale(inspectedIdx)}
              cy={yScale(getChartVal(inspectedBauPt))}
              r={3.5}
              fill="#FFFFFF"
              stroke="#DC2626"
              strokeWidth={2}
            />
            {run.presetId !== 'bau' && (
              <circle
                cx={xScale(inspectedIdx)}
                cy={yScale(getChartVal(inspectedPt))}
                r={5}
                fill={activeColor}
                stroke="#FFFFFF"
                strokeWidth={2}
              />
            )}

            {xTickYears.map((yr) => (
              <text
                key={yr}
                x={xScale(yr - 2025)}
                y={trendH - 10}
                textAnchor="middle"
                className={`font-mono text-[10px] ${
                  yr === selectedYear ? 'fill-[#0D7A5F] font-semibold' : 'fill-slate-500'
                }`}
              >
                {yr}
              </text>
            ))}

            {run.series.map((pt, idx) => {
              const colW = plotW / Math.max(1, run.series.length - 1);
              return (
                <rect
                  key={pt.year}
                  x={xScale(idx) - colW / 2}
                  y={trendPad.top}
                  width={colW}
                  height={plotH}
                  fill="transparent"
                  onMouseEnter={() => setHoverIdx(idx)}
                  onClick={() => setSelectedYear(pt.year)}
                />
              );
            })}
          </svg>
        </div>
      </section>

      {/* Explicit Separation: Track A (Emission Loading) vs Track B (Screening Box Model) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Track A: Mass Emission Loading (tonnes PM2.5 / yr) */}
        <section
          aria-label="Track A PM2.5 Emission Loading"
          className="xl:col-span-6 rounded-lg border border-slate-200 bg-white p-5 space-y-5"
        >
          <div className="border-b border-slate-100 pb-3">
            <div className="text-[11px] font-mono text-slate-500">
              Track A · Direct Mass Emission Inventory ({selectedYear})
            </div>
            <h2 className="mt-0.5 font-display text-lg font-semibold text-slate-900">
              Waste-Sector PM₂.₅ &amp; Black Carbon Loading
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Physical mass flux on dry burned basis (Wiedinmyer 2014) plus controlled WtE stack emissions, independent of meteorology.
            </p>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 border-b border-slate-100 pb-4 font-mono tabular-nums">
            <div>
              <div className="font-sans text-xs text-slate-500">Total PM₂.₅ Loading</div>
              <div className="mt-1 text-xl font-semibold text-slate-900">
                {airQuality.pm25TotalLoadingTonnesYr.toLocaleString(undefined, {
                  maximumFractionDigits: 1,
                })}
              </div>
              <div className="text-[11px] text-slate-500">
                t/yr ({airQuality.pm25LoadingKgKm2Yr.toFixed(1)} kg/km²/yr)
              </div>
            </div>

            <div>
              <div className="font-sans text-xs text-slate-500">Open-Burn PM₁₀</div>
              <div className="mt-1 text-xl font-semibold text-slate-900">
                {airQuality.pm10OpenBurningTonnesYr.toLocaleString(undefined, {
                  maximumFractionDigits: 1,
                })}
              </div>
              <div className="text-[11px] text-slate-500">
                t/yr (11.9 kg/t dry · excl. WtE)
              </div>
            </div>

            <div>
              <div className="font-sans text-xs text-slate-500">Black Carbon (BC)</div>
              <div className="mt-1 text-xl font-semibold text-slate-900">
                {airQuality.blackCarbonTonnesYr.toLocaleString(undefined, {
                  maximumFractionDigits: 1,
                })}
              </div>
              <div className="text-[11px] text-slate-500">
                t/yr (0.65 kg/t dry · excl. WtE)
              </div>
            </div>

            <div>
              <div className="font-sans text-xs text-slate-500">Carbon Monoxide (CO)</div>
              <div className="mt-1 text-xl font-semibold text-slate-900">
                {airQuality.coOpenBurningTonnesYr.toLocaleString(undefined, {
                  maximumFractionDigits: 0,
                })}
              </div>
              <div className="text-[11px] text-slate-500">
                t/yr (38.0 kg/t dry · excl. WtE)
              </div>
            </div>
          </div>

          <div className="space-y-3.5">
            {loadingSources.map((src) => {
              const pctOfTotal =
                airQuality.pm25TotalLoadingTonnesYr > 0
                  ? (src.val / airQuality.pm25TotalLoadingTonnesYr) * 100
                  : 0;
              return (
                <div key={src.label} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-800">{src.label}</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                      {src.val.toLocaleString(undefined, { maximumFractionDigits: 1 })} t/yr (
                      {pctOfTotal.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-sm bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-sm"
                      style={{
                        width: `${Math.min(100, (src.val / maxLoad) * 100)}%`,
                        backgroundColor: src.color,
                      }}
                    />
                  </div>
                  <div className="text-[11px] text-slate-500">EF basis: {src.ef}</div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Track B: Screening-Level Atmospheric Box Model */}
        <section
          aria-label="Track B Screening-Level Box Model"
          className="xl:col-span-6 rounded-lg border border-slate-200 bg-white p-5 space-y-5"
        >
          <div className="border-b border-slate-100 pb-3 flex items-start justify-between gap-2">
            <div>
              <div className="text-[11px] font-mono text-slate-500">
                Track B · Screening-Level Urban Box Model ({selectedYear})
              </div>
              <h2 className="mt-0.5 font-display text-lg font-semibold text-slate-900">
                Annual Harmonic vs. Dry-Season Peak ΔC
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                <span className="font-mono">ΔC = (Q_flux · √A) / VC</span> across{' '}
                {boundary.areaShort} (
                <span className="font-mono">A = {params.areaKm2.toLocaleString()} km² · √A = {fetchKm} km</span>). Isolates waste-sector increment without synthetic ambient background.
              </p>
              <BoundaryCaption
                label={getBoundaryPrefix(lang, 'scope')}
                text={boundary.airQualityCaption}
                className="mt-1.5"
              />
            </div>
            <span
              className={`shrink-0 rounded px-2 py-0.5 font-mono text-[10px] font-semibold border ${
                airQuality.dryPeakStagnationRisk === 'high'
                  ? 'bg-red-50 border-red-200 text-red-700'
                  : airQuality.dryPeakStagnationRisk === 'moderate'
                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                  : 'bg-emerald-50 border-emerald-200 text-[#0D7A5F]'
              }`}
            >
              Stagnation: {airQuality.dryPeakStagnationRisk}
            </span>
          </div>

          {isGlobal ? (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 space-y-2">
              <div className="font-semibold text-slate-900">
                N/A (City-Scale Box Model Only)
              </div>
              <p className="leading-relaxed">
                Box-model receptor increments (<span className="font-mono">ΔC = Q_flux · √A / VC</span>) apply strictly to single urban airsheds (e.g., Vientiane Capital <span className="font-mono">A = 3,920 km²</span>). In Global Aggregate scope, switch to Track A Emission Loading (<span className="font-mono">{(airQuality.pm25TotalLoadingTonnesYr / 1000).toFixed(0)} kt/yr</span>) or switch scope to Vientiane Capital for urban box-model diagnostics.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 divide-x divide-slate-200 border-b border-slate-100 pb-4 font-mono tabular-nums">
                <div className="pr-3">
                  <div className="font-sans text-[11px] text-slate-500">Dry-Season Peak ΔC</div>
                  <div
                    className={`mt-1 text-xl font-semibold ${
                      (airQuality.dryPeakDeltaPm25UgM3 ?? 0) >= 1.0 ? 'text-red-600' : 'text-[#0D7A5F]'
                    }`}
                  >
                    +{(airQuality.dryPeakDeltaPm25UgM3 ?? 0).toFixed(2)}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    [{(airQuality.dryPeakLowUgM3 ?? 0).toFixed(2)}–{(airQuality.dryPeakHighUgM3 ?? 0).toFixed(2)}] µg/m³
                  </div>
                </div>

                <div className="px-3">
                  <div className="font-sans text-[11px] text-slate-500">Annual Harmonic ΔC</div>
                  <div className="mt-1 text-xl font-semibold text-slate-900">
                    +{(airQuality.screeningDeltaPm25UgM3 ?? 0).toFixed(2)}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    [{(airQuality.screeningLowUgM3 ?? 0).toFixed(2)}–{(airQuality.screeningHighUgM3 ?? 0).toFixed(2)}] µg/m³
                  </div>
                </div>

                <div className="pl-3">
                  <div className="font-sans text-[11px] text-slate-500">Ventilation (VC)</div>
                  <div className="mt-1 text-xl font-semibold text-slate-900">
                    {airQuality.drySeasonVcM2S.toFixed(0)}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    dry (1.8×) · {airQuality.ventilationCoeffM2S.toFixed(0)} ann m²/s
                  </div>
                </div>
              </div>

              {/* Dry-Season Peak vs Annual Harmonic Comparison Bars */}
              <div className="space-y-3 pt-1">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-800">
                      Dry-Season Peak ΔC (VC = {airQuality.drySeasonVcM2S.toFixed(0)} m²/s · 1.8× burn mult)
                    </span>
                    <span className="font-mono font-semibold text-red-700 tabular-nums">
                      +{(airQuality.dryPeakDeltaPm25UgM3 ?? 0).toFixed(2)} µg/m³
                    </span>
                  </div>
                  <div className="relative h-3 rounded-sm bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-sm bg-red-600/80"
                      style={{
                        width: `${Math.min(100, ((airQuality.dryPeakDeltaPm25UgM3 ?? 0) / boxScaleMax) * 100)}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-800">
                      Annual Harmonic ΔC (VC = {airQuality.ventilationCoeffM2S.toFixed(0)} m²/s)
                    </span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      +{(airQuality.screeningDeltaPm25UgM3 ?? 0).toFixed(2)} µg/m³
                    </span>
                  </div>
                  <div className="relative h-3 rounded-sm bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-sm bg-[#0D7A5F]/80"
                      style={{
                        width: `${Math.min(100, ((airQuality.screeningDeltaPm25UgM3 ?? 0) / boxScaleMax) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Mandatory Regional Uncertainty Notes */}
      <section
        aria-label="Regional uncertainty notes"
        className="rounded-lg border border-slate-200 bg-white p-5 space-y-3"
      >
        <div className="flex items-center gap-2">
          <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
          <h2 className="font-display text-base font-semibold text-slate-900">
            Regional Dispersion &amp; Attribution Uncertainty Notes
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-600 leading-relaxed">
          <div className="space-y-1">
            <h3 className="font-semibold text-slate-900">1. Seasonal Dry-Season Stagnation</h3>
            <p>
              In the Mekong basin (Feb–Apr dry season), mixing height drops and ventilation falls from{' '}
              <span className="font-mono">VC = 1,512 m²/s</span> (annual harmonic) to{' '}
              <span className="font-mono">830 m²/s</span> alongside a{' '}
              <span className="font-mono">1.8×</span> dry-season open-burning intensity multiplier. The box model isolates municipal waste increments (<span className="font-mono">ΔC</span>) separately from regional agricultural haze.
            </p>
          </div>
          <div className="space-y-1">
            <h3 className="font-semibold text-slate-900">2. Screening Box-Model Fetch Geometry</h3>
            <p>
              Steady-state ventilation uses <span className="font-mono">ΔC = (Q_flux · √A) / VC</span> across {isGlobal ? 'city-scale urban airsheds (e.g. Vientiane 3,920 km²)' : `${boundary.areaShort} (A = ${params.areaKm2.toLocaleString()} km², fetch √A = ${fetchKm} km)`} without secondary organic aerosol chemistry. Near-field concentrations within 300 m of burn piles can exceed basin averages.
            </p>
          </div>
          <div className="space-y-1">
            <h3 className="font-semibold text-slate-900">3. Open-Burning Emission Factor Spread</h3>
            <p>
              Wiedinmyer et al. (2014) dry-matter open-burning factors span{' '}
              <span className="font-mono">7.0–25.0 kg/t</span> PM₂.₅ around{' '}
              <span className="font-mono">9.8 kg/t</span> central (<span className="font-mono">11.9</span> PM₁₀,{' '}
              <span className="font-mono">0.65</span> BC, <span className="font-mono">38.0 kg/t</span> CO on open-burning dry mass; WtE stack <span className="font-mono">0.02 kg/t</span> PM₂.₅).
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
