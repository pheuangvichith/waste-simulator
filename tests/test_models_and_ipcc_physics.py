import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT / "ds-pipeline") not in sys.path:
    sys.path.insert(0, str(ROOT / "ds-pipeline"))

from engine.ipcc_fod_process import IPCCProcessConfig, simulate_ipcc_tier2_fod

PROCESSED_DIR = ROOT / "ds-pipeline" / "data" / "processed"
WEB_DIR = ROOT / "web-simulator"


class TestModelsAndIPCCPhysics(unittest.TestCase):
    def test_strict_json_zero_nan_zero_neg_zero(self) -> None:
        def reject(val: str) -> None:
            raise ValueError(f"Invalid RFC-8259 JSON token: {val}")

        paths = [
            WEB_DIR / "src" / "data" / "model_artifacts.json",
            WEB_DIR / "src" / "data" / "geo_engine_presets.json",
            PROCESSED_DIR / "stress_test_results.json",
            PROCESSED_DIR / "entropy_stochastic_results.json",
            PROCESSED_DIR / "geo_climate_engine_results.json",
            PROCESSED_DIR / "scientific_hardening_results.json",
        ]
        for p in paths:
            raw = p.read_text(encoding="utf-8")
            json.loads(raw, parse_constant=reject)
            self.assertFalse(re.search(r"(?<!\d)-0\.0+(?!\d)", raw), f"-0.0 serialized in {p.name}")

    def test_model_artifacts_matches_schema_contract(self) -> None:
        schema = json.loads((WEB_DIR / "model_artifacts.schema.json").read_text(encoding="utf-8"))
        artifacts = json.loads((WEB_DIR / "src" / "data" / "model_artifacts.json").read_text(encoding="utf-8"))
        req_keys = set(schema["required"])
        self.assertEqual(set(artifacts.keys()), req_keys)
        self.assertEqual(artifacts["meta"]["sample_size"], 126)
        self.assertEqual(artifacts["selected_model"]["name"], "Ridge")
        self.assertEqual(len(artifacts["selected_model"]["features"]), 5)
        self.assertGreaterEqual(artifacts["legacy_decay_config"]["spin_up_years"], 60)
        ef_req = set(schema["properties"]["emission_factors"]["required"])
        self.assertTrue(ef_req.issubset(set(artifacts["emission_factors"].keys())))

    def test_area_decoupled_and_extrapolation_bounds(self) -> None:
        artifacts = json.loads((WEB_DIR / "src" / "data" / "model_artifacts.json").read_text(encoding="utf-8"))
        sh = artifacts["scientific_hardening"]
        specs = {r["spec_id"]: r for r in sh["area_decoupled_audit"]["specifications"]}
        self.assertGreaterEqual(specs["total_no_area"]["cv_r2"], 0.80)
        self.assertGreater(specs["density_plus_income_controls"]["cv_r2"], 0.70)

        p95 = sh["extrapolation_bounds"]["p95_warning_threshold"]
        self.assertGreater(p95, 900.0)
        cmap = {c["preset_id"]: c for c in sh["city_extrapolation_classifications"]}
        self.assertEqual(cmap["laos_vientiane_prefecture"]["extrapolation_status"], "within_training_p95")
        self.assertEqual(cmap["laos_vientiane_urban_core"]["extrapolation_status"], "within_training_p95")
        self.assertEqual(cmap["asean_bangkok"]["extrapolation_status"], "high_density_extrapolation_warning")
        self.assertEqual(cmap["usa_seattle"]["extrapolation_status"], "high_density_extrapolation_warning")

    def test_bootstrap_95_bands_and_ipcc_tier2_process(self) -> None:
        artifacts = json.loads((WEB_DIR / "src" / "data" / "model_artifacts.json").read_text(encoding="utf-8"))
        bands = artifacts["scientific_hardening"]["bootstrap_prediction_bands_95"]
        for vk in ["prefecture", "urban_core"]:
            for sk in ["low", "mid", "high"]:
                rows = bands[vk][sk]
                self.assertEqual(len(rows), 16)
                for r in rows:
                    self.assertLessEqual(r["p025"], r["p25"])
                    self.assertLessEqual(r["p25"], r["p50"])
                    self.assertLessEqual(r["p50"], r["p75"])
                    self.assertLessEqual(r["p75"], r["p975"])

        # Independent IPCC Tier-2 process ordering + balance check
        base = artifacts["vientiane_baseline"]
        presets = artifacts["scenarios_presets"]
        cfg = IPCCProcessConfig()
        yr15_vals = {}
        for sk in ["low", "mid", "high"]:
            sc = presets[sk]
            traj = simulate_ipcc_tier2_fod(
                base_waste_density_kg_km2_day=162.5,
                base_state=base,
                target_state=sc,
                growth_rate=sc["growth_rate"],
                per_capita_growth=sc["per_capita_growth"],
                ramp_years=sc["ramp_years"],
                years=15,
                config=cfg,
            )
            self.assertEqual(len(traj), 16)
            for pt in traj:
                self.assertAlmostEqual(
                    pt["ch4_co2e_t_km2_yr"] + pt["open_burn_co2e_t_km2_yr"],
                    pt["total_process_ghg_t_km2_yr"],
                    places=2,
                )
            yr15_vals[sk] = traj[-1]["total_process_ghg_t_km2_yr"]
        self.assertLess(yr15_vals["low"], yr15_vals["mid"])
        self.assertLess(yr15_vals["mid"], yr15_vals["high"])


if __name__ == "__main__":
    unittest.main()
