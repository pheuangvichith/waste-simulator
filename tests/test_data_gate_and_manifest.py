import hashlib
import importlib.util
import json
import tempfile
import unittest
import zipfile
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
RAW_DIR = ROOT / "ds-pipeline" / "data" / "raw"
PROCESSED_DIR = ROOT / "ds-pipeline" / "data" / "processed"


class TestDataGateAndManifest(unittest.TestCase):
    def test_clean_dataset_shape_and_non_null_core(self) -> None:
        df = pd.read_csv(PROCESSED_DIR / "clean_merged_dataset.csv")
        self.assertEqual(df.shape, (126, 42))
        core_cols = [
            "iso3c",
            "country_name",
            "land_area_km2",
            "waste_density_kg_km2_day",
            "solid_waste_ghg_t_km2_yr",
            "pct_open_dump",
            "pct_landfill",
            "pct_controlled",
            "collection_rate",
            "pct_open_burn",
        ]
        self.assertFalse(df[core_cols].isna().any().any())
        self.assertIn("LAO", set(df["iso3c"]))
        lao = df[df["iso3c"] == "LAO"].iloc[0]
        self.assertAlmostEqual(float(lao["solid_waste_ghg_t_km2_yr"]), 0.6388, places=3)

        # EDGAR v8.1 PM2.5 (4.C) must preserve NaN instead of silent 0.0 fill
        self.assertEqual(int(df["pm25_4c_kg_km2_yr"].notna().sum()), 78)
        for iso_nan in ("HRV", "SVK", "ZAF"):
            row_nan = df[df["iso3c"] == iso_nan].iloc[0]
            self.assertTrue(pd.isna(row_nan["pm25_4c_kg_km2_yr"]), f"{iso_nan} should stay NaN")

        artifacts = json.loads((ROOT / "web-simulator" / "src" / "data" / "model_artifacts.json").read_text(encoding="utf-8"))
        self.assertEqual(artifacts["meta"]["pm25_edgar_sample_size"], 78)
        self.assertEqual(artifacts["pm25_regression_diagnostic"]["sample_size"], 78)

    def test_4d_wastewater_excluded_from_solid_waste_target(self) -> None:
        df = pd.read_csv(PROCESSED_DIR / "clean_merged_dataset.csv")
        # 4.A+4.B+4.C normalized by land area equals solid_waste_ghg_t_km2_yr,
        # and LAO wastewater (4.D) is > 3x larger than solid waste (4.A-4.C)
        lao = df[df["iso3c"] == "LAO"].iloc[0]
        solid_tons = float(lao["ar5_solid_waste_ghg_tons_2017_2019_mean"])
        ww_tons = float(lao["ar5_wastewater_ghg_tons_2017_2019_mean"])
        self.assertGreater(ww_tons, solid_tons * 3.0)
        recomp = solid_tons / float(lao["land_area_km2"])
        self.assertAlmostEqual(recomp, float(lao["solid_waste_ghg_t_km2_yr"]), places=6)

    def test_raw_manifest_sha256_integrity(self) -> None:
        manifest = json.loads((RAW_DIR / "MANIFEST.json").read_text(encoding="utf-8"))
        entries = manifest["files"]
        self.assertGreaterEqual(len(entries), 10)
        # Tracked World Bank CSVs must exist even on clean GitHub clone
        for must_exist in [
            "worldbank_what_a_waste/wb_what_a_waste_country.csv",
            "worldbank_what_a_waste/wb_what_a_waste_city.csv",
            "worldbank_open_data/wb_open_data_latest.csv",
        ]:
            self.assertTrue((RAW_DIR / must_exist).exists(), f"Missing tracked WB file: {must_exist}")

        verified_count = 0
        for entry in entries:
            fpath = RAW_DIR / entry["file"]
            if not fpath.exists():
                continue
            self.assertEqual(fpath.stat().st_size, int(entry["size_bytes"]), f"Size mismatch: {entry['file']}")
            sha = hashlib.sha256(fpath.read_bytes()).hexdigest()
            self.assertEqual(sha, entry["sha256"], f"SHA-256 mismatch: {entry['file']}")
            verified_count += 1
        self.assertGreaterEqual(verified_count, 2)

    def test_zip_slip_blocked_in_extract_zip(self) -> None:
        fetch_path = ROOT / "ds-pipeline" / "scripts" / "00_fetch_raw_data.py"
        spec = importlib.util.spec_from_file_location("fetch_raw_data", fetch_path)
        self.assertIsNotNone(spec)
        self.assertIsNotNone(spec.loader)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)

        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_root = Path(tmpdir)
            zip_path = tmp_root / "evil.zip"
            extract_dir = tmp_root / "extract"
            with zipfile.ZipFile(zip_path, "w") as zf:
                zf.writestr("../evil_escape.txt", "blocked")

            with self.assertRaises(RuntimeError):
                mod.extract_zip(zip_path, extract_dir)
            self.assertFalse((tmp_root / "evil_escape.txt").exists())

            pinned = {"worldbank_what_a_waste/wb_what_a_waste_country.csv": "a" * 64}
            mismatch_entry = {"file": "worldbank_what_a_waste/wb_what_a_waste_country.csv", "sha256": "b" * 64}
            with self.assertRaises(RuntimeError):
                mod.verify_against_pinned_manifest(mismatch_entry, pinned, refresh_manifest=False)
            # Explicit manifest refresh succeeds with diff check
            mod.verify_against_pinned_manifest(mismatch_entry, pinned, refresh_manifest=True)


if __name__ == "__main__":
    unittest.main()
