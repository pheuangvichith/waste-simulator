import { useDeferredValue, useMemo, useState } from "react";
import type { GwpProfile, PolicyScenario } from "../engine/v2/types.ts";
import { inputNames, localize, scenarioNames, type Copy } from "../workspace/copy.ts";
import { BASELINE, presetPolicy, presetResult, run } from "../workspace/model.ts";
import type { PageProps } from "../workspace/types.ts";
import { Dialog, Selections } from "../workspace/ui.tsx";
import Chart from "../workspace/Chart.tsx";

const controls = [
  ["collection", inputNames["base_routing.formal_collection_rate"]],
  ["burning", inputNames["base_routing.open_burn_share_of_uncollected"]],
  ["capture", ["ເປົ້າໝາຍດັກກາຊ", "Gas capture target", "เป้าหมายการดักก๊าซ"] as Copy],
] as const;
type Lever = (typeof controls)[number][0];
type Levers = Record<Lever, number>;

export default function Simulator(props: PageProps) {
  const { bundle, cityId, scenarioId, lang, setPresetComparison } = props;
  const t = localize(lang);
  const city = bundle.city_presets[cityId];
  const policy = useMemo(() => presetPolicy(bundle, cityId, scenarioId), [bundle, cityId, scenarioId]);
  const [adjustment, setAdjustment] = useState<{ city: string; policy: string; values: Levers }>();
  const [gwp, setGwp] = useState<GwpProfile>("AR5");
  const [mobile, setMobile] = useState("setup");
  const [lens, setLens] = useState<"ghg" | "overflow" | "pm25">("ghg");
  const lensMeta = lens === "overflow"
    ? { field: "overflow_tons_yr" as const, unit: "t/yr" }
    : lens === "pm25"
      ? { field: "pm25_box_dry_peak_delta_c_ug_m3" as const, unit: "µg/m³" }
      : { field: "total_ghg_t_co2e" as const, unit: "t CO₂e/yr" };
  const defaults = useMemo(() => ({
    collection: policy.target_routing.formal_collection_rate,
    burning: policy.target_routing.open_burn_share_of_uncollected,
    capture: policy.target_lfg_capture_efficiency,
  }), [policy]);
  const values = adjustment?.city === cityId && adjustment.policy === scenarioId ? adjustment.values : defaults;
  const deferred = useDeferredValue(values);
  const changed = controls.some(([key]) => deferred[key] !== defaults[key]);
  const baseline = useMemo(() => presetResult(bundle, cityId, BASELINE, gwp), [bundle, cityId, gwp]);
  const modified = useMemo<PolicyScenario>(() => changed ? {
    ...policy,
    scenario_id: `${scenarioId}_adjusted`,
    target_lfg_capture_efficiency: deferred.capture,
    target_routing: { ...policy.target_routing,
      formal_collection_rate: deferred.collection,
      open_burn_share_of_uncollected: deferred.burning },
  } : policy, [changed, policy, deferred, scenarioId]);
  const pending = deferred !== values;
  const invalid = deferred.burning + (policy.target_routing.aerobic_scattered_share_of_uncollected ?? 0) > 1 + 1e-9;
  const data = useMemo(() => invalid ? null : changed
    ? { trajectory: run(city, modified, gwp).trajectory, source: "computed" as const }
    : presetResult(bundle, cityId, scenarioId, gwp),
  [bundle, city, cityId, modified, scenarioId, gwp, invalid, changed]);
  const baselineLabel = t(scenarioNames[BASELINE]);
  const policyLabel = t(["ທາງເລືອກ", "Alternative", "ทางเลือก"]);
  const series = useMemo(() => [{ label: baselineLabel, trajectory: baseline.trajectory },
    ...(data ? [{ label: policyLabel, trajectory: data.trajectory }] : [])], [baselineLabel, policyLabel, baseline, data]);
  return <>
    <div className="mobile-switch">
      <button aria-pressed={mobile === "setup"} onClick={() => setMobile("setup")}>{t(["ຕັ້ງຄ່າ", "Setup", "ตั้งค่า"])}</button>
      <button aria-pressed={mobile === "results"} onClick={() => setMobile("results")}>{t(["ຜົນ", "Results", "ดูผล"])}</button>
    </div>
    <div className="work-grid" data-mobile={mobile}>
      <section className="panel setup-pane field-list !my-0">
        <Selections {...props} />
        <label>GWP<select value={gwp} onChange={(event) => setGwp(event.target.value === "AR6" ? "AR6" : "AR5")}>
          <option>AR5</option><option>AR6</option>
        </select></label>
        {controls.map(([key, label]) => <label key={key}>{t(label)} · {Number((values[key] * 100).toFixed(1))}%
          <input type="range" min="0" max={key === "burning" ?
            Math.floor((1 - (policy.target_routing.aerobic_scattered_share_of_uncollected ?? 0)) * 100) : 100}
            value={values[key] * 100}
            onChange={(event) => setAdjustment({ city: cityId, policy: scenarioId,
              values: { ...values, [key]: Number(event.target.value) / 100 } })} />
        </label>)}
        <button onClick={() => setAdjustment(undefined)}>{t(["ຄືນຄ່າເດີມ", "Reset adjustment", "คืนค่าเดิม"])}</button>
        <Dialog title={t(["ຂໍ້ມູນຕັ້ງຕົ້ນ", "Inspect inputs", "ดูข้อมูลตั้งต้น"])} close={t(["ປິດ", "Close", "ปิด"])}>
          <pre className="scroll-table text-xs">{JSON.stringify({ city, policy: modified }, null, 2)}</pre>
          <a href={`#/simulator/custom/${cityId}`}>{t(["ສຳເນົາໄປທົດລອງ", "Copy profile into experiment", "คัดลอกโปรไฟล์ไปทดลอง"])}</a>
        </Dialog>
        <a className="button primary" href="#/simulator/custom">{t(["ໃຊ້ຂໍ້ມູນຂອງຂ້ອຍ", "Use my data", "ใช้ข้อมูลของฉัน"])}</a>
      </section>
      <section className="panel result-pane">
        <div className="controls !items-center !justify-between">
          <div>
            <h2>{t(["ທຽບກັບກໍລະນີຖານ", "Compare with baseline", "เทียบกับกรณีฐาน"])}</h2>
            {invalid ? <p role="alert">{t(["ກວດສັດສ່ວນການເຜົາ", "Check the open burning share.", "ตรวจสัดส่วนขยะที่เผา"])}</p> :
              <p className="muted">{gwp} · {data?.source === "prepared"
                ? t(["ຜົນທີ່ກຽມໄວ້", "Prepared results", "ผลที่เตรียมไว้"])
                : t(["ຄຳນວນໃນເວັບ", "Computed in browser", "คำนวณในเบราว์เซอร์"])}</p>}
          </div>
          <div className="pill-row !my-0" role="group" aria-label="Chart metric">
            <button className="pill-btn" aria-pressed={lens === "ghg"} onClick={() => setLens("ghg")}>GHG</button>
            <button className="pill-btn" aria-pressed={lens === "overflow"} onClick={() => setLens("overflow")}>{t(["ຂີ້ເຫຍື້ອລົ້ນ", "Overflow", "ขยะล้น"])}</button>
            <button className="pill-btn" aria-pressed={lens === "pm25"} onClick={() => setLens("pm25")}>{t(["PM₂.₅ ແລ້ງ", "Dry PM₂.₅", "PM₂.₅ แล้ง"])}</button>
          </div>
        </div>
        <Chart series={series} field={lensMeta.field} unit={lensMeta.unit} year={t(["ປີ", "Year", "ปี"])} />
        <div className="controls">
          <button disabled={!data || pending} onClick={() => {
            if (!data) return;
            setPresetComparison({ city, policy: modified, baselinePolicy: presetPolicy(bundle, cityId, BASELINE), gwp, baseline, alternative: data });
            window.location.hash = "/reports/selection";
          }}>{t(["ສົ່ງອອກຜົນ", "Export this comparison", "ส่งออกผลเปรียบเทียบนี้"])}</button>
          <a href="#/air">{t(["ເບິ່ງ PM₂.₅", "View PM₂.₅ for the selected preset", "ดู PM₂.₅ ของนโยบายสำเร็จรูปที่เลือก"])} →</a>
        </div>
      </section>
    </div>
  </>;
}
