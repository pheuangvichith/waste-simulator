import { CheckCircle2, Info } from "lucide-react";
import type {
  CityProfile,
  PolicyScenario,
  PrecomputedScenarioData,
  SimulationOutput,
} from "../engine/v2/types.ts";
import type { Lang } from "../i18n/translations.ts";
import { TRANSLATIONS } from "../i18n/translations.ts";
import { ControlDock, type PolicyLevers } from "./ControlDock.tsx";
import { KpiStrip } from "./KpiStrip.tsx";
import { GhgTrajectoryChart } from "./charts/GhgTrajectoryChart.tsx";
import { MassBalanceChart } from "./charts/MassBalanceChart.tsx";
import { Pm25DispersionChart } from "./charts/Pm25DispersionChart.tsx";

interface PolicySimulatorTabProps {
  cityPresets: Record<string, CityProfile>;
  selectedCityId: string;
  onCityChange: (id: string) => void;
  scenarios: Record<string, PolicyScenario>;
  selectedScenarioId: string;
  onScenarioChange: (id: string) => void;
  levers: PolicyLevers;
  onLeverChange: <K extends keyof PolicyLevers>(key: K, value: PolicyLevers[K]) => void;
  sim: SimulationOutput;
  bauBaseline: SimulationOutput;
  precomputed?: PrecomputedScenarioData;
  isModifiedFromPreset: boolean;
  lang: Lang;
}

export function PolicySimulatorTab({
  cityPresets,
  selectedCityId,
  onCityChange,
  scenarios,
  selectedScenarioId,
  onScenarioChange,
  levers,
  onLeverChange,
  sim,
  bauBaseline,
  precomputed,
  isModifiedFromPreset,
  lang,
}: PolicySimulatorTabProps) {
  const t = TRANSLATIONS[lang];
  const activeCity = cityPresets[selectedCityId];
  const yr15 = sim.trajectory[sim.trajectory.length - 1];
  const massSumPct =
    yr15.msw_generated_tons_yr > 0
      ? ((yr15.recycled_tons_yr +
          yr15.compost_ad_tons_yr +
          yr15.animal_feed_tons_yr +
          yr15.wte_tons_yr +
          yr15.landfilled_tons_yr +
          yr15.open_burned_tons_yr +
          yr15.open_dumped_tons_yr +
          yr15.aerobic_scattered_tons_yr) /
          yr15.msw_generated_tons_yr) *
        100.0
      : 100.0;

  const showFan =
    !isModifiedFromPreset &&
    selectedCityId === "vientiane_prefecture_field_2024" &&
    sim.gwp_profile === "AR5" &&
    levers.spinUpMode === "piecewise" &&
    precomputed !== undefined;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[310px_minmax(0,1fr)]">
      <ControlDock
        cityPresets={cityPresets}
        selectedCityId={selectedCityId}
        onCityChange={onCityChange}
        scenarios={scenarios}
        selectedScenarioId={selectedScenarioId}
        onScenarioChange={onScenarioChange}
        levers={levers}
        onLeverChange={onLeverChange}
        lang={lang}
      />

      <div className="min-w-0 space-y-4">
        {/* Context Metadata Banner */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DBEAFE] bg-white px-4 py-2.5 text-xs shadow-2xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-semibold text-[#1E3A8A]">{activeCity.name}</span>
            <span className="tabular-nums text-[#475569]">
              Area: <strong className="text-[#0F172A]">{activeCity.area_km2} km²</strong> · Pop:{" "}
              <strong className="text-[#0F172A]">{activeCity.population.toLocaleString()}</strong> · MSW:{" "}
              <strong className="text-[#0F172A]">{activeCity.msw_tons_per_day} t/d</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            {!activeCity.landfill_inside_boundary && (
              <span className="rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-semibold text-[#D97706]">
                Scope 3 Landfill Export ({sim.cumulative_scope3_ghg_t_co2e.toLocaleString()} t)
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-semibold text-[#059669]">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              <span>Mass {massSumPct.toFixed(1)}%</span>
            </span>
          </div>
        </div>

        <KpiStrip sim={sim} bauBaseline={bauBaseline} lang={lang} />

        {/* Main Trajectory Chart */}
        <section className="rounded-xl border border-[#DBEAFE] bg-white p-4 shadow-2xs">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#1E3A8A]">{t.ghgChartTitle}</h3>
            {showFan && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-medium text-[#1E40AF]">
                <Info className="h-3 w-3" aria-hidden="true" />
                <span>Includes {precomputed.stochastic.n_paths}-path MC P05–P95 Band</span>
              </span>
            )}
          </div>
          <GhgTrajectoryChart
            sim={sim}
            bauBaseline={bauBaseline}
            p05Band={showFan ? precomputed.stochastic.annual_ghg_density_p05 : undefined}
            p95Band={showFan ? precomputed.stochastic.annual_ghg_density_p95 : undefined}
          />
        </section>

        {/* Secondary Charts Row */}
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <section className="rounded-xl border border-[#DBEAFE] bg-white p-4 shadow-2xs">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#1E3A8A]">{t.pm25ChartTitle}</h3>
              <span className="tabular-nums rounded bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-semibold text-[#D97706]">
                VC_dry ={" "}
                {(
                  activeCity.climate.dry_season_vc_harmonic_m2_s ??
                  activeCity.climate.vc_harmonic_m2_s * 0.6
                ).toFixed(0)}{" "}
                m²/s
              </span>
            </div>
            <Pm25DispersionChart sim={sim} />
          </section>

          <section className="rounded-xl border border-[#DBEAFE] bg-white p-4 shadow-2xs">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#1E3A8A]">{t.massChartTitle}</h3>
            </div>
            <MassBalanceChart sim={sim} />
          </section>
        </div>
      </div>
    </div>
  );
}
