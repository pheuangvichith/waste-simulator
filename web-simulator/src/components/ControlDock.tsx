import { SlidersHorizontal } from "lucide-react";
import type {
  CityProfile,
  LegacyClosurePolicy,
  PolicyScenario,
  SpinUpMode,
} from "../engine/v2/types.ts";
import type { Lang } from "../i18n/translations.ts";
import { TRANSLATIONS } from "../i18n/translations.ts";

export interface PolicyLevers {
  formalCollectionRate: number;
  bioDiversionShare: number;
  wteShare: number;
  openBurnShare: number;
  lfgCapture: number;
  expansionCapMt: number;
  annualGrowthPct: number;
  legacyClosurePolicy: LegacyClosurePolicy;
  spinUpMode: SpinUpMode;
}

interface ControlDockProps {
  cityPresets: Record<string, CityProfile>;
  selectedCityId: string;
  onCityChange: (id: string) => void;
  scenarios: Record<string, PolicyScenario>;
  selectedScenarioId: string;
  onScenarioChange: (id: string) => void;
  levers: PolicyLevers;
  onLeverChange: <K extends keyof PolicyLevers>(key: K, value: PolicyLevers[K]) => void;
  lang: Lang;
}

interface SliderRowProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (val: number) => void;
}

function SliderRow({ id, label, value, min, max, step, unit, onChange }: SliderRowProps) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-xs">
        <label htmlFor={id} className="font-medium text-[#0F172A]">
          {label}
        </label>
        <span className="tabular-nums font-semibold text-[#1E40AF]">
          {value.toFixed(step < 0.5 ? 2 : 0)}
          {unit}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1.5 w-full cursor-pointer accent-[#1E40AF]"
      />
    </div>
  );
}

export function ControlDock({
  cityPresets,
  selectedCityId,
  onCityChange,
  scenarios,
  selectedScenarioId,
  onScenarioChange,
  levers,
  onLeverChange,
  lang,
}: ControlDockProps) {
  const t = TRANSLATIONS[lang];

  const scenarioTag: Record<string, string> = {
    bau_km32_overflow: "Yr 6 Overflow",
    pwmp_sanitary_no_lfg_trap: "+25% MCF Trap",
    pwmp_sanitary_with_lfg: "50% LFG",
    integrated_policy_action: "Recommended",
    integrated_zero_overflow: "0t Overflow",
  };

  return (
    <aside className="space-y-3 rounded-xl border border-[#DBEAFE] bg-white p-4 shadow-2xs lg:sticky lg:top-[116px]">
      <div className="flex items-center gap-2 border-b border-[#F1F5F9] pb-2">
        <SlidersHorizontal className="h-4 w-4 text-[#1E40AF]" aria-hidden="true" />
        <h2 className="text-sm font-bold text-[#1E3A8A]">{t.policyLevers}</h2>
      </div>

      {/* City / Scale Selector */}
      <div className="space-y-1">
        <label htmlFor="city-select" className="block text-xs font-semibold text-[#475569]">
          {t.cityPreset}
        </label>
        <select
          id="city-select"
          value={selectedCityId}
          onChange={(e) => onCityChange(e.target.value)}
          className="w-full cursor-pointer rounded-lg border border-[#DBEAFE] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-medium text-[#0F172A]"
        >
          {Object.entries(cityPresets).map(([id, c]) => (
            <option key={id} value={id}>
              {c.name} ({c.msw_tons_per_day} t/d)
            </option>
          ))}
        </select>
      </div>

      {/* Scenario Pills */}
      <div className="space-y-1.5">
        <div className="text-xs font-semibold text-[#475569]">{t.scenarioPreset}</div>
        <div className="grid grid-cols-1 gap-1.5">
          {Object.entries(scenarios).map(([sk, sc]) => {
            const active = selectedScenarioId === sk;
            return (
              <button
                key={sk}
                type="button"
                onClick={() => onScenarioChange(sk)}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors ${
                  active
                    ? "border-[#1E40AF] bg-[#EFF6FF] font-semibold text-[#1E3A8A]"
                    : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#DBEAFE] hover:bg-[#F8FAFC]"
                }`}
              >
                <span className="truncate">{sc.label}</span>
                <span
                  className={`tabular-nums shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                    sk === "pwmp_sanitary_no_lfg_trap"
                      ? "bg-[#FEF2F2] text-[#DC2626]"
                      : sk === "integrated_zero_overflow"
                        ? "bg-[#ECFDF5] text-[#059669]"
                        : "bg-[#F1F5F9] text-[#475569]"
                  }`}
                >
                  {scenarioTag[sk] ?? ""}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Real-time Sliders */}
      <div className="space-y-2.5 border-t border-[#F1F5F9] pt-2.5">
        <SliderRow
          id="slider-coll"
          label={t.collectionRate}
          value={levers.formalCollectionRate * 100}
          min={20}
          max={100}
          step={1}
          unit="%"
          onChange={(v) => onLeverChange("formalCollectionRate", v / 100)}
        />
        <SliderRow
          id="slider-bio"
          label={t.bioDiversion}
          value={levers.bioDiversionShare * 100}
          min={0}
          max={80}
          step={1}
          unit="%"
          onChange={(v) => onLeverChange("bioDiversionShare", v / 100)}
        />
        <SliderRow
          id="slider-wte"
          label={t.wteShare}
          value={levers.wteShare * 100}
          min={0}
          max={70}
          step={1}
          unit="%"
          onChange={(v) => onLeverChange("wteShare", v / 100)}
        />
        <SliderRow
          id="slider-burn"
          label={t.openBurn}
          value={levers.openBurnShare * 100}
          min={0}
          max={80}
          step={1}
          unit="%"
          onChange={(v) => onLeverChange("openBurnShare", v / 100)}
        />
        <SliderRow
          id="slider-lfg"
          label={t.lfgCapture}
          value={levers.lfgCapture * 100}
          min={0}
          max={85}
          step={1}
          unit="%"
          onChange={(v) => onLeverChange("lfgCapture", v / 100)}
        />
        <SliderRow
          id="slider-cap"
          label={t.expansionCap}
          value={levers.expansionCapMt}
          min={0}
          max={3.5}
          step={0.1}
          unit=" Mt"
          onChange={(v) => onLeverChange("expansionCapMt", v)}
        />
        <SliderRow
          id="slider-growth"
          label={t.annualGrowth}
          value={levers.annualGrowthPct}
          min={0}
          max={6}
          step={0.1}
          unit="%"
          onChange={(v) => onLeverChange("annualGrowthPct", v)}
        />
      </div>

      {/* Physical Governance Toggles */}
      <div className="space-y-2 border-t border-[#F1F5F9] pt-2.5 text-xs">
        <div>
          <div className="mb-1 font-semibold text-[#475569]">{t.legacyClosure}</div>
          <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#DBEAFE] bg-[#F8FAFC] p-0.5">
            {(
              [
                { id: "fill_legacy_first", label: t.fillLegacyFirst },
                { id: "close_on_expansion", label: t.closeOnExpansion },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onLeverChange("legacyClosurePolicy", opt.id)}
                className={`cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                  levers.legacyClosurePolicy === opt.id
                    ? "bg-[#1E40AF] text-white"
                    : "text-[#475569] hover:text-[#1E3A8A]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-1 font-semibold text-[#475569]">{t.spinUpMode}</div>
          <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#DBEAFE] bg-[#F8FAFC] p-0.5">
            {(
              [
                { id: "piecewise", label: t.spinUpPiecewise },
                { id: "constant", label: t.spinUpConstant },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onLeverChange("spinUpMode", opt.id)}
                className={`cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                  levers.spinUpMode === opt.id
                    ? "bg-[#1E40AF] text-white"
                    : "text-[#475569] hover:text-[#1E3A8A]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
}
