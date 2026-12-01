import json
import math
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT / "ds-pipeline") not in sys.path:
    sys.path.insert(0, str(ROOT / "ds-pipeline"))

from engine.geo_waste_engine import CLIMATE_PROFILES, GeoWasteEngine, compute_monthly_seasonal_weights


class TestGeoClimateEngine(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.engine = GeoWasteEngine.from_workspace(ROOT)
        cls.geo_presets = json.loads((ROOT / "web-simulator" / "src" / "data" / "geo_engine_presets.json").read_text(encoding="utf-8"))

    def test_vientiane_exact_parity_both_views(self) -> None:
        for view_key, pid in [("prefecture", "laos_vientiane_prefecture"), ("urban_core", "laos_vientiane_urban_core")]:
            loc = self.engine.from_preset(pid)
            ref = self.engine.artifacts["vientiane_spatial_presets"][view_key]["scenario_projections"]
            for skey in ["low", "mid", "high"]:
                sc = self.engine.artifacts["scenarios_presets"][skey]
                res = self.engine.simulate(
                    loc, target_state=sc, growth_rate=sc["growth_rate"], per_capita_growth=sc["per_capita_growth"], ramp_years=5, years=15
                )
                for p_new, p_ref in zip(res.trajectory, ref[skey]["trajectory"]):
                    for f in ["emission", "emission_with_legacy", "pm25_kg_km2_yr", "legacy_stock_tons_km2"]:
                        self.assertLessEqual(abs(p_new[f] - p_ref[f]), 0.005)

    def test_zero_growth_steady_state_all_climates(self) -> None:
        vte = self.engine.from_preset("laos_vientiane_prefecture")
        for zid in CLIMATE_PROFILES:
            loc = self.engine.from_custom(
                name=f"steady_{zid}",
                latitude=vte.latitude,
                area_km2=vte.area_km2,
                population=vte.population,
                msw_kg_per_capita_day=vte.msw_kg_per_capita_day,
                base_state=vte.base_state,
                climate_zone=zid,
                organic_share=vte.organic_share,
                paper_share=vte.paper_share,
                base_waste_density_override=vte.base_waste_density_kg_km2_day,
            )
            res = self.engine.simulate(loc, target_state=loc.base_state, growth_rate=0.0, per_capita_growth=0.0, hist_growth_rate=0.0, years=15)
            self.assertLessEqual(abs(res.trajectory[-1]["legacy_decay_index"] - 1.0), 0.01)

    def test_zero_disposal_countries_no_blowup_or_cliff(self) -> None:
        for iso in ["VNM", "KHM", "PHL"]:
            loc = self.engine.from_country(iso)
            sim = self.engine.simulate(loc, target_state={"pct_landfill": 0.30}, ramp_years=5, years=15)
            self.assertEqual(sim.trajectory[0]["emission_with_legacy"], sim.trajectory[0]["emission_lfg_adjusted"])
            self.assertLess(sim.trajectory[-1]["emission_with_legacy"], 1000.0)

        # Tiny non-zero disposal_base (< 0.05, e.g. DEU) must not blow up when landfill ramps up
        deu_sim = self.engine.simulate(self.engine.from_country("DEU"), target_state={"pct_landfill": 0.30}, ramp_years=5, years=15)
        self.assertEqual(deu_sim.trajectory[0]["emission_with_legacy"], deu_sim.trajectory[0]["emission_lfg_adjusted"])
        self.assertLess(deu_sim.trajectory[-1]["emission_with_legacy"], 2.0 * deu_sim.trajectory[-1]["emission_lfg_adjusted"])

        comp_cust = self.engine.from_custom("comp_cap", 18.0, 100.0, 1000, 0.5, {"collection_rate": 0.5}, organic_share=0.80, paper_share=0.50)
        self.assertLessEqual(comp_cust.organic_share + comp_cust.paper_share, 1.0 + 1e-9)

    def test_bangkok_hanoi_city_adapters_and_126_smoke(self) -> None:
        bkk = self.engine.from_preset("asean_bangkok")
        han = self.engine.from_preset("asean_hanoi")
        self.assertGreaterEqual(bkk.base_state["collection_rate"], 0.99)
        self.assertEqual(bkk.base_state["pct_open_dump"], 0.0)
        self.assertGreaterEqual(han.base_state["collection_rate"], 0.90)

        for pid, pdata in self.geo_presets["city_presets"].items():
            self.assertLessEqual(pdata["policy_action"]["year15"]["emission_lfg_adjusted"], pdata["bau"]["year15"]["emission_lfg_adjusted"], pid)

        for iso in self.engine.df_clean["iso3c"].astype(str):
            sim = self.engine.simulate(self.engine.from_country(iso), years=15)
            for v in sim.trajectory[-1].values():
                self.assertTrue(math.isfinite(float(v)))

    def test_input_guards(self) -> None:
        with self.assertRaises(ValueError):
            self.engine.from_custom("bad", 18.0, 0.0, 1000, 0.5, {"collection_rate": 0.5})
        with self.assertRaises(ValueError):
            self.engine.from_custom("bad_zone", 18.0, 100.0, 1000, 0.5, {"collection_rate": 0.5}, climate_zone="mars")
        with self.assertRaises(ValueError):
            self.engine.from_custom("nan_area", 18.0, float("nan"), 1000, 0.5, {"collection_rate": 0.5})
        with self.assertRaises(ValueError):
            self.engine.from_custom("inf_area", 18.0, float("inf"), 1000, 0.5, {"collection_rate": 0.5})
        with self.assertRaises(ValueError):
            self.engine.from_custom("nan_lat", float("nan"), 100.0, 1000, 0.5, {"collection_rate": 0.5})
        with self.assertRaises(ValueError):
            self.engine.from_custom("bad_lat", 95.0, 100.0, 1000, 0.5, {"collection_rate": 0.5})
        with self.assertRaises(ValueError):
            self.engine.from_custom("bad_lon", 18.0, 100.0, 1000, 0.5, {"collection_rate": 0.5}, longitude=-200.0)
        with self.assertRaises(ValueError):
            self.engine.from_custom("nan_state", 18.0, 100.0, 1000, 0.5, {"pct_open_dump": float("nan")})
        with self.assertRaises(ValueError):
            self.engine.from_custom("bool_pop", 18.0, 100.0, True, 0.5, {"collection_rate": 0.5})
        with self.assertRaises(ValueError):
            self.engine.from_custom("float_pop", 18.0, 100.0, 10.5, 0.5, {"collection_rate": 0.5})
        with self.assertRaises(ValueError):
            self.engine.from_custom("neg_pop", 18.0, 100.0, -5, 0.5, {"collection_rate": 0.5})

        vte = self.engine.from_preset("laos_vientiane_prefecture")
        with self.assertRaises(ValueError):
            self.engine.simulate(vte, target_state={"pct_landfill": float("inf")})
        with self.assertRaises(ValueError):
            self.engine.simulate(vte, growth_rate=float("nan"))
        with self.assertRaises(ValueError):
            self.engine.simulate(vte, years=True)
        with self.assertRaises(ValueError):
            self.engine.simulate(vte, years=3.7)
        with self.assertRaises(ValueError):
            self.engine.simulate(vte, ramp_years=True)

    def test_hemisphere_flip_and_boreal_snow_seasonality(self) -> None:
        trop_nh = compute_monthly_seasonal_weights(CLIMATE_PROFILES["tropical_wet"], 18.0)
        trop_sh = compute_monthly_seasonal_weights(CLIMATE_PROFILES["tropical_wet"], -18.0)
        self.assertEqual(len(trop_nh), 12)
        self.assertEqual(len(trop_sh), 12)
        self.assertEqual(trop_nh.index(max(trop_nh)) + 1, 3)
        self.assertEqual(trop_sh.index(max(trop_sh)) + 1, 9)
        self.assertEqual(trop_sh, trop_nh[6:] + trop_nh[:6])
        self.assertAlmostEqual(sum(trop_nh) / 12.0, 1.0, places=5)
        self.assertAlmostEqual(sum(trop_sh) / 12.0, 1.0, places=5)

        boreal = compute_monthly_seasonal_weights(CLIMATE_PROFILES["boreal_subarctic"], 60.0)
        self.assertEqual(len(boreal), 12)
        self.assertAlmostEqual(sum(boreal) / 12.0, 1.0, places=4)
        self.assertLess(min(boreal), 0.25)
        self.assertGreater(max(boreal), 1.7)

    def test_offline_fallback_without_wb_api_meta(self) -> None:
        tracked_raw_files = [
            "MANIFEST.json",
            "worldbank_open_data/wb_open_data_latest.csv",
            "worldbank_what_a_waste/wb_what_a_waste_city.csv",
            "worldbank_what_a_waste/wb_what_a_waste_country.csv",
        ]
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_root = Path(tmpdir)
            (tmp_root / "web-simulator").symlink_to(ROOT / "web-simulator", target_is_directory=True)
            data_dir = tmp_root / "ds-pipeline" / "data"
            raw_dir = data_dir / "raw"
            raw_dir.mkdir(parents=True, exist_ok=True)
            (data_dir / "processed").symlink_to(ROOT / "ds-pipeline" / "data" / "processed", target_is_directory=True)
            for rel_path in tracked_raw_files:
                dst = raw_dir / rel_path
                dst.parent.mkdir(parents=True, exist_ok=True)
                dst.symlink_to(ROOT / "ds-pipeline" / "data" / "raw" / rel_path)

            self.assertFalse((raw_dir / "worldbank_open_data" / "wb_api_countries_meta.json").exists())
            offline_engine = GeoWasteEngine.from_workspace(tmp_root)
            self.assertEqual(offline_engine.from_country("LAO"), self.engine.from_country("LAO"))
            self.assertEqual(
                offline_engine.from_preset("laos_vientiane_prefecture"),
                self.engine.from_preset("laos_vientiane_prefecture"),
            )


if __name__ == "__main__":
    unittest.main()
