import { lazy, Suspense, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, CircleCheck, Globe2, Map as MapIcon, MapPin, Sigma } from "lucide-react";
import { climateNames, fails, laoPdr, localize, numberLocale, passes, type Copy } from "../workspace/copy.ts";
import type { PageProps } from "../workspace/types.ts";
import type { Global10CityRow } from "../engine/v2/types.ts";
import type { BenchmarkMarker, BenchmarkMapProps } from "./BenchmarkMap.tsx";
import coords from "../../../ds-pipeline/data/processed/country_coords.json";
import "./benchmark-map.css";

const Map = lazy(() => import("./BenchmarkMap.tsx").catch(() => ({
  default: ({ unavailableLabel, readout }: BenchmarkMapProps) => <div className="benchmark-map-stage benchmark-map-stage--unavailable">
    <p role="status">{unavailableLabel}</p>{readout}
  </div>,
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
  const mapLabel = t(["ແຜນທີ່ເມືອງທົດສອບ", "Stress-test city map", "แผนที่เมืองทดสอบ"]);
  const signed = new Intl.NumberFormat(numberLocale(lang), { maximumFractionDigits: 1, signDisplay: "exceptZero" });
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
            <Map {...{ markers, selectedId, setSelected, lang, loadingLabel, unavailableLabel, mapLabel }} />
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
    </div>
    <div className="scroll-table benchmark-city-table">
      <table aria-labelledby="benchmark-cities-heading">
        <thead><tr>
          <th scope="col">{t(["ເມືອງ", "City", "เมือง"])}</th>
          <th scope="col">{t(["ພູມອາກາດ IPCC", "IPCC climate", "ภูมิอากาศ IPCC"])}</th>
          <th scope="col">{t(["ກຸ່ມລາຍໄດ້", "Income tier", "กลุ่มรายได้"])}</th>
          <th scope="col">{t(label)} ({unit})</th>
          {metric !== "policy_ghg_delta_pct" && <th scope="col">{t(cityMetrics.policy_ghg_delta_pct.label)} (%)</th>}
          <th scope="col">{t(["ນະໂຍບາຍ PM₂.₅", "Policy PM₂.₅ change", "การเปลี่ยน PM₂.₅ จากนโยบาย"])}</th>
          <th scope="col">{t(["ຜົນທົດສອບ", "Checks", "ผลทดสอบ"])}</th>
        </tr></thead>
        <tbody>{cities.map((city, index) => {
          const marker = markers[index];
          return <tr key={city.city_id} data-selected={selectedId === marker.id}>
            <th scope="row"><button className="benchmark-city-select" type="button" aria-pressed={selectedId === marker.id}
              onClick={() => setSelected(marker.id)}><CitySymbol {...marker} />{marker.label}</button></th>
            <td>{t(climateNames[city.ipcc_zone])}</td>
            <td>{city.income_id}</td>
            <td className="font-mono">{marker.value}</td>
            {metric !== "policy_ghg_delta_pct" && <td className="font-mono">{signed.format(city.policy_ghg_delta_pct)}%</td>}
            <td className="font-mono">{signed.format(city.policy_pm25_delta_pct)}%</td>
            <td><span className={city.invariants_ok ? "benchmark-pass" : "benchmark-fail"}>{t(city.invariants_ok ? passes : fails)}</span></td>
          </tr>;
        })}</tbody>
      </table>
    </div>
  </section>;
}

export default function Benchmark({ bundle, lang, routeHref }: PageProps) {
  const [selectedId, setSelected] = useState("LAO");
  const [countryMapOpen, setCountryMapOpen] = useState(true);
  const [countryMetric, setCountryMetric] = useState<"ratio" | "predicted">("ratio");
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("iso3");
  const t = localize(lang);
  const number = new Intl.NumberFormat(numberLocale(lang), { maximumFractionDigits: 2 });
  const { countries, summary } = bundle.validation_126;
  const stress = bundle.global_10_cities;
  const cityPasses = stress.cities.filter((city) => city.invariants_ok).length;
  const selected = countries.find((country) => country.iso3 === selectedId) ?? summary.laos_check;
  const precise = new Intl.NumberFormat(numberLocale(lang), { maximumFractionDigits: 4 });
  const actualLabel = t(["ຄ່າອ້າງອີງ", "Actual", "ค่าอ้างอิง"]);
  const modelLabel = t(["ຄ່າຈຳລອງ", "Model", "โมเดล"]);
  const ratioLabel = t(["ອັດຕາສ່ວນ ໂມເດລ/ອ້າງອີງ", "Model / actual ratio", "อัตราส่วนโมเดลต่อค่าอ้างอิง"]);
  const countryLabel = (iso3: string) => iso3 === "LAO" ? t(laoPdr) : iso3;
  const densityLabel = t(["ຄວາມໜາແໜ້ນ GHG ຈາກແບບຈຳລອງ", "Modeled GHG density", "ความหนาแน่น GHG จากโมเดล"]);
  const onRatio = countryMetric === "ratio";
  const countryUnit = onRatio ? "×" : " t CO₂e/km²/yr";
  const countryBands = onRatio ? [
    { label: "<0.5×", color: "#75a9f5", size: 9, includes: (v: number) => v < 0.5 },
    { label: "0.5–<0.8×", color: "#7ae3d0", size: 10, includes: (v: number) => v < 0.8 },
    { label: "0.8–1.2×", color: "#c2f4c8", size: 11, includes: (v: number) => v <= 1.2 },
    { label: ">1.2–2×", color: "#ffcb78", size: 12, includes: (v: number) => v <= 2 },
    { label: ">2×", color: "#ff9ab6", size: 14, includes: () => true },
  ] : [
    { label: "<1", color: "#5984ac", size: 8, includes: (v: number) => v < 1 },
    { label: "1–<10", color: "#79afe1", size: 10, includes: (v: number) => v < 10 },
    { label: "10–<100", color: "#81dfdc", size: 12, includes: (v: number) => v < 100 },
    { label: "≥100", color: "#b0f4ce", size: 14, includes: () => true },
  ];
  const countryCoords: Record<string, number[]> = coords;
  const markers = countries.flatMap((country) => {
    const { iso3 } = country;
    const value = country[countryMetric];
    const coordinate = countryCoords[iso3];
    if (!coordinate) return [];
    const [lat, lon] = coordinate;
    const band = countryBands.find(({ includes }) => includes(value)) ?? countryBands[0];
    return [{ id: iso3, lat, lon, label: countryLabel(iso3), value: `${precise.format(value)}${countryUnit}`, color: band.color, size: band.size }];
  });
  const mapLabel = t(["ແຜນທີ່ກວດສອບປະເທດ", "Country validation map", "แผนที่ตรวจสอบระดับประเทศ"]);
  const loadingLabel = t(["ກຳລັງໂຫຼດແຜນທີ່…", "Loading country map…", "กำลังโหลดแผนที่ประเทศ…"]);
  const unavailableLabel = t(["ເປີດແຜນທີ່ບໍ່ໄດ້. ເບິ່ງຕາຕະລາງປະເທດ.", "Map unavailable. See the country table.", "เปิดแผนที่ไม่ได้ ดูตารางประเทศ"]);
  const allCountries = t([`ທັງໝົດ ${summary.n_countries} ປະເທດ`, `All ${summary.n_countries} countries`, `ทั้งหมด ${summary.n_countries} ประเทศ`]);
  const headlineStats = [
    { icon: Sigma, label: allCountries, value: `R² ${summary.zero_fit_r2_log1p.toFixed(3)}`,
      note: `r = ${summary.zero_fit_pearson_r_log1p} · MedAPE = ${summary.zero_fit_median_ape_pct}%` },
    { icon: CircleCheck, label: t(["ທົດສອບຂ້າມພູມອາກາດ", "Cross-climate stress test", "ทดสอบข้ามภูมิอากาศ"]),
      value: `${cityPasses}/${stress.n_cities} ${t(stress.all_invariants_passed ? passes : fails)}`,
      note: t([
        `${stress.ipcc_zones_covered.length} ໂຊນ IPCC · ${stress.income_tiers_covered.length} ກຸ່ມລາຍໄດ້`,
        `${stress.ipcc_zones_covered.length} IPCC zones · ${stress.income_tiers_covered.length} income tiers`,
        `${stress.ipcc_zones_covered.length} โซน IPCC · ${stress.income_tiers_covered.length} กลุ่มรายได้`,
      ]) },
    { icon: Globe2, label: t(["ຄ່າກາງຂອງອັດຕາສ່ວນທົ່ວໂລກ", "Global median model / actual", "มัธยฐานโมเดลต่อค่าอ้างอิงทั่วโลก"]),
      value: `${precise.format(summary.zero_fit_median_pred_over_actual_ratio)}×`,
      note: `${t(laoPdr)} · ${number.format(summary.laos_check.ratio)}×` },
  ];

  const scatterOption = useMemo(() => {
    const others: [number, number, string][] = [];
    const lao: [number, number, string][] = [];
    for (const c of bundle.validation_126.countries) {
      const pt: [number, number, string] = [
        Math.log1p(c.actual),
        Math.log1p(c.predicted),
        c.iso3,
      ];
      if (c.iso3 === "LAO") lao.push(pt);
      else others.push(pt);
    }
    const axis = {
      type: "value", min: 0, max: 9,
      axisLabel: { color: "#a7bcd2" },
      nameTextStyle: { color: "#c5d6e7" },
      splitLine: { lineStyle: { color: "#253b52", type: "dashed" } },
    };
    return {
      animation: false,
      textStyle: { fontFamily: "Plus Jakarta Sans, Noto Sans Lao, Noto Sans Thai, sans-serif" },
      grid: { left: 16, right: 20, top: 36, bottom: 44, containLabel: true },
      tooltip: {
        trigger: "item",
        confine: true,
        formatter: (p: { data: [number, number, string] }) =>
          `${p.data[2]}<br/>log1p(${actualLabel}): ${number.format(p.data[0])}<br/>log1p(${modelLabel}): ${number.format(p.data[1])}`,
      },
      legend: { bottom: 0, textStyle: { color: "#c5d6e7" } },
      xAxis: { ...axis, name: `log1p(${actualLabel})`, nameLocation: "middle", nameGap: 28 },
      yAxis: { ...axis, name: `log1p(${modelLabel})`, nameTextStyle: { ...axis.nameTextStyle, align: "left" } },
      series: [
        { name: "1:1", type: "line", symbol: "none", silent: true, lineStyle: { type: "dashed", color: "#94a3b8", width: 1.5 }, data: [[0, 0], [9, 9]] },
        { name: t([`${others.length} ປະເທດ`, `${others.length} countries`, `${others.length} ประเทศ`]), type: "scatter", symbolSize: 7, itemStyle: { color: "rgba(128, 169, 241, 0.72)" }, data: others },
        { name: "LAO", type: "scatter", symbolSize: 13, itemStyle: { color: "#85f6d9", borderColor: "#193c51", borderWidth: 2 }, data: lao },
      ],
    };
  }, [bundle, t, actualLabel, modelLabel, number]);

  const rows = bundle.validation_126.countries.map((row) => ({ ...row,
    searchName: row.iso3 === "LAO" ? `${row.iso3} ລາວ Laos ลาว` : row.iso3,
  }))
    .filter((row) => `${row.searchName} ${row.ipcc_zone}`.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => sortBy === "iso3" ? a.iso3.localeCompare(b.iso3) : b[sortBy] - a[sortBy]);

  return <>
    <section className="benchmark-intro">
      <div>
        <h2>{t(["ກວດສອບຜົນຈຳລອງທົ່ວໂລກ", "How the model compares globally", "โมเดลเทียบกับข้อมูลทั่วโลกอย่างไร"])}</h2>
        <p className="muted">{t(["ທຽບ GHG ທີ່ຈຳລອງໄດ້ກັບບັນຊີຂອງ EDGAR ໃນຂອບເຂດ 4.A–4.C",
          "Waste-sector GHG density compared with EDGAR inventories across IPCC 4.A–4.C.",
          "เปรียบเทียบความหนาแน่น GHG จากขยะกับบัญชี EDGAR ในขอบเขต IPCC 4.A–4.C"])}</p>
      </div>
      <div className="benchmark-stat-grid">
        {headlineStats.map(({ icon: Icon, label, value, note }) => <div className="panel benchmark-stat" key={label}>
          <Icon size={20} aria-hidden="true" /><span>{label}</span><strong>{value}</strong><small>{note}</small>
        </div>)}
      </div>
    </section>
    <section className="benchmark-map benchmark-country-map" aria-labelledby="benchmark-countries-heading">
      <header className="benchmark-map-header">
        <div>
          <h2 id="benchmark-countries-heading">{mapLabel}</h2>
          <p>{t(["ປຽບທຽບກັບ EDGAR AR5", "Comparison with EDGAR AR5", "เปรียบเทียบกับ EDGAR AR5"])}</p>
        </div>
        <button className="benchmark-map-toggle" type="button" aria-controls="benchmark-country-viewport"
          aria-expanded={countryMapOpen} onClick={() => setCountryMapOpen(!countryMapOpen)}>
          <MapIcon size={17} aria-hidden="true" />
          {countryMapOpen ? t(["ປິດແຜນທີ່ປະເທດ", "Close country map", "ปิดแผนที่ประเทศ"]) :
            t(["ເປີດແຜນທີ່ປະເທດ", "Open country map", "เปิดแผนที่ประเทศ"])}
        </button>
      </header>
      <div id="benchmark-country-viewport" hidden={!countryMapOpen}>
        <div className="benchmark-map-dock benchmark-country-controls">
          <div className="benchmark-map-metrics" role="group" aria-label={t(["ຕົວຊີ້ວັດແຜນທີ່", "Map metric", "ตัวชี้วัดแผนที่"])}>
            <button type="button" aria-pressed={onRatio} onClick={() => setCountryMetric("ratio")}>{ratioLabel}</button>
            <button type="button" aria-pressed={!onRatio} onClick={() => setCountryMetric("predicted")}>{densityLabel}</button>
          </div>
          <label>{t(["ເລືອກປະເທດ", "Select country", "เลือกประเทศ"])}
          <select value={selected.iso3} onChange={(event) => setSelected(event.target.value)}>
            {countries.map(({ iso3 }) => <option key={iso3} value={iso3}>{countryLabel(iso3)}</option>)}
          </select>
          </label>
        </div>
      {countryMapOpen && <Suspense fallback={<div className="benchmark-map-stage" role="status" aria-busy="true">{loadingLabel}</div>}>
        <Map {...{ markers, selectedId, setSelected, lang, loadingLabel, unavailableLabel, mapLabel }}
          readout={<div className="benchmark-country-readout" aria-live="polite">
            <span className="benchmark-country-code"><MapPin size={13} aria-hidden="true" />{selected.iso3}</span>
            <h3>{countryLabel(selected.iso3)}</h3>
            <strong>{precise.format(selected.ratio)}×</strong>
            <span>{ratioLabel}</span>
            <dl>
              <div><dt>{actualLabel}</dt><dd>{precise.format(selected.actual)}</dd></div>
              <div><dt>{modelLabel}</dt><dd>{precise.format(selected.predicted)}</dd></div>
            </dl>
            <small>t CO₂e/km²/yr</small>
            <a href={routeHref(`/country/${selected.iso3}`)}>{t(["ຂໍ້ມູນປະເທດ", "Country profile", "ข้อมูลประเทศ"])} →</a>
          </div>} />
      </Suspense>}
        <div className="benchmark-map-dock benchmark-map-legend">
          <span>{onRatio ? ratioLabel : densityLabel + " · " + countryUnit}</span>
          <ul role="list">{countryBands.map((band) => <li key={band.label}><CitySymbol {...band} />{band.label}</li>)}</ul>
        </div>
      </div>
    </section>
    <StressTestCities cities={stress.cities} lang={lang} />
    <section className="panel">
      <h2>{allCountries}</h2>
      <p className="muted">{t(["ຟີຊິກ IPCC 2019 ແບບບໍ່ປັບຄ່າ", "Zero-fit IPCC 2019 physics", "ฟิสิกส์ IPCC 2019 แบบไม่ปรับเทียบ"])} · r(log1p) = {summary.zero_fit_pearson_r_log1p} · R²(log1p) = {summary.zero_fit_r2_log1p} · MedAPE = {summary.zero_fit_median_ape_pct}%</p>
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
          <th>{t(["ຄ່າຈຳລອງ", "Model", "โมเดล"])} (t CO₂e/km²/yr)</th><th>{t(["ຄວາມຄາດເຄື່ອນ", "Error", "ความคลาดเคลื่อน"])} (%)</th></tr></thead>
        <tbody>{rows.map((row) => <tr key={row.iso3}><th scope="row"><a href={routeHref(`/country/${row.iso3}`)}>{row.iso3}</a></th>
          <td>{number.format(row.actual)}</td><td>{number.format(row.predicted)}</td><td>{number.format(row.pct_error)}%</td></tr>)}</tbody>
      </table></div>
      {!rows.length && <p>{t(["ບໍ່ພົບປະເທດ", "No matching countries", "ไม่พบประเทศที่ตรงกับคำค้น"])}</p>}
    </section>
  </>;
}
