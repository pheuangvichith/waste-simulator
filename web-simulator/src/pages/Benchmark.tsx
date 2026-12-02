import { lazy, Suspense, useState } from "react";
import { localize } from "../workspace/copy.ts";
import type { PageProps } from "../workspace/types.ts";

const Map = lazy(() => import("./BenchmarkMap.tsx"));

export default function Benchmark({ bundle, lang }: PageProps) {
  const [query, setQuery] = useState("");
  const [map, setMap] = useState(false);
  const t = localize(lang);
  const number = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 });
  const rows = bundle.validation_126.countries.map((row) => ({ ...row,
    name: row.iso3 === "LAO" ? t(["ລາວ", "Laos", "ลาว"]) : row.iso3,
  })).filter((row) => `${row.name} ${row.iso3} ${row.ipcc_zone}`.toLowerCase().includes(query.trim().toLowerCase()));
  return <section className="panel">
    <h2>All 126 · 4.A–4.C</h2>
    <div className="controls my-3">
      <label>{t(["ຄົ້ນຫາປະເທດ", "Find country by ISO3", "ค้นประเทศด้วย ISO3"])}
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <button aria-expanded={map} onClick={() => setMap(!map)}>{t(["ແຜນທີ່ເມືອງ", "Benchmark city map", "แผนที่เมืองเปรียบเทียบ"])}</button>
    </div>
    {map && <Suspense fallback={<p role="status">{t(["ກຳລັງໂຫຼດແຜນທີ່", "Loading map", "กำลังโหลดแผนที่"])}</p>}>
      <Map cities={bundle.global_10_cities.cities} lang={lang} />
    </Suspense>}
    <div className="scroll-table"><table>
      <thead><tr><th>ISO3</th><th>{t(["ຄ່າອ້າງອີງ", "Observed", "ค่าอ้างอิง"])} (t CO₂e/km²/yr)</th>
        <th>{t(["ຄ່າຈຳລອງ", "Model", "โมเดล"])} (t CO₂e/km²/yr)</th></tr></thead>
      <tbody>{rows.map((row) => <tr key={row.iso3}><th scope="row"><a href={`#/country/${row.iso3}`}>{row.name}</a></th>
        <td>{number.format(row.actual)}</td><td>{number.format(row.predicted)}</td></tr>)}</tbody>
    </table></div>
    {!rows.length && <p>{t(["ບໍ່ພົບປະເທດ", "No matching countries", "ไม่พบประเทศที่ตรงกับคำค้น"])}</p>}
  </section>;
}
