import { Check, Copy, FileSpreadsheet, FileJson, X } from 'lucide-react';
import { useState } from 'react';
import type { GwpProfile } from '../../engine/v2/types';
import type {
  CalibrationId,
  ModelArtifacts,
  ModelVersion,
  ScenarioSimulationResult,
  SpatialScopeId,
} from '../engine/types';
import type { Translations } from '../i18n/translations';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  t: Translations;
  active: ScenarioSimulationResult;
  bau: ScenarioSimulationResult;
  calibration: CalibrationId;
  spatialScope: SpatialScopeId;
  modelVersion: ModelVersion;
  gwpProfile?: GwpProfile;
  artifacts: ModelArtifacts;
}

export function ExportModal({
  open,
  onClose,
  t,
  active,
  bau,
  calibration,
  spatialScope,
  modelVersion,
  gwpProfile = 'AR5',
  artifacts,
}: ExportModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const gwpNote =
    gwpProfile === 'AR6'
      ? 'AR6 Oct 2025 Errata (CH4_bio=25.3, CH4_fossil=28.1, N2O=267)'
      : 'AR5 (CH4=28, N2O=265)';

  const summaryText = [
    `Vientiane Waste & Emission Policy Simulator — Snapshot Report`,
    `Model: ${modelVersion} (${gwpNote}) | Calibration: ${artifacts.calibrations[calibration].label} | Scope: ${artifacts.spatialScopes[spatialScope].label}`,
    `Active Scenario: ${t.scenarios[active.scenarioId].title}`,
    `-------------------------------------------------------------`,
    `Year-15 GHG Intensity: ${active.year15Ghg.toFixed(2)} t CO2e/km2/yr (${active.year15GhgDeltaVsBauPct > 0 ? '+' : ''}${active.year15GhgDeltaVsBauPct.toFixed(1)}% vs BAU ${bau.year15Ghg.toFixed(2)})`,
    `90% Central Prediction Interval (150-path MC, P05-P95): [${active.year15GhgLower95.toFixed(2)}, ${active.year15GhgUpper95.toFixed(2)}] t CO2e/km2/yr`,
    `KM32 Landfill Status: ${active.overflowYear === null ? 'Zero Overflow (0.00 Mt)' : `Overflows in Year ${active.overflowYear} (${active.cumulativeOverflowMt.toFixed(2)} Mt cumulative)`}`,
    `15-Year Cumulative GHG Avoided vs BAU: ${active.cumulativeGhgAvoidedTCo2e.toLocaleString()} t CO2e (~${active.carsEquivalentPerYear.toLocaleString()} cars/yr; US EPA 4.6 t CO2e/car·yr)`,
    `Year-15 PM2.5 Loading: ${active.year15Pm25Loading.toFixed(2)} kg/km2/yr [EF 7.0-25.0 kg/t dry: ${active.year15Pm25Low.toFixed(2)} - ${active.year15Pm25High.toFixed(2)}]`,
    `Screening Box Model Delta C (Annual VC 1,512 m2/s): ${active.year15BoxDeltaC.toFixed(2)} ug/m3 [${active.year15BoxAnnualLow.toFixed(2)} - ${active.year15BoxAnnualHigh.toFixed(2)}]`,
    `Screening Box Model Delta C (Dry Peak VC 830 m2/s, 1.8x): ${active.year15BoxDryPeakDeltaC.toFixed(2)} ug/m3 [${active.year15BoxDryPeakLow.toFixed(2)} - ${active.year15BoxDryPeakHigh.toFixed(2)}]`,
    `MCF Trap Active: ${active.isMcfTrapActive ? 'YES' : 'NO'}`,
    `Artifact SHA-256: ${artifacts.sha256}`,
  ].join('\n');

  const triggerDownload = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      modelVersion,
      gwpProfile,
      calibration,
      spatialScope,
      artifactCommit: artifacts.gitCommit,
      artifactSha256: artifacts.sha256,
      scenarioId: active.scenarioId,
      params: active.params,
      summary: {
        year15Ghg: active.year15Ghg,
        year15GhgDeltaVsBauPct: active.year15GhgDeltaVsBauPct,
        overflowYear: active.overflowYear,
        year15OverflowMt: active.year15OverflowMt,
        cumulativeOverflowMt: active.cumulativeOverflowMt,
        cumulativeGhgAvoidedTCo2e: active.cumulativeGhgAvoidedTCo2e,
        carsEquivalentPerYear: active.carsEquivalentPerYear,
        year15Pm25Loading: active.year15Pm25Loading,
        year15BoxDeltaC: active.year15BoxDeltaC,
        year15BoxDryPeakDeltaC: active.year15BoxDryPeakDeltaC,
      },
      series: active.series,
      pathways: active.pathways,
    };
    triggerDownload(
      `vientiane-waste-snapshot-${active.scenarioId}.json`,
      JSON.stringify(payload, null, 2),
      'application/json'
    );
  };

  const handleDownloadCsv = () => {
    const csvHeaderComment = `# GWP100 Profile: ${gwpNote}`;
    const headers = [
      'year',
      'waste_mt',
      'waste_density_kg_km2_day',
      'ghg_intensity_t_co2e_km2_yr',
      'ghg_p05_low',
      'ghg_p95_high',
      'km32_remaining_mt',
      'km32_overflow_annual_mt',
      'km32_overflow_cumulative_mt',
      'pm25_loading_kg_km2_yr',
      'box_model_delta_c_ug_m3',
      'box_model_dry_peak_delta_c_ug_m3',
    ];
    const rows = active.series.map((r) =>
      [
        r.year,
        r.totalWasteMt.toFixed(4),
        r.wasteDensity.toFixed(2),
        r.ghgIntensity.toFixed(2),
        r.ghgLower95.toFixed(2),
        r.ghgUpper95.toFixed(2),
        r.km32RemainingMt.toFixed(3),
        r.km32OverflowAnnualMt.toFixed(3),
        r.km32OverflowCumulativeMt.toFixed(3),
        r.pm25LoadingCentral.toFixed(2),
        r.boxModelDeltaC.toFixed(2),
        r.boxModelDryPeakDeltaC.toFixed(2),
      ].join(',')
    );
    triggerDownload(
      `vientiane-waste-timeseries-${active.scenarioId}-${gwpProfile.toLowerCase()}.csv`,
      [csvHeaderComment, headers.join(','), ...rows].join('\n'),
      'text/csv'
    );
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="w-full max-w-xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2
              id="export-modal-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-50"
            >
              {t.exportModal.title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t.exportModal.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.exportModal.close}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <pre className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-[11px] leading-relaxed text-slate-700 dark:text-slate-300 overflow-x-auto whitespace-pre-wrap">
            {summaryText}
          </pre>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={handleDownloadJson}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors cursor-pointer"
            >
              <FileJson className="w-3.5 h-3.5 text-blue-600" />
              <span>{t.exportModal.downloadJson}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>{t.exportModal.downloadCsv}</span>
            </button>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-xs font-semibold text-white dark:text-slate-900 transition-colors cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? t.exportModal.copied : t.exportModal.copySummary}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
