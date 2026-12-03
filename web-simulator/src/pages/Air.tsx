import { Wind } from "lucide-react";
import { useMemo } from "react";
import Chart from "../workspace/Chart.tsx";
import { localize, numberLocale, scenarioNames, technicalTips, type Copy } from "../workspace/copy.ts";
import { BASELINE, presetResult } from "../workspace/model.ts";
import type { PageProps } from "../workspace/types.ts";
import { InfoTip, Selections } from "../workspace/ui.tsx";

const stagnationLabels: Record<string, Copy> = {
  high: ["ສູງ", "High", "สูง"],
  moderate: ["ປານກາງ", "Moderate", "ปานกลาง"],
  low: ["ຕ່ຳ", "Low", "ต่ำ"],
};

export default function Air(props: PageProps) {
  const { bundle, lang, cityId, scenarioId } = props;
  const t = localize(lang);
  const city = bundle.city_presets[cityId];
  const number = new Intl.NumberFormat(numberLocale(lang), { maximumFractionDigits: 4 });
  const dryVentilation = city.climate.dry_season_vc_harmonic_m2_s;
  const data = useMemo(() => [...new Set([BASELINE, scenarioId])].map((id) => ({
    id, trajectory: presetResult(bundle, cityId, id).trajectory,
  })), [bundle, cityId, scenarioId]);
  const series = data.map(({ id, trajectory }) => ({ label: t(scenarioNames[id]), trajectory }));
  const year = t(["ປີ", "Year", "ปี"]);
  const last = data.at(-1)!.trajectory.at(-1)!;
  const indicators = [
    { label: t(["ຄ່າສູງສຸດລະດູແລ້ງ", "Dry-season peak increment", "ค่าที่เพิ่มขึ้นสูงสุดในฤดูแล้ง"]), value: last.pm25_box_dry_peak_delta_c_ug_m3, unit: "µg/m³" },
    { label: t(["ຄ່າເພີ່ມສະເລ່ຍລາຍປີ", "Annual mean increment", "ค่าที่เพิ่มขึ้นเฉลี่ยรายปี"]), value: last.pm25_box_delta_c_ug_m3, unit: "µg/m³" },
    { label: t(["ການປ່ອຍ PM₂.₅ ຕໍ່ພື້ນທີ່", "PM₂.₅ emission loading", "การปล่อย PM₂.₅ ต่อพื้นที่"]), value: last.pm25_loading_kg_km2_yr, unit: "kg/km²/yr" },
  ];
  const riskTone = last.dry_peak_stagnation_risk === "high" ? "delta-bad" : last.dry_peak_stagnation_risk === "moderate" ? "muted" : "delta-good";
  return <>
    <section className="panel controls"><Selections {...props} /></section>
    <section className="panel">
      <div className="controls !items-center !justify-between">
        <div>
          <h2 className="section-icon"><Wind size={20} aria-hidden="true" />Box PM₂.₅ · {t(["ຈຸດສູງສຸດລະດູແລ້ງ (ລະດັບຄັດກອງ)", "Dry-season peak (screening level)", "ค่าสูงสุดช่วงฤดูแล้ง (ระดับคัดกรอง)"])}</h2>
          <p className="muted">{t(["ແບບຈຳລອງປະເມີນວ່າຂີ້ເຫຍື້ອເພີ່ມ PM₂.₅ ໃນອາກາດເທົ່າໃດ (µg/m³). ຄ່າ AQI ຂອງສະຖານີອີງໃສ່ຄ່າທີ່ວັດໄດ້.", "The model estimates how much waste adds to PM₂.₅ in the air (µg/m³). Station AQI uses measured concentrations.", "แบบจำลองประเมินว่าขยะเพิ่ม PM₂.₅ ในอากาศเท่าไร (µg/m³) ค่า AQI ของสถานีอ้างอิงความเข้มข้นที่วัดได้"])}</p>
        </div>
        <div className="pill-row !my-0">
          <span className="source-pill tabular-nums">VC: {number.format(city.climate.vc_harmonic_m2_s)} / {dryVentilation == null ? "—" : number.format(dryVentilation)} m²/s</span>
          <span className={`source-pill ${riskTone}`}>{t(["ຄວາມສ່ຽງອາກາດນິ້ງ", "Stagnation", "อากาศนิ่ง"])}: {t(stagnationLabels[last.dry_peak_stagnation_risk] ?? ["—", "—", "—"])}</span>
        </div>
      </div>
      <dl className="risk-kpis" aria-label={`${year} ${last.year}`}>
        {indicators.map(({ label, value, unit }) => <div key={label}><dt>{label} · {year} {last.year}</dt>
          <dd>{number.format(value)} <small>{unit}</small></dd></div>)}
      </dl>
      <p className="muted">{t(technicalTips.screening.label)} <InfoTip topic="screening" lang={lang} /></p>
      <Chart {...{ series, year, lang }} field="pm25_box_dry_peak_delta_c_ug_m3" unit="µg/m³" />
    </section>
    <div className="cards">
      <section className="panel"><h2>{t(["ການປ່ອຍ PM₂.₅ ຕໍ່ພື້ນທີ່", "PM₂.₅ emission loading", "การปล่อย PM₂.₅ ต่อพื้นที่"])}</h2>
        <Chart {...{ series, year, lang }} field="pm25_loading_kg_km2_yr" unit="kg/km²/yr" /></section>
      <section className="panel"><h2>{t(["ຄ່າສະເລ່ຍລາຍປີ Box PM₂.₅", "Annual mean Box PM₂.₅", "ค่าเฉลี่ยรายปี Box PM₂.₅"])}</h2>
        <Chart {...{ series, year, lang }} field="pm25_box_delta_c_ug_m3" unit="µg/m³" /></section>
    </div>
  </>;
}
