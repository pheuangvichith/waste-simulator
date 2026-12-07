import { useMemo } from 'react';
import type { EChartsOption } from 'echarts';
import { Info } from 'lucide-react';
import type { ScenarioId, ScenarioSimulationResult } from '../../engine/types';
import type { Translations } from '../../i18n/translations';
import { EChartBox } from '../EChartBox';

interface Pm25SeasonalityTabProps {
  t: Translations;
  activeScenario: ScenarioId;
  results: Record<ScenarioId, ScenarioSimulationResult>;
  darkMode: boolean;
}

const SCENARIO_COLORS: Record<ScenarioId, string> = {
  bau: '#DC2626',
  mcf_trap: '#9333EA',
  integrated: '#059669',
  custom: '#2563EB',
};

const pm25Grid = { left: 56, right: 24, top: 108, bottom: 68 };
const pm25Legend = { top: 0, left: 0, itemHeight: 10, itemGap: 7 };

export function Pm25SeasonalityTab({
  t,
  activeScenario,
  results,
  darkMode,
}: Pm25SeasonalityTabProps) {
  const loadingOption = useMemo<EChartsOption>(() => {
    const order: ScenarioId[] = ['bau', 'mcf_trap', 'integrated', 'custom'];
    const labels = order.map((id) => t.scenarios[id].title);
    const inkColor = darkMode ? '#CBD5E1' : '#475569';
    const gridBorder = darkMode ? '#1E293B' : '#E2E8F0';
    const tooltipBg = darkMode ? '#0F172A' : '#FFFFFF';
    const tooltipText = darkMode ? '#F8FAFC' : '#0F172A';

    return {
      animationDuration: 260,
      grid: pm25Grid,
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: tooltipBg,
        borderColor: gridBorder,
        textStyle: { color: tooltipText, fontSize: 12 },
        formatter: (params: unknown) => {
          const items = Array.isArray(params) ? params : [];
          if (!items.length) return '';
          const idx = items[0].dataIndex as number;
          const id = order[idx];
          const r = results[id];
          return `
            <div style="font-weight:600;margin-bottom:4px">${t.scenarios[id].title}</div>
            <div style="font-family:'JetBrains Mono',monospace;font-size:12px">
              Central (EF 9.8 kg/t dry): <strong>${r.year15Pm25Loading.toFixed(1)} kg/km²/yr</strong><br/>
              EF Range [7.0–25.0 kg/t dry]: ${r.year15Pm25Low.toFixed(1)} – ${r.year15Pm25High.toFixed(1)} kg/km²/yr
            </div>
          `;
        },
      },
      legend: {
        ...pm25Legend,
        textStyle: { color: inkColor, fontSize: 11 },
      },
      xAxis: {
        type: 'category',
        data: labels,
        axisLine: { lineStyle: { color: gridBorder } },
        axisLabel: {
          color: inkColor,
          fontSize: 11,
          interval: 0,
          rotate: 18,
          width: 100,
          overflow: 'break',
          lineHeight: 15,
        },
      },
      yAxis: {
        type: 'value',
        name: 'kg/km²/yr',
        nameGap: 14,
        nameTextStyle: { color: inkColor, fontSize: 11 },
        splitLine: { lineStyle: { color: gridBorder, type: 'dashed' } },
        axisLabel: { color: inkColor, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' },
      },
      series: [
        {
          name: 'Central (EF 9.8 kg/t dry)',
          type: 'bar',
          barMaxWidth: 44,
          data: order.map((id) => ({
            value: results[id].year15Pm25Loading,
            itemStyle: {
              color: SCENARIO_COLORS[id],
              opacity: id === activeScenario ? 1 : 0.65,
              borderRadius: [4, 4, 0, 0],
            },
          })),
        },
        {
          name: 'High Bound (EF 25.0 kg/t)',
          type: 'scatter',
          symbol: 'rect',
          symbolSize: [22, 3],
          itemStyle: { color: darkMode ? '#F8FAFC' : '#0F172A' },
          data: order.map((id) => results[id].year15Pm25High),
        },
        {
          name: 'Low Bound (EF 7.0 kg/t)',
          type: 'scatter',
          symbol: 'rect',
          symbolSize: [22, 3],
          itemStyle: { color: darkMode ? '#94A3B8' : '#475569' },
          data: order.map((id) => results[id].year15Pm25Low),
        },
      ],
    };
  }, [activeScenario, darkMode, results, t]);

  const boxComparisonOption = useMemo<EChartsOption>(() => {
    const order: ScenarioId[] = ['bau', 'mcf_trap', 'integrated', 'custom'];
    const labels = order.map((id) => t.scenarios[id].title);
    const inkColor = darkMode ? '#CBD5E1' : '#475569';
    const gridBorder = darkMode ? '#1E293B' : '#E2E8F0';
    const tooltipBg = darkMode ? '#0F172A' : '#FFFFFF';
    const tooltipText = darkMode ? '#F8FAFC' : '#0F172A';

    return {
      animationDuration: 260,
      grid: pm25Grid,
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: tooltipBg,
        borderColor: gridBorder,
        textStyle: { color: tooltipText, fontSize: 12 },
        formatter: (params: unknown) => {
          const items = Array.isArray(params) ? params : [];
          if (!items.length) return '';
          const idx = items[0].dataIndex as number;
          const id = order[idx];
          const r = results[id];
          return `
            <div style="font-weight:600;margin-bottom:4px">${t.scenarios[id].title}</div>
            <div style="font-family:'JetBrains Mono',monospace;font-size:12px">
              ${t.pm25Tab.dryPeakBarLabel}: <strong>${r.year15BoxDryPeakDeltaC.toFixed(2)} µg/m³</strong><br/>
              <span style="color:${inkColor}">EF [7.0–25.0]: ${r.year15BoxDryPeakLow.toFixed(2)} – ${r.year15BoxDryPeakHigh.toFixed(2)} µg/m³</span><br/>
              ${t.pm25Tab.annualBarLabel}: <strong>${r.year15BoxDeltaC.toFixed(2)} µg/m³</strong><br/>
              <span style="color:${inkColor}">EF [7.0–25.0]: ${r.year15BoxAnnualLow.toFixed(2)} – ${r.year15BoxAnnualHigh.toFixed(2)} µg/m³</span>
            </div>
          `;
        },
      },
      legend: {
        ...pm25Legend,
        textStyle: { color: inkColor, fontSize: 11 },
      },
      xAxis: {
        type: 'category',
        data: labels,
        axisLine: { lineStyle: { color: gridBorder } },
        axisLabel: {
          color: inkColor,
          fontSize: 11,
          interval: 0,
          rotate: 18,
          width: 100,
          overflow: 'break',
          lineHeight: 15,
        },
      },
      yAxis: {
        type: 'value',
        name: t.pm25Tab.deltaCAxisLabel,
        nameGap: 14,
        nameTextStyle: { color: inkColor, fontSize: 11 },
        splitLine: { lineStyle: { color: gridBorder, type: 'dashed' } },
        axisLabel: { color: inkColor, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' },
      },
      series: [
        {
          name: t.pm25Tab.annualBarLabel,
          type: 'bar',
          barMaxWidth: 26,
          itemStyle: { color: '#0284C7', borderRadius: [4, 4, 0, 0] },
          data: order.map((id) => ({
            value: results[id].year15BoxDeltaC,
            itemStyle: {
              color: '#0284C7',
              opacity: id === activeScenario ? 1 : 0.65,
              borderRadius: [4, 4, 0, 0],
            },
          })),
        },
        {
          name: t.pm25Tab.dryPeakBarLabel,
          type: 'bar',
          barMaxWidth: 26,
          itemStyle: { color: '#D97706', borderRadius: [4, 4, 0, 0] },
          data: order.map((id) => ({
            value: results[id].year15BoxDryPeakDeltaC,
            itemStyle: {
              color: SCENARIO_COLORS[id],
              opacity: id === activeScenario ? 1 : 0.68,
              borderRadius: [4, 4, 0, 0],
            },
          })),
        },
        {
          name: 'Dry-Peak EF High (25 kg/t)',
          type: 'scatter',
          symbol: 'rect',
          symbolSize: [20, 3],
          itemStyle: { color: darkMode ? '#F8FAFC' : '#0F172A' },
          data: order.map((id) => results[id].year15BoxDryPeakHigh),
        },
        {
          name: 'Dry-Peak EF Low (7 kg/t)',
          type: 'scatter',
          symbol: 'rect',
          symbolSize: [20, 3],
          itemStyle: { color: darkMode ? '#94A3B8' : '#475569' },
          data: order.map((id) => results[id].year15BoxDryPeakLow),
        },
      ],
    };
  }, [activeScenario, darkMode, results, t]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Chart 1: Emission Loading with EF range */}
        <div className="space-y-2.5">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
              {t.pm25Tab.loadingTitle}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t.pm25Tab.loadingSubtitle}
            </p>
          </div>
          <EChartBox
            option={loadingOption}
            height={345}
            testId="chart-pm25-loading"
            ariaLabel="PM2.5 Emission Loading Comparison Chart with EF Uncertainty Bounds"
          />
        </div>

        {/* Chart 2: v2.2.0 Annual Harmonic vs Dry-Season Stagnation Peak Box Model ΔC */}
        <div className="space-y-2.5">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
              {t.pm25Tab.seasonalityTitle}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t.pm25Tab.seasonalitySubtitle}
            </p>
          </div>
          <EChartBox
            option={boxComparisonOption}
            height={345}
            testId="chart-pm25-seasonality"
            ariaLabel="PM2.5 Box Model Annual Harmonic vs Dry-Season Stagnation Peak Delta C Chart"
          />
        </div>
      </div>

      {/* Scientific Method Callout */}
      <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/30 p-4 flex items-start gap-3">
        <Info className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
        <div className="space-y-1 text-xs leading-relaxed">
          <div className="font-semibold text-amber-950 dark:text-amber-200">
            {t.pm25Tab.calloutTitle}
          </div>
          <p className="text-amber-900/90 dark:text-amber-300/90">{t.pm25Tab.calloutBody}</p>
        </div>
      </div>
    </div>
  );
}
