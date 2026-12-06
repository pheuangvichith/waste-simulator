import { useMemo, useState } from 'react';
import type { EChartsOption } from 'echarts';
import { Lightbulb, AlertTriangle } from 'lucide-react';
import type {
  Language,
  ModelArtifacts,
  ScenarioId,
  ScenarioSimulationResult,
  SpatialScopeId,
} from '../../engine/types';
import { buildDynamicTakeaway, type Translations } from '../../i18n/translations';
import { EChartBox } from '../EChartBox';

interface EmissionsTabProps {
  t: Translations;
  lang: Language;
  activeScenario: ScenarioId;
  results: Record<ScenarioId, ScenarioSimulationResult>;
  artifacts: ModelArtifacts;
  spatialScope: SpatialScopeId;
  darkMode: boolean;
  presentationMode: boolean;
}

const SCENARIO_COLORS: Record<ScenarioId, string> = {
  bau: '#DC2626',
  mcf_trap: '#9333EA',
  integrated: '#059669',
  custom: '#2563EB',
};

export function EmissionsTab({
  t,
  lang,
  activeScenario,
  results,
  artifacts,
  spatialScope,
  darkMode,
  presentationMode,
}: EmissionsTabProps) {
  const [showUncertainty, setShowUncertainty] = useState(true);
  const [showV17Overlay, setShowV17Overlay] = useState(false);

  const activeRes = results[activeScenario];
  const bauRes = results.bau;
  const [takeawayLine1, takeawayLine2] = useMemo(
    () => buildDynamicTakeaway(lang, activeRes, bauRes, spatialScope),
    [lang, activeRes, bauRes, spatialScope]
  );

  const option = useMemo<EChartsOption>(() => {
    const years = activeRes.series.map((p) => `Yr ${p.year}`);
    const inkColor = darkMode ? '#CBD5E1' : '#475569';
    const gridBorder = darkMode ? '#1E293B' : '#E2E8F0';
    const tooltipBg = darkMode ? '#0F172A' : '#FFFFFF';
    const tooltipBorder = darkMode ? '#334155' : '#E2E8F0';
    const tooltipText = darkMode ? '#F8FAFC' : '#0F172A';

    const p95WasteDensity = artifacts.spatialScopes[spatialScope].trainingP95WasteDensity;
    const maxVal = Math.max(
      ...(['bau', 'mcf_trap', 'integrated', 'custom'] as ScenarioId[]).flatMap((id) =>
        results[id].series.map((s) => (showUncertainty && id === activeScenario ? s.ghgUpper95 : s.ghgIntensity))
      ),
      artifacts.thresholds.criticalReferenceGhg + 10
    );
    const yAxisMax = Math.ceil((maxVal * 1.12) / 10) * 10;

    // Diagonal hatched pattern for P95 extrapolation zone
    const hatchCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (hatchCanvas) {
      hatchCanvas.width = 12;
      hatchCanvas.height = 12;
      const ctx = hatchCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = darkMode ? 'rgba(217, 119, 6, 0.08)' : 'rgba(217, 119, 6, 0.07)';
        ctx.fillRect(0, 0, 12, 12);
        ctx.strokeStyle = darkMode ? 'rgba(245, 158, 11, 0.25)' : 'rgba(217, 119, 6, 0.22)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(0, 12);
        ctx.lineTo(12, 0);
        ctx.stroke();
      }
    }

    const activeColor = SCENARIO_COLORS[activeScenario];
    const overflowYr = activeRes.overflowYear;

    const markLineData: Array<Record<string, unknown>> = [
      {
        yAxis: artifacts.thresholds.earlyWarningGhg,
        name: t.emissionsTab.earlyWarningLabel,
        lineStyle: { color: '#D97706', type: 'dashed', width: 1.5 },
        label: {
          formatter: t.emissionsTab.earlyWarningLabel,
          position: 'insideEndTop',
          color: '#D97706',
          fontSize: 11,
          fontFamily: 'JetBrains Mono, monospace',
        },
      },
      {
        yAxis: artifacts.thresholds.criticalReferenceGhg,
        name: t.emissionsTab.criticalRefLabel,
        lineStyle: { color: '#991B1B', type: 'dashed', width: 1.5 },
        label: {
          formatter: t.emissionsTab.criticalRefLabel,
          position: 'insideEndTop',
          color: darkMode ? '#FCA5A5' : '#991B1B',
          fontSize: 11,
          fontFamily: 'JetBrains Mono, monospace',
        },
      },
    ];

    if (overflowYr !== null) {
      markLineData.push({
        xAxis: `Yr ${overflowYr}`,
        lineStyle: { color: activeColor, type: 'dotted', width: 2 },
        label: {
          formatter: `${t.emissionsTab.km32OverflowAnnotation} ${overflowYr})`,
          position: 'insideEndTop',
          color: activeColor,
          fontSize: 11,
          fontWeight: 600,
          fontFamily: 'JetBrains Mono, monospace',
        },
      });
    }

    const firstExceedPt = activeRes.series.find((s) => s.exceedsP95);
    const lastYrLabel = years[years.length - 1];
    const markAreaData =
      spatialScope === 'urban_core' && activeRes.exceedsP95Extrapolation && firstExceedPt
        ? [
            [
              {
                name: `${t.emissionsTab.extrapolationZoneLabel} (> ${p95WasteDensity.toFixed(1)} kg/km²/day)`,
                xAxis: `Yr ${firstExceedPt.year}`,
                itemStyle: {
                  color: hatchCanvas ? { image: hatchCanvas, repeat: 'repeat' } : 'rgba(217, 119, 6, 0.08)',
                },
                label: {
                  show: true,
                  position: 'insideTopRight',
                  color: darkMode ? '#FBBF24' : '#B45309',
                  fontSize: 10,
                  fontWeight: 600,
                  padding: [6, 10],
                },
              },
              { xAxis: lastYrLabel },
            ],
          ]
        : [];

    const series: EChartsOption['series'] = [];

    // 95% Prediction Interval Band around Active Scenario
    if (showUncertainty) {
      series.push(
        {
          name: '95% PI Lower',
          type: 'line',
          stack: 'confidence-band',
          symbol: 'none',
          lineStyle: { opacity: 0 },
          silent: true,
          tooltip: { show: false },
          data: activeRes.series.map((p) => p.ghgLower95),
        },
        {
          name: '95% PI Band',
          type: 'line',
          stack: 'confidence-band',
          symbol: 'none',
          lineStyle: { opacity: 0 },
          areaStyle: {
            color: activeColor,
            opacity: darkMode ? 0.16 : 0.12,
          },
          silent: true,
          tooltip: { show: false },
          data: activeRes.series.map((p) => Number((p.ghgUpper95 - p.ghgLower95).toFixed(2))),
        }
      );
    }

    const order: ScenarioId[] = ['bau', 'mcf_trap', 'integrated', 'custom'];
    order.forEach((id) => {
      const isAct = id === activeScenario;
      const scRes = results[id];
      series.push({
        name: t.scenarios[id].title,
        type: 'line',
        smooth: 0.22,
        showSymbol: isAct,
        symbolSize: isAct ? 6 : 4,
        data: scRes.series.map((p) => p.ghgIntensity),
        lineStyle: {
          color: SCENARIO_COLORS[id],
          width: isAct ? 3.2 : 1.8,
          type: id === 'custom' && !isAct ? 'dashed' : 'solid',
          opacity: isAct ? 1 : 0.6,
        },
        itemStyle: { color: SCENARIO_COLORS[id] },
        emphasis: { focus: 'series' },
        z: isAct ? 10 : 4,
        ...(id === 'bau'
          ? {
              markLine: {
                symbol: 'none',
                silent: true,
                data: markLineData as never,
              },
              ...(markAreaData.length > 0
                ? {
                    markArea: {
                      silent: true,
                      data: markAreaData as never,
                    },
                  }
                : {}),
            }
          : {}),
      });
    });

    if (showV17Overlay) {
      series.push({
        name: 'v1.7 Ridge Benchmark',
        type: 'line',
        smooth: 0.22,
        symbol: 'none',
        data: activeRes.series.map((p) => p.ghgLegacyV17),
        lineStyle: {
          color: darkMode ? '#94A3B8' : '#64748B',
          width: 2,
          type: 'dashed',
        },
        itemStyle: { color: darkMode ? '#94A3B8' : '#64748B' },
        z: 8,
      });
    }

    return {
      animationDuration: 280,
      grid: { left: 56, right: 24, top: 64, bottom: 40 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: tooltipBg,
        borderColor: tooltipBorder,
        borderWidth: 1,
        textStyle: { color: tooltipText, fontSize: 12, fontFamily: 'Plus Jakarta Sans, sans-serif' },
        formatter: (params: unknown) => {
          const items = Array.isArray(params) ? params : [];
          if (!items.length) return '';
          const idx = items[0].dataIndex as number;
          const header = `<div style="font-weight:600;margin-bottom:6px;font-family:'JetBrains Mono',monospace">${years[idx]}</div>`;
          const rows = items
            .filter((it) => !String(it.seriesName).includes('95% PI'))
            .map(
              (it) =>
                `<div style="display:flex;justify-content:space-between;gap:16px;margin:2px 0">
                  <span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${it.color};margin-right:6px"></span>${it.seriesName}</span>
                  <strong style="font-family:'JetBrains Mono',monospace">${Number(it.value).toFixed(2)}</strong>
                </div>`
            )
            .join('');
          const pi = activeRes.series[idx];
          const piRow = showUncertainty
            ? `<div style="margin-top:6px;padding-top:5px;border-top:1px solid ${tooltipBorder};font-size:11px;color:${inkColor};font-family:'JetBrains Mono',monospace">
                Active 95% PI: ${pi.ghgLower95.toFixed(1)} – ${pi.ghgUpper95.toFixed(1)} t CO₂e/km²/yr
              </div>`
            : '';
          const extNote = pi.exceedsP95
            ? `<div style="margin-top:4px;font-size:11px;color:#D97706;font-weight:600">⚠ ${t.emissionsTab.extrapolationZoneLabel} (${pi.wasteDensity.toFixed(1)} &gt; ${p95WasteDensity.toFixed(1)} kg/km²/day)</div>`
            : '';
          return `${header}${rows}${piRow}${extNote}`;
        },
      },
      legend: {
        top: 0,
        left: 0,
        icon: 'roundRect',
        itemWidth: 12,
        itemHeight: 4,
        textStyle: { color: inkColor, fontSize: 11 },
        data: [
          t.scenarios.bau.title,
          t.scenarios.mcf_trap.title,
          t.scenarios.integrated.title,
          t.scenarios.custom.title,
          ...(showV17Overlay ? ['v1.7 Ridge Benchmark'] : []),
        ],
      },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: years,
        axisLine: { lineStyle: { color: gridBorder } },
        axisLabel: { color: inkColor, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' },
      },
      yAxis: {
        type: 'value',
        name: 't CO₂e/km²/yr',
        nameGap: 14,
        nameTextStyle: { color: inkColor, fontSize: 11, align: 'left', padding: [0, 0, 0, -28] },
        min: 0,
        max: yAxisMax,
        splitLine: { lineStyle: { color: gridBorder, type: 'dashed' } },
        axisLabel: { color: inkColor, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' },
      },
      series,
    };
  }, [
    activeRes,
    activeScenario,
    artifacts,
    darkMode,
    results,
    showUncertainty,
    showV17Overlay,
    spatialScope,
    t,
  ]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
            {t.emissionsTab.title}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t.emissionsTab.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowUncertainty((v) => !v)}
            aria-pressed={showUncertainty}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              showUncertainty
                ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-700'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {t.emissionsTab.uncertaintyToggle}
          </button>

          <button
            type="button"
            onClick={() => setShowV17Overlay((v) => !v)}
            aria-pressed={showV17Overlay}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              showV17Overlay
                ? 'border-slate-800 bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {t.emissionsTab.compareV17Toggle}
          </button>
        </div>
      </div>

      <EChartBox
        option={option}
        height={presentationMode ? 460 : 380}
        testId="chart-emissions-15yr"
        ariaLabel="15-Year GHG Emissions Trajectory Comparison Chart"
      />

      {/* Dynamic 2-Line Policy Takeaway Box */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 p-3.5 flex items-start gap-3">
        {activeRes.isMcfTrapActive ? (
          <AlertTriangle className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
        ) : (
          <Lightbulb className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
        )}
        <div className="space-y-1 text-xs leading-relaxed">
          <div className="font-semibold text-slate-900 dark:text-slate-100">
            {t.emissionsTab.keyTakeawayHeading}
          </div>
          <p className="text-slate-700 dark:text-slate-300">{takeawayLine1}</p>
          <p className="text-slate-600 dark:text-slate-400">{takeawayLine2}</p>
        </div>
      </div>
    </div>
  );
}
