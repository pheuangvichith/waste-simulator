import type { GwpProfile, V2ModelBundle } from "../engine/v2/types.ts";
import type { Lang } from "../i18n/translations.ts";
import type { Experiment, ExperimentDraft } from "./experiment.ts";

import type { PresetComparison } from "./model.ts";

export type PolicyLevers = Record<"collection" | "burning" | "capture", number>;

export interface PolicyAdjustment {
  city: string;
  policy: string;
  values: PolicyLevers;
}

export interface PageProps {
  bundle: V2ModelBundle;
  lang: Lang;
  path: string;
  cityId: string;
  scenarioId: string;
  setCity: (id: string) => void;
  setScenario: (id: string) => void;
  routeHref: (route: string) => string;
  simulatorGwp: GwpProfile;
  setSimulatorGwp: (profile: GwpProfile) => void;
  adjustment: PolicyAdjustment | undefined;
  setAdjustment: (adjustment: PolicyAdjustment | undefined) => void;
  presetComparison: PresetComparison | null;
  setPresetComparison: (comparison: PresetComparison) => void;
  experiment: Experiment | null;
  experimentDraft: ExperimentDraft | null;
  setExperimentDraft: (draft: ExperimentDraft) => void;
  setExperiment: (experiment: Experiment) => void;
}
