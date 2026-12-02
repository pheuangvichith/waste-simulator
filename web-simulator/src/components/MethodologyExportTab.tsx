import { CheckCircle2, Download, FileCode2, ShieldCheck } from "lucide-react";
import type { SimulationOutput, V2ModelBundle } from "../engine/v2/types.ts";
import type { Lang } from "../i18n/translations.ts";
import { TRANSLATIONS } from "../i18n/translations.ts";

interface MethodologyExportTabProps {
  bundle: V2ModelBundle;
  sim: SimulationOutput;
  lang: Lang;
}

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function MethodologyExportTab({
  bundle,
  sim,
  lang,
}: MethodologyExportTabProps) {
  const t = TRANSLATIONS[lang];

  const handleDownloadJson = () => {
    const payload = {
      model_version: bundle.meta.model_version,
      schema_version: bundle.meta.schema_version,
      git_commit: bundle.meta.git_commit,
      simulation: sim,
    };
    triggerDownload(
      `waste_sim_${sim.city.preset_id}_${sim.scenario_id}.json`,
      JSON.stringify(payload, null, 2),
      "application/json",
    );
  };

  const handleDownloadCsv = () => {
    const headers = Object.keys(sim.trajectory[0]);
    const rows = [
      headers.join(","),
      ...sim.trajectory.map((pt) =>
        headers.map((k) => String((pt as unknown as Record<string, unknown>)[k] ?? "")).join(","),
      ),
    ];
    triggerDownload(
      `waste_sim_${sim.city.preset_id}_${sim.scenario_id}.csv`,
      rows.join("\n") + "\n",
      "text/csv",
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DBEAFE] bg-white p-4 shadow-2xs">
        <div>
          <h2 className="text-sm font-bold text-[#1E3A8A]">{t.exportTitle}</h2>
          <p className="text-xs text-[#475569]">
            Model v{bundle.meta.model_version} · Schema v{bundle.meta.schema_version} · Git{" "}
            <code className="tabular-nums font-semibold">{bundle.meta.git_commit}</code>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#1E40AF] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E3A8A]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.downloadJson}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#DBEAFE] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] hover:bg-[#EFF6FF]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.downloadCsv}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="space-y-2.5 rounded-xl border border-[#DBEAFE] bg-white p-4 shadow-2xs">
          <div className="flex items-center gap-2 font-bold text-[#1E3A8A]">
            <FileCode2 className="h-4 w-4 text-[#1E40AF]" aria-hidden="true" />
            <h3 className="text-sm">IPCC 2019 Vol. 5 Physical Equations</h3>
          </div>
          <ul className="space-y-1.5 text-xs text-[#475569]">
            <li>
              <strong className="text-[#0F172A]">Closed 7 × 9 Mass Balance:</strong> Partitions 7 MSW
              fractions into 9 mutually exclusive fates with strict per-fraction mass conservation.
            </li>
            <li>
              <strong className="text-[#0F172A]">Dual-Cell FOD & Capacity:</strong> Tracks{" "}
              <code>legacy_remaining_capacity_tons</code> (MCF 0.80) vs{" "}
              <code>sanitary_remaining_capacity_tons</code> (MCF 1.00, OX 0.10) separately with configurable closure policy.
            </li>
            <li>
              <strong className="text-[#0F172A]">Piecewise 100-Yr Spin-Up:</strong> Bounds backward growth across{" "}
              <code>u = -24..-1</code>, <code>-54..-25</code>, and <code>&lt;=-55</code>; Eurostat EU history anchored at{" "}
              <code>base_year=2018</code> for zero future leakage.
            </li>
            <li>
              <strong className="text-[#0F172A]">Layer-2 Dispersion:</strong> Apte (2012) & Holzworth (1967) harmonic
              Ventilation Coefficient box model — screening-level concentration increment only.
            </li>
          </ul>
        </section>

        <section className="space-y-2.5 rounded-xl border border-[#DBEAFE] bg-white p-4 shadow-2xs">
          <div className="flex items-center gap-2 font-bold text-[#1E3A8A]">
            <ShieldCheck className="h-4 w-4 text-[#059669]" aria-hidden="true" />
            <h3 className="text-sm">SHA-256 Dataset Provenance</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[#475569]">
                  <th className="py-1.5 pr-2">Dataset File</th>
                  <th className="py-1.5 pl-2">SHA-256 Prefix</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {Object.entries(bundle.meta.dataset_checksums).map(([name, digest]) => (
                  <tr key={name}>
                    <td className="py-1.5 pr-2 font-medium text-[#0F172A]">{name}</td>
                    <td className="tabular-nums py-1.5 pl-2 text-[#059669]">
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>{digest.slice(0, 16)}…</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
