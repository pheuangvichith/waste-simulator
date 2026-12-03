import { useMemo, useState, type PointerEvent } from "react";
import { ArrowRight, ChevronDown, Database, Globe2, MapPin, SlidersHorizontal, TestTubeDiagonal } from "lucide-react";
import type { TrajectoryPoint } from "../engine/v2/types.ts";
import Chart, { type Marker } from "../workspace/Chart.tsx";
import KpiStrip from "../workspace/KpiStrip.tsx";
import { cityNames, emissionVerdict, fails, laoPdr, localize, numberLocale, overflowVerdict, passes, scenarioNames, technicalTips, type Copy } from "../workspace/copy.ts";
import { BASELINE, presetResult, YEARS } from "../workspace/model.ts";
import { InfoTip, Selections } from "../workspace/ui.tsx";
import type { PageProps } from "../workspace/types.ts";

type Lens = "ghg" | "overflow" | "pm25";

const lenses: { id: Lens; label: Copy; title: Copy; field: keyof TrajectoryPoint; unit: string }[] = [
  { id: "ghg", label: ["GHG", "GHG", "GHG"], title: ["ການປ່ອຍ GHG ລາຍປີ", "Annual GHG emissions", "การปล่อย GHG รายปี"], field: "total_ghg_t_co2e", unit: "t CO₂e/yr" },
  { id: "overflow", label: ["ຂີ້ເຫຍື້ອລົ້ນ", "Overflow", "ขยะล้น"], title: ["ຂີ້ເຫຍື້ອລົ້ນຫຼຸມຝັງກົບລາຍປີ", "Annual landfill overflow", "ปริมาณขยะล้นหลุมรายปี"], field: "overflow_tons_yr", unit: "t/yr" },
  { id: "pm25", label: ["PM₂.₅ ແລ້ງ", "Dry PM₂.₅", "PM₂.₅ แล้ง"], title: ["PM₂.₅ ລະດູແລ້ງ (ລະດັບຄັດກອງ)", "Dry-season PM₂.₅ (screening)", "PM₂.₅ ฤดูแล้ง (ระดับคัดกรอง)"], field: "pm25_box_dry_peak_delta_c_ug_m3", unit: "µg/m³" },
];

const noCapture = "pwmp_sanitary_no_lfg_trap";
const zeroOverflow = "integrated_zero_overflow";
const stories = [BASELINE, noCapture, zeroOverflow];
const scoreboardPolicies = [BASELINE, noCapture, "integrated_policy_action"];
const ghgPrecision = 0.5;
const pmPrecision = 0.005;
const deltaTone = (delta: number) => delta < 0 ? "delta-good" : delta > 0 ? "delta-bad" : "";
const displayDelta = (delta: number, precision: number) => Math.abs(delta) < precision ? 0 : delta;

function moveSpotlight(event: PointerEvent<HTMLElement>) {
  if (event.pointerType === "touch" || !window.matchMedia(
    "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
  ).matches) return;

  const hero = event.currentTarget;
  const bounds = hero.getBoundingClientRect();
  hero.style.setProperty("--spot-x", `${event.clientX - bounds.left - hero.clientLeft}px`);
  hero.style.setProperty("--spot-y", `${event.clientY - bounds.top - hero.clientTop}px`);
  hero.style.setProperty("--spot-opacity", "1");
}

export default function Overview(props: PageProps) {
  const { bundle, lang, cityId, scenarioId, setScenario, routeHref } = props;
  const [lens, setLens] = useState<Lens>("ghg");
  const t = localize(lang);
  const thirdPolicy = scoreboardPolicies.includes(scenarioId) ? scoreboardPolicies[2] : scenarioId;
  const scoreboard = useMemo(() => [BASELINE, noCapture, thirdPolicy].map((id) => {
    const output = presetResult(bundle, cityId, id, "AR5");
    return { id, output, summary: {
      last: output.trajectory.at(-1)!,
      ghg: output.cumulative_ghg_t_co2e,
      overflow: output.cumulative_overflow_tons,
      firstOverflow: output.first_overflow_year,
    } };
  }), [bundle, cityId, thirdPolicy]);
  const data = useMemo(() => {
    const { output: baseline, summary: base } = scoreboard[0];
    const { output: alternative, summary: result } = scoreboard.find(({ id }) => id === scenarioId)!;
    return { baseline, alternative, base, result };
  }, [scenarioId, scoreboard]);

  const { base, result } = data;
  const ghgDelta = displayDelta(result.ghg - base.ghg, ghgPrecision);
  const overflowDelta = result.overflow - base.overflow;
  const basePm = base.last.pm25_box_dry_peak_delta_c_ug_m3;
  const resultPm = result.last.pm25_box_dry_peak_delta_c_ug_m3;
  const pmDelta = displayDelta(resultPm - basePm, pmPrecision);
  const ghgDirection = Math.sign(ghgDelta);
  const pmDirection = Math.sign(pmDelta);
  const activeLens = lenses.find((item) => item.id === lens) ?? lenses[0];
  const isBaseline = scenarioId === BASELINE;
  const scenarioLabel = t(scenarioNames[scenarioId]);

  const signDisplay = isBaseline ? "auto" : "exceptZero";
  const fmt = new Intl.NumberFormat(numberLocale(lang), { maximumFractionDigits: 0, signDisplay });
  const fmtPm = new Intl.NumberFormat(numberLocale(lang), { maximumFractionDigits: 2 });
  const fmtPmDelta = new Intl.NumberFormat(numberLocale(lang), { maximumFractionDigits: 2, signDisplay });
  const percent = new Intl.NumberFormat(numberLocale(lang), { style: "percent", maximumFractionDigits: 1, signDisplay: "exceptZero" });
  const pct = (delta: number, denominator: number) => denominator > 1e-6 ? percent.format(delta / denominator) : null;
  const year = (value: number) => t([`ປີ ${value}`, `Yr ${value}`, `ปี ${value}`]);
  const noOverflow = t(["ບໍ່ລົ້ນ", "None", "ไม่ล้น"]);
  const ghgLabel = t([`GHG ສະສົມ ${YEARS} ປີ`, `${YEARS}-year cumulative GHG`, `GHG สะสม ${YEARS} ปี`]);
  const overflowLabel = t(["ປີທີ່ຂີ້ເຫຍື້ອເລີ່ມລົ້ນ", "Landfill overflow cliff", "จุดเปลี่ยนปีหลุมฝังกลบเต็ม"]);

  let heroLabel = ghgLabel;
  let heroValue = pct(ghgDelta, base.ghg) ?? `${fmt.format(ghgDelta)} t CO₂e`;
  let heroTone: "amber" | "emerald" | "" = ghgDirection > 0 ? "amber" : ghgDirection < 0 ? "emerald" : "";
  let heroNote = t([
    `ທັງສອງກໍລະນີບໍ່ພົບຂີ້ເຫຍື້ອລົ້ນພາຍໃນ ${YEARS} ປີຂອງແບບຈຳລອງ.`,
    `Neither scenario overflows within ${YEARS} years of the simulation.`,
    `ทั้งสองกรณีไม่พบขยะล้นภายใน ${YEARS} ปีของแบบจำลอง`,
  ]);
  const baseYear = base.firstOverflow;
  const policyYear = result.firstOverflow;
  const dryPm = t(["PM₂.₅ ລະດູແລ້ງ", "Dry-season PM₂.₅", "PM₂.₅ ฤดูแล้ง"]);
  let headline = [
    t(overflowVerdict(baseYear, policyYear, result.overflow)),
    t(emissionVerdict("GHG", ghgDirection)),
    t(emissionVerdict(dryPm, pmDirection)),
  ].join(t([" · ", ". ", " · "]));

  if (baseYear !== null || policyYear !== null) {
    heroLabel = overflowLabel;
    heroValue = `${baseYear === null ? noOverflow : year(baseYear)} → ${policyYear === null ? noOverflow : year(policyYear)}`;

    if (policyYear === null) {
      heroTone = ghgDirection > 0 || pmDirection > 0 ? "amber" : "emerald";
      heroNote = t([
        `ຫຼຸດຂີ້ເຫຍື້ອລົ້ນສະສົມ ${fmt.format(Math.abs(overflowDelta))} t ພາຍໃນ ${YEARS} ປີ.`,
        `Eliminates ${fmt.format(Math.abs(overflowDelta))} t of cumulative overflow across ${YEARS} years.`,
        `กำจัดขยะล้นสะสมได้ ${fmt.format(Math.abs(overflowDelta))} ตันตลอด ${YEARS} ปี`,
      ]);
    } else if (baseYear === null) {
      heroTone = "amber";
      heroNote = t([
        `ທາງເລືອກເລີ່ມລົ້ນ ສ່ວນກໍລະນີຖານບໍ່ພົບຂີ້ເຫຍື້ອລົ້ນພາຍໃນ ${YEARS} ປີ.`,
        `Overflow occurs in the alternative. The baseline does not overflow within ${YEARS} years.`,
        `ทางเลือกเริ่มล้น ส่วนกรณีฐานไม่พบขยะล้นภายใน ${YEARS} ปี`,
      ]);
    } else if (baseYear === policyYear) {
      heroTone = "amber";
      heroNote = t(["ທັງສອງກໍລະນີເລີ່ມລົ້ນໃນປີດຽວກັນ.", "Overflow starts in the same year in both scenarios.", "ทั้งสองกรณีเริ่มล้นในปีเดียวกัน"]);
    } else {
      heroTone = policyYear < baseYear || ghgDirection > 0 || pmDirection > 0 ? "amber" : "emerald";
      const difference = Math.abs(policyYear - baseYear);
      heroNote = policyYear > baseYear
        ? t([`ຂີ້ເຫຍື້ອເລີ່ມລົ້ນຊ້າລົງ ${difference} ປີ ທຽບກັບກໍລະນີຖານ.`, `Overflow starts ${difference} ${difference === 1 ? "year" : "years"} later than baseline.`, `ขยะเริ่มล้นช้าลง ${difference} ปี เทียบกับกรณีฐาน`])
        : t([`ຂີ້ເຫຍື້ອເລີ່ມລົ້ນໄວຂຶ້ນ ${difference} ປີ ທຽບກັບກໍລະນີຖານ.`, `Overflow starts ${difference} ${difference === 1 ? "year" : "years"} earlier than baseline.`, `ขยะเริ่มล้นเร็วขึ้น ${difference} ปี เทียบกับกรณีฐาน`]);
    }
  }

  if (isBaseline) {
    heroTone = baseYear !== null ? "amber" : "";
    heroValue = baseYear === null ? `${fmt.format(base.ghg)} t CO₂e` : year(baseYear);
    headline = baseYear !== null
      ? t([
        `ກໍລະນີຖານເລີ່ມລົ້ນໃນ${year(baseYear)}`,
        `Baseline overflow starts in Year ${baseYear}`,
        `กรณีฐานเริ่มมีขยะล้นใน${year(baseYear)}`,
      ])
      : t([`ກໍລະນີຖານບໍ່ລົ້ນພາຍໃນ ${YEARS} ປີ`, `Baseline avoids overflow for ${YEARS} years`, `กรณีฐานไม่มีขยะล้นตลอด ${YEARS} ปี`]);
    heroNote = t(["ກຳລັງເບິ່ງກໍລະນີຖານ. ເລືອກນະໂຍບາຍເພື່ອປຽບທຽບ.", "Viewing the baseline. Choose a policy below to compare.", "กำลังดูกรณีฐาน เลือกนโยบายด้านล่างเพื่อเปรียบเทียบ"]);
  }

  const markers: Marker[] = [];
  if (baseYear !== null) {
    const markerLabel = !isBaseline && baseYear === policyYear
      ? t(["ທັງສອງ", "Both", "ทั้งคู่"])
      : t(["ຖານ", "Baseline", "ฐาน"]);
    markers.push({ year: baseYear, shortLabel: year(baseYear), label: `${year(baseYear)} · ${markerLabel}`, color: "#ad6a17" });
  }
  if (policyYear !== null && policyYear !== baseYear) {
    markers.push({ year: policyYear, shortLabel: year(policyYear), label: `${year(policyYear)} · ${t(["ນະໂຍບາຍ", "Policy", "นโยบาย"])}`, color: scenarioId === noCapture ? "#ad6a17" : "#147d64" });
  }

  const summary = bundle.validation_126.summary;
  const laoRatio = summary.laos_check.ratio;
  const stress = bundle.global_10_cities;
  const cityPasses = stress.cities.filter(({ invariants_ok }) => invariants_ok).length;
  const summaryNumber = new Intl.NumberFormat(numberLocale(lang), { maximumFractionDigits: 0 });
  const capture = new Intl.NumberFormat(numberLocale(lang), { style: "percent", maximumFractionDigits: 1 });
  const heroRows = [
    ["MCF", fmtPm.format(result.last.landfill_mcf_active)],
    [t(["ການດັກກາຊ LFG", "LFG capture", "การดักก๊าซ LFG"]), capture.format(result.last.lfg_capture_active)],
    [ghgLabel, `${summaryNumber.format(result.ghg)} t CO₂e`],
  ];
  const proof = [
    { icon: Globe2, href: "/benchmark", label: t(["ກວດສອບທົ່ວໂລກ", "Global validation", "ตรวจสอบทั่วโลก"]),
      value: t([`ທັງໝົດ ${summary.n_countries}`, `All ${summary.n_countries}`, `ทั้งหมด ${summary.n_countries}`]) + ` · R² ${summary.zero_fit_r2_log1p.toFixed(3)}` },
    { icon: MapPin, href: "/country/LAO", label: t(["ສອບຢັນ 3 ທາງ", "Three-way triangulation", "สอบยัน 3 ทาง"]),
      value: `${t(laoPdr)} · ${laoRatio.toFixed(2)}×` },
    { icon: TestTubeDiagonal, href: "/benchmark", label: t(["ທົດສອບຂ້າມພູມອາກາດ", "Cross-climate stress test", "ทดสอบข้ามภูมิอากาศ"]),
      value: t([`${stress.n_cities} ເມືອງ`, `${stress.n_cities} cities`, `${stress.n_cities} เมือง`]) +
        ` · ${cityPasses}/${stress.n_cities} ${t(stress.all_invariants_passed ? passes : fails)}` },
  ];
  const cumulativeUnit = t([`ສະສົມ ${YEARS} ປີ`, `${YEARS}-year total`, `สะสม ${YEARS} ปี`]);
  const finalYear = year(YEARS);
  const lastGhg = isBaseline ? base.last.total_ghg_t_co2e : result.last.total_ghg_t_co2e - base.last.total_ghg_t_co2e;
  const pmComparison = isBaseline ? fmtPm.format(basePm) : `${fmtPm.format(basePm)} → ${fmtPm.format(resultPm)}`;
  const metrics = [
    { id: "ghg", label: ghgLabel, value: fmt.format(isBaseline ? base.ghg : ghgDelta), unit: "t CO₂e", relative: pct(ghgDelta, base.ghg), change: ghgDirection,
      detail: `${finalYear} · ${fmt.format(lastGhg)} t CO₂e/yr` },
    { id: "overflow", label: t(["ຂີ້ເຫຍື້ອລົ້ນຫຼຸມ", "Landfill overflow", "ขยะล้นหลุม"]), value: fmt.format(isBaseline ? base.overflow : overflowDelta), unit: "t", relative: pct(overflowDelta, base.overflow), change: Math.sign(displayDelta(overflowDelta, 0.5)),
      detail: cumulativeUnit },
    { id: "pm25", label: dryPm, value: fmtPmDelta.format(isBaseline ? basePm : pmDelta), unit: "µg/m³", relative: pct(pmDelta, basePm), change: pmDirection,
      detail: `${finalYear} · ${pmComparison} µg/m³` },
  ] as const;
  const comparisonLabel = t(["ທຽບກັບກໍລະນີຖານ", "Compared with baseline", "เทียบกับกรณีฐาน"]);
  const compactDelta = new Intl.NumberFormat(numberLocale(lang), { notation: "compact", maximumFractionDigits: 1, signDisplay: "exceptZero" });
  const pmScoreDelta = new Intl.NumberFormat(numberLocale(lang), { maximumFractionDigits: 2, signDisplay: "exceptZero" });
  const scoreboardColumns = [
    t(["ນະໂຍບາຍ", "Policy", "นโยบาย"]),
    t(["ປີທີ່ເລີ່ມລົ້ນ", "Overflow year", "ปีที่เริ่มล้น"]),
    t([`GHG ${YEARS} ປີ Δ`, `${YEARS}-yr GHG Δ`, `GHG ${YEARS} ปี Δ`]),
    t(["PM₂.₅ ລະດູແລ້ງ Δ", "Dry PM₂.₅ Δ", "PM₂.₅ ฤดูแล้ง Δ"]),
    t(["ສະຫຼຸບຜົນ", "Verdict", "สรุปผล"]),
  ];
  const baselineLabel = t(scenarioNames[BASELINE]);
  const metricKey = `${cityId}:${scenarioId}`;

  return <>
    <section className="editorial-hero ws-hero-surface" aria-labelledby="overview-hero-title" onPointerMove={moveSpotlight}
      onPointerLeave={(event) => event.currentTarget.style.removeProperty("--spot-opacity")}>
      <div className="hero-top">
        <div className="hero-copy">
          <span className="hero-eyebrow">
            <span className={`hero-dot ${heroTone === "amber" ? "amber" : heroTone === "emerald" ? "emerald" : ""}`} aria-hidden="true" />
            {cityNames[cityId] ? t(cityNames[cityId]) : cityId} · {t(["ແບບຈຳລອງ", "Model", "โมเดล"])} v{bundle.meta.model_version} · AR5
          </span>
          <h2 id="overview-hero-title" className="hero-headline">{headline}</h2>
          <p className="hero-sub">{heroNote}</p>
          <div className="pill-row hero-stories" role="group" aria-label={t(["ກໍລະນີຕົວຢ່າງ", "Example scenarios", "กรณีตัวอย่าง"])}>
            {stories.map((id) => <button key={id} className={`pill-btn ${id === noCapture ? "amber-active" : ""}`} aria-pressed={scenarioId === id}
              onClick={() => setScenario(id)}>{id === noCapture ? t(["ກັບດັກ MCF (ບໍ່ດັກກາຊ)", "MCF trap (without gas capture)", "กับดัก MCF (โดยไม่ดักก๊าซ)"]) : t(scenarioNames[id])}</button>)}
          </div>
        </div>
        <div className="hero-stat-box" aria-live="polite">
          <span className="hero-stat-label">{heroLabel}{heroLabel === ghgLabel && !isBaseline ? ` · ${comparisonLabel}` : ""}</span>
          <div key={metricKey} id="overview-hero" className={`hero-stat-value ${heroTone}`}>{heroValue}</div>
          <p className="hero-stat-note">{scenarioLabel} · {finalYear}</p>
          <dl className="hero-summary">
            {heroRows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
        </div>
      </div>
      <div className="hero-bar">
        <div className="hero-selections"><Selections {...props} /></div>
        <details className="hero-scenario">
          <summary>
            {t(["ປ່ຽນພື້ນທີ່ ແລະ ນະໂຍບາຍ", "Change scenario", "เปลี่ยนพื้นที่และนโยบาย"])}
            <ChevronDown size={16} aria-hidden="true" />
          </summary>
          <div className="hero-scenario-fields"><Selections {...props} /></div>
        </details>
        <div className="hero-actions">
          <a className="primary button" href={routeHref("/simulator")}><SlidersHorizontal size={16} aria-hidden="true" />{t(["ປັບນະໂຍບາຍ", "Adjust policy", "ปรับนโยบาย"])}</a>
          <a className="button hero-ghost" href={routeHref("/simulator/custom")}><Database size={16} aria-hidden="true" />{t(["ໃຊ້ຂໍ້ມູນຂອງຂ້ອຍ", "Use my CSV data", "ใช้ข้อมูล CSV ของฉัน"])}</a>
        </div>
      </div>
    </section>
    <KpiStrip label={isBaseline ? scenarioLabel : comparisonLabel} displayKey={metricKey}
      metrics={metrics.map(({ id, label, value, unit, relative, change, detail }) => ({
        id, label, value, unit,
        tone: change < 0 ? "good" : change > 0 ? "bad" : "neutral",
        badge: isBaseline ? null : relative,
        details: <>{detail}{id === "pm25" && <>
          {" · "}{t(technicalTips.screening.label)} <InfoTip topic="screening" lang={lang} />
        </>}{id === "ghg" && scenarioId === noCapture && <>
          {" · "}{t(technicalTips.mcf.label)} <InfoTip topic="mcf" lang={lang} />
        </>}</>,
      }))} />
    <section className="panel overview-chart" aria-label={t(activeLens.title)}>
      <Chart series={[
        { label: baselineLabel, trajectory: data.baseline.trajectory },
        ...(isBaseline ? [] : [{ label: scenarioLabel, trajectory: data.alternative.trajectory }]),
      ]} field={activeLens.field} unit={activeLens.unit} lang={lang} year={t(["ປີຂອງແບບຈຳລອງ", "Simulation year", "ปีของแบบจำลอง"])}
        markers={markers} heading={<>
            <h2>{t(activeLens.title)}</h2>
            <p className="muted">AR5 · {YEARS} {t(["ປີ", "years", "ปี"])} · {data.alternative.source === "prepared"
              ? t(["ຜົນທີ່ກຽມໄວ້", "Prepared result", "ผลที่เตรียมไว้"])
              : t(["ຄຳນວນໃນເວັບ", "Computed in browser", "คำนวณในเบราว์เซอร์"])}</p>
          </>} controls={<div className="segmented" role="group" aria-label={t(["ຕົວຊີ້ວັດໃນກຣາຟ", "Chart metric", "ตัวชี้วัดในกราฟ"])}>
            {lenses.map((item) => <button key={item.id} aria-pressed={lens === item.id}
              onClick={() => setLens(item.id)}>{t(item.label)}</button>)}
          </div>} />
        {scenarioId === noCapture && ghgDirection > 0 && <div className="insight-bar warn">
          <strong>{t(technicalTips.mcf.label)}</strong> <InfoTip topic="mcf" lang={lang} />
          <p>{t([
            "ການຂະຫຍາຍຫຼຸມສຸຂາພິບານໂດຍບໍ່ດັກກາຊ ໃຫ້ GHG ສະສົມສູງກວ່າກໍລະນີຖານໃນກໍລະນີນີ້.",
            "In this scenario, expanding sanitary landfill capacity without gas capture results in higher cumulative GHG than the baseline.",
            "ในกรณีนี้ การขยายหลุมฝังกลบสุขาภิบาลโดยไม่ดักก๊าซให้ GHG สะสมสูงกว่ากรณีฐาน",
          ])}</p>
        </div>}
    </section>
    <section className="panel policy-scoreboard" aria-labelledby="policy-scoreboard-heading">
      <h2 id="policy-scoreboard-heading">{t(["ປຽບທຽບ 3 ນະໂຍບາຍ", "Three-policy scoreboard", "เปรียบเทียบ 3 นโยบาย"])}</h2>
      <div className="scroll-table">
        <table role="table" aria-labelledby="policy-scoreboard-heading">
          <thead role="rowgroup"><tr role="row">
            {scoreboardColumns.map((column) => <th key={column} scope="col" role="columnheader">{column}</th>)}
          </tr></thead>
          <tbody role="rowgroup">{scoreboard.map(({ id, summary: score }) => {
            const active = id === scenarioId;
            const reference = id === BASELINE;
            const ghgGap = displayDelta(score.ghg - base.ghg, ghgPrecision);
            const pmGap = displayDelta(score.last.pm25_box_dry_peak_delta_c_ug_m3 - basePm, pmPrecision);
            const ghgRelative = pct(ghgGap, base.ghg);
            const pmRelative = pct(pmGap, basePm);
            const ghgVerdict = ghgGap < 0 ? t(["ຫຼຸດ GHG", "cuts GHG", "ลด GHG"])
              : ghgGap > 0 ? t(["ເພີ່ມ GHG", "raises GHG", "เพิ่ม GHG"])
              : t(["GHG ຄົງເດີມ", "same GHG", "GHG เท่าเดิม"]);
            const verdict = reference
              ? t(["ກໍລະນີອ້າງອີງ", "Reference path", "กรณีอ้างอิง"])
              : `${t(overflowVerdict(baseYear, score.firstOverflow, score.overflow))}, ${ghgVerdict}`;
            return <tr key={id} role="row" data-active={active ? "true" : undefined} onClick={() => setScenario(id)}>
              <th scope="row" role="rowheader">
                <button type="button" aria-current={active ? "true" : undefined}>
                  {t(scenarioNames[id])}
                </button>
              </th>
              <td role="cell">
                <span className="scoreboard-mobile-label" aria-hidden="true">{scoreboardColumns[1]}</span>
                <span className={`scoreboard-overflow ${score.firstOverflow === null ? "delta-good" : "amber"}`}>
                  {score.firstOverflow === null ? noOverflow : year(score.firstOverflow)}
                </span>
              </td>
              <td role="cell" className={deltaTone(ghgGap)}>
                <span className="scoreboard-mobile-label" aria-hidden="true">{scoreboardColumns[2]}</span>
                {reference ? <span className="muted">{baselineLabel}</span> : <>
                  {ghgRelative !== null && <strong>{ghgRelative}</strong>}
                  <small>{compactDelta.format(ghgGap)} t CO₂e</small>
                </>}
              </td>
              <td role="cell" className={deltaTone(pmGap)}>
                <span className="scoreboard-mobile-label" aria-hidden="true">{scoreboardColumns[3]}</span>
                {reference ? <span className="muted">{baselineLabel}</span> : <>
                  {pmRelative !== null && <strong>{pmRelative}</strong>}
                  <small>{pmScoreDelta.format(pmGap)} µg/m³</small>
                </>}
              </td>
              <td role="cell" className="scoreboard-verdict">{verdict}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
    </section>
    <div className="proof-strip">
      {proof.map(({ icon: Icon, href, label, value }) => <a className="panel proof-card" key={label} href={routeHref(href)}>
        <span className="proof-icon"><Icon size={19} aria-hidden="true" /></span>
        <span className="proof-kicker">{label}</span>
        <span className="proof-val">{value}</span>
        <ArrowRight size={17} className="proof-arrow" aria-hidden="true" />
      </a>)}
    </div>
  </>;
}
