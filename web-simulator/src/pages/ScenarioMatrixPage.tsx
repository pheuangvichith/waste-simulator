import { Download } from 'lucide-react';
import { useSimulation } from '../context/SimulationContext';
import { PRESET_LIST } from '../simulation/presets';

export function ScenarioMatrixPage() {
  const {
    allPresetRuns,
    run,
    presetId,
    applyPreset,
    exportScenarioJson,
    exportTrajectoryCsv,
    scope,
  } = useSimulation();

  const rows = [
    ...PRESET_LIST.map((p) => ({
      id: p.id,
      name: p.name,
      horizon: p.policyHorizon,
      color: p.color,
      simRun: allPresetRuns[p.id],
      isActive: presetId === p.id,
      selectable: true,
    })),
    ...(presetId === 'custom'
      ? [
          {
            id: 'custom' as const,
            name: 'Custom Expert Lab Run',
            horizon: 'User-Modified Parameters',
            color: '#0D7A5F',
            simRun: run,
            isActive: true,
            selectable: false,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="text-xs text-slate-500">
            Benchmarking &amp; Rigor · {scope === 'vientiane' ? 'Vientiane Capital' : 'Global Aggregate'}
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
            Scenario Comparison Matrix
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={exportTrajectoryCsv}
            className="flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export Active CSV
          </button>
          <button
            type="button"
            onClick={exportScenarioJson}
            className="flex items-center gap-1.5 rounded-md bg-[#0D7A5F] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0B6650] whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export Artifact JSON
          </button>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-3 px-4 font-medium">Scenario</th>
                <th className="py-3 px-3 font-medium text-right">2030 GHG</th>
                <th className="py-3 px-3 font-medium text-right">2040 GHG</th>
                <th className="py-3 px-3 font-medium text-right">15-Yr Abatement</th>
                <th className="py-3 px-3 font-medium text-right">2040 Diversion</th>
                <th className="py-3 px-3 font-medium text-right">KM32 Breach</th>
                <th className="py-3 px-3 font-medium text-right">2040 PM2.5 Load</th>
                <th className="py-3 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => {
                const pt2030 = row.simRun.series[5];
                const pt2040 = row.simRun.series[15];
                const div2040 = pt2040.mass.recycledPct + pt2040.mass.compostedPct;
                const unitShort = row.simRun.unitGhg.split(' ')[0];

                return (
                  <tr
                    key={row.id}
                    className={row.isActive ? 'bg-[#0D7A5F]/8' : 'hover:bg-slate-50/70'}
                  >
                    <td className="py-3 px-4">
                      <div className="font-display font-semibold text-slate-900">{row.name}</div>
                      <div className="text-[11px] text-slate-500">{row.horizon}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800">
                      {pt2030.ghgTotal.toFixed(1)} {unitShort}
                    </td>
                    <td
                      className="py-3 px-3 text-right font-mono font-semibold tabular-nums"
                      style={{ color: row.color }}
                    >
                      {pt2040.ghgTotal.toFixed(1)} {unitShort}
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono font-semibold tabular-nums ${
                        row.simRun.cumulativeAbatement2025To2040 >= 0
                          ? 'text-[#0D7A5F]'
                          : 'text-red-600'
                      }`}
                    >
                      {row.simRun.cumulativeAbatement2025To2040 >= 0
                        ? `${row.simRun.cumulativeAbatement2025To2040.toFixed(0)} ${unitShort}`
                        : `+${Math.abs(row.simRun.cumulativeAbatement2025To2040).toFixed(0)} ${unitShort} excess`}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800">
                      {div2040.toFixed(1)}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      {row.simRun.km32BreachYear ? (
                        <span className="text-red-600 font-semibold">
                          {row.simRun.km32BreachYear}
                        </span>
                      ) : (
                        <span className="text-[#0D7A5F]">None (&gt;2040)</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800">
                      {pt2040.airQuality.pm25TotalLoadingTonnesYr.toLocaleString(undefined, {
                        maximumFractionDigits: 0,
                      })}{' '}
                      t/yr
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {row.isActive ? (
                        <span className="font-mono text-[11px] font-semibold text-[#0D7A5F]">
                          Active
                        </span>
                      ) : (
                        row.selectable &&
                        row.id !== 'custom' && (
                          <button
                            type="button"
                            onClick={() => applyPreset(row.id)}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Load Preset
                          </button>
                        )
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Parameter Calibration Audit Table */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Python-Artifact Calibration Audit
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {PRESET_LIST.map((p) => (
            <div key={p.id} className="rounded-md border border-slate-200 p-3.5 space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-slate-900">{p.name}</h3>
                <span className="font-mono text-[10px] text-slate-500">{p.artifactSource}</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{p.calibratedNotes}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
