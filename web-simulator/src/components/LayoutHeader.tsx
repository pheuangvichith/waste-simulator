import {
  Activity,
  BarChart3,
  BookOpen,
  Globe2,
  Languages,
  RotateCcw,
} from "lucide-react";
import type { GwpProfile } from "../engine/v2/types.ts";
import type { Lang } from "../i18n/translations.ts";
import { TRANSLATIONS } from "../i18n/translations.ts";

export type TabId = "policy" | "validation" | "map" | "methodology";

interface LayoutHeaderProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  gwpProfile: GwpProfile;
  onGwpChange: (gwp: GwpProfile) => void;
  lang: Lang;
  onLangChange: (lang: Lang) => void;
  onReset: () => void;
  modelVersion: string;
}

export function LayoutHeader({
  activeTab,
  onTabChange,
  gwpProfile,
  onGwpChange,
  lang,
  onLangChange,
  onReset,
  modelVersion,
}: LayoutHeaderProps) {
  const t = TRANSLATIONS[lang];

  const tabs: Array<{ id: TabId; label: string; icon: typeof Activity }> = [
    { id: "policy", label: t.tabPolicy, icon: Activity },
    { id: "validation", label: t.tabValidation, icon: BarChart3 },
    { id: "map", label: t.tabMap, icon: Globe2 },
    { id: "methodology", label: t.tabMethodology, icon: BookOpen },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-[#DBEAFE] bg-white/95 backdrop-blur-md">
      <div className="mx-auto max-w-[1440px] px-4 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#1E40AF] text-white shadow-sm">
              <Activity className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="truncate text-sm font-bold tracking-tight text-[#1E3A8A] sm:text-base">
                  {t.appTitle}
                </h1>
                <span className="tabular-nums rounded-full border border-[#DBEAFE] bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-semibold text-[#1E40AF]">
                  v{modelVersion}
                </span>
              </div>
              <p className="truncate text-xs text-[#475569]">{t.appSubtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* GWP Profile Toggle */}
            <div
              role="group"
              aria-label="GWP Profile"
              className="inline-flex rounded-lg border border-[#DBEAFE] bg-[#F8FAFC] p-0.5"
            >
              {(["AR5", "AR6"] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => onGwpChange(g)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                    gwpProfile === g
                      ? "bg-[#1E40AF] text-white shadow-xs"
                      : "text-[#475569] hover:text-[#1E3A8A]"
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>

            {/* Multilingual Switch */}
            <div
              role="group"
              aria-label="Language"
              className="inline-flex items-center gap-0.5 rounded-lg border border-[#DBEAFE] bg-[#F8FAFC] p-0.5"
            >
              <Languages className="ml-1.5 mr-0.5 h-3.5 w-3.5 text-[#475569]" aria-hidden="true" />
              {(
                [
                  { id: "en", label: "EN" },
                  { id: "th", label: "ไทย" },
                  { id: "lo", label: "ລາວ" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onLangChange(item.id)}
                  className={`cursor-pointer rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                    lang === item.id
                      ? "bg-[#1E40AF] text-white shadow-xs"
                      : "text-[#475569] hover:text-[#1E3A8A]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onReset}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#DBEAFE] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1E3A8A] transition-colors hover:bg-[#EFF6FF]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.reset}</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav aria-label="Dashboard Sections" className="mt-2.5 flex flex-wrap gap-1.5 border-t border-[#F1F5F9] pt-2">
          {tabs.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onTabChange(id)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
                  active
                    ? "bg-[#1E40AF] text-white shadow-xs"
                    : "bg-[#F8FAFC] text-[#475569] hover:bg-[#EFF6FF] hover:text-[#1E3A8A]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
