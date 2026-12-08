import { ChevronDown, Sliders } from 'lucide-react';
import v2BundleRaw from '../data/v2_model_bundle.json';
import { useSimulation } from '../context/SimulationContext';
import { GhgTrajectoryChart } from '../components/charts/GhgTrajectoryChart';
import { BoundaryCaption, getBoundaryPrefix } from '../components/layout/BoundaryCaption';
import { describeBoundary, describeReferenceBoundary } from '../simulation/boundary';
import { PRESET_ARTIFACTS } from '../simulation/presets';
import { PresetId } from '../simulation/types';

interface OatTornadoItem {
  parameter: string;
  base_value: number;
  low_value: number;
  high_value: number;
  low_outcome: number;
  high_outcome: number;
  abs_swing: number;
}

interface PrccDriverItem {
  driver: string;
  spearman_rho: number;
  prcc: number;
  defined: boolean;
}

interface PrecomputedScenarioAudit {
  label?: string;
  sensitivity_oat_tornado?: {
    delta_frac?: number;
    base_yr15_ghg_density?: number;
    ghg_tornado?: OatTornadoItem[];
  };
  sensitivity_rank_prcc?: {
    n_paths?: number;
    yr15_ghg_density_drivers?: PrccDriverItem[];
  };
}

interface V2BundleSensitivityShape {
  precomputed_vientiane?: Record<string, PrecomputedScenarioAudit>;
}

const SCENARIO_BUNDLE_KEY: Record<PresetId, string> = {
  bau: 'bau_km32_overflow',
  moderate: 'pwmp_sanitary_no_lfg_trap',
  pwmp_lfg: 'pwmp_sanitary_with_lfg',
  circular: 'integrated_policy_action',
  max_diversion: 'integrated_zero_overflow',
  custom: 'integrated_zero_overflow',
};

export function GhgTrajectoryPage() {
  const {
    run,
    bauRun,
    allPresetRuns,
    currentPoint,
    selectedYear,
    setSelectedYear,
    exportTrajectoryCsv,
    presetId,
    scope,
    params,
    lang,
    setInspectorOpen,
    setInspectorMode,
  } = useSimulation();

  const boundary = describeBoundary({ scope, params }, lang);

  const presetLabel =
    presetId === 'custom' ? 'Custom Expert Lab' : PRESET_ARTIFACTS[presetId].name;

  // Exact additive IPCC Waste 4.A-4.C breakdown summing strictly to ghgTotal
  const breakdown = [
    {
      label: '4.A Legacy Landfill CH₄ (FOD)',
      val: currentPoint.ghgLandfillLegacy,
      color: '#475569',
      note: `Active MCF ${currentPoint.landfillMcfActive.toFixed(2)} · Active LFG capture ${currentPoint.lfgCaptureActivePct.toFixed(1)}% · Cover OX ${run.params.methaneOxidationPct}%`,
    },
    {
      label: '4.A Sanitary Phase-2 Landfill CH₄ (FOD)',
      val: currentPoint.ghgLandfillSanitary,
      color: '#0F766E',
      note: `Deep anaerobic cells (MCF = 1.0) · Active LFG capture ${currentPoint.lfgCaptureActivePct.toFixed(1)}%`,
    },
    {
      label: '4.A Uncollected Open Dump CH₄ (FOD)',
      val: currentPoint.ghgOpenDump,
      color: '#D97706',
      note: `Shallow unmanaged dumping (MCF = 0.40) from uncollected & overflow waste`,
    },
    {
      label: '4.B Biological Treatment (Compost + AD)',
      val: currentPoint.ghgBioTreatment,
      color: '#0D7A5F',
      note: `Process CH₄ + N₂O from ${currentPoint.mass.compostedPct.toFixed(1)}% compost/AD diversion`,
    },
    {
      label: '4.C Open Burning (Fossil CO₂ + CH₄ + N₂O)',
      val: currentPoint.ghgOpenBurning,
      color: '#DC2626',
      note: `${currentPoint.mass.openBurnedPct.toFixed(1)}% of total MSW openly burned`,
    },
    {
      label: 'WtE Incineration Energy Recovery',
      val: currentPoint.ghgWteEnergy,
      color: '#7C3AED',
      note: `${currentPoint.mass.wtePct.toFixed(1)}% residual MSW thermally treated (fossil CO₂ + CH₄ + N₂O)`,
    },
  ];

  const maxAbs = Math.max(10, ...breakdown.map((b) => Math.abs(b.val)));
  const additiveSum = breakdown.reduce((acc, b) => acc + b.val, 0);

  const bundle = v2BundleRaw as unknown as V2BundleSensitivityShape;
  const bundleKey = SCENARIO_BUNDLE_KEY[presetId];
  const scenarioAudit = bundle.precomputed_vientiane?.[bundleKey];
  const oatTornado = scenarioAudit?.sensitivity_oat_tornado?.ghg_tornado ?? [];
  const baseYr15Density = scenarioAudit?.sensitivity_oat_tornado?.base_yr15_ghg_density ?? 0;
  const maxSwing = Math.max(1e-6, ...oatTornado.map((item) => item.abs_swing));
  const prccDrivers = scenarioAudit?.sensitivity_rank_prcc?.yr15_ghg_density_drivers ?? [];
  const mcPaths = scenarioAudit?.sensitivity_rank_prcc?.n_paths ?? 150;
  const deltaPct = Math.round((scenarioAudit?.sensitivity_oat_tornado?.delta_frac ?? 0.2) * 100);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="text-xs text-slate-500">
            Environmental Models · IPCC 2006/2019 First-Order Decay · {presetLabel}
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
            GHG Trajectory &amp; Uncertainty Analysis
          </h1>
          <BoundaryCaption
            label={getBoundaryPrefix(lang, 'scope')}
            text={`${boundary.areaFull} · ${boundary.facilityShort}`}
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
          Adjust Quantities
        </button>
      </div>

      {/* Main 15-Year GHG Trajectory Chart */}
      <GhgTrajectoryChart
        run={run}
        bauRun={bauRun}
        selectedYear={selectedYear}
        onSelectYear={setSelectedYear}
        onExportCsv={exportTrajectoryCsv}
        showAllPresets={allPresetRuns}
      />

      {/* Component Decomposition & Milestone Diagnostics */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Selected Year Decomposition */}
        <section
          aria-label="GHG emissions decomposition"
          className="xl:col-span-7 rounded-lg border border-slate-200 bg-white p-5 space-y-4"
        >
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                IPCC Waste 4.A–4.C Component Breakdown ({selectedYear})
              </h2>
              <p className="text-xs text-slate-500">
                Additive IPCC Waste inventory components summing to net total ({run.unitGhg})
              </p>
            </div>
            <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
              Total: {currentPoint.ghgTotal.toFixed(1)} {run.unitGhg.split(' ')[0]}
            </div>
          </div>

          <div className="space-y-3">
            {breakdown.map((item) => {
              const widthPct = Math.min(100, (Math.abs(item.val) / maxAbs) * 100);
              return (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-800">{item.label}</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                      +{item.val.toFixed(1)}
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-sm bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-sm transition-[width] duration-200"
                      style={{ width: `${widthPct}%`, backgroundColor: item.color }}
                    />
                  </div>
                  <div className="text-[11px] text-slate-500">{item.note}</div>
                </div>
              );
            })}
          </div>

          <div className="border-t border-slate-200 pt-3 flex flex-wrap items-baseline justify-between gap-2 text-xs">
            <span className="text-slate-600">
              <strong className="text-slate-900">Memo: Biogenic CO₂</strong> (open burn + WtE, excluded from IPCC 4.C total)
            </span>
            <span className="font-mono font-semibold text-slate-700 tabular-nums">
              {currentPoint.memoBiogenicCo2.toFixed(1)} {run.scope === 'vientiane' ? 'kt CO₂/yr' : 'Mt CO₂/yr'} · Σ 4.A–4.C = {additiveSum.toFixed(1)}
            </span>
          </div>
        </section>

        {/* Reference Checkpoints */}
        <section
          aria-label="Trajectory checkpoints"
          className="xl:col-span-5 rounded-lg border border-slate-200 bg-white p-5 space-y-4"
        >
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Policy Reference Points
            </h2>
            <p className="text-xs text-slate-500">
              Key horizon checkpoints and 150-path Monte Carlo 90% central PI bounds (P05–P95)
            </p>
          </div>

          <dl className="divide-y divide-slate-100 text-xs">
            <div className="py-2.5 flex items-baseline justify-between gap-4">
              <dt className="text-slate-600">Peak Annual GHG Year</dt>
              <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                {run.peakGhgYear} ({run.peakGhgValue.toFixed(1)} {run.unitGhg.split(' ')[0]})
              </dd>
            </div>
            <div className="py-2.5 flex items-baseline justify-between gap-4">
              <dt className="text-slate-600">2030 NDC Checkpoint</dt>
              <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                {run.series[5].ghgTotal.toFixed(1)} {run.unitGhg.split(' ')[0]}
              </dd>
            </div>
            <div className="py-2.5 flex items-baseline justify-between gap-4">
              <dt className="text-slate-600">2035 Mid-Horizon Target</dt>
              <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                {run.series[10].ghgTotal.toFixed(1)} {run.unitGhg.split(' ')[0]}
              </dd>
            </div>
            <div className="py-2.5 flex items-baseline justify-between gap-4">
              <dt className="text-slate-600">2040 Terminal Net GHG</dt>
              <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                {run.series[15].ghgTotal.toFixed(1)} {run.unitGhg.split(' ')[0]}
              </dd>
            </div>
            <div className="py-2.5 flex items-baseline justify-between gap-4">
              <dt className="text-slate-600">2040 90% PI (P05–P95)</dt>
              <dd className="font-mono text-slate-700 tabular-nums">
                [{run.series[15].ghgPiLow.toFixed(1)}, {run.series[15].ghgPiHigh.toFixed(1)}]
              </dd>
            </div>
            <div className="py-2.5 flex items-baseline justify-between gap-4">
              <dt className="text-slate-600">15-Year Cumulative Net GHG vs BAU (t=1..15)</dt>
              <dd
                className={`font-mono font-semibold tabular-nums ${
                  run.cumulativeAbatement2025To2040 >= 0 ? 'text-[#0D7A5F]' : 'text-red-600'
                }`}
              >
                {run.cumulativeAbatement2025To2040 >= 0
                  ? `−${run.cumulativeAbatement2025To2040.toFixed(1)} avoided`
                  : `+${Math.abs(run.cumulativeAbatement2025To2040).toFixed(1)} excess`}{' '}
                {run.scope === 'vientiane' ? 'kt CO₂e' : 'Mt CO₂e'}
              </dd>
            </div>
          </dl>
        </section>
      </div>

      {/* Collapsible Sensitivity Audit (OAT Tornado & Rank PRCC) */}
      <details className="group rounded-lg border border-slate-200 bg-white overflow-hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 hover:bg-slate-50/70 transition-colors">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Sensitivity Audit: OAT Tornado (±{deltaPct}%) &amp; Monte Carlo Rank PRCC
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Vientiane Capital v2.2.0 precomputed Monte Carlo ({mcPaths} paths) &amp; one-at-a-time audit for{' '}
              <span className="font-mono text-slate-700">{bundleKey}</span>
              {presetId === 'custom' ? ' (mapped from Custom Lab to zero-overflow reference)' : ''}
            </p>
            <BoundaryCaption
              tone="reference"
              label={getBoundaryPrefix(lang, 'reference')}
              text={describeReferenceBoundary('prefecture_audit', lang)}
              className="mt-2"
            />
          </div>
          <ChevronDown className="h-4 w-4 text-slate-500 shrink-0 transition-transform group-open:rotate-180" />
        </summary>

        <div className="border-t border-slate-200 p-5 grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* OAT Tornado */}
          <div className="xl:col-span-6 space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                OAT Tornado — Year-15 GHG Density
              </h3>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                Base: {baseYr15Density.toFixed(1)} t CO₂e/km²/yr
              </span>
            </div>

            {oatTornado.length === 0 ? (
              <p className="text-xs text-slate-500">No OAT tornado data available for this scenario.</p>
            ) : (
              <div className="space-y-2.5">
                {oatTornado.map((item) => {
                  const barPct = Math.min(100, (item.abs_swing / maxSwing) * 100);
                  return (
                    <div key={item.parameter} className="space-y-1">
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <span className="font-mono font-medium text-slate-800">
                          {item.parameter}
                        </span>
                        <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                          {item.low_outcome.toFixed(1)}–{item.high_outcome.toFixed(1)} (swing{' '}
                          <strong className="text-slate-900">{item.abs_swing.toFixed(1)}</strong>)
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-sm bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-sm bg-[#0D7A5F]"
                          style={{ width: `${barPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Rank PRCC & Spearman Rho */}
          <div className="xl:col-span-6 space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Rank PRCC &amp; Spearman ρ Drivers
              </h3>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                Partial Rank Correlation (−1 to +1)
              </span>
            </div>

            {prccDrivers.length === 0 ? (
              <p className="text-xs text-slate-500">No rank PRCC data available for this scenario.</p>
            ) : (
              <div className="space-y-2.5">
                {prccDrivers.map((item) => {
                  const absPrcc = Math.min(1, Math.abs(item.prcc));
                  const isPos = item.prcc >= 0;
                  return (
                    <div key={item.driver} className="space-y-1">
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <span className="font-mono font-medium text-slate-800">
                          {item.driver}
                        </span>
                        <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                          {item.defined ? (
                            <>
                              PRCC{' '}
                              <strong className={isPos ? 'text-[#0D7A5F]' : 'text-red-600'}>
                                {item.prcc >= 0 ? `+${item.prcc.toFixed(3)}` : item.prcc.toFixed(3)}
                              </strong>{' '}
                              · ρ {item.spearman_rho >= 0 ? `+${item.spearman_rho.toFixed(3)}` : item.spearman_rho.toFixed(3)}
                            </>
                          ) : (
                            <span className="text-slate-400">n/a (fixed in scenario)</span>
                          )}
                        </span>
                      </div>
                      <div className="relative h-2.5 w-full rounded-sm bg-slate-100 overflow-hidden">
                        <div className="absolute inset-y-0 left-1/2 w-px bg-slate-300" />
                        {item.defined && (
                          <div
                            className={`absolute inset-y-0 rounded-xs ${
                              isPos ? 'bg-[#0D7A5F]' : 'bg-red-600'
                            }`}
                            style={{
                              left: isPos ? '50%' : `${50 - absPrcc * 50}%`,
                              width: `${absPrcc * 50}%`,
                            }}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </details>
    </div>
  );
}
