import { useMemo, useState } from "react";
import type { TrajectoryPoint } from "../engine/v2/types.ts";
import Chart, { type Marker } from "../workspace/Chart.tsx";
import { localize, routes, scenarioNames, type Copy } from "../workspace/copy.ts";
import { BASELINE, presetResult, YEARS } from "../workspace/model.ts";
import { Selections } from "../workspace/ui.tsx";
import type { PageProps } from "../workspace/types.ts";

type Lens = "ghg" | "overflow" | "pm25";

const lenses: { id: Lens; label: Copy; title: Copy; field: keyof TrajectoryPoint; unit: string }[] = [
  { id: "ghg", label: ["GHG", "GHG", "GHG"], title: ["ການປ່ອຍ GHG ລາຍປີ", "Annual GHG emissions", "การปล่อย GHG รายปี"], field: "total_ghg_t_co2e", unit: "t CO₂e/yr" },
  { id: "overflow", label: ["ຂີ້ເຫຍື້ອລົ້ນ", "Overflow", "ขยะล้น"], title: ["ຂີ້ເຫຍື້ອລົ້ນຫຼຸມຝັງກົບລາຍປີ", "Annual landfill overflow", "ปริมาณขยะล้นหลุมรายปี"], field: "overflow_tons_yr", unit: "t/yr" },
  { id: "pm25", label: ["PM₂.₅ ແລ້ງ", "Dry PM₂.₅", "PM₂.₅ แล้ง"], title: ["PM₂.₅ ລະດູແລ້ງ (ລະດັບຄັດກອງ)", "Dry-season PM₂.₅ (screening)", "PM₂.₅ ฤดูแล้ง (ระดับคัดกรอง)"], field: "pm25_box_dry_peak_delta_c_ug_m3", unit: "µg/m³" },
];

const noCapture = "pwmp_sanitary_no_lfg_trap";
const stories = [BASELINE, noCapture, "integrated_zero_overflow"];

function summarize(trajectory: TrajectoryPoint[]) {
  const years = trajectory.filter((point) => point.year > 0);
  return {
    ghg: years.reduce((total, point) => total + point.total_ghg_t_co2e, 0),
    overflow: years.reduce((total, point) => total + point.overflow_tons_yr, 0),
    firstOverflow: years.find((point) => point.overflow_tons_yr > 1e-6)?.year ?? null,
    last: trajectory.at(-1)!,
  };
}

export default function Overview(props: PageProps) {
  const { bundle, lang, cityId, scenarioId, setScenario } = props;
  const [lens, setLens] = useState<Lens>("ghg");
  const t = localize(lang);
  const data = useMemo(() => {
    const baseline = presetResult(bundle, cityId, BASELINE);
    const alternative = scenarioId === BASELINE ? baseline : presetResult(bundle, cityId, scenarioId);
    return { baseline, alternative, base: summarize(baseline.trajectory), result: summarize(alternative.trajectory) };
  }, [bundle, cityId, scenarioId]);

  const { base, result } = data;
  const ghgDelta = result.ghg - base.ghg;
  const overflowDelta = result.overflow - base.overflow;
  const basePm = base.last.pm25_box_dry_peak_delta_c_ug_m3;
  const resultPm = result.last.pm25_box_dry_peak_delta_c_ug_m3;
  const pmDelta = resultPm - basePm;
  const activeLens = lenses.find((item) => item.id === lens) ?? lenses[0];
  const isBaseline = scenarioId === BASELINE;
  const scenarioLabel = t(scenarioNames[scenarioId]);

  const signDisplay = isBaseline ? "auto" : "exceptZero";
  const fmt = new Intl.NumberFormat(lang, { maximumFractionDigits: 0, signDisplay });
  const fmtPm = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 });
  const fmtPmDelta = new Intl.NumberFormat(lang, { maximumFractionDigits: 2, signDisplay });
  const percent = new Intl.NumberFormat(lang, { style: "percent", maximumFractionDigits: 1, signDisplay: "exceptZero" });
  const pct = (delta: number, denominator: number) => denominator > 1e-6 ? percent.format(delta / denominator) : null;
  const year = (value: number) => t([`ປີ ${value}`, `Year ${value}`, `ปี ${value}`]);
  const noOverflow = t(["ບໍ່ລົ້ນ", "No overflow", "ไม่ล้น"]);
  const ghgLabel = t([`GHG ສະສົມ ${YEARS} ປີ`, `${YEARS}-year cumulative GHG`, `GHG สะสม ${YEARS} ปี`]);
  const overflowLabel = t(["ປີທີ່ຂີ້ເຫຍື້ອເລີ່ມລົ້ນ", "First year of landfill overflow", "ปีที่ขยะเริ่มล้น"]);

  let heroLabel = ghgLabel;
  let heroValue = pct(ghgDelta, base.ghg) ?? `${fmt.format(ghgDelta)} t CO₂e`;
  let heroNote = t([
    `ທັງສອງກໍລະນີບໍ່ພົບຂີ້ເຫຍື້ອລົ້ນພາຍໃນ ${YEARS} ປີຂອງແບບຈຳລອງ.`,
    `Neither scenario overflows within ${YEARS} years of the simulation.`,
    `ทั้งสองกรณีไม่พบขยะล้นภายใน ${YEARS} ปีของแบบจำลอง`,
  ]);
  const baseYear = base.firstOverflow;
  const policyYear = result.firstOverflow;

  if (baseYear !== null || policyYear !== null) {
    heroLabel = overflowLabel;
    heroValue = `${baseYear === null ? noOverflow : year(baseYear)} → ${policyYear === null ? noOverflow : year(policyYear)}`;

    if (policyYear === null) {
      heroNote = t([
        `ທາງເລືອກບໍ່ພົບຂີ້ເຫຍື້ອລົ້ນພາຍໃນ ${YEARS} ປີຂອງແບບຈຳລອງ.`,
        `The alternative does not overflow within ${YEARS} years of the simulation.`,
        `ทางเลือกไม่พบขยะล้นภายใน ${YEARS} ปีของแบบจำลอง`,
      ]);
    } else if (baseYear === null) {
      heroValue = year(policyYear);
      heroNote = t([
        `ທາງເລືອກເລີ່ມລົ້ນ ສ່ວນກໍລະນີຖານບໍ່ພົບຂີ້ເຫຍື້ອລົ້ນພາຍໃນ ${YEARS} ປີ.`,
        `Overflow occurs in the alternative. The baseline does not overflow within ${YEARS} years.`,
        `ทางเลือกเริ่มล้น ส่วนกรณีฐานไม่พบขยะล้นภายใน ${YEARS} ปี`,
      ]);
    } else if (baseYear === policyYear) {
      heroValue = year(baseYear);
      heroNote = t(["ທັງສອງກໍລະນີເລີ່ມລົ້ນໃນປີດຽວກັນ.", "Overflow starts in the same year in both scenarios.", "ทั้งสองกรณีเริ่มล้นในปีเดียวกัน"]);
    } else {
      const difference = Math.abs(policyYear - baseYear);
      heroNote = policyYear > baseYear
        ? t([`ຂີ້ເຫຍື້ອເລີ່ມລົ້ນຊ້າລົງ ${difference} ປີ ທຽບກັບກໍລະນີຖານ.`, `Overflow starts ${difference} ${difference === 1 ? "year" : "years"} later than the baseline.`, `ขยะเริ่มล้นช้าลง ${difference} ปี เทียบกับกรณีฐาน`])
        : t([`ຂີ້ເຫຍື້ອເລີ່ມລົ້ນໄວຂຶ້ນ ${difference} ປີ ທຽບກັບກໍລະນີຖານ.`, `Overflow starts ${difference} ${difference === 1 ? "year" : "years"} earlier than the baseline.`, `ขยะเริ่มล้นเร็วขึ้น ${difference} ปี เทียบกับกรณีฐาน`]);
    }
  }

  if (isBaseline) {
    heroValue = baseYear === null ? `${fmt.format(base.ghg)} t CO₂e` : year(baseYear);
    heroNote = t(["ກຳລັງເບິ່ງກໍລະນີຖານ. ເລືອກນະໂຍບາຍເພື່ອປຽບທຽບ.", "Viewing the baseline. Choose a policy to compare.", "กำลังดูกรณีฐาน เลือกนโยบายเพื่อเปรียบเทียบ"]);
  }

  const markers: Marker[] = [];
  if (baseYear !== null) {
    const markerLabel = !isBaseline && baseYear === policyYear
      ? t(["ທັງສອງ", "Both", "ทั้งคู่"])
      : t(["ຖານ", "Baseline", "ฐาน"]);
    markers.push({ year: baseYear, label: `${year(baseYear)} · ${markerLabel}` });
  }
  if (policyYear !== null && policyYear !== baseYear) {
    markers.push({ year: policyYear, label: `${year(policyYear)} · ${t(["ນະໂຍບາຍ", "Policy", "นโยบาย"])}` });
  }

  const summary = bundle.validation_126.summary;
  const laoRatio = bundle.triangulation_lao.v2_zero_fit_physics_national_t_km2_yr / Math.max(bundle.triangulation_lao.edgar_ar5_national_t_km2_yr, 1e-6);
  const cumulativeUnit = t([`ສະສົມ ${YEARS} ປີ`, `${YEARS}-year total`, `สะสม ${YEARS} ปี`]);
  const finalYear = year(YEARS);
  const lastGhg = isBaseline ? base.last.total_ghg_t_co2e : result.last.total_ghg_t_co2e - base.last.total_ghg_t_co2e;
  const pmComparison = isBaseline ? fmtPm.format(basePm) : `${fmtPm.format(basePm)} → ${fmtPm.format(resultPm)}`;
  const metrics = [
    { id: "ghg", label: ghgLabel, value: fmt.format(isBaseline ? base.ghg : ghgDelta), unit: "t CO₂e", relative: pct(ghgDelta, base.ghg), delta: ghgDelta, nearZero: 0.5,
      detail: `${finalYear} · ${fmt.format(lastGhg)} t CO₂e/yr` },
    { id: "overflow", label: t(["ຂີ້ເຫຍື້ອລົ້ນຫຼຸມ", "Landfill overflow", "ขยะล้นหลุม"]), value: fmt.format(isBaseline ? base.overflow : overflowDelta), unit: "t", relative: pct(overflowDelta, base.overflow), delta: overflowDelta, nearZero: 0.5,
      detail: cumulativeUnit },
    { id: "pm25", label: t(["PM₂.₅ ລະດູແລ້ງ", "Dry-season PM₂.₅", "PM₂.₅ ฤดูแล้ง"]), value: fmtPmDelta.format(isBaseline ? basePm : pmDelta), unit: "µg/m³", relative: pct(pmDelta, basePm), delta: pmDelta, nearZero: 0.005,
      detail: `${finalYear} · ${pmComparison} µg/m³ · ${t(["ລະດັບຄັດກອງ", "Screening level", "ระดับคัดกรอง"])}` },
  ];
  const comparisonLabel = t(["ທຽບກັບກໍລະນີຖານ", "Compared with baseline", "เทียบกับกรณีฐาน"]);

  return <>
    <section className="panel overview-controls">
      <Selections {...props} />
      <div className="overview-actions">
        <a className="primary button" href="#/simulator">{t(["ປັບນະໂຍບາຍ", "Adjust policy", "ปรับนโยบาย"])}</a>
        <a href="#/simulator/custom">{t(["ໃຊ້ຂໍ້ມູນຂອງຂ້ອຍ", "Use my data", "ใช้ข้อมูลของฉัน"])}</a>
      </div>
    </section>
    <section className="panel overview-report" aria-labelledby="overview-hero">
      <div className="overview-lead" aria-live="polite">
        <p className="overview-hero-label">{heroLabel}{heroLabel === ghgLabel && !isBaseline ? ` · ${comparisonLabel}` : ""}</p>
        <h2 id="overview-hero" className="overview-hero-value">{heroValue}</h2>
        <p className="overview-hero-note">{heroNote}</p>
      </div>
      <h3 id="overview-metrics-heading" className="overview-metrics-heading">{isBaseline ? scenarioLabel : comparisonLabel}</h3>
      <dl className="overview-metrics" aria-labelledby="overview-metrics-heading">
        {metrics.map(({ id, label, value, unit, relative, delta, nearZero, detail }) => {
          const tone = delta < -nearZero ? "good" : delta > nearZero ? "bad" : "neutral";
          return <div className="overview-metric" key={id}>
            <dt>{label}</dt>
            <dd className={`overview-metric-value delta-${tone}`}>
              <span>{value} <small>{unit}</small></span>
              {!isBaseline && relative !== null && <span className={`delta-pill ${tone}`}>{relative}</span>}
            </dd>
            <dd className="overview-metric-detail muted">{detail}</dd>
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
        ]} field={activeLens.field} unit={activeLens.unit} year={t(["ປີຂອງແບບຈຳລອງ", "Simulation year", "ปีของแบบจำลอง"])} markers={markers} />
        {scenarioId === noCapture && ghgDelta > 0.5 && <p className="insight-bar warn">{t([
          "ກັບດັກ MCF: ການຂະຫຍາຍຫຼຸມສຸຂາພິບານໂດຍບໍ່ດັກກາຊ ໃຫ້ GHG ສະສົມສູງກວ່າກໍລະນີຖານໃນກໍລະນີນີ້.",
          "MCF trap: In this scenario, expanding sanitary landfill capacity without gas capture results in higher cumulative GHG than the baseline.",
          "กับดัก MCF: ในกรณีนี้ การขยายหลุมฝังกลบสุขาภิบาลโดยไม่ดักก๊าซให้ GHG สะสมสูงกว่ากรณีฐาน",
        ])}</p>}
        <div className="pill-row" role="group" aria-label={t(["ກໍລະນີຕົວຢ່າງ", "Example scenarios", "กรณีตัวอย่าง"])}>
          <span className="muted">{t(["ກໍລະນີຕົວຢ່າງ", "Example scenarios", "กรณีตัวอย่าง"])}</span>
          {stories.map((id) => <button key={id} className="pill-btn" aria-pressed={scenarioId === id}
            onClick={() => setScenario(id)}>{id === noCapture ? t(["ຝັງກົບ ບໍ່ດັກກາຊ", "Landfill without gas capture", "ฝังกลบไม่ดักก๊าซ"]) : t(scenarioNames[id])}</button>)}
        </div>
      </div>
    </section>
    <div className="cards">
      <a className="panel" href="#/data-model"><h2>{t(routes[7][1])}</h2>{t(["ທັງໝົດ 126 ປະເທດ (4.A–4.C)", "All 126 (4.A–4.C)", "ทั้งหมด 126 ประเทศ (4.A–4.C)"])} · R² = {summary.zero_fit_r2_log1p.toFixed(3)} · LAO {laoRatio.toFixed(2)}×</a>
      <a className="panel" href="#/simulator"><h2>{t(["ກໍລະນີທີ່ກຽມໄວ້", "Prepared scenarios", "กรณีที่เตรียมไว้"])}</h2>{t(["ເບິ່ງຂໍ້ມູນ", "Inspect inputs", "ดูข้อมูลตั้งต้น"])}</a>
    </div>
  </>;
}
