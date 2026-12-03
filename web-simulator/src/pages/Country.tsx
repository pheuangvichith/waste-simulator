import { MapPin } from "lucide-react";
import type { PageProps } from "../workspace/types.ts";
import { climateNames, laoPdr, localize, numberLocale } from "../workspace/copy.ts";

export default function Country({ bundle, lang, path, routeHref }: PageProps) {
  const t = localize(lang);
  const id = path.split("/")[2]?.toUpperCase() || "LAO";
  const country = bundle.validation_126.countries.find((row) => row.iso3 === id);
  const n = new Intl.NumberFormat(numberLocale(lang), { maximumFractionDigits: 4 });
  const tri = bundle.triangulation_lao;
  return <>
    <section className="panel">
      <label>{t(["ປະເທດ", "Country", "ประเทศ"])}
        <select value={country?.iso3 ?? ""} onChange={(event) => { window.location.hash = routeHref(`/country/${event.target.value}`); }}>
          {!country && <option value="">{t(["ເລືອກປະເທດ", "Choose a country", "เลือกประเทศ"])}</option>}
          {bundle.validation_126.countries.map((row) => <option key={row.iso3}>{row.iso3}</option>)}
        </select>
      </label>
      {country ? <>
        <h2 className="section-icon mt-4"><MapPin size={20} aria-hidden="true" />{country.iso3 === "LAO" ? t(laoPdr) : country.iso3} · 4.A–4.C</h2>
        <div className="pill-row">
          <span className="source-pill">{t(["ກຸ່ມລາຍໄດ້", "Income", "กลุ่มรายได้"])}: {country.income_id}</span>
          <span className="source-pill">{t(["ໂຊນພູມອາກາດ IPCC", "IPCC zone", "โซนภูมิอากาศ IPCC"])}: {t(climateNames[country.ipcc_zone])}</span>
          <span className="source-pill">{t(["ອັດຕາສ່ວນ ໂມເດລ/ອ້າງອີງ", "Model/Obs ratio", "อัตราส่วน โมเดล/อ้างอิง"])}: {country.ratio}×</span>
        </div>
        <dl className="risk-kpis">
          <div><dt>{t(["ຄ່າອ້າງອີງ EDGAR", "Observed (EDGAR)", "ค่าอ้างอิง EDGAR"])}</dt><dd>{n.format(country.actual)} <small>t CO₂e/km²/yr</small></dd></div>
          <div><dt>{t(["ຄ່າຈຳລອງ", "Model", "โมเดล"])} v{bundle.meta.model_version}</dt><dd>{n.format(country.predicted)} <small>t CO₂e/km²/yr</small></dd></div>
          <div><dt>{t(["ຄວາມຄາດເຄື່ອນສົມບູນ", "Absolute error", "ความคลาดเคลื่อนสัมบูรณ์"])}</dt><dd>{n.format(country.pct_error)}%</dd></div>
        </dl>
        {country.qc_flags.length > 0 && <p className="insight-bar quality">{t(["ໝາຍເຫດຄຸນນະພາບ", "Quality flag", "ธงคุณภาพ"])} · {country.qc_flags.join(", ")}</p>}
      </> : <p>{t(["ບໍ່ພົບໃນຊຸດຂໍ້ມູນ", "Country missing from the validation dataset", "ไม่พบประเทศในชุดตรวจสอบ"])}</p>}
      <a href={routeHref("/data-model")}>{t(["ແຫຼ່ງຂໍ້ມູນ", "Data and assumptions", "ข้อมูลและสมมติฐาน"])} →</a>
    </section>
    {country?.iso3 === "LAO" && <section className="panel">
      <h2>{t(["ທຽບການປ່ອຍ GHG ຂອງ ສປປ ລາວ ຈາກ 3 ແຫຼ່ງ", "Lao PDR emissions across 3 sources", "เทียบการปล่อย GHG ของ สปป.ลาว จาก 3 แหล่ง"])}</h2>
      <p className="muted">AR5 · {tri.lao_land_area_km2.toLocaleString(numberLocale(lang))} km² · {t([`ບ່ອນຖິ້ມຂີ້ເຫຍື້ອ ${tri.n_dumpsite_assets} ແຫ່ງ (Climate TRACE)`, `${tri.n_dumpsite_assets} Climate TRACE dumpsite assets`, `แหล่งทิ้งขยะ ${tri.n_dumpsite_assets} แห่ง (Climate TRACE)`])}</p>
      <div className="scroll-table mt-3"><table>
        <thead><tr><th>{t(["ແຫຼ່ງຂໍ້ມູນ", "Source", "แหล่งข้อมูล"])}</th><th>t CO₂e/km²/yr</th></tr></thead>
        <tbody>
          <tr><th scope="row">JRC EDGAR AR5 (2017–2019, 4.A–4.C)</th><td>{tri.edgar_ar5_national_t_km2_yr}</td></tr>
          <tr><th scope="row">Climate TRACE v6 ({t(["ສະເລ່ຍ", "mean", "เฉลี่ย"])} 2021–2024)</th><td>{tri.climatetrace_v6_national_t_km2_yr}</td></tr>
          <tr><th scope="row">{t(["ຟີຊິກແບບບໍ່ປັບຄ່າ", "Zero-fit physics", "ฟิสิกส์แบบไม่ปรับเทียบ"])} v{bundle.meta.model_version}</th><td><strong>{tri.v2_zero_fit_physics_national_t_km2_yr}</strong></td></tr>
        </tbody>
      </table></div>
    </section>}
  </>;
}
