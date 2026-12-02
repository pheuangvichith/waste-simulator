import { useMemo } from "react";
import Chart from "../workspace/Chart.tsx";
import { localize, routes, scenarioNames } from "../workspace/copy.ts";
import { BASELINE, presetResult, YEARS } from "../workspace/model.ts";
import { Selections } from "../workspace/ui.tsx";
import type { PageProps } from "../workspace/types.ts";

export default function Overview(props: PageProps) {
  const { bundle, lang, cityId, scenarioId } = props;
  const t = localize(lang);
  const data = useMemo(() => ({
    baseline: presetResult(bundle, cityId, BASELINE),
    policy: presetResult(bundle, cityId, scenarioId),
  }), [bundle, cityId, scenarioId]);
  const last = data.policy.trajectory.at(-1)!;
  const base = data.baseline.trajectory.at(-1)!;
  const number = new Intl.NumberFormat(lang, { maximumFractionDigits: 1, signDisplay: "exceptZero" });
  return <>
    <section className="panel controls"><Selections {...props} />
      <a className="primary button" href="#/simulator">{t(["ປັບນະໂຍບາຍ", "Adjust policy", "ปรับนโยบาย"])}</a>
      <a href="#/simulator/custom">{t(["ໃຊ້ຂໍ້ມູນຂອງຂ້ອຍ", "Use my data", "ใช้ข้อมูลของฉัน"])}</a>
    </section>
    <div className="dashboard-grid">
      <section className="panel">
        <h2>{t(["ການປ່ອຍ GHG ລາຍປີ", "Annual GHG emissions", "การปล่อย GHG รายปี"])}</h2>
        <p className="muted">AR5 · {YEARS} {t(["ປີ", "years", "ปี"])} · {data.policy.source === "prepared"
          ? t(["ຜົນທີ່ກຽມໄວ້", "Prepared result", "ผลที่เตรียมไว้"])
          : t(["ຄຳນວນໃນເວັບ", "Computed in browser", "คำนวณในเบราว์เซอร์"])}</p>
        <Chart series={[
          { label: t(scenarioNames[BASELINE]), trajectory: data.baseline.trajectory },
          ...(scenarioId === BASELINE ? [] : [{ label: t(scenarioNames[scenarioId]), trajectory: data.policy.trajectory }]),
        ]} field="total_ghg_t_co2e" unit="t CO₂e/yr" year={t(["ປີ", "Year", "ปี"])} />
      </section>
      <section className="panel">
        <h2>{t(["ທຽບກັບກໍລະນີຖານ", "Compared with baseline", "เทียบกับกรณีฐาน"])}</h2>
        <p>{t(["ປີສຸດທ້າຍ", "Final year", "ปีสุดท้าย"])}</p>
        <dl className="metrics">
          <dt>GHG</dt><dd>{number.format(last.total_ghg_t_co2e - base.total_ghg_t_co2e)} <small>t CO₂e/yr</small></dd>
          <dt>{t(["ຂີ້ເຫຍື້ອລົ້ນ", "Waste overflow", "ขยะล้น"])}</dt>
          <dd>{number.format(last.overflow_tons_yr - base.overflow_tons_yr)} <small>t/yr</small></dd>
        </dl>
      </section>
    </div>
    <div className="cards">
      <a className="panel" href="#/data-model"><h2>{t(routes[7][1])}</h2>All 126 (4.A–4.C) →</a>
      <a className="panel" href="#/simulator"><h2>{t(["ກໍລະນີທີ່ກຽມໄວ້", "Prepared scenarios", "กรณีที่เตรียมไว้"])}</h2>{t(["ເບິ່ງຂໍ້ມູນ", "Inspect inputs", "ดูข้อมูลตั้งต้น"])} →</a>
    </div>
  </>;
}
