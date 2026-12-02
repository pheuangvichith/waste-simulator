#!/usr/bin/env python3
"""
Step 08: Reproducible Team Handoff Bundle Packager
Packages all presentation charts, web handoff artifacts, clean/Excel-ready CSV datasets,
and technical reports into `handoff-bundle/` and `sic-waste-simulator-handoff.zip`.
"""

from __future__ import annotations

import hashlib
import json
import re
import shutil
import zipfile
from pathlib import Path
from typing import Any

import pandas as pd

ROOT_DIR = Path(__file__).resolve().parents[2]
DS_PROCESSED = ROOT_DIR / "ds-pipeline" / "data" / "processed"
DS_EXPORTS = ROOT_DIR / "ds-pipeline" / "data" / "exports"
PRES_DIR = ROOT_DIR / "presentation-assets"
CHARTS_DIR = PRES_DIR / "charts"
DOCS_DIR = ROOT_DIR / "docs"
REPORTS_DIR = DOCS_DIR / "reports"
WEB_DIR = ROOT_DIR / "web-simulator"
BUNDLE_DIR = ROOT_DIR / "handoff-bundle"
ZIP_PATH = ROOT_DIR / "sic-waste-simulator-handoff.zip"


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def copy_verified(src: Path, dst: Path) -> Path:
    if not src.exists():
        raise FileNotFoundError(f"Required source file missing: {src}")
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, dst)
    if sha256_file(src) != sha256_file(dst):
        raise RuntimeError(f"Checksum mismatch after copy: {src} -> {dst}")
    return dst


def copy_markdown_rewritten(
    src: Path,
    dst: Path,
    replacements: list[tuple[str, str]],
    regex_replacements: list[tuple[str, str]] | None = None,
) -> Path:
    if not src.exists():
        raise FileNotFoundError(f"Required markdown source missing: {src}")
    dst.parent.mkdir(parents=True, exist_ok=True)
    text = src.read_text(encoding="utf-8")
    for old, new in replacements:
        text = text.replace(old, new)
    for pattern, repl in (regex_replacements or []):
        text = re.sub(pattern, repl, text)
    dst.write_text(text, encoding="utf-8")
    return dst


def verify_bundle_markdown_links(bundle_dir: Path) -> None:
    broken: list[str] = []
    for md_path in sorted(bundle_dir.rglob("*.md")):
        txt = md_path.read_text(encoding="utf-8")
        for target in re.findall(r"\[[^\]]*\]\(([^)]+)\)", txt):
            t = target.strip()
            if not t or t.startswith(("http://", "https://", "mailto:", "#")):
                continue
            t_no_anchor = t.split("#", 1)[0]
            if not t_no_anchor:
                continue
            resolved = (md_path.parent / t_no_anchor).resolve()
            if not resolved.exists():
                broken.append(f"{md_path.relative_to(bundle_dir)} -> {t}")
    assert not broken, f"Broken relative markdown links in bundle ({len(broken)}): {broken}"
    print(f"[OK] Markdown link check passed across all bundle docs: 0 broken links")


def write_team_readme(dst: Path, pm25_ridge_cv_r2: float) -> None:
    content = f"""# คู่มือส่งมอบงานทีม (`sic-waste-simulator-handoff`)

**โปรเจกต์:** Cross-Regional Waste Density & Waste-Sector Emission Simulator *(SIC Center 2026 — "Innovation for Better Society")*  
**กำหนดการสำคัญ:** ส่งสไลด์ **04/12/2026** | คัดเลือก **09/12/2026** (10 นาที + Q&A 5 นาที) | รอบชิง **12/12/2026**

---

## 1. ใครต้องเปิดโฟลเดอร์ไหน?

### A. เพื่อนที่รับหน้าที่ทำสไลด์ → เปิดโฟลเดอร์ `presentation/`
- [`01_summary_report_numbers.md`](presentation/01_summary_report_numbers.md) — **ผังสไลด์ 10 หน้า + ตารางตัวเลขจริงทั้งหมด** (Scenario Explorer & Empirical Critical Benchmark `29.4 [19.7–41.4]`, เทียบโมเดล, เวียงจันทน์ 2 สเกล, True IPCC Tier-2 FOD, Monte Carlo, Social Co-Benefits) + แนวตอบ Q&A
- [`02_story_and_methodology_plain.md`](presentation/02_story_and_methodology_plain.md) — สรุปหัวข้อ & ขบวนการ 5 ก้าวแบบภาษาคนทั่วไป (ไว้อ่านเข้าใจภาพรวมใน 2 นาที)
- `charts/01_*.png` ถึง `charts/13_*.png` — รูปกราฟความละเอียดสูง **300 DPI** (ครบทั้งชุดหลัก, Entropy/SDE, Geo-Climate Engine และ Scientific Hardening Chart 13)

### B. เพื่อนที่รับหน้าที่ทำหน้าเว็บ → เปิดโฟลเดอร์ `web-handoff/`
- [`model_artifacts.json`](web-handoff/model_artifacts.json) — ไฟล์ข้อมูลกลางหนึ่งเดียว (`18` keys: ค่าสัมประสิทธิ์ Ridge, 126 ประเทศ, 7 ภูมิภาค + ASEAN, เส้นจำลอง 2 สเกล, Social Co-Benefits, Monte Carlo & Tornado, Entropy & SDE และ `scientific_hardening` ที่มี `95% Param CI` vs `Full 95% Pred PI` รายปี, `16-pt` True IPCC Tier-2 FOD trajectories และ `P95` bounds + Urban Core Yr 6–9 crossings)
- [`model_artifacts.schema.json`](web-handoff/model_artifacts.schema.json) — Draft-07 JSON Schema (nested strict validation) สำหรับ validate `model_artifacts.json` อัตโนมัติ
- [`geo_engine_presets.json`](web-handoff/geo_engine_presets.json) — ข้อมูลจำลอง 10 เมืองจริงทั่วโลก พร้อมสถานะ `extrapolation_status` และ `extrapolation_bounds` (`P95 = 1,014.49`)
- [`WEB_HANDOFF_SPEC.md`](web-handoff/WEB_HANDOFF_SPEC.md) — คู่มือสคีมา + โค้ดสูตรคำนวณฝั่ง Client (`JS/TS`) + **ตาราง Parity Test Fixtures** (`<= 0.005`) และคำแนะนำให้เว็บทำงานแบบ **Offline 100%**

### C. ข้อมูลดิบคลีน & ตารางสำหรับเปิดใน Excel → เปิดโฟลเดอร์ `datasets/`
- `clean_merged_dataset.csv` — ข้อมูลจริง `126` ประเทศ × `42` คอลัมน์ (World Bank + EDGAR)
- `vientiane_15yr_scenarios.csv` — ตารางเส้นเวลา 15 ปีของเวียงจันทน์ทั้ง **นครหลวง (`3,920 km²`)** และ **แกนเมือง 4 เขต (`348 km²`)** ครบทั้ง 3 สถานการณ์ (`96` แถว)
- `cross_regional_benchmarks.csv` — ตารางเปรียบเทียบ **7 ภูมิภาค World Bank + ASEAN** (`8` แถว)
- `laos_and_peers_benchmark.csv` — ข้อมูลเปรียบเทียบ **ลาว + 9 ประเทศคู่เทียบ** (`LAO, THA, VNM, KHM, IDN, PHL, IND, JPN, KOR, SGP`)
- `social_co_benefits_summary.csv` — ตารางสรุปผลประโยชน์ต่อสังคม 15 ปี (`Policy Action` vs `BAU`)
- `vientiane_reference.json`, `stress_test_results.json`, `entropy_stochastic_results.json`, `geo_climate_engine_results.json`, และ `scientific_hardening_results.json` — ข้อมูลอ้างอิงฉบับเต็ม

### D. เอกสารวิชาการ & แผนโปรเจกต์ → เปิดโฟลเดอร์ `reports/`
- [`MODEL_CARD.md`](reports/MODEL_CARD.md), `phase1_data_gate_report.md`, `phase2_modeling_report.md`, `phase2_stress_test_report.md`, `phase2_entropy_stochastic_report.md`, `phase2_geo_climate_engine_report.md`, `phase2_scientific_hardening_report.md`, `PROJECT_PLAN.md`, `PROGRESS.md`

---

## 2. กฎเหล็กตอนประกอบสไลด์กับหน้าเว็บ
1. **ใช้ภาษาแบบ Scenario Explorer & Critical Benchmark:** นำเสนอว่าเป็น *แบบจำลองเปรียบเทียบฉากทัศน์เชิงประจักษ์* (ไม่ใช่พยากรณ์ค่าจริงจุดเดียวหรือผล causal RCT) และตัวเลข PM2.5 เป็นอัตราปล่อย **Emission Loading (`kg/km²/yr`)** ไม่ใช่ความเข้มข้นอากาศ (`µg/m³`)
2. **Offline Ready:** เว็บ Simulator ต้องเปิดใช้งานได้แม้ไม่มีอินเทอร์เน็ตในวันแข่งขัน
3. **เปิดเผยข้อจำกัดอย่างซื่อสัตย์:** ระบุชัดเจนว่าตัดน้ำเสีย (`4.D`) ออก, ใช้ 100% ข้อมูลเปิดจริงร่วมกับ engineering proxies ที่มีเอกสารกำกับ (`MODEL_CARD.md`), และใช้ **Bottom-up Wiedinmyer (2014) / IPCC (`9.8 kg PM2.5/t`)** หลัง Regression `4.C` ไม่ผ่าน CV (`R² = {pm25_ridge_cv_r2:.2f}`)
"""
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_text(content, encoding="utf-8")


def format_benchmark_status_note(
    yr0_ghg: float,
    bau_yr: float | None,
    pol_yr: float | None,
    bench: float,
) -> str:
    """Format benchmark crossing summary without masking asymmetric BAU vs Policy crossings."""
    if yr0_ghg >= bench:
        return f"Pre-breached at Year 0 ({yr0_ghg:.2f} >= {bench:.2f} t CO2e/km2/yr)"
    if bau_yr is not None and pol_yr is not None:
        return f"Crosses {bench:.2f} benchmark at {bau_yr:.2f}y (BAU) vs {pol_yr:.2f}y (Policy)"
    if bau_yr is not None:
        return f"BAU crosses {bench:.2f} benchmark at {bau_yr:.2f}y; Policy stays below across 15y horizon"
    if pol_yr is not None:
        return f"Policy crosses {bench:.2f} benchmark at {pol_yr:.2f}y; BAU stays below across 15y horizon"
    return f"Below {bench:.2f} benchmark across 15y horizon"


def export_excel_csvs(artifacts: dict[str, Any], datasets_dir: Path) -> dict[str, int]:
    datasets_dir.mkdir(parents=True, exist_ok=True)
    counts: dict[str, int] = {}

    # 1. vientiane_15yr_scenarios.csv (96 rows = 2 views x 3 scenarios x 16 years)
    traj_rows: list[dict[str, Any]] = []
    for view_key in ["prefecture", "urban_core"]:
        vp = artifacts["vientiane_spatial_presets"][view_key]
        for sc_key in ["low", "mid", "high"]:
            sp = vp["scenario_projections"][sc_key]
            sc_label = artifacts["scenarios_presets"][sc_key]["label"]
            for pt in sp["trajectory"]:
                traj_rows.append(
                    {
                        "spatial_view": view_key,
                        "spatial_label": vp["label"],
                        "area_km2": vp["area_km2"],
                        "population_base": vp["population"],
                        "scenario": sc_key,
                        "scenario_label": sc_label,
                        "years_to_tipping_point_ridge": sp["years_to_tipping_point"],
                        "years_to_tipping_point_legacy": sp["years_to_tipping_point_legacy"],
                        **pt,
                    }
                )
    df_traj = pd.DataFrame(traj_rows)
    df_traj.to_csv(datasets_dir / "vientiane_15yr_scenarios.csv", index=False, encoding="utf-8-sig")
    counts["vientiane_15yr_scenarios.csv"] = len(df_traj)

    # 2. cross_regional_benchmarks.csv (8 rows)
    df_reg = pd.DataFrame(artifacts["benchmarks"]["regional_summary"])
    df_reg.to_csv(datasets_dir / "cross_regional_benchmarks.csv", index=False, encoding="utf-8-sig")
    counts["cross_regional_benchmarks.csv"] = len(df_reg)

    # 3. laos_and_peers_benchmark.csv (10 peer countries)
    cluster_map = {c["id"]: c["short_label"] for c in artifacts["benchmarks"]["clusters"]}
    peers = []
    for c in artifacts["benchmarks"]["countries"]:
        if c.get("is_peer"):
            peers.append({"cluster_label": cluster_map.get(c["cluster_id"], ""), **c})
    df_peers = pd.DataFrame(peers).sort_values(["cluster_id", "actual_emission"])
    df_peers.to_csv(datasets_dir / "laos_and_peers_benchmark.csv", index=False, encoding="utf-8-sig")
    counts["laos_and_peers_benchmark.csv"] = len(df_peers)

    # 4. social_co_benefits_summary.csv (2 rows)
    bench = float(artifacts["benchmarks"]["tipping_point_value"])
    soc_rows = []
    for k, v in artifacts["social_impact_comparison"].items():
        vp_proj = artifacts["vientiane_spatial_presets"][k]["scenario_projections"]
        yr0_ghg = float(vp_proj["mid"]["year0_ghg"])
        bau_yr = vp_proj["mid"]["years_to_tipping_point"]
        pol_yr = vp_proj["low"]["years_to_tipping_point"]
        status_note = format_benchmark_status_note(yr0_ghg, bau_yr, pol_yr, bench)
        soc_rows.append({"spatial_view": k, **v, "benchmark_status_note": status_note})
    df_soc = pd.DataFrame(soc_rows)
    df_soc.to_csv(datasets_dir / "social_co_benefits_summary.csv", index=False, encoding="utf-8-sig")
    counts["social_co_benefits_summary.csv"] = len(df_soc)

    return counts


def main() -> None:
    if BUNDLE_DIR.exists():
        shutil.rmtree(BUNDLE_DIR)
    BUNDLE_DIR.mkdir(parents=True, exist_ok=True)
    if ZIP_PATH.exists():
        ZIP_PATH.unlink()

    pres_out = BUNDLE_DIR / "presentation"
    charts_out = pres_out / "charts"
    web_out = BUNDLE_DIR / "web-handoff"
    data_out = BUNDLE_DIR / "datasets"
    rep_out = BUNDLE_DIR / "reports"
    for d in [charts_out, web_out, data_out, rep_out]:
        d.mkdir(parents=True, exist_ok=True)

    src_artifacts = WEB_DIR / "src" / "data" / "model_artifacts.json"
    artifacts = json.loads(src_artifacts.read_text(encoding="utf-8"))
    pm25_ridge_r2 = next(
        float(r["cv_r2"])
        for r in artifacts["pm25_regression_diagnostic"]["model_comparison"]
        if r["name"] == "Ridge"
    )

    # Root team guide
    write_team_readme(BUNDLE_DIR / "00_README_FOR_TEAM.md", pm25_ridge_r2)

    # Presentation docs & PNG charts (speaking script intentionally omitted; rewrite relative paths for bundle layout)
    copy_markdown_rewritten(
        PRES_DIR / "summary_report.md",
        pres_out / "01_summary_report_numbers.md",
        replacements=[],
        regex_replacements=[(r"\((?!charts/)([0-9]{2}_[^)]+\.png)\)", r"(charts/\1)")],
    )
    copy_markdown_rewritten(
        PRES_DIR / "story_and_methodology_plain.md",
        pres_out / "02_story_and_methodology_plain.md",
        replacements=[
            ("../web-simulator/src/data/model_artifacts.json", "../web-handoff/model_artifacts.json"),
            ("(summary_report.md)", "(01_summary_report_numbers.md)"),
            ("../web-simulator/WEB_HANDOFF_SPEC.md", "../web-handoff/WEB_HANDOFF_SPEC.md"),
        ],
    )

    chart_files = sorted(CHARTS_DIR.glob("[0-9][0-9]_*.png"))
    assert len(chart_files) == 13, f"Expected 13 presentation PNGs, found {len(chart_files)}"
    for ch in chart_files:
        copy_verified(ch, charts_out / ch.name)

    # Web handoff
    copy_verified(src_artifacts, web_out / "model_artifacts.json")
    copy_verified(WEB_DIR / "WEB_HANDOFF_SPEC.md", web_out / "WEB_HANDOFF_SPEC.md")
    copy_verified(WEB_DIR / "src" / "data" / "geo_engine_presets.json", web_out / "geo_engine_presets.json")
    copy_verified(WEB_DIR / "model_artifacts.schema.json", web_out / "model_artifacts.schema.json")

    # Datasets (raw clean + Excel CSVs)
    copy_verified(DS_PROCESSED / "clean_merged_dataset.csv", data_out / "clean_merged_dataset.csv")
    copy_verified(DS_PROCESSED / "vientiane_reference.json", data_out / "vientiane_reference.json")
    copy_verified(DS_PROCESSED / "stress_test_results.json", data_out / "stress_test_results.json")
    copy_verified(DS_PROCESSED / "entropy_stochastic_results.json", data_out / "entropy_stochastic_results.json")
    copy_verified(DS_PROCESSED / "geo_climate_engine_results.json", data_out / "geo_climate_engine_results.json")
    copy_verified(DS_PROCESSED / "scientific_hardening_results.json", data_out / "scientific_hardening_results.json")

    DS_EXPORTS.mkdir(parents=True, exist_ok=True)
    export_excel_csvs(artifacts, DS_EXPORTS)
    csv_counts = export_excel_csvs(artifacts, data_out)

    # Technical reports & project docs
    for fname in [
        "phase1_data_gate_report.md",
        "phase2_modeling_report.md",
        "phase2_stress_test_report.md",
        "phase2_entropy_stochastic_report.md",
        "phase2_geo_climate_engine_report.md",
        "phase2_scientific_hardening_report.md",
    ]:
        copy_verified(REPORTS_DIR / fname, rep_out / fname)
    copy_verified(DOCS_DIR / "PROJECT_PLAN.md", rep_out / "PROJECT_PLAN.md")
    copy_markdown_rewritten(
        ROOT_DIR / "MODEL_CARD.md",
        rep_out / "MODEL_CARD.md",
        replacements=[
            ("(ds-pipeline/waste_model/MODEL_CARD_V2.md)", "(MODEL_CARD_V2.md)"),
            ("[MANIFEST.json](ds-pipeline/data/raw/MANIFEST.json)", "`ds-pipeline/data/raw/MANIFEST.json`"),
            ("[geo_engine_presets.json](web-simulator/src/data/geo_engine_presets.json)", "[geo_engine_presets.json](../web-handoff/geo_engine_presets.json)"),
            ("[ipcc_fod_process.py](ds-pipeline/engine/ipcc_fod_process.py)", "`ds-pipeline/engine/ipcc_fod_process.py`"),
        ],
    )
    copy_markdown_rewritten(
        ROOT_DIR / "ds-pipeline" / "waste_model" / "MODEL_CARD_V2.md",
        rep_out / "MODEL_CARD_V2.md",
        replacements=[
            ("([mass_balance.py](mass_balance.py))", "(`ds-pipeline/waste_model/mass_balance.py`)"),
            ("([dynamics.py](dynamics.py))", "(`ds-pipeline/waste_model/dynamics.py`)"),
            ("([config.py](config.py), [climate.py](climate.py))", "(`ds-pipeline/waste_model/config.py`, `ds-pipeline/waste_model/climate.py`)"),
            ("([climate.py](climate.py))", "(`ds-pipeline/waste_model/climate.py`)"),
            ("([global_cities.py](global_cities.py))", "(`ds-pipeline/waste_model/global_cities.py`)"),
            ("[nasa_power_126_countries.json](../data/raw/nasa_power/nasa_power_126_countries.json)", "`ds-pipeline/data/raw/nasa_power/nasa_power_126_countries.json`"),
            ("[nasa_power_10_global_cities.json](../data/raw/nasa_power/nasa_power_10_global_cities.json)", "`ds-pipeline/data/raw/nasa_power/nasa_power_10_global_cities.json`"),
            ("[eurostat_eu_landfill_history.json](../data/raw/eurostat/eurostat_eu_landfill_history.json)", "`ds-pipeline/data/raw/eurostat/eurostat_eu_landfill_history.json`"),
            ("[climatetrace_lao_waste.json](../data/raw/climate_trace/climatetrace_lao_waste.json)", "`ds-pipeline/data/raw/climate_trace/climatetrace_lao_waste.json`"),
            ("[MANIFEST.json](../data/raw/MANIFEST.json)", "`ds-pipeline/data/raw/MANIFEST.json`"),
            ("[cities/vientiane_prefecture_2024.json](cities/vientiane_prefecture_2024.json)", "`ds-pipeline/waste_model/cities/vientiane_prefecture_2024.json`"),
            ("[cities/luang_prabang_urban_2024.json](cities/luang_prabang_urban_2024.json)", "`ds-pipeline/waste_model/cities/luang_prabang_urban_2024.json`"),
        ],
    )
    copy_markdown_rewritten(
        DOCS_DIR / "PROGRESS.md",
        rep_out / "PROGRESS.md",
        replacements=[
            ("(reports/phase1_data_gate_report.md)", "(phase1_data_gate_report.md)"),
            ("(reports/phase2_entropy_stochastic_report.md)", "(phase2_entropy_stochastic_report.md)"),
            ("(reports/phase2_geo_climate_engine_report.md)", "(phase2_geo_climate_engine_report.md)"),
            ("(reports/phase2_scientific_hardening_report.md)", "(phase2_scientific_hardening_report.md)"),
            ("(../ds-pipeline/data/processed/clean_merged_dataset.csv)", "(../datasets/clean_merged_dataset.csv)"),
            ("(../web-simulator/src/data/model_artifacts.json)", "(../web-handoff/model_artifacts.json)"),
            ("(../web-simulator/model_artifacts.schema.json)", "(../web-handoff/model_artifacts.schema.json)"),
            ("(../web-simulator/src/data/geo_engine_presets.json)", "(../web-handoff/geo_engine_presets.json)"),
            ("(../web-simulator/WEB_HANDOFF_SPEC.md)", "(../web-handoff/WEB_HANDOFF_SPEC.md)"),
            ("(../presentation-assets/summary_report.md)", "(../presentation/01_summary_report_numbers.md)"),
            ("(../presentation-assets/story_and_methodology_plain.md)", "(../presentation/02_story_and_methodology_plain.md)"),
            ("(../MODEL_CARD.md)", "(MODEL_CARD.md)"),
            ("(../ds-pipeline/waste_model/MODEL_CARD_V2.md)", "(MODEL_CARD_V2.md)"),
            ("[geo_waste_engine.py](../ds-pipeline/engine/geo_waste_engine.py)", "`geo_waste_engine.py`"),
            ("[ipcc_fod_process.py](../ds-pipeline/engine/ipcc_fod_process.py)", "`ipcc_fod_process.py`"),
            ("[07_scientific_hardening.py](../ds-pipeline/scripts/07_scientific_hardening.py)", "`07_scientific_hardening.py`"),
            ("[09_export_v2_web_bundle.py](../ds-pipeline/scripts/09_export_v2_web_bundle.py)", "`09_export_v2_web_bundle.py`"),
            ("[data/README.md](../ds-pipeline/data/README.md)", "`ds-pipeline/data/README.md`"),
            ("[MANIFEST.json](../ds-pipeline/data/raw/MANIFEST.json)", "`ds-pipeline/data/raw/MANIFEST.json`"),
        ],
    )

    # Automated check: assert zero broken relative links inside bundle before zipping
    verify_bundle_markdown_links(BUNDLE_DIR)

    # Build ZIP archive
    all_files = sorted(p for p in BUNDLE_DIR.rglob("*") if p.is_file())
    with zipfile.ZipFile(ZIP_PATH, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for p in all_files:
            arcname = f"sic-waste-simulator-handoff/{p.relative_to(BUNDLE_DIR)}"
            zf.write(p, arcname=arcname)

    # Verify ZIP contents & invariants
    with zipfile.ZipFile(ZIP_PATH, "r") as zf:
        bad = zf.testzip()
        assert bad is None, f"Corrupted zip entry: {bad}"
        names = set(zf.namelist())

    required_in_zip = [
        "sic-waste-simulator-handoff/00_README_FOR_TEAM.md",
        "sic-waste-simulator-handoff/presentation/01_summary_report_numbers.md",
        "sic-waste-simulator-handoff/presentation/02_story_and_methodology_plain.md",
        "sic-waste-simulator-handoff/web-handoff/model_artifacts.json",
        "sic-waste-simulator-handoff/web-handoff/model_artifacts.schema.json",
        "sic-waste-simulator-handoff/web-handoff/geo_engine_presets.json",
        "sic-waste-simulator-handoff/web-handoff/WEB_HANDOFF_SPEC.md",
        "sic-waste-simulator-handoff/datasets/clean_merged_dataset.csv",
        "sic-waste-simulator-handoff/datasets/vientiane_15yr_scenarios.csv",
        "sic-waste-simulator-handoff/datasets/cross_regional_benchmarks.csv",
        "sic-waste-simulator-handoff/datasets/laos_and_peers_benchmark.csv",
        "sic-waste-simulator-handoff/datasets/social_co_benefits_summary.csv",
        "sic-waste-simulator-handoff/datasets/vientiane_reference.json",
        "sic-waste-simulator-handoff/datasets/stress_test_results.json",
        "sic-waste-simulator-handoff/datasets/entropy_stochastic_results.json",
        "sic-waste-simulator-handoff/datasets/geo_climate_engine_results.json",
        "sic-waste-simulator-handoff/datasets/scientific_hardening_results.json",
        "sic-waste-simulator-handoff/reports/MODEL_CARD.md",
        "sic-waste-simulator-handoff/reports/MODEL_CARD_V2.md",
        "sic-waste-simulator-handoff/reports/phase2_entropy_stochastic_report.md",
        "sic-waste-simulator-handoff/reports/phase2_geo_climate_engine_report.md",
        "sic-waste-simulator-handoff/reports/phase2_scientific_hardening_report.md",
        "sic-waste-simulator-handoff/reports/PROGRESS.md",
        *[f"sic-waste-simulator-handoff/presentation/charts/{ch.name}" for ch in chart_files],
    ]
    missing = [r for r in required_in_zip if r not in names]
    assert not missing, f"Missing from ZIP: {missing}"
    assert csv_counts["vientiane_15yr_scenarios.csv"] == 96, csv_counts
    assert csv_counts["cross_regional_benchmarks.csv"] == 8, csv_counts
    assert csv_counts["laos_and_peers_benchmark.csv"] == 10, csv_counts
    assert csv_counts["social_co_benefits_summary.csv"] == 2, csv_counts

    print(f"[OK] Built handoff bundle: {BUNDLE_DIR} ({len(all_files)} files)")
    print(f"[OK] Built ZIP archive:    {ZIP_PATH} ({ZIP_PATH.stat().st_size:,} bytes)")
    print("\nCSV Row Counts:")
    for k, v in csv_counts.items():
        print(f"  - {k}: {v} rows")
    print("\nPackaged Manifest:")
    for p in all_files:
        print(f"  - {p.relative_to(BUNDLE_DIR)} ({p.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
