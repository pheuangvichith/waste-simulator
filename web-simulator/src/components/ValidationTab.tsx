import { useState } from "react";
import { AlertCircle, CheckCircle2, Layers } from "lucide-react";
import type { V2ModelBundle } from "../engine/v2/types.ts";
import type { Lang } from "../i18n/translations.ts";
import { TRANSLATIONS } from "../i18n/translations.ts";
import { GlobalScatter126Chart, type SubsetMode } from "./charts/GlobalScatter126Chart.tsx";
import { TornadoPrccChart } from "./charts/TornadoPrccChart.tsx";

interface ValidationTabProps {
  bundle: V2ModelBundle;
  selectedScenarioId: string;
  lang: Lang;
}

export function ValidationTab({ bundle, selectedScenarioId, lang }: ValidationTabProps) {
  const t = TRANSLATIONS[lang];
  const [subsetMode, setSubsetMode] = useState<SubsetMode>("all126");
  const [selectedIso3, setSelectedIso3] = useState<string>("LAO");
  const [sensMode, setSensMode] = useState<"tornado" | "prcc">("tornado");
  const [sensTarget, setSensTarget] = useState<"ghg" | "pm25">("ghg");

  const val = bundle.validation_126;
  const sum = val.summary;
  const tri = bundle.triangulation_lao;
  const scData =
    bundle.precomputed_vientiane[selectedScenarioId] ??
    bundle.precomputed_vientiane.integrated_policy_action;

  const activeMetrics =
    subsetMode === "all126"
      ? {
          n: sum.n_countries,
          r2: sum.zero_fit_r2_log1p,
          r: sum.zero_fit_pearson_r_log1p,
          medApe: sum.zero_fit_median_ape_pct,
          ratio: sum.zero_fit_median_pred_over_actual_ratio,
        }
      : subsetMode === "prov115"
        ? {
            n: sum.input_provenance_subset.n_countries,
            r2: sum.input_provenance_subset.zero_fit_r2_log1p,
            r: sum.input_provenance_subset.zero_fit_pearson_r_log1p,
            medApe: sum.input_provenance_subset.zero_fit_median_ape_pct,
            ratio: sum.input_provenance_subset.zero_fit_median_pred_over_actual_ratio,
          }
        : {
            n: sum.qc_clean_subset.n_countries,
            r2: sum.qc_clean_subset.zero_fit_r2_log1p,
            r: sum.qc_clean_subset.zero_fit_pearson_r_log1p,
            medApe: sum.qc_clean_subset.zero_fit_median_ape_pct,
            ratio: sum.qc_clean_subset.zero_fit_median_pred_over_actual_ratio,
          };

  const selectedCountry =
    val.countries.find((c) => c.iso3 === selectedIso3) ?? sum.laos_check;

  return (
    <div className="space-y-4">
      {/* Governance Banner */}
      <div className="flex items-start gap-2 rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] px-4 py-2.5 text-xs text-[#1E3A8A]">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1E40AF]" aria-hidden="true" />
        <div>
          <strong>Scientific Governance ({sum.spin_up_mode} spin-up, Eurostat ≤2018):</strong>{" "}
          {t.valPrimaryNote}
        </div>
      </div>

      {/* Main 126 Scatter + Metrics */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section className="rounded-xl border border-[#DBEAFE] bg-white p-4 shadow-2xs">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#1E3A8A]">{t.valTitle}</h2>
            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: "all126", label: t.subsetAll126 },
                  { id: "prov115", label: t.subsetProv115 },
                  { id: "qc119", label: t.subsetQc119 },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSubsetMode(m.id)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                    subsetMode === m.id
                      ? "bg-[#1E40AF] text-white"
                      : "bg-[#F8FAFC] text-[#475569] hover:bg-[#EFF6FF]"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
              <div className="text-[11px] font-medium text-[#475569]">R² (log1p)</div>
              <div className="tabular-nums text-lg font-bold text-[#1E40AF]">
                {activeMetrics.r2.toFixed(4)}
              </div>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
              <div className="text-[11px] font-medium text-[#475569]">Pearson r</div>
              <div className="tabular-nums text-lg font-bold text-[#0F172A]">
                {activeMetrics.r.toFixed(4)}
              </div>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
              <div className="text-[11px] font-medium text-[#475569]">Median APE</div>
              <div className="tabular-nums text-lg font-bold text-[#D97706]">
                {activeMetrics.medApe.toFixed(2)}%
              </div>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
              <div className="text-[11px] font-medium text-[#475569]">Med Pred/Actual</div>
              <div className="tabular-nums text-lg font-bold text-[#059669]">
                {activeMetrics.ratio.toFixed(3)}x
              </div>
            </div>
          </div>

          <GlobalScatter126Chart
            countries={val.countries}
            subsetMode={subsetMode}
            selectedIso3={selectedIso3}
            onSelectCountry={setSelectedIso3}
          />

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs">
            <div>
              <strong>Selected Country: {selectedCountry.iso3}</strong> ({selectedCountry.income_id} ·{" "}
              {selectedCountry.ipcc_zone})
            </div>
            <div className="tabular-nums">
              EDGAR: <strong>{selectedCountry.actual}</strong> · Pred:{" "}
              <strong>{selectedCountry.predicted}</strong> · Ratio:{" "}
              <strong className="text-[#059669]">{selectedCountry.ratio}x</strong>
            </div>
          </div>
        </section>

        {/* Right Column: A/B Sensitivity + 3-Way Laos Triangulation */}
        <div className="space-y-4">
          <section className="rounded-xl border border-[#DBEAFE] bg-white p-4 shadow-2xs">
            <h3 className="mb-2.5 text-sm font-bold text-[#1E3A8A]">{t.triangulationTitle}</h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                <div className="text-[11px] text-[#475569]">JRC EDGAR AR5</div>
                <div className="tabular-nums text-base font-bold text-[#0F172A]">
                  {tri.edgar_ar5_national_t_km2_yr.toFixed(4)}
                </div>
                <div className="tabular-nums text-[11px] text-[#475569]">
                  {tri.edgar_ar5_national_total_t_co2e_yr.toLocaleString()} t/yr
                </div>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                <div className="text-[11px] text-[#475569]">Climate TRACE v6</div>
                <div className="tabular-nums text-base font-bold text-[#D97706]">
                  {tri.climatetrace_v6_national_t_km2_yr.toFixed(4)}
                </div>
                <div className="tabular-nums text-[11px] text-[#475569]">
                  {tri.n_dumpsite_assets} dumpsites
                </div>
              </div>
              <div className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] p-2.5">
                <div className="text-[11px] text-[#059669]">v2.1.0 Zero-Fit Physics</div>
                <div className="tabular-nums text-base font-bold text-[#059669]">
                  {tri.v2_zero_fit_physics_national_t_km2_yr.toFixed(4)}
                </div>
                <div className="tabular-nums text-[11px] text-[#059669]">
                  {sum.laos_check.ratio.toFixed(3)}x vs EDGAR
                </div>
              </div>
            </div>
            <div className="mt-2.5 text-xs text-[#475569]">
              Vientiane Prefecture Field 2024 vs WB 2015 Legacy:{" "}
              <strong className="tabular-nums text-[#1E3A8A]">
                {tri.vientiane_field_vs_wb2015_ratio}x
              </strong>{" "}
              ({tri.vientiane_prefecture_field_2024_yr0_t_co2e_yr.toLocaleString()} vs{" "}
              {tri.vientiane_wb2015_legacy_yr0_t_co2e_yr.toLocaleString()} t CO₂e/yr)
            </div>
          </section>

          <section className="rounded-xl border border-[#DBEAFE] bg-white p-4 shadow-2xs">
            <div className="mb-2 flex items-center gap-1.5">
              <Layers className="h-4 w-4 text-[#1E40AF]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#1E3A8A]">Audit Sensitivity Matrix</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[#475569]">
                    <th className="py-1.5 pr-2">Comparison / Subset</th>
                    <th className="py-1.5 px-2 text-right">N</th>
                    <th className="py-1.5 px-2 text-right">R²</th>
                    <th className="py-1.5 pl-2 text-right">MedAPE</th>
                  </tr>
                </thead>
                <tbody className="tabular-nums divide-y divide-[#F1F5F9]">
                  <tr>
                    <td className="py-1.5 pr-2 font-sans font-semibold text-[#1E3A8A]">
                      NASA POWER + Piecewise (Primary)
                    </td>
                    <td className="py-1.5 px-2 text-right">{sum.n_countries}</td>
                    <td className="py-1.5 px-2 text-right">{sum.zero_fit_r2_log1p.toFixed(4)}</td>
                    <td className="py-1.5 pl-2 text-right">{sum.zero_fit_median_ape_pct.toFixed(2)}%</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 pr-2 font-sans text-[#475569]">Latitude Climate Proxy</td>
                    <td className="py-1.5 px-2 text-right">{sum.n_countries}</td>
                    <td className="py-1.5 px-2 text-right">{val.climate_ab.proxy_r2_log1p.toFixed(4)}</td>
                    <td className="py-1.5 pl-2 text-right">{val.climate_ab.proxy_median_ape_pct.toFixed(2)}%</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 pr-2 font-sans text-[#475569]">Constant 100-Yr Spin-Up</td>
                    <td className="py-1.5 px-2 text-right">{sum.n_countries}</td>
                    <td className="py-1.5 px-2 text-right">{val.spinup_ab.constant_r2_log1p.toFixed(4)}</td>
                    <td className="py-1.5 pl-2 text-right">{val.spinup_ab.constant_median_ape_pct.toFixed(2)}%</td>
                  </tr>
                  {Object.entries(sum.leave_one_flag_group_out).map(([flag, row]) => (
                    <tr key={flag}>
                      <td className="py-1.5 pr-2 font-sans text-[#475569]">Excl. {flag}</td>
                      <td className="py-1.5 px-2 text-right">{row.n_countries}</td>
                      <td className="py-1.5 px-2 text-right">{row.zero_fit_r2_log1p.toFixed(4)}</td>
                      <td className="py-1.5 pl-2 text-right">{row.zero_fit_median_ape_pct.toFixed(2)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-2 flex items-center gap-1 text-[11px] text-[#475569]">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#1E40AF]" aria-hidden="true" />
              <span>
                NASA POWER reclassified {val.climate_ab.n_zone_reclassified} countries across IPCC climate zones.
              </span>
            </div>
          </section>
        </div>
      </div>

      {/* OAT Tornado + PRCC Chart */}
      <section className="rounded-xl border border-[#DBEAFE] bg-white p-4 shadow-2xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#1E3A8A]">{t.sensitivityTitle}</h3>
            <p className="text-xs text-[#475569]">Scenario: {scData.label}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="inline-flex rounded-lg border border-[#DBEAFE] bg-[#F8FAFC] p-0.5 text-xs">
              {(["tornado", "prcc"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setSensMode(m)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold uppercase ${
                    sensMode === m ? "bg-[#1E40AF] text-white" : "text-[#475569]"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="inline-flex rounded-lg border border-[#DBEAFE] bg-[#F8FAFC] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setSensTarget("ghg")}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold ${
                  sensTarget === "ghg" ? "bg-[#1E40AF] text-white" : "text-[#475569]"
                }`}
              >
                Yr15 GHG
              </button>
              <button
                type="button"
                onClick={() => setSensTarget("pm25")}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold ${
                  sensTarget === "pm25" ? "bg-[#D97706] text-white" : "text-[#475569]"
                }`}
              >
                DryPeak PM2.5
              </button>
            </div>
          </div>
        </div>
        <TornadoPrccChart
          mode={sensMode}
          targetMetric={sensTarget}
          tornadoRows={
            sensTarget === "ghg"
              ? scData.sensitivity_oat_tornado.ghg_tornado
              : scData.sensitivity_oat_tornado.pm25_dry_peak_tornado
          }
          prccRows={
            sensTarget === "ghg"
              ? scData.sensitivity_rank_prcc.yr15_ghg_density_drivers
              : scData.sensitivity_rank_prcc.yr15_pm25_dry_peak_drivers
          }
        />
      </section>
    </div>
  );
}
