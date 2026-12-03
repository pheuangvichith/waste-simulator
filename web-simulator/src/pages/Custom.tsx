import { FileSpreadsheet, FlaskConical, Upload } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { cityNames, comparisonLabels, inputNames, localize } from "../workspace/copy.ts";
import { compare, draftFrom, fields, importDraft, prepareCity, type Draft, type Experiment, type Level } from "../workspace/experiment.ts";
import { download } from "../workspace/model.ts";
import { Dialog } from "../workspace/ui.tsx";
import type { PageProps } from "../workspace/types.ts";
import Results from "../workspace/Results.tsx";

export default function Custom({ bundle, lang, path, cityId, experiment, setExperiment, experimentDraft, setExperimentDraft, routeHref }: PageProps) {
  const t = localize(lang);
  const copyFrom = path.split("/")[3];
  const saved = !copyFrom || experimentDraft?.path === path ? experimentDraft : null;
  const copiedProfile = copyFrom && bundle.city_presets[copyFrom] ? copyFrom : null;
  const resumed = saved ? saved.lastRun : copiedProfile ? null : experiment;
  const [template, setTemplate] = useState(saved?.template ?? (copiedProfile ?? resumed?.template) ?? cityId);
  const base = bundle.city_presets[template];
  const [draft, setDraft] = useState<Draft>(() => saved?.draft ?? draftFrom(resumed?.city ?? base, template));
  const [name, setName] = useState(saved?.name ?? resumed?.city.name ?? "");
  const [displayRun, setDisplayRun] = useState<Experiment | null>(resumed);
  const [accepted, setAccepted] = useState(false);
  const [edited, setEdited] = useState(saved?.edited ?? false);
  const [mobile, setMobile] = useState("setup");
  const [low, setLow] = useState(saved?.low ?? resumed?.volumes.low?.toString() ?? "");
  const [high, setHigh] = useState(saved?.high ?? resumed?.volumes.high?.toString() ?? "");
  const [targets, setTargets] = useState(saved?.targets ?? {
    collection: resumed?.assumptions.collection.toString() ?? "",
    burning: resumed?.assumptions.burning.toString() ?? "",
    capture: resumed?.assumptions.capture.toString() ?? "",
  });
  useEffect(() => {
    setExperimentDraft({ path, template, draft, name, low, high, targets, edited, lastRun: displayRun });
  }, [path, template, draft, name, low, high, targets, edited, displayRun, setExperimentDraft]);
  const [message, setMessage] = useState("");
  const errors = useRef<HTMLDivElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const prepared = useMemo(() => prepareCity(base, name.trim() || base.name, draft), [base, draft, name]);
  const result = prepared.city;
  const close = t(["ປິດ", "Close", "ปิด"]);
  const labels = comparisonLabels;

  function inputField([key, unit]: (typeof fields)[number]) {
    const rawSource = draft[key].source;
    const isManual = rawSource === "Manual entry" || rawSource === "ປ້ອນເອງ" || rawSource === "กรอกเอง";
    const isCsv = rawSource.toLowerCase().endsWith(".csv");
    const pillClass = isManual ? "source-pill manual" : isCsv ? "source-pill csv" : "source-pill";
    const displayUnit = unit === "km2" ? "km²" : unit;
    return <label key={key}>{t(inputNames[key])} ({displayUnit})
      <input id={`input-${key}`} type="number" step="any" value={draft[key].value}
        aria-invalid={prepared.invalid.includes(key)}
        onChange={(event) => changeInputs({ ...draft, [key]: { value: event.target.value,
          source: "Manual entry" } })} />
      <span className={pillClass}>{isManual ? t(["ປ້ອນເອງ", "Manual entry", "กรอกเอง"]) : cityNames[rawSource] ? t(cityNames[rawSource]) : rawSource}</span>
      {key === "landfill_remaining_capacity_tons" && <small className="muted">
        {t(["ປ່ອຍຫວ່າງເພື່ອໃຊ້ຄວາມຈຸບໍ່ຈຳກັດ", "Blank models the landfill without a capacity limit.", "เว้นว่างเพื่อจำลองหลุมฝังกลบแบบไม่จำกัดความจุ"])}
      </small>}
    </label>;
  }

  function changeInputs(next: Draft) {
    setDraft(next);
    setAccepted(false);
    setEdited(true);
  }

  function sample() {
    if (edited && !window.confirm(t(["ແທນທີ່ຂໍ້ມູນຮ່າງ?", "Replace the current draft?", "แทนที่ร่างปัจจุบันหรือไม่"]))) return;
    changeInputs(draftFrom(base, template));
    setName("");
    setMessage("");
  }

  function reportError(error: string) {
    setMessage(error);
    requestAnimationFrame(() => errors.current?.focus());
  }

  async function read(file: File) {
    if (edited && !window.confirm(t(["ແທນທີ່ຂໍ້ມູນຮ່າງ?", "Replace the current draft?", "แทนที่ร่างปัจจุบันหรือไม่"]))) {
      if (upload.current) upload.current.value = "";
      return;
    }
    try {
      changeInputs(importDraft(await file.text(), draftFrom(base, template), file.name));
      setMessage("");
    } catch (error) {
      reportError(t(["ກວດໄຟລ໌ CSV", "Check CSV header, field and unit", "ตรวจหัวตาราง ฟิลด์ และหน่วยของ CSV"]) + " · " + (error instanceof Error ? error.message : "CSV"));
    } finally {
      if (upload.current) upload.current.value = "";
    }
  }

  function simulate() {
    if (!result || !accepted) return reportError(t(["ກວດແລະຢືນຢັນຄ່າ", "Review and confirm the inputs.", "ตรวจและยืนยันข้อมูลก่อนรัน"]));
    const mid = result.msw_tons_per_day;
    const volumes: Partial<Record<Level, number>> = { mid };
    if (low.trim() || high.trim()) {
      const minimum = Number(low);
      const maximum = Number(high);
      if (!low.trim() || !high.trim() || !Number.isFinite(minimum) || !Number.isFinite(maximum) || minimum < 0 || minimum > mid || mid > maximum) {
        return reportError(t(["ຄ່າຕ່ຳ ≤ ກາງ ≤ ສູງ", "Enter both volumes with 0 ≤ low ≤ mid ≤ high.", "ใส่ทั้งสองค่าโดย 0 ≤ ต่ำ ≤ กลาง ≤ สูง"]));
      }
      volumes.low = minimum;
      volumes.high = maximum;
    }
    const collection = result.base_routing.formal_collection_rate * 100;
    const burning = result.base_routing.open_burn_share_of_uncollected * 100;
    const capture = result.base_lfg_capture_efficiency * 100;
    const assumptions: Experiment["assumptions"] = {
      collection: targets.collection === "" ? Math.min(100, collection + 10) : Number(targets.collection),
      burning: targets.burning === "" ? burning / 2 : Number(targets.burning),
      capture: targets.capture === "" ? Math.min(100, capture + 20) : Number(targets.capture),
    };
    if (!Object.values(assumptions).every((value) => Number.isFinite(value) && value >= 0 && value <= 100) ||
        assumptions.collection < collection || assumptions.burning > burning || assumptions.capture < capture) {
      return reportError(t(["ກວດເປົ້າໝາຍນະໂຍບາຍ", "Check policy targets against the baseline.", "ตรวจค่าเป้าหมายเทียบกับกรณีฐาน"]));
    }
    try {
      const comparison = compare(result, template, assumptions, volumes);
      setExperiment(comparison);
      setDisplayRun(comparison);
      setEdited(false);
      setMessage("");
      setMobile("results");
    } catch {
      reportError(t(["ຈຳລອງບໍ່ສຳເລັດ", "Simulation failed. Review the inputs.", "จำลองไม่สำเร็จ โปรดตรวจข้อมูล"]));
    }
  }

  return <>
    <div className="controls mobile-switch">
      <button aria-pressed={mobile === "setup"} onClick={() => setMobile("setup")}>{t(["ຕັ້ງຄ່າ", "Setup", "ตั้งค่า"])}</button>
      <button aria-pressed={mobile === "results"} onClick={() => setMobile("results")}>{t(["ຜົນ", "Results", "ดูผล"])}</button>
    </div>
    <div className="work-grid" data-mobile={mobile}>
      <section className="panel setup-pane">
        <h2 className="section-icon"><FileSpreadsheet size={20} aria-hidden="true" />{t(["ຂໍ້ມູນເມືອງ", "District inputs", "ข้อมูลอำเภอ"])}</h2>
        <label>{t(["ໂປຣໄຟລ໌ຕົ້ນແບບ", "Template profile", "โปรไฟล์ต้นแบบ"])}
          <select value={template} onChange={(event) => {
            const next = event.target.value;
            if (edited && !window.confirm(t(["ແທນທີ່ຂໍ້ມູນຮ່າງ?", "Replace the current draft?", "แทนที่ร่างปัจจุบันหรือไม่"]))) return;
            setTemplate(next);
            changeInputs(draftFrom(bundle.city_presets[next], next));
          }}>{Object.entries(cityNames).map(([id, copy]) => <option key={id} value={id}>{t(copy)}</option>)}</select>
        </label>
        <div className="controls mt-3">
          <button onClick={sample}>{t(["ໃຊ້ຕົວຢ່າງ", "Use sample", "ใช้ตัวอย่าง"])}</button>
          <button onClick={() => upload.current?.click()}><Upload size={16} aria-hidden="true" />{t(["ນຳເຂົ້າ CSV", "Import CSV", "นำเข้า CSV"])}</button>
          <input hidden ref={upload} type="file" accept=".csv,text/csv" onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void read(file);
          }} />
          <button onClick={() => download("waste-inputs.csv", "\uFEFFfield,value,unit,source\n" +
            fields.map(([key, unit]) => `${key},${draftFrom(base, template)[key].value},${unit},${template}`).join("\n"), "text/csv")}>
            {t(["ແບບຟອມ CSV", "CSV template", "เทมเพลต CSV"])}
          </button>
        </div>
        <div ref={errors} tabIndex={-1} className="error" role={message ? "alert" : undefined}>
          {message}
          {prepared.invalid.map((key) => <div key={key}><a href={`#input-${key}`} onClick={(event) => {
            event.preventDefault(); document.getElementById(`input-${key}`)?.focus();
          }}>{t(inputNames[key])}</a> · {t(["ກວດຄ່າ", "Check value", "ตรวจค่า"])}</div>)}
          {prepared.allocationError && <p>{t(["ກວດຜົນລວມສັດສ່ວນ", "Check composition and routing sums.", "ตรวจผลรวมองค์ประกอบและสัดส่วนการจัดการ"])}</p>}
        </div>
        <div className="field-list">
          <label>{t(["ຊື່ກໍລະນີ", "Case name", "ชื่อกรณี"])}
            <input value={name} onChange={(event) => { setName(event.target.value); setEdited(true); setAccepted(false); }} />
          </label>
          {fields.slice(0, 8).map(inputField)}
          <details open={prepared.invalid.some((key) => fields.findIndex(([field]) => field === key) >= 8) || prepared.allocationError || undefined}>
            <summary>{t(["ອົງປະກອບແລະການຈັດການ", "Composition and advanced routing", "องค์ประกอบและการจัดการขยะเพิ่มเติม"])}</summary>
            <div className="field-list">{fields.slice(8).map(inputField)}</div>
          </details>
        </div>
        <Dialog title={t(["ກົດການຈັດສັນ", "Allocation rules", "กฎการจัดสรร"])} close={close}>
          <p>{t(["ຜົນລວມອົງປະກອບ 100%", "Composition sums to 100%. Compost and digestion share collected organics. Burning and scattering share uncollected waste.", "องค์ประกอบรวม 100% การหมักและย่อยใช้ฐานขยะอินทรีย์ที่เก็บได้ ส่วนการเผาและกระจายใช้ฐานขยะที่เก็บไม่ได้"])}</p>
        </Dialog>
        <Dialog title={t(["ບັນທຶກກໍລະນີ", "Save case", "บันทึกกรณีศึกษา"])} close={close}>
          <p>{t(["ບັນທຶກຢູ່ເບຣົາເຊີນີ້", "Save the current draft in this browser.", "บันทึกร่างปัจจุบันในเบราว์เซอร์นี้"])}</p>
          <button onClick={() => {
            try {
              localStorage.setItem("waste-simulator-draft-v2", JSON.stringify({ template, draft, name, low, high, targets }));
              setMessage(t(["ບັນທຶກແລ້ວ", "Draft saved.", "บันทึกร่างแล้ว"]));
            } catch {
              setMessage(t(["ບັນທຶກບໍ່ໄດ້", "Could not save the draft.", "บันทึกร่างไม่สำเร็จ"]));
            }
          }}>{t(["ບັນທຶກ", "Save draft", "บันทึกร่าง"])}</button>
          <button onClick={() => {
            try {
              const saved = JSON.parse(localStorage.getItem("waste-simulator-draft-v2") ?? "null");
              if (!saved || !bundle.city_presets[saved.template] || !fields.every(([key]) =>
                typeof saved.draft?.[key]?.value === "string" && typeof saved.draft[key].source === "string")) {
                throw new Error("draft");
              }
              if (edited && !window.confirm(t(["ແທນທີ່ຂໍ້ມູນຮ່າງ?", "Replace the current draft?", "แทนที่ร่างปัจจุบันหรือไม่"]))) return;
              setTemplate(saved.template);
              changeInputs(saved.draft);
              setName(typeof saved.name === "string" ? saved.name : "");
              setLow(typeof saved.low === "string" ? saved.low : "");
              setHigh(typeof saved.high === "string" ? saved.high : "");
              setTargets({
                collection: typeof saved.targets?.collection === "string" ? saved.targets.collection : "",
                burning: typeof saved.targets?.burning === "string" ? saved.targets.burning : "",
                capture: typeof saved.targets?.capture === "string" ? saved.targets.capture : "",
              });
              setMessage(t(["ເປີດຮ່າງແລ້ວ", "Draft restored.", "เปิดร่างแล้ว"]));
            } catch {
              setMessage(t(["ບໍ່ພົບຮ່າງ", "No compatible draft found.", "ไม่พบร่างที่เปิดได้"]));
            }
          }}>{t(["ເປີດຮ່າງ", "Restore draft", "เปิดร่าง"])}</button>
          <p aria-live="polite">{message}</p>
        </Dialog>
        <details><summary>{t(["ສົມມຸດຖານຈາກຕົ້ນແບບ", "Inherited assumptions", "สมมติฐานจากโปรไฟล์ต้นแบบ"])}</summary>
          <pre className="scroll-table text-xs">{JSON.stringify(result ?? base, null, 2)}</pre>
        </details>
        <label className="!flex items-start"><input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} />
          {t(["ຢືນຢັນຂໍ້ມູນແລະສົມມຸດຖານ", "I reviewed the inputs and inherited assumptions", "ตรวจข้อมูลและสมมติฐานจากโปรไฟล์แล้ว"])}
        </label>
        <div className="field-list">
          {Object.entries(labels).map(([key, label]) => <label key={key}>{t(label)} (%)
            <input type="number" min="0" max="100" step="any" value={targets[key as keyof typeof targets]}
              onChange={(event) => { setTargets({ ...targets, [key]: event.target.value }); setEdited(true); }} />
          </label>)}
          <p className="muted">{t(["ເກັບ +10 ຈຸດ · ເຜົາ ÷2 · ດັກກາຊ +20 ຈຸດ", "Blank targets use +10 percentage points collection, half the baseline open burning rate and +20 points gas capture, capped at 100%. Existing routing shares determine disposal.", "ช่องว่างใช้เก็บเพิ่ม 10 จุดเปอร์เซ็นต์ ลดอัตราเผาเหลือครึ่งหนึ่ง และเพิ่มการดักก๊าซ 20 จุด สูงสุด 100% ปลายทางใช้สัดส่วนการจัดการเดิม"])}</p>
          <div className="controls">
            <button type="button" className="pill-btn" onClick={() => {
              const mid = Number(draft.msw_tons_per_day.value);
              if (Number.isFinite(mid) && mid > 0) {
                setLow(Number((mid * 0.8).toFixed(1)).toString());
                setHigh(Number((mid * 1.2).toFixed(1)).toString());
                setEdited(true);
              }
            }}>{t(["ຕັ້ງຊ່ວງ ±20% ອັດຕະໂນມັດ", "Auto-fill ±20% range", "เติมช่วง ±20% อัตโนมัติ"])}</button>
          </div>
          {(["low", "high"] as const).map((level, index) => <label key={level}>{index ? t(["ສູງ", "High waste volume", "ปริมาณขยะสูง"]) : t(["ຕ່ຳ", "Low waste volume", "ปริมาณขยะต่ำ"])} (t/day)
            <input type="number" min="0" step="any" value={index ? high : low}
              onChange={(event) => { (index ? setHigh : setLow)(event.target.value); setEdited(true); }} />
          </label>)}
        </div>
        <button className="primary" onClick={simulate}><FlaskConical size={17} aria-hidden="true" />{t(["ຈຳລອງແລະທຽບ", "Run comparison", "รันเปรียบเทียบ"])}</button>
      </section>
      <section className="panel result-pane">
        <header className="comparison-banner ws-hero-surface">
          <div>
            <h2>{t(["ຜົນປຽບທຽບ", "Policy comparison", "ผลเปรียบเทียบนโยบาย"])}</h2>
            {displayRun && <p>{displayRun.city.name === bundle.city_presets[displayRun.template]?.name ? t(cityNames[displayRun.template]) : displayRun.city.name} · {t(["ກໍລະນີຖານ + 3 ນະໂຍບາຍ", "Baseline + 3 policies", "กรณีฐาน + 3 นโยบาย"])}</p>}
          </div>
          {displayRun && <a className="button primary" href={routeHref("/reports")}>{t(["ສົ່ງອອກຜົນ", "Export results", "ส่งออกผล"])}</a>}
        </header>
        {displayRun ? <>
          {edited && <p className="comparison-notice" role="status">{t(["ມີຄ່າທີ່ລໍຖ້າຈຳລອງ", "Inputs changed. Showing the last completed run.", "ข้อมูลเปลี่ยนแล้ว กำลังแสดงผลจากรอบล่าสุด"])}</p>}
          <Results experiment={displayRun} {...{ lang, labels }} />
        </> : <div className="empty-state">
          <p><strong>{t(["ວິທີທົດລອງຂໍ້ມູນຂອງທ່ານ", "How to test your own district data", "วิธีทดลองด้วยข้อมูลพื้นที่ของคุณ"])}</strong></p>
          <ol>
            <li>{t(["ນຳເຂົ້າ CSV ຫຼື ແກ້ໄຂຕົວເລກຢູ່ດ້ານຊ້າຍ", "Import a CSV file or edit the district inputs on the left", "นำเข้าไฟล์ CSV หรือกรอกข้อมูลพื้นที่ด้านซ้าย"])}</li>
            <li>{t(["ກວດສອບປ້າຍທີ່ມາ ແລະ ຕິກຢືນຢັນສົມມຸດຖານ", "Review provenance pills and check the confirmation box", "ตรวจป้ายที่มาของค่าและติ๊กยืนยันสมมติฐาน"])}</li>
            <li>{t(["ກົດຈຳລອງເພື່ອທຽບ 3 ນະໂຍບາຍ (ເກັບ / ເຜົາ / ດັກກາຊ)", "Click Run comparison to compare 3 policies against your baseline", "กดรันเปรียบเทียบเพื่อเทียบ 3 นโยบายกับกรณีฐานของคุณ"])}</li>
          </ol>
          <div className="controls">
            <button onClick={sample}>{t(["ໂຫຼດຕົວຢ່າງ", "Load sample draft", "โหลดข้อมูลตัวอย่าง"])}</button>
          </div>
        </div>}
      </section>
    </div>
  </>;
}
