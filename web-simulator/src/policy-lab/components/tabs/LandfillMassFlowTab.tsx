import { useMemo } from 'react';
import type { EChartsOption } from 'echarts';
import { BoundaryCaption, getBoundaryPrefix } from '../../../components/layout/BoundaryCaption';
import { useSimulation } from '../../../context/SimulationContext';
import { describePolicyLabScope } from '../../../simulation/boundary';
import type { ModelArtifacts, ScenarioSimulationResult, SpatialScopeId } from '../../engine/types';
import type { Translations } from '../../i18n/translations';
import { EChartBox } from '../EChartBox';

interface LandfillMassFlowTabProps {
  t: Translations;
  active: ScenarioSimulationResult;
  bau: ScenarioSimulationResult;
  artifacts: ModelArtifacts;
  darkMode: boolean;
  spatialScope?: SpatialScopeId;
}

export function LandfillMassFlowTab({
  t,
  active,
  bau,
  artifacts,
  darkMode,
  spatialScope: propSpatialScope,
}: LandfillMassFlowTabProps) {
  const { lang } = useSimulation();
  const spatialScope: SpatialScopeId =
    propSpatialScope ?? ((active.series[0]?.wasteDensity ?? 0) > 500 ? 'urban_core' : 'prefecture');
  const baseVoidLabel =
    spatialScope === 'urban_core' ? '0.39 Mt allocated void' : '1.05 Mt remaining base';
  const areaLabel =
    spatialScope === 'urban_core'
      ? 'Vientiane 4-District Urban Core (348 km²)'
      : 'Vientiane Capital Prefecture (3,920 km²)';
  const capacityOption = useMemo<EChartsOption>(() => {
    const years = active.series.map((p) => `Yr ${p.year}`);
    const inkColor = darkMode ? '#CBD5E1' : '#475569';
    const gridBorder = darkMode ? '#1E293B' : '#E2E8F0';
    const tooltipBg = darkMode ? '#0F172A' : '#FFFFFF';
    const tooltipText = darkMode ? '#F8FAFC' : '#0F172A';

    return {
      animationDuration: 260,
      grid: { left: 54, right: 54, top: 64, bottom: 36 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: tooltipBg,
        borderColor: gridBorder,
        textStyle: { color: tooltipText, fontSize: 12 },
      },
      legend: {
        top: 0,
        left: 0,
        textStyle: { color: inkColor, fontSize: 11 },
      },
      xAxis: {
        type: 'category',
        data: years,
        axisLine: { lineStyle: { color: gridBorder } },
        axisLabel: { color: inkColor, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' },
      },
      yAxis: [
        {
          type: 'value',
          name: 'Mt (Capacity)',
          nameGap: 14,
          nameTextStyle: { color: inkColor, fontSize: 11 },
          splitLine: { lineStyle: { color: gridBorder, type: 'dashed' } },
          axisLabel: { color: inkColor, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' },
        },
        {
          type: 'value',
          name: 'Mt/yr (Overflow)',
          nameGap: 14,
          nameTextStyle: { color: '#DC2626', fontSize: 11 },
          splitLine: { show: false },
          axisLabel: { color: '#DC2626', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' },
        },
      ],
      series: [
        {
          name: t.landfillTab.remainingCap,
          type: 'line',
          smooth: 0.15,
          data: active.series.map((p) => p.km32RemainingMt),
          areaStyle: {
            color: darkMode ? 'rgba(5, 150, 105, 0.2)' : 'rgba(5, 150, 105, 0.14)',
          },
          lineStyle: { color: '#059669', width: 2.5 },
          itemStyle: { color: '#059669' },
        },
        {
          name: 'BAU Remaining (Ref)',
          type: 'line',
          smooth: 0.15,
          symbol: 'none',
          data: bau.series.map((p) => p.km32RemainingMt),
          lineStyle: { color: darkMode ? '#64748B' : '#94A3B8', width: 1.5, type: 'dashed' },
          itemStyle: { color: '#94A3B8' },
        },
        {
          name: t.landfillTab.annualOverflow,
          type: 'bar',
          yAxisIndex: 1,
          barMaxWidth: 22,
          data: active.series.map((p) => p.km32OverflowAnnualMt),
          itemStyle: { color: '#DC2626', borderRadius: [3, 3, 0, 0] },
        },
      ],
    };
  }, [active, bau, darkMode, t]);

  const sankeyOption = useMemo<EChartsOption>(() => {
    const inkColor = darkMode ? '#E2E8F0' : '#0F172A';
    const tooltipBg = darkMode ? '#0F172A' : '#FFFFFF';
    const tooltipBorder = darkMode ? '#334155' : '#E2E8F0';

    const links = active.sankeyLinks.filter((l) => l.value > 0.05);
    const linkedNames = new Set<string>();
    links.forEach((l) => {
      linkedNames.add(l.source);
      linkedNames.add(l.target);
    });

    const nodes = [
      ...artifacts.compositions
        .filter((c) => linkedNames.has(c.label))
        .map((c) => ({
          name: c.label,
          itemStyle: { color: c.color },
        })),
      ...active.pathways
        .filter((p) => linkedNames.has(p.label))
        .map((p) => ({
          name: p.label,
          itemStyle: { color: p.color },
        })),
    ];

    return {
      animationDuration: 300,
      tooltip: {
        trigger: 'item',
        triggerOn: 'mousemove',
        backgroundColor: tooltipBg,
        borderColor: tooltipBorder,
        textStyle: { color: inkColor, fontSize: 12 },
        formatter: (params: unknown) => {
          const p = params as {
            dataType?: string;
            name?: string;
            value?: number;
            data?: { source?: string; target?: string; tons?: number };
          };
          if (p.dataType === 'edge' && p.data) {
            const tonsStr = p.data.tons ? ` (${Math.round(p.data.tons).toLocaleString()} t/yr)` : '';
            return `${p.data.source} → ${p.data.target}<br/><strong style="font-family:'JetBrains Mono',monospace">${Number(p.value).toFixed(1)}%</strong> of MSW${tonsStr}`;
          }
          return `${p.name}: <strong style="font-family:'JetBrains Mono',monospace">${Number(p.value).toFixed(1)}%</strong>`;
        },
      },
      series: [
        {
          type: 'sankey',
          left: 12,
          right: 170,
          top: 10,
          bottom: 10,
          nodeWidth: 14,
          nodeGap: 10,
          emphasis: { focus: 'adjacency' },
          data: nodes,
          links,
          label: {
            color: inkColor,
            fontSize: 11,
            fontFamily: 'Plus Jakarta Sans, sans-serif',
          },
          lineStyle: {
            color: 'gradient',
            curveness: 0.45,
            opacity: darkMode ? 0.35 : 0.28,
          },
        },
      ],
    };
  }, [active.pathways, active.sankeyLinks, artifacts.compositions, darkMode]);

  return (
    <div className="space-y-6">
      {/* Chart A: KM32 Capacity & Overflow */}
      <div className="space-y-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
            {t.landfillTab.capacityTitle}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Single-facility KM32 ({baseVoidLabel} + optional Phase-2 expansion across 15 years) · formal collection inflow only
          </p>
          <BoundaryCaption
            label={getBoundaryPrefix(lang, 'facility')}
            text={describePolicyLabScope(spatialScope, lang)}
            className="mt-1 dark:text-slate-300"
          />
        </div>
        <EChartBox
          option={capacityOption}
          height={290}
          testId="chart-km32-capacity"
          ariaLabel="KM32 Landfill Remaining Capacity and Annual Overflow Chart"
        />
      </div>

      {/* Divider */}
      <div className="border-t border-slate-200 dark:border-slate-800 pt-5 space-y-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
            {t.landfillTab.sankeyTitle}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t.landfillTab.sankeySubtitle}
          </p>
          <BoundaryCaption
            label={getBoundaryPrefix(lang, 'scope')}
            text={`Area-wide MSW generation (${areaLabel}) routed across 9 pathways; KM32 receives formal landfill share only`}
            className="mt-1 dark:text-slate-300"
          />
        </div>

        <EChartBox
          option={sankeyOption}
          height={340}
          testId="chart-sankey-massflow"
          ariaLabel="Closed-Loop Mass Flow Sankey Diagram from 7 Waste Compositions to 9 Pathways"
        />

        {/* Compact 9-Pathway Table */}
        <div className="pt-2">
          <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
            {t.landfillTab.pathwayTableTitle}
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {active.pathways.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    aria-hidden="true"
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: p.color }}
                  />
                  <span className="text-slate-700 dark:text-slate-300 truncate">{p.label}</span>
                </div>
                <div className="font-mono tabular-nums text-right shrink-0">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {p.pct.toFixed(1)}%
                  </span>
                  <span className="text-[10px] text-slate-400 ml-1.5">
                    ({(p.massMtYr15 * 1000).toFixed(0)} kt)
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
