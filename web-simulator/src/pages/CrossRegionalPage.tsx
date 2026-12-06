import { useMemo, useState } from 'react';
import { ArrowUpDown, Info } from 'lucide-react';
import { REGIONAL_BENCHMARKS } from '../simulation/presets';
import { formatMetricOrNA, isValidNumeric, safeMean } from '../simulation/model';
import { useSimulation } from '../context/SimulationContext';
import { RegionalBenchmarkRow } from '../simulation/types';

type SortKey =
  | 'regionOrCity'
  | 'mswKgPerCapitaDay'
  | 'collectionPct'
  | 'recyclingPct'
  | 'openBurningPct'
  | 'ghgKgCo2ePerTonne'
  | 'annualPm25UgM3';

export function CrossRegionalPage() {
  const { currentPoint, selectedYear, scope } = useSimulation();
  const [clusterFilter, setClusterFilter] = useState<string>('All');
  const [sortKey, setSortKey] = useState<SortKey>('ghgKgCo2ePerTonne');
  const [sortAsc, setSortAsc] = useState<boolean>(false);
  const [highlightMissing, setHighlightMissing] = useState<boolean>(true);

  const clusters = [
    'All',
    'Southeast Asia',
    'East Asia',
    'Europe',
    'Sub-Saharan Africa',
    'Latin America',
    'Global Benchmark',
  ];

  // Dynamically inject live Vientiane simulator metrics into the Vientiane focus row
  const liveRows = useMemo<RegionalBenchmarkRow[]>(() => {
    const simulatedGhgIntensity =
      scope === 'vientiane'
        ? (currentPoint.ghgTotal * 1_000_000) / Math.max(1, currentPoint.mass.totalTonnesYr)
        : (currentPoint.ghgTotal * 1_000_000_000) / Math.max(1, currentPoint.mass.totalTonnesYr);

    return REGIONAL_BENCHMARKS.map((row) => {
      if (row.id !== 'vientiane') return row;
      return {
        ...row,
        regionOrCity: `Vientiane Capital (Simulated ${selectedYear})`,
        collectionPct: (currentPoint.mass.collectedTonnesYr / currentPoint.mass.totalTonnesYr) * 100,
        recyclingPct: currentPoint.mass.recycledPct,
        openBurningPct: currentPoint.mass.openBurnedPct,
        ghgKgCo2ePerTonne: simulatedGhgIntensity,
        annualPm25UgM3: currentPoint.airQuality.screeningDeltaPm25UgM3,
        dataNote: `Live ${selectedYear} simulator output synchronized with active scenario parameters.`,
      };
    });
  }, [currentPoint, scope, selectedYear]);

  const filteredRows = useMemo(() => {
    const subset =
      clusterFilter === 'All'
        ? liveRows
        : liveRows.filter((r) => r.cluster === clusterFilter);

    // NaN-safe sort: always place missing (null/NaN) values at the bottom regardless of asc/desc
    return [...subset].sort((a, b) => {
      if (sortKey === 'regionOrCity') {
        return sortAsc
          ? a.regionOrCity.localeCompare(b.regionOrCity)
          : b.regionOrCity.localeCompare(a.regionOrCity);
      }
      const va = a[sortKey];
      const vb = b[sortKey];
      const aOk = isValidNumeric(va);
      const bOk = isValidNumeric(vb);
      if (!aOk && !bOk) return 0;
      if (!aOk) return 1;
      if (!bOk) return -1;
      return sortAsc ? va - vb : vb - va;
    });
  }, [clusterFilter, liveRows, sortAsc, sortKey]);

  // NaN-safe column averages
  const statsCollection = safeMean(filteredRows.map((r) => r.collectionPct));
  const statsRecycling = safeMean(filteredRows.map((r) => r.recyclingPct));
  const statsOpenBurn = safeMean(filteredRows.map((r) => r.openBurningPct));
  const statsGhg = safeMean(filteredRows.map((r) => r.ghgKgCo2ePerTonne));
  const statsPm25 = safeMean(filteredRows.map((r) => r.annualPm25UgM3));

  const totalMissingCells =
    statsCollection.missingCount +
    statsRecycling.missingCount +
    statsOpenBurn.missingCount +
    statsGhg.missingCount +
    statsPm25.missingCount;

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="text-xs text-slate-500">
            Benchmarking &amp; Rigor · Pairwise Deletion &amp; Explicit Missing-Data Handling
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
            Cross-Regional MSW Benchmark
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setHighlightMissing((p) => !p)}
          aria-pressed={highlightMissing}
          className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
            highlightMissing
              ? 'border-amber-300 bg-amber-50 text-amber-900'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          Highlight Unreported (N/A): {highlightMissing ? 'On' : 'Off'}
        </button>
      </div>

      {/* Explicit NaN / Missing-Value Integrity Banner */}
      <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
        <Info className="h-4 w-4 text-[#0D7A5F] shrink-0 mt-0.5" />
        <div>
          <strong className="text-slate-900">NaN-Safe Cross-Regional Policy:</strong>{' '}
          Municipal datasets frequently omit open-burning fractions, informal recycling, or verified GHG intensities. Unreported metrics ({totalMissingCells} cells in current view) are explicitly labeled <span className="font-mono text-slate-900">N/A</span>, sorted to the bottom, and excluded pairwise from column means rather than silently coerced to zero.
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by region cluster">
        {clusters.map((cluster) => (
          <button
            key={cluster}
            type="button"
            onClick={() => setClusterFilter(cluster)}
            aria-pressed={clusterFilter === cluster}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              clusterFilter === cluster
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            {cluster}
          </button>
        ))}
      </div>

      {/* NaN-Safe Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 font-mono tabular-nums">
        {[
          { label: 'Mean Collection', stat: statsCollection, suffix: '%', dec: 1 },
          { label: 'Mean Recycling', stat: statsRecycling, suffix: '%', dec: 1 },
          { label: 'Mean Open Burning', stat: statsOpenBurn, suffix: '%', dec: 1 },
          { label: 'Mean GHG Intensity', stat: statsGhg, suffix: ' kg/t', dec: 0 },
          { label: 'Mean Waste ΔPM₂.₅', stat: statsPm25, suffix: ' µg/m³', dec: 2 },
        ].map((item) => (
          <div key={item.label} className="rounded-lg border border-slate-200 bg-white p-3.5">
            <div className="font-sans text-[11px] text-slate-500">{item.label}</div>
            <div className="mt-1 text-lg font-semibold text-slate-900">
              {formatMetricOrNA(item.stat.mean, item.dec, item.suffix)}
            </div>
            <div className="mt-0.5 text-[10px] text-slate-500">
              n={item.stat.validCount} valid · {item.stat.missingCount} N/A
            </div>
          </div>
        ))}
      </div>

      {/* Comparative Data Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                {[
                  { key: 'regionOrCity' as SortKey, label: 'City / Region', align: 'left' },
                  { key: 'mswKgPerCapitaDay' as SortKey, label: 'kg / cap·day', align: 'right' },
                  { key: 'collectionPct' as SortKey, label: 'Collection %', align: 'right' },
                  { key: 'recyclingPct' as SortKey, label: 'Recycling %', align: 'right' },
                  { key: 'openBurningPct' as SortKey, label: 'Open Burn %', align: 'right' },
                  { key: 'ghgKgCo2ePerTonne' as SortKey, label: 'GHG (kg CO2e/t)', align: 'right' },
                  { key: 'annualPm25UgM3' as SortKey, label: 'Waste ΔPM₂.₅ (µg/m³)', align: 'right' },
                ].map((col) => (
                  <th
                    key={col.key}
                    className={`py-2.5 px-3 font-medium whitespace-nowrap ${
                      col.align === 'right' ? 'text-right' : 'text-left'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSort(col.key)}
                      className={`inline-flex items-center gap-1 hover:text-slate-900 ${
                        sortKey === col.key ? 'text-slate-900 font-semibold' : ''
                      }`}
                    >
                      {col.label}
                      <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                ))}
                <th className="py-2.5 px-3 font-medium">Data Provenance Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.map((row) => {
                const renderCell = (val: number | null, dec: number, suffix = '') => {
                  const missing = !isValidNumeric(val);
                  return (
                    <td
                      className={`py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                        missing && highlightMissing
                          ? 'bg-amber-50/80 text-amber-800 italic'
                          : missing
                          ? 'text-slate-400 italic'
                          : 'text-slate-800'
                      }`}
                    >
                      {formatMetricOrNA(val, dec, suffix)}
                    </td>
                  );
                };

                return (
                  <tr
                    key={row.id}
                    className={
                      row.isFocus
                        ? 'bg-[#0D7A5F]/8 font-medium'
                        : 'hover:bg-slate-50/80 transition-colors'
                    }
                  >
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-medium text-slate-900">{row.regionOrCity}</div>
                      <div className="text-[11px] text-slate-500">
                        {row.cluster} · {row.incomeGroup}
                      </div>
                    </td>
                    {renderCell(row.mswKgPerCapitaDay, 2)}
                    {renderCell(row.collectionPct, 1, '%')}
                    {renderCell(row.recyclingPct, 1, '%')}
                    {renderCell(row.openBurningPct, 1, '%')}
                    {renderCell(row.ghgKgCo2ePerTonne, 0)}
                    {renderCell(row.annualPm25UgM3, 2)}
                    <td className="py-2.5 px-3 text-[11px] text-slate-500 min-w-[200px]">
                      {row.dataNote}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
