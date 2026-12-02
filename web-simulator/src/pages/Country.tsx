import type { PageProps } from "../workspace/types.ts";
import { localize } from "../workspace/copy.ts";

export default function Country({ bundle, lang, path }: PageProps) {
  const t = localize(lang);
  const id = path.split("/")[2]?.toUpperCase() || "LAO";
  const country = bundle.validation_126.countries.find((row) => row.iso3 === id);
  const n = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 });
  return <section className="panel">
    <label>{t(["ປະເທດ", "Country", "ประเทศ"])}
      <select value={country?.iso3 ?? ""} onChange={(event) => { window.location.hash = `/country/${event.target.value}`; }}>
        {!country && <option value="">{t(["ເລືອກປະເທດ", "Choose a country", "เลือกประเทศ"])}</option>}
        {bundle.validation_126.countries.map((row) => <option key={row.iso3}>{row.iso3}</option>)}
      </select>
    </label>
    {country ? <>
      <h2 className="mt-4">{country.iso3} · All 126 · 4.A–4.C</h2>
      <dl className="metrics">
        <dt>{t(["ຄ່າອ້າງອີງ", "Observed", "ค่าอ้างอิง"])}</dt><dd>{n.format(country.actual)} <small>t CO₂e/km²/yr</small></dd>
        <dt>{t(["ຄ່າຈຳລອງ", "Model", "โมเดล"])}</dt><dd>{n.format(country.predicted)} <small>t CO₂e/km²/yr</small></dd>
        <dt>{t(["ຄວາມຄາດເຄື່ອນ", "Error", "ความคลาดเคลื่อน"])}</dt><dd>{n.format(country.pct_error)}%</dd>
      </dl>
      {country.qc_flags.length > 0 && <p>QC · {country.qc_flags.join(", ")}</p>}
    </> : <p>{t(["ບໍ່ພົບໃນຊຸດຂໍ້ມູນ", "Country outside the validation dataset", "ไม่พบประเทศในชุดตรวจสอบ"])}</p>}
    <a href="#/data-model">{t(["ແຫຼ່ງຂໍ້ມູນ", "Data and assumptions", "ข้อมูลและสมมติฐาน"])} →</a>
  </section>;
}
