import { Database, FileCode2 } from "lucide-react";
import { useEffect, useState } from "react";
import { laoPdr, localize, numberLocale, type Copy } from "../workspace/copy.ts";
import type { PageProps } from "../workspace/types.ts";

type ReferenceArtifacts = typeof import("../data/model_artifacts.json");

const references = {
  model_comparison: ["ປຽບທຽບແບບຈຳລອງ", "Model comparison", "เปรียบเทียบโมเดล"],
  selected_model: ["ແບບຈຳລອງອ້າງອີງ", "Reference model", "โมเดลอ้างอิง"],
  air_pollutants_ef: ["ປັດໄຈການປ່ອຍມົນລະພິດ", "Air pollutant factors", "ปัจจัยการปล่อยมลพิษอากาศ"],
  legacy_decay_config: ["ການຍ່ອຍສະຫຼາຍໃນແບບເກົ່າ", "Legacy decay settings", "ค่าการย่อยสลายรุ่นเดิม"],
  open_burning_pm25_engine: ["PM₂.₅ ຈາກການເຜົາ", "Open burning PM₂.₅", "PM₂.₅ จากการเผากลางแจ้ง"],
  pm25_regression_diagnostic: ["ກວດຜົນການຖົດຖອຍ PM₂.₅", "PM₂.₅ regression diagnostic", "การวินิจฉัยการถดถอย PM₂.₅"],
  benchmarks: ["ຄ່າປຽບທຽບ", "Benchmarks", "เกณฑ์เปรียบเทียบ"],
  scenarios_presets: ["ກໍລະນີອ້າງອີງ", "Reference scenarios", "กรณีอ้างอิง"],
  laos_validation: ["ການກວດສອບຂອງລາວ", "Lao PDR validation", "การตรวจสอบ สปป.ลาว"],
  vientiane_baseline: ["ກໍລະນີຖານວຽງຈັນ", "Vientiane baseline", "กรณีฐานเวียงจันทน์"],
  vientiane_spatial_presets: ["ຂອບເຂດວຽງຈັນ", "Vientiane spatial presets", "ขอบเขตเวียงจันทน์"],
  social_impact_comparison: ["ປຽບທຽບຜົນຕໍ່ສັງຄົມ", "Social impact comparison", "เปรียบเทียบผลกระทบทางสังคม"],
  clustering_diagnostics: ["ກວດຜົນການຈັດກຸ່ມ", "Clustering diagnostics", "การวินิจฉัยการจัดกลุ่ม"],
  emission_factors: ["ປັດໄຈການປ່ອຍ", "Emission factors", "ปัจจัยการปล่อย"],
  stress_test_summary: ["ສະຫຼຸບຜົນທົດສອບ", "Stress-test summary", "สรุปผลการทดสอบ"],
  entropy_and_stochastic_analysis: ["ການວິເຄາະເອັນໂທຣປີ ແລະຄວາມສຸ່ມ", "Entropy and stochastic analysis", "การวิเคราะห์เอนโทรปีและความสุ่ม"],
  scientific_hardening: ["ການກວດສອບວິທີການ", "Methodology checks", "การตรวจสอบระเบียบวิธี"],
} satisfies Record<Exclude<keyof ReferenceArtifacts, "meta">, Copy>;

function JsonDetails({ entries }: { entries: { label: string; value: unknown }[] }) {
  return <div className="artifact-list">
    {entries.map(({ label, value }) => <ArtifactDisclosure key={label} label={label} value={value} />)}
  </div>;
}

function ArtifactDisclosure({ label, value }: { label: string; value: unknown }) {
  const [open, setOpen] = useState(false);
  return <details onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary><FileCode2 size={16} aria-hidden="true" />{label}</summary>
    {open && <pre className="artifact-json">{JSON.stringify(value, null, 2)}</pre>}
  </details>;
}

export default function Data({ bundle, lang }: PageProps) {
  const [artifact, setArtifact] = useState<ReferenceArtifacts>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const t = localize(lang);
  const number = new Intl.NumberFormat(numberLocale(lang), { maximumFractionDigits: 4 });
  useEffect(() => {
    let active = true;
    import("../data/model_artifacts.json").then(({ default: remote }) => {
      if (active) setArtifact(remote);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [attempt]);

  const { summary } = bundle.validation_126;
  const validation = [
    { label: t(["ຜົນຫຼັກ", "Primary validation", "การตรวจสอบหลัก"]), stats: summary },
    { label: t(["ຂໍ້ມູນຕັ້ງຕົ້ນທີ່ມີແຫຼ່ງອ້າງອີງ", "Input provenance subset", "กลุ่มย่อยตามแหล่งข้อมูลตั้งต้น"]), stats: summary.input_provenance_subset },
    { label: t(["ຄວາມໄວຫຼັງກວດຄຸນນະພາບ", "QC-clean sensitivity", "ความไวหลังตรวจคุณภาพ"]), stats: summary.qc_clean_subset },
  ];
  const metadata = [
    [t(["ລຸ້ນຂອງໂຄງສ້າງ", "Schema version", "เวอร์ชันสคีมา"]), bundle.meta.schema_version],
    [t(["ເວລາສ້າງ", "Generated (UTC)", "เวลาที่สร้าง (UTC)"]), bundle.meta.generated_utc],
    ["Git", bundle.meta.git_commit],
    [t(["ຂໍ້ມູນອາກາດ", "Climate source", "แหล่งข้อมูลภูมิอากาศ"]), "NASA POWER MERRA-2"],
    [t(["ການສ້າງປະຫວັດເລີ່ມຕົ້ນ", "Spin-up mode", "รูปแบบจำลองประวัติก่อนปีฐาน"]),
      summary.spin_up_mode === "piecewise" ? t(["ແຍກຕາມຊ່ວງເວລາ", "Piecewise", "แบ่งตามช่วงเวลา"]) : t(["ຄົງທີ່", "Constant", "คงที่"])],
  ];

  return <>
    <section className="panel">
      <h2 className="section-icon"><Database size={20} aria-hidden="true" />
        {t(["ແບບຈຳລອງ", "Model", "โมเดล"])} v{bundle.meta.model_version} · {summary.gwp_profile}</h2>
      <p>{t(["ຂີ້ເຫຍື້ອມູນຝອຍ (4.A–4.C)", "Solid waste (4.A–4.C)", "ขยะมูลฝอย (4.A–4.C)"])}</p>
      <div className="risk-kpis mt-4">{validation.map(({ label, stats }) => <div key={label}>
        <h3>{label} · {stats.n_countries}</h3>
        <strong>R² {number.format(stats.zero_fit_r2_log1p)}</strong>
        <p>r = {number.format(stats.zero_fit_pearson_r_log1p)} · MedAPE = {number.format(stats.zero_fit_median_ape_pct)}%</p>
      </div>)}</div>
      <p className="muted mt-3">{t(laoPdr)} · {number.format(summary.laos_check.ratio)}× · EDGAR AR5</p>
    </section>
    <section className="panel">
      <h2>{t(["ທີ່ມາຂອງແບບຈຳລອງ", "Model sources and metadata", "ที่มาและข้อมูลกำกับแบบจำลอง"])}</h2>
      <dl className="artifact-metadata">{metadata.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <JsonDetails entries={[
        { label: t(["ລຸ້ນຊອບແວ", "Package versions", "เวอร์ชันแพ็กเกจ"]), value: bundle.meta.package_versions },
        { label: t(["ຄ່າກວດສອບຊຸດຂໍ້ມູນ", "Dataset checksums", "ค่าเช็กซัมชุดข้อมูล"]), value: bundle.meta.dataset_checksums },
        { label: t(["ສະຫຼຸບການກວດສອບ 126 ປະເທດ", "126-country validation summary", "สรุปการตรวจสอบ 126 ประเทศ"]), value: summary },
        { label: t(["ຂໍ້ມູນກຳກັບຊຸດແບບຈຳລອງ (JSON)", "Bundle metadata (JSON)", "เมทาดาทาชุดโมเดล (JSON)"]), value: bundle.meta },
      ]} />
    </section>
    <section className="panel">
      <h2>{t(["ຂໍ້ມູນອ້າງອີງ", "Reference artifacts", "ข้อมูลอ้างอิง"])}</h2>
      {artifact ? <>
        <p>{artifact.meta.version} · {artifact.meta.target_unit.replace(/CO2e/g, "CO₂e").replace(/km2/g, "km²")}</p>
        <dl className="artifact-metadata mt-3">
          <div><dt>{t(["ຊ່ວງປີຂອງຂໍ້ມູນ", "Data vintage", "ช่วงปีของข้อมูล"])}</dt><dd>{artifact.meta.data_vintage}</dd></div>
        </dl>
        <JsonDetails entries={[
          { label: t(["ຂໍ້ມູນກຳກັບ (JSON)", "Metadata (JSON)", "เมทาดาทา (JSON)"]), value: artifact.meta },
          ...(Object.keys(references) as (keyof typeof references)[]).map((key) => ({ label: t(references[key]), value: artifact[key] })),
        ]} />
      </> : failed ? <button onClick={() => { setFailed(false); retry(attempt + 1); }}>{t(["ລອງໃໝ່", "Retry loading", "ลองโหลดใหม่"])}</button>
        : <p role="status">{t(["ກຳລັງໂຫຼດ…", "Loading…", "กำลังโหลด…"])}</p>}
    </section>
  </>;
}
