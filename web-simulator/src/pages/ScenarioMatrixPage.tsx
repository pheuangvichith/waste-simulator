import { useState } from 'react';
import { AlertTriangle, Download } from 'lucide-react';
import modelArtifactsRaw from '../data/model_artifacts.json';
import { BoundaryCaption, getBoundaryPrefix } from '../components/layout/BoundaryCaption';
import { useSimulation } from '../context/SimulationContext';
import { describeBoundary, describeReferenceBoundary } from '../simulation/boundary';
import { PRESET_LIST } from '../simulation/presets';

interface V17TrajPt {
  year: number;
  waste_density: number;
  emission: number;
  pm25_kg_km2_yr: number;
  pm10_kg_km2_yr: number;
  bc_kg_km2_yr: number;
  co_kg_km2_yr: number;
}

interface V17ScenarioProj {
  years_to_tipping_point: number | null;
  years_to_early_warning: number | null;
  year0_ghg: number;
  year15_ghg: number;
  year0_pm25: number;
  year15_pm25: number;
  year15_pm25_dry_peak: number;
  trajectory: V17TrajPt[];
}

interface V17SpatialPreset {
  label: string;
  area_km2: number;
  population: number;
  pop_density_km2: number;
  scenario_projections: Record<'low' | 'mid' | 'high', V17ScenarioProj>;
}

interface P95CrossingInfo {
  year0_wd: number;
  year15_wd: number;
  crosses_p95: boolean;
  first_year_above_p95: number | null;
}

interface ModelArtifactsV17Shape {
  benchmarks: {
    tipping_point_value: number;
    early_warning_value: number;
  };
  vientiane_spatial_presets: {
    prefecture: V17SpatialPreset;
    urban_core: V17SpatialPreset;
  };
  scientific_hardening: {
    extrapolation_bounds: {
      p95_warning_threshold: number;
      vientiane_trajectory_p95_crossings: Record<
        'prefecture' | 'urban_core',
        Record<'low' | 'mid' | 'high', P95CrossingInfo>
      >;
    };
  };
}

const artifactsV17 = modelArtifactsRaw as unknown as ModelArtifactsV17Shape;

const V17_SCENARIO_META: Array<{
  key: 'low' | 'mid' | 'high';
  title: string;
  subtitle: string;
  color: string;
}> = [
  {
    key: 'low',
    title: 'Policy Action (Low)',
    subtitle: 'Proposal scenario: increased collection + open-burn reduction toward Best-Case peers',
    color: '#0D7A5F',
  },
  {
    key: 'mid',
    title: 'Business As Usual (BAU · Mid)',
    subtitle: 'Proposal scenario: continuation of WB 2015 / ASEAN baseline trajectory',
    color: '#D97706',
  },
  {
    key: 'high',
    title: 'Urban Stress (High)',
    subtitle: 'Proposal scenario: heightened urban density + open-burn pressure (v1.7 42% total burn)',
    color: '#DC2626',
  },
];

export function ScenarioMatrixPage() {
  const {
    allPresetRuns,
    run,
    presetId,
    applyPreset,
    exportScenarioJson,
    exportTrajectoryCsv,
    scope,
    gwpProfile,
    params,
    lang,
  } = useSimulation();

  const boundary = describeBoundary({ scope, params }, lang);
  const [v17Zone, setV17Zone] = useState<'prefecture' | 'urban_core'>(params.vientianeZone);

  const pwmpNoLfgEnd = allPresetRuns.moderate.series[15];
  const pwmpLfgEnd = allPresetRuns.pwmp_lfg.series[15];
  const lfgPkgDiff = pwmpLfgEnd.ghgTotal - pwmpNoLfgEnd.ghgTotal;
  const lfgPkgPct =
    pwmpNoLfgEnd.ghgTotal > 0 ? (lfgPkgDiff / pwmpNoLfgEnd.ghgTotal) * 100 : 0;

  const v17Preset = artifactsV17.vientiane_spatial_presets[v17Zone];
  const v17P95Crossings =
    artifactsV17.scientific_hardening.extrapolation_bounds.vientiane_trajectory_p95_crossings[
      v17Zone
    ];
  const p95Limit =
    artifactsV17.scientific_hardening.extrapolation_bounds.p95_warning_threshold;
  const tippingPt = artifactsV17.benchmarks.tipping_point_value;
  const earlyWarn = artifactsV17.benchmarks.early_warning_value;

  const rows = [
    ...PRESET_LIST.map((p) => ({
      id: p.id,
      name: p.shortName,
      horizon: p.name,
      color: p.color,
      simRun: allPresetRuns[p.id],
      isActive: presetId === p.id,
      selectable: true,
    })),
    ...(presetId === 'custom'
      ? [
          {
            id: 'custom' as const,
            name: 'Custom Quantity Lab Run',
            horizon: 'User-Modified Quantities & Baseline',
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
            Benchmarking &amp; Rigor · {scope === 'vientiane' ? `${params.areaKm2.toLocaleString()} km²` : 'Global Aggregate'} · {gwpProfile}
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

      {/* Direct PWMP Package Pair Callout (0% vs 50% LFG + Legacy Capping) */}
      <div className="rounded-lg border border-sky-200 bg-sky-50/70 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="space-y-0.5 max-w-3xl">
          <div className="font-display font-semibold text-sky-950">
            PWMP Decision Pair: Sanitary Expansion Without LFG vs Full PWMP + 50% LFG Package
          </div>
          <p className="text-sky-900/90 leading-relaxed">
            Adding sanitary cells (<span className="font-mono">MCF = 1.0</span>) without gas capture raises 2040 GHG to{' '}
            <span className="font-mono font-semibold">{pwmpNoLfgEnd.ghgTotal.toFixed(1)} {allPresetRuns.moderate.unitGhg.split(' ')[0]}</span>{' '}
            (MCF Trap). Switching to the <span className="font-mono">pwmp_sanitary_with_lfg</span> package (50% sanitary LFG capture + 20% legacy capping/cover OX + 45% open-burn share) cuts 2040 net GHG to{' '}
            <span className="font-mono font-semibold">{pwmpLfgEnd.ghgTotal.toFixed(1)} {allPresetRuns.pwmp_lfg.unitGhg.split(' ')[0]}</span>{' '}
            (<span className="font-mono font-semibold">{lfgPkgPct.toFixed(1)}%</span> package reduction vs No-LFG).
          </p>
        </div>
        <button
          type="button"
          onClick={() => applyPreset(presetId === 'pwmp_lfg' ? 'moderate' : 'pwmp_lfg')}
          className="rounded-md border border-sky-300 bg-white px-3 py-1.5 font-medium text-sky-900 hover:bg-sky-100/60 transition-colors whitespace-nowrap"
        >
          {presetId === 'pwmp_lfg' ? 'Compare PWMP (No LFG)' : 'Load PWMP + 50% LFG'}
        </button>
      </div>

      {/* v2.2.0 Closed-Loop Scenario Matrix */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 space-y-1.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              v2.2.0 Closed-Loop Mass Balance &amp; {boundary.facilityShort} Scenarios ({gwpProfile} GWP100)
            </h2>
            <span className="font-mono text-[11px] text-slate-500">
              IPCC 2019 Vol. 5 Tier-2 FOD · 100-yr piecewise spin-up
            </span>
          </div>
          <BoundaryCaption
            label={getBoundaryPrefix(lang, 'scope')}
            text={`${boundary.areaFull} · Total inventory (${run.unitGhg})`}
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-3 px-4 font-medium">Scenario</th>
                <th className="py-3 px-3 font-medium text-right">2030 GHG</th>
                <th className="py-3 px-3 font-medium text-right">2040 GHG</th>
                <th className="py-3 px-3 font-medium text-right">15-Yr Net GHG vs BAU</th>
                <th className="py-3 px-3 font-medium text-right">2040 Diversion</th>
                <th className="py-3 px-3 font-medium text-right">{boundary.facilityShort} Breach</th>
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
                        ? `−${row.simRun.cumulativeAbatement2025To2040.toFixed(0)} ${unitShort} avoided`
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

      {/* Clearly Separated v1.7 Empirical Benchmark (Proposal 3 Scenarios) */}
      <section
        aria-label="v1.7 Empirical Benchmark Proposal 3 Scenarios"
        className="rounded-lg border border-slate-200 bg-white overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-indigo-50 border border-indigo-200 px-2 py-0.5 font-mono text-[10px] font-semibold text-indigo-800">
                v1.7 Empirical Benchmark (Frozen)
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                Critical Ref: {tippingPt.toFixed(2)} · Early Warning: {earlyWarn.toFixed(2)} t CO₂e/km²/yr · P95 Limit: {p95Limit.toFixed(2)} kg/km²/d
              </span>
            </div>
            <h2 className="mt-1 font-display text-base font-semibold text-slate-900">
              Proposal 3-Scenario Comparison: Policy Action vs. BAU vs. Urban Stress (15 Years)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Precomputed Ridge (log1p, WB 2015 baseline 637 t/d) across Vientiane spatial scopes — kept strictly separate from v2.2.0 KM32 mass-balance physics.
            </p>
            <BoundaryCaption
              tone="reference"
              label={getBoundaryPrefix(lang, 'reference')}
              text={
                scope === 'global'
                  ? `${describeReferenceBoundary(v17Zone === 'urban_core' ? 'v17_urban_core' : 'v17_prefecture', lang)} · Vientiane-only spatial intensity (unaffected by Global Aggregate scope)`
                  : describeReferenceBoundary(v17Zone === 'urban_core' ? 'v17_urban_core' : 'v17_prefecture', lang)
              }
              className="mt-1.5"
            />
          </div>

          <div
            role="group"
            aria-label="v1.7 spatial scope"
            className="flex items-center rounded-md bg-white p-0.5 border border-slate-200"
          >
            <button
              type="button"
              onClick={() => setV17Zone('prefecture')}
              aria-pressed={v17Zone === 'prefecture'}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                v17Zone === 'prefecture'
                  ? 'bg-[#0D7A5F] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Prefecture (3,920 km²)
            </button>
            <button
              type="button"
              onClick={() => setV17Zone('urban_core')}
              aria-pressed={v17Zone === 'urban_core'}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                v17Zone === 'urban_core'
                  ? 'bg-[#0D7A5F] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Urban Core 4 Districts (348 km²)
            </button>
          </div>
        </div>

        <div className="px-5 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 font-mono">
          <span>
            {v17Preset.label} · Pop {v17Preset.population.toLocaleString()} ({v17Preset.pop_density_km2.toFixed(1)} people/km²)
          </span>
          {v17Zone === 'urban_core' && (
            <span className="inline-flex items-center gap-1.5 text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-0.5 text-[11px]">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
              Training P95 crossed in BAU (Yr 9) &amp; Urban Stress (Yr 6)
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2 px-2 font-medium">v1.7 Scenario</th>
                <th className="py-2 px-2 font-medium text-right">Yr 0 → Yr 15 Waste Density</th>
                <th className="py-2 px-2 font-medium text-right">Yr 0 → Yr 15 GHG</th>
                <th className="py-2 px-2 font-medium text-right">Tipping Pt ({tippingPt.toFixed(1)})</th>
                <th className="py-2 px-2 font-medium text-right">Yr 15 PM₂.₅</th>
                <th className="py-2 px-2 font-medium text-right">Yr 15 PM₁₀</th>
                <th className="py-2 px-2 font-medium text-right">Yr 15 BC</th>
                <th className="py-2 px-2 font-medium text-right">Yr 15 CO</th>
                <th className="py-2 px-2 font-medium text-right">P95 Guardrail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {V17_SCENARIO_META.map((meta) => {
                const proj = v17Preset.scenario_projections[meta.key];
                const t0 = proj.trajectory[0];
                const t15 = proj.trajectory[15];
                const p95Info = v17P95Crossings[meta.key];
                return (
                  <tr key={meta.key} className="hover:bg-slate-50/70">
                    <td className="py-2 px-2 font-sans min-w-[150px]">
                      <div className="font-semibold text-slate-900" style={{ color: meta.color }}>
                        {meta.title}
                      </div>
                      <div className="text-[11px] text-slate-500 leading-snug">{meta.subtitle}</div>
                    </td>
                    <td className="py-2 px-2 text-right text-slate-800">
                      {t0.waste_density.toFixed(1)} → {t15.waste_density.toFixed(1)}{' '}
                      <span className="text-[10px] text-slate-500">kg/km²/d</span>
                    </td>
                    <td className="py-2 px-2 text-right font-semibold text-slate-900">
                      {proj.year0_ghg.toFixed(1)} → {proj.year15_ghg.toFixed(1)}{' '}
                      <span className="text-[10px] font-normal text-slate-500">t/km²/yr</span>
                    </td>
                    <td className="py-2 px-2 text-right text-slate-800">
                      {proj.years_to_tipping_point !== null
                        ? proj.years_to_tipping_point === 0
                          ? 'Yr 0 (>29.4)'
                          : `Yr ${proj.years_to_tipping_point.toFixed(2)}`
                        : 'Not crossed'}
                    </td>
                    <td className="py-2 px-2 text-right text-slate-800">
                      {t15.pm25_kg_km2_yr.toFixed(1)}
                    </td>
                    <td className="py-2 px-2 text-right text-slate-800">
                      {t15.pm10_kg_km2_yr.toFixed(1)}
                    </td>
                    <td className="py-2 px-2 text-right text-slate-800">
                      {t15.bc_kg_km2_yr.toFixed(1)}
                    </td>
                    <td className="py-2 px-2 text-right text-slate-800">
                      {t15.co_kg_km2_yr.toFixed(1)}
                    </td>
                    <td className="py-2 px-2 text-right">
                      {p95Info.crosses_p95 ? (
                        <span className="inline-block whitespace-normal text-center leading-tight rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          Crosses Yr {p95Info.first_year_above_p95}
                        </span>
                      ) : (
                        <span className="inline-block whitespace-normal text-center leading-tight rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] text-[#0D7A5F]">
                          Within P95
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="px-4 py-2 bg-slate-50 border-t border-slate-100 text-[11px] text-slate-500">
            Pollutant units above: kg/km²/yr open-burning loading (v1.7 precomputed artifacts, AR5 basis). Note: v1.7 assumes WB 2015 baseline (637 t/d) and Ridge cross-country fit, whereas v2.2.0 above tracks Field 2024 KM32 closed-loop mass balance.
          </div>
        </div>
      </section>

      {/* Parameter Calibration Audit Table */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Python-Artifact Calibration Audit (v2.2.0)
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
