import { useMemo } from "react";
import Chart from "../workspace/Chart.tsx";
import { localize, scenarioNames } from "../workspace/copy.ts";
import { BASELINE, presetResult } from "../workspace/model.ts";
import type { PageProps } from "../workspace/types.ts";
import { Selections } from "../workspace/ui.tsx";

export default function Air(props: PageProps) {
  const { bundle, lang, cityId, scenarioId } = props;
  const t = localize(lang);
  const data = useMemo(() => [...new Set([BASELINE, scenarioId])].map((id) => ({
    id, trajectory: presetResult(bundle, cityId, id).trajectory,
  })), [bundle, cityId, scenarioId]);
  const series = data.map(({ id, trajectory }) => ({ label: t(scenarioNames[id]), trajectory }));
  const year = t(["ປີ", "Year", "ปี"]);
  return <>
    <section className="panel controls"><Selections {...props} /></section>
    <div className="cards">
      <section className="panel"><h2>{t(["ການປ່ອຍ PM₂.₅", "PM₂.₅ loading", "การปล่อย PM₂.₅ ต่อพื้นที่"])}</h2>
        <Chart {...{ series, year }} field="pm25_loading_kg_km2_yr" unit="kg/km²/yr" /></section>
      <section className="panel"><h2>Box PM₂.₅ · {t(["ການຄັດກອງ", "Screening level", "ระดับคัดกรอง"])}</h2>
        <p className="muted">{t(["ຄ່າເພີ່ມຄວາມເຂັ້ມຂຸ້ນປະເມີນ; AQI ໃຊ້ນິຍາມອື່ນ", "Estimated concentration increment in µg/m³. AQI uses a separate definition.", "ค่าประมาณความเข้มข้นที่เพิ่มขึ้น หน่วย µg/m³ ส่วน AQI ใช้นิยามแยกกัน"])}</p>
        <Chart {...{ series, year }} field="pm25_box_delta_c_ug_m3" unit="µg/m³" />
        <details><summary>{t(["ຈຸດສູງສຸດລະດູແລ້ງ", "Dry-season peak", "ค่าสูงสุดช่วงฤดูแล้ง"])}</summary>
          <Chart {...{ series, year }} field="pm25_box_dry_peak_delta_c_ug_m3" unit="µg/m³" /></details>
      </section>
    </div>
  </>;
}
