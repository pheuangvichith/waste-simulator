import ast
import importlib.util
import json
import os
import re
import subprocess
import tempfile
import unittest
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]


def _extract_ts_engine_from_spec(spec_path: Path) -> str:
    spec_text = spec_path.read_text(encoding="utf-8")
    match = re.search(r"```ts\s*\n(.*?)\n```", spec_text, flags=re.DOTALL)
    if not match:
        raise AssertionError(f"Could not find ```ts code block in {spec_path}")
    ts_code = match.group(1)
    if "simulateV2Trajectory" not in ts_code:
        raise AssertionError(f"Extracted ```ts block in {spec_path} does not define simulateV2Trajectory")
    return ts_code


def _strip_ts_syntax(ts_code: str) -> str:
    # Remove interface / type declarations (supporting nested braces if any)
    js_lines: list[str] = []
    lines = ts_code.splitlines()
    i = 0
    while i < len(lines):
        line = lines[i]
        if re.match(r"^\s*(?:export\s+)?interface\s+\w+", line):
            brace_depth = line.count("{") - line.count("}")
            i += 1
            while i < len(lines) and brace_depth > 0:
                brace_depth += lines[i].count("{") - lines[i].count("}")
                i += 1
            continue
        if re.match(r"^\s*(?:export\s+)?type\s+\w+\s*=", line):
            while i < len(lines) and not lines[i].rstrip().endswith(";"):
                i += 1
            i += 1
            continue
        js_lines.append(line)
        i += 1

    js = "\n".join(js_lines)
    # Remove export keywords on declarations
    js = re.sub(r"(?m)^(\s*)export\s+(?=(?:async\s+)?function\b|const\b|let\b|var\b|class\b)", r"\1", js)

    def _strip_fn_sig(match: re.Match[str]) -> str:
        prefix, params = match.group(1), match.group(2)
        # Destructured parameter object: ({ ... }: SimInput)
        if "{" in params:
            params = re.sub(r"\}\s*:\s*[A-Za-z_][A-Za-z0-9_<>\[\]|&\s]*$", "}", params.rstrip())
        else:
            params = re.sub(
                r"(\b[A-Za-z_][A-Za-z0-9_]*)\s*:\s*(?:Record<[^>{}\n]+>|[A-Za-z_][A-Za-z0-9_<>\[\]|&\s]*)(?=\s*(?:,|$))",
                r"\1",
                params,
            )
        return f"{prefix}({params}) {{"

    # Strip parameter & return type annotations strictly inside function signatures
    js = re.sub(
        r"((?:async\s+)?function\s+[A-Za-z_][A-Za-z0-9_]*\s*)\(([^()]*)\)\s*(?::\s*[^{]+)?\{",
        _strip_fn_sig,
        js,
        flags=re.DOTALL,
    )
    # Fallback for multiline destructured object params whose comments contain parentheses
    js = re.sub(r"\}\s*:\s*[A-Za-z_][A-Za-z0-9_<>\[\]|&\s]*\s*\)\s*(?::\s*[^{]+)?\{", "}) {", js)
    # Strip variable type annotations: const rawState: WasteState = ...; let flux0: number | null = null;
    js = re.sub(
        r"\b(const|let|var)\s+([A-Za-z_][A-Za-z0-9_]*)\s*:\s*[A-Za-z_][A-Za-z0-9_<>\[\]|&\s]*(?=\s*=)",
        r"\1 \2",
        js,
    )
    return js


class TestJSParityAndDocs(unittest.TestCase):
    def test_node_js_client_parity_matches_python_artifacts(self) -> None:
        spec_path = ROOT / "web-simulator" / "WEB_HANDOFF_SPEC.md"
        ts_code = _extract_ts_engine_from_spec(spec_path)
        js_engine = _strip_ts_syntax(ts_code)

        js_harness = r"""
const fs = require('fs');
const artifacts = JSON.parse(fs.readFileSync(process.argv[1], 'utf8'));
const baseState = artifacts.vientiane_baseline;
let checkedTrajFields = 0;
let checkedSocialMetrics = 0;
for (const vk of ['prefecture', 'urban_core']) {
  const vp = artifacts.vientiane_spatial_presets[vk];
  for (const sk of ['low', 'mid', 'high']) {
    const sc = artifacts.scenarios_presets[sk];
    const jsT = simulateV2Trajectory({
      artifacts,
      baseWasteDensity: vp.base_waste_density_kg_km2_day,
      baseState,
      targetState: sc,
      growthRate: sc.growth_rate,
      perCapitaGrowth: sc.per_capita_growth,
      rampYears: sc.ramp_years,
    });
    const pyT = vp.scenario_projections[sk].trajectory;
    if (jsT.length !== 16 || pyT.length !== 16) {
      throw new Error('Expected 16 trajectory points for ' + vk + '/' + sk);
    }
    for (let i = 0; i < 16; i++) {
      const pyKeys = Object.keys(pyT[i]);
      if (pyKeys.length !== 18) {
        throw new Error('Expected 18 trajectory fields, got ' + pyKeys.length);
      }
      for (const k of pyKeys) {
        const diff = Math.abs(jsT[i][k] - pyT[i][k]);
        if (!Number.isFinite(diff) || diff > 0.005) {
          throw new Error('Parity mismatch: ' + vk + '/' + sk + ' yr=' + i + ' ' + k + ' js=' + jsT[i][k] + ' py=' + pyT[i][k]);
        }
        checkedTrajFields++;
      }
    }
  }
  const lowSc = artifacts.scenarios_presets.low;
  const midSc = artifacts.scenarios_presets.mid;
  const lowT = simulateV2Trajectory({
    artifacts,
    baseWasteDensity: vp.base_waste_density_kg_km2_day,
    baseState,
    targetState: lowSc,
    growthRate: lowSc.growth_rate,
    perCapitaGrowth: lowSc.per_capita_growth,
    rampYears: lowSc.ramp_years,
  });
  const midT = simulateV2Trajectory({
    artifacts,
    baseWasteDensity: vp.base_waste_density_kg_km2_day,
    baseState,
    targetState: midSc,
    growthRate: midSc.growth_rate,
    perCapitaGrowth: midSc.per_capita_growth,
    rampYears: midSc.ramp_years,
  });
  const ghgAv = (midT[15].cumulative_ghg_t_km2 - lowT[15].cumulative_ghg_t_km2) * vp.area_km2;
  const carsAv = (ghgAv / 15) / 4.6;
  const pm25Av = ((midT[15].cumulative_pm25_kg_km2 - lowT[15].cumulative_pm25_kg_km2) * vp.area_km2) / 1000;
  const uncollAv = (midT[15].cumulative_uncollected_tons_km2 - lowT[15].cumulative_uncollected_tons_km2) * vp.area_km2;
  const pySoc = artifacts.social_impact_comparison[vk];
  const pairs = [
    ['ghg_avoided_15yr_tons', ghgAv, pySoc.ghg_avoided_15yr_tons],
    ['equivalent_cars_removed_per_yr', carsAv, pySoc.equivalent_cars_removed_per_yr],
    ['pm25_avoided_15yr_tons', pm25Av, pySoc.pm25_avoided_15yr_tons],
    ['uncollected_waste_avoided_15yr_tons', uncollAv, pySoc.uncollected_waste_avoided_15yr_tons],
  ];
  for (const [name, jsVal, pyVal] of pairs) {
    const relPct = (Math.abs(jsVal - pyVal) / pyVal) * 100;
    if (!Number.isFinite(relPct) || relPct > 0.01) {
      throw new Error('Social co-benefit tolerance exceeded for ' + vk + '.' + name + ': rel=' + relPct.toFixed(5) + '%');
    }
    checkedSocialMetrics++;
  }
}
if (checkedTrajFields !== 18 * 16 * 6) {
  throw new Error('Unexpected trajectory check count: ' + checkedTrajFields);
}
if (checkedSocialMetrics !== 8) {
  throw new Error('Unexpected social metric check count: ' + checkedSocialMetrics);
}
"""
        js_code = js_engine + "\n" + js_harness
        artifacts_path = str(ROOT / "web-simulator" / "src" / "data" / "model_artifacts.json")
        res = subprocess.run(["node", "-e", js_code, artifacts_path], capture_output=True, text=True, check=False)
        self.assertEqual(res.returncode, 0, msg=f"Node parity failed: {res.stderr}")

    def test_markdown_links_and_no_license_or_personal_paths(self) -> None:
        self.assertFalse((ROOT / "LICENSE").exists(), "LICENSE must not exist before competition concludes")
        personal_re = re.compile(r"/(?:home|Users)/[a-zA-Z0-9._-]+/")

        doc_paths_set: set[Path] = set()
        skip_dirs = {".venv", "node_modules", ".git", "__pycache__"}
        for dirpath, dirnames, filenames in os.walk(ROOT):
            dirnames[:] = [d for d in dirnames if d not in skip_dirs]
            for fn in filenames:
                if fn.endswith(".md"):
                    doc_paths_set.add(Path(dirpath) / fn)

        doc_paths = sorted(doc_paths_set)
        self.assertGreaterEqual(len(doc_paths), 12)

        for p in doc_paths:
            txt = p.read_text(encoding="utf-8")
            rel = p.relative_to(ROOT)
            self.assertFalse(personal_re.search(txt), f"Personal home path leaked in {rel}")
            for target in re.findall(r"\[[^\]]*\]\(([^)]+)\)", txt):
                t = target.strip()
                if not t or t.startswith(("http://", "https://", "mailto:", "#")):
                    continue
                t_no_anchor = t.split("#", 1)[0]
                if not t_no_anchor:
                    continue
                resolved = (p.parent / t_no_anchor).resolve()
                self.assertTrue(resolved.exists(), f"Broken link in {rel}: {target}")

    def test_exported_excel_csvs_integrity(self) -> None:
        script_path = ROOT / "ds-pipeline" / "scripts" / "08_export_handoff_bundle.py"
        spec = importlib.util.spec_from_file_location("export_handoff_bundle", script_path)
        self.assertIsNotNone(spec)
        self.assertIsNotNone(spec.loader)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)

        artifacts = json.loads(
            (ROOT / "web-simulator" / "src" / "data" / "model_artifacts.json").read_text(encoding="utf-8")
        )
        expected_counts = {
            "vientiane_15yr_scenarios.csv": 96,
            "cross_regional_benchmarks.csv": 8,
            "laos_and_peers_benchmark.csv": 10,
            "social_co_benefits_summary.csv": 2,
        }

        with tempfile.TemporaryDirectory() as tmpdir:
            out_dir = Path(tmpdir)
            counts = mod.export_excel_csvs(artifacts, out_dir)
            self.assertEqual(counts, expected_counts)

            for fname, exp_rows in expected_counts.items():
                csv_path = out_dir / fname
                self.assertTrue(csv_path.exists(), f"Missing exported CSV: {fname}")
                raw_bytes = csv_path.read_bytes()
                self.assertTrue(
                    raw_bytes.startswith(b"\xef\xbb\xbf"),
                    f"{fname} must start with UTF-8 BOM (\\xef\\xbb\\xbf)",
                )

                df = pd.read_csv(csv_path, encoding="utf-8-sig")
                self.assertEqual(len(df), exp_rows, f"Unexpected row count in {fname}")

                str_cols = df.select_dtypes(include=["object", "string"]).columns
                for col in str_cols:
                    for val in df[col].dropna().astype(str):
                        self.assertFalse(
                            val.lstrip().startswith(("=", "+", "-", "@")),
                            f"Potential CSV formula injection in {fname}.{col}: {val!r}",
                        )

            df_soc = pd.read_csv(out_dir / "social_co_benefits_summary.csv", encoding="utf-8-sig")
            self.assertIn("benchmark_status_note", df_soc.columns)
            notes_by_view = dict(zip(df_soc["spatial_view"], df_soc["benchmark_status_note"]))
            self.assertEqual(
                notes_by_view["prefecture"],
                "Crosses 29.40 benchmark at 3.94y (BAU) vs 13.71y (Policy)",
            )
            self.assertEqual(
                notes_by_view["urban_core"],
                "Pre-breached at Year 0 (84.39 >= 29.40 t CO2e/km2/yr)",
            )

            self.assertIn("Pre-breached", mod.format_benchmark_status_note(30.0, 0.0, 0.0, 29.40))
            self.assertIn("vs 13.71y", mod.format_benchmark_status_note(24.68, 3.94, 13.71, 29.40))
            asymmetric_bau = mod.format_benchmark_status_note(24.68, 4.0, None, 29.40)
            self.assertIn("BAU crosses 29.40 benchmark at 4.00y", asymmetric_bau)
            self.assertIn("Policy stays below", asymmetric_bau)
            asymmetric_pol = mod.format_benchmark_status_note(24.68, None, 12.0, 29.40)
            self.assertIn("Policy crosses 29.40 benchmark at 12.00y", asymmetric_pol)
            self.assertIn("Below 29.40 benchmark across 15y horizon", mod.format_benchmark_status_note(10.0, None, None, 29.40))

    def test_colab_notebooks_valid_and_clean(self) -> None:
        nb_dir = ROOT / "notebooks"
        expected = [
            "00_fetch_raw_data.ipynb",
            "01a_data_gate_audit.ipynb",
            "01b_prepare_data.ipynb",
            "02_train_and_export.ipynb",
            "03_stress_test_volatility.ipynb",
            "05_entropy_and_stochastic_math.ipynb",
            "06_run_geo_climate_engine.ipynb",
            "07_scientific_hardening.ipynb",
        ]
        self.assertTrue(nb_dir.is_dir(), "notebooks/ directory is missing")
        self.assertEqual(sorted(p.name for p in nb_dir.glob("*.ipynb")), expected)
        personal_re = re.compile(r"/(?:home|Users)/[a-zA-Z0-9._-]+/")
        colab_prefix = "https://colab.research.google.com/github/pheuangvichith/waste-simulator/blob/main/notebooks/"

        for name in expected:
            path = nb_dir / name
            raw = path.read_text(encoding="utf-8")
            with self.subTest(notebook=name):
                nb = json.loads(raw)
                self.assertEqual(nb.get("nbformat"), 4, f"{name}: nbformat must be 4")
                cells = nb.get("cells", [])
                code_cells = [c for c in cells if c.get("cell_type") == "code"]
                self.assertGreaterEqual(len(cells), 7, f"{name}: expected >= 7 cells")
                self.assertGreaterEqual(len(code_cells), 4, f"{name}: expected >= 4 code cells")
                self.assertNotIn("__file__", raw, f"{name}: must not reference __file__")
                self.assertFalse(personal_re.search(raw), f"{name}: personal home path leaked")
                self.assertIn(colab_prefix + name, raw, f"{name}: missing exact Open in Colab URL")
                self.assertNotRegex(
                    raw,
                    re.escape(colab_prefix) + r"(?!" + re.escape(name) + r")[A-Za-z0-9_]+\.ipynb",
                    f"{name}: Open in Colab URL points to a different notebook",
                )

                for idx, cell in enumerate(code_cells):
                    src = cell.get("source", "")
                    src = "".join(src) if isinstance(src, list) else src
                    # Replace IPython shell/magic lines with indentation-preserving `pass`
                    py_lines = [
                        (ln[: len(ln) - len(ln.lstrip())] + "pass") if ln.lstrip().startswith(("!", "%")) else ln
                        for ln in src.splitlines()
                    ]
                    try:
                        ast.parse("\n".join(py_lines))
                    except SyntaxError as exc:
                        self.fail(f"{name}: code cell #{idx} has a syntax error: {exc}")

    def test_handoff_bundle_builds_with_zero_broken_links(self) -> None:
        script_path = ROOT / "ds-pipeline" / "scripts" / "08_export_handoff_bundle.py"
        spec = importlib.util.spec_from_file_location("export_handoff_bundle", script_path)
        self.assertIsNotNone(spec)
        assert spec is not None and spec.loader is not None
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)

        with tempfile.TemporaryDirectory() as tmpd:
            tmp_path = Path(tmpd)
            mod.BUNDLE_DIR = tmp_path / "handoff-bundle"
            mod.ZIP_PATH = tmp_path / "sic-waste-simulator-handoff.zip"
            mod.main()
            self.assertTrue(mod.ZIP_PATH.exists())
            self.assertTrue((mod.BUNDLE_DIR / "reports" / "MODEL_CARD_V2.md").exists())
            self.assertEqual(mod.verify_bundle_markdown_links(mod.BUNDLE_DIR), None)


if __name__ == "__main__":
    unittest.main()
