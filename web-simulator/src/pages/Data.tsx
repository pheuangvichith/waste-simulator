import { useEffect, useState } from "react";
import { localize } from "../workspace/copy.ts";
import type { PageProps } from "../workspace/types.ts";

export default function Data({ bundle, lang }: PageProps) {
  const [artifact, setArtifact] = useState<{ version: string; unit: string; vintage: unknown }>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const t = localize(lang);
  useEffect(() => {
    let active = true;
    import("../data/model_artifacts.json").then(({ default: remote }) => {
      if (active) setArtifact({ version: remote.meta.version, unit: remote.meta.target_unit, vintage: remote.meta.data_vintage });
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [attempt]);
  const summary = bundle.validation_126.summary;
  return <>
    <section className="panel">
      <h2>Model {bundle.meta.model_version} · {summary.gwp_profile}</h2>
      <p>{t(["ຂອບເຂດຫຼັກ 4.A–4.C", "Primary sector boundary: 4.A–4.C", "ขอบเขตหลัก 4.A–4.C"])}</p>
      <div className="cards mt-3">
        <div className="panel"><h2>All {summary.n_countries} · {t(["ຜົນຫຼັກ", "Primary", "ผลหลัก"])}</h2>
          <p>R² (log1p) · {summary.zero_fit_r2_log1p}</p><p>Median APE · {summary.zero_fit_median_ape_pct}%</p></div>
        <div className="panel"><h2>QC-Clean {summary.qc_clean_subset.n_countries} · {t(["ຄວາມໄວ", "Sensitivity", "ความไว"])}</h2>
          <p>R² (log1p) · {summary.qc_clean_subset.zero_fit_r2_log1p}</p><p>Median APE · {summary.qc_clean_subset.zero_fit_median_ape_pct}%</p></div>
      </div>
    </section>
    <section className="panel">
      <h2>{t(["ຂໍ້ມູນອ້າງອີງ", "Reference artifacts", "ข้อมูลอ้างอิง"])}</h2>
      {artifact ? <><p>v{artifact.version} · {artifact.unit}</p><pre className="scroll-table text-xs">{JSON.stringify(artifact.vintage, null, 2)}</pre></>
        : failed ? <button onClick={() => { setFailed(false); retry(attempt + 1); }}>{t(["ລອງໃໝ່", "Retry loading", "ลองโหลดใหม่"])}</button>
        : <p role="status">{t(["ກຳລັງໂຫຼດ…", "Loading…", "กำลังโหลด…"])}</p>}
    </section>
  </>;
}
