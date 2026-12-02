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

const stories: { id: string; label: Copy }[] = [
  { id: "bau_km32_overflow", label: ["BAU · ລົ້ນປີ 6", "BAU · Yr 6 overflow", "BAU · ล้นปี 6"] },
  { id: "pwmp_sanitary_no_lfg_trap", label: ["ກັບດັກ MCF (ໄຮ້ LFG)", "MCF trap (no LFG)", "กับดัก MCF (ไร้ LFG)"] },
  { id: "integrated_zero_overflow", label: ["ທາງອອກ · ຂີ້ເຫຍື້ອລົ້ນ 0", "Zero-overflow plan", "ทางออก · ขยะล้น 0"] },
];

function firstOverflowYear(trajectory: TrajectoryPoint[]) {
  const hit = trajectory.find((pt) => pt.year > 0 && pt.overflow_tons_yr > 0);
  return hit ? hit.year : null;
}

function cumulativeSum(trajectory: TrajectoryPoint[], field: "total_ghg_t_co2e" | "overflow_tons_yr") {
  return trajectory.filter((pt) => pt.year > 0).reduce((acc, pt) => acc + pt[field], 0);
}

export default function Overview(props: PageProps) {
  const { bundle, lang, cityId, scenarioId, setScenario } = props;
  const [lens, setLens] = useState<Lens>("ghg");
  const t = localize(lang);
  const data = useMemo(() => ({
    baseline: presetResult(bundle, cityId, BASELINE),
    policy: presetResult(bundle, cityId, scenarioId),
  }), [bundle, cityId, scenarioId]);

  const activeLens = lenses.find((item) => item.id === lens) ?? lenses[0];
  const last = data.policy.trajectory.at(-1)!;
  const base = data.baseline.trajectory.at(-1)!;
  const baseCumGhg = cumulativeSum(data.baseline.trajectory, "total_ghg_t_co2e");
  const polCumGhg = cumulativeSum(data.policy.trajectory, "total_ghg_t_co2e");
  const cumGhgDelta = polCumGhg - baseCumGhg;
  const yr15GhgDelta = last.total_ghg_t_co2e - base.total_ghg_t_co2e;
  const baseCumOv = cumulativeSum(data.baseline.trajectory, "overflow_tons_yr");
  const polCumOv = cumulativeSum(data.policy.trajectory, "overflow_tons_yr");
  const cumOvDelta = polCumOv - baseCumOv;
  const baseOvYr = firstOverflowYear(data.baseline.trajectory);
  const polOvYr = firstOverflowYear(data.policy.trajectory);
  const basePm = base.pm25_box_dry_peak_delta_c_ug_m3;
  const polPm = last.pm25_box_dry_peak_delta_c_ug_m3;
  const pmDelta = polPm - basePm;
  const pctBadge = (delta: number, denom: number) => denom > 1e-6 ? `${delta > 0 ? "+" : ""}${((delta / denom) * 100).toFixed(1)}%` : "0%";
  const summary = bundle.validation_126.summary;
  const laoRatio = bundle.triangulation_lao.v2_zero_fit_physics_national_t_km2_yr / Math.max(bundle.triangulation_lao.edgar_ar5_national_t_km2_yr, 1e-6);

  const fmtSigned = new Intl.NumberFormat(lang, { maximumFractionDigits: 0, signDisplay: "exceptZero" });
  const fmtPm = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 });
  const fmtPmDelta = new Intl.NumberFormat(lang, { maximumFractionDigits: 2, signDisplay: "exceptZero" });

  const markers: Marker[] = [];
  if (baseOvYr !== null) {
    markers.push({ year: baseOvYr, label: t([`ປີ ${baseOvYr}: ຫຼຸມເຕັມ (BAU)`, `Yr ${baseOvYr}: Full (BAU)`, `ปี ${baseOvYr}: หลุมเต็ม (BAU)`]), color: "#ad6a17" });
  }
  if (scenarioId !== BASELINE && polOvYr !== null && polOvYr !== baseOvYr) {
    markers.push({ year: polOvYr, label: t([`ປີ ${polOvYr}: ລົ້ນ`, `Yr ${polOvYr}: Overflow`, `ปี ${polOvYr}: ล้น`]), color: "#147d64" });
  }

  const insight = scenarioId === "pwmp_sanitary_no_lfg_trap"
    ? { tone: "warn", text: t([
      "ກັບດັກ MCF: ການຂະຫຍາຍຫຼຸມສຸຂາພິບານ (MCF 0.8→1.0) ໂດຍບໍ່ຕິດລະບົບດັກກາຊ LFG ເຮັດໃຫ້ GHG ສູງກວ່າກໍລະນີຖານ.",
      "MCF trap: Expanding a sanitary cell (MCF 0.8→1.0) without LFG capture increases GHG above baseline.",
      "กับดัก MCF: การขยายหลุมสุขาภิบาล (MCF 0.8→1.0) โดยไม่ติดระบบดักก๊าซ LFG ทำให้ GHG สูงกว่ากรณีฐาน",
    ]) }
    : scenarioId === "integrated_zero_overflow"
      ? { tone: "", text: t([
        "ແຜນບູລະນາການ + ຂະຫຍາຍເຟສ 2 ຫຼຸດຂີ້ເຫຍື້ອລົ້ນເຫຼືອ 0 ຕັນ ຕະຫຼອດ 15 ປີ ແລະ ຫຼຸດ PM₂.₅ ລະດູແລ້ງໄດ້ຫຼາຍທີ່ສຸດ.",
        "Integrated diversion + LFG + Phase-2 capacity eliminates landfill overflow (0 t) over 15 years and cuts dry-season PM₂.₅ sharply.",
        "แผนบูรณาการ + LFG + ขยายเฟส 2 ลดขยะล้นเป็น 0 ตันตลอด 15 ปี และลดฝุ่น PM₂.₅ ฤดูแล้งได้มากที่สุด",
      ]) }
      : scenarioId === BASELINE
        ? { tone: "danger", text: baseOvYr !== null
          ? t([`ກໍລະນີຖານ: ຫຼຸມຝັງກົບເຕັມໃນປີ ${baseOvYr} ຂີ້ເຫຍື້ອລົ້ນໄປເຜົາແລະຖິ້ມເປີດໂລ່ງ.`, `Baseline: Landfill reaches capacity in Year ${baseOvYr}, diverting overflow to open burning and dumping.`, `กรณีฐาน: หลุมฝังกลบเต็มในปีที่ ${baseOvYr} ขยะล้นถูกระบายไปเผาและทิ้งเปิดโล่ง`])
          : t(["ກໍລະນີຖານ: ຕິດຕາມແນວໂນ້ມ GHG ແລະ PM₂.₅ ຕະຫຼອດ 15 ປີ.", "Baseline: 15-year GHG and PM₂.₅ trajectory under current routing.", "กรณีฐาน: แนวโน้ม GHG และ PM₂.₅ ตลอด 15 ปีตามระบบปัจจุบัน"]) }
        : { tone: "", text: t([
          "ເລື່ອນປີຂີ້ເຫຍື້ອລົ້ນ ແລະ ຫຼຸດ GHG ສະສົມ 15 ປີທຽບກັບກໍລະນີຖານ — ກົດປັບນະໂຍບາຍເພື່ອທົດລອງເພີ່ມ.",
          "Delays landfill overflow and lowers 15-year cumulative GHG versus baseline — adjust levers to test further reductions.",
          "เลื่อนปีหลุมเต็มและลด GHG สะสม 15 ปีเทียบกรณีฐาน — กดปรับนโยบายเพื่อทดลองต่อได้",
        ]) };

  const ghgClass = cumGhgDelta < -1 ? "delta-good" : cumGhgDelta > 1 ? "delta-bad" : "";
  const ovClass = cumOvDelta < -1 ? "delta-good" : cumOvDelta > 1 ? "delta-bad" : "";
  const pmClass = pmDelta < -0.005 ? "delta-good" : pmDelta > 0.005 ? "delta-bad" : "";
  const fmtYear = (yr: number | null) => yr === null ? t(["ບໍ່ລົ້ນ", "None", "ไม่ล้น"]) : t([`ປີ ${yr}`, `Yr ${yr}`, `ปี ${yr}`]);

  return <>
    <section className="panel controls"><Selections {...props} />
      <a className="primary button" href="#/simulator">{t(["ປັບນະໂຍບາຍ", "Adjust policy", "ปรับนโยบาย"])}</a>
      <a href="#/simulator/custom">{t(["ໃຊ້ຂໍ້ມູນຂອງຂ້ອຍ", "Use my data", "ใช้ข้อมูลของฉัน"])}</a>
    </section>
    <div className="dashboard-grid">
      <section className="panel">
        <div className="controls !items-center !justify-between">
          <div>
            <h2>{t(activeLens.title)}</h2>
            <p className="muted">AR5 · {YEARS} {t(["ປີ", "years", "ปี"])} · {data.policy.source === "prepared"
              ? t(["ຜົນທີ່ກຽມໄວ້", "Prepared result", "ผลที่เตรียมไว้"])
              : t(["ຄຳນວນໃນເວັບ", "Computed in browser", "คำนวณในเบราว์เซอร์"])}</p>
          </div>
          <div className="segmented" role="group" aria-label="Chart metric">
            {lenses.map((item) => <button key={item.id} aria-pressed={lens === item.id}
              onClick={() => setLens(item.id)}>{t(item.label)}</button>)}
          </div>
        </div>
        <div className="pill-row" role="group" aria-label="Key story scenarios">
          <span className="muted">{t(["ກໍລະນີຫຼັກ:", "Stories:", "ประเด็นหลัก:"])}</span>
          {stories.map((story) => <button key={story.id} className="pill-btn" aria-pressed={scenarioId === story.id}
            onClick={() => setScenario(story.id)}>{t(story.label)}</button>)}
        </div>
        <Chart series={[
          { label: t(scenarioNames[BASELINE]), trajectory: data.baseline.trajectory },
          ...(scenarioId === BASELINE ? [] : [{ label: t(scenarioNames[scenarioId]), trajectory: data.policy.trajectory }]),
        ]} field={activeLens.field} unit={activeLens.unit} year={t(["ປີ", "Year", "ปี"])} markers={markers} />
        <p className={`insight-bar ${insight.tone}`}>{insight.text}</p>
      </section>
      <section className="panel">
        <h2>{t(["ທຽບກັບກໍລະນີຖານ", "Compared with baseline", "เทียบกับกรณีฐาน"])}</h2>
        <p className="muted">{t(["ສະສົມ 15 ປີ & ປີສຸດທ້າຍ", "15-year cumulative & Year 15", "สะสม 15 ปี และปีที่ 15"])}</p>
        <div className="metric-stack">
          <div className="metric-card">
            <span className="metric-label">GHG ({t(["ສະສົມ 15 ປີ", "15-yr cumulative", "สะสม 15 ปี"])})</span>
            <div className={`metric-val ${ghgClass}`}>
              <span>{cumGhgDelta < -1 ? "↓ " : cumGhgDelta > 1 ? "↑ " : ""}{fmtSigned.format(cumGhgDelta)} <small>t CO₂e</small></span>
              <span className={`delta-pill ${cumGhgDelta < -1 ? "good" : cumGhgDelta > 1 ? "bad" : "neutral"}`}>{pctBadge(cumGhgDelta, baseCumGhg)}</span>
            </div>
            <small className="muted">{t(["ປີ 15", "Yr 15", "ปี 15"])}: {fmtSigned.format(yr15GhgDelta)} t CO₂e/yr</small>
          </div>
          <div className="metric-card">
            <span className="metric-label">{t(["ຂີ້ເຫຍື້ອລົ້ນ", "Landfill overflow", "ขยะล้นหลุม"])}</span>
            <div className={`metric-val ${ovClass}`}>
              <span>{cumOvDelta < -1 ? "↓ " : cumOvDelta > 1 ? "↑ " : ""}{fmtSigned.format(cumOvDelta)} <small>t ({YEARS}y)</small></span>
              <span className={`delta-pill ${cumOvDelta < -1 ? "good" : cumOvDelta > 1 ? "bad" : "neutral"}`}>{pctBadge(cumOvDelta, baseCumOv)}</span>
            </div>
            <small className="muted">{t(["ປີທີ່ລົ້ນ", "Overflow year", "ปีที่ล้น"])}: {fmtYear(baseOvYr)} → {fmtYear(polOvYr)}</small>
          </div>
          <div className="metric-card">
            <span className="metric-label">{t(["PM₂.₅ ລະດູແລ້ງ (ຄັດກອງ)", "Dry-season PM₂.₅ (screening)", "PM₂.₅ ฤดูแล้ง (คัดกรอง)"])}</span>
            <div className={`metric-val ${pmClass}`}>
              <span>{pmDelta < -0.005 ? "↓ " : pmDelta > 0.005 ? "↑ " : ""}{fmtPmDelta.format(pmDelta)} <small>µg/m³</small></span>
              <span className={`delta-pill ${pmDelta < -0.005 ? "good" : pmDelta > 0.005 ? "bad" : "neutral"}`}>{pctBadge(pmDelta, basePm)}</span>
            </div>
            <small className="muted">{fmtPm.format(basePm)} → {fmtPm.format(polPm)} µg/m³ · {t(["ບໍ່ແມ່ນ AQI", "Not AQI", "ไม่ใช่ AQI"])}</small>
          </div>
        </div>
      </section>
    </div>
    <div className="cards">
      <a className="panel" href="#/data-model"><h2>{t(routes[7][1])}</h2>{t(["ທັງໝົດ 126 ປະເທດ (4.A–4.C)", "All 126 (4.A–4.C)", "ทั้งหมด 126 ประเทศ (4.A–4.C)"])} · R² = {summary.zero_fit_r2_log1p.toFixed(3)} · LAO {laoRatio.toFixed(2)}× →</a>
      <a className="panel" href="#/simulator"><h2>{t(["ກໍລະນີທີ່ກຽມໄວ້", "Prepared scenarios", "กรณีที่เตรียมไว้"])}</h2>{t(["ເບິ່ງຂໍ້ມູນ", "Inspect inputs", "ดูข้อมูลตั้งต้น"])} →</a>
    </div>
  </>;
}
