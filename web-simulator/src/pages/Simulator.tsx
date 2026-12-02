import { useDeferredValue, useMemo, useState } from "react";
import type { GwpProfile, PolicyScenario } from "../engine/v2/types.ts";
import { cityNames, inputNames, localize, scenarioNames, type Copy } from "../workspace/copy.ts";
import { BASELINE, presetPolicy, presetResult, run } from "../workspace/model.ts";
import type { PageProps } from "../workspace/types.ts";
import { Dialog, Selections } from "../workspace/ui.tsx";
import { ScenarioComparison } from "../workspace/Results.tsx";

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
  const data = useMemo(() => {
    if (invalid) return null;
    if (!changed) return presetResult(bundle, cityId, scenarioId, gwp);
    const { trajectory, cumulative_overflow_tons } = run(city, modified, gwp);
    return { trajectory, cumulative_overflow_tons, source: "computed" as const };
  }, [bundle, city, cityId, modified, scenarioId, gwp, invalid, changed]);
  const baselineLabel = t(scenarioNames[BASELINE]);
  const policyLabel = scenarioNames[scenarioId] ? t(scenarioNames[scenarioId]) : policy.label;
  const series = [{ label: baselineLabel, ...baseline }];
  if (data && (scenarioId !== BASELINE || changed)) series.push({
    label: changed ? policyLabel + " · " + t(["ປັບແລ້ວ", "Adjusted", "ปรับแล้ว"]) : policyLabel,
    ...data,
  });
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
        <header className="comparison-banner">
          <div>
            <h2>{t(["ທຽບກັບກໍລະນີຖານ", "Compare with baseline", "เทียบกับกรณีฐาน"])}</h2>
            <p>{t(cityNames[cityId])} · {gwp} · {series.at(-1)?.label}</p>
          </div>
          <button className="primary" disabled={!data || pending} onClick={() => {
            if (!data) return;
            setPresetComparison({ city, policy: modified, baselinePolicy: presetPolicy(bundle, cityId, BASELINE), gwp, baseline, alternative: data });
            window.location.hash = "/reports/selection";
          }}>{t(["ສົ່ງອອກຜົນ", "Export this comparison", "ส่งออกผลเปรียบเทียบนี้"])}</button>
        </header>
        {invalid ? <p className="comparison-notice" role="alert">{t(["ກວດສັດສ່ວນການເຜົາ", "Check the open burning share.", "ตรวจสัดส่วนขยะที่เผา"])}</p> :
          <p className="muted">{data?.source === "prepared"
            ? t(["ຜົນທີ່ກຽມໄວ້", "Prepared results", "ผลที่เตรียมไว้"])
            : t(["ຄຳນວນໃນເວັບ", "Computed in browser", "คำนวณในเบราว์เซอร์"])}</p>}
        <ScenarioComparison series={series} lang={lang} />
        <div className="controls">
          <a href="#/air">{t(["ເບິ່ງ PM₂.₅", "View PM₂.₅ for the selected preset", "ดู PM₂.₅ ของนโยบายสำเร็จรูปที่เลือก"])} →</a>
        </div>
      </section>
    </div>
  </>;
}
