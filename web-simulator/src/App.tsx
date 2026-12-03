import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Activity, ArrowUp, BarChart3, Check, Cloud, Database, FileDown, Globe, Home, Link2, MapPin, Menu, PanelLeftClose, PanelLeftOpen, SlidersHorizontal, X } from "lucide-react";
import type { GwpProfile, V2ModelBundle } from "./engine/v2/types.ts";
import type { Lang } from "./i18n/translations.ts";
import { cityNames, localize, routes, type Copy } from "./workspace/copy.ts";
import { DEFAULT_CITY, DEFAULT_POLICY, presetPolicy, sharedComparison, withLevers, type PresetComparison } from "./workspace/model.ts";
import type { Experiment, ExperimentDraft } from "./workspace/experiment.ts";
import type { PolicyAdjustment } from "./workspace/types.ts";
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
const sidebarPreference = "waste-simulator-sidebar-collapsed";
const navGroups: { label: Copy; indices: readonly number[] }[] = [
  { label: ["ພາບລວມ & ເມືອງ", "Overview & City", "ภาพรวม & เมือง"], indices: [0, 3] },
  { label: ["ຫ້ອງທົດລອງນະໂຍບາຍ", "Policy Lab", "ห้องจำลองนโยบาย"], indices: [4, 5, 6] },
  { label: ["ຫຼັກຖານ & ສົ່ງອອກ", "Evidence & Export", "หลักฐาน & ส่งออก"], indices: [1, 2, 7, 8] },
];

function currentRoute() {
  const hash = window.location.hash.slice(1) || window.location.pathname;
  const queryStart = hash.indexOf("?");
  return queryStart === -1
    ? { path: hash, query: null }
    : { path: hash.slice(0, queryStart) || "/", query: new URLSearchParams(hash.slice(queryStart + 1)) };
}

function hashSelection(query: URLSearchParams | null) {
  const language = query?.get("lang");
  const lang: Lang = language === "en" || language === "th" ? language : "lo";
  return {
    lang, cityId: query?.get("city") ?? DEFAULT_CITY, scenarioId: query?.get("policy") ?? DEFAULT_POLICY,
    reportRun: query?.get("run") ?? null,
  };
}

function isPastScrollThreshold() {
  return window.scrollY > 420;
}

export default function App() {
  const [route, setRoute] = useState(() => {
    const { path, query } = currentRoute();
    return { path, ...hashSelection(query) };
  });
  const { path, lang, cityId: requestedCity, scenarioId: requestedScenario, reportRun } = route;
  const [bundle, setBundle] = useState<V2ModelBundle | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [menu, setMenu] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try { return window.localStorage.getItem(sidebarPreference) === "true"; }
    catch { return false; }
  });
  const [savedComparison, setPresetComparison] = useState<PresetComparison | null>(null);
  const [simulatorGwp, setSimulatorGwp] = useState<GwpProfile>("AR5");
  const [adjustment, setAdjustment] = useState<PolicyAdjustment>();
  const [experimentDraft, setExperimentDraft] = useState<ExperimentDraft | null>(null);
  const [experiment, setExperiment] = useState<Experiment | null>(null);
  const [copyStatus, setCopyStatus] = useState<"copied" | "failed" | null>(null);
  const [showBackToTop, setShowBackToTop] = useState(isPastScrollThreshold);
  const copyTimer = useRef<number | undefined>(undefined);
  const pageTitle = useRef<HTMLHeadingElement>(null);
  const previousPath = useRef(path);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const menuClose = useRef<HTMLButtonElement>(null);
  const t = localize(lang);
  const cityId = bundle && !Object.hasOwn(bundle.city_presets, requestedCity) ? DEFAULT_CITY : requestedCity;
  const scenarioId = bundle && !Object.hasOwn(bundle.scenarios, requestedScenario) ? DEFAULT_POLICY : requestedScenario;
  const presetComparison = useMemo(() => {
    if (bundle && path === "/reports/selection" && reportRun) return sharedComparison(bundle, cityId, scenarioId, reportRun);
    return savedComparison;
  }, [bundle, cityId, scenarioId, reportRun, path, savedComparison]);
  const routeHref = (route: string) => {
    const query = new URLSearchParams({ city: cityId, policy: scenarioId, lang });
    if (path === route && route === "/reports/selection" && reportRun) query.set("run", reportRun);
    return `#${route}?${query}`;
  };
  const shareHash = routeHref(path);
  const setLang = (lang: Lang) => setRoute((current) => ({ ...current, lang }));
  const setCity = (cityId: string) => setRoute((current) => ({ ...current, cityId }));
  const setScenario = (scenarioId: string) => setRoute((current) => ({ ...current, scenarioId }));

  useEffect(() => {
    if (window.location.pathname !== "/") {
      const targetHash = window.location.hash || `#${window.location.pathname}`;
      window.history.replaceState(window.history.state, "", `/${targetHash}`);
    }
    const change = () => {
      const { path, query } = currentRoute();
      // In-app links with a bare route carry the current selection forward.
      setRoute((current) => query ? { path, ...hashSelection(query) } : { ...current, path, reportRun: null });
      setMenu(false);
    };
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
  useEffect(() => {
    if (previousPath.current === path) return;
    previousPath.current = path;
    window.scrollTo({ top: 0, behavior: "instant" });
    pageTitle.current?.focus({ preventScroll: true });
  }, [path]);
  useEffect(() => {
    if (!menu) return;
    const desktop = window.matchMedia("(width > 800px)");
    const close = () => {
      setMenu(false);
      requestAnimationFrame(() => menuTrigger.current?.focus());
    };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") close(); };
    menuClose.current?.focus();
    document.addEventListener("keydown", escape);
    desktop.addEventListener("change", close);
    return () => {
      document.removeEventListener("keydown", escape);
      desktop.removeEventListener("change", close);
    };
  }, [menu]);
  useEffect(() => {
    if (bundle && currentRoute().path === path && window.location.hash !== shareHash) {
      window.history.replaceState(window.history.state, "", shareHash);
    }
  }, [bundle, path, route, shareHash]);
  useEffect(() => () => window.clearTimeout(copyTimer.current), []);
  useEffect(() => {
    const updateVisibility = () => setShowBackToTop(isPastScrollThreshold());
    window.addEventListener("scroll", updateVisibility, { passive: true });
    updateVisibility();
    return () => window.removeEventListener("scroll", updateVisibility);
  }, []);

  function scrollToTop() {
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    pageTitle.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: prefersReducedMotion ? "auto" : "smooth" });
  }

  async function copyLink() {
    const url = new URL(window.location.href);
    url.hash = shareHash;
    try {
      await navigator.clipboard.writeText(url.href);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("failed");
    }
    window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopyStatus(null), 2_000);
  }

  const copied = copyStatus === "copied";
  const copyText = copied
    ? t(["ຄັດລອກແລ້ວ", "Copied", "คัดลอกแล้ว"])
    : t(["ຄັດລອກລິ້ງ", "Copy link", "คัดลอกลิงก์"]);
  const CopyIcon = copied ? Check : Link2;
  const backToTopLabel = t(["ກັບຂຶ້ນເທິງ", "Back to top", "กลับขึ้นด้านบน"]);
  const sidebarLabel = collapsed
    ? t(["ຂະຫຍາຍເມນູຂ້າງ", "Expand sidebar", "ขยายแถบด้านข้าง"])
    : t(["ຫຍໍ້ເມນູຂ້າງ", "Collapse sidebar", "ย่อแถบด้านข้าง"]);
  const SidebarIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  const adjustedLabel = t(["ມີການປັບຄ່ານະໂຍບາຍ", "Comparison includes adjustments", "ผลเปรียบเทียบมีการปรับค่านโยบาย"]);

  function toggleSidebar() {
    const next = !collapsed;
    setCollapsed(next);
    try { window.localStorage.setItem(sidebarPreference, String(next)); }
    catch { /* The sidebar still toggles when storage is blocked. */ }
  }

  const index = routes.findIndex(([route]) => route === path || (route !== "/" && path.startsWith(route + "/")));
  const customRoute = path === "/simulator/custom" || path.startsWith("/simulator/custom/");
  const Page = customRoute ? Custom : pages[index];
  const activePolicy = bundle && presetPolicy(bundle, cityId, scenarioId);
  const values = adjustment?.city === cityId && adjustment.policy === scenarioId ? adjustment.values : null;
  const adjusted = values && activePolicy && withLevers(activePolicy, values) !== activePolicy;
  const contextGwp = Page === Simulator ? simulatorGwp : path === "/reports/selection" ? presetComparison?.gwp ?? "AR5" : "AR5";
  const closeMenuLabel = t(["ປິດເມນູ", "Close menu", "ปิดเมนู"]);
  function closeMenu() {
    setMenu(false);
    requestAnimationFrame(() => menuTrigger.current?.focus());
  }
  const loading = <div className="panel skeleton-panel" role="status" aria-busy="true">
    <span className="sr-only">{t(["ກຳລັງໂຫຼດ…", "Loading…", "กำลังโหลด…"])}</span>
    <div className="skeleton-line" style={{ width: "36%" }} />
    <div className="skeleton-box" />
  </div>;

  return <div className="workspace" data-sidebar-collapsed={collapsed} data-zone={Page === Benchmark ? "benchmark" : undefined}>
    {menu && <button tabIndex={-1} className="drawer-scrim" aria-label={closeMenuLabel} onClick={closeMenu} />}
    <aside className={menu ? "sidebar open" : "sidebar"} id="main-navigation">
      <div className="sidebar-heading">
        <div className="sidebar-heading-row">
          <a className="brand" href={routeHref("/")} title="Waste Simulator" aria-label="Waste Simulator" onClick={() => setMenu(false)}>
            <span className="brand-mark"><Activity size={20} aria-hidden="true" /></span><span className="brand-name">Waste Simulator</span>
          </a>
          <button type="button" className="sidebar-toggle" title={sidebarLabel} aria-label={sidebarLabel}
            aria-controls="main-navigation" aria-expanded={!collapsed} onClick={toggleSidebar}>
            <SidebarIcon size={17} aria-hidden="true" />
          </button>
          <button ref={menuClose} type="button" className="drawer-close" aria-label={closeMenuLabel} onClick={closeMenu}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <p className="sidebar-context" title={cityNames[cityId] ? t(cityNames[cityId]) : cityId}>
          <MapPin size={13} aria-hidden="true" /><span>{cityNames[cityId] ? t(cityNames[cityId]) : cityId} · {contextGwp}</span>
        </p>
      </div>
      <nav aria-label={t(["ເມນູຫຼັກ", "Main navigation", "เมนูหลัก"])}>
        {navGroups.map((group) => (
          <div key={group.label[1]} className="nav-group">
            <span className="nav-group-label">{t(group.label)}</span>
            {group.indices.map((item) => {
              const [route, copy] = routes[item];
              const Icon = icons[item];
              const showAdjusted = route === "/simulator" && adjusted;
              const label = t(copy);
              return <a key={route} href={routeHref(route)} aria-current={item === index ? "page" : undefined}
                title={showAdjusted ? `${label} · ${adjustedLabel}` : label} aria-label={label}
                aria-description={showAdjusted ? adjustedLabel : undefined} onClick={() => setMenu(false)}>
                <span className="nav-icon"><Icon size={17} aria-hidden="true" /></span><span className="nav-name">{label}</span>
                {showAdjusted && <span className="nav-adjusted" aria-hidden="true" />}
              </a>;
            })}
          </div>
        ))}
      </nav>
      {bundle && <small className="version">{t(["ແບບຈຳລອງ", "Model", "โมเดล"])} v{bundle.meta.model_version}</small>}
    </aside>
    <main className="canvas" inert={menu}>
      <header className="page-header">
        <button ref={menuTrigger} className="menu-toggle" aria-controls="main-navigation" aria-expanded={menu}
          aria-label={t(["ເມນູ", "Menu", "เมนู"])} onClick={() => setMenu(!menu)}><Menu size={20} /></button>
        <h1 ref={pageTitle} tabIndex={-1}>{customRoute ? t(["ຈຳລອງຈາກ CSV", "Custom CSV Simulator", "จำลองจากไฟล์ CSV"]) :
          index >= 0 ? t(routes[index][1]) : t(["ບໍ່ພົບໜ້າ", "Page not found", "ไม่พบหน้า"])}</h1>
        <div className="header-tools">
          <div className="languages" role="group" aria-label={t(["ພາສາ", "Language", "ภาษา"])}>
            {(["lo", "en", "th"] as const).map((language) => <button key={language} aria-pressed={language === lang}
              onClick={() => setLang(language)}>{language === "lo" ? "LA" : language.toUpperCase()}</button>)}
          </div>
          <button type="button" className="copy-link" data-copied={copied} onClick={copyLink}>
            <CopyIcon size={16} aria-hidden="true" />{copyText}
          </button>
          <span role="status" className="sr-only">{copied ? copyText : copyStatus === "failed"
            ? t(["ຄັດລອກລິ້ງບໍ່ສຳເລັດ", "Could not copy link", "คัดลอกลิงก์ไม่สำเร็จ"]) : ""}</span>
        </div>
      </header>
      {error ? <div className="panel" role="alert">
        <p>{t(["ໂຫຼດຂໍ້ມູນບໍ່ໄດ້", "Could not load model data", "โหลดข้อมูลโมเดลไม่สำเร็จ"])}</p>
        <button onClick={() => { setError(false); setAttempt(attempt + 1); }}>{t(["ລອງໃໝ່", "Retry", "ลองใหม่"])}</button>
      </div> : !bundle ? loading : !Page ? <a href={routeHref("/")}>{t(routes[0][1])}</a> :
        <Suspense fallback={loading}><Page key={customRoute || index === 8 ? path : undefined}
          {...{ bundle, path, lang, cityId, scenarioId, routeHref, setCity, setScenario, simulatorGwp, setSimulatorGwp,
            adjustment, setAdjustment, presetComparison, setPresetComparison, experiment, setExperiment, experimentDraft, setExperimentDraft }} /></Suspense>}
    </main>
    {showBackToTop && !menu && <button type="button" className="back-to-top no-print"
      aria-label={backToTopLabel} title={backToTopLabel} onClick={scrollToTop}>
      <ArrowUp size={20} aria-hidden="true" />
    </button>}
  </div>;
}
