import { useMemo, useState } from 'react';
import type { EChartsOption } from 'echarts';
import { Search } from 'lucide-react';
import { BoundaryCaption, getBoundaryPrefix } from '../../../components/layout/BoundaryCaption';
import { useSimulation } from '../../../context/SimulationContext';
import { CountryIndicatorRanking } from '../../../pages/CrossRegionalPage';
import { describePolicyLabScope } from '../../../simulation/boundary';
import { formatScientificValue } from '../../engine/simulator';
import type {
  ClusterName,
  ModelArtifacts,
  ScenarioId,
  ScenarioSimulationResult,
  SpatialScopeId,
} from '../../engine/types';
import type { Translations } from '../../i18n/translations';
import { cn } from '../../lib/cn';
import { EChartBox } from '../EChartBox';

interface GlobalBenchmarkTabProps {
  t: Translations;
  activeScenario: ScenarioId;
  active: ScenarioSimulationResult;
  artifacts: ModelArtifacts;
  darkMode: boolean;
  spatialScope?: SpatialScopeId;
}

const CLUSTER_COLORS: Record<ClusterName, string> = {
  'High-Control': '#059669',
  'Low-Density': '#64748B',
  'High-Stress': '#D97706',
};

const SCENARIO_COLORS: Record<ScenarioId, string> = {
  bau: '#DC2626',
  mcf_trap: '#9333EA',
  integrated: '#059669',
  custom: '#2563EB',
};

export function GlobalBenchmarkTab({
  t,
  activeScenario,
  active,
  artifacts,
  darkMode,
  spatialScope: propSpatialScope,
}: GlobalBenchmarkTabProps) {
  const { lang } = useSimulation();
  const spatialScope: SpatialScopeId =
    propSpatialScope ?? ((active.series[0]?.wasteDensity ?? 0) > 500 ? 'urban_core' : 'prefecture');
  const scopeBadge =
    spatialScope === 'urban_core'
      ? 'Vientiane Urban Core · 348 km²'
      : 'Vientiane Prefecture · 3,920 km²';
  const vientianeSeriesName = `${t.benchmarkTab.vientianeTrajectory} · ${scopeBadge}`;
  const { clusterHighControl, clusterLowDensity, clusterHighStress } = t.benchmarkTab;
  const clusterLabels = useMemo<Record<ClusterName, string>>(() => ({
    'High-Control': clusterHighControl,
    'Low-Density': clusterLowDensity,
    'High-Stress': clusterHighStress,
  }), [clusterHighControl, clusterLowDensity, clusterHighStress]);
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyAsean, setOnlyAsean] = useState(false);

  const filteredCountries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return artifacts.countries.filter((c) => {
      if (onlyAsean && !c.asean) return false;
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || c.iso3.toLowerCase().includes(q);
    });
  }, [artifacts.countries, onlyAsean, searchQuery]);

  const scatterOption = useMemo<EChartsOption>(() => {
    const inkColor = darkMode ? '#CBD5E1' : '#475569';
    const gridBorder = darkMode ? '#1E293B' : '#E2E8F0';
    const tooltipBg = darkMode ? '#0F172A' : '#FFFFFF';
    const tooltipText = darkMode ? '#F8FAFC' : '#0F172A';

    const byCluster = (cluster: ClusterName) =>
      filteredCountries
        .filter((c) => c.cluster === cluster && c.iso3 !== 'LAO')
        .map((c) => ({
          name: c.name,
          value: [c.wasteDensity, c.ghgIntensity, c.pm25Loading, c.iso3, c.cluster],
        }));

    const laos = artifacts.countries.find((c) => c.iso3 === 'LAO');
    const yr0 = active.series[0];
    const yr15 = active.series[active.series.length - 1];
    const trajColor = SCENARIO_COLORS[activeScenario];

    return {
      animationDuration: 260,
      grid: { left: 60, right: 28, top: 72, bottom: 46 },
      tooltip: {
        trigger: 'item',
        backgroundColor: tooltipBg,
        borderColor: gridBorder,
        textStyle: { color: tooltipText, fontSize: 12 },
        formatter: (params: unknown) => {
          const p = params as {
            seriesName?: string;
            name?: string;
            value?: [number, number, number | null, string?, ClusterName?];
          };
          const v = p.value;
          if (!v) return '';
          if (p.seriesName === vientianeSeriesName) {
            return `
              <div style="font-weight:700;margin-bottom:4px">${p.name}</div>
              <div style="font-family:'JetBrains Mono',monospace;font-size:11px">
                Scope: <strong>${scopeBadge}</strong><br/>
                Waste Density: <strong>${v[0].toFixed(1)}</strong> kg/km²/day<br/>
                GHG Intensity: <strong>${v[1].toFixed(2)}</strong> t CO₂e/km²/yr
              </div>
            `;
          }
          const pm25Str = formatScientificValue(v[2], 2, t.benchmarkTab.notReported);
          return `
            <div style="font-weight:700;margin-bottom:4px">${p.name} (${v[3] ?? ''})</div>
            <div style="font-family:'JetBrains Mono',monospace;font-size:11px">
              ${t.benchmarkTab.clusterCol}: ${v[4] ? clusterLabels[v[4]] : p.seriesName}<br/>
              Waste Density: <strong>${v[0].toFixed(1)}</strong> kg/km²/day<br/>
              GHG Intensity: <strong>${v[1].toFixed(2)}</strong> t CO₂e/km²/yr<br/>
              EDGAR 4.C PM2.5: <strong>${pm25Str}</strong>
            </div>
          `;
        },
      },
      legend: {
        top: 0,
        left: 0,
        textStyle: { color: inkColor, fontSize: 11 },
      },
      xAxis: {
        type: 'log',
        name: 'Waste Density (kg/km²/day, log)',
        nameLocation: 'middle',
        nameGap: 28,
        nameTextStyle: { color: inkColor, fontSize: 11 },
        min: 0.5,
        max: 40000,
        splitLine: { lineStyle: { color: gridBorder, type: 'dashed' } },
        axisLabel: { color: inkColor, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' },
      },
      yAxis: {
        type: 'log',
        name: 'GHG Intensity (t CO₂e/km²/yr, log)',
        nameGap: 14,
        nameTextStyle: { color: inkColor, fontSize: 11, align: 'left', padding: [0, 0, 0, -24] },
        min: 0.3,
        max: Math.max(300, Math.ceil(yr15.ghgIntensity * 1.4)),
        splitLine: { lineStyle: { color: gridBorder, type: 'dashed' } },
        axisLabel: { color: inkColor, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' },
      },
      series: [
        {
          name: clusterLabels['High-Control'],
          type: 'scatter',
          symbolSize: 8,
          itemStyle: { color: CLUSTER_COLORS['High-Control'], opacity: 0.78 },
          data: byCluster('High-Control'),
        },
        {
          name: clusterLabels['Low-Density'],
          type: 'scatter',
          symbolSize: 8,
          itemStyle: { color: CLUSTER_COLORS['Low-Density'], opacity: 0.65 },
          data: byCluster('Low-Density'),
        },
        {
          name: clusterLabels['High-Stress'],
          type: 'scatter',
          symbolSize: 9,
          itemStyle: { color: CLUSTER_COLORS['High-Stress'], opacity: 0.8 },
          data: byCluster('High-Stress'),
        },
        ...(laos
          ? [
              {
                name: 'Lao PDR (National · 236,800 km²)',
                type: 'scatter' as const,
                symbol: 'diamond',
                symbolSize: 15,
                itemStyle: {
                  color: '#0F172A',
                  borderColor: '#FFFFFF',
                  borderWidth: 2,
                },
                label: {
                  show: true,
                  formatter: 'LAO (National · 236,800 km²)',
                  position: 'top' as const,
                  color: darkMode ? '#F8FAFC' : '#0F172A',
                  fontSize: 11,
                  fontWeight: 700,
                },
                data: [
                  {
                    name: laos.name,
                    value: [laos.wasteDensity, laos.ghgIntensity, laos.pm25Loading, laos.iso3, laos.cluster],
                  },
                ],
                z: 12,
              },
            ]
          : []),
        {
          name: vientianeSeriesName,
          type: 'line',
          symbol: 'circle',
          symbolSize: 10,
          lineStyle: { color: trajColor, width: 3 },
          itemStyle: { color: trajColor, borderColor: '#FFFFFF', borderWidth: 1.5 },
          markLine: {
            symbol: ['none', 'arrow'],
            symbolSize: 11,
            silent: true,
            lineStyle: { color: trajColor, width: 2.5, type: 'solid' },
            data: [
              [
                { coord: [yr0.wasteDensity, yr0.ghgIntensity] },
                { coord: [yr15.wasteDensity, yr15.ghgIntensity] },
              ],
            ],
          },
          label: {
            show: true,
            position: 'top',
            formatter: (params: unknown) => (params as { name?: string }).name ?? '',
            color: trajColor,
            fontSize: 11,
            fontWeight: 700,
          },
          labelLayout: { moveOverlap: 'shiftY' },
          data: [
            {
              name: `${scopeBadge} · Yr 0`,
              value: [yr0.wasteDensity, yr0.ghgIntensity],
              label: { position: 'bottom', distance: 8 },
            },
            {
              name: `${scopeBadge} · Yr 15 (${t.scenarios[activeScenario].badge})`,
              value: [yr15.wasteDensity, yr15.ghgIntensity],
              label: { position: 'top', distance: 8 },
            },
          ],
          z: 15,
        },
      ],
    };
  }, [active, activeScenario, artifacts.countries, clusterLabels, darkMode, filteredCountries, scopeBadge, t, vientianeSeriesName]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
            {t.benchmarkTab.title}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t.benchmarkTab.subtitle}
          </p>
          <BoundaryCaption
            label={getBoundaryPrefix(lang, 'scope')}
            text={`${describePolicyLabScope(spatialScope, lang)} · vs. Lao PDR (National · 236,800 km²)`}
            className="mt-1 dark:text-slate-300"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* ASEAN / All 126 Filter */}
          <div
            role="group"
            aria-label="Filter benchmark countries"
            className="flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
          >
            <button
              type="button"
              onClick={() => setOnlyAsean(false)}
              aria-pressed={!onlyAsean}
              className={cn(
                'px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer',
                !onlyAsean
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              )}
            >
              {t.benchmarkTab.filterAll}
            </button>
            <button
              type="button"
              onClick={() => setOnlyAsean(true)}
              aria-pressed={onlyAsean}
              className={cn(
                'px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer',
                onlyAsean
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              )}
            >
              {t.benchmarkTab.filterAsean}
            </button>
          </div>

          {/* Search input */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.benchmarkTab.searchPlaceholder}
              aria-label="Search benchmark countries"
              className="pl-8 pr-3 py-1.5 w-56 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
          </div>
        </div>
      </div>

      <EChartBox
        option={scatterOption}
        height={390}
        testId="chart-global-benchmark"
        ariaLabel="Global 126-Country K-Means Cluster Scatter Plot with Vientiane Trajectory"
      />

      <CountryIndicatorRanking lang={lang} />

      {/* Peer Comparison Table (Demonstrates strict N/A handling for null EDGAR 4.C PM2.5) */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="max-h-64 overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
              <tr>
                <th className="py-2.5 px-3 font-semibold">{t.benchmarkTab.countryCol}</th>
                <th className="py-2.5 px-3 font-semibold">{t.benchmarkTab.clusterCol}</th>
                <th className="py-2.5 px-3 font-semibold text-right">
                  {t.benchmarkTab.wasteDensityCol}
                </th>
                <th className="py-2.5 px-3 font-semibold text-right">{t.benchmarkTab.ghgCol}</th>
                <th className="py-2.5 px-3 font-semibold text-right">{t.benchmarkTab.pm25Col}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredCountries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500 dark:text-slate-400">
                    No matching countries found.
                  </td>
                </tr>
              ) : (
                filteredCountries.map((c) => (
                  <tr
                    key={c.iso3}
                    className={cn(
                      'hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors',
                      c.iso3 === 'LAO' && 'bg-blue-50/50 dark:bg-blue-950/30 font-semibold'
                    )}
                  >
                    <td className="py-2 px-3 text-slate-900 dark:text-slate-100">
                      <span>{c.name}</span>
                      <span className="ml-1.5 font-mono text-[10px] text-slate-400">{c.iso3}</span>
                      {c.asean && (
                        <span className="ml-1.5 text-[10px] text-blue-600 dark:text-blue-400 font-medium">
                          ASEAN
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-3">
                      <span
                        className="text-xs font-medium"
                        style={{ color: CLUSTER_COLORS[c.cluster] }}
                      >
                        {clusterLabels[c.cluster]}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {c.wasteDensity.toFixed(1)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {c.ghgIntensity.toFixed(2)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">
                      {c.pm25Loading === null ? (
                        <span className="text-slate-400 dark:text-slate-500 italic">
                          {t.benchmarkTab.notReported}
                        </span>
                      ) : (
                        <span className="text-slate-700 dark:text-slate-300">
                          {formatScientificValue(c.pm25Loading, 2, t.benchmarkTab.notReported)}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
