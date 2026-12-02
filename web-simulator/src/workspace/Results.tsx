import { useState } from "react";
import type { Lang } from "../i18n/translations.ts";
import Chart from "./Chart.tsx";
import { localize, scenarioNames, type Copy } from "./copy.ts";
import { levels, policyIds, type Experiment, type Level, type PolicyId } from "./experiment.ts";
import { BASELINE } from "./model.ts";

export default function Results({ experiment, lang, labels }: {
  experiment: Experiment; lang: Lang; labels: Record<Exclude<PolicyId, "baseline">, Copy>;
}) {
  const [requested, setLevel] = useState<Level>("mid");
  const level = experiment.runs[requested] ? requested : "mid";
  const runs = experiment.runs[level]!;
  const t = localize(lang);
  const number = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 });
  const delta = new Intl.NumberFormat(lang, { maximumFractionDigits: 2, signDisplay: "exceptZero" });
  const title = (id: PolicyId) => t(id === "baseline" ? scenarioNames[BASELINE] : labels[id]);
  const levelNames: Record<Level, Copy> = { low: ["ຕ່ຳ", "Low", "ต่ำ"], mid: ["ກາງ", "Mid", "กลาง"], high: ["ສູງ", "High", "สูง"] };
  const baseline = runs.baseline;
  return <>
    <p>{experiment.city.name} · {experiment.volumes[level]} t/day · AR5</p>
    <p className="muted">{t(["ການທົດສອບຕາມສົມມຸດຖານ", "Waste-volume assumption test", "ทดสอบตามสมมติฐานปริมาณขยะ"])}</p>
    <div className="controls my-3">{levels.filter((id) => experiment.runs[id]).map((id) =>
      <button key={id} aria-pressed={level === id} onClick={() => setLevel(id)}>{t(levelNames[id])}</button>)}</div>
    <div className="scroll-table"><table>
      <thead><tr><th>{t(["ນະໂຍບາຍ", "Policy", "นโยบาย"])}</th><th>GHG (t CO₂e)</th>
        <th>{t(["ຂີ້ເຫຍື້ອລົ້ນ", "Overflow", "ขยะล้น"])} (t)</th><th>PM₂.₅ (t)</th></tr></thead>
      <tbody>{policyIds.map((id) => {
        const run = runs[id];
        const keys = ["cumulative_ghg_t_co2e", "cumulative_overflow_tons", "cumulative_pm25_tons"] as const;
        return <tr key={id}><th scope="row">{title(id)}</th>{keys.map((key) =>
          <td key={key}>{number.format(run[key])}{id !== "baseline" && <small className="block">Δ {delta.format(run[key] - baseline[key])}</small>}</td>)}</tr>;
      })}</tbody>
    </table></div>
    <Chart series={policyIds.map((id) => ({ label: title(id), trajectory: runs[id].trajectory }))}
      field="total_ghg_t_co2e" unit="t CO₂e/yr" year={t(["ປີ", "Year", "ปี"])} />
    <details><summary>{t(["ຜົນລາຍປີ", "Annual results", "ผลรายปี"])}</summary><div className="scroll-table"><table>
      <thead><tr><th>{t(["ປີ", "Year", "ปี"])}</th>{policyIds.map((id) => <th key={id}>{title(id)} (t CO₂e/yr)</th>)}</tr></thead>
      <tbody>{baseline.trajectory.map((point, index) => <tr key={point.year}><th scope="row">{point.year}</th>
        {policyIds.map((id) => <td key={id}>{number.format(runs[id].trajectory[index].total_ghg_t_co2e)}</td>)}</tr>)}</tbody>
    </table></div></details>
  </>;
}
