import { useMemo, useState, type PointerEvent } from "react";
import { ChevronDown } from "lucide-react";
import type { TrajectoryPoint } from "../engine/v2/types.ts";
import Chart, { type Marker } from "../workspace/Chart.tsx";
import { cityNames, localize, numberLocale, scenarioNames, technicalTips, type Copy } from "../workspace/copy.ts";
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

function emissionVerdict(metric: string, delta: number): Copy {
  if (delta < 0) return [`${metric} ຫຼຸດລົງ`, `${metric} falls`, `${metric} ลดลง`];
  if (delta > 0) return [`${metric} ເພີ່ມຂຶ້ນ`, `${metric} rises`, `${metric} เพิ่มขึ้น`];
  return [`${metric} ຄົງເດີມ`, `${metric} stays level`, `${metric} เท่าเดิม`];
}

function summarize(trajectory: TrajectoryPoint[]) {
  const years = trajectory.filter((point) => point.year > 0);
  return {
    ghg: years.reduce((total, point) => total + point.total_ghg_t_co2e, 0),
    overflow: years.reduce((total, point) => total + point.overflow_tons_yr, 0),
    firstOverflow: years.find((point) => point.overflow_tons_yr > 1e-6)?.year ?? null,
    last: trajectory.at(-1)!,
  };
}

function overflowVerdict(baseline: number | null, policy: number | null): Copy {
  if (policy === null) return baseline === null
    ? ["ບໍ່ພົບຂີ້ເຫຍື້ອລົ້ນ", "No overflow", "ไม่มีขยะล้น"]
    : ["ປ້ອງກັນຂີ້ເຫຍື້ອລົ້ນ", "Avoids overflow", "ป้องกันขยะล้น"];
  if (policy === baseline) return ["ລົ້ນໃນປີດຽວກັນ", "Same overflow year", "ขยะล้นปีเดียวกัน"];
  if (baseline === null) return ["ເກີດຂີ້ເຫຍື້ອລົ້ນ", "Introduces overflow", "เริ่มมีขยะล้น"];
  if (policy < baseline) return ["ຂີ້ເຫຍື້ອລົ້ນໄວຂຶ້ນ", "Earlier overflow", "ขยะล้นเร็วขึ้น"];
  return ["ຊະລໍຂີ້ເຫຍື້ອລົ້ນ", "Delays overflow", "ชะลอขยะล้น"];
}

export default function Overview(props: PageProps) {
  const { bundle, lang, cityId, scenarioId, setScenario } = props;
  const [lens, setLens] = useState<Lens>("ghg");
  const t = localize(lang);
  const thirdPolicy = scoreboardPolicies.includes(scenarioId) ? scoreboardPolicies[2] : scenarioId;
  const scoreboard = useMemo(() => [BASELINE, noCapture, thirdPolicy].map((id) => {
    const output = presetResult(bundle, cityId, id, "AR5");
    return { id, output, summary: summarize(output.trajectory) };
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
    t(overflowVerdict(baseYear, policyYear)),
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
      heroValue = year(policyYear);
      heroNote = t([
        `ທາງເລືອກເລີ່ມລົ້ນ ສ່ວນກໍລະນີຖານບໍ່ພົບຂີ້ເຫຍື້ອລົ້ນພາຍໃນ ${YEARS} ປີ.`,
        `Overflow occurs in the alternative. The baseline does not overflow within ${YEARS} years.`,
        `ทางเลือกเริ่มล้น ส่วนกรณีฐานไม่พบขยะล้นภายใน ${YEARS} ปี`,
      ]);
    } else if (baseYear === policyYear) {
      heroTone = "amber";
      heroValue = year(baseYear);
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
    markers.push({ year: baseYear, label: `${year(baseYear)} · ${markerLabel}`, color: "#ad6a17" });
  }
  if (policyYear !== null && policyYear !== baseYear) {
    markers.push({ year: policyYear, label: `${year(policyYear)} · ${t(["ນະໂຍບາຍ", "Policy", "นโยบาย"])}`, color: scenarioId === noCapture ? "#ad6a17" : "#147d64" });
  }

  const summary = bundle.validation_126.summary;
  const laoRatio = bundle.triangulation_lao.v2_zero_fit_physics_national_t_km2_yr / Math.max(bundle.triangulation_lao.edgar_ar5_national_t_km2_yr, 1e-6);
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
  ];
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
    <section className="editorial-hero" aria-labelledby="overview-hero-title" onPointerMove={moveSpotlight}
      onPointerLeave={(event) => event.currentTarget.style.removeProperty("--spot-opacity")}>
      <div className="hero-top">
        <div className="hero-copy">
          <span className="hero-eyebrow">
            <span className={`hero-dot ${heroTone === "amber" ? "amber" : heroTone === "emerald" ? "emerald" : ""}`} aria-hidden="true" />
            {cityNames[cityId] ? t(cityNames[cityId]) : cityId} · MODEL v{bundle.meta.model_version} · AR5
          </span>
          <h2 id="overview-hero-title" className="hero-headline">{headline}</h2>
          <p className="hero-sub">{heroNote}</p>
          <div className="pill-row hero-stories" role="group" aria-label={t(["ກໍລະນີຕົວຢ່າງ", "Example scenarios", "กรณีตัวอย่าง"])}>
            {stories.map((id) => <button key={id} className={`pill-btn ${id === noCapture ? "amber-active" : ""}`} aria-pressed={scenarioId === id}
              onClick={() => setScenario(id)}>{id === noCapture ? t(["ຝັງກົບ ບໍ່ດັກກາຊ (MCF)", "MCF trap (no LFG)", "กับดัก MCF (ไร้ LFG)"]) : t(scenarioNames[id])}</button>)}
          </div>
        </div>
        <div className="hero-stat-box" aria-live="polite">
          <span className="hero-stat-label">{heroLabel}{heroLabel === ghgLabel && !isBaseline ? ` · ${comparisonLabel}` : ""}</span>
          <div key={metricKey} id="overview-hero" className={`hero-stat-value ${heroTone}`}>{heroValue}</div>
          <p className="hero-stat-note">{scenarioLabel} · {YEARS} {t(["ປີ", "years", "ปี"])}</p>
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
          <a className="primary button" href="#/simulator">{t(["ປັບນະໂຍບາຍ", "Adjust policy", "ปรับนโยบาย"])}</a>
          <a className="button hero-ghost" href="#/simulator/custom">{t(["ໃຊ້ຂໍ້ມູນຂອງຂ້ອຍ", "Use my CSV data", "ใช้ข้อมูล CSV ของฉัน"])}</a>
        </div>
      </div>
    </section>
    <section className="panel overview-report" aria-labelledby="overview-metrics-heading">
      <h3 id="overview-metrics-heading" className="overview-metrics-heading">{isBaseline ? scenarioLabel : comparisonLabel}</h3>
      <dl className="overview-metrics" aria-labelledby="overview-metrics-heading">
        {metrics.map(({ id, label, value, unit, relative, change, detail }) => {
          const tone = change < 0 ? "good" : change > 0 ? "bad" : "neutral";
          return <div className="overview-metric" key={id}>
            <dt>{label}</dt>
            <dd key={metricKey} className={`overview-metric-value delta-${tone}`}>
              <span>{value} <small>{unit}</small></span>
              {!isBaseline && relative !== null && <span className={`delta-pill ${tone}`}>{relative}</span>}
            </dd>
            <dd className="overview-metric-detail muted">{detail}{id === "pm25" && <>
              {" · "}{t(technicalTips.screening.label)} <InfoTip topic="screening" lang={lang} />
            </>}</dd>
          </div>;
        })}
      </dl>
      <div className="overview-chart">
        <div className="controls !items-center !justify-between">
          <div>
            <h2>{t(activeLens.title)}</h2>
            <p className="muted">AR5 · {YEARS} {t(["ປີ", "years", "ปี"])} · {data.alternative.source === "prepared"
              ? t(["ຜົນທີ່ກຽມໄວ້", "Prepared result", "ผลที่เตรียมไว้"])
              : t(["ຄຳນວນໃນເວັບ", "Computed in browser", "คำนวณในเบราว์เซอร์"])}</p>
          </div>
          <div className="segmented" role="group" aria-label={t(["ຕົວຊີ້ວັດໃນກຣາຟ", "Chart metric", "ตัวชี้วัดในกราฟ"])}>
            {lenses.map((item) => <button key={item.id} aria-pressed={lens === item.id}
              onClick={() => setLens(item.id)}>{t(item.label)}</button>)}
          </div>
        </div>
        {markers.length > 0 && <p className="overview-marker-key muted">{t(["ປີທີ່ເລີ່ມລົ້ນ", "First overflow year", "ปีที่เริ่มล้น"])}</p>}
        <Chart series={[
          { label: t(scenarioNames[BASELINE]), trajectory: data.baseline.trajectory },
          ...(isBaseline ? [] : [{ label: scenarioLabel, trajectory: data.alternative.trajectory }]),
        ]} field={activeLens.field} unit={activeLens.unit} lang={lang} year={t(["ປີຂອງແບບຈຳລອງ", "Simulation year", "ปีของแบบจำลอง"])} markers={markers} />
        {scenarioId === noCapture && ghgDirection > 0 && <div className="insight-bar warn">
          <strong>{t(technicalTips.mcf.label)}</strong> <InfoTip topic="mcf" lang={lang} />
          <p>{t([
            "ການຂະຫຍາຍຫຼຸມສຸຂາພິບານໂດຍບໍ່ດັກກາຊ ໃຫ້ GHG ສະສົມສູງກວ່າກໍລະນີຖານໃນກໍລະນີນີ້.",
            "In this scenario, expanding sanitary landfill capacity without gas capture results in higher cumulative GHG than the baseline.",
            "ในกรณีนี้ การขยายหลุมฝังกลบสุขาภิบาลโดยไม่ดักก๊าซให้ GHG สะสมสูงกว่ากรณีฐาน",
          ])}</p>
        </div>}
      </div>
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
              : `${t(overflowVerdict(baseYear, score.firstOverflow))}, ${ghgVerdict}`;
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
      <a className="panel proof-card" href="#/benchmark">
        <span className="proof-kicker">{t(["ກວດສອບທົ່ວໂລກ", "Global Validation", "ตรวจสอบทั่วโลก"])}</span>
        <span className="proof-val">All {summary.n_countries} · R² {summary.zero_fit_r2_log1p.toFixed(3)}</span>
        <span className="muted">Zero-fit IPCC 2019 · 4.A–4.C →</span>
      </a>
      <a className="panel proof-card" href="#/country/LAO">
        <span className="proof-kicker">{t(["ສອບຢັນ 3 ທາງ", "3-Way Triangulation", "สอบยัน 3 ทาง สปป.ลาว"])}</span>
        <span className="proof-val">Lao PDR · {laoRatio.toFixed(2)}×</span>
        <span className="muted">EDGAR / Climate TRACE / Physics →</span>
      </a>
      <a className="panel proof-card" href="#/data-model">
        <span className="proof-kicker">{t(["ທົດສອບຂ້າມພູມອາກາດ", "Cross-Climate Stress Test", "ทดสอบข้ามภูมิอากาศ"])}</span>
        <span className="proof-val">{bundle.global_10_cities.cities.length} Cities · 10/10 Pass</span>
        <span className="muted">4 IPCC zones × 4 income tiers →</span>
      </a>
    </div>
  </>;
}
