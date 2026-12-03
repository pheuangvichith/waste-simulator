import { useState } from "react";
import type { SimulationOutput } from "../engine/v2/types.ts";
import type { Lang } from "../i18n/translations.ts";
import Chart, { type Marker, type Series } from "./Chart.tsx";
import KpiStrip from "./KpiStrip.tsx";
import { localize, numberLocale, scenarioNames, technicalTips, type Copy } from "./copy.ts";
import { levels, policyIds, type Experiment, type Level, type PolicyId } from "./experiment.ts";
import { BASELINE } from "./model.ts";
import { InfoTip } from "./ui.tsx";

export const comparisonMetrics = [
  { id: "ghg", label: ["GHG", "GHG", "GHG"], title: ["GHG ສະສົມ 15 ປີ", "15-year cumulative GHG", "GHG สะสม 15 ปี"], field: "total_ghg_t_co2e", unit: "t CO₂e", annualUnit: "t CO₂e/yr" },
  { id: "overflow", label: ["ຂີ້ເຫຍື້ອລົ້ນ", "Overflow", "ขยะล้น"], title: ["ຂີ້ເຫຍື້ອລົ້ນສະສົມ 15 ປີ", "15-year landfill overflow", "ขยะล้นสะสม 15 ปี"], field: "overflow_tons_yr", unit: "t", annualUnit: "t/yr" },
  { id: "pm25", label: ["PM₂.₅ ແລ້ງ", "Dry PM₂.₅", "PM₂.₅ แล้ง"], title: ["PM₂.₅ ລະດູແລ້ງ ປີ 15", "Dry-season PM₂.₅ at Year 15", "PM₂.₅ ฤดูแล้ง ปีที่ 15"], field: "pm25_box_dry_peak_delta_c_ug_m3", unit: "µg/m³", annualUnit: "µg/m³" },
] as const;
type Metric = (typeof comparisonMetrics)[number];
type ComparisonSeries = Series & Pick<SimulationOutput, "cumulative_overflow_tons" | "first_overflow_year">;

export const levelNames: Record<Level, Copy> = { low: ["ຕ່ຳ", "Low", "ต่ำ"], mid: ["ກາງ", "Mid", "กลาง"], high: ["ສູງ", "High", "สูง"] };

export function comparisonValue(series: ComparisonSeries, metric: Metric) {
  const last = series.trajectory.at(-1)!;
  switch (metric.id) {
    case "ghg": return last.cumulative_ghg_t_co2e;
    case "overflow": return series.cumulative_overflow_tons;
    case "pm25": return last.pm25_box_dry_peak_delta_c_ug_m3;
  }
}

export function experimentSeries(experiment: Experiment, level: Level, lang: Lang, labels: Record<Exclude<PolicyId, "baseline">, Copy>): ComparisonSeries[] {
  const t = localize(lang);
  const runs = experiment.runs[level]!;
  return policyIds.map(id => ({
    label: t(id === "baseline" ? scenarioNames[BASELINE] : labels[id]),
    trajectory: runs[id].trajectory,
    cumulative_overflow_tons: runs[id].cumulative_overflow_tons,
    first_overflow_year: runs[id].first_overflow_year,
  }));
}

export function ScenarioComparison({ series, lang }: { series: ComparisonSeries[]; lang: Lang }) {
  const [lens, setLens] = useState<Metric["id"]>("ghg");
  const t = localize(lang);
  const metric = comparisonMetrics.find(item => item.id === lens) ?? comparisonMetrics[0];
  const baseline = series[0];
  const active = series[1] ?? baseline;
  const number = new Intl.NumberFormat(numberLocale(lang), { maximumFractionDigits: 2 });
  const delta = new Intl.NumberFormat(numberLocale(lang), { maximumFractionDigits: 2, signDisplay: "exceptZero" });
  const comparisonLabel = t(["ທຽບກັບກໍລະນີຖານ", "Compared with baseline", "เทียบกับกรณีฐาน"]);
  const direction = (difference: number) => difference <= -0.005 ? -1 : difference >= 0.005 ? 1 : 0;
  const tone = (difference: number) => direction(difference) < 0 ? "delta-good" : direction(difference) > 0 ? "delta-bad" : "";
  const tradeoffs = series.slice(1).flatMap(entry => {
    const changes = comparisonMetrics.map(item => ({
      label: t(item.label),
      direction: direction(comparisonValue(entry, item) - comparisonValue(baseline, item)),
    }));
    const lower = changes.filter(change => change.direction < 0).map(change => change.label);
    const higher = changes.filter(change => change.direction > 0).map(change => change.label);
    return lower.length && higher.length ? [{ label: entry.label, lower, higher }] : [];
  });
  const list = new Intl.ListFormat(lang);
  const markers: Marker[] = [];
  if (series.length <= 2) {
    const baselineYear = baseline.first_overflow_year;
    const policyYear = active.first_overflow_year;
    const yearLabel = (year: number) => t([`ປີ ${year}`, `Yr ${year}`, `ปี ${year}`]);
    if (baselineYear !== null) {
      const year = yearLabel(baselineYear);
      const label = series.length === 2 && baselineYear === policyYear
        ? t(["ທັງສອງ", "Both", "ทั้งคู่"]) : baseline.label;
      markers.push({ year: baselineYear, shortLabel: year, label: `${year} · ${label}` });
    }
    if (policyYear !== null && baselineYear !== policyYear) {
      const year = yearLabel(policyYear);
      const label = t(["ນະໂຍບາຍ", "Policy", "นโยบาย"]);
      markers.push({ year: policyYear, shortLabel: year, label: `${year} · ${label}` });
    }
  }

  return <div className="comparison-view">
    {series.length <= 2 && <KpiStrip label={series.length > 1 ? comparisonLabel : baseline.label}
      metrics={comparisonMetrics.map((item) => {
        const value = comparisonValue(active, item);
        const change = value - comparisonValue(baseline, item);
        return { id: item.id, label: t(item.title), value: number.format(value), unit: item.unit, details: <>
          {series.length > 1 && <span className={`comparison-delta ${tone(change)}`}>{delta.format(change)} {item.unit} · {comparisonLabel}</span>}
          {item.id === "pm25" && <span className="comparison-qualifier">
            {t(technicalTips.screening.label)} <InfoTip topic="screening" lang={lang} />
          </span>}
        </> };
      })} />}
    {series.length > 2 && <table className="comparison-table" aria-label={t(metric.title)}>
      <thead><tr><th scope="col">{t(["ນະໂຍບາຍ", "Policy", "นโยบาย"])}</th><th scope="col">{t(["ຜົນ", "Result", "ผลลัพธ์"])} ({metric.unit})</th></tr></thead>
      <tbody>{series.map((entry, index) => {
        const value = comparisonValue(entry, metric);
        const change = value - comparisonValue(baseline, metric);
        return <tr key={entry.label}><th scope="row">{entry.label}</th><td>
          <strong>{number.format(value)}</strong>
          {index > 0 && <small className={tone(change)}>{delta.format(change)} · {comparisonLabel}</small>}
        </td></tr>;
      })}</tbody>
    </table>}
    {metric.id === "pm25" && <p className="muted">{t([
      "ແບບຈຳລອງ Box ປະເມີນການເພີ່ມຂຶ້ນຂອງຄວາມເຂັ້ມຂຸ້ນໃນລະດູແລ້ງ ເພື່ອການຄັດກອງເບື້ອງຕົ້ນ.",
      "Screening estimate of the dry-season concentration increment from the Box model. AQI uses a separate definition.",
      "ค่าประมาณความเข้มข้นที่เพิ่มขึ้นในฤดูแล้งจากแบบจำลอง Box ใช้คัดกรองเบื้องต้น ส่วน AQI ใช้นิยามแยกกัน",
    ])}</p>}
    <Chart series={series} markers={markers} field={metric.field} unit={metric.annualUnit} lang={lang}
      year={t(["ປີຂອງແບບຈຳລອງ", "Simulation year", "ปีของแบบจำลอง"])}
      heading={<h3>{t(["ຜົນລາຍປີ", "Annual results", "ผลรายปี"])}</h3>}
      controls={<div className="segmented" role="group" aria-label={t(["ຕົວຊີ້ວັດ", "Result metric", "ตัวชี้วัดผล"])}>
        {comparisonMetrics.map(item => <button key={item.id} type="button" aria-pressed={lens === item.id} onClick={() => setLens(item.id)}>{t(item.label)}</button>)}
      </div>} />
    {tradeoffs.length > 0 && <aside className="comparison-tradeoffs">
      <h3>{t(["ຜົນທີ່ແລກກັນ", "Trade-offs against baseline", "ข้อแลกเปลี่ยนเมื่อเทียบกับกรณีฐาน"])}</h3>
      <ul>{tradeoffs.map(({ label, lower, higher }) => <li key={label}>
        <strong>{label}</strong> · {t([
          list.format(lower) + " ຫຼຸດລົງ, " + list.format(higher) + " ເພີ່ມຂຶ້ນ",
          list.format(lower) + " down, " + list.format(higher) + " up",
          list.format(lower) + " ลดลง " + list.format(higher) + " เพิ่มขึ้น",
        ])}
      </li>)}</ul>
    </aside>}
  </div>;
}

export default function Results({ experiment, lang, labels }: {
  experiment: Experiment; lang: Lang; labels: Record<Exclude<PolicyId, "baseline">, Copy>;
}) {
  const [requested, setLevel] = useState<Level>("mid");
  const level = experiment.runs[requested] ? requested : "mid";
  const t = localize(lang);
  const number = new Intl.NumberFormat(numberLocale(lang), { maximumFractionDigits: 2 });
  return <>
    <div className="comparison-toolbar result-volume">
      <div>
        <strong>{number.format(experiment.volumes[level]!)} t/day · AR5</strong>
        <p className="muted">{t(["ການທົດສອບຕາມສົມມຸດຖານປະລິມານຂີ້ເຫຍື້ອ", "Waste-volume assumption test", "ทดลองตามสมมติฐานปริมาณขยะ"])}</p>
      </div>
      <div className="segmented" role="group" aria-label={t(["ປະລິມານຂີ້ເຫຍື້ອ", "Waste volume", "ปริมาณขยะ"])}>
        {levels.filter(id => experiment.runs[id]).map(id =>
          <button key={id} type="button" aria-pressed={level === id} onClick={() => setLevel(id)}>{t(levelNames[id])}</button>)}
      </div>
    </div>
    <ScenarioComparison series={experimentSeries(experiment, level, lang, labels)} lang={lang} />
  </>;
}
