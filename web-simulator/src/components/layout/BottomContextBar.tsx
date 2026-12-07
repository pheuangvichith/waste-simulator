import { Pause, Play } from 'lucide-react';
import { useSimulation } from '../../context/SimulationContext';
import { describeBoundary } from '../../simulation/boundary';
import { PRESET_ARTIFACTS } from '../../simulation/presets';

export function BottomContextBar() {
  const {
    lang,
    scope,
    params,
    presetId,
    selectedYear,
    setSelectedYear,
    isPlaying,
    setIsPlaying,
    currentPoint,
    run,
  } = useSimulation();

  const boundary = describeBoundary({ scope, params }, lang);
  const presetLabel =
    presetId === 'custom' ? 'Custom Expert Lab' : PRESET_ARTIFACTS[presetId].shortName;

  return (
    <footer
      aria-label="Simulation timeline and context bar"
      className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 lg:px-5 py-2.5 text-xs leading-normal text-slate-600 shrink-0"
    >
      {/* Left: Active Simulation Context */}
      <div className="flex items-center gap-1.5 min-w-0 whitespace-nowrap" title={boundary.areaFull}>
        <span className="font-medium text-slate-900 truncate max-w-[175px] xl:max-w-[220px]">
          {boundary.areaShort}
        </span>
        <span aria-hidden="true" className="text-slate-300">
          ·
        </span>
        <span className="text-slate-700 truncate max-w-[110px] xl:max-w-[150px]">{presetLabel}</span>
        <span aria-hidden="true" className="hidden 2xl:inline text-slate-300">
          ·
        </span>
        <span className="hidden 2xl:inline font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
          Closure {currentPoint.mass.closureSumPct.toFixed(1)}%
        </span>
      </div>

      {/* Center: Interactive 15-Year Timeline Scrubber (2025-2040) */}
      <div className="flex items-center gap-2 flex-1 max-w-md min-w-[240px]">
        <button
          type="button"
          onClick={() => setIsPlaying((prev) => !prev)}
          aria-label={isPlaying ? 'Pause simulation timeline' : 'Play simulation timeline'}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors"
        >
          {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
        </button>

        <label htmlFor="timeline-year-scrubber" className="sr-only">
          Simulation Year (2025 to 2040)
        </label>
        <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">2025</span>
        <input
          id="timeline-year-scrubber"
          type="range"
          min={2025}
          max={2040}
          step={1}
          value={selectedYear}
          onChange={(e) => {
            setIsPlaying(false);
            setSelectedYear(Number(e.target.value));
          }}
          className="sim-slider flex-1 min-w-0 w-full"
        />
        <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">2040</span>
        <span className="font-mono text-xs font-semibold text-[#0D7A5F] tabular-nums w-10 text-right shrink-0">
          {selectedYear}
        </span>
      </div>

      {/* Right: Live Selected-Year Quantitative Context */}
      <div className="hidden lg:flex items-center gap-2.5 font-mono text-[11px] leading-normal tabular-nums whitespace-nowrap shrink-0">
        <span>
          GHG:{' '}
          <strong className="font-semibold text-slate-900">
            {currentPoint.ghgTotal.toFixed(1)}
          </strong>{' '}
          {run.unitGhg.split(' ')[0]}
        </span>
        <span aria-hidden="true" className="text-slate-300">
          ·
        </span>
        <span title={boundary.facilityFull}>
          {boundary.facilityShort}:{' '}
          <strong
            className={`font-semibold ${
              currentPoint.km32FillPct >= 100
                ? 'text-red-600'
                : currentPoint.km32FillPct >= 80
                ? 'text-amber-600'
                : 'text-slate-900'
            }`}
          >
            {currentPoint.km32FillPct.toFixed(0)}%
          </strong>
        </span>
        <span aria-hidden="true" className="text-slate-300">
          ·
        </span>
        <span>
          {scope === 'global' ? 'PM₂.₅ Load: ' : 'ΔPM₂.₅: '}
          <strong className="font-semibold text-slate-900">
            {scope === 'global'
              ? `${(currentPoint.airQuality.pm25TotalLoadingTonnesYr / 1000).toFixed(0)} kt/yr`
              : currentPoint.airQuality.dryPeakDeltaPm25UgM3 !== null
              ? `+${currentPoint.airQuality.dryPeakDeltaPm25UgM3.toFixed(2)}`
              : 'N/A'}
          </strong>{' '}
          {scope !== 'global' && currentPoint.airQuality.dryPeakDeltaPm25UgM3 !== null ? 'µg/m³' : ''}
        </span>
      </div>
    </footer>
  );
}
