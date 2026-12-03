import { lazy, Suspense, useMemo, type CSSProperties } from "react";
import { ChartNoAxesCombined } from "lucide-react";
import type { CustomSeriesOption } from "echarts/charts";
import { localize, numberLocale, scenarioNames, type Copy } from "../workspace/copy.ts";
import { BASELINE, DEFAULT_CITY } from "../workspace/model.ts";
import type { PageProps } from "../workspace/types.ts";
import { Selections } from "../workspace/ui.tsx";

const driverNames: Record<string, Copy> = {
  doc_f_mult: ["ສັດສ່ວນ DOC ທີ່ຍ່ອຍສະຫຼາຍ", "Decomposable DOC fraction", "สัดส่วน DOC ที่ย่อยสลายได้"],
  mean_realized_growth: ["ອັດຕາເຕີບໂຕສະເລ່ຍ", "Mean realized growth", "อัตราเติบโตเฉลี่ยที่เกิดขึ้น"],
  k_mult: ["ອັດຕາຍ່ອຍສະຫຼາຍ k", "Decay rate k", "อัตราการย่อยสลาย k"],
  sanitary_cap_mult: ["ຄວາມຈຸຫຼຸມສຸຂາພິບານ", "Sanitary landfill capacity", "ความจุหลุมฝังกลบสุขาภิบาล"],
  legacy_cap_mult: ["ຄວາມຈຸຫຼຸມເກົ່າ", "Legacy landfill capacity", "ความจุหลุมฝังกลบเดิม"],
  open_burn_mult: ["ສັດສ່ວນການເຜົາກາງແຈ້ງ", "Open burning share", "สัดส่วนการเผากลางแจ้ง"],
  ef_pm25_mult: ["ປັດໄຈການປ່ອຍ PM₂.₅", "PM₂.₅ emission factor", "ปัจจัยการปล่อย PM₂.₅"],
};

const EChartBox = lazy(() => import("../components/charts/EChartBox.tsx").then((module) => ({ default: module.EChartBox })));

function uncertaintyBand(lower: number[], upper: number[]): CustomSeriesOption {
  return {
    type: "custom",
    data: [[0]],
    silent: true,
    tooltip: { show: false },
    z: 1,
    renderItem(params, api) {
      const visible = api.currentSeriesIndices();
      if (!visible.includes(0) || !visible.includes(2)) return;
      const bottom = lower.map((value, year) => api.coord([year, value]));
      const top = upper.map((value, year) => api.coord([year, value])).reverse();
      const { x, y, width, height } = params.coordSys as { type: string; x: number; y: number; width: number; height: number };
      return {
        type: "group",
        clipPath: { type: "rect", shape: { x, y, width, height } },
        children: [{ type: "polygon", shape: { points: [...bottom, ...top] }, style: { fill: "rgba(20, 125, 100, 0.14)" } }],
      };
    },
  };
}

export default function Risk(props: PageProps) {
  const { bundle, lang, cityId, scenarioId, experiment } = props;
  const t = localize(lang);
  const locale = numberLocale(lang);
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 20 });
  const percent = new Intl.NumberFormat(locale, { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const correlation = new Intl.NumberFormat(locale, { minimumFractionDigits: 3, maximumFractionDigits: 3, signDisplay: "always" });
  const entry = cityId === DEFAULT_CITY ? bundle.precomputed_vientiane[scenarioId] : undefined;
  const interval = entry?.stochastic;
  const baseline = bundle.precomputed_vientiane[BASELINE].trajectory;
  const baselineLabel = t(scenarioNames[BASELINE]);
  const yearLabel = t(["ປີ", "Year", "ปี"]);
  const option = useMemo(() => interval ? {
    animation: false,
    grid: { left: 8, right: 12, top: 32, bottom: 61, containLabel: true },
    legend: { bottom: 0, data: ["P05", "P50", "P95", baselineLabel] },
    tooltip: { trigger: "axis", confine: true },
    xAxis: { type: "category", name: yearLabel, nameLocation: "middle", nameGap: 24, data: interval.annual_ghg_density_p50.map((_, index) => index) },
    yAxis: { type: "value", name: "t CO₂e/km²/yr" },
    color: ["#607f9f", "#147d64", "#607f9f", "#637280"],
    series: [
      { name: "P05", type: "line", symbol: "none", lineStyle: { type: "dashed", width: 1.5 }, data: interval.annual_ghg_density_p05 },
      { name: "P50", type: "line", symbol: "none", z: 4, lineStyle: { width: 2.5 }, data: interval.annual_ghg_density_p50 },
      { name: "P95", type: "line", symbol: "none", lineStyle: { type: "dotted", width: 1.5 }, data: interval.annual_ghg_density_p95 },
      { name: baselineLabel, type: "line", symbol: "none", lineStyle: { type: "dashed", width: 1.8 },
        data: baseline.map(({ ghg_density_t_km2_yr }) => ghg_density_t_km2_yr) },
      uncertaintyBand(interval.annual_ghg_density_p05, interval.annual_ghg_density_p95),
    ],
  } : null, [interval, baseline, baselineLabel, yearLabel]);
  return <>
    <section className="panel controls"><Selections {...props} /></section>
    <section className="panel">
      <h2 className="section-icon"><ChartNoAxesCombined size={20} aria-hidden="true" />{t(["ຊ່ວງຄວາມບໍ່ແນ່ນອນ", "Uncertainty interval", "ช่วงความไม่แน่นอน"])} [P05, P95]</h2>
      {interval ? <><p>AR5 · Monte Carlo · n = {number.format(interval.n_paths)} · 15 {t(["ປີ", "years", "ปี"])}</p>
        <dl className="risk-kpis">
          <div><dt>{t(["ຊ່ວງປີທີ 15", "Year 15 interval", "ช่วงปีที่ 15"])} · P05–P95</dt>
            <dd>{number.format(interval.yr15_ghg_density_p05)}–{number.format(interval.yr15_ghg_density_p95)} <small>t CO₂e/km²/yr</small></dd></div>
          <div><dt>{t(["ຄ່າກາງປີທີ 15", "Year 15 median", "มัธยฐานปีที่ 15"])} · P50</dt>
            <dd>{number.format(interval.yr15_ghg_density_p50)} <small>t CO₂e/km²/yr</small></dd></div>
          <div><dt>{t(["ໂອກາດຂີ້ເຫຍື້ອລົ້ນ", "Overflow probability", "โอกาสขยะล้น"])}</dt>
            <dd>{percent.format(interval.prob_capacity_overflow)}</dd></div>
        </dl>
        {option && <Suspense fallback={<p role="status">{t(["ກຳລັງໂຫຼດ…", "Loading…", "กำลังโหลด…"])}</p>}><EChartBox option={option} /></Suspense>}
        <details><summary>{t(["ຂໍ້ມູນລາຍປີ", "Annual quantiles", "ช่วงผลรายปี"])}</summary>
          <div className="scroll-table"><table><thead><tr><th>{t(["ປີ", "Year", "ปี"])}</th><th>P05</th><th>P50</th><th>P95</th><th>{baselineLabel}</th></tr></thead>
            <tbody>{interval.annual_ghg_density_p50.map((value, index) => <tr key={index}><th scope="row">{index}</th>
              <td>{number.format(interval.annual_ghg_density_p05[index])}</td><td>{number.format(value)}</td><td>{number.format(interval.annual_ghg_density_p95[index])}</td><td>{number.format(baseline[index].ghg_density_t_km2_yr)}</td></tr>)}</tbody>
          </table></div>
        </details>
        <details open><summary>{t(["ຄວາມໄວຕໍ່ຕົວແປ (PRCC)", "Sensitivity drivers (PRCC)", "ปัจจัยที่ผลไวต่อการเปลี่ยนแปลง (PRCC)"])}</summary>
          <div className="scroll-table mt-2"><table>
            <thead><tr>
              <th>{t(["ຕົວແປ", "Driver", "ตัวแปร"])}</th>
              <th>PRCC</th>
              <th>Spearman ρ</th>
              <th>{t(["ທິດທາງ", "Direction", "ทิศทาง"])}</th>
            </tr></thead>
            <tbody>{entry.sensitivity_rank_prcc.yr15_ghg_density_drivers.map((row) => {
              const { driver: name, prcc, spearman_rho: rho, defined } = row as typeof row & { spearman_rho: number; defined: boolean };
              const cls = !defined ? "muted" : prcc > 0.05 ? "delta-bad" : prcc < -0.05 ? "delta-good" : "muted";
              const dir = !defined
                ? t(["ຄົງທີ່", "Inactive", "คงที่"])
                : prcc > 0.05
                  ? t(["↑ ເພີ່ມ GHG", "↑ Raises GHG", "↑ เพิ่ม GHG"])
                  : prcc < -0.05
                    ? t(["↓ ຫຼຸດ GHG", "↓ Lowers GHG", "↓ ลด GHG"])
                    : t(["ໜ້ອຍ", "Minor", "เล็กน้อย"]);
              return <tr key={name}>
                <th scope="row" title={name}>{driverNames[name] ? t(driverNames[name]) : name}</th>
                <td className={cls}>{defined ? <div className="prcc-cell">
                  <span>{correlation.format(prcc)}</span>
                  <span className="prcc-track" aria-hidden="true"><i style={{
                    "--bar-size": `${Math.abs(prcc) * 50}%`, "--bar-start": `${prcc < 0 ? (1 + prcc) * 50 : 50}%`,
                  } as CSSProperties} /></span>
                </div> : "—"}</td>
                <td>{defined ? correlation.format(rho) : "—"}</td>
                <td className={cls}>{dir}</td>
              </tr>;
            })}</tbody>
          </table></div>
        </details>
      </> : <p>{t(["ບໍ່ມີຜົນສະຖິຕິສຳລັບກໍລະນີນີ້", "A statistical interval is unavailable for this selection.", "ตัวเลือกนี้ไม่มีช่วงผลเชิงสถิติ"])}</p>}
      <a href={props.routeHref("/simulator/custom")}>{experiment?.runs.low ? t(["ເບິ່ງຜົນຕ່ຳ–ກາງ–ສູງ", "View the low–mid–high run", "ดูผลต่ำ–กลาง–สูง"]) :
        t(["ທົດສອບຕາມສົມມຸດຖານ", "Test a waste-volume range", "ทดลองช่วงปริมาณขยะ"])} →</a>
    </section>
  </>;
}
