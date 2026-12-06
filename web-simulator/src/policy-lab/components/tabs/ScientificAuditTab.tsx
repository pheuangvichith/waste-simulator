import { CheckCircle2, ChevronDown, Database, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import type { ModelArtifacts } from '../../engine/types';
import type { Translations } from '../../i18n/translations';
import { cn } from '../../lib/cn';

interface ScientificAuditTabProps {
  t: Translations;
  artifacts: ModelArtifacts;
}

export function ScientificAuditTab({ t, artifacts }: ScientificAuditTabProps) {
  const [openAuditId, setOpenAuditId] = useState<string | null>(
    artifacts.performance.audits[0]?.id ?? null
  );

  const { v220, v17Legacy, provenance, audits } = artifacts.performance;

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
          {t.auditTab.title}
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          {t.auditTab.subtitle}
        </p>
      </div>

      {/* Model Performance Comparison */}
      <div className="space-y-2.5">
        <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          {t.auditTab.perfHeading}
        </h4>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* v2.2.0 Zero-Fit IPCC Physics */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                {t.auditTab.v220CardTitle}
              </span>
              <span className="text-xs font-mono text-emerald-700 dark:text-emerald-400 font-semibold">
                Zero-Fit Physics
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">R² (log1p)</div>
                <div className="font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-slate-50">
                  {v220.r2Log1p.toFixed(4)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Pearson r</div>
                <div className="font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-slate-50">
                  {v220.pearsonR.toFixed(3)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Global MedAPE</div>
                <div className="font-mono tabular-nums text-lg font-bold text-amber-700 dark:text-amber-400">
                  {v220.medApePct.toFixed(2)}%
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Laos Ratio</div>
                <div className="font-mono tabular-nums text-lg font-bold text-emerald-700 dark:text-emerald-400">
                  {v220.laosRatio.toFixed(3)}x
                </div>
              </div>
            </div>
          </div>

          {/* v1.7 Legacy Ridge */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                {t.auditTab.v17CardTitle}
              </span>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                Empirical Baseline
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">5-Fold Ridge CV R²</div>
                <div className="font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-slate-50">
                  {v17Legacy.ridgeCvR2Mean.toFixed(4)}{' '}
                  <span className="text-xs font-normal text-slate-500">
                    ± {v17Legacy.ridgeCvR2Std.toFixed(4)}
                  </span>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Key Limitation</div>
                <div className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
                  Cannot resolve anaerobic MCF Trap or First-Order Decay methane lag.
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Data Provenance & 4.D Wastewater Exclusion */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
            {t.auditTab.provenanceHeading}
          </h4>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 py-2 border-y border-slate-100 dark:border-slate-800">
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Country Screening Funnel</div>
            <div className="font-mono tabular-nums text-base font-bold text-slate-900 dark:text-slate-50">
              {provenance.rawCountries} → {provenance.filteredCountries} economies
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Excluded IPCC Category</div>
            <div className="text-sm font-semibold text-red-700 dark:text-red-400">
              {provenance.excludedCategory}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Laos 4.D Share ({provenance.referenceYear})
            </div>
            <div className="font-mono tabular-nums text-base font-bold text-slate-900 dark:text-slate-50">
              {provenance.laosWastewaterSharePct.toFixed(2)}% of total 4.x GHG
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          {t.auditTab.provenanceBody}
        </p>
      </div>

      {/* Statistical Audits Accordions */}
      <div className="space-y-2.5">
        <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          {t.auditTab.auditsHeading}
        </h4>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
          {audits.map((audit) => {
            const isOpen = openAuditId === audit.id;
            return (
              <div key={audit.id}>
                <button
                  type="button"
                  onClick={() => setOpenAuditId(isOpen ? null : audit.id)}
                  aria-expanded={isOpen}
                  className="w-full px-4 py-3 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {audit.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono tabular-nums text-xs font-semibold text-blue-700 dark:text-blue-400">
                      {audit.metric}
                    </span>
                    <ChevronDown
                      className={cn(
                        'w-4 h-4 text-slate-400 transition-transform duration-150',
                        isOpen && 'rotate-180'
                      )}
                    />
                  </div>
                </button>
                {isOpen && (
                  <div className="px-4 pb-4 pt-1 bg-slate-50/60 dark:bg-slate-800/25 space-y-1.5 text-xs leading-relaxed">
                    <p className="font-medium text-slate-800 dark:text-slate-200">{audit.summary}</p>
                    <p className="text-slate-600 dark:text-slate-400">{audit.detail}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Artifact Integrity Footer */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{t.auditTab.artifactIntegrity}</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
          <div>
            <span className="text-slate-400 dark:text-slate-500">Artifact Version: </span>
            <span className="text-slate-800 dark:text-slate-200">{artifacts.modelVersion}</span>
          </div>
          <div>
            <span className="text-slate-400 dark:text-slate-500">Git Commit: </span>
            <span className="text-slate-800 dark:text-slate-200">{artifacts.gitCommit}</span>
          </div>
          <div>
            <span className="text-slate-400 dark:text-slate-500">Generated: </span>
            <span className="text-slate-800 dark:text-slate-200">{artifacts.generatedAt}</span>
          </div>
        </div>
        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 break-all pt-1 border-t border-slate-200/70 dark:border-slate-800">
          <span className="text-slate-400 dark:text-slate-500">SHA-256: </span>
          {artifacts.sha256}
        </div>
      </div>
    </div>
  );
}
