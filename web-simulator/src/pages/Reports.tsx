import { Braces, FileDown, Printer } from "lucide-react";
import { useMemo, useState } from "react";
import { comparisonMetrics, comparisonValue, experimentSeries, levelNames, ScenarioComparison } from "../workspace/Results.tsx";
import { adjustedScenarioName, cityNames, comparisonLabels, inputNames, localize, numberLocale, scenarioNames } from "../workspace/copy.ts";
import { draftFrom, fields, levels, type Level } from "../workspace/experiment.ts";
import { BASELINE, DEFAULT_POLICY, download, presetPolicy, presetResult, YEARS } from "../workspace/model.ts";
import type { PageProps } from "../workspace/types.ts";

export default function Reports({ experiment, experimentDraft, lang, bundle, cityId, scenarioId, path, presetComparison, routeHref }: PageProps) {
  const t = localize(lang);
  const [source, setSource] = useState(() => path === "/reports/selection"
    ? presetComparison ? "selection" : "preset"
    : experiment ? "custom" : "preset");
  const [scheduleLevel, setScheduleLevel] = useState<Level>("mid");
  const [scheduleIndex, setScheduleIndex] = useState<number>();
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
  const cityLabelId = "template" in selected && selected.city.name === bundle.city_presets[selected.template]?.name
    ? selected.template : profileId;
  const title = cityNames[cityLabelId] ? t(cityNames[cityLabelId]) : selected.city.name;
  const baseline = t(scenarioNames[BASELINE]);
  const policyId = "policy" in selected ? selected.policy.scenario_id : null;
  const basePolicyId = policyId?.replace(/_adjusted$/, "");
  const policyName = basePolicyId && scenarioNames[basePolicyId] ? t(scenarioNames[basePolicyId]) :
    "policy" in selected ? selected.policy.label : "";
  const adjusted = policyId?.endsWith("_adjusted");
  const alternative = adjusted && "policy" in selected && basePolicyId
    ? t(adjustedScenarioName(basePolicyId, selected.policy.target_lfg_capture_efficiency)) : policyName;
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
  const reportLevel = "runs" in selected && selected.runs[scheduleLevel] ? scheduleLevel : "mid";
  const matrix = useMemo(() => {
    if ("runs" in selected) {
      return experimentSeries(selected, reportLevel, lang, comparisonLabels).map((entry, index) => ({
        ...entry,
        collection: index === 1 ? selected.assumptions.collection / 100 : selected.city.base_routing.formal_collection_rate,
        organics: selected.city.base_routing.compost_share_of_collected_bio + selected.city.base_routing.ad_share_of_collected_bio,
      }));
    }
    const trap = "pwmp_sanitary_no_lfg_trap";
    const third = basePolicyId === BASELINE || basePolicyId === trap ? DEFAULT_POLICY : basePolicyId ?? DEFAULT_POLICY;
    const ids = basePolicyId === BASELINE && adjusted ? [BASELINE, trap, "adjusted"] : [BASELINE, trap, third];
    return ids.map((id) => {
      const isBaseline = id === BASELINE;
      const isSelected = !isBaseline && (id === basePolicyId || id === "adjusted");
      const policy = isBaseline ? selected.baselinePolicy : isSelected ? selected.policy : presetPolicy(bundle, selected.city.preset_id, id);
      const output = isBaseline ? selected.baseline : isSelected ? selected.alternative : presetResult(bundle, selected.city.preset_id, id, selected.gwp);
      return {
        label: isBaseline ? baseline : isSelected ? alternative : t(scenarioNames[id]),
        ...output,
        collection: policy.target_routing.formal_collection_rate,
        organics: policy.target_routing.compost_share_of_collected_bio + policy.target_routing.ad_share_of_collected_bio,
      };
    });
  }, [selected, bundle, reportLevel, lang, basePolicyId, adjusted, baseline, alternative, t]);
  const activeIndex = Math.max(0, matrix.findIndex((entry) => entry.label === alternative));
  const scheduledIndex = scheduleIndex ?? ("runs" in selected ? 1 : activeIndex);
  const scheduled = matrix[scheduledIndex];
  const baselineByYear = new Map(matrix[0].trajectory.map((point) => [point.year, point.total_ghg_t_co2e]));
  let cumulativeOverflow = 0;
  const schedule = scheduled.trajectory.filter(({ year }) => year > 0).map((point, index, years) => {
    cumulativeOverflow += point.overflow_tons_yr;
    return {
      year: point.year,
      values: [
        point.msw_generated_tons_yr, point.landfilled_tons_yr,
        index === years.length - 1 ? scheduled.cumulative_overflow_tons : cumulativeOverflow,
        baselineByYear.get(point.year)!, point.total_ghg_t_co2e, point.pm25_box_dry_peak_delta_c_ug_m3,
      ],
    };
  });
  const percent = new Intl.NumberFormat(numberLocale(lang), { style: "percent", maximumFractionDigits: 1 });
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
          <td>{cityNames[origin] ? t(cityNames[origin]) :
            ["Manual entry", "ປ້ອນເອງ", "กรอกเอง"].includes(origin) ? t(["ປ້ອນເອງ", "Manual entry", "กรอกเอง"]) : origin}</td></tr>;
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
    <header className="report-header ws-hero-surface">
      <div>
        <p className="report-kicker">{t(["ບົດສະຫຼຸບສຳລັບຜູ້ຕັດສິນໃຈ", "Executive summary", "สรุปสำหรับผู้ตัดสินใจ"])}</p>
        <h2>{title}</h2>
        <p>{policyScope}</p>
        <dl className="report-scope">
          <div><dt>{t(["ໄລຍະເວລາ", "Horizon", "ช่วงเวลา"])}</dt><dd>{t(["15 ປີ", "15 years", "15 ปี"])}</dd></div>
          <div><dt>GWP</dt><dd>{gwp}</dd></div>
          <div><dt>{t(["ແບບຈຳລອງ", "Model", "โมเดล"])}</dt><dd>v{version}</dd></div>
        </dl>
      </div>
      <div className="report-actions report-screen">
        <button onClick={csv}><FileDown size={16} aria-hidden="true" />CSV</button>
        <button onClick={() => download(filename + ".json", JSON.stringify({ version, gwp, ...selected, units }, null, 2), "application/json")}>
          <Braces size={16} aria-hidden="true" />JSON
        </button>
        <button onClick={() => window.print()}><Printer size={16} aria-hidden="true" />
          {t(["ພິມ / PDF", "Print / PDF", "พิมพ์ / PDF"])}
        </button>
      </div>
      {"policy" in selected && <dl className="executive-kpis">
        {comparisonMetrics.map((metric) => <div key={metric.id}>
          <dt>{t(metric.title)}</dt>
          <dd>{shortNumber.format(comparisonValue({ label: alternative, ...selected.alternative }, metric))} <small>{metric.unit}</small></dd>
        </div>)}
      </dl>}
    </header>
    <div className="report-screen report-body">
      <div className="report-controls">
        <label>{t(["ຊຸດຜົນ", "Result set", "ชุดผล"])}
          <select value={source} onChange={(event) => { setSource(event.target.value); setScheduleIndex(undefined); }}>
            <option value="preset">{t(["ໂປຣໄຟລ໌ສຳເລັດຮູບ", "Preset", "โปรไฟล์สำเร็จรูป"])}</option>
            <option value="selection" disabled={!presetComparison}>{t(["ຜົນທີ່ເລືອກຈາກການຈຳລອງ", "Simulator selection", "ผลที่เลือกจากการจำลอง"])}</option>
            <option value="custom" disabled={!experiment}>{t(["ຜົນຈາກ CSV ຂອງທ່ານ", "Custom CSV", "ผลจาก CSV ของคุณ"])}</option>
          </select>
        </label>
        {"runs" in selected && <a href={routeHref(experimentDraft?.path ?? "/simulator/custom")}>{t(["ກັບໄປຫາຮ່າງ", "Return to draft", "กลับไปที่ร่าง"])}</a>}
      </div>
      {path === "/reports/selection" && !presetComparison && <p className="comparison-notice" role="status">{t([
        "ເປີດຜົນຈາກລິ້ງບໍ່ໄດ້. ເລືອກຊຸດຜົນ ຫຼືກັບໄປຈຳລອງ.",
        "The linked comparison is unavailable. Choose a result set or return to the simulator.",
        "เปิดผลเปรียบเทียบจากลิงก์ไม่ได้ เลือกชุดผลหรือกลับไปที่หน้าจำลอง",
      ])}</p>}
      {staleNotice && <p className="comparison-notice" role="status">{staleNotice}</p>}
    </div>
    <section className="panel report-printable">
      <div className="comparison-toolbar">
        <div>
          <h2>{t(["ປຽບທຽບນະໂຍບາຍ", "Policy comparison", "เปรียบเทียบนโยบาย"])}</h2>
          {"runs" in selected && <p>{t(levelNames[reportLevel])} · {number.format(selected.volumes[reportLevel]!)} t/day</p>}
        </div>
        {"runs" in selected && <div className="segmented report-screen" role="group"
          aria-label={t(["ປະລິມານຂີ້ເຫຍື້ອ", "Waste volume", "ปริมาณขยะ"])}>
          {levels.filter((level) => selected.runs[level]).map((level) => <button key={level} type="button"
            aria-pressed={reportLevel === level} onClick={() => setScheduleLevel(level)}>{t(levelNames[level])}</button>)}
        </div>}
      </div>
      <div className="scroll-table"><table className="report-matrix">
        <thead><tr>
          <th scope="col">{policyLabel}</th>
          <th scope="col">{t(["ເປົ້າໝາຍການເກັບ", "Collection target", "เป้าหมายการเก็บขยะ"])}</th>
          <th scope="col">{t(["ອິນຊີທີ່ເກັບໄປເຮັດຝຸ່ນ / ໝັກ", "Collected organics to compost / AD", "อินทรีย์ที่เก็บได้ไปทำปุ๋ย / ย่อย"])}
          </th>
          <th scope="col">{t(["ປີທີ 15", "Year 15", "ปีที่ 15"])} · LFG / MCF</th>
          <th scope="col">{t(["ປີທີ່ເລີ່ມລົ້ນ", "First overflow year", "ปีที่เริ่มล้น"])}</th>
          {comparisonMetrics.map((metric) => <th scope="col" key={metric.id}>{t(metric.title)} ({metric.unit})</th>)}
        </tr></thead>
        <tbody>{matrix.map((entry, index) => {
          const last = entry.trajectory.at(-1)!;
          return <tr key={entry.label} data-active={index === scheduledIndex}>
            <th scope="row">{entry.label}</th>
            <td>{percent.format(entry.collection)}</td>
            <td>{percent.format(entry.organics)}</td>
            <td>{percent.format(last.lfg_capture_active)} / {shortNumber.format(last.landfill_mcf_active)}</td>
            <td>{entry.first_overflow_year ?? t(["ບໍ່ລົ້ນ", "None", "ไม่ล้น"])}</td>
            {comparisonMetrics.map((metric) => <td key={metric.id}>{shortNumber.format(comparisonValue(entry, metric))}</td>)}
          </tr>;
        })}</tbody>
      </table></div>
    </section>
    <section className="panel report-printable">
      <div className="comparison-toolbar">
        <div>
          <h2>{t([`ແຜນລາຍປີ ${YEARS} ປີ`, `${YEARS}-year schedule`, `ตารางรายปี ${YEARS} ปี`])}</h2>
          <p>{scheduled.label}</p>
        </div>
        <label className="report-screen">{policyLabel}<select value={matrix.indexOf(scheduled)}
          onChange={(event) => setScheduleIndex(Number(event.target.value))}>
          {matrix.map((entry, index) => <option key={entry.label} value={index}>{entry.label}</option>)}
        </select></label>
      </div>
      <div className="scroll-table"><table className="report-schedule">
        <thead><tr>
          <th scope="col">{t(["ປີ", "Year", "ปี"])}</th>
          <th scope="col">{t(["ຂີ້ເຫຍື້ອເກີດຂຶ້ນ", "Waste generated", "ขยะที่เกิดขึ้น"])} (t)</th>
          <th scope="col">{t(["ຝັງກົບ", "Landfilled", "ฝังกลบ"])} (t)</th>
          <th scope="col">{t(["ຂີ້ເຫຍື້ອລົ້ນສະສົມ", "Cumulative overflow", "ขยะล้นสะสม"])} (t)</th>
          <th scope="col">{baseline} GHG (t CO₂e)</th>
          <th scope="col">{t(["GHG ຂອງກໍລະນີທີ່ເລືອກ", "Selected scenario GHG", "GHG ของกรณีที่เลือก"])} (t CO₂e)</th>
          <th scope="col">{t(comparisonMetrics[2].label)} (µg/m³)</th>
        </tr></thead>
        <tbody>{schedule.map(({ year, values }) => <tr key={year}>
          <th scope="row">{year}</th>
          {values.map((value, index) => <td key={index}>{shortNumber.format(value)}</td>)}
        </tr>)}</tbody>
      </table></div>
      <p className="muted mt-3">{t([
        "ແບບຈຳລອງ Box ປະເມີນຄ່າເພີ່ມຂອງ PM₂.₅ ໃນອາກາດລະດູແລ້ງເພື່ອຄັດກອງ.",
        "For screening, the box model estimates the added PM₂.₅ concentration in the dry season.",
        "แบบจำลอง Box ประเมินความเข้มข้น PM₂.₅ ที่เพิ่มขึ้นในฤดูแล้งเพื่อใช้คัดกรอง",
      ])}</p>
    </section>
    <div className="report-screen report-body">
      <section className="panel report-analysis">
        <ScenarioComparison series={"runs" in selected ? matrix : presetSeries} lang={lang} />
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
      <p>{t(["ແບບຈຳລອງ Box ປະເມີນຄ່າເພີ່ມຂອງ PM₂.₅ ໃນອາກາດລະດູແລ້ງເພື່ອຄັດກອງ.", "For screening, the box model estimates the added PM₂.₅ concentration in the dry season.", "แบบจำลอง Box ประเมินความเข้มข้น PM₂.₅ ที่เพิ่มขึ้นในฤดูแล้งเพื่อใช้คัดกรอง"])}</p>
      <h3>{basisTitle}</h3>{basis}
    </div>
  </article>;
}
