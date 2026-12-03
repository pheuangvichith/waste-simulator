import { useMemo, useState } from "react";
import Results, { comparisonMetrics, comparisonValue, experimentSeries, levelNames, ScenarioComparison } from "../workspace/Results.tsx";
import { cityNames, comparisonLabels, inputNames, localize, numberLocale, scenarioNames } from "../workspace/copy.ts";
import { draftFrom, fields, levels } from "../workspace/experiment.ts";
import { BASELINE, download, presetPolicy, presetResult } from "../workspace/model.ts";
import { Dialog } from "../workspace/ui.tsx";
import type { PageProps } from "../workspace/types.ts";

export default function Reports({ experiment, experimentDraft, lang, bundle, cityId, scenarioId, path, presetComparison }: PageProps) {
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
  const units = {
    city: Object.fromEntries(fields.map(([name, unit]) => [name, unit === "%" ? "fraction" : unit])),
    volumes: "t/day",
    assumptions: { collection: "%", burning: "%", capture: "%" },
    results: {
      total_ghg_t_co2e: "t CO₂e/yr", cumulative_ghg_t_co2e: "t CO₂e",
      overflow_tons_yr: "t/yr", cumulative_overflow_tons: "t", pm25_loading_kg_km2_yr: "kg/km²/yr",
      pm25_box_dry_peak_delta_c_ug_m3: "µg/m³",
    },
  };
  const header = ["model_version", "gwp", "level", "policy", "year", "ghg_t_co2e",
    "ghg_delta_t_co2e", "overflow_tons", "overflow_delta_tons", "pm25_kg_km2_yr", "pm25_delta_kg_km2_yr",
    "dry_pm25_box_ug_m3", "dry_pm25_box_delta_ug_m3"];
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
          point.pm25_loading_kg_km2_yr, point.pm25_loading_kg_km2_yr - base.pm25_loading_kg_km2_yr,
          point.pm25_box_dry_peak_delta_c_ug_m3, point.pm25_box_dry_peak_delta_c_ug_m3 - base.pm25_box_dry_peak_delta_c_ug_m3]);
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

  const number = new Intl.NumberFormat(numberLocale(lang), { maximumSignificantDigits: 12 });
  const shortNumber = new Intl.NumberFormat(numberLocale(lang), { maximumFractionDigits: 2 });
  const gwp = "gwp" in selected ? selected.gwp : "AR5";
  const profileId = selected.city.preset_id;
  const title = cityNames[profileId] ? t(cityNames[profileId]) : selected.city.name;
  const baseline = t(scenarioNames[BASELINE]);
  const policyId = "policy" in selected ? selected.policy.scenario_id : null;
  const basePolicyId = policyId?.replace(/_adjusted$/, "");
  const policyName = basePolicyId && scenarioNames[basePolicyId] ? t(scenarioNames[basePolicyId]) :
    "policy" in selected ? selected.policy.label : "";
  const adjusted = policyId?.endsWith("_adjusted");
  const alternative = adjusted ? policyName + " · " + t(["ປັບແລ້ວ", "Adjusted", "ปรับแล้ว"]) : policyName;
  const presetSeries = "policy" in selected ? [
    { label: baseline, ...selected.baseline },
    ...(policyId !== selected.baselinePolicy.scenario_id ? [{ label: alternative, ...selected.alternative }] : []),
  ] : [];
  const policyScope = "runs" in selected
    ? t(["ກໍລະນີຖານ + 3 ນະໂຍບາຍ", "Baseline + 3 policies", "กรณีฐาน + 3 นโยบาย"])
    : presetSeries.length > 1 ? baseline + " / " + alternative : baseline;
  const printResults = "runs" in selected ? levels.filter(level => selected.runs[level]).map(level => ({
    label: t(levelNames[level]), volume: selected.volumes[level]!, series: experimentSeries(selected, level, lang, comparisonLabels),
  })) : [{ label: "", volume: selected.city.msw_tons_per_day, series: presetSeries }];
  const basisTitle = t(["ຂໍ້ມູນຕັ້ງຕົ້ນແລະສົມມຸດຖານ", "Inputs and assumptions", "ข้อมูลตั้งต้นและสมมติฐาน"]);
  const valueLabel = t(["ຄ່າທີ່ໃຊ້", "Value used", "ค่าที่ใช้"]);
  const policyLabel = t(["ນະໂຍບາຍ", "Policy", "นโยบาย"]);
  const targets = "assumptions" in selected ? selected.assumptions : {
    collection: selected.policy.target_routing.formal_collection_rate * 100,
    burning: selected.policy.target_routing.open_burn_share_of_uncollected * 100,
    capture: selected.policy.target_lfg_capture_efficiency * 100,
  };
  const inputs = draftFrom(selected.city, "template" in selected ? selected.template : profileId);
  const staleNotice = "runs" in selected && experimentDraft
    ? experimentDraft.lastRun !== selected
      ? t([
        "ລາຍງານນີ້ໃຊ້ຜົນຮອບທີ່ສຳເລັດຈາກກໍລະນີອື່ນ.",
        "This report uses the completed run from a different case.",
        "รายงานนี้ใช้ผลจากกรณีอื่นที่รันสำเร็จ",
      ])
      : experimentDraft.edited ? t([
        "ຂໍ້ມູນຮ່າງປ່ຽນແລ້ວ. ລາຍງານນີ້ໃຊ້ຜົນຈາກຮອບຫຼ້າສຸດທີ່ສຳເລັດ.",
        "Inputs changed. This report uses the last completed run.",
        "ข้อมูลในร่างเปลี่ยนแล้ว รายงานนี้ใช้ผลจากรอบล่าสุดที่รันสำเร็จ",
      ]) : ""
    : "";
  const basis = <>
    <table className="report-basis">
      <thead><tr>
        <th scope="col">{t(["ຂໍ້ມູນຕັ້ງຕົ້ນ", "Input", "ข้อมูลตั้งต้น"])}</th>
        <th scope="col">{valueLabel}</th>
        <th scope="col">{t(["ແຫຼ່ງຂໍ້ມູນ", "Source", "ที่มา"])}</th>
      </tr></thead>
      <tbody>{fields.map(([field, unit]) => {
        const { source: origin, value } = inputs[field];
        const display = value === "" ? t(["ບໍ່ຈຳກັດ", "Unlimited", "ไม่จำกัด"]) :
          number.format(Number(value)) + (unit === "%" ? "%" : " " + (unit === "km2" ? "km²" : unit));
        return <tr key={field}><th scope="row">{t(inputNames[field])}</th><td>{display}</td>
          <td>{cityNames[origin] ? t(cityNames[origin]) : origin}</td></tr>;
      })}</tbody>
    </table>
    <h3>{t(["ເປົ້າໝາຍນະໂຍບາຍ", "Policy targets", "เป้าหมายนโยบาย"])}</h3>
    <dl className="report-targets">
      <div><dt>{t(inputNames["base_routing.formal_collection_rate"])}</dt><dd>{shortNumber.format(targets.collection)}%</dd></div>
      <div><dt>{t(inputNames["base_routing.open_burn_share_of_uncollected"])}</dt><dd>{shortNumber.format(targets.burning)}%</dd></div>
      <div><dt>{t(["ເປົ້າໝາຍດັກກາຊ", "Landfill gas capture target", "เป้าหมายการดักก๊าซหลุมฝังกลบ"])}</dt><dd>{shortNumber.format(targets.capture)}%</dd></div>
      {"policy" in selected && <>
        <div><dt>{t(["ໄລຍະປັບນະໂຍບາຍ (ປີ)", "Policy ramp (years)", "ระยะปรับนโยบาย (ปี)"])}</dt><dd>{selected.policy.ramp_years}</dd></div>
        <div><dt>{t(["ຮູບແບບການປັບນະໂຍບາຍ", "Policy ramp shape", "รูปแบบการปรับนโยบาย"])}</dt>
          <dd>{selected.policy.ramp_mode === "linear" ? t(["ເສັ້ນຊື່", "Linear", "เส้นตรง"]) : t(["ເສັ້ນໂຄ້ງ S", "S-curve", "โค้งรูปตัว S"])}</dd></div>
        <div><dt>{t(["ໄລຍະປັບການດັກກາຊ (ປີ)", "Gas capture ramp (years)", "ระยะปรับการดักก๊าซ (ปี)"])}</dt><dd>{selected.policy.lfg_ramp_years}</dd></div>
        <div><dt>{t(["ຂະຫຍາຍບ່ອນຝັງກົບ", "Landfill expansion", "การขยายหลุมฝังกลบ"])}</dt>
          <dd>{number.format(selected.policy.expansion_capacity_tons)} t</dd></div>
        {selected.policy.capacity_expansion_year !== null && <>
          <div><dt>{t(["ປີຂະຫຍາຍບ່ອນຝັງກົບ", "Landfill expansion year", "ปีที่ขยายหลุมฝังกลบ"])}</dt><dd>{selected.policy.capacity_expansion_year}</dd></div>
          <div><dt>{t(["MCF ແລະ oxidation ຂອງບ່ອນຝັງກົບໃໝ່", "Expansion MCF / oxidation", "MCF / ออกซิเดชันของหลุมที่ขยาย"])}</dt>
            <dd>{selected.policy.expansion_mcf_key ?? "—"} / {selected.policy.expansion_ox_key ?? "—"}</dd></div>
        </>}
      </>}
    </dl>
  </>;

  return <article className="report">
    <header className="report-header">
      <div>
        <h2>{title}</h2>
        <p>{policyScope}</p>
        <dl className="report-scope">
          <div><dt>{t(["ໄລຍະເວລາ", "Horizon", "ช่วงเวลา"])}</dt><dd>{t(["15 ປີ", "15 years", "15 ปี"])}</dd></div>
          <div><dt>GWP</dt><dd>{gwp}</dd></div>
          <div><dt>{t(["ແບບຈຳລອງ", "Model", "โมเดล"])}</dt><dd>v{version}</dd></div>
        </dl>
      </div>
      <div className="report-actions report-screen">
        <Dialog title={t(["ສົ່ງອອກຜົນ", "Choose export format", "ส่งออกผล"])} close={t(["ປິດ", "Close", "ปิด"])}>
          <div className="report-formats">
            <button onClick={csv}><strong>CSV</strong><span>{t(["ຜົນລາຍປີ", "Year-by-year results", "ผลรายปี"])}</span></button>
            <button onClick={() => download(filename + ".json", JSON.stringify({ version, gwp, ...selected, units }, null, 2), "application/json")}>
              <strong>JSON</strong><span>{t(["ຂໍ້ມູນ ສົມມຸດຖານ ແລະຜົນ", "Inputs, assumptions and results", "ข้อมูลตั้งต้น สมมติฐาน และผล"])}</span>
            </button>
            <button onClick={(event) => { event.currentTarget.closest("dialog")?.close(); window.print(); }}>
              <strong>{t(["ພິມ / PDF", "Print / PDF", "พิมพ์ / PDF"])}</strong>
              <span>{t(["ບົດສະຫຼຸບແລະແຫຼ່ງຂໍ້ມູນ", "Summary and input sources", "ผลสรุปและที่มาของข้อมูล"])}</span>
            </button>
          </div>
        </Dialog>
      </div>
    </header>
    <div className="report-screen report-body">
      <div className="report-controls">
        <label>{t(["ຊຸດຜົນ", "Result set", "ชุดผล"])}
          <select value={source} onChange={(event) => setSource(event.target.value)}>
            <option value="preset">{t(["ໂປຣໄຟລ໌ທີ່ເລືອກ", "Selected preset", "โปรไฟล์ที่เลือก"])}</option>
            {presetComparison && <option value="selection">{t(["ຜົນປຽບທຽບທີ່ເລືອກ", "Selected comparison", "ผลเปรียบเทียบที่เลือก"])}</option>}
            {experiment && <option value="custom">{t(["ຜົນຈຳລອງລ່າສຸດ", "Latest custom run", "ผลจำลองล่าสุด"])}</option>}
          </select>
        </label>
        {"runs" in selected && <a href={"#" + (experimentDraft?.path ?? "/simulator/custom")}>{t(["ກັບໄປຫາຮ່າງ", "Return to draft", "กลับไปที่ร่าง"])}</a>}
      </div>
      {staleNotice && <p className="comparison-notice" role="status">{staleNotice}</p>}
      <section className="panel report-analysis">
        {"runs" in selected ? <Results experiment={selected} lang={lang} labels={comparisonLabels} /> :
          <ScenarioComparison series={presetSeries} lang={lang} />}
      </section>
      <details className="panel report-inputs">
        <summary>{basisTitle}</summary>
        {basis}
        <details>
          <summary>{t(["ຄ່າຂອງແບບຈຳລອງ (JSON)", "Model parameters (JSON)", "ค่าพารามิเตอร์ของโมเดล (JSON)"])}</summary>
          <pre className="scroll-table text-xs">{JSON.stringify({
            city: selected.city,
            parameters: "policy" in selected ? {
              baseline: selected.baselinePolicy, alternative: selected.policy,
            } : { ...selected.assumptions, volumes: selected.volumes },
          }, null, 2)}</pre>
        </details>
      </details>
    </div>
    <div className="report-print">
      {staleNotice && <p>{staleNotice}</p>}
      {printResults.map(({ label, volume, series }) => <section key={label}>
        <h3>{label ? label + " · " : ""}{number.format(volume)} t/day</h3>
        <table>
          <thead><tr><th scope="col">{policyLabel}</th>{comparisonMetrics.map(metric =>
            <th scope="col" key={metric.id}>{t(metric.title)} ({metric.unit})</th>)}</tr></thead>
          <tbody>{series.map(entry => <tr key={entry.label}><th scope="row">{entry.label}</th>{comparisonMetrics.map(metric =>
            <td key={metric.id}>{shortNumber.format(comparisonValue(entry, metric))}</td>)}</tr>)}</tbody>
        </table>
      </section>)}
      <p>{t(["PM₂.₅ ໃຊ້ແບບຈຳລອງ Box ເພື່ອການຄັດກອງ.", "PM₂.₅ is a Box-model screening estimate of the dry-season concentration increment.", "PM₂.₅ เป็นค่าคัดกรองจากแบบจำลอง Box สำหรับความเข้มข้นที่เพิ่มขึ้นในฤดูแล้ง"])}</p>
      <h3>{basisTitle}</h3>{basis}
    </div>
  </article>;
}
