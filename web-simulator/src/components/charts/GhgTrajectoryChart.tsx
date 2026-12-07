import { useRef, useState } from 'react';
import { Download, FileImage, FileSpreadsheet, Image as ImageIcon } from 'lucide-react';
import { PresetId, SimulationRun } from '../../simulation/types';
import { PRESET_ARTIFACTS } from '../../simulation/presets';

function resolveTwoLabelY(
  y1: number,
  y2: number,
  minGap = 14,
  minY = 16,
  maxY = 300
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

interface GhgTrajectoryChartProps {
  run: SimulationRun;
  bauRun: SimulationRun;
  selectedYear: number;
  onSelectYear: (year: number) => void;
  onExportCsv: () => void;
  showAllPresets?: Record<Exclude<PresetId, 'custom'>, SimulationRun>;
  compact?: boolean;
  title?: string;
  subtitle?: string;
}

type OwidTab = 'chart' | 'table' | 'sources';

export function GhgTrajectoryChart({
  run,
  bauRun,
  selectedYear,
  onSelectYear,
  onExportCsv,
  showAllPresets,
  compact = false,
  title = '15-Year Net GHG Emissions Trajectory (2025–2040)',
  subtitle = 'IPCC Tier-2 FOD (4.A Landfill & Open Dump) + 4.B Compost/AD + 4.C Open Burning & WtE (excl. Biogenic CO₂ memo)',
}: GhgTrajectoryChartProps) {
  const [activeTab, setActiveTab] = useState<OwidTab>('chart');
  const [showPiBand, setShowPiBand] = useState(true);
  const [showComparisonCurves, setShowComparisonCurves] = useState(Boolean(showAllPresets));
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const width = 820;
  const height = compact ? 290 : 350;
  const pad = { top: 24, right: 86, bottom: 38, left: 62 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  // Compute y-axis bounds across active run, PI bounds, BAU, and optional presets
  const allValues: number[] = [];
  for (const pt of run.series) {
    allValues.push(pt.ghgTotal, pt.bauGhgTotal);
    if (showPiBand) {
      allValues.push(pt.ghgPiLow, pt.ghgPiHigh);
    }
  }
  if (showAllPresets && showComparisonCurves) {
    for (const pRun of Object.values(showAllPresets)) {
      for (const pt of pRun.series) allValues.push(pt.ghgTotal);
    }
  }

  const rawMin = Math.min(0, ...allValues);
  const rawMax = Math.max(10, ...allValues);
  const yMin = rawMin < 0 ? Math.floor(rawMin / 20) * 20 : 0;
  const yMax = Math.ceil((rawMax * 1.08) / 20) * 20;
  const ySpan = Math.max(1, yMax - yMin);

  const xScale = (idx: number) => pad.left + (idx / (run.series.length - 1)) * plotW;
  const yScale = (val: number) => pad.top + plotH - ((val - yMin) / ySpan) * plotH;

  const toLinePath = (pts: Array<{ stepIndex: number; val: number }>) =>
    pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xScale(p.stepIndex).toFixed(1)},${yScale(p.val).toFixed(1)}`)
      .join(' ');

  const activeLine = toLinePath(run.series.map((p) => ({ stepIndex: p.stepIndex, val: p.ghgTotal })));
  const bauLine = toLinePath(bauRun.series.map((p) => ({ stepIndex: p.stepIndex, val: p.ghgTotal })));

  // 95% PI Shaded Area Polygon
  const piUpper = run.series.map((p) => `${xScale(p.stepIndex).toFixed(1)},${yScale(p.ghgPiHigh).toFixed(1)}`);
  const piLower = [...run.series]
    .reverse()
    .map((p) => `${xScale(p.stepIndex).toFixed(1)},${yScale(p.ghgPiLow).toFixed(1)}`);
  const piPolygonPath = `M ${piUpper.join(' L ')} L ${piLower.join(' L ')} Z`;

  // Y ticks (5 clean ticks)
  const yTicks = Array.from({ length: 5 }, (_, i) => yMin + (ySpan * i) / 4);
  const xTickYears = [2025, 2028, 2030, 2033, 2035, 2038, 2040];

  const activeColor =
    run.presetId === 'custom' ? '#0D7A5F' : PRESET_ARTIFACTS[run.presetId].color;

  const selectedIdx = Math.max(0, Math.min(run.series.length - 1, selectedYear - 2025));
  const inspectedIdx = hoverIdx !== null ? hoverIdx : selectedIdx;
  const inspectedPt = run.series[inspectedIdx];

  const endActivePt = run.series[run.series.length - 1];
  const endBauPt = bauRun.series[bauRun.series.length - 1] ?? endActivePt;
  const rawEndActiveY = yScale(endActivePt.ghgTotal);
  const rawEndBauY = yScale(endBauPt.ghgTotal);
  const [labelActiveY, labelBauY] =
    run.presetId === 'bau'
      ? [rawEndBauY, rawEndBauY]
      : resolveTwoLabelY(rawEndActiveY, rawEndBauY, 14, pad.top + 8, height - pad.bottom - 8);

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
    a.download = `ghg-trajectory-${run.scope}-${run.presetId}.svg`;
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
          a.download = `ghg-trajectory-${run.scope}-${run.presetId}-2x.png`;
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

  return (
    <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-4 pb-3 border-b border-slate-100">
        <div className="min-w-0">
          <h3 className="font-display text-base font-semibold text-slate-900">{title}</h3>
          <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPiBand((prev) => !prev)}
            aria-pressed={showPiBand}
            className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
              showPiBand
                ? 'border-[#0D7A5F]/40 bg-[#0D7A5F]/8 text-[#0D7A5F]'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            90% PI (P05–P95): {showPiBand ? 'On' : 'Off'}
          </button>
          {showAllPresets && (
            <button
              type="button"
              onClick={() => setShowComparisonCurves((prev) => !prev)}
              aria-pressed={showComparisonCurves}
              className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                showComparisonCurves
                  ? 'border-slate-300 bg-slate-100 text-slate-900'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              All Presets: {showComparisonCurves ? 'Shown' : 'Hidden'}
            </button>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      {activeTab === 'chart' && (
        <div className="px-4 pt-3 pb-2">
          {/* Interactive Crosshair Readout Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-2 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
              <span className="font-semibold text-slate-900">Year {inspectedPt.year}</span>
              <span>
                Active:{' '}
                <strong style={{ color: activeColor }}>
                  {inspectedPt.ghgTotal.toFixed(1)}
                </strong>{' '}
                {run.unitGhg}
              </span>
              {showPiBand && (
                <span className="text-slate-500">
                  90% PI [{inspectedPt.ghgPiLow.toFixed(1)}, {inspectedPt.ghgPiHigh.toFixed(1)}]
                </span>
              )}
              <span>
                BAU:{' '}
                <strong className="text-slate-800">{inspectedPt.bauGhgTotal.toFixed(1)}</strong>
              </span>
              <span className="text-[#0D7A5F]">
                Δ vs BAU:{' '}
                {Math.abs(inspectedPt.ghgAbatementVsBau) < 0.05
                  ? '0.0'
                  : `${inspectedPt.ghgAbatementVsBau >= 0 ? '−' : '+'}${Math.abs(inspectedPt.ghgAbatementVsBau).toFixed(1)}`}
              </span>
            </div>
            <span className="text-[11px] text-slate-400">
              Click any year to sync timeline
            </span>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${width} ${height}`}
              role="img"
              aria-label={`15-year GHG emissions chart in ${run.unitGhg} from 2025 to 2040`}
              className="w-full h-auto min-w-[540px] cursor-crosshair select-none"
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
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-500 font-mono text-[10px]"
                    >
                      {tick.toFixed(0)}
                    </text>
                  </g>
                );
              })}

              {/* Y-Axis Unit Label */}
              <text
                x={pad.left}
                y={14}
                className="fill-slate-500 font-mono text-[10px]"
              >
                {run.unitGhg}
              </text>

              {/* Critical Reference Line: 2030 NDC Milestone */}
              <g>
                <line
                  x1={xScale(5)}
                  x2={xScale(5)}
                  y1={pad.top}
                  y2={height - pad.bottom}
                  stroke="#94A3B8"
                  strokeDasharray="4 4"
                />
                <text
                  x={xScale(5) + 5}
                  y={pad.top + 12}
                  className="fill-slate-500 font-mono text-[10px]"
                >
                  2030 NDC Milestone
                </text>
              </g>

              {/* Critical Reference Line: KM32 Breach Year if applicable */}
              {run.km32BreachYear !== null && (
                <g>
                  <line
                    x1={xScale(run.km32BreachYear - 2025)}
                    x2={xScale(run.km32BreachYear - 2025)}
                    y1={pad.top}
                    y2={height - pad.bottom}
                    stroke="#DC2626"
                    strokeDasharray="2 3"
                  />
                  <text
                    x={Math.min(width - pad.right - 115, xScale(run.km32BreachYear - 2025) + 5)}
                    y={pad.top + 26}
                    className="fill-red-600 font-mono text-[10px] font-medium"
                  >
                    KM32 Full ({run.km32BreachYear})
                  </text>
                </g>
              )}

              {/* Optional Faint Preset Context Lines */}
              {showAllPresets &&
                showComparisonCurves &&
                (Object.entries(showAllPresets) as Array<
                  [Exclude<PresetId, 'custom'>, SimulationRun]
                >).map(([id, pRun]) => {
                  if (id === run.presetId || id === 'bau') return null;
                  const path = toLinePath(
                    pRun.series.map((p) => ({ stepIndex: p.stepIndex, val: p.ghgTotal }))
                  );
                  return (
                    <path
                      key={id}
                      d={path}
                      fill="none"
                      stroke={PRESET_ARTIFACTS[id].color}
                      strokeOpacity={0.3}
                      strokeWidth={1.5}
                    />
                  );
                })}

              {/* 95% Prediction Interval Band */}
              {showPiBand && (
                <path d={piPolygonPath} fill={activeColor} fillOpacity={0.13} stroke="none" />
              )}

              {/* BAU Baseline Reference Line */}
              <path
                d={bauLine}
                fill="none"
                stroke="#DC2626"
                strokeWidth={run.presetId === 'bau' ? 2.5 : 1.75}
                strokeDasharray={run.presetId === 'bau' ? undefined : '5 4'}
              />

              {/* Active Scenario Curve */}
              {run.presetId !== 'bau' && (
                <path
                  d={activeLine}
                  fill="none"
                  stroke={activeColor}
                  strokeWidth={2.75}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              )}

              {/* Direct End-of-Line Labels at 2040 Right Edge */}
              {run.presetId === 'bau' ? (
                <g>
                  <line
                    x1={xScale(run.series.length - 1) + 3}
                    x2={xScale(run.series.length - 1) + 9}
                    y1={rawEndBauY}
                    y2={labelBauY}
                    stroke="#DC2626"
                    strokeOpacity={0.5}
                    strokeWidth={1}
                  />
                  <text
                    x={xScale(run.series.length - 1) + 11}
                    y={labelBauY + 3.5}
                    fill="#DC2626"
                    fontSize={10}
                    fontWeight={700}
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  >
                    BAU ({endBauPt.ghgTotal.toFixed(0)})
                  </text>
                </g>
              ) : (
                <g>
                  <line
                    x1={xScale(run.series.length - 1) + 3}
                    x2={xScale(run.series.length - 1) + 9}
                    y1={rawEndBauY}
                    y2={labelBauY}
                    stroke="#DC2626"
                    strokeOpacity={0.45}
                    strokeWidth={1}
                  />
                  <text
                    x={xScale(run.series.length - 1) + 11}
                    y={labelBauY + 3.5}
                    fill="#DC2626"
                    fontSize={10}
                    fontWeight={600}
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  >
                    BAU ({endBauPt.ghgTotal.toFixed(0)})
                  </text>
                  <line
                    x1={xScale(run.series.length - 1) + 3}
                    x2={xScale(run.series.length - 1) + 9}
                    y1={rawEndActiveY}
                    y2={labelActiveY}
                    stroke={activeColor}
                    strokeOpacity={0.55}
                    strokeWidth={1}
                  />
                  <text
                    x={xScale(run.series.length - 1) + 11}
                    y={labelActiveY + 3.5}
                    fill={activeColor}
                    fontSize={10}
                    fontWeight={700}
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  >
                    Active ({endActivePt.ghgTotal.toFixed(0)})
                  </text>
                </g>
              )}

              {/* Selected / Hovered Vertical Crosshair */}
              <line
                x1={xScale(inspectedIdx)}
                x2={xScale(inspectedIdx)}
                y1={pad.top}
                y2={height - pad.bottom}
                stroke="#0F172A"
                strokeOpacity={0.25}
                strokeWidth={1}
              />

              {/* Highlighted Nodes */}
              <circle
                cx={xScale(inspectedIdx)}
                cy={yScale(inspectedPt.bauGhgTotal)}
                r={3.5}
                fill="#FFFFFF"
                stroke="#DC2626"
                strokeWidth={2}
              />
              <circle
                cx={xScale(inspectedIdx)}
                cy={yScale(inspectedPt.ghgTotal)}
                r={5}
                fill={activeColor}
                stroke="#FFFFFF"
                strokeWidth={2}
              />

              {/* X-Axis Year Ticks */}
              {xTickYears.map((yr) => {
                const idx = yr - 2025;
                return (
                  <text
                    key={yr}
                    x={xScale(idx)}
                    y={height - 14}
                    textAnchor="middle"
                    className={`font-mono text-[10px] ${
                      yr === selectedYear ? 'fill-[#0D7A5F] font-semibold' : 'fill-slate-500'
                    }`}
                  >
                    {yr}
                  </text>
                );
              })}

              {/* Interactive Hit Zones for Every Year */}
              {run.series.map((pt, idx) => {
                const colW = plotW / (run.series.length - 1);
                return (
                  <rect
                    key={pt.year}
                    x={xScale(idx) - colW / 2}
                    y={pad.top}
                    width={colW}
                    height={plotH}
                    fill="transparent"
                    onMouseEnter={() => setHoverIdx(idx)}
                    onClick={() => onSelectYear(pt.year)}
                  />
                );
              })}
            </svg>
          </div>
        </div>
      )}

      {activeTab === 'table' && (
        <div className="max-h-[340px] overflow-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-4 font-medium">Year</th>
                <th className="py-2.5 px-3 font-medium text-right">Net GHG ({run.unitGhg.split(' ')[0]})</th>
                <th className="py-2.5 px-3 font-medium text-right">90% PI (P05–P95)</th>
                <th className="py-2.5 px-3 font-medium text-right">BAU Baseline</th>
                <th className="py-2.5 px-3 font-medium text-right">Abatement</th>
                <th className="py-2.5 px-4 font-medium text-right">KM32 Fill</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {run.series.map((pt) => {
                const isSelected = pt.year === selectedYear;
                return (
                  <tr
                    key={pt.year}
                    onClick={() => onSelectYear(pt.year)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-[#0D7A5F]/8 font-semibold' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2 px-4 text-slate-900">{pt.year}</td>
                    <td className="py-2 px-3 text-right text-slate-900">{pt.ghgTotal.toFixed(1)}</td>
                    <td className="py-2 px-3 text-right text-slate-500">
                      {pt.ghgPiLow.toFixed(1)} – {pt.ghgPiHigh.toFixed(1)}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-600">{pt.bauGhgTotal.toFixed(1)}</td>
                    <td
                      className={`py-2 px-3 text-right ${
                        Math.abs(pt.ghgAbatementVsBau) < 0.05
                          ? 'text-slate-600'
                          : pt.ghgAbatementVsBau >= 0
                          ? 'text-[#0D7A5F]'
                          : 'text-red-600'
                      }`}
                    >
                      {Math.abs(pt.ghgAbatementVsBau) < 0.05
                        ? '0.0'
                        : `${pt.ghgAbatementVsBau >= 0 ? '−' : '+'}${Math.abs(pt.ghgAbatementVsBau).toFixed(1)}`}
                    </td>
                    <td className="py-2 px-4 text-right text-slate-700">
                      {pt.km32FillPct.toFixed(1)}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'sources' && (
        <div className="p-5 space-y-3 text-xs text-slate-600 leading-relaxed">
          <p>
            <strong className="text-slate-900">Model Provenance:</strong>{' '}
            <code className="font-mono text-[11px] text-slate-800">engine/v2</code> (<code className="font-mono text-[11px] text-slate-800">v2.2.0</code>) calibrated to{' '}
            <code className="font-mono text-[11px] text-slate-800">v2_model_bundle.json</code> using IPCC 2006 / 2019 Refinement Volume 5 (Waste) Tier-2 First-Order Decay (FOD) with a 100-year piecewise spin-up.
          </p>
          <p>
            <strong className="text-slate-900">Key Parameters:</strong> AR5 GWP₁₀₀ = 28 (optional AR6 WGI Errata Oct 2025 non-fossil CH₄ = 25.3, fossil = 28.1, N₂O = 267); 7-fraction waste composition DOC &amp; climate-zoned decay k; 150-path Monte Carlo 90% central PI (P05–P95); zero-fit validation across 126 countries (R² log1p = 0.7776, Pearson r = 0.887, MedAPE = 42.88%).
          </p>
          <p>
            <strong className="text-slate-900">License &amp; Citation:</strong> World Bank What a Waste 2.0, EDGAR v8.0 / EDGAR 2024 (4.A–4.C), Climate TRACE v6, and Vientiane Capital Prefecture Field 2024 (GGGI / JICA / WB PWMP P510198).
          </p>
        </div>
      )}

      {/* OWID-Style Bottom Chart Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/80 px-4 py-2">
        <div role="tablist" aria-label="Chart view mode" className="flex items-center gap-1">
          {(['chart', 'table', 'sources'] as OwidTab[]).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={activeTab === tab}
              onClick={() => setActiveTab(tab)}
              className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
                activeTab === tab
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
            onClick={onExportCsv}
            className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-slate-500" />
            CSV
          </button>
          <button
            type="button"
            onClick={handleSvgDownload}
            disabled={activeTab !== 'chart'}
            className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-45 transition-colors whitespace-nowrap"
          >
            <ImageIcon className="h-3.5 w-3.5 text-slate-500" />
            SVG
          </button>
          <button
            type="button"
            onClick={handlePngDownload}
            disabled={activeTab !== 'chart'}
            className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-45 transition-colors whitespace-nowrap"
          >
            <FileImage className="h-3.5 w-3.5 text-slate-500" />
            PNG 2×
          </button>
          <button
            type="button"
            onClick={onExportCsv}
            aria-label="Download full dataset"
            className="hidden sm:flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800 px-1"
          >
            <Download className="h-3 w-3" />
            OWID Data Pack
          </button>
        </div>
      </div>
    </div>
  );
}
