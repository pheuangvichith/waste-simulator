import { ArrowRight, Globe2, Sliders } from 'lucide-react';
import { BoundaryCaption, getBoundaryPrefix } from '../components/layout/BoundaryCaption';
import { useSimulation } from '../context/SimulationContext';
import { WORKSPACE_COPY } from '../i18n/workspaceCopy';
import { describeBoundary } from '../simulation/boundary';
import { PRESET_LIST } from '../simulation/presets';
import { MasterStoryChart } from '../components/charts/MasterStoryChart';

export function OverviewPage() {
  const {
    lang,
    scope,
    setScope,
    params,
    presetId,
    applyPreset,
    applySpatialBaseline,
    run,
    bauRun,
    allPresetRuns,
    currentPoint,
    selectedYear,
    setSelectedYear,
    exportTrajectoryCsv,
    navigate,
    setInspectorOpen,
    setInspectorMode,
  } = useSimulation();

  const copy = WORKSPACE_COPY[lang];
  const ov = copy.overview;
  const boundary = describeBoundary({ scope, params }, lang);

  const ghgUnitShort = run.unitGhg.split(' ')[0];
  const pctVsBauSelected =
    currentPoint.bauGhgTotal > 0
      ? ((currentPoint.ghgTotal - currentPoint.bauGhgTotal) / currentPoint.bauGhgTotal) * 100
      : 0;

  const divertedPct = currentPoint.mass.recycledPct + currentPoint.mass.compostedPct;
  const wtePct = currentPoint.mass.wtePct;
  const landfilledPct = currentPoint.mass.landfilledPct;
  const burnedPct = currentPoint.mass.openBurnedPct;
  const dumpedPct = currentPoint.mass.uncollectedDumpedPct;
  const ghgBioAndWte = currentPoint.ghgBioTreatment + currentPoint.ghgWteEnergy;

  return (
    <div className="space-y-4">
      {/* Compact Top Executive Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <div className="text-[11px] font-medium text-slate-600">
            {boundary.areaFull} · {ov.subtitle}
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            {ov.title}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {scope === 'vientiane' && (
            <button
              type="button"
              onClick={() =>
                applySpatialBaseline(
                  boundary.isCustomArea
                    ? 'prefecture'
                    : params.vientianeZone === 'urban_core'
                    ? 'prefecture'
                    : 'urban_core',
                )
              }
              title={boundary.areaFull}
              className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-[11px] font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap"
            >
              {boundary.isCustomArea
                ? `${Math.round(params.areaKm2)} km² → 3,920 km²`
                : params.vientianeZone === 'urban_core'
                ? '348 km² ⇄ 3,920 km²'
                : '3,920 km² ⇄ 348 km²'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setScope(scope === 'vientiane' ? 'global' : 'vientiane')}
            className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap"
          >
            {boundary.areaShort} ⇄
          </button>
          <button
            type="button"
            onClick={() => navigate('/spatial')}
            className="flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap"
          >
            <Globe2 className="h-3.5 w-3.5" />
            {ov.spatialBtn}
          </button>
          <button
            type="button"
            onClick={() => {
              setInspectorOpen(true);
              setInspectorMode('expert');
            }}
            className="flex items-center gap-1.5 rounded-md bg-[#0D7A5F] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#0B6650] transition-colors whitespace-nowrap"
          >
            <Sliders className="h-3.5 w-3.5" />
            {ov.expertLabBtn}
          </button>
        </div>
      </div>

      {/* Compact 1-Row Scenario Selector Strip */}
      <section aria-label="Policy scenario selector">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5 gap-2.5">
          {PRESET_LIST.map((preset) => {
            const pRun = allPresetRuns[preset.id];
            const pEnd = pRun.series[pRun.series.length - 1];
            const isSelected = presetId === preset.id;

            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                aria-pressed={isSelected}
                className={`flex flex-col justify-between rounded-lg border px-3 py-2 text-left transition-colors min-h-[60px] ${
                  isSelected
                    ? 'border-[#0D7A5F] bg-emerald-50/30 ring-1 ring-[#0D7A5F]'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5 w-full">
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: preset.color }}
                    />
                    <span className="font-display text-xs font-semibold text-slate-900 truncate">
                      {preset.shortName}
                    </span>
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium shrink-0 ${
                      pRun.km32BreachYear !== null
                        ? 'bg-red-50 text-red-700'
                        : 'bg-emerald-50 text-[#0D7A5F]'
                    }`}
                  >
                    {pRun.km32BreachYear !== null ? `Overflow ${pRun.km32BreachYear}` : 'No breach'}
                  </span>
                </div>

                <div className="mt-1 flex items-baseline justify-between gap-2 w-full font-mono text-[11px] tabular-nums">
                  <span className="text-slate-500">2040 GHG</span>
                  <span className="font-semibold text-slate-900">
                    {pEnd.ghgTotal.toFixed(1)} {pRun.unitGhg.split(' ')[0]}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Above-the-Fold Master Story Chart */}
      <MasterStoryChart
        run={run}
        bauRun={bauRun}
        allPresetRuns={allPresetRuns}
        selectedYear={selectedYear}
        onSelectYear={setSelectedYear}
        onExportCsv={exportTrajectoryCsv}
        facilityShort={boundary.facilityShort}
        facilityCaption={boundary.facilityFull}
        areaCaption={boundary.areaFull}
        labels={{
          ghgLens: ov.ghgLens,
          overflowLens: ov.overflowLens,
          pm25Lens: ov.pm25Lens,
        }}
      />

      {/* Point Focus Strip: What happens in {selectedYear}? */}
      <section aria-label={`Point focus drill-down for ${selectedYear}`} className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            {ov.whatHappensIn} <span className="font-mono text-[#0D7A5F]">{selectedYear}</span>
          </h2>
          <span className="text-xs text-slate-500">
            Click any year on the chart above to inspect point drivers
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Column 1: GHG Drivers */}
          <div className="rounded-lg border border-slate-200 bg-white p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {ov.ghgDriversTitle} ({selectedYear})
                </h3>
                <span
                  className={`font-mono text-xs font-semibold tabular-nums ${
                    pctVsBauSelected <= 0 ? 'text-[#0D7A5F]' : 'text-amber-700'
                  }`}
                >
                  {pctVsBauSelected <= 0
                    ? `${pctVsBauSelected.toFixed(1)}% vs BAU`
                    : `+${pctVsBauSelected.toFixed(1)}% vs BAU`}
                </span>
              </div>

              <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
                <span className="text-2xl font-semibold text-slate-900">
                  {currentPoint.ghgTotal.toFixed(1)}
                </span>
                <span className="text-xs text-slate-500">{run.unitGhg}</span>
              </div>

              <dl className="space-y-1 text-xs border-t border-slate-100 pt-2 font-mono tabular-nums">
                <div className="flex justify-between gap-2">
                  <dt className="font-sans text-slate-600">Landfill CH₄ (FOD)</dt>
                  <dd className="font-medium text-slate-900">
                    {currentPoint.ghgMethaneLandfill.toFixed(1)} {ghgUnitShort}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="font-sans text-slate-600">Open Burning (4.C)</dt>
                  <dd className="font-medium text-slate-900">
                    {currentPoint.ghgOpenBurning.toFixed(1)} {ghgUnitShort}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="font-sans text-slate-600">4.B Bio + WtE</dt>
                  <dd className="font-medium text-slate-900">
                    {ghgBioAndWte.toFixed(1)} {ghgUnitShort}
                  </dd>
                </div>
              </dl>
            </div>

            <button
              type="button"
              onClick={() => navigate('/ghg')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0D7A5F] hover:underline underline-offset-4 self-start"
            >
              {ov.inspectGhgBtn}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Column 2: Waste Fate & Facility */}
          <div className="rounded-lg border border-slate-200 bg-white p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {ov.wasteFateTitle} ({selectedYear})
                </h3>
                <span
                  className={`font-mono text-xs font-semibold tabular-nums ${
                    currentPoint.km32FillPct >= 100
                      ? 'text-red-600'
                      : currentPoint.km32FillPct >= 80
                      ? 'text-amber-600'
                      : 'text-[#0D7A5F]'
                  }`}
                >
                  {boundary.facilityShort} {currentPoint.km32FillPct.toFixed(1)}% full
                </span>
              </div>
              <BoundaryCaption label={getBoundaryPrefix(lang, 'facility')} text={boundary.facilityFull} />

              {/* Compact 4-Segment Horizontal Mass Fate Bar */}
              <div
                className="flex h-3 w-full rounded-sm overflow-hidden bg-slate-100"
                role="img"
                aria-label={`Waste fate split in ${selectedYear}: ${divertedPct.toFixed(
                  0
                )}% diverted, ${landfilledPct.toFixed(0)}% landfilled, ${burnedPct.toFixed(
                  0
                )}% burned, ${dumpedPct.toFixed(0)}% dumped`}
              >
                <div
                  style={{ width: `${divertedPct}%`, backgroundColor: '#0D7A5F' }}
                  title={`Diverted (MRF + Bio): ${divertedPct.toFixed(1)}%`}
                />
                {wtePct > 0.05 && (
                  <div
                    style={{ width: `${wtePct}%`, backgroundColor: '#7C3AED' }}
                    title={`WtE Recovery: ${wtePct.toFixed(1)}%`}
                  />
                )}
                <div
                  style={{ width: `${landfilledPct}%`, backgroundColor: '#475569' }}
                  title={`Landfilled (${boundary.facilityShort}): ${landfilledPct.toFixed(1)}%`}
                />
                <div
                  style={{ width: `${burnedPct}%`, backgroundColor: '#DC2626' }}
                  title={`Open Burned: ${burnedPct.toFixed(1)}%`}
                />
                <div
                  style={{ width: `${dumpedPct}%`, backgroundColor: '#D97706' }}
                  title={`Uncollected Dumped: ${dumpedPct.toFixed(1)}%`}
                />
              </div>

              <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-slate-600 font-mono tabular-nums">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-xs bg-[#0D7A5F]" />
                  Divert {divertedPct.toFixed(0)}%
                </span>
                <span className="flex items-center gap-1.5" title={boundary.facilityFull}>
                  <span className="h-2 w-2 rounded-xs bg-[#475569]" />
                  {boundary.facilityShort} {landfilledPct.toFixed(0)}%
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-xs bg-[#DC2626]" />
                  Burn {burnedPct.toFixed(0)}%
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-xs bg-[#D97706]" />
                  Dump {dumpedPct.toFixed(0)}%
                </span>
                {wtePct > 0.05 && (
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-xs bg-[#7C3AED]" />
                    WtE {wtePct.toFixed(0)}%
                  </span>
                )}
              </div>

              <div className="text-xs text-slate-600 font-mono tabular-nums border-t border-slate-100 pt-2">
                {run.km32BreachYear !== null
                  ? `${ov.overflowYearLabel}: ${run.km32BreachYear}`
                  : ov.noOverflow}
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate('/landfill')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0D7A5F] hover:underline underline-offset-4 self-start"
            >
              {ov.inspectLandfillBtn}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Column 3: Air Quality PM2.5 */}
          <div className="rounded-lg border border-slate-200 bg-white p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {ov.pm25Title} ({selectedYear})
                </h3>
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                    scope === 'global'
                      ? 'bg-slate-100 text-slate-600'
                      : (currentPoint.airQuality.dryPeakDeltaPm25UgM3 ?? 0) >= 1.0
                      ? 'bg-red-50 text-red-700'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {scope === 'global'
                    ? 'City-scale only'
                    : `Stagnation: ${currentPoint.airQuality.dryPeakStagnationRisk}`}
                </span>
              </div>
              <BoundaryCaption label={getBoundaryPrefix(lang, 'scope')} text={boundary.airQualityCaption} />

              <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
                {scope === 'global' || currentPoint.airQuality.dryPeakDeltaPm25UgM3 === null ? (
                  <>
                    <span className="text-lg font-semibold text-slate-700">
                      N/A
                    </span>
                    <span className="text-xs text-slate-500">(city-scale only)</span>
                  </>
                ) : (
                  <>
                    <span className="text-2xl font-semibold text-slate-900">
                      +{currentPoint.airQuality.dryPeakDeltaPm25UgM3.toFixed(2)}
                    </span>
                    <span className="text-xs text-slate-500">µg/m³ Dry-Peak ΔC</span>
                  </>
                )}
              </div>

              <dl className="space-y-1 text-xs border-t border-slate-100 pt-2 font-mono tabular-nums">
                <div className="flex justify-between gap-2">
                  <dt className="font-sans text-slate-600">Annual Box ΔC</dt>
                  <dd className="font-medium text-slate-900">
                    {scope === 'global' || currentPoint.airQuality.screeningDeltaPm25UgM3 === null
                      ? 'N/A (city-scale only)'
                      : `+${currentPoint.airQuality.screeningDeltaPm25UgM3.toFixed(2)} µg/m³`}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="font-sans text-slate-600">Open-burn PM₂.₅ loading</dt>
                  <dd className="font-medium text-slate-900">
                    {scope === 'global'
                      ? `${(currentPoint.airQuality.pm25OpenBurningTonnesYr / 1000).toFixed(0)} kt/yr`
                      : `${currentPoint.airQuality.pm25OpenBurningTonnesYr.toLocaleString(undefined, {
                          maximumFractionDigits: 1,
                        })} t/yr`}
                  </dd>
                </div>
              </dl>
            </div>

            <button
              type="button"
              onClick={() => navigate('/air-quality')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0D7A5F] hover:underline underline-offset-4 self-start"
            >
              {ov.inspectPm25Btn}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
