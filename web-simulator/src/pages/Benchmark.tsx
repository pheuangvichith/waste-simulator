import { lazy, Suspense, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Map as MapIcon } from "lucide-react";
import { localize, numberLocale, type Copy } from "../workspace/copy.ts";
import type { PageProps } from "../workspace/types.ts";
import type { Global10CityRow } from "../engine/v2/types.ts";
import type { BenchmarkMarker, BenchmarkMapProps } from "./BenchmarkMap.tsx";
import "./benchmark-map.css";

const Map = lazy(() => import("./BenchmarkMap.tsx").catch(() => ({
  default: ({ unavailableLabel }: BenchmarkMapProps) => <div className="benchmark-map-stage benchmark-map-stage--unavailable" role="status">{unavailableLabel}</div>,
})));
const EChartBox = lazy(() => import("../components/charts/EChartBox.tsx").then((m) => ({ default: m.EChartBox })));

type SortKey = "iso3" | "actual" | "pct_error";

const stressTestNames: Record<string, Copy> = {
  vientiane: ["ວຽງຈັນ", "Vientiane", "เวียงจันทน์"],
  bangkok: ["ບາງກອກ", "Bangkok", "กรุงเทพฯ"],
  dhaka: ["ດາກາ", "Dhaka", "ธากา"],
  delhi: ["ເດລີ", "Delhi", "เดลี"],
  riyadh: ["ຣິຢາດ", "Riyadh", "ริยาด"],
  nairobi: ["ໄນໂຣບີ", "Nairobi", "ไนโรบี"],
  kampala: ["ກຳປາລາ", "Kampala", "กัมปาลา"],
  stockholm: ["ສະຕັອກໂຮມ", "Stockholm", "สตอกโฮล์ม"],
  santiago: ["ຊານຕິອາໂກ", "Santiago", "ซันติอาโก"],
  toronto: ["ໂຕຣອນໂຕ", "Toronto", "โทรอนโต"],
};

type CityMetric = "bau_t_co2e_per_t_msw" | "bau_yr15_dry_peak_dc_ug_m3" | "policy_ghg_delta_pct";
type CitySymbolStyle = Pick<BenchmarkMarker, "color" | "size" | "glyph">;
type Band = CitySymbolStyle & { label: Copy | string; includes: (value: number) => boolean };
type CityMetricDefinition = { label: Copy; detail: Copy; unit: string; bands: readonly [Band, ...Band[]] };

const cityMetrics: Record<CityMetric, CityMetricDefinition> = {
  bau_t_co2e_per_t_msw: {
    label: ["ຄວາມເຂັ້ມ GHG ກໍລະນີຖານ", "BAU GHG intensity", "ความเข้ม GHG กรณีฐาน"],
    detail: ["ປີທີ 15 · ການປ່ອຍຕໍ່ໂຕນຂີ້ເຫຍື້ອເທດສະບານ (MSW)", "Year 15 · Emissions per tonne of municipal solid waste (MSW)", "ปีที่ 15 · การปล่อยต่อหนึ่งตันขยะมูลฝอยชุมชน (MSW)"],
    unit: "t CO₂e/t MSW",
    bands: [
      { label: "<0.3", includes: (v) => v < 0.3, color: "#55867f", size: 8 },
      { label: "0.3–<0.6", includes: (v) => v < 0.6, color: "#56b8a4", size: 13 },
      { label: "≥0.6", includes: () => true, color: "#88ead5", size: 18 },
    ],
  },
  bau_yr15_dry_peak_dc_ug_m3: {
    label: ["PM₂.₅ ສູງສຸດລະດູແລ້ງ", "Dry-peak PM₂.₅", "PM₂.₅ สูงสุดฤดูแล้ง"],
    detail: ["ກໍລະນີຖານ ປີທີ 15 · ຄ່າເພີ່ມຂຶ້ນຈາກແບບຈຳລອງ Box ເພື່ອຄັດກອງເບື້ອງຕົ້ນ", "BAU, Year 15 · Box model increment for screening", "กรณีฐาน ปีที่ 15 · ความเข้มข้นที่เพิ่มขึ้นจากแบบจำลอง Box สำหรับการคัดกรอง"],
    unit: "µg/m³",
    bands: [
      { label: "0", includes: (v) => v === 0, color: "#8192ab", size: 8, glyph: "○" },
      { label: ">0–<1", includes: (v) => v < 1, color: "#7197dd", size: 8 },
      { label: "1–<5", includes: (v) => v < 5, color: "#94b6ff", size: 13 },
      { label: "≥5", includes: () => true, color: "#c3d3ff", size: 18 },
    ],
  },
  policy_ghg_delta_pct: {
    label: ["ການປ່ຽນແປງ GHG ຕາມນະໂຍບາຍ", "Policy GHG change", "การเปลี่ยนแปลง GHG จากนโยบาย"],
    detail: ["ປີທີ 15 · ການປ່ອຍຕາມນະໂຍບາຍ ທຽບກັບກໍລະນີຖານ", "Year 15 · Policy emissions versus baseline", "ปีที่ 15 · การปล่อยจากนโยบายเทียบกับกรณีฐาน"],
    unit: "%",
    bands: [
      { label: ["ຫຼຸດລົງ (<0%)", "Decrease (<0%)", "ลดลง (<0%)"], includes: (v) => v < 0, color: "#83e3c8", size: 16, glyph: "−" },
      { label: ["ເທົ່າເດີມ (0%)", "No change (0%)", "คงเดิม (0%)"], includes: (v) => v === 0, color: "#b0bed1", size: 16, glyph: "=" },
      { label: ["ເພີ່ມຂຶ້ນ (>0%)", "Increase (>0%)", "เพิ่มขึ้น (>0%)"], includes: () => true, color: "#ff98b6", size: 16, glyph: "+" },
    ],
  },
};

function CitySymbol({ color, size, glyph }: CitySymbolStyle) {
  return <span aria-hidden="true" className="benchmark-map-symbol" data-glyph={glyph} style={{ color, width: size, height: size }}>{glyph}</span>;
}

function StressTestCities({ cities, lang }: { cities: Global10CityRow[]; lang: PageProps["lang"] }) {
  const [mapOpen, setMapOpen] = useState(false);
  const [metric, setMetric] = useState<CityMetric>("bau_t_co2e_per_t_msw");
  const [selectedId, setSelected] = useState(cities[0]?.city_id);
  const t = localize(lang);
  const { label, detail, unit, bands } = cityMetrics[metric];
  const number = new Intl.NumberFormat(numberLocale(lang), { maximumFractionDigits: 4, signDisplay: unit === "%" ? "exceptZero" : "auto" });
  const markers: BenchmarkMarker[] = cities.map((city) => {
    const band = bands.find(({ includes }) => includes(city[metric])) ?? bands[0];
    return {
      id: city.city_id, label: stressTestNames[city.city_id] ? t(stressTestNames[city.city_id]) : city.city_id,
      value: `${number.format(city[metric])}${unit === "%" ? "" : " "}${unit}`,
      lon: city.lon, lat: city.lat, color: band.color, size: band.size, glyph: band.glyph,
    };
  });
  const loadingLabel = t(["ກຳລັງໂຫຼດແຜນທີ່…", "Loading city map…", "กำลังโหลดแผนที่เมือง…"]);
  const unavailableLabel = t(["ເປີດແຜນທີ່ບໍ່ໄດ້ ໃຫ້ເບິ່ງຄ່າໃນລາຍຊື່ເມືອງ", "Map unavailable. Use the city list to compare values.", "เปิดแผนที่ไม่ได้ ดูค่าเปรียบเทียบได้ในรายชื่อเมือง"]);

  return <section className="benchmark-map" aria-labelledby="benchmark-cities-heading">
    <header className="benchmark-map-header">
      <div>
        <h2 id="benchmark-cities-heading">{cities.length} {t(["ເມືອງທົດສອບແບບຈຳລອງ", "stress-test cities", "เมืองทดสอบโมเดล"])}</h2>
        <p>{t(["ປຽບທຽບຜົນຈຳລອງປີທີ 15. ຜົນກວດສອບລະດັບປະເທດຢູ່ດ້ານລຸ່ມ.", "Compare modeled Year 15 results. National validation is shown below.", "เปรียบเทียบผลจำลองปีที่ 15 ผลตรวจสอบระดับประเทศอยู่ด้านล่าง"])}</p>
      </div>
      <button className="benchmark-map-toggle" type="button" aria-expanded={mapOpen} aria-controls="benchmark-map-viewport"
        onClick={() => setMapOpen((open) => !open)}>
        <MapIcon size={17} aria-hidden="true" />
        {mapOpen ? t(["ປິດແຜນທີ່ເມືອງ", "Close city map", "ปิดแผนที่เมือง"]) : t(["ເປີດແຜນທີ່ເມືອງ", "Open city map", "เปิดแผนที่เมือง"])}
        {mapOpen ? <ArrowUp size={15} aria-hidden="true" /> : <ArrowDown size={15} aria-hidden="true" />}
      </button>
    </header>
    <div className="benchmark-map-body" data-map-open={mapOpen}>
      <div className="benchmark-map-main">
        <div id="benchmark-map-viewport" hidden={!mapOpen}>
          {mapOpen && <Suspense fallback={<div className="benchmark-map-stage" role="status" aria-busy="true">{loadingLabel}</div>}>
            <Map {...{ markers, selectedId, setSelected, lang, loadingLabel, unavailableLabel }} />
          </Suspense>}
        </div>
        <div className="benchmark-map-dock">
          <div className="benchmark-map-metrics" role="group" aria-label={t(["ຕົວຊີ້ວັດແຜນທີ່ເມືອງ", "City map metric", "ตัวชี้วัดแผนที่เมือง"])}>
            {(Object.keys(cityMetrics) as CityMetric[]).map((key) => <button type="button" key={key} aria-pressed={metric === key}
              onClick={() => setMetric(key)}>{t(cityMetrics[key].label)}</button>)}
          </div>
          <p className="benchmark-map-detail">{t(detail)}</p>
          <div className="benchmark-map-legend" aria-label={t(["ຄຳອະທິບາຍສັນຍະລັກ", "Map legend", "คำอธิบายสัญลักษณ์"])} role="group">
            <span>{unit}</span>
            <ul role="list">{bands.map((band) => {
              const text = typeof band.label === "string" ? band.label : t(band.label);
              return <li key={text}><CitySymbol {...band} />{text}</li>;
            })}</ul>
          </div>
        </div>
      </div>
      <div className="benchmark-map-readout">
        <h3 id="benchmark-city-values">{t(["ຄ່າຂອງແຕ່ລະເມືອງ", "Stress-test city values", "ค่าของเมืองทดสอบ"])}</h3>
        <ul className="benchmark-map-cities" role="list" aria-labelledby="benchmark-city-values" aria-description={`${t(label)} (${unit})`}>
          {markers.map((marker) => <li key={marker.id}>
            <button type="button" aria-pressed={selectedId === marker.id} onClick={() => setSelected(marker.id)}>
              <span className="benchmark-map-city-name"><CitySymbol {...marker} />{marker.label}</span>
              <span className="benchmark-map-city-value">{marker.value}</span>
            </button>
          </li>)}
        </ul>
      </div>
    </div>
  </section>;
}

export default function Benchmark({ bundle, lang }: PageProps) {
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("iso3");
  const t = localize(lang);
  const number = new Intl.NumberFormat(numberLocale(lang), { maximumFractionDigits: 2 });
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
    <StressTestCities cities={bundle.global_10_cities.cities} lang={lang} />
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
      </div>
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
