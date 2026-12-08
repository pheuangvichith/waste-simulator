import { useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileImage, FileSpreadsheet, Image as ImageIcon } from 'lucide-react';
import { PresetId, SimulationRun, YearlySimulationPoint } from '../../simulation/types';
import { PRESET_ARTIFACTS } from '../../simulation/presets';

export type MasterLens = 'ghg' | 'overflow' | 'pm25';

export interface MasterStoryChartProps {
  run: SimulationRun;
  bauRun: SimulationRun;
  allPresetRuns: Record<Exclude<PresetId, 'custom'>, SimulationRun>;
  selectedYear: number;
  onSelectYear: (year: number) => void;
  onExportCsv: () => void;
  facilityShort?: string;
  facilityCaption?: string;
  areaCaption?: string;
  labels?: {
    ghgLens?: string;
    overflowLens?: string;
    pm25Lens?: string;
  };
}

type ViewTab = 'chart' | 'table';

function resolveTwoLabelY(
  y1: number,
  y2: number,
  minGap = 14,
  minY = 18,
  maxY = 282,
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

export function MasterStoryChart({
  run,
  bauRun,
  allPresetRuns,
  selectedYear,
  onSelectYear,
  onExportCsv,
  facilityShort,
  facilityCaption,
  areaCaption,
  labels,
}: MasterStoryChartProps) {
  const [lens, setLens] = useState<MasterLens>('ghg');
  const [viewTab, setViewTab] = useState<ViewTab>('chart');
  const [showComparisons, setShowComparisons] = useState(true);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const isGlobal = run.scope === 'global';
  const ghgLabel = labels?.ghgLens ?? 'GHG';
  const resolvedFacilityShort = facilityShort ?? (isGlobal ? 'Landfill' : 'KM32');
  const overflowLabel = labels?.overflowLens ?? (isGlobal ? 'Landfill Capacity' : `${resolvedFacilityShort} Capacity`);
  const pm25Label = labels?.pm25Lens ?? (isGlobal ? 'PM₂.₅ Loading' : 'PM₂.₅ Air');

  const activeColor =
    run.presetId === 'custom' ? '#0D7A5F' : PRESET_ARTIFACTS[run.presetId].color;
  const activeName =
    run.presetId === 'custom' ? 'Custom Policy' : PRESET_ARTIFACTS[run.presetId].shortName;

  const end2040 = run.series[run.series.length - 1];
  const bau2040 = bauRun.series[bauRun.series.length - 1];
  const ghgDelta2040 = end2040.ghgTotal - bau2040.ghgTotal;
  const ghgPctVsBau =
    bau2040.ghgTotal !== 0 ? (ghgDelta2040 / Math.abs(bau2040.ghgTotal)) * 100 : 0;

  const isAboveBau = run.presetId !== 'bau' && end2040.ghgTotal > bau2040.ghgTotal;
  const isMcfTrap =
    isAboveBau &&
    end2040.landfillMcfActive > 0.85 &&
    end2040.lfgCaptureActivePct < 25;

  const selectedIdx = Math.max(0, Math.min(run.series.length - 1, selectedYear - 2025));
  const inspectedIdx = hoverIdx !== null ? hoverIdx : selectedIdx;
  const inspectedPt = run.series[inspectedIdx];
  const inspectedBauPt = bauRun.series[inspectedIdx] ?? inspectedPt;

  // Capacity & overflow display divisors
  const capDiv = isGlobal ? 1_000_000 : 1_000;
  const capUnit = isGlobal ? 'Gt' : 'Mt';
  const ovDiv = isGlobal ? 1_000 : 1;
  const ovUnit = isGlobal ? 'Mt/yr' : 'kt/yr';

  // SVG Geometry
  const width = 860;
  const height = 320;
  const pad = { top: 26, right: 108, bottom: 36, left: 60 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const xScale = (idx: number) =>
    pad.left + (idx / Math.max(1, run.series.length - 1)) * plotW;

  const getVal = (pt: YearlySimulationPoint): number => {
    if (lens === 'ghg') return pt.ghgTotal;
    if (lens === 'overflow') return pt.landfillCapacity.remainingCapacityKt / capDiv;
    if (isGlobal) return pt.airQuality.pm25TotalLoadingTonnesYr / 1000; // kt/yr
    return pt.airQuality.dryPeakDeltaPm25UgM3 ?? 0;
  };

  const getPm25Band = (pt: YearlySimulationPoint): [number, number] => {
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

  let yMin = 0;
  let yMax = 100;
  if (lens === 'ghg') {
    const vals: number[] = [];
    for (const pt of run.series) {
      vals.push(pt.ghgTotal, pt.bauGhgTotal, pt.ghgPiLow, pt.ghgPiHigh);
    }
    if (showComparisons) {
      for (const pRun of Object.values(allPresetRuns)) {
        for (const pt of pRun.series) vals.push(pt.ghgTotal);
      }
    }
    const rawMin = Math.min(0, ...vals);
    const rawMax = Math.max(10, ...vals);
    yMin = rawMin < 0 ? Math.floor(rawMin / 20) * 20 : 0;
    yMax = Math.ceil((rawMax * 1.1) / 20) * 20;
  } else if (lens === 'overflow') {
    const maxCap = Math.max(
      1,
      ...run.series.map((p) => p.landfillCapacity.remainingCapacityKt / capDiv),
      ...bauRun.series.map((p) => p.landfillCapacity.remainingCapacityKt / capDiv),
    );
    yMin = 0;
    yMax = Math.ceil(maxCap * 1.15 * 10) / 10;
  } else {
    const pmVals: number[] = [];
    for (const p of run.series) {
      const [lo, hi] = getPm25Band(p);
      pmVals.push(getVal(p), lo, hi);
    }
    for (const p of bauRun.series) {
      pmVals.push(getVal(p));
    }
    const maxPm = Math.max(isGlobal ? 10 : 2.5, ...pmVals);
    yMin = 0;
    yMax = isGlobal
      ? Math.ceil((maxPm * 1.1) / 100) * 100
      : Math.ceil(maxPm * 1.1 * 10) / 10;
  }

  const ySpan = Math.max(1e-6, yMax - yMin);
  const yScale = (val: number) => pad.top + plotH - ((val - yMin) / ySpan) * plotH;

  const maxOverflowVal = Math.max(
    1,
    ...run.series.map((p) => p.landfillCapacity.annualOverflowKt / ovDiv),
    ...bauRun.series.map((p) => p.landfillCapacity.annualOverflowKt / ovDiv),
  );

  const toLinePath = (pts: Array<{ idx: number; val: number }>) =>
    pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xScale(p.idx).toFixed(1)},${yScale(p.val).toFixed(1)}`)
      .join(' ');

  const activeLine = toLinePath(run.series.map((p, idx) => ({ idx, val: getVal(p) })));
  const bauLine = toLinePath(bauRun.series.map((p, idx) => ({ idx, val: getVal(p) })));
  const annualDeltaLine =
    lens === 'pm25' && !isGlobal
      ? toLinePath(
          run.series.map((p, idx) => ({
            idx,
            val: p.airQuality.screeningDeltaPm25UgM3 ?? 0,
          })),
        )
      : '';

  // Uncertainty / PI Shaded Band
  const bandUpper = run.series.map((p, idx) => {
    const hi = lens === 'ghg' ? p.ghgPiHigh : getPm25Band(p)[1];
    return `${xScale(idx).toFixed(1)},${yScale(hi).toFixed(1)}`;
  });
  const bandLower = [...run.series]
    .reverse()
    .map((p, revIdx) => {
      const lo = lens === 'ghg' ? p.ghgPiLow : getPm25Band(p)[0];
      return `${xScale(run.series.length - 1 - revIdx).toFixed(1)},${yScale(lo).toFixed(1)}`;
    });
  const bandPolygonPath = `M ${bandUpper.join(' L ')} L ${bandLower.join(' L ')} Z`;

  const yTicks = Array.from({ length: 5 }, (_, i) => yMin + (ySpan * i) / 4);
  const xTickYears = [2025, 2028, 2030, 2033, 2035, 2038, 2040];

  const rawEndActiveY = yScale(getVal(end2040));
  const rawEndBauY = yScale(getVal(bau2040));
  const [labelActiveY, labelBauY] =
    run.presetId === 'bau'
      ? [rawEndBauY, rawEndBauY]
      : resolveTwoLabelY(rawEndActiveY, rawEndBauY, 14, pad.top + 8, height - pad.bottom - 8);

  const unitLabel =
    lens === 'ghg'
      ? run.unitGhg
      : lens === 'overflow'
      ? `${capUnit} remaining`
      : isGlobal
      ? 'kt PM₂.₅/yr'
      : 'µg/m³ ΔC';

  const inspectedActiveVal = getVal(inspectedPt);
  const inspectedBauVal = getVal(inspectedBauPt);

  const formatLensVal = (val: number) => {
    if (lens === 'ghg') return val.toFixed(1);
    if (lens === 'overflow') return `${val.toFixed(2)} ${capUnit}`;
    if (isGlobal) return `${val.toFixed(0)} kt`;
    return `+${val.toFixed(2)}`;
  };

  const formatTick = (val: number) => {
    if (lens === 'overflow') return val.toFixed(1);
    if (lens === 'pm25' && !isGlobal) return val.toFixed(1);
    return val.toFixed(0);
  };

  const handleSvgDownload = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const clone = svgRef.current.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const source = serializer.serializeToString(clone);
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `waste-simulator-${lens}-${run.scope}-${run.presetId}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handlePngDownload = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const clone = svgRef.current.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const source = serializer.serializeToString(clone);
    const svgBlob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = width * scale;
      canvas.height = height * scale;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob((pngBlob) => {
          if (!pngBlob) return;
          const pngUrl = URL.createObjectURL(pngBlob);
          const a = document.createElement('a');
          a.href = pngUrl;
          a.download = `waste-simulator-${lens}-${run.scope}-${run.presetId}-2x.png`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(pngUrl);
        }, 'image/png');
      }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  };

  const bauBreachIdx =
    bauRun.km32BreachYear !== null ? bauRun.km32BreachYear - 2025 : null;
  const activeBreachIdx =
    run.km32BreachYear !== null ? run.km32BreachYear - 2025 : null;

  return (
    <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
      {/* Dynamic Takeaway Headline Banner */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 border-b text-xs ${
          isAboveBau
            ? 'bg-amber-50/90 border-amber-200 text-amber-950'
            : run.presetId === 'bau'
            ? 'bg-red-50/70 border-red-200 text-red-950'
            : 'bg-emerald-50/60 border-emerald-200 text-slate-900'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2 font-medium">
          {isAboveBau ? (
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
          ) : run.presetId === 'bau' ? (
            <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-[#0D7A5F] shrink-0" />
          )}

          <span>
            <strong>{activeName}</strong>{' '}
            {run.presetId === 'bau' ? (
              <span className="font-mono tabular-nums">
                reaches {end2040.ghgTotal.toFixed(1)} {run.unitGhg} by 2040
              </span>
            ) : isMcfTrap ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="rounded bg-purple-100 border border-purple-300 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-purple-900">
                  MCF Trap +{ghgPctVsBau.toFixed(1)}% vs BAU
                </span>
                <span>by 2040 (un-captured anaerobic CH₄ exceeds open-dump baseline)</span>
              </span>
            ) : isAboveBau ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="rounded bg-amber-100 border border-amber-300 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-amber-900">
                  +{ghgPctVsBau.toFixed(1)}% GHG vs BAU
                </span>
                <span>by 2040</span>
              </span>
            ) : (
              <span className="font-mono tabular-nums text-[#0D7A5F] font-semibold">
                {ghgPctVsBau.toFixed(1)}% GHG vs BAU by 2040
              </span>
            )}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums">
          <span
            className={`rounded px-2 py-0.5 border ${
              run.km32BreachYear !== null
                ? 'bg-red-50 border-red-200 text-red-700'
                : 'bg-white border-emerald-200 text-[#0D7A5F]'
            }`}
          >
            {run.km32BreachYear !== null
              ? `Overflow in ${run.km32BreachYear}`
              : 'No overflow through 2040'}
          </span>
          {!isGlobal ? (
            <span
              className={`rounded px-2 py-0.5 border ${
                (end2040.airQuality.dryPeakDeltaPm25UgM3 ?? 0) >= 1.0
                  ? 'bg-red-50 border-red-200 text-red-700'
                  : 'bg-white border-slate-200 text-slate-700'
              }`}
            >
              2040 Dry-Peak ΔPM₂.₅: +{(end2040.airQuality.dryPeakDeltaPm25UgM3 ?? 0).toFixed(2)} µg/m³ ({end2040.airQuality.dryPeakStagnationRisk} stag.)
            </span>
          ) : (
            <span className="rounded px-2 py-0.5 border bg-white border-slate-200 text-slate-700">
              2040 PM₂.₅ Load: {(end2040.airQuality.pm25TotalLoadingTonnesYr / 1000).toFixed(0)} kt/yr
            </span>
          )}
        </div>
      </div>

      {/* Header Row: Title + 3-Lens Switcher + Comparison Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-slate-100">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Chart analytical lens"
            className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5"
          >
            {(
              [
                { id: 'ghg', label: ghgLabel },
                { id: 'overflow', label: overflowLabel },
                { id: 'pm25', label: pm25Label },
              ] as const
            ).map((item) => {
              const active = lens === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setLens(item.id)}
                  aria-pressed={active}
                  className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <span className="hidden md:inline text-xs text-slate-500">
            {lens === 'ghg'
              ? `${areaCaption ? `${areaCaption} · ` : ''}Net GHG (${run.unitGhg}) · 150-Path MC 90% PI (P05–P95)`
              : lens === 'overflow'
              ? `${facilityCaption ? `${facilityCaption} · ` : ''}Remaining Void (${capUnit}) & Overflow (${ovUnit})`
              : isGlobal
              ? `${areaCaption ? `${areaCaption} · ` : ''}Global Waste PM₂.₅ Loading (kt/yr) · EF [7–25]`
              : `${areaCaption ? `${areaCaption} · ` : ''}Area-Avg Dry-Peak ΔC (thick) & Annual ΔC (thin) (µg/m³)`}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {lens === 'ghg' && (
            <button
              type="button"
              onClick={() => setShowComparisons((prev) => !prev)}
              aria-pressed={showComparisons}
              className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                showComparisons
                  ? 'border-slate-300 bg-slate-100 text-slate-900'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              Other Presets: {showComparisons ? 'On' : 'Off'}
            </button>
          )}
        </div>
      </div>

      {/* Main Chart or Table Area */}
      {viewTab === 'chart' && (
        <div className="px-4 pt-2.5 pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-2 text-xs text-slate-600">
            <div className="inline-flex flex-wrap items-center gap-3 rounded-md border border-slate-200 bg-slate-50/80 px-2.5 py-1 font-mono text-[11px] tabular-nums">
              <span className="font-semibold text-slate-900">
                {inspectedPt.year}
                {hoverIdx === null ? ' (Selected)' : ''}
              </span>
              <span>
                Active:{' '}
                <strong style={{ color: activeColor }}>
                  {formatLensVal(inspectedActiveVal)}
                </strong>{' '}
                {lens === 'ghg' ? unitLabel : !isGlobal && lens === 'pm25' ? 'µg/m³ dry-peak' : ''}
              </span>
              <span>
                BAU:{' '}
                <strong className="text-slate-800">
                  {formatLensVal(inspectedBauVal)}
                </strong>
              </span>
              {lens === 'ghg' && (
                <span className="text-slate-500">
                  90% PI [{inspectedPt.ghgPiLow.toFixed(1)}, {inspectedPt.ghgPiHigh.toFixed(1)}]
                </span>
              )}
              {lens === 'overflow' && (
                <span className={inspectedPt.landfillCapacity.annualOverflowKt > 0 ? 'text-red-600 font-semibold' : 'text-slate-500'}>
                  Overflow: {(inspectedPt.landfillCapacity.annualOverflowKt / ovDiv).toFixed(1)} {ovUnit}
                </span>
              )}
              {lens === 'pm25' && !isGlobal && (
                <span className="text-slate-600">
                  Annual ΔC: +{(inspectedPt.airQuality.screeningDeltaPm25UgM3 ?? 0).toFixed(2)} µg/m³ · Stag: {inspectedPt.airQuality.dryPeakStagnationRisk}
                </span>
              )}
            </div>
            <span className="text-[11px] text-slate-400">
              Click any year (2025–2040) or milestone pin to drill down
            </span>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${width} ${height}`}
              role="img"
              aria-label={`Master 15-year ${lens} trajectory chart from 2025 to 2040`}
              className="w-full h-auto min-w-[560px] cursor-crosshair select-none"
              onMouseLeave={() => setHoverIdx(null)}
            >
              {/* Horizontal Gridlines & Y-Axis Labels */}
              {yTicks.map((tick, i) => {
                const y = yScale(tick);
                return (
                  <g key={i}>
                    <line
                      x1={pad.left}
                      x2={width - pad.right}
                      y1={y}
                      y2={y}
                      stroke={tick === 0 ? '#94A3B8' : '#E2E8F0'}
                      strokeDasharray={tick === 0 ? undefined : '3 3'}
                    />
                    <text
                      x={pad.left - 10}
                      y={y + 3.5}
                      textAnchor="end"
                      fill="#64748B"
                      fontSize={10}
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    >
                      {formatTick(tick)}
                    </text>
                  </g>
                );
              })}

              {/* Y-Axis Unit Label */}
              <text
                x={pad.left}
                y={14}
                fill="#64748B"
                fontSize={10}
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              >
                {unitLabel}
              </text>

              {/* LENS: OVERFLOW — Annual Overflow Bars & 0 Mt Exhaustion Threshold */}
              {lens === 'overflow' && (
                <g>
                  {run.series.map((pt, idx) => {
                    const ov = pt.landfillCapacity.annualOverflowKt / ovDiv;
                    if (ov <= 0) return null;
                    const barH = (ov / maxOverflowVal) * (plotH * 0.42);
                    const barW = Math.max(8, plotW / 24);
                    return (
                      <rect
                        key={`ov-bar-${pt.year}`}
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
                  <line
                    x1={pad.left}
                    x2={width - pad.right}
                    y1={yScale(0)}
                    y2={yScale(0)}
                    stroke="#DC2626"
                    strokeWidth={1.5}
                    strokeDasharray="5 4"
                  />
                  <text
                    x={pad.left + 6}
                    y={yScale(0) + 12}
                    fill="#DC2626"
                    fontSize={9.5}
                    fontWeight={600}
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  >
                    0 {capUnit} Exhaustion (Overflow bars: {ovUnit})
                  </text>
                </g>
              )}

              {/* LENS: GHG — Muted Other Preset Curves */}
              {lens === 'ghg' &&
                showComparisons &&
                (Object.entries(allPresetRuns) as Array<
                  [Exclude<PresetId, 'custom'>, SimulationRun]
                >).map(([id, pRun]) => {
                  if (id === run.presetId || id === 'bau') return null;
                  const path = toLinePath(
                    pRun.series.map((p, idx) => ({ idx, val: p.ghgTotal })),
                  );
                  return (
                    <path
                      key={id}
                      d={path}
                      fill="none"
                      stroke={PRESET_ARTIFACTS[id].color}
                      strokeOpacity={0.22}
                      strokeWidth={1.5}
                    />
                  );
                })}

              {/* Uncertainty Band (95% MC PI for GHG; EF [7-25] for PM2.5) */}
              {(lens === 'ghg' || lens === 'pm25') && (
                <path d={bandPolygonPath} fill={activeColor} fillOpacity={0.13} stroke="none" />
              )}

              {/* BAU Baseline Reference Line */}
              <path
                d={bauLine}
                fill="none"
                stroke="#DC2626"
                strokeWidth={run.presetId === 'bau' ? 2.8 : 1.75}
                strokeDasharray={run.presetId === 'bau' ? undefined : '6 4'}
              />

              {/* Thin Annual Box ΔC Line (Vientiane PM2.5 lens) */}
              {lens === 'pm25' && !isGlobal && annualDeltaLine && (
                <path
                  d={annualDeltaLine}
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
                  d={activeLine}
                  fill="none"
                  stroke={activeColor}
                  strokeWidth={2.8}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              )}

              {/* Direct End Labels on Right Edge */}
              {run.presetId === 'bau' ? (
                <g>
                  <line
                    x1={xScale(15) + 3}
                    x2={xScale(15) + 10}
                    y1={rawEndBauY}
                    y2={labelBauY}
                    stroke="#DC2626"
                    strokeOpacity={0.5}
                    strokeWidth={1}
                  />
                  <text
                    x={xScale(15) + 12}
                    y={labelBauY + 3.5}
                    fill="#DC2626"
                    fontSize={10.5}
                    fontWeight={700}
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  >
                    BAU ({formatLensVal(getVal(bau2040))})
                  </text>
                </g>
              ) : (
                <g>
                  <line
                    x1={xScale(15) + 3}
                    x2={xScale(15) + 10}
                    y1={rawEndBauY}
                    y2={labelBauY}
                    stroke="#DC2626"
                    strokeOpacity={0.45}
                    strokeWidth={1}
                  />
                  <text
                    x={xScale(15) + 12}
                    y={labelBauY + 3.5}
                    fill="#DC2626"
                    fontSize={10}
                    fontWeight={600}
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  >
                    BAU ({formatLensVal(getVal(bau2040))})
                  </text>

                  <line
                    x1={xScale(15) + 3}
                    x2={xScale(15) + 10}
                    y1={rawEndActiveY}
                    y2={labelActiveY}
                    stroke={activeColor}
                    strokeOpacity={0.55}
                    strokeWidth={1}
                  />
                  <text
                    x={xScale(15) + 12}
                    y={labelActiveY + 3.5}
                    fill={activeColor}
                    fontSize={10.5}
                    fontWeight={700}
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  >
                    Active ({formatLensVal(getVal(end2040))})
                  </text>
                </g>
              )}

              {/* Selected Year Vertical Cursor Line */}
              <line
                x1={xScale(selectedIdx)}
                x2={xScale(selectedIdx)}
                y1={pad.top}
                y2={height - pad.bottom}
                stroke="#0F172A"
                strokeOpacity={0.32}
                strokeWidth={1.25}
              />

              {hoverIdx !== null && hoverIdx !== selectedIdx && (
                <line
                  x1={xScale(hoverIdx)}
                  x2={xScale(hoverIdx)}
                  y1={pad.top}
                  y2={height - pad.bottom}
                  stroke="#64748B"
                  strokeOpacity={0.3}
                  strokeDasharray="2 2"
                />
              )}

              <circle
                cx={xScale(inspectedIdx)}
                cy={yScale(inspectedBauVal)}
                r={3.8}
                fill="#FFFFFF"
                stroke="#DC2626"
                strokeWidth={2}
              />
              {run.presetId !== 'bau' && (
                <circle
                  cx={xScale(inspectedIdx)}
                  cy={yScale(inspectedActiveVal)}
                  r={5.2}
                  fill={activeColor}
                  stroke="#FFFFFF"
                  strokeWidth={2}
                />
              )}

              {/* X-Axis Year Ticks */}
              {xTickYears.map((yr) => {
                const idx = yr - 2025;
                const isSel = yr === selectedYear;
                return (
                  <text
                    key={yr}
                    x={xScale(idx)}
                    y={height - 12}
                    textAnchor="middle"
                    fill={isSel ? '#0D7A5F' : '#64748B'}
                    fontSize={10}
                    fontWeight={isSel ? 700 : 400}
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    className="cursor-pointer"
                    onClick={() => onSelectYear(yr)}
                  >
                    {yr}
                  </text>
                );
              })}

              {/* Interactive Full-Column Hit Zones */}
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
                    className="cursor-pointer"
                    onMouseEnter={() => setHoverIdx(idx)}
                    onClick={() => onSelectYear(pt.year)}
                  />
                );
              })}

              {/* Clickable Milestone Pins */}
              {lens === 'ghg' && (
                <g>
                  {bauBreachIdx !== null && bauRun.km32BreachYear !== null && (
                    <g
                      className="cursor-pointer"
                      onClick={() => onSelectYear(bauRun.km32BreachYear!)}
                    >
                      <circle
                        cx={xScale(bauBreachIdx)}
                        cy={yScale(bauRun.series[bauBreachIdx].ghgTotal)}
                        r={4.5}
                        fill="#FFFFFF"
                        stroke="#DC2626"
                        strokeWidth={2}
                      />
                      <rect
                        x={xScale(bauBreachIdx) - 24}
                        y={yScale(bauRun.series[bauBreachIdx].ghgTotal) - 22}
                        width={48}
                        height={15}
                        rx={3}
                        fill="#FEF2F2"
                        stroke="#FCA5A5"
                      />
                      <text
                        x={xScale(bauBreachIdx)}
                        y={yScale(bauRun.series[bauBreachIdx].ghgTotal) - 11.5}
                        textAnchor="middle"
                        fill="#B91C1C"
                        fontSize={9}
                        fontWeight={600}
                        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                      >
                        Overflow {bauRun.km32BreachYear}
                      </text>
                    </g>
                  )}

                  <g className="cursor-pointer" onClick={() => onSelectYear(2040)}>
                    <circle
                      cx={xScale(15)}
                      cy={yScale(end2040.ghgTotal)}
                      r={4.5}
                      fill={activeColor}
                      stroke="#FFFFFF"
                      strokeWidth={1.8}
                    />
                    <rect
                      x={xScale(15) - 56}
                      y={Math.max(pad.top + 2, yScale(end2040.ghgTotal) - 24)}
                      width={54}
                      height={15}
                      rx={3}
                      fill="#F8FAFC"
                      stroke="#CBD5E1"
                    />
                    <text
                      x={xScale(15) - 29}
                      y={Math.max(pad.top + 12.5, yScale(end2040.ghgTotal) - 13.5)}
                      textAnchor="middle"
                      fill="#0F172A"
                      fontSize={9}
                      fontWeight={600}
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    >
                      2040 Gap
                    </text>
                  </g>
                </g>
              )}

              {lens === 'overflow' && (
                <g>
                  {bauBreachIdx !== null && bauRun.km32BreachYear !== null && (
                    <g
                      className="cursor-pointer"
                      onClick={() => onSelectYear(bauRun.km32BreachYear!)}
                    >
                      <circle
                        cx={xScale(bauBreachIdx)}
                        cy={yScale(getVal(bauRun.series[bauBreachIdx]))}
                        r={5}
                        fill="#FFFFFF"
                        stroke="#DC2626"
                        strokeWidth={2.2}
                      />
                      <line
                        x1={xScale(bauBreachIdx)}
                        x2={xScale(bauBreachIdx)}
                        y1={yScale(getVal(bauRun.series[bauBreachIdx])) - 6}
                        y2={Math.max(pad.top + 18, yScale(getVal(bauRun.series[bauBreachIdx])) - 28)}
                        stroke="#DC2626"
                        strokeOpacity={0.6}
                        strokeDasharray="2 2"
                      />
                      <rect
                        x={xScale(bauBreachIdx) - 38}
                        y={Math.max(pad.top + 2, yScale(getVal(bauRun.series[bauBreachIdx])) - 42)}
                        width={76}
                        height={15}
                        rx={3}
                        fill="#FEF2F2"
                        stroke="#FCA5A5"
                      />
                      <text
                        x={xScale(bauBreachIdx)}
                        y={Math.max(pad.top + 12.5, yScale(getVal(bauRun.series[bauBreachIdx])) - 31.5)}
                        textAnchor="middle"
                        fill="#B91C1C"
                        fontSize={9}
                        fontWeight={700}
                        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                      >
                        BAU Ov {bauRun.km32BreachYear}
                      </text>
                    </g>
                  )}

                  {activeBreachIdx !== null &&
                    run.km32BreachYear !== null &&
                    run.presetId !== 'bau' && (
                      <g
                        className="cursor-pointer"
                        onClick={() => onSelectYear(run.km32BreachYear!)}
                      >
                        <circle
                          cx={xScale(activeBreachIdx)}
                          cy={yScale(getVal(run.series[activeBreachIdx]))}
                          r={5}
                          fill={activeColor}
                          stroke="#FFFFFF"
                          strokeWidth={2}
                        />
                        <line
                          x1={xScale(activeBreachIdx)}
                          x2={xScale(activeBreachIdx)}
                          y1={yScale(getVal(run.series[activeBreachIdx])) - 6}
                          y2={Math.max(pad.top + 38, yScale(getVal(run.series[activeBreachIdx])) - 48)}
                          stroke={activeColor}
                          strokeOpacity={0.65}
                          strokeDasharray="2 2"
                        />
                        <rect
                          x={xScale(activeBreachIdx) - 44}
                          y={Math.max(pad.top + 22, yScale(getVal(run.series[activeBreachIdx])) - 62)}
                          width={88}
                          height={15}
                          rx={3}
                          fill="#FFFFFF"
                          stroke={activeColor}
                          strokeOpacity={0.7}
                        />
                        <text
                          x={xScale(activeBreachIdx)}
                          y={Math.max(pad.top + 32.5, yScale(getVal(run.series[activeBreachIdx])) - 51.5)}
                          textAnchor="middle"
                          fill={activeColor}
                          fontSize={9}
                          fontWeight={700}
                          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                        >
                          Active Ov {run.km32BreachYear}
                        </text>
                      </g>
                    )}
                </g>
              )}
            </svg>
          </div>
        </div>
      )}

      {viewTab === 'table' && (
        <div className="max-h-[340px] overflow-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-4 font-medium">Year</th>
                <th className="py-2.5 px-3 font-medium text-right">
                  Active ({unitLabel})
                </th>
                <th className="py-2.5 px-3 font-medium text-right">
                  BAU ({unitLabel})
                </th>
                <th className="py-2.5 px-3 font-medium text-right">
                  Δ vs BAU
                </th>
                <th className="py-2.5 px-4 font-medium text-right">
                  {lens === 'ghg'
                    ? '90% PI Range (P05–P95)'
                    : lens === 'overflow'
                    ? `Annual Overflow (${ovUnit})`
                    : isGlobal
                    ? 'EF [7–25] Range'
                    : 'Annual ΔC / Stagnation'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {run.series.map((pt, idx) => {
                const bPt = bauRun.series[idx] ?? pt;
                const val = getVal(pt);
                const bauVal = getVal(bPt);
                const diff = val - bauVal;
                const isSelected = pt.year === selectedYear;
                const [pmLo, pmHi] = getPm25Band(pt);
                // For remaining capacity, higher is better; for GHG/PM2.5, lower is better
                const isGoodDiff = lens === 'overflow' ? diff >= 0 : diff <= 0;

                return (
                  <tr
                    key={pt.year}
                    onClick={() => onSelectYear(pt.year)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-[#0D7A5F]/8 font-semibold' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2 px-4 text-slate-900">{pt.year}</td>
                    <td className="py-2 px-3 text-right text-slate-900">
                      {formatLensVal(val)}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-600">
                      {formatLensVal(bauVal)}
                    </td>
                    <td
                      className={`py-2 px-3 text-right ${
                        isGoodDiff ? 'text-[#0D7A5F]' : 'text-red-600'
                      }`}
                    >
                      {diff >= 0 ? '+' : '−'}
                      {lens === 'overflow'
                        ? `${Math.abs(diff).toFixed(2)} ${capUnit}`
                        : isGlobal && lens === 'pm25'
                        ? `${Math.abs(diff).toFixed(0)} kt`
                        : Math.abs(diff).toFixed(lens === 'pm25' ? 2 : 1)}
                    </td>
                    <td className="py-2 px-4 text-right text-slate-500">
                      {lens === 'ghg'
                        ? `${pt.ghgPiLow.toFixed(1)}–${pt.ghgPiHigh.toFixed(1)}`
                        : lens === 'overflow'
                        ? `${(pt.landfillCapacity.annualOverflowKt / ovDiv).toFixed(1)} ${ovUnit}`
                        : isGlobal
                        ? `${pmLo.toFixed(0)}–${pmHi.toFixed(0)} kt`
                        : `+${(pt.airQuality.screeningDeltaPm25UgM3 ?? 0).toFixed(2)} · ${pt.airQuality.dryPeakStagnationRisk}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Bottom Export Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/80 px-4 py-2">
        <div role="tablist" aria-label="Master chart view mode" className="flex items-center gap-1">
          {(['chart', 'table'] as ViewTab[]).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={viewTab === tab}
              onClick={() => setViewTab(tab)}
              className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
                viewTab === tab
                  ? 'bg-white text-slate-900 border border-slate-200 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePngDownload}
            disabled={viewTab !== 'chart'}
            className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-45 transition-colors whitespace-nowrap"
          >
            <FileImage className="h-3.5 w-3.5 text-slate-500" />
            PNG 2×
          </button>
          <button
            type="button"
            onClick={handleSvgDownload}
            disabled={viewTab !== 'chart'}
            className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-45 transition-colors whitespace-nowrap"
          >
            <ImageIcon className="h-3.5 w-3.5 text-slate-500" />
            SVG
          </button>
          <button
            type="button"
            onClick={onExportCsv}
            className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-slate-500" />
            CSV
          </button>
        </div>
      </div>
    </div>
  );
}
