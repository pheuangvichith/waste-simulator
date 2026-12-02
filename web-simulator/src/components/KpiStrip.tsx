import { AlertTriangle, CheckCircle2, Flame, ShieldAlert } from "lucide-react";
import type { SimulationOutput } from "../engine/v2/types.ts";
import type { Lang } from "../i18n/translations.ts";
import { TRANSLATIONS } from "../i18n/translations.ts";

interface KpiStripProps {
  sim: SimulationOutput;
  bauBaseline: SimulationOutput;
  lang: Lang;
}

export function KpiStrip({ sim, bauBaseline, lang }: KpiStripProps) {
  const t = TRANSLATIONS[lang];
  const yr15 = sim.trajectory[sim.trajectory.length - 1];
  const bauYr15 = bauBaseline.trajectory[bauBaseline.trajectory.length - 1];

  const ghgDeltaPct =
    bauYr15.ghg_density_t_km2_yr > 0
      ? ((yr15.ghg_density_t_km2_yr - bauYr15.ghg_density_t_km2_yr) /
          bauYr15.ghg_density_t_km2_yr) *
        100.0
      : 0;

  const avoidedCum = bauBaseline.cumulative_ghg_t_co2e - sim.cumulative_ghg_t_co2e;
  const recBioPct =
    yr15.msw_generated_tons_yr > 0
      ? ((yr15.recycled_tons_yr + yr15.compost_ad_tons_yr) / yr15.msw_generated_tons_yr) * 100.0
      : 0;

  const hasOverflow = sim.first_overflow_year !== null;

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {/* KPI 1: Overflow Year */}
      <div
        className={`rounded-xl border bg-white p-3.5 shadow-2xs ${
          hasOverflow ? "border-[#FECACA]" : "border-[#A7F3D0]"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
            {t.kpiOverflow}
          </span>
          {hasOverflow ? (
            <ShieldAlert className="h-4 w-4 text-[#DC2626]" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-[#059669]" aria-hidden="true" />
          )}
        </div>
        <div
          className={`tabular-nums mt-1.5 text-2xl font-bold ${
            hasOverflow ? "text-[#DC2626]" : "text-[#059669]"
          }`}
        >
          {hasOverflow ? `Year ${sim.first_overflow_year}` : t.noOverflow15y}
        </div>
        <div className="tabular-nums mt-1 text-xs text-[#475569]">
          Cum Overflow:{" "}
          <span className="font-semibold text-[#0F172A]">
            {sim.cumulative_overflow_tons.toLocaleString()} t
          </span>
        </div>
      </div>

      {/* KPI 2: Yr15 GHG Density */}
      <div className="rounded-xl border border-[#DBEAFE] bg-white p-3.5 shadow-2xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
            {t.kpiYr15Ghg}
          </span>
          <span
            className={`tabular-nums rounded-full px-2 py-0.5 text-[11px] font-semibold ${
              ghgDeltaPct <= -1
                ? "bg-[#ECFDF5] text-[#059669]"
                : ghgDeltaPct >= 1
                  ? "bg-[#FEF2F2] text-[#DC2626]"
                  : "bg-[#F1F5F9] text-[#475569]"
            }`}
          >
            {ghgDeltaPct >= 0 ? `+${ghgDeltaPct.toFixed(1)}%` : `${ghgDeltaPct.toFixed(1)}%`} vs BAU
          </span>
        </div>
        <div className="tabular-nums mt-1.5 text-2xl font-bold text-[#1E40AF]">
          {yr15.ghg_density_t_km2_yr.toFixed(2)}{" "}
          <span className="text-xs font-medium text-[#475569]">t CO₂e/km²/yr</span>
        </div>
        <div className="tabular-nums mt-1 text-xs text-[#475569]">
          MCF active: <span className="font-semibold text-[#0F172A]">{yr15.landfill_mcf_active.toFixed(2)}</span>
          {" · "}LFG San:{" "}
          <span className="font-semibold text-[#0F172A]">{Math.round(yr15.lfg_capture_sanitary * 100)}%</span>
        </div>
      </div>

      {/* KPI 3: Dry-Season Peak PM2.5 Box ΔC */}
      <div className="rounded-xl border border-[#FDE68A] bg-white p-3.5 shadow-2xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
            {t.kpiDryPeak}
          </span>
          <Flame className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
        </div>
        <div className="tabular-nums mt-1.5 text-2xl font-bold text-[#D97706]">
          {yr15.pm25_box_dry_peak_delta_c_ug_m3.toFixed(2)}{" "}
          <span className="text-xs font-medium text-[#475569]">µg/m³</span>
        </div>
        <div className="mt-1 flex items-center gap-1 text-[11px] text-[#475569]">
          <AlertTriangle className="h-3 w-3 shrink-0 text-[#D97706]" aria-hidden="true" />
          <span className="truncate">{t.screeningBanner}</span>
        </div>
      </div>

      {/* KPI 4: 15-Yr Avoided GHG */}
      <div className="rounded-xl border border-[#DBEAFE] bg-white p-3.5 shadow-2xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
            {t.kpiAvoided}
          </span>
          <span className="tabular-nums rounded-full bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-semibold text-[#1E40AF]">
            Rec+Bio {recBioPct.toFixed(1)}%
          </span>
        </div>
        <div
          className={`tabular-nums mt-1.5 text-2xl font-bold ${
            avoidedCum >= 0 ? "text-[#059669]" : "text-[#DC2626]"
          }`}
        >
          {avoidedCum >= 0 ? "+" : ""}
          {Math.round(avoidedCum).toLocaleString()}{" "}
          <span className="text-xs font-medium text-[#475569]">t CO₂e</span>
        </div>
        <div className="tabular-nums mt-1 text-xs text-[#475569]">
          15y Cum (t=1..15):{" "}
          <span className="font-semibold text-[#0F172A]">
            {Math.round(sim.cumulative_ghg_t_co2e).toLocaleString()} t
          </span>
        </div>
      </div>
    </div>
  );
}
