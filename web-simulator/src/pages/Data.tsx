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
  const vintage = artifact?.vintage;
  const vintageRows: [string, unknown][] = vintage == null ? []
    : typeof vintage === "object" && !Array.isArray(vintage) ? Object.entries(vintage)
    : [[t(["ຊ່ວງປີຂອງຂໍ້ມູນ", "Data vintage", "ช่วงปีของข้อมูล"]), vintage]];
  return <>
    <section className="panel">
      <h2>Model {bundle.meta.model_version} · {summary.gwp_profile}</h2>
      <p>{t(["ຂອບເຂດຫຼັກ 4.A–4.C", "Primary sector boundary: 4.A–4.C", "ขอบเขตหลัก 4.A–4.C"])}</p>
      <div className="cards mt-3">
        <div className="panel"><h2>All {summary.n_countries} · {t(["ຜົນຫຼັກ", "Primary", "ผลหลัก"])}</h2>
          <p>R² (log1p) · {summary.zero_fit_r2_log1p} · r = {summary.zero_fit_pearson_r_log1p}</p>
          <p>Median APE · {summary.zero_fit_median_ape_pct}%</p>
          {summary.scale_baselines && <p className="muted mt-1">Fixed 0.5 t/t baseline R²(log1p) = {summary.scale_baselines.fixed_0_5_intensity_r2_log1p} · Raw Total R² = {summary.scale_baselines.raw_total_ghg_r2}</p>}
        </div>
        <div className="panel"><h2>QC-Clean {summary.qc_clean_subset.n_countries} · {t(["ຄວາມໄວ", "Sensitivity", "ความไว"])}</h2>
          <p>R² (log1p) · {summary.qc_clean_subset.zero_fit_r2_log1p}</p>
          <p>Median APE · {summary.qc_clean_subset.zero_fit_median_ape_pct}%</p>
          <p className="muted mt-1">Lao PDR: {bundle.triangulation_lao.v2_zero_fit_physics_national_t_km2_yr} vs EDGAR {bundle.triangulation_lao.edgar_ar5_national_t_km2_yr} t CO₂e/km²/yr</p>
        </div>
      </div>
    </section>
    <section className="panel">
      <h2>{t(["ຂໍ້ມູນອ້າງອີງ", "Reference artifacts", "ข้อมูลอ้างอิง"])}</h2>
      {artifact ? <><p>{artifact.version.startsWith("v") ? artifact.version : `v${artifact.version}`} · {artifact.unit.replace(/CO2e/g, "CO₂e").replace(/km2/g, "km²")}</p>
        <div className="scroll-table mt-2"><table>
          <tbody>{vintageRows.map(([k, v]) =>
            <tr key={k}><th scope="row"><code>{k}</code></th><td className="wrap-pre">{typeof v === "string" ? v : JSON.stringify(v)}</td></tr>)}</tbody>
        </table></div></>
        : failed ? <button onClick={() => { setFailed(false); retry(attempt + 1); }}>{t(["ລອງໃໝ່", "Retry loading", "ลองโหลดใหม่"])}</button>
        : <p role="status">{t(["ກຳລັງໂຫຼດ…", "Loading…", "กำลังโหลด…"])}</p>}
    </section>
  </>;
}
