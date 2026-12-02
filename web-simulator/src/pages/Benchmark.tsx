import { lazy, Suspense, useMemo, useState } from "react";
import { localize } from "../workspace/copy.ts";
import type { PageProps } from "../workspace/types.ts";

const Map = lazy(() => import("./BenchmarkMap.tsx"));
const EChartBox = lazy(() => import("../components/charts/EChartBox.tsx").then((m) => ({ default: m.EChartBox })));

type SortKey = "iso3" | "actual" | "pct_error";

export default function Benchmark({ bundle, lang }: PageProps) {
  const [query, setQuery] = useState("");
  const [map, setMap] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>("iso3");
  const t = localize(lang);
  const number = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 });
  const summary = bundle.validation_126.summary;

  const scatterOption = useMemo(() => {
    const others: [number, number, string][] = [];
    const lao: [number, number, string][] = [];
    for (const c of bundle.validation_126.countries) {
      const pt: [number, number, string] = [
        Number(Math.log1p(Math.max(c.actual, 0)).toFixed(3)),
        Number(Math.log1p(Math.max(c.predicted, 0)).toFixed(3)),
        c.iso3,
      ];
      if (c.iso3 === "LAO") lao.push(pt);
      else others.push(pt);
    }
    return {
      animation: false,
      grid: { left: 16, right: 20, top: 36, bottom: 44, containLabel: true },
      tooltip: {
        trigger: "item",
        confine: true,
        formatter: (p: { data: [number, number, string] }) =>
          `${p.data[2]}<br/>log1p(Obs): ${p.data[0]}<br/>log1p(Model): ${p.data[1]}`,
      },
      legend: { bottom: 0 },
      xAxis: { type: "value", name: "log1p(EDGAR Obs)", nameLocation: "middle", nameGap: 24, min: 0, max: 9 },
      yAxis: { type: "value", name: "log1p(Model)", nameTextStyle: { align: "left" }, min: 0, max: 9 },
      series: [
        { name: "1:1", type: "line", symbol: "none", silent: true, lineStyle: { type: "dashed", color: "#94a3b8", width: 1.5 }, data: [[0, 0], [9, 9]] },
        { name: t(["125 ປະເທດ", "125 countries", "125 ประเทศ"]), type: "scatter", symbolSize: 7, itemStyle: { color: "rgba(52, 77, 163, 0.55)" }, data: others },
        { name: "LAO", type: "scatter", symbolSize: 13, itemStyle: { color: "#147d64", borderColor: "#102b46", borderWidth: 2 }, data: lao },
      ],
    };
  }, [bundle, t]);

  const rows = bundle.validation_126.countries.map((row) => ({ ...row,
    searchName: row.iso3 === "LAO" ? `${row.iso3} ລາວ Laos ลาว` : row.iso3,
  }))
    .filter((row) => `${row.searchName} ${row.ipcc_zone}`.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => sortBy === "iso3" ? a.iso3.localeCompare(b.iso3) : b[sortBy] - a[sortBy]);

  return <>
    <section className="panel">
      <h2>{t(["ທັງໝົດ 126 ປະເທດ · 4.A–4.C", "All 126 · 4.A–4.C", "ทั้งหมด 126 ประเทศ · 4.A–4.C"])}</h2>
      <p className="muted">Zero-fit IPCC 2019 physics · r(log1p) = {summary.zero_fit_pearson_r_log1p} · R²(log1p) = {summary.zero_fit_r2_log1p} · MedAPE = {summary.zero_fit_median_ape_pct}%</p>
      <Suspense fallback={<div className="skeleton-box mt-3" aria-busy="true" />}>
        <EChartBox option={scatterOption} height={290} />
      </Suspense>
    </section>
    <section className="panel">
      <div className="controls my-3">
        <label>{t(["ຄົ້ນຫາປະເທດ", "Find country by ISO3", "ค้นประเทศด้วย ISO3"])}
          <input type="search" value={query} placeholder="LAO, THA, VNM…" onChange={(event) => setQuery(event.target.value)} />
        </label>
        <label>{t(["ຈັດລຽງຕາມ", "Sort by", "เรียงตาม"])}
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value as SortKey)}>
            <option value="iso3">ISO3 (A–Z)</option>
            <option value="actual">{t(["ຄ່າອ້າງອີງ (ສູງ→ຕ່ຳ)", "Observed (high→low)", "ค่าอ้างอิง (สูง→ต่ำ)"])}</option>
            <option value="pct_error">{t(["ຄວາມຄາດເຄື່ອນ (ສູງ→ຕ່ຳ)", "Error % (high→low)", "ความคลาดเคลื่อน (สูง→ต่ำ)"])}</option>
          </select>
        </label>
        <button aria-expanded={map} onClick={() => setMap(!map)}>{t(["ແຜນທີ່ເມືອງ", "Benchmark city map", "แผนที่เมืองเปรียบเทียบ"])}</button>
      </div>
      {map && <Suspense fallback={<div className="map-wrap skeleton-box" role="status" aria-busy="true" style={{ height: 340 }} />}>
        <Map cities={bundle.global_10_cities.cities} lang={lang} />
      </Suspense>}
      <div className="scroll-table"><table>
        <thead><tr><th>ISO3</th><th>{t(["ຄ່າອ້າງອີງ", "Observed", "ค่าอ้างอิง"])} (t CO₂e/km²/yr)</th>
          <th>{t(["ຄ່າຈຳລອງ", "Model", "โมเดล"])} (t CO₂e/km²/yr)</th><th>Error (%)</th></tr></thead>
        <tbody>{rows.map((row) => <tr key={row.iso3}><th scope="row"><a href={`#/country/${row.iso3}`}>{row.iso3}</a></th>
          <td>{number.format(row.actual)}</td><td>{number.format(row.predicted)}</td><td>{number.format(row.pct_error)}%</td></tr>)}</tbody>
      </table></div>
      {!rows.length && <p>{t(["ບໍ່ພົບປະເທດ", "No matching countries", "ไม่พบประเทศที่ตรงกับคำค้น"])}</p>}
    </section>
  </>;
}
