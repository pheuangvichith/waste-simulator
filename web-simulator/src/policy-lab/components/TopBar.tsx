import { Download, Maximize2, Minimize2, Moon, Sun, AlertTriangle } from 'lucide-react';
import { useSimulation } from '../../context/SimulationContext';
import { describePolicyLabScope } from '../../simulation/boundary';
import type {
  CalibrationId,
  ModelVersion,
  SpatialScopeId,
} from '../engine/types';
import type { Translations } from '../i18n/translations';
import { cn } from '../lib/cn';

interface TopBarProps {
  t: Translations;
  modelVersion: ModelVersion;
  onModelVersionChange: (v: ModelVersion) => void;
  calibration: CalibrationId;
  onCalibrationChange: (c: CalibrationId) => void;
  spatialScope: SpatialScopeId;
  onSpatialScopeChange: (s: SpatialScopeId) => void;
  exceedsP95: boolean;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  presentationMode: boolean;
  onTogglePresentationMode: () => void;
  onOpenExport: () => void;
}

export function TopBar({
  t,
  modelVersion,
  onModelVersionChange,
  calibration,
  onCalibrationChange,
  spatialScope,
  onSpatialScopeChange,
  exceedsP95,
  darkMode,
  onToggleDarkMode,
  presentationMode,
  onTogglePresentationMode,
  onOpenExport,
}: TopBarProps) {
  const { lang } = useSimulation();
  const calibrationLabel = calibration === 'field_2024' ? 'Field 2024' : 'WB 2015';
  const scopePillText = describePolicyLabScope(spatialScope, lang);

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm">
        <div className="max-w-[1600px] mx-auto px-3 sm:px-4 lg:px-6 py-2 min-h-14 lg:min-h-16 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          {/* Left: Brand Wordmark + Model Version Switch */}
          <div className="flex items-center gap-2 min-w-0 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 flex items-center justify-center font-mono text-[11px] sm:text-xs font-bold shrink-0">
                VT
              </div>
              <div className="min-w-0">
                <h1 className="text-xs sm:text-sm font-bold tracking-tight text-slate-900 dark:text-slate-50 truncate max-w-[116px] sm:max-w-[200px] 2xl:max-w-none">
                  {t.appTitle}
                </h1>
                <div className="hidden xl:flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-300">
                  <span>{t.sicTag}</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                onModelVersionChange(modelVersion === 'v2.2.0' ? 'v1.7' : 'v2.2.0')
              }
              aria-label="Toggle model physics version"
              title="Switch between v2.2.0 IPCC Physics and v1.7 Ridge Benchmark"
              className={cn(
                'hidden xl:inline-flex items-center px-2 py-1 rounded-md border text-[11px] font-mono font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                modelVersion === 'v2.2.0'
                  ? 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                  : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
              )}
            >
              {modelVersion === 'v2.2.0' ? t.modelV220 : t.modelV17}
            </button>
          </div>

          {/* Center: Calibration & Spatial Scope Segmented Controls (Desktop >= xl) */}
          {presentationMode ? (
            <div
              aria-label="Active spatial scope and calibration"
              className="order-last xl:order-none inline-flex min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300"
            >
              <span className="min-w-0 wrap-break-word">{scopePillText}</span>
              <span className="inline-flex items-center gap-2 font-mono whitespace-nowrap">
                <span aria-hidden="true">·</span>
                {calibrationLabel}
              </span>
            </div>
          ) : (
            <div className="hidden xl:flex max-w-full shrink-0 flex-wrap items-center gap-2">
              {/* Calibration Segmented Switch */}
              <div
                role="group"
                aria-label="Baseline calibration dataset"
                className="flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700"
              >
                <button
                  type="button"
                  onClick={() => onCalibrationChange('field_2024')}
                  aria-pressed={calibration === 'field_2024'}
                  className={cn(
                    'px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                    calibration === 'field_2024'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-200'
                  )}
                >
                  {t.calField2024}
                </button>
                <button
                  type="button"
                  onClick={() => onCalibrationChange('wb_2015')}
                  aria-pressed={calibration === 'wb_2015'}
                  className={cn(
                    'px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                    calibration === 'wb_2015'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-200'
                  )}
                >
                  {t.calWb2015}
                </button>
              </div>

              {/* Spatial Scope Segmented Switch */}
              <div
                role="group"
                aria-label="Spatial analysis scope"
                className="flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700"
              >
                <button
                  type="button"
                  onClick={() => onSpatialScopeChange('prefecture')}
                  aria-pressed={spatialScope === 'prefecture'}
                  className={cn(
                    'px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                    spatialScope === 'prefecture'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-200'
                  )}
                >
                  {t.scopePrefecture}
                </button>
                <button
                  type="button"
                  onClick={() => onSpatialScopeChange('urban_core')}
                  aria-pressed={spatialScope === 'urban_core'}
                  className={cn(
                    'px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                    spatialScope === 'urban_core'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-200'
                  )}
                >
                  {t.scopeUrbanCore}
                </button>
              </div>
            </div>
          )}

          {/* Right: Utility Controls (Dark Mode, Presentation Mode, Export) */}
          <div className="ml-auto flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              title={darkMode ? t.lightMode : t.darkMode}
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer shrink-0"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={onTogglePresentationMode}
              aria-label={presentationMode ? t.exitPresentation : t.presentationMode}
              aria-pressed={presentationMode}
              title="Shortcut: P"
              className={cn(
                'inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                presentationMode
                  ? 'border-blue-600 bg-blue-600 text-white hover:bg-blue-700'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
              )}
            >
              {presentationMode ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">{presentationMode ? t.exitPresentation : t.presentationMode}</span>
            </button>

            <button
              type="button"
              onClick={onOpenExport}
              aria-label={t.exportReport}
              className="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.exportReport}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Non-sticky Secondary Context Strip for Tablet/Mobile (< xl) so sticky header stays <= 10% viewport */}
      {!presentationMode && (
        <div className="xl:hidden border-b border-slate-200 dark:border-slate-800 px-3 sm:px-4 py-2 flex items-center gap-2 overflow-x-auto bg-white dark:bg-slate-900">
          <div className="flex items-center p-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] shrink-0">
            <button
              type="button"
              onClick={() => onCalibrationChange('field_2024')}
              className={cn(
                'px-2 py-0.5 rounded font-medium whitespace-nowrap cursor-pointer',
                calibration === 'field_2024'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              )}
            >
              Field 2024
            </button>
            <button
              type="button"
              onClick={() => onCalibrationChange('wb_2015')}
              className={cn(
                'px-2 py-0.5 rounded font-medium whitespace-nowrap cursor-pointer',
                calibration === 'wb_2015'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              )}
            >
              WB 2015
            </button>
          </div>
          <div className="flex items-center p-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] shrink-0">
            <button
              type="button"
              onClick={() => onSpatialScopeChange('prefecture')}
              className={cn(
                'px-2 py-0.5 rounded font-medium whitespace-nowrap cursor-pointer',
                spatialScope === 'prefecture'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              )}
            >
              3,920 km²
            </button>
            <button
              type="button"
              onClick={() => onSpatialScopeChange('urban_core')}
              className={cn(
                'px-2 py-0.5 rounded font-medium whitespace-nowrap cursor-pointer',
                spatialScope === 'urban_core'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              )}
            >
              Urban 348 km²
            </button>
          </div>
          <button
            type="button"
            onClick={() =>
              onModelVersionChange(modelVersion === 'v2.2.0' ? 'v1.7' : 'v2.2.0')
            }
            className="ml-auto px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 font-mono text-[11px] text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {modelVersion}
          </button>
        </div>
      )}

      {/* Extrapolation Warning Banner when Urban Core exceeds Training P95 */}
      {spatialScope === 'urban_core' && exceedsP95 && (
        <div
          role="status"
          className="border-b border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/50 px-3 sm:px-4 lg:px-6 py-1.5"
        >
          <div className="max-w-[1600px] mx-auto flex items-center gap-2 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="font-semibold whitespace-nowrap">{t.extrapolationBadge}:</span>
            <span className="text-amber-800 dark:text-amber-300 truncate sm:whitespace-normal">
              {t.extrapolationBanner}
            </span>
          </div>
        </div>
      )}
    </>
  );
}
