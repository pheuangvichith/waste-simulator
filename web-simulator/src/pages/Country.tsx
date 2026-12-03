import type { PageProps } from "../workspace/types.ts";
import { localize, numberLocale } from "../workspace/copy.ts";

export default function Country({ bundle, lang, path }: PageProps) {
  const t = localize(lang);
  const id = path.split("/")[2]?.toUpperCase() || "LAO";
  const country = bundle.validation_126.countries.find((row) => row.iso3 === id);
  const n = new Intl.NumberFormat(numberLocale(lang), { maximumFractionDigits: 2 });
  const tri = bundle.triangulation_lao;
  return <>
    <section className="panel">
      <label>{t(["ປະເທດ", "Country", "ประเทศ"])}
        <select value={country?.iso3 ?? ""} onChange={(event) => { window.location.hash = `/country/${event.target.value}`; }}>
          {!country && <option value="">{t(["ເລືອກປະເທດ", "Choose a country", "เลือกประเทศ"])}</option>}
          {bundle.validation_126.countries.map((row) => <option key={row.iso3}>{row.iso3}</option>)}
        </select>
      </label>
      {country ? <>
        <h2 className="mt-4">{country.iso3} · All 126 · 4.A–4.C</h2>
        <div className="pill-row">
          <span className="source-pill">{t(["ກຸ່ມລາຍໄດ້", "Income", "กลุ่มรายได้"])}: {country.income_id}</span>
          <span className="source-pill">{t(["ໂຊນພູມອາກາດ IPCC", "IPCC zone", "โซนภูมิอากาศ IPCC"])}: {country.ipcc_zone}</span>
          <span className="source-pill">{t(["ອັດຕາສ່ວນ ໂມເດລ/ອ້າງອີງ", "Model/Obs ratio", "อัตราส่วน โมเดล/อ้างอิง"])}: {country.ratio}×</span>
        </div>
        <dl className="metrics">
          <dt>{t(["ຄ່າອ້າງອີງ EDGAR", "Observed (EDGAR)", "ค่าอ้างอิง EDGAR"])}</dt><dd>{n.format(country.actual)} <small>t CO₂e/km²/yr</small></dd>
          <dt>{t(["ຄ່າຈຳລອງ v2.2.0", "Model (v2.2.0)", "โมเดล v2.2.0"])}</dt><dd>{n.format(country.predicted)} <small>t CO₂e/km²/yr</small></dd>
          <dt>{t(["ຄວາມຄາດເຄື່ອນ", "Absolute error", "ความคลาดเคลื่อน"])}</dt><dd>{n.format(country.pct_error)}%</dd>
        </dl>
        {country.qc_flags.length > 0 && <p className="insight-bar quality">QC flag · {country.qc_flags.join(", ")}</p>}
      </> : <p>{t(["ບໍ່ພົບໃນຊຸດຂໍ້ມູນ", "Country outside the validation dataset", "ไม่พบประเทศในชุดตรวจสอบ"])}</p>}
      <a href="#/data-model">{t(["ແຫຼ່ງຂໍ້ມູນ", "Data and assumptions", "ข้อมูลและสมมติฐาน"])} →</a>
    </section>
    {country?.iso3 === "LAO" && <section className="panel">
      <h2>{t(["ການສອບຢັນ 3 ທາງຂອງ ສປป.ລາວ", "3-Way Lao PDR Inventory Triangulation", "การสอบยัน 3 ทางของ สปป.ลาว"])}</h2>
      <p className="muted">AR5 · {tri.lao_land_area_km2.toLocaleString(numberLocale(lang))} km² · {tri.n_dumpsite_assets} Climate TRACE dumpsite assets</p>
      <div className="scroll-table mt-3"><table>
        <thead><tr><th>{t(["ແຫຼ່ງຂໍ້ມູນ", "Source", "แหล่งข้อมูล"])}</th><th>t CO₂e/km²/yr</th></tr></thead>
        <tbody>
          <tr><th scope="row">JRC EDGAR AR5 (2017–2019, 4.A–4.C)</th><td>{tri.edgar_ar5_national_t_km2_yr}</td></tr>
          <tr><th scope="row">Climate TRACE v6 (2021–2024 Avg)</th><td>{tri.climatetrace_v6_national_t_km2_yr}</td></tr>
          <tr><th scope="row">v2.2.0 Zero-Fit Physics</th><td><strong>{tri.v2_zero_fit_physics_national_t_km2_yr}</strong></td></tr>
        </tbody>
      </table></div>
    </section>}
  </>;
}
