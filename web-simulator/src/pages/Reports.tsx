import Chart from "../workspace/Chart.tsx";
import Results from "../workspace/Results.tsx";
import { comparisonLabels } from "../workspace/copy.ts";
import { localize, scenarioNames } from "../workspace/copy.ts";
import { download, presetResult, presetPolicy, BASELINE } from "../workspace/model.ts";
import { Dialog } from "../workspace/ui.tsx";
import type { PageProps } from "../workspace/types.ts";
import { useMemo, useState } from "react";

export default function Reports({ experiment, lang, bundle, cityId, scenarioId, path, presetComparison }: PageProps) {
  const t = localize(lang);
  const [source, setSource] = useState(path === "/reports/selection" && presetComparison ? "selection" : experiment ? "custom" : "preset");
  const preset = useMemo(() => ({
    city: bundle.city_presets[cityId],
    policy: presetPolicy(bundle, cityId, scenarioId),
    baselinePolicy: presetPolicy(bundle, cityId, BASELINE),
    gwp: "AR5" as const,
    baseline: presetResult(bundle, cityId, BASELINE),
    alternative: presetResult(bundle, cityId, scenarioId),
  }), [bundle, cityId, scenarioId]);
  const header = ["model_version", "gwp", "level", "policy", "year", "ghg_t_co2e",
    "ghg_delta_t_co2e", "overflow_tons", "overflow_delta_tons", "pm25_kg_km2_yr", "pm25_delta_kg_km2_yr"];
  const filename = "waste-simulator-results";
  const version = bundle.meta.model_version;
  const selected = source === "custom" && experiment ? experiment :
    source === "selection" && presetComparison ? presetComparison : preset;
  function csv() {
    const rows: (string | number)[][] = [header];
    function addRows(level: string, policy: string, gwp: string,
      values: typeof preset.baseline.trajectory, baseline: typeof values) {
      values.forEach((point, index) => {
        const base = baseline[index];
        rows.push([version, gwp, level, policy, point.year,
          point.total_ghg_t_co2e, point.total_ghg_t_co2e - base.total_ghg_t_co2e,
          point.overflow_tons_yr, point.overflow_tons_yr - base.overflow_tons_yr,
          point.pm25_loading_kg_km2_yr, point.pm25_loading_kg_km2_yr - base.pm25_loading_kg_km2_yr]);
      });
    }
    if ("runs" in selected) {
      for (const [level, runs] of Object.entries(selected.runs)) {
        for (const [policy, run] of Object.entries(runs)) {
          addRows(level, policy, run.gwp_profile, run.trajectory, runs.baseline.trajectory);
        }
      }
    } else {
      addRows(source, "baseline", selected.gwp, selected.baseline.trajectory, selected.baseline.trajectory);
      if (selected.policy.scenario_id !== selected.baselinePolicy.scenario_id) {
        addRows(source, selected.policy.scenario_id, selected.gwp, selected.alternative.trajectory, selected.baseline.trajectory);
      }
    }
    download(filename + ".csv", "\uFEFF" + rows.map((row) => row.join(",")).join("\r\n"), "text/csv;charset=utf-8");
  }
  const activeGwp = "gwp" in selected ? selected.gwp : "AR5";
  return <section className="panel">
    <h2>{t(["ກວດຊຸດຜົນ", "Review export", "ตรวจชุดผลก่อนส่งออก"])}</h2>
    <label>{t(["ຊຸດຜົນ", "Result set", "ชุดผล"])}
      <select value={source} onChange={(event) => setSource(event.target.value)}>
        <option value="preset">{t(["ໂປຣໄຟລ໌ທີ່ເລືອກ", "Selected preset", "โปรไฟล์ที่เลือก"])}</option>
        {presetComparison && <option value="selection">{t(["ຜົນປຽບທຽບທີ່ເລືອກ", "Selected comparison", "ผลเปรียบเทียบที่เลือก"])}</option>}
        {experiment && <option value="custom">{t(["ຜົນຈຳລອງລ່າສຸດ", "Latest custom run", "ผลจำลองล่าสุด"])}</option>}
      </select>
    </label>
    <p className="my-3">{selected.city.name} · {"gwp" in selected ? selected.gwp : "AR5"} · v{version} · {"policy" in selected ? (scenarioNames[selected.policy.scenario_id] ? t(scenarioNames[selected.policy.scenario_id]) : selected.policy.scenario_id) : Object.keys(selected.runs).join(" / ")}</p>
    <details><summary>{t(["ຂໍ້ມູນຕັ້ງຕົ້ນ", "Inputs and assumptions", "ข้อมูลตั้งต้นและสมมติฐาน"])}</summary>
      <pre className="scroll-table text-xs">{JSON.stringify({ city: selected.city,
        parameters: "policy" in selected ? selected.policy : selected.assumptions }, null, 2)}</pre></details>
    {"runs" in selected ? <Results experiment={selected} lang={lang} labels={comparisonLabels} /> :
      <Chart series={[
        { label: t(scenarioNames[BASELINE]), trajectory: selected.baseline.trajectory },
        { label: t(["ທາງເລືອກ", "Alternative", "ทางเลือก"]), trajectory: selected.alternative.trajectory },
      ]} field="total_ghg_t_co2e" unit="t CO₂e/yr" year={t(["ປີ", "Year", "ปี"])} />}
    <Dialog title={t(["ເລືອກໄຟລ໌", "Choose export format", "เลือกไฟล์ส่งออก"])} close={t(["ປິດ", "Close", "ปิด"])}>
      <div className="controls">
        <button onClick={csv}>CSV</button>
        <button onClick={() => { (document.querySelector("dialog[open]") as HTMLDialogElement | null)?.close(); window.print(); }}>
          {t(["ພິມ / PDF", "Print / PDF", "พิมพ์ / PDF"])}
        </button>
        <button onClick={() => download(filename + ".json", JSON.stringify({ version, gwp: activeGwp, ...selected }, null, 2), "application/json")}>JSON</button>
      </div>
    </Dialog>
  </section>;
}
