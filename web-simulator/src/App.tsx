import { useMemo, useState } from "react";
import rawBundle from "./data/v2_model_bundle.json";
import { WasteDynamicModel } from "./engine/v2/dynamics.ts";
import type {
  CityProfile,
  GwpProfile,
  PolicyScenario,
  V2ModelBundle,
} from "./engine/v2/types.ts";
import type { Lang } from "./i18n/translations.ts";
import { LayoutHeader, type TabId } from "./components/LayoutHeader.tsx";
import type { PolicyLevers } from "./components/ControlDock.tsx";
import { PolicySimulatorTab } from "./components/PolicySimulatorTab.tsx";
import { ValidationTab } from "./components/ValidationTab.tsx";
import { GlobalMapTab } from "./components/GlobalMapTab.tsx";
import { MethodologyExportTab } from "./components/MethodologyExportTab.tsx";

const bundle = rawBundle as unknown as V2ModelBundle;

function leversFromPreset(city: CityProfile, sc: PolicyScenario): PolicyLevers {
  const bioSum =
    sc.target_routing.compost_share_of_collected_bio +
    sc.target_routing.ad_share_of_collected_bio;
  return {
    formalCollectionRate: sc.target_routing.formal_collection_rate,
    bioDiversionShare: bioSum,
    wteShare: sc.target_routing.wte_share_of_collected_residual,
    openBurnShare: sc.target_routing.open_burn_share_of_uncollected,
    lfgCapture: sc.target_lfg_capture_efficiency,
    expansionCapMt: sc.expansion_capacity_tons / 1_000_000,
    annualGrowthPct: Number((city.growth_rate * 100).toFixed(2)),
    legacyClosurePolicy: sc.legacy_closure_policy ?? "fill_legacy_first",
    spinUpMode: "piecewise",
  };
}

export default function App() {
  const defaultCityId = "vientiane_prefecture_field_2024";
  const defaultScenarioId = "integrated_policy_action";

  const [activeTab, setActiveTab] = useState<TabId>("policy");
  const [gwpProfile, setGwpProfile] = useState<GwpProfile>("AR5");
  const [lang, setLang] = useState<Lang>("en");
  const [selectedCityId, setSelectedCityId] = useState<string>(defaultCityId);
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(defaultScenarioId);
  const [isModified, setIsModified] = useState<boolean>(false);

  const [levers, setLevers] = useState<PolicyLevers>(() =>
    leversFromPreset(bundle.city_presets[defaultCityId], bundle.scenarios[defaultScenarioId]),
  );

  const baseCity = bundle.city_presets[selectedCityId];
  const baseScenario = bundle.scenarios[selectedScenarioId];

  const handleCityChange = (newCityId: string) => {
    setSelectedCityId(newCityId);
    setLevers(leversFromPreset(bundle.city_presets[newCityId], baseScenario));
    setIsModified(false);
  };

  const handleScenarioChange = (newScId: string) => {
    setSelectedScenarioId(newScId);
    setLevers(leversFromPreset(baseCity, bundle.scenarios[newScId]));
    setIsModified(false);
  };

  const handleReset = () => {
    setSelectedCityId(defaultCityId);
    setSelectedScenarioId(defaultScenarioId);
    setGwpProfile("AR5");
    setLevers(leversFromPreset(bundle.city_presets[defaultCityId], bundle.scenarios[defaultScenarioId]));
    setIsModified(false);
  };

  const handleLeverChange = <K extends keyof PolicyLevers>(key: K, value: PolicyLevers[K]) => {
    setLevers((prev) => ({ ...prev, [key]: value }));
    setIsModified(true);
  };

  const { activeCity, activeScenario, sim, bauBaseline } = useMemo(() => {
    const modCity: CityProfile = isModified
      ? { ...baseCity, growth_rate: levers.annualGrowthPct / 100 }
      : baseCity;

    const origBio =
      baseScenario.target_routing.compost_share_of_collected_bio +
      baseScenario.target_routing.ad_share_of_collected_bio;
    const compRatio =
      origBio > 1e-6
        ? baseScenario.target_routing.compost_share_of_collected_bio / origBio
        : 0.7;

    const modScenario: PolicyScenario = isModified
      ? {
          ...baseScenario,
          legacy_closure_policy: levers.legacyClosurePolicy,
          target_lfg_capture_efficiency: levers.lfgCapture,
          expansion_capacity_tons: levers.expansionCapMt * 1_000_000,
          capacity_expansion_year:
            baseScenario.capacity_expansion_year ?? (levers.expansionCapMt > 0 ? 2 : null),
          target_routing: {
            ...baseScenario.target_routing,
            formal_collection_rate: levers.formalCollectionRate,
            compost_share_of_collected_bio: levers.bioDiversionShare * compRatio,
            ad_share_of_collected_bio: levers.bioDiversionShare * (1 - compRatio),
            wte_share_of_collected_residual: levers.wteShare,
            open_burn_share_of_uncollected: levers.openBurnShare,
          },
        }
      : baseScenario;

    const model = new WasteDynamicModel(gwpProfile, 100, levers.spinUpMode);
    const outSim = model.simulate(modCity, modScenario, 15);
    const outBau = model.simulate(modCity, bundle.scenarios.bau_km32_overflow, 15);
    return {
      activeCity: modCity,
      activeScenario: modScenario,
      sim: outSim,
      bauBaseline: outBau,
    };
  }, [baseCity, baseScenario, levers, isModified, gwpProfile]);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <LayoutHeader
        activeTab={activeTab}
        onTabChange={setActiveTab}
        gwpProfile={gwpProfile}
        onGwpChange={setGwpProfile}
        lang={lang}
        onLangChange={setLang}
        onReset={handleReset}
        modelVersion={bundle.meta.model_version}
      />

      <main className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6">
        {activeTab === "policy" && (
          <PolicySimulatorTab
            cityPresets={bundle.city_presets}
            selectedCityId={selectedCityId}
            onCityChange={handleCityChange}
            scenarios={bundle.scenarios}
            selectedScenarioId={selectedScenarioId}
            onScenarioChange={handleScenarioChange}
            levers={levers}
            onLeverChange={handleLeverChange}
            sim={sim}
            bauBaseline={bauBaseline}
            precomputed={bundle.precomputed_vientiane[selectedScenarioId]}
            isModifiedFromPreset={isModified}
            lang={lang}
          />
        )}
        {activeTab === "validation" && (
          <ValidationTab
            bundle={bundle}
            selectedScenarioId={selectedScenarioId}
            lang={lang}
          />
        )}
        {activeTab === "map" && (
          <GlobalMapTab
            bundle={bundle}
            activeCity={activeCity}
            activeScenario={activeScenario}
            gwpProfile={gwpProfile}
            lang={lang}
          />
        )}
        {activeTab === "methodology" && (
          <MethodologyExportTab
            bundle={bundle}
            sim={sim}
            lang={lang}
          />
        )}
      </main>
    </div>
  );
}
