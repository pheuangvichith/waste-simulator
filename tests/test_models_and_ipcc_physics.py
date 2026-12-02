import importlib.util
import json
import math
import re
import sys
import unittest
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT / "ds-pipeline") not in sys.path:
    sys.path.insert(0, str(ROOT / "ds-pipeline"))

from engine.ipcc_fod_process import (
    CH4_CARBON_RATIO,
    IPCCProcessConfig,
    _allocate_mass_conserving_state,
    simulate_ipcc_tier2_fod,
)

PROCESSED_DIR = ROOT / "ds-pipeline" / "data" / "processed"
WEB_DIR = ROOT / "web-simulator"


def _matches_json_type(val: Any, expected: str) -> bool:
    if expected == "null":
        return val is None
    if expected == "boolean":
        return isinstance(val, bool)
    if expected == "integer":
        return isinstance(val, int) and not isinstance(val, bool)
    if expected == "number":
        return isinstance(val, (int, float)) and not isinstance(val, bool) and math.isfinite(float(val))
    if expected == "string":
        return isinstance(val, str)
    if expected == "array":
        return isinstance(val, list)
    if expected == "object":
        return isinstance(val, dict)
    return False


def _resolve_ref(ref: str, root_schema: dict[str, Any]) -> dict[str, Any]:
    if not ref.startswith("#/"):
        raise ValueError(f"Unsupported $ref: {ref}")
    node: Any = root_schema
    for part in ref[2:].split("/"):
        node = node[part]
    return node


def validate_draft07(
    instance: Any,
    schema: dict[str, Any],
    root_schema: dict[str, Any] | None = None,
    path: str = "$",
) -> list[str]:
    if root_schema is None:
        root_schema = schema

    errors: list[str] = []
    if "$ref" in schema:
        target = _resolve_ref(schema["$ref"], root_schema)
        errors.extend(validate_draft07(instance, target, root_schema, path))
        return errors

    if "type" in schema:
        allowed = schema["type"] if isinstance(schema["type"], list) else [schema["type"]]
        if not any(_matches_json_type(instance, t) for t in allowed):
            errors.append(f"{path}: expected type {allowed}, got {type(instance).__name__} ({instance!r})")
            return errors

    if "const" in schema and instance != schema["const"]:
        errors.append(f"{path}: expected const {schema['const']!r}, got {instance!r}")

    if "enum" in schema and instance not in schema["enum"]:
        errors.append(f"{path}: value {instance!r} not in enum {schema['enum']!r}")

    if isinstance(instance, (int, float)) and not isinstance(instance, bool):
        if "minimum" in schema and instance < schema["minimum"]:
            errors.append(f"{path}: {instance} < minimum {schema['minimum']}")
        if "exclusiveMinimum" in schema and instance <= schema["exclusiveMinimum"]:
            errors.append(f"{path}: {instance} <= exclusiveMinimum {schema['exclusiveMinimum']}")
        if "maximum" in schema and instance > schema["maximum"]:
            errors.append(f"{path}: {instance} > maximum {schema['maximum']}")

    if isinstance(instance, list):
        if "minItems" in schema and len(instance) < schema["minItems"]:
            errors.append(f"{path}: len={len(instance)} < minItems {schema['minItems']}")
        if "maxItems" in schema and len(instance) > schema["maxItems"]:
            errors.append(f"{path}: len={len(instance)} > maxItems {schema['maxItems']}")
        if "items" in schema and isinstance(schema["items"], dict):
            item_schema = schema["items"]
            for idx, item in enumerate(instance):
                errors.extend(validate_draft07(item, item_schema, root_schema, f"{path}[{idx}]"))

    if isinstance(instance, dict):
        for req_key in schema.get("required", []):
            if req_key not in instance:
                errors.append(f"{path}: missing required key {req_key!r}")
        props = schema.get("properties", {})
        if schema.get("additionalProperties") is False:
            extra = set(instance.keys()) - set(props.keys())
            if extra:
                errors.append(f"{path}: unexpected additionalProperties {sorted(extra)}")
        for k, subschema in props.items():
            if k in instance:
                errors.extend(validate_draft07(instance[k], subschema, root_schema, f"{path}.{k}"))

    return errors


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
        errors = validate_draft07(artifacts, schema)
        self.assertEqual(errors, [], msg="Schema validation errors:\n" + "\n".join(errors[:20]))
        self.assertEqual(set(artifacts.keys()), set(schema["required"]))
        self.assertEqual(artifacts["meta"]["sample_size"], 126)
        self.assertEqual(artifacts["selected_model"]["name"], "Ridge")
        self.assertEqual(len(artifacts["selected_model"]["features"]), 5)
        self.assertGreaterEqual(artifacts["legacy_decay_config"]["spin_up_years"], 60)

    def test_area_decoupled_and_extrapolation_bounds(self) -> None:
        artifacts = json.loads((WEB_DIR / "src" / "data" / "model_artifacts.json").read_text(encoding="utf-8"))
        sh = artifacts["scientific_hardening"]
        specs = {r["spec_id"]: r for r in sh["area_decoupled_audit"]["specifications"]}
        self.assertGreaterEqual(specs["total_no_area"]["cv_r2"], 0.80)
        self.assertGreater(specs["density_plus_income_controls"]["cv_r2"], 0.70)
        # collection_rate attenuates under income controls (cross-sectional GDP confounding)
        self.assertLess(
            abs(specs["density_plus_income_controls"]["coef_collection_rate"]),
            abs(specs["density_baseline"]["coef_collection_rate"]),
        )
        self.assertEqual(len(sh["area_decoupled_audit"]["specifications"]), 11)
        self.assertGreater(sh["area_decoupled_audit"]["laos_measurement_gap"]["city_to_national_ratio"], 4.0)

        retrans = sh["retransformation_and_glm_benchmark"]
        self.assertEqual(len(retrans["models"]), 4)
        self.assertEqual(len(retrans["peer_loco_comparison"]), 10)
        ridge_med = next(m for m in retrans["models"] if m["model_id"] == "ridge_log1p_median")
        self.assertEqual(ridge_med["cv_r2_log1p"], specs["density_baseline"]["cv_r2"])

        es_raw = json.loads((PROCESSED_DIR / "entropy_stochastic_results.json").read_text(encoding="utf-8"))
        self.assertLess(es_raw["pillar3_stochastic_sde"]["sde_specification"]["simplex_invariance_max_err"], 1e-12)

        stress_path = ROOT / "ds-pipeline" / "scripts" / "03_stress_test_volatility.py"
        sp = importlib.util.spec_from_file_location("stress_test_volatility", stress_path)
        self.assertIsNotNone(sp)
        self.assertIsNotNone(sp.loader)
        stress_mod = importlib.util.module_from_spec(sp)
        sp.loader.exec_module(stress_mod)
        for key in ("pct_open_dump", "pct_landfill", "pct_controlled"):
            for target_val in (0.0, 0.25, 0.70, 1.0):
                od_n, lf_n, ctrl_n = stress_mod.perturb_simplex_4(0.20, 0.50, 0.10, key, target_val)
                self.assertGreaterEqual(od_n, 0.0)
                self.assertGreaterEqual(lf_n, 0.0)
                self.assertGreaterEqual(ctrl_n, 0.0)
                self.assertLessEqual(od_n + lf_n + ctrl_n, 1.0 + 1e-9)
                unacc_n = 1.0 - (od_n + lf_n + ctrl_n)
                self.assertAlmostEqual(od_n + lf_n + ctrl_n + unacc_n, 1.0, places=9)

        bounds = sh["extrapolation_bounds"]
        self.assertGreater(bounds["p95_warning_threshold"], 900.0)
        self.assertEqual(bounds["max_non_microstate_country"]["iso3"], "NLD")
        crossings = bounds["vientiane_trajectory_p95_crossings"]
        self.assertFalse(crossings["prefecture"]["high"]["crosses_p95"])
        self.assertFalse(crossings["urban_core"]["low"]["crosses_p95"])
        self.assertTrue(crossings["urban_core"]["mid"]["crosses_p95"])
        self.assertEqual(crossings["urban_core"]["mid"]["first_year_above_p95"], 9)
        self.assertTrue(crossings["urban_core"]["high"]["crosses_p95"])
        self.assertEqual(crossings["urban_core"]["high"]["first_year_above_p95"], 6)

        cmap = {c["preset_id"]: c for c in sh["city_extrapolation_classifications"]}
        self.assertEqual(cmap["laos_vientiane_prefecture"]["extrapolation_status"], "within_training_p95")
        self.assertEqual(cmap["laos_vientiane_urban_core"]["extrapolation_status"], "within_training_p95")
        self.assertEqual(cmap["asean_bangkok"]["extrapolation_status"], "high_density_extrapolation_warning")
        self.assertEqual(cmap["usa_seattle"]["extrapolation_status"], "high_density_extrapolation_warning")

    def test_bootstrap_uncertainty_bands_and_ipcc_crosscheck(self) -> None:
        artifacts = json.loads((WEB_DIR / "src" / "data" / "model_artifacts.json").read_text(encoding="utf-8"))
        stress = json.loads((PROCESSED_DIR / "stress_test_results.json").read_text(encoding="utf-8"))

        bands = artifacts["scientific_hardening"]["bootstrap_uncertainty_bands_95"]
        self.assertIn("band_definitions", bands)
        self.assertIn("oof_residual_log1p_summary", bands)
        self.assertGreater(bands["oof_residual_log1p_summary"]["n_oof_residuals"], 100)

        views = bands["spatial_views"]
        for vk in ["prefecture", "urban_core"]:
            for sk in ["low", "mid", "high"]:
                rows = views[vk][sk]
                self.assertEqual(len(rows), 16)
                for r in rows:
                    self.assertLessEqual(r["p025"], r["p25"])
                    self.assertLessEqual(r["p25"], r["p50"])
                    self.assertLessEqual(r["p50"], r["p75"])
                    self.assertLessEqual(r["p75"], r["p975"])
                    self.assertLessEqual(r["p025"], r["ridge_point"])
                    self.assertLessEqual(r["ridge_point"], r["p975"])
                    self.assertLess(r["pred_pi_p025"], r["p025"])
                    self.assertLess(r["p975"], r["pred_pi_p975"])

        # Exact parity with stress_test_results.json Axis 2 (prefecture mid Yr0 & Yr15)
        ax2_yr0 = stress["axis2_bootstrap"]["vientiane_bau_yr0_ci95"]
        ax2_yr15 = stress["axis2_bootstrap"]["vientiane_bau_yr15_ci95"]
        for k in ["p025", "p50", "p975"]:
            self.assertEqual(views["prefecture"]["mid"][0][k], ax2_yr0[k])
            self.assertEqual(views["prefecture"]["mid"][15][k], ax2_yr15[k])

        # Verify 16-pt trajectory arrays stored in true_ipcc_tier2_process_crosscheck
        ipcc_sec = artifacts["scientific_hardening"]["true_ipcc_tier2_process_crosscheck"]
        for vk in ["prefecture", "urban_core"]:
            yr15_vals = {}
            for sk in ["low", "mid", "high"]:
                traj = ipcc_sec["vientiane_spatial_views"][vk]["scenarios"][sk]["trajectory"]
                self.assertEqual(len(traj), 16)
                for idx, pt in enumerate(traj):
                    self.assertEqual(pt["year"], idx)
                    self.assertAlmostEqual(
                        pt["ch4_co2e_t_km2_yr"] + pt["open_burn_co2e_t_km2_yr"],
                        pt["total_process_ghg_t_km2_yr"],
                        places=2,
                    )
                yr15_vals[sk] = traj[-1]["total_process_ghg_t_km2_yr"]
            self.assertLess(yr15_vals["low"], yr15_vals["mid"])
            self.assertLess(yr15_vals["mid"], yr15_vals["high"])

        # Laos national check within +/-30% of EDGAR 0.6388
        lao_chk = ipcc_sec["laos_national_cross_check"]
        self.assertAlmostEqual(lao_chk["edgar_actual_t_km2_yr"], 0.6388, places=4)
        self.assertLessEqual(abs(lao_chk["relative_diff_pct"]), 30.0)

    def test_ipcc_tier2_analytical_stoichiometry_and_mass_conservation(self) -> None:
        # 1. Closed-form 1-pool steady state (food=1.0, k=0.185, spin_up=200 => exp(-37) ~ 8e-17)
        wd0 = 100.0
        cfg_ss = IPCCProcessConfig(
            food_share=1.0,
            yard_share=0.0,
            paper_share=0.0,
            wood_share=0.0,
            mcf_landfill=0.80,
            mcf_open_dump=0.40,
            spin_up_years=200,
        )
        pure_lf = {"pct_open_dump": 0.0, "pct_landfill": 1.0, "pct_controlled": 0.0, "pct_open_burn": 0.0}
        ss_traj = simulate_ipcc_tier2_fod(
            base_waste_density_kg_km2_day=wd0,
            base_state=pure_lf,
            target_state=pure_lf,
            growth_rate=0.0,
            per_capita_growth=0.0,
            ramp_years=0,
            years=5,
            hist_growth_rate=0.0,
            config=cfg_ss,
        )
        msw_t = 365.0 * wd0 / 1000.0
        expected_ss_co2e = msw_t * 1.0 * 0.15 * 0.50 * 0.80 * 0.50 * CH4_CARBON_RATIO * 28.0
        rel_err = abs(ss_traj[0]["ch4_co2e_t_km2_yr"] - expected_ss_co2e) / expected_ss_co2e
        self.assertLess(rel_err, 0.001)

        # 2. lfg_recovery_r=1.0 -> 0.0 pure-landfill CH4
        cfg_rec = IPCCProcessConfig(lfg_recovery_r=1.0)
        rec_traj = simulate_ipcc_tier2_fod(
            base_waste_density_kg_km2_day=162.5,
            base_state=pure_lf,
            target_state=pure_lf,
            years=5,
            config=cfg_rec,
        )
        for pt in rec_traj:
            self.assertEqual(pt["ch4_tons_km2_yr"], 0.0)
            self.assertEqual(pt["ch4_co2e_t_km2_yr"], 0.0)

        # 3. ox_landfill=0.10 -> exact 10% reduction on pure landfill
        ox0 = simulate_ipcc_tier2_fod(
            base_waste_density_kg_km2_day=162.5,
            base_state=pure_lf,
            target_state=pure_lf,
            years=5,
            config=IPCCProcessConfig(ox_landfill=0.0),
        )
        ox10 = simulate_ipcc_tier2_fod(
            base_waste_density_kg_km2_day=162.5,
            base_state=pure_lf,
            target_state=pure_lf,
            years=5,
            config=IPCCProcessConfig(ox_landfill=0.10),
        )
        for p0, p1 in zip(ox0, ox10):
            self.assertAlmostEqual(p1["ch4_co2e_t_km2_yr"], p0["ch4_co2e_t_km2_yr"] * 0.90, places=2)

        # 4. Wood pool (k=0.035) decays slower than paper pool (k=0.070) after single t=0 pulse
        zero_state = {"pct_open_dump": 0.0, "pct_landfill": 0.0, "pct_controlled": 0.0, "pct_open_burn": 0.0}
        wood_pulse = simulate_ipcc_tier2_fod(
            base_waste_density_kg_km2_day=100.0,
            base_state=pure_lf,
            target_state=zero_state,
            growth_rate=0.0,
            per_capita_growth=0.0,
            ramp_years=1,
            years=10,
            config=IPCCProcessConfig(food_share=0.0, yard_share=0.0, paper_share=0.0, wood_share=1.0, spin_up_years=0),
        )
        paper_pulse = simulate_ipcc_tier2_fod(
            base_waste_density_kg_km2_day=100.0,
            base_state=pure_lf,
            target_state=zero_state,
            growth_rate=0.0,
            per_capita_growth=0.0,
            ramp_years=1,
            years=10,
            config=IPCCProcessConfig(food_share=0.0, yard_share=0.0, paper_share=1.0, wood_share=0.0, spin_up_years=0),
        )
        wood_retention = wood_pulse[10]["ch4_tons_km2_yr"] / wood_pulse[1]["ch4_tons_km2_yr"]
        paper_retention = paper_pulse[10]["ch4_tons_km2_yr"] / paper_pulse[1]["ch4_tons_km2_yr"]
        self.assertGreater(wood_retention, paper_retention)
        self.assertAlmostEqual(wood_retention, math.exp(-9.0 * 0.035), places=3)
        self.assertAlmostEqual(paper_retention, math.exp(-9.0 * 0.070), places=3)

        # 5. Laos national check with wood+food+yard+paper within +/-30% of EDGAR 0.6388
        artifacts = json.loads((WEB_DIR / "src" / "data" / "model_artifacts.json").read_text(encoding="utf-8"))
        lao_row = next(c for c in artifacts["benchmarks"]["countries"] if c["iso3"] == "LAO")
        lao_comp = artifacts["scientific_hardening"]["true_ipcc_tier2_process_crosscheck"]["parameters"]["laos_national_composition"]
        lao_cfg = IPCCProcessConfig(
            food_share=lao_comp["food"],
            yard_share=lao_comp["yard"],
            paper_share=lao_comp["paper"],
            wood_share=lao_comp["wood"],
            spin_up_years=100,
        )
        lao_st = {
            "pct_open_dump": lao_row["pct_open_dump"],
            "pct_landfill": lao_row["pct_landfill"],
            "pct_controlled": lao_row["pct_controlled"],
            "pct_open_burn": lao_row["pct_open_burn"],
        }
        lao_out = simulate_ipcc_tier2_fod(
            base_waste_density_kg_km2_day=lao_row["waste_density"],
            base_state=lao_st,
            target_state=lao_st,
            growth_rate=0.035,
            per_capita_growth=0.0,
            years=0,
            hist_growth_rate=0.035,
            config=lao_cfg,
        )[0]
        self.assertLessEqual(abs(lao_out["total_process_ghg_t_km2_yr"] - 0.6388) / 0.6388, 0.30)

        # 6. Strict mass conservation on Urban Stress (0.35 + 0.45 + 0.05 + 0.42 = 1.27 raw sum)
        urban_stress = artifacts["scenarios_presets"]["high"]
        raw_sum = (
            urban_stress["pct_open_dump"]
            + urban_stress["pct_landfill"]
            + urban_stress["pct_controlled"]
            + urban_stress["pct_open_burn"]
        )
        self.assertGreater(raw_sum, 1.20)
        mc = _allocate_mass_conserving_state(urban_stress)
        self.assertLessEqual(
            mc["pct_open_dump"] + mc["pct_landfill"] + mc["pct_controlled"] + mc["pct_open_burn"],
            1.0 + 1e-9,
        )
        stress_traj = simulate_ipcc_tier2_fod(
            base_waste_density_kg_km2_day=697.65,
            base_state=artifacts["vientiane_baseline"],
            target_state=urban_stress,
            growth_rate=urban_stress["growth_rate"],
            per_capita_growth=urban_stress["per_capita_growth"],
            ramp_years=urban_stress["ramp_years"],
            years=15,
            config=IPCCProcessConfig(),
        )
        for pt in stress_traj:
            t = pt["year"]
            a_t = min(t / float(urban_stress["ramp_years"]), 1.0)
            ctrl_t = artifacts["vientiane_baseline"]["pct_controlled"] + a_t * (
                urban_stress["pct_controlled"] - artifacts["vientiane_baseline"]["pct_controlled"]
            )
            self.assertLessEqual(
                pt["effective_disposal_share"] + ctrl_t + pt["effective_open_burn_share"],
                1.0 + 1e-4,
            )

        # 7. Invalid IPCCProcessConfig & NaN/Inf guards raise ValueError
        with self.assertRaises(ValueError):
            IPCCProcessConfig(lfg_recovery_r=1.5)
        with self.assertRaises(ValueError):
            IPCCProcessConfig(ox_landfill=1.2)
        with self.assertRaises(ValueError):
            IPCCProcessConfig(food_share=0.6, yard_share=0.5)
        with self.assertRaises(ValueError):
            IPCCProcessConfig(spin_up_years=-5)

        for bad_val in (float("nan"), float("inf"), float("-inf")):
            with self.assertRaises(ValueError):
                simulate_ipcc_tier2_fod(base_waste_density_kg_km2_day=bad_val, base_state=pure_lf)
            with self.assertRaises(ValueError):
                simulate_ipcc_tier2_fod(base_waste_density_kg_km2_day=100.0, base_state=pure_lf, growth_rate=bad_val)
            with self.assertRaises(ValueError):
                simulate_ipcc_tier2_fod(
                    base_waste_density_kg_km2_day=100.0,
                    base_state={**pure_lf, "pct_open_burn": bad_val},
                )

    def test_v17_15yr_horizon_cluster_labels_and_partial_r(self) -> None:
        artifacts = json.loads((WEB_DIR / "src" / "data" / "model_artifacts.json").read_text(encoding="utf-8"))
        # 1. t=0 cumulative must be 0.0 and Yr15 must sum t=1..15 (not t=0..15)
        for vk in ("prefecture", "urban_core"):
            for sk in ("low", "mid", "high"):
                traj = artifacts["vientiane_spatial_presets"][vk]["scenario_projections"][sk]["trajectory"]
                self.assertEqual(traj[0]["cumulative_ghg_t_km2"], 0.0)
                self.assertEqual(traj[0]["cumulative_pm25_kg_km2"], 0.0)
                self.assertEqual(traj[0]["cumulative_uncollected_tons_km2"], 0.0)
                sum_1_15 = sum(pt["emission_with_legacy"] for pt in traj[1:])
                self.assertAlmostEqual(traj[15]["cumulative_ghg_t_km2"], sum_1_15, delta=0.5)

        # 2. Cluster 0 must not be mislabeled "Low Emission" when its median GHG exceeds Cluster 1
        clusters = {c["id"]: c for c in artifacts["benchmarks"]["clusters"]}
        self.assertGreater(clusters[0]["centroid"]["solid_waste_ghg_median"], clusters[1]["centroid"]["solid_waste_ghg_median"])
        self.assertNotIn("Low Emission", clusters[0]["label"])
        self.assertEqual(artifacts["benchmarks"]["empirical_critical_reference"], artifacts["benchmarks"]["tipping_point_value"])

        # 3. Area-decoupled audit includes partial correlation controlling for log1p(Area)
        ad = artifacts["scientific_hardening"]["area_decoupled_audit"]
        self.assertGreater(ad["partial_r_total_msw_ghg_given_log_area"], 0.5)
        self.assertLess(ad["partial_r_total_msw_ghg_given_log_area"], 1.0)


if __name__ == "__main__":
    unittest.main()
