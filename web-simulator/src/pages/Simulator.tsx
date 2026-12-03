import { useDeferredValue, useMemo, useState, type CSSProperties } from "react";
import { ArrowRight, Database, Flame, RotateCcw } from "lucide-react";
import { GWP_PROFILES } from "../engine/v2/config.ts";
import { adjustedScenarioName, cityNames, emissionVerdict, inputNames, localize, numberLocale, overflowVerdict, scenarioNames, type Copy } from "../workspace/copy.ts";
import { BASELINE, presetPolicy, presetResult, run, scenarioResult, withLevers, YEARS } from "../workspace/model.ts";
import type { PageProps, PolicyLevers } from "../workspace/types.ts";
import { Dialog, InfoTip, Selections } from "../workspace/ui.tsx";
import { ScenarioComparison } from "../workspace/Results.tsx";

const controls = [
  ["collection", inputNames["base_routing.formal_collection_rate"]],
  ["burning", inputNames["base_routing.open_burn_share_of_uncollected"]],
  ["capture", ["ເປົ້າໝາຍດັກກາຊ", "Gas capture target", "เป้าหมายการดักก๊าซ"] as Copy],
] as const;
const captureTarget = 0.7;

function sliderPercent(value: number, min: number, max: number) {
  return max > min ? `${Math.max(0, Math.min(100, (value - min) / (max - min) * 100))}%` : "0%";
}

export default function Simulator(props: PageProps) {
  const { bundle, cityId, scenarioId, lang, setPresetComparison, routeHref,
    simulatorGwp: gwp, setSimulatorGwp, adjustment, setAdjustment } = props;
  const t = localize(lang);
  const city = bundle.city_presets[cityId];
  const baseValues: PolicyLevers = {
    collection: city.base_routing.formal_collection_rate,
    burning: city.base_routing.open_burn_share_of_uncollected,
    capture: city.base_lfg_capture_efficiency,
  };
  const percent = new Intl.NumberFormat(numberLocale(lang), { style: "percent", maximumFractionDigits: 1 });
  const policy = useMemo(() => presetPolicy(bundle, cityId, scenarioId), [bundle, cityId, scenarioId]);
  const [mobile, setMobile] = useState("setup");
  const defaults = useMemo(() => ({
    collection: policy.target_routing.formal_collection_rate,
    burning: policy.target_routing.open_burn_share_of_uncollected,
    capture: policy.target_lfg_capture_efficiency,
  }), [policy]);
  const values = adjustment?.city === cityId && adjustment.policy === scenarioId ? adjustment.values : defaults;
  const deferred = useDeferredValue(values);
  const baseline = useMemo(() => presetResult(bundle, cityId, BASELINE, gwp), [bundle, cityId, gwp]);
  const modified = useMemo(() => withLevers(policy, deferred), [policy, deferred]);
  const changed = modified !== policy;
  const pending = deferred !== values;
  const invalid = deferred.burning + (policy.target_routing.aerobic_scattered_share_of_uncollected ?? 0) > 1 + 1e-9;
  const data = useMemo(() => {
    if (invalid) return null;
    if (!changed) return presetResult(bundle, cityId, scenarioId, gwp);
    return scenarioResult(run(city, modified, gwp), "computed");
  }, [bundle, city, cityId, modified, scenarioId, gwp, invalid, changed]);
  const baselineLabel = t(scenarioNames[BASELINE]);
  const ghgDelta = data ? data.cumulative_ghg_t_co2e - baseline.cumulative_ghg_t_co2e : 0;
  const trapPreset = scenarioId === "pwmp_sanitary_no_lfg_trap";
  const offerCapture = values.capture < captureTarget && trapPreset;
  const policyLabel = changed ? t(adjustedScenarioName(scenarioId, deferred.capture))
    : t(scenarioNames[scenarioId]);
  const series = [{ label: baselineLabel, ...baseline }];
  if (data && (scenarioId !== BASELINE || changed)) series.push({
    label: policyLabel,
    ...data,
  });
  const verdict = data && series.length > 1
    ? [t(overflowVerdict(baseline.first_overflow_year, data.first_overflow_year, data.cumulative_overflow_tons)),
      t(emissionVerdict("GHG", Math.abs(ghgDelta) < 0.005 ? 0 : ghgDelta))].join(" · ")
    : baselineLabel;
  const massFields = [
    ["landfilled_tons_yr", ["ຝັງກົບ", "Landfilled", "ฝังกลบ"]],
    ["open_burned_tons_yr", ["ເຜົາກາງແຈ້ງ", "Open burned", "เผากลางแจ้ง"]],
    ["recycled_tons_yr", ["ລີໄຊເຄິນ", "Recycled", "รีไซเคิล"]],
    ["compost_ad_tons_yr", ["ເຮັດຝຸ່ນ / ໝັກແບບບໍ່ໃຊ້ອົກຊີ", "Composted / digested", "ทำปุ๋ย / ย่อยแบบไร้อากาศ"]],
  ] as const;
  const number = new Intl.NumberFormat(numberLocale(lang), { maximumFractionDigits: 0 });

  return <>
    <div className="mobile-switch">
      <button aria-pressed={mobile === "setup"} onClick={() => setMobile("setup")}>{t(["ຕັ້ງຄ່າ", "Setup", "ตั้งค่า"])}</button>
      <button aria-pressed={mobile === "results"} onClick={() => setMobile("results")}>{t(["ຜົນ", "Results", "ดูผล"])}</button>
    </div>
    <div className="work-grid simulator-grid" data-mobile={mobile}>
      <section className="panel setup-pane field-list !my-0">
        <h2>{t(["ຕົວປັບນະໂຍບາຍ", "Policy controls", "ตัวปรับนโยบาย"])}</h2>
        <Selections {...props} />
        <fieldset className="gwp-control">
          <legend>GWP₁₀₀ · {t(["CH₄ ຈາກຊີວະພາບ", "Biogenic CH₄", "CH₄ ชีวภาพ"])}</legend>
          <div className="segmented">
            {(["AR5", "AR6"] as const).map((profile) => <button type="button" key={profile} aria-pressed={gwp === profile}
              onClick={() => setSimulatorGwp(profile)}>{profile} <span>CH₄ = {GWP_PROFILES[profile].ch4_biogenic}</span></button>)}
          </div>
        </fieldset>
        {controls.map(([key, label]) => {
          const min = 0;
          const max = key === "burning" ? (1 - (policy.target_routing.aerobic_scattered_share_of_uncollected ?? 0)) * 100 : 100;
          const value = values[key] * 100;
          const current = percent.format(values[key]);
          const base = percent.format(baseValues[key]);
          const differs = values[key] !== baseValues[key];
          const name = t(label);
          return <label key={key}>
            <span className="slider-label" data-changed={differs}>
              {name}
              <span className={differs ? "slider-change" : "muted"} aria-hidden="true">{differs ? `${base} → ${current}` : current}</span>
            </span>
            <span className="slider-track">
              <input type="range" min={min} max={max} value={value} step="any"
                style={{ "--fill-pct": sliderPercent(value, min, max) } as CSSProperties}
                aria-label={name} aria-valuetext={`${current} · ${baselineLabel} ${base}`}
                onChange={(event) => setAdjustment({ city: cityId, policy: scenarioId,
                  values: { ...values, [key]: Number(event.target.value) / 100 } })} />
              <span className="slider-ticks" aria-hidden="true">
                <span className="slider-baseline" style={{ "--baseline-position": sliderPercent(baseValues[key] * 100, min, max) } as CSSProperties} />
              </span>
            </span>
          </label>;
        })}
        {trapPreset && <div className="capture-action">
          <h3><Flame size={17} aria-hidden="true" />{t(["ລອງແກ້ກັບດັກ MCF", "Solve the MCF trap live", "ทดลองแก้กับดัก MCF"])} <InfoTip topic="mcf" lang={lang} /></h3>
          <p>{t(["ປຽບທຽບຫຼຸມສຸຂາພິບານ ບໍ່ດັກກາຊ ກັບການເພີ່ມການດັກກາຊ.",
            "Compare the sanitary landfill without gas capture with a higher capture target.",
            "เปรียบเทียบหลุมฝังกลบสุขาภิบาลโดยไม่ดักก๊าซกับกรณีเพิ่มเป้าหมายการดักก๊าซ"])}</p>
          {offerCapture && <button type="button" onClick={() => setAdjustment({ city: cityId, policy: scenarioId,
            values: { ...values, capture: captureTarget } })}>
            {t(["ລອງດັກກາຊ 70%", "Try 70% gas capture", "ลองดักก๊าซ 70%"])} <ArrowRight size={14} aria-hidden="true" />
          </button>}
        </div>}
        <div className="setup-actions">
          <button type="button" disabled={values === defaults && gwp === "AR5"} onClick={() => {
            setAdjustment(undefined);
            setSimulatorGwp("AR5");
          }}><RotateCcw size={15} aria-hidden="true" />{t(["ຄືນຄ່າເດີມ", "Reset", "คืนค่าเดิม"])}</button>
          <Dialog title={t(["ຂໍ້ມູນຕັ້ງຕົ້ນ", "Inspect inputs", "ดูข้อมูลตั้งต้น"])} close={t(["ປິດ", "Close", "ปิด"])}>
            <pre className="scroll-table text-xs">{JSON.stringify({ city, policy: modified, gwp: GWP_PROFILES[gwp] }, null, 2)}</pre>
            <a href={routeHref(`/simulator/custom/${cityId}`)}>{t(["ສຳເນົາໄປທົດລອງ", "Copy profile into experiment", "คัดลอกโปรไฟล์ไปทดลอง"])}</a>
          </Dialog>
        </div>
        <a className="button" href={routeHref("/simulator/custom")}><Database size={16} aria-hidden="true" />{t(["ໃຊ້ຂໍ້ມູນ CSV ຂອງຂ້ອຍ", "Use my CSV data", "ใช้ข้อมูล CSV ของฉัน"])}</a>
      </section>
      <section className="result-pane studio-results">
        <header className="comparison-banner ws-hero-surface">
          <div>
            <p className="comparison-context">{cityNames[cityId] ? t(cityNames[cityId]) : cityId} · {gwp} · {series.at(-1)?.label}</p>
            <h2 aria-live="polite">{verdict}</h2>
            {data && <p>{t(["ຂີ້ເຫຍື້ອລົ້ນສະສົມ", "Cumulative overflow", "ขยะล้นสะสม"])} · {number.format(data.cumulative_overflow_tons)} t</p>}
          </div>
          <button className="primary" disabled={!data || pending} onClick={() => {
            if (!data) return;
            setPresetComparison({ city, policy: modified, baselinePolicy: presetPolicy(bundle, cityId, BASELINE), gwp, baseline, alternative: data });
            const params = [gwp, deferred.collection, deferred.burning, deferred.capture].join(",");
            window.location.hash = `${routeHref("/reports/selection")}&run=${encodeURIComponent(params)}`;
          }}>{t(["ສົ່ງອອກຜົນ", "Export this comparison", "ส่งออกผลเปรียบเทียบนี้"])}</button>
        </header>
        {invalid ? <p className="comparison-notice" role="alert">{t(["ກວດສັດສ່ວນການເຜົາ", "Check the open burning share.", "ตรวจสัดส่วนขยะที่เผา"])}</p> :
          <p className="muted">{data?.source === "prepared"
            ? t(["ຜົນທີ່ກຽມໄວ້", "Prepared results", "ผลที่เตรียมไว้"])
            : t(["ຄຳນວນໃນເວັບ", "Computed in browser", "คำนวณในเบราว์เซอร์"])}</p>}
        <div className="panel"><ScenarioComparison series={series} lang={lang} /></div>
        {data && <section className="panel">
          <h2>{t(["ສະຫຼຸບມວນສານ", "Waste mass summary", "สรุปมวลขยะ"])} · {t([`${YEARS} ປີ`, `${YEARS} years`, `${YEARS} ปี`])}</h2>
          <dl className="mass-summary">{massFields.map(([field, label]) => <div key={field}>
            <dt>{t(label)}</dt><dd>{number.format(data.trajectory.filter(({ year }) => year > 0)
              .reduce((total, point) => total + point[field], 0))} t</dd>
          </div>)}</dl>
        </section>}
        <div className="controls">
          <a href={routeHref("/air")}>{t(["ເບິ່ງ PM₂.₅", "View PM₂.₅ for the selected preset", "ดู PM₂.₅ ของนโยบายสำเร็จรูปที่เลือก"])} →</a>
        </div>
      </section>
    </div>
  </>;
}
