import { useMemo } from "react";
import Chart from "../workspace/Chart.tsx";
import { localize, numberLocale, scenarioNames } from "../workspace/copy.ts";
import { BASELINE, presetResult } from "../workspace/model.ts";
import type { PageProps } from "../workspace/types.ts";
import { Selections } from "../workspace/ui.tsx";

export default function Air(props: PageProps) {
  const { bundle, lang, cityId, scenarioId } = props;
  const t = localize(lang);
  const city = bundle.city_presets[cityId];
  const number = new Intl.NumberFormat(numberLocale(lang), { maximumFractionDigits: 20 });
  const dryVentilation = city.climate.dry_season_vc_harmonic_m2_s;
  const data = useMemo(() => [...new Set([BASELINE, scenarioId])].map((id) => ({
    id, trajectory: presetResult(bundle, cityId, id).trajectory,
  })), [bundle, cityId, scenarioId]);
  const series = data.map(({ id, trajectory }) => ({ label: t(scenarioNames[id]), trajectory }));
  const year = t(["ປີ", "Year", "ปี"]);
  const last = data.at(-1)!.trajectory.at(-1)!;
  const riskTone = last.dry_peak_stagnation_risk === "high" ? "delta-bad" : last.dry_peak_stagnation_risk === "moderate" ? "muted" : "delta-good";
  return <>
    <section className="panel controls"><Selections {...props} /></section>
    <section className="panel">
      <div className="controls !items-center !justify-between">
        <div>
          <h2>Box PM₂.₅ · {t(["ຈຸດສູງສຸດລະດູແລ້ງ (ລະດັບຄັດກອງ)", "Dry-season peak (screening level)", "ค่าสูงสุดช่วงฤดูแล้ง (ระดับคัดกรอง)"])}</h2>
          <p className="muted">{t(["ຄ່າເພີ່ມຄວາມເຂັ້ມຂຸ້ນປະເມີນ (µg/m³) · ບໍ່ແມ່ນຄ່າ AQI ຈາກສະຖານີວັດຈິງ", "Estimated concentration increment (µg/m³) · Not a ground-station AQI reading.", "ค่าประมาณความเข้มข้นที่เพิ่มขึ้น (µg/m³) · ไม่ใช่ค่า AQI จากสถานีตรวจวัด"])}</p>
        </div>
        <div className="pill-row !my-0">
          <span className="source-pill tabular-nums">VC: {number.format(city.climate.vc_harmonic_m2_s)} / {dryVentilation == null ? "—" : number.format(dryVentilation)} m²/s</span>
          <span className={`source-pill ${riskTone}`}>{t(["ຄວາມສ່ຽງອາກາດນິ້ງ", "Stagnation", "อากาศนิ่ง"])}: {last.dry_peak_stagnation_risk}</span>
        </div>
      </div>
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
