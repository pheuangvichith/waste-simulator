import dataclasses
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT / "ds-pipeline") not in sys.path:
    sys.path.insert(0, str(ROOT / "ds-pipeline"))

from waste_model import VIENTIANE_SCENARIOS, CityProfile, WasteDynamicModel  # noqa: E402


class TestWebV2TypeScriptParity(unittest.TestCase):
    def test_v2_bundle_exists_and_clean(self) -> None:
        bundle_path = ROOT / "web-simulator" / "src" / "data" / "v2_model_bundle.json"
        self.assertTrue(bundle_path.exists(), "Run 09_export_v2_web_bundle.py to generate v2_model_bundle.json")
        raw = bundle_path.read_text(encoding="utf-8")
        self.assertNotIn("NaN", raw)
        self.assertNotIn("Infinity", raw)
        import re  # noqa: PLC0415

        self.assertIsNone(re.search(r":\s*-0\.0(?=[,\s}])", raw))
        bundle = json.loads(raw)
        self.assertEqual(bundle["meta"]["model_version"], "2.1.0")
        self.assertEqual(bundle["meta"]["schema_version"], "2.1.0")
        self.assertEqual(bundle["validation_126"]["summary"]["n_countries"], 126)
        self.assertEqual(len(bundle["validation_126"]["countries"]), 126)
        self.assertEqual(len(bundle["global_10_cities"]["cities"]), 10)
        self.assertEqual(len(bundle["triangulation_lao"]["dumpsite_points"]), 9)

    def test_typescript_engine_matches_python_across_scenarios_and_modes(self) -> None:
        bundle_path = ROOT / "web-simulator" / "src" / "data" / "v2_model_bundle.json"
        bundle = json.loads(bundle_path.read_text(encoding="utf-8"))
        dynamics_ts = ROOT / "web-simulator" / "src" / "engine" / "v2" / "dynamics.ts"
        self.assertTrue(dynamics_ts.exists())

        lp_city = CityProfile.from_json(ROOT / "ds-pipeline" / "waste_model" / "cities" / "luang_prabang_urban_2024.json")
        vte_city = CityProfile.from_preset("vientiane_prefecture_field_2024")

        cases = []
        for sk in VIENTIANE_SCENARIOS:
            cases.append(("vientiane_prefecture_field_2024", vte_city, sk, VIENTIANE_SCENARIOS[sk], "AR5", "piecewise"))
        cases.append((
            "vientiane_prefecture_field_2024",
            vte_city,
            "pwmp_sanitary_with_lfg",
            dataclasses.replace(VIENTIANE_SCENARIOS["pwmp_sanitary_with_lfg"], legacy_closure_policy="close_on_expansion"),
            "AR6",
            "constant",
        ))
        cases.append((
            "luang_prabang_urban_2024",
            lp_city,
            "integrated_policy_action",
            VIENTIANE_SCENARIOS["integrated_policy_action"],
            "AR6",
            "piecewise",
        ))

        py_expected = []
        ts_inputs = []
        for city_key, city_obj, sc_id, sc_obj, gwp, spin in cases:
            m = WasteDynamicModel(gwp_profile=gwp, spin_up_years=100, spin_up_mode=spin)
            out = m.simulate(city_obj, sc_obj, years=15)
            py_expected.append(
                {
                    "tag": f"{city_key}/{sc_id}/{gwp}/{spin}/{sc_obj.legacy_closure_policy}",
                    "first_overflow_year": out.first_overflow_year,
                    "cumulative_ghg_t_co2e": out.cumulative_ghg_t_co2e,
                    "cumulative_overflow_tons": out.cumulative_overflow_tons,
                    "trajectory": out.trajectory,
                }
            )
            ts_inputs.append(
                {
                    "city": bundle["city_presets"][city_key],
                    "scenario": dataclasses.asdict(sc_obj),
                    "gwp": gwp,
                    "spin": spin,
                }
            )

        ts_runner = f"""
import {{ WasteDynamicModel }} from {json.dumps(dynamics_ts.as_uri())};
const cases = {json.dumps(ts_inputs)};
const results = cases.map((c) => {{
  const m = new WasteDynamicModel(c.gwp, 100, c.spin);
  const out = m.simulate(c.city, c.scenario, 15);
  return {{
    first_overflow_year: out.first_overflow_year,
    cumulative_ghg_t_co2e: out.cumulative_ghg_t_co2e,
    cumulative_overflow_tons: out.cumulative_overflow_tons,
    trajectory: out.trajectory,
  }};
}});
process.stdout.write(JSON.stringify(results));
"""
        with tempfile.TemporaryDirectory() as tmpd:
            runner_path = Path(tmpd) / "parity_check.ts"
            runner_path.write_text(ts_runner, encoding="utf-8")
            proc = subprocess.run(
                ["node", "--experimental-strip-types", str(runner_path)],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(proc.returncode, 0, msg=f"Node TS parity failed:\n{proc.stderr}")
            ts_results = json.loads(proc.stdout)

        self.assertEqual(len(ts_results), len(py_expected))
        compare_keys = (
            "total_ghg_t_co2e",
            "cumulative_ghg_t_co2e",
            "ghg_4a_landfill_legacy_t_co2e",
            "ghg_4a_landfill_sanitary_t_co2e",
            "pm25_box_dry_peak_delta_c_ug_m3",
            "overflow_tons_yr",
            "remaining_capacity_tons",
            "landfilled_legacy_tons_yr",
            "landfilled_sanitary_tons_yr",
        )
        for py_case, ts_case in zip(py_expected, ts_results):
            tag = py_case["tag"]
            self.assertEqual(ts_case["first_overflow_year"], py_case["first_overflow_year"], msg=tag)
            self.assertAlmostEqual(
                ts_case["cumulative_ghg_t_co2e"],
                py_case["cumulative_ghg_t_co2e"],
                delta=max(1.0, abs(py_case["cumulative_ghg_t_co2e"]) * 5e-4),
                msg=f"{tag} cumulative_ghg",
            )
            for py_pt, ts_pt in zip(py_case["trajectory"], ts_case["trajectory"]):
                yr = py_pt["year"]
                for k in compare_keys:
                    pv = py_pt[k]
                    tv = ts_pt[k]
                    if pv is None:
                        self.assertIsNone(tv, msg=f"{tag} yr={yr} {k}")
                    else:
                        tol = max(0.5, abs(pv) * 5e-4)
                        self.assertAlmostEqual(tv, pv, delta=tol, msg=f"{tag} yr={yr} {k}: {tv} vs {pv}")


if __name__ == "__main__":
    unittest.main()
