import { lazy, Suspense, useEffect, useState } from "react";
import { Activity, BarChart3, Cloud, Database, FileDown, Globe, Home, MapPin, Menu, SlidersHorizontal } from "lucide-react";
import type { V2ModelBundle } from "./engine/v2/types.ts";
import type { Lang } from "./i18n/translations.ts";
import { localize, routes } from "./workspace/copy.ts";
import { DEFAULT_CITY, DEFAULT_POLICY, type PresetComparison } from "./workspace/model.ts";
import type { Experiment, ExperimentDraft } from "./workspace/experiment.ts";
import Overview from "./pages/Overview.tsx";

const Benchmark = lazy(() => import("./pages/Benchmark.tsx"));
const Country = lazy(() => import("./pages/Country.tsx"));
const Vientiane = lazy(() => import("./pages/Vientiane.tsx"));
const Simulator = lazy(() => import("./pages/Simulator.tsx"));
const Custom = lazy(() => import("./pages/Custom.tsx"));
const Risk = lazy(() => import("./pages/Risk.tsx"));
const Air = lazy(() => import("./pages/Air.tsx"));
const Data = lazy(() => import("./pages/Data.tsx"));
const Reports = lazy(() => import("./pages/Reports.tsx"));

const pages = [Overview, Benchmark, Country, Vientiane, Simulator, Risk, Air, Data, Reports];
const icons = [Home, Globe, BarChart3, MapPin, SlidersHorizontal, Activity, Cloud, Database, FileDown];

function currentPath() {
  return window.location.hash.slice(1) || window.location.pathname;
}

export default function App() {
  const [path, setPath] = useState(currentPath);
  const [lang, setLang] = useState<Lang>("lo");
  const [cityId, setCity] = useState(DEFAULT_CITY);
  const [scenarioId, setScenario] = useState(DEFAULT_POLICY);
  const [bundle, setBundle] = useState<V2ModelBundle | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [menu, setMenu] = useState(false);
  const [presetComparison, setPresetComparison] = useState<PresetComparison | null>(null);
  const [experimentDraft, setExperimentDraft] = useState<ExperimentDraft | null>(null);
  const [experiment, setExperiment] = useState<Experiment | null>(null);
  const t = localize(lang);

  useEffect(() => {
    if (window.location.pathname !== "/") {
      const targetHash = window.location.hash || `#${window.location.pathname}`;
      window.history.replaceState(null, "", `/${targetHash}`);
      setPath(currentPath());
    }
    const change = () => { setPath(currentPath()); setMenu(false); };
    window.addEventListener("hashchange", change);
    window.addEventListener("popstate", change);
    return () => {
      window.removeEventListener("hashchange", change);
      window.removeEventListener("popstate", change);
    };
  }, []);
  useEffect(() => {
    let active = true;
    import("./data/v2_model_bundle.json").then((module) => {
      if (active) setBundle(module.default as unknown as V2ModelBundle);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [attempt]);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  const index = routes.findIndex(([route]) => route === path || (route !== "/" && path.startsWith(route + "/")));
  const Page = (path === "/simulator/custom" || path.startsWith("/simulator/custom/")) ? Custom : pages[index];
  const loading = <div className="panel skeleton-panel" role="status" aria-busy="true">
    <span className="sr-only">{t(["ກຳລັງໂຫຼດ…", "Loading…", "กำลังโหลด…"])}</span>
    <div className="skeleton-line" style={{ width: "36%" }} />
    <div className="skeleton-box" />
  </div>;

  return <div className="workspace">
    <aside className={menu ? "sidebar open" : "sidebar"} id="main-navigation">
      <a className="brand" href="#/"><Activity size={22} aria-hidden="true" /> Waste Simulator</a>
      <nav aria-label={t(["ເມນູຫຼັກ", "Main navigation", "เมนูหลัก"])}>
        {routes.map(([route, copy], item) => {
          const Icon = icons[item];
          return <a key={route} href={`#${route}`} aria-current={item === index ? "page" : undefined}
            onClick={() => setMenu(false)}><Icon size={17} aria-hidden="true" />{t(copy)}</a>;
        })}
      </nav>
      <small className="version">Model {bundle?.meta.model_version ?? "2.2.0"}</small>
    </aside>
    <main className="canvas">
      <header className="page-header">
        <button className="menu-toggle" aria-controls="main-navigation" aria-expanded={menu}
          aria-label={t(["ເມນູ", "Menu", "เมนู"])} onClick={() => setMenu(!menu)}><Menu size={20} /></button>
        <h1>{index >= 0 ? t(routes[index][1]) : t(["ບໍ່ພົບໜ້າ", "Page not found", "ไม่พบหน้า"])}</h1>
        <div className="languages" aria-label="Language">
          {(["lo", "en", "th"] as const).map((language) => <button key={language} aria-pressed={language === lang}
            onClick={() => setLang(language)}>{language === "lo" ? "LA" : language.toUpperCase()}</button>)}
        </div>
      </header>
      {error ? <div className="panel" role="alert">
        <p>{t(["ໂຫຼດຂໍ້ມູນບໍ່ໄດ້", "Could not load model data", "โหลดข้อมูลโมเดลไม่สำเร็จ"])}</p>
        <button onClick={() => { setError(false); setAttempt(attempt + 1); }}>{t(["ລອງໃໝ່", "Retry", "ลองใหม่"])}</button>
      </div> : !bundle ? loading : !Page ? <a href="#/">{t(routes[0][1])}</a> :
        <Suspense fallback={loading}><Page key={path.startsWith("/simulator/custom") ? path : undefined} {...{ bundle, path, lang, cityId, scenarioId, setCity, setScenario, presetComparison, setPresetComparison, experiment, setExperiment, experimentDraft, setExperimentDraft }} /></Suspense>}
    </main>
  </div>;
}
