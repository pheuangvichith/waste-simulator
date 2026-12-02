import json
import math
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT / "ds-pipeline") not in sys.path:
    sys.path.insert(0, str(ROOT / "ds-pipeline"))

from waste_model import (  # noqa: E402
    CLIMATE_PRESETS,
    VIENTIANE_SCENARIOS,
    CityProfile,
    PolicyScenario,
    TreatmentRouting,
    WasteDynamicModel,
    allocate_waste_mass,
    classify_ipcc_climate,
    compare_climate_sources_126,
    compute_box_model_pm25_increment,
    compute_dry_season_peak_box_pm25,
    compute_multi_denominator_profile,
    load_eurostat_cache,
    load_nasa_power_cache,
    parse_nasa_power_climatology,
    run_global_10_city_stress_test,
    run_oat_tornado,
    run_rank_sensitivity,
    triangulate_laos_inventories,
    validate_physics_against_126_countries,
)
from waste_model.benchmark import _build_eurostat_spinup_fn, _evaluate_126_countries  # noqa: E402
from waste_model.cli import main as cli_main  # noqa: E402
from waste_model.config import C_TO_CH4, F_CH4, FRACTION_ORDER  # noqa: E402


class TestWasteModelV2(unittest.TestCase):
    def test_per_fraction_mass_conservation_and_component_recycling(self) -> None:
        comp = {
            "food": 0.443,
            "garden": 0.167,
            "paper": 0.088,
            "wood": 0.060,
            "textiles": 0.040,
            "plastic": 0.121,
            "other_inert": 0.081,
        }
        regimes = [
            (TreatmentRouting(formal_collection_rate=0.40, informal_capture={"plastic": 0.35, "paper": 0.30}), None),
            (TreatmentRouting(formal_collection_rate=0.80, compost_share_of_collected_bio=0.4, ad_share_of_collected_bio=0.2), 50_000.0),
            (TreatmentRouting(formal_collection_rate=0.0, open_burn_share_of_uncollected=0.75), 0.0),
            (TreatmentRouting(formal_collection_rate=0.0, open_burn_share_of_uncollected=0.20, aerobic_scattered_share_of_uncollected=0.50), None),
            (TreatmentRouting(formal_collection_rate=0.90, wte_share_of_collected_residual=0.60), 10_000.0),
        ]
        total_tons = 425_955.0
        for routing, rem_cap in regimes:
            alloc = allocate_waste_mass(total_tons, comp, routing, remaining_landfill_capacity_tons=rem_cap)
            sum_all = 0.0
            for f in FRACTION_ORDER:
                f_sum = (
                    alloc.recycled[f]
                    + alloc.animal_feed[f]
                    + alloc.composted[f]
                    + alloc.anaerobic_digested[f]
                    + alloc.wte_incinerated[f]
                    + alloc.landfilled[f]
                    + alloc.open_burned[f]
                    + alloc.open_dumped[f]
                    + alloc.aerobic_scattered[f]
                )
                self.assertAlmostEqual(f_sum, alloc.generated[f], places=6)
                sum_all += f_sum
            self.assertAlmostEqual(sum_all, total_tons, places=5)

        # Pure rural aerobic scatter (MCF=0, burn=0) emits zero CH4 and zero PM2.5
        pure_scat = TreatmentRouting(
            formal_collection_rate=0.0,
            open_burn_share_of_uncollected=0.0,
            aerobic_scattered_share_of_uncollected=1.0,
        )
        alloc_scat = allocate_waste_mass(1000.0, comp, pure_scat)
        self.assertAlmostEqual(alloc_scat.total_aerobic_scattered_tons, 1000.0, places=6)
        self.assertAlmostEqual(alloc_scat.total_open_dumped_tons, 0.0, places=6)
        scat_city = CityProfile(
            preset_id="rural_scatter_test",
            name="Rural Scatter",
            spatial_scale="urban_district",
            area_km2=100.0,
            population=50_000,
            msw_tons_per_day=50.0,
            composition=comp,
            base_routing=pure_scat,
            climate=CLIMATE_PRESETS["vientiane_tropical_wet"],
        )
        out_scat = WasteDynamicModel(spin_up_years=50).simulate(
            scat_city,
            PolicyScenario(scenario_id="s_scat", label="s", target_routing=pure_scat, ramp_years=0),
            years=1,
        )
        self.assertEqual(out_scat.trajectory[0]["total_ghg_t_co2e"], 0.0)
        self.assertEqual(out_scat.trajectory[0]["pm25_loading_kg_km2_yr"], 0.0)

        # Pickers target recyclables only: food mass diverted to landfill depends on formal_collection_rate, not plastic capture
        r_no_pick = TreatmentRouting(formal_collection_rate=0.50, informal_capture={})
        r_pick = TreatmentRouting(formal_collection_rate=0.50, informal_capture={"plastic": 0.80, "paper": 0.60})
        a0 = allocate_waste_mass(1000.0, comp, r_no_pick)
        a1 = allocate_waste_mass(1000.0, comp, r_pick)
        self.assertAlmostEqual(a1.landfilled["food"], a0.landfilled["food"], places=6)
        self.assertLess(a1.landfilled["plastic"], a0.landfilled["plastic"])
        self.assertGreater(a1.residual_landfill_composition["food"], a0.residual_landfill_composition["food"])

    def test_ipcc_2019_stoichiometry_docf_of_wet_dry_and_biogenic_exclusion(self) -> None:
        # 1. Exact steady-state food pool with IPCC 2019 DOCf=0.70, k=0.40, MCF=1.0
        pure_food = {f: (1.0 if f == "food" else 0.0) for f in FRACTION_ORDER}
        routing_lf = TreatmentRouting(formal_collection_rate=1.0, open_burn_share_of_uncollected=0.0)
        city_food = CityProfile(
            preset_id="test_food",
            name="Test Food",
            spatial_scale="urban_district",
            area_km2=100.0,
            population=100_000,
            msw_tons_per_day=100.0,
            composition=pure_food,
            base_routing=routing_lf,
            climate=CLIMATE_PRESETS["vientiane_tropical_wet"],
            growth_rate=0.0,
            per_capita_growth=0.0,
            hist_growth_rate=0.0,
            landfill_mcf_key="managed_anaerobic",
            landfill_ox_key="unmanaged",
        )
        sc = PolicyScenario(scenario_id="s", label="s", target_routing=routing_lf, ramp_years=0)
        model = WasteDynamicModel(gwp_profile="AR5", spin_up_years=200)
        out = model.simulate(city_food, sc, years=1)
        expected_ch4 = (100.0 * 365.0) * 0.15 * 0.70 * 1.0 * F_CH4 * C_TO_CH4
        expected_co2e = expected_ch4 * 28.0
        self.assertAlmostEqual(out.trajectory[0]["ghg_4a_landfill_t_co2e"], expected_co2e, delta=expected_co2e * 1e-4)

        # 2. Pure wood (DOCf=0.10) releases 5x less CH4 at steady state than flat DOCf=0.50 would imply
        pure_wood = {f: (1.0 if f == "wood" else 0.0) for f in FRACTION_ORDER}
        city_wood = CityProfile(**{**city_food.__dict__, "composition": pure_wood})
        out_wood = model.simulate(city_wood, sc, years=1)
        expected_wood_co2e = (100.0 * 365.0) * 0.43 * 0.10 * 1.0 * F_CH4 * C_TO_CH4 * 28.0 * (1.0 - math.exp(-200.0 * 0.035))
        self.assertAlmostEqual(out_wood.trajectory[0]["ghg_4a_landfill_t_co2e"], expected_wood_co2e, delta=1.0)

        # 3. Pure open burning of biogenic wood yields fossil GHG only from CH4 (wet) + N2O (dry); biogenic CO2 is memo only
        routing_burn = TreatmentRouting(formal_collection_rate=0.0, open_burn_share_of_uncollected=1.0)
        city_burn_wood = CityProfile(**{**city_wood.__dict__, "base_routing": routing_burn})
        sc_burn = PolicyScenario(scenario_id="sb", label="sb", target_routing=routing_burn, ramp_years=0)
        out_bw = model.simulate(city_burn_wood, sc_burn, years=0)
        pt = out_bw.trajectory[0]
        m_yr = 100.0 * 365.0
        expected_4c = (m_yr * 0.0065) * 28.0 + (m_yr * 0.85 * 0.00015) * 265.0
        self.assertAlmostEqual(pt["ghg_4c_thermal_t_co2e"], expected_4c, delta=1.0)
        self.assertGreater(pt["memo_biogenic_co2_t"], 35_000.0)

    def test_vientiane_km32_overflow_pwmp_mcf_trap_and_scope3(self) -> None:
        model = WasteDynamicModel(gwp_profile="AR5", spin_up_years=100)
        pref = CityProfile.from_preset("vientiane_prefecture_field_2024")

        bau = model.simulate(pref, VIENTIANE_SCENARIOS["bau_km32_overflow"], years=15)
        self.assertIsNotNone(bau.first_overflow_year)
        self.assertGreaterEqual(int(bau.first_overflow_year), 5)
        self.assertLessEqual(int(bau.first_overflow_year), 7)
        self.assertGreater(bau.cumulative_overflow_tons, 1_500_000.0)

        no_lfg = model.simulate(pref, VIENTIANE_SCENARIOS["pwmp_sanitary_no_lfg_trap"], years=15)
        with_lfg = model.simulate(pref, VIENTIANE_SCENARIOS["pwmp_sanitary_with_lfg"], years=15)
        pol = model.simulate(pref, VIENTIANE_SCENARIOS["integrated_policy_action"], years=15)

        # Sanitary MCF 0.80 -> 1.00 without LFG raises cumulative GHG relative to baseline KM32!
        self.assertGreater(no_lfg.cumulative_ghg_t_co2e, bau.cumulative_ghg_t_co2e)
        self.assertLess(with_lfg.cumulative_ghg_t_co2e, no_lfg.cumulative_ghg_t_co2e)
        self.assertLess(pol.trajectory[-1]["ghg_density_t_km2_yr"], bau.trajectory[-1]["ghg_density_t_km2_yr"])
        self.assertLess(pol.trajectory[-1]["pm25_loading_kg_km2_yr"], bau.trajectory[-1]["pm25_loading_kg_km2_yr"])

        # Urban Core exports landfill CH4 to KM32 (Scope 3 > 0)
        core = CityProfile.from_preset("vientiane_urban_core_field_2024")
        core_lfg = model.simulate(core, VIENTIANE_SCENARIOS["pwmp_sanitary_with_lfg"], years=15)
        self.assertGreater(core_lfg.cumulative_scope3_ghg_t_co2e, 0.0)
        self.assertAlmostEqual(
            core_lfg.cumulative_scope1_ghg_t_co2e + core_lfg.cumulative_scope3_ghg_t_co2e,
            core_lfg.cumulative_ghg_t_co2e,
            delta=5.0,
        )
        prof = compute_multi_denominator_profile(core_lfg)
        self.assertEqual(prof["spatial_scale"], "urban_district")

    def test_climate_classification_box_model_and_stochastic(self) -> None:
        self.assertEqual(classify_ipcc_climate(26.8, 1660.0), "tropical_wet")
        self.assertEqual(classify_ipcc_climate(26.2, 100.0), "tropical_dry")
        self.assertEqual(classify_ipcc_climate(6.3, 707.0), "temperate_boreal_wet")
        self.assertEqual(classify_ipcc_climate(4.0, 300.0), "temperate_boreal_dry")

        b_vte = compute_box_model_pm25_increment(300.0, 3920.0, CLIMATE_PRESETS["vientiane_tropical_wet"].vc_harmonic_m2_s)
        b_lpb = compute_box_model_pm25_increment(300.0, 3920.0, CLIMATE_PRESETS["luang_prabang_valley"].vc_harmonic_m2_s)
        self.assertEqual(b_vte["holzworth_stagnation_risk"], "high")
        self.assertGreater(b_lpb["delta_c_ug_m3"], b_vte["delta_c_ug_m3"])

        model = WasteDynamicModel(gwp_profile="AR5", spin_up_years=100)
        pref = CityProfile.from_preset("vientiane_prefecture_field_2024")
        st = model.run_stochastic(pref, VIENTIANE_SCENARIOS["integrated_policy_action"], years=15, n_paths=100, seed=42)
        self.assertLessEqual(st["yr15_ghg_density_p05"], st["yr15_ghg_density_p50"])
        self.assertLessEqual(st["yr15_ghg_density_p50"], st["yr15_ghg_density_p95"])
        self.assertGreater(st["yr15_pm25_loading_p95"], 0.0)
        self.assertTrue(math.isfinite(st["yr15_box_delta_c_p95_ug_m3"]))

    def test_126_country_zero_fit_physics_validation(self) -> None:
        res = validate_physics_against_126_countries(
            ROOT / "ds-pipeline" / "data" / "processed" / "clean_merged_dataset.csv",
            ROOT / "ds-pipeline" / "data" / "processed" / "country_coords.json",
        )
        self.assertEqual(res["n_countries"], 126)
        self.assertGreater(res["zero_fit_pearson_r_log1p"], 0.80)
        self.assertGreater(res["zero_fit_r2_log1p"], 0.70)

    def test_dual_stock_legacy_vs_sanitary_and_zero_overflow(self) -> None:
        model = WasteDynamicModel(gwp_profile="AR5", spin_up_years=100)
        pref = CityProfile.from_preset("vientiane_prefecture_field_2024")

        no_lfg = model.simulate(pref, VIENTIANE_SCENARIOS["pwmp_sanitary_no_lfg_trap"], years=15)
        sc_san_only_lfg = PolicyScenario(
            **{
                **VIENTIANE_SCENARIOS["pwmp_sanitary_no_lfg_trap"].__dict__,
                "scenario_id": "san_only_lfg",
                "target_lfg_capture_efficiency": 0.50,
                "lfg_ramp_years": 3,
                "legacy_capping_lfg_efficiency": 0.0,
                "legacy_capping_ox_key": None,
            }
        )
        san_only = model.simulate(pref, sc_san_only_lfg, years=15)

        # Sanitary LFG reduces ONLY the new sanitary stock when legacy capping is 0
        for p_a, p_b in zip(no_lfg.trajectory, san_only.trajectory):
            self.assertAlmostEqual(
                p_a["ghg_4a_landfill_legacy_t_co2e"],
                p_b["ghg_4a_landfill_legacy_t_co2e"],
                places=1,
            )
            self.assertAlmostEqual(
                p_b["ghg_4a_landfill_legacy_t_co2e"] + p_b["ghg_4a_landfill_sanitary_t_co2e"],
                p_b["ghg_4a_landfill_t_co2e"],
                delta=0.3,
            )
        self.assertLess(
            san_only.trajectory[-1]["ghg_4a_landfill_sanitary_t_co2e"],
            no_lfg.trajectory[-1]["ghg_4a_landfill_sanitary_t_co2e"],
        )

        # Deep diversion + Phase-2 avoids KM32 capacity overflow across 15 years
        zero_ov = model.simulate(pref, VIENTIANE_SCENARIOS["integrated_zero_overflow"], years=15)
        self.assertIsNone(zero_ov.first_overflow_year)
        self.assertEqual(zero_ov.cumulative_overflow_tons, 0.0)

    def test_dry_season_peak_ef_bounds_city_json_nasa_parser_and_triangulation(self) -> None:
        model = WasteDynamicModel(gwp_profile="AR5", spin_up_years=100)
        vte_json = CityProfile.from_json(ROOT / "ds-pipeline" / "waste_model" / "cities" / "vientiane_prefecture_2024.json")
        lpb_json = CityProfile.from_json(ROOT / "ds-pipeline" / "waste_model" / "cities" / "luang_prabang_urban_2024.json")

        out_vte = model.simulate(vte_json, VIENTIANE_SCENARIOS["bau_km32_overflow"], years=15)
        out_lpb = model.simulate(lpb_json, VIENTIANE_SCENARIOS["bau_km32_overflow"], years=15)
        self.assertGreater(out_lpb.trajectory[-1]["total_ghg_t_co2e"], 0.0)

        p15 = out_vte.trajectory[-1]
        self.assertGreater(p15["pm25_box_dry_peak_delta_c_ug_m3"], p15["pm25_box_delta_c_ug_m3"])
        self.assertLess(p15["pm25_loading_ef_low_kg_km2_yr"], p15["pm25_loading_kg_km2_yr"])
        self.assertGreater(p15["pm25_loading_ef_high_kg_km2_yr"], p15["pm25_loading_kg_km2_yr"])

        dry_box = compute_dry_season_peak_box_pm25(p15["pm25_loading_kg_km2_yr"], vte_json.area_km2, vte_json.climate)
        self.assertAlmostEqual(dry_box["delta_c_ug_m3"], p15["pm25_box_dry_peak_delta_c_ug_m3"], places=4)

        mock_nasa = {
            "geometry": {"coordinates": [102.633, 17.976, 222.17]},
            "properties": {
                "parameter": {
                    "T2M": {"ANN": 25.95},
                    "PRECTOTCORR": {
                        "JAN": 0.25, "FEB": 0.47, "MAR": 1.14, "APR": 2.05,
                        "MAY": 5.43, "JUN": 5.68, "JUL": 6.55, "AUG": 7.92,
                        "SEP": 6.80, "OCT": 2.74, "NOV": 0.52, "DEC": 0.19,
                        "ANN": 3.33,
                    },
                    "WS10M": {
                        "JAN": 2.61, "FEB": 2.71, "MAR": 2.70, "APR": 2.47,
                        "MAY": 2.28, "JUN": 2.45, "JUL": 2.46, "AUG": 2.34,
                        "SEP": 2.00, "OCT": 2.16, "NOV": 2.21, "DEC": 2.47,
                        "ANN": 2.40,
                    },
                }
            },
        }
        clim = parse_nasa_power_climatology(mock_nasa, name="VTE NASA Test", lat=17.9757, lon=102.6331)
        self.assertEqual(classify_ipcc_climate(clim.mat_c, clim.map_mm), "tropical_wet")
        self.assertAlmostEqual(clim.map_mm, 1215.45, delta=0.2)
        self.assertLess(float(clim.dry_season_vc_harmonic_m2_s or 0.0), clim.vc_harmonic_m2_s)
        self.assertEqual(clim.dry_season_burn_intensity_mult, 1.8)

        tri = triangulate_laos_inventories(
            ROOT / "ds-pipeline" / "data" / "processed" / "clean_merged_dataset.csv",
            ROOT / "ds-pipeline" / "data" / "processed" / "country_coords.json",
            ROOT / "ds-pipeline" / "data" / "raw" / "climate_trace" / "climatetrace_lao_waste.json",
        )
        self.assertGreaterEqual(tri["n_dumpsite_assets"], 9)
        self.assertIsNotNone(tri["vientiane_asset_46013692"])
        self.assertGreater(tri["vientiane_asset_46013692"]["emissions_co2e_100yr_t_yr"], 5_000.0)
        self.assertGreater(tri["climatetrace_v6_national_avg_t_co2e_yr"], 100_000.0)
        self.assertGreater(tri["vientiane_field_vs_wb2015_ratio"], 1.5)

    def test_nasa_power_cache_ab_comparison_and_sensitivity(self) -> None:
        nasa_cache = ROOT / "ds-pipeline" / "data" / "raw" / "nasa_power" / "nasa_power_126_countries.json"
        cached = load_nasa_power_cache(nasa_cache)
        self.assertEqual(cached["n_countries"], 126)
        self.assertEqual(cached["countries"]["IND"]["ipcc_zone"], "tropical_dry")
        self.assertEqual(cached["countries"]["LAO"]["ipcc_zone"], "tropical_wet")

        cmp126 = compare_climate_sources_126(
            ROOT / "ds-pipeline" / "data" / "processed" / "clean_merged_dataset.csv",
            ROOT / "ds-pipeline" / "data" / "processed" / "country_coords.json",
            nasa_cache,
        )
        self.assertEqual(cmp126["n_countries"], 126)
        self.assertGreater(cmp126["n_zone_reclassified"], 0)
        for key in ("latitude_proxy", "nasa_power_merra2"):
            blk = cmp126[key]
            self.assertIn("by_ipcc_climate_zone", blk)
            self.assertIn("by_income_tier", blk)
            self.assertEqual(len(blk["top_5_overpredicted"]), 5)
            self.assertEqual(len(blk["top_5_underpredicted"]), 5)
            self.assertGreater(blk["zero_fit_r2_log1p"], 0.78)
            self.assertGreater(blk["zero_fit_pearson_r_log1p"], 0.89)
        self.assertGreater(cmp126["nasa_power_merra2"]["zero_fit_r2_log1p"], cmp126["latitude_proxy"]["zero_fit_r2_log1p"])

        model = WasteDynamicModel(gwp_profile="AR5", spin_up_years=100)
        pref = CityProfile.from_preset("vientiane_prefecture_field_2024")
        sc = VIENTIANE_SCENARIOS["integrated_policy_action"]

        oat = run_oat_tornado(model, pref, sc, years=15, delta_frac=0.20)
        ghg_swings = [r["abs_swing"] for r in oat["ghg_tornado"]]
        pm_swings = [r["abs_swing"] for r in oat["pm25_dry_peak_tornado"]]
        self.assertEqual(ghg_swings, sorted(ghg_swings, reverse=True))
        self.assertEqual(pm_swings, sorted(pm_swings, reverse=True))
        self.assertEqual(oat["pm25_dry_peak_tornado"][0]["parameter"], "pm25_emission_factor")
        self.assertEqual(
            {r["parameter"] for r in oat["pm25_dry_peak_tornado"][:3]},
            {"pm25_emission_factor", "msw_growth_rate", "open_burn_share"},
        )
        oat_bau = run_oat_tornado(model, pref, VIENTIANE_SCENARIOS["bau_km32_overflow"], years=15, delta_frac=0.20)
        self.assertEqual(
            {r["parameter"] for r in oat_bau["pm25_dry_peak_tornado"][:2]},
            {"pm25_emission_factor", "open_burn_share"},
        )
        ghg_map = {r["parameter"]: r["abs_swing"] for r in oat["ghg_tornado"]}
        self.assertGreater(ghg_map["doc_f"], 0.0)
        self.assertGreater(ghg_map["msw_growth_rate"], 0.0)

        rank_s = run_rank_sensitivity(model, pref, sc, years=15, n_paths=120, seed=42)
        for grp in ("yr15_ghg_density_drivers", "yr15_pm25_dry_peak_drivers", "cumulative_overflow_drivers"):
            for row in rank_s[grp]:
                self.assertTrue(math.isfinite(row["prcc"]))
                self.assertGreaterEqual(row["prcc"], -1.0)
                self.assertLessEqual(row["prcc"], 1.0)
        pm_prcc = {r["driver"]: r["prcc"] for r in rank_s["yr15_pm25_dry_peak_drivers"]}
        self.assertGreater(pm_prcc["ef_pm25_mult"], 0.35)
        self.assertGreater(pm_prcc["open_burn_mult"], 0.35)

        with tempfile.TemporaryDirectory() as tmpd:
            out_json = Path(tmpd) / "v2_report.json"
            rc = cli_main(
                [
                    "--scenario",
                    "integrated_policy_action",
                    "--sensitivity",
                    "--validate-126",
                    "--export-json",
                    str(out_json),
                ]
            )
            self.assertEqual(rc, 0)
            rep = json.loads(out_json.read_text(encoding="utf-8"))
            self.assertEqual(rep["model_version"], "2.0-rc1")
            self.assertIn("integrated_policy_action", rep["scenarios"])
            self.assertIn("sensitivity_oat_tornado", rep["scenarios"]["integrated_policy_action"])
            self.assertEqual(rep["validation_126"]["climate_source"], "nasa_power_merra2")

    def test_global_10_city_stress_test(self) -> None:
        wb_csv = ROOT / "ds-pipeline" / "data" / "raw" / "worldbank_what_a_waste" / "wb_what_a_waste_city.csv"
        nasa_10 = ROOT / "ds-pipeline" / "data" / "raw" / "nasa_power" / "nasa_power_10_global_cities.json"
        cached = load_nasa_power_cache(nasa_10)
        self.assertEqual(cached["n_countries"], 10)

        res = run_global_10_city_stress_test(wb_csv, nasa_10_cache=nasa_10, years=15, gwp_profile="AR5")
        self.assertEqual(res["n_cities"], 10)
        self.assertTrue(res["all_invariants_passed"], msg=f"Failed invariants: {[c for c in res['cities'] if not c['invariants_ok']]}")
        self.assertEqual(
            set(res["ipcc_zones_covered"]),
            {"temperate_boreal_dry", "temperate_boreal_wet", "tropical_dry", "tropical_wet"},
        )
        self.assertEqual(set(res["income_tiers_covered"]), {"LIC", "LMC", "UMC", "HIC"})

        by_id = {c["city_id"]: c for c in res["cities"]}
        self.assertLess(by_id["stockholm"]["bau_yr15_pm25_kg_km2_yr"], by_id["dhaka"]["bau_yr15_pm25_kg_km2_yr"])
        self.assertLess(by_id["stockholm"]["bau_t_co2e_per_t_msw"], by_id["dhaka"]["bau_t_co2e_per_t_msw"])
        self.assertGreater(by_id["dhaka"]["bau_yr15_pm25_kg_km2_yr"], by_id["toronto"]["bau_yr15_pm25_kg_km2_yr"])
        self.assertGreater(by_id["nairobi"]["bau_yr15_pm25_kg_km2_yr"], by_id["santiago"]["bau_yr15_pm25_kg_km2_yr"])

    def test_eurostat_preban_spinup_and_qc_flags(self) -> None:
        es_path = ROOT / "ds-pipeline" / "data" / "raw" / "eurostat" / "eurostat_eu_landfill_history.json"
        nasa_path = ROOT / "ds-pipeline" / "data" / "raw" / "nasa_power" / "nasa_power_126_countries.json"
        clean_csv = ROOT / "ds-pipeline" / "data" / "processed" / "clean_merged_dataset.csv"
        coords_json = ROOT / "ds-pipeline" / "data" / "processed" / "country_coords.json"

        es = load_eurostat_cache(es_path)
        self.assertGreaterEqual(es["n_countries"], 20)
        self.assertGreater(es["countries"]["SWE"]["1995"], 0.25)
        self.assertLess(es["countries"]["SWE"]["2024"], 0.05)

        # Verify historical_routing_fn increases Yr0 CH4 relative to static 1% landfill spin-up
        comp = {
            "food": 0.376, "garden": 0.05, "wood": 0.05, "paper": 0.248,
            "textiles": 0.04, "plastic": 0.102, "other_inert": 0.134,
        }
        r_modern = TreatmentRouting(
            formal_collection_rate=1.0,
            informal_capture={"plastic": 0.45, "paper": 0.45, "other_inert": 0.45, "textiles": 0.20},
            compost_share_of_collected_bio=0.35,
            wte_share_of_collected_residual=0.985,
            open_burn_share_of_uncollected=0.0,
        )
        swe_city = CityProfile(
            preset_id="swe_test",
            name="Sweden Test",
            spatial_scale="national_benchmark",
            area_km2=407_310.6,
            population=10_285_453,
            msw_tons_per_day=4_618_168.0 / 365.0,
            composition=comp,
            base_routing=r_modern,
            climate=CLIMATE_PRESETS["moscow_boreal_wet"],
            landfill_mcf_key="managed_anaerobic",
            landfill_ox_key="managed_covered",
            base_lfg_capture_efficiency=0.40,
        )
        model = WasteDynamicModel(gwp_profile="AR5", spin_up_years=100)
        sc = PolicyScenario(scenario_id="s", label="s", target_routing=r_modern, ramp_years=1)
        out_static = model.simulate(swe_city, sc, years=0)
        hist_fn = _build_eurostat_spinup_fn(r_modern, comp, es["countries"]["SWE"], base_year=2024)
        out_hist = model.simulate(swe_city, sc, years=0, historical_routing_fn=hist_fn)
        self.assertGreater(
            out_hist.trajectory[0]["ghg_4a_landfill_t_co2e"],
            out_static.trajectory[0]["ghg_4a_landfill_t_co2e"],
        )

        # Full 126 validation with NASA POWER + Eurostat + objective QC flags
        sum_no_es, rows_no_es = _evaluate_126_countries(clean_csv, coords_json, nasa_power_cache=nasa_path, eurostat_cache=None)
        res = validate_physics_against_126_countries(clean_csv, coords_json, nasa_power_cache=nasa_path, eurostat_cache=es_path)
        self.assertGreaterEqual(res["eurostat_history_applied_n"], 25)
        self.assertGreater(res["zero_fit_r2_log1p"], sum_no_es["zero_fit_r2_log1p"])

        flagged_isos = {x["iso3"] for x in res["data_quality_flags"]}
        self.assertIn("KWT", flagged_isos)
        self.assertIn("MAC", flagged_isos)
        qc = res["qc_clean_subset"]
        self.assertEqual(qc["n_countries"] + len(flagged_isos), 126)
        self.assertGreater(qc["zero_fit_r2_log1p"], 0.81)
        self.assertGreater(qc["zero_fit_pearson_r_log1p"], 0.90)

        mc_text = (ROOT / "ds-pipeline" / "waste_model" / "MODEL_CARD_V2.md").read_text(encoding="utf-8")
        self.assertNotIn(Path.home().name, mc_text)
        self.assertNotIn("/home/", mc_text)
        self.assertNotIn("/Users/", mc_text)

    def test_15yr_cumulative_counts_15_not_16_intervals(self) -> None:
        comp = {f: (1.0 if f == "wood" else 0.0) for f in FRACTION_ORDER}
        routing = TreatmentRouting(formal_collection_rate=0.0, open_burn_share_of_uncollected=1.0)
        city = CityProfile(
            preset_id="const_burn_test",
            name="Const Burn",
            spatial_scale="urban_district",
            area_km2=100.0,
            population=50_000,
            msw_tons_per_day=100.0,
            composition=comp,
            base_routing=routing,
            climate=CLIMATE_PRESETS["vientiane_tropical_wet"],
            growth_rate=0.0,
            per_capita_growth=0.0,
            hist_growth_rate=0.0,
            landfill_remaining_capacity_tons=100_000.0,
        )
        sc = PolicyScenario(scenario_id="const", label="Const", target_routing=routing, ramp_years=0)
        out = WasteDynamicModel(gwp_profile="AR5", spin_up_years=50).simulate(city, sc, years=15)
        self.assertEqual(len(out.trajectory), 16)
        self.assertEqual(out.trajectory[0]["cumulative_ghg_t_co2e"], 0.0)
        self.assertEqual(out.trajectory[0]["remaining_capacity_tons"], 100_000.0)
        annual_const = out.trajectory[0]["total_ghg_t_co2e"]
        self.assertGreater(annual_const, 0.0)
        # Strictly 15 intervals (t=1..15), NOT 16 intervals (t=0..15)
        self.assertAlmostEqual(out.cumulative_ghg_t_co2e, 15.0 * annual_const, delta=2.0)

    def test_true_harmonic_mean_vc_and_screening_tier(self) -> None:
        # Monthly winds vary strongly (1.0 vs 4.0 m/s): true harmonic mean < arithmetic mean
        winds = {
            "JAN": 1.0, "FEB": 1.0, "MAR": 1.0, "APR": 1.0, "MAY": 1.0, "JUN": 1.0,
            "JUL": 4.0, "AUG": 4.0, "SEP": 4.0, "OCT": 4.0, "NOV": 4.0, "DEC": 4.0,
            "ANN": 2.5,
        }
        precip = {
            "JAN": 0.1, "FEB": 0.2, "MAR": 0.3, "APR": 2.0, "MAY": 5.0, "JUN": 6.0,
            "JUL": 7.0, "AUG": 8.0, "SEP": 6.0, "OCT": 3.0, "NOV": 1.0, "DEC": 0.5,
            "ANN": 3.26,
        }
        payload = {
            "geometry": {"coordinates": [102.6, 18.0, 170.0]},
            "properties": {"parameter": {"T2M": {"ANN": 26.0}, "PRECTOTCORR": precip, "WS10M": winds}},
        }
        clim = parse_nasa_power_climatology(payload, name="HarmonicTest", lat=18.0, lon=102.6, mixing_height_m=720.0)
        # Harmonic mean of 1.0 (x6) and 4.0 (x6) = 12 / (6/720 + 6/2880) = 1152.0 (strictly < arithmetic 2.5*720 = 1800.0)
        self.assertAlmostEqual(clim.vc_harmonic_m2_s, 1152.0, delta=0.2)
        self.assertLess(clim.vc_harmonic_m2_s, 2.5 * 720.0)
        self.assertEqual(len(clim.monthly_ws10m_ms or ()), 12)
        box = compute_box_model_pm25_increment(200.0, 3920.0, clim.vc_harmonic_m2_s)
        self.assertEqual(box["dispersion_tier"], "screening_level_box_model")


if __name__ == "__main__":
    unittest.main()
