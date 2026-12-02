#!/usr/bin/env python3
"""
Phase 1 - Step 00: Fetch real open datasets from World Bank and EDGAR into ds-pipeline/data/raw/.
Strictly real data only (no synthetic/mock data). Supports skipping cached files unless --force.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import pandas as pd
import requests

RAW_DIR = Path(__file__).resolve().parent.parent / "data" / "raw"
WAW_DIR = RAW_DIR / "worldbank_what_a_waste"
WB_API_DIR = RAW_DIR / "worldbank_open_data"
EDGAR_DIR = RAW_DIR / "edgar_jrc"
MANIFEST_PATH = RAW_DIR / "MANIFEST.json"

WB_FILES = {
    "worldbank_what_a_waste/wb_what_a_waste_country.csv": (
        "https://datacatalogfiles.worldbank.org/ddh-published/0039597/DR0049199/country_level_data.csv"
    ),
    "worldbank_what_a_waste/wb_what_a_waste_city.csv": (
        "https://datacatalogfiles.worldbank.org/ddh-published/0039597/DR0049200/city_level_data_0_0.csv"
    ),
    "worldbank_what_a_waste/wb_what_a_waste_country_codebook.csv": (
        "https://datacatalogfiles.worldbank.org/ddh-published/0039597/DR0049201/country_level_codebook.csv"
    ),
}

WB_INDICATORS = {
    "EN.POP.DNST": "pop_density",
    "SP.URB.GROW": "urban_pop_growth_pct",
    "SP.POP.TOTL": "pop_total",
    "AG.LND.TOTL.K2": "land_area_km2",
    "NY.GDP.PCAP.CD": "gdp_per_capita_usd",
    "SP.URB.TOTL.IN.ZS": "urban_pop_pct",
}

EDGAR_FILES = {
    "EDGAR_2025_GHG_booklet_2025.xlsx": {
        "url": "https://edgar.jrc.ec.europa.eu/booklet/EDGAR_2025_GHG_booklet_2025.xlsx",
        "extract_dir": None,
    },
    "EDGAR_AR5_GHG_1970_2024.zip": {
        "url": "https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/EDGAR/datasets/EDGAR_2025_GHG/EDGAR_AR5_GHG_1970_2024.zip",
        "extract_dir": "edgar_ar5_ghg",
    },
    "EDGAR_CH4_1970_2024.zip": {
        "url": "https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/EDGAR/datasets/EDGAR_2025_GHG/EDGAR_CH4_1970_2024.zip",
        "extract_dir": "edgar_ch4",
    },
    "EDGAR_PM2.5_1970_2024.zip": {
        "url": "https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/EDGAR/datasets/EDGAR_2025_GHG/EDGAR_PM2.5_1970_2024.zip",
        "extract_dir": "edgar_pm25",
    },
    "EDGAR_PM25_1970_2022.zip": {
        "url": "https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/EDGAR/datasets/v81_FT2022_AP_new/EDGAR_PM25_1970_2022.zip",
        "extract_dir": "edgar_pm25_v81",
    },
}


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def _manifest_rel(path: Path) -> str:
    return path.relative_to(RAW_DIR).as_posix() if RAW_DIR in path.parents else path.name


def download_file(
    session: requests.Session, url: str, dest: Path, force: bool = False
) -> dict[str, Any]:
    dest.parent.mkdir(parents=True, exist_ok=True)
    rel = _manifest_rel(dest)
    if dest.exists() and dest.stat().st_size > 0 and not force:
        print(f"[SKIP] {rel} already exists ({dest.stat().st_size:,} bytes)")
        return {
            "file": rel,
            "url": url,
            "status": "cached",
            "http_status": None,
            "size_bytes": dest.stat().st_size,
            "sha256": sha256_file(dest),
            "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        }

    print(f"[GET]  {url} -> {rel}")
    resp = session.get(url, stream=True, timeout=120)
    resp.raise_for_status()
    tmp = dest.with_suffix(dest.suffix + ".part")
    with tmp.open("wb") as f:
        for chunk in resp.iter_content(chunk_size=1024 * 128):
            if chunk:
                f.write(chunk)
    tmp.replace(dest)
    size = dest.stat().st_size
    if size == 0:
        raise RuntimeError(f"Downloaded empty file: {dest}")
    print(f"[OK]   {rel} ({size:,} bytes, HTTP {resp.status_code})")
    return {
        "file": rel,
        "url": url,
        "status": "downloaded",
        "http_status": resp.status_code,
        "size_bytes": size,
        "sha256": sha256_file(dest),
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
    }


def load_pinned_manifest_hashes(manifest_path: Path) -> dict[str, str]:
    if not manifest_path.exists():
        return {}
    payload = json.loads(manifest_path.read_text(encoding="utf-8"))
    return {
        str(entry["file"]): str(entry["sha256"])
        for entry in payload.get("files", [])
        if entry.get("file") and entry.get("sha256")
    }


def verify_against_pinned_manifest(
    entry: dict[str, Any], pinned_hashes: dict[str, str], refresh_manifest: bool = False
) -> None:
    fname = str(entry.get("file", ""))
    expected = pinned_hashes.get(fname)
    actual = str(entry.get("sha256", ""))
    if expected is None or actual == expected:
        return
    if refresh_manifest:
        print(f"[REFRESH-DIFF] {fname}: pinned {expected[:12]} -> upstream {actual[:12]}")
        return
    raise RuntimeError(
        f"SHA-256 mismatch for {fname}: got {actual}, expected pinned {expected}. "
        "Pass --refresh-manifest only to intentionally accept a new upstream file version."
    )


def extract_zip(zip_path: Path, extract_dir: Path, force: bool = False) -> list[str]:
    extract_dir.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(zip_path, "r") as zf:
        bad = zf.testzip()
        if bad is not None:
            raise RuntimeError(f"Corrupt entry {bad} in {zip_path}")
        names = zf.namelist()
        target_root = extract_dir.resolve()
        for member in names:
            resolved = (target_root / member).resolve()
            if target_root != resolved and target_root not in resolved.parents:
                raise RuntimeError(f"Blocked Zip-Slip path traversal entry '{member}' in {zip_path.name}")
        existing = [n for n in names if (extract_dir / n).exists()]
        if len(existing) == len(names) and not force:
            print(f"[SKIP] {zip_path.name} already extracted to {extract_dir.name}/ ({names})")
            return names
        zf.extractall(extract_dir)
        print(f"[UNZIP] {zip_path.name} -> {extract_dir.name}/ ({names})")
        return names


def fetch_wb_country_metadata(
    session: requests.Session, force: bool = False
) -> tuple[set[str], dict[str, Any]]:
    WB_API_DIR.mkdir(parents=True, exist_ok=True)
    meta_path = WB_API_DIR / "wb_api_countries_meta.json"
    rel = _manifest_rel(meta_path)
    url = "https://api.worldbank.org/v2/country?format=json&per_page=500"
    if meta_path.exists() and meta_path.stat().st_size > 0 and not force:
        with meta_path.open("r", encoding="utf-8") as f:
            payload = json.load(f)
        manifest_entry = {
            "file": rel,
            "url": url,
            "status": "cached",
            "http_status": None,
            "size_bytes": meta_path.stat().st_size,
            "sha256": sha256_file(meta_path),
            "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        }
    else:
        print(f"[GET]  {url} -> {rel}")
        resp = session.get(url, timeout=60)
        resp.raise_for_status()
        payload = resp.json()
        meta_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
        manifest_entry = {
            "file": rel,
            "url": url,
            "status": "downloaded",
            "http_status": resp.status_code,
            "size_bytes": meta_path.stat().st_size,
            "sha256": sha256_file(meta_path),
            "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        }

    records = payload[1] if isinstance(payload, list) and len(payload) > 1 else []
    valid_iso3 = {
        str(r["id"]).strip().upper()
        for r in records
        if r.get("region", {}).get("id") not in (None, "", "NA")
        and len(str(r.get("id", "")).strip()) == 3
    }
    print(f"[INFO] Valid non-aggregate ISO3 countries from WB metadata: {len(valid_iso3)}")
    return valid_iso3, manifest_entry


def fetch_wb_indicator(
    session: requests.Session, code: str, force: bool = False
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    WB_API_DIR.mkdir(parents=True, exist_ok=True)
    dest = WB_API_DIR / f"wb_api_{code}.json"
    rel = _manifest_rel(dest)
    base_url = (
        f"https://api.worldbank.org/v2/country/all/indicator/{code}"
        "?format=json&per_page=20000&date=2015:2024"
    )
    if dest.exists() and dest.stat().st_size > 0 and not force:
        print(f"[SKIP] {rel} already exists ({dest.stat().st_size:,} bytes)")
        all_pages = json.loads(dest.read_text(encoding="utf-8"))
        records = []
        for page_payload in all_pages:
            if isinstance(page_payload, list) and len(page_payload) > 1 and page_payload[1]:
                records.extend(page_payload[1])
        return records, {
            "file": rel,
            "url": base_url,
            "status": "cached",
            "http_status": None,
            "size_bytes": dest.stat().st_size,
            "sha256": sha256_file(dest),
            "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        }

    print(f"[GET]  WB API {code} (2015:2024)")
    all_pages: list[Any] = []
    records: list[dict[str, Any]] = []
    page = 1
    last_status = None
    while True:
        url = f"{base_url}&page={page}"
        resp = session.get(url, timeout=60)
        resp.raise_for_status()
        last_status = resp.status_code
        payload = resp.json()
        all_pages.append(payload)
        if not isinstance(payload, list) or len(payload) < 2 or not payload[1]:
            break
        records.extend(payload[1])
        total_pages = int(payload[0].get("pages", 1))
        if page >= total_pages:
            break
        page += 1

    dest.write_text(json.dumps(all_pages, ensure_ascii=False), encoding="utf-8")
    print(f"[OK]   {rel} ({len(records):,} raw records across {page} page(s))")
    return records, {
        "file": rel,
        "url": base_url,
        "status": "downloaded",
        "http_status": last_status,
        "size_bytes": dest.stat().st_size,
        "sha256": sha256_file(dest),
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
    }


def build_wb_open_data_tables(
    valid_iso3: set[str], all_records: dict[str, list[dict[str, Any]]]
) -> None:
    # Also allow any iso3c present in What a Waste country CSV (in case of territories like ABW/MAC/etc.)
    waw_country_path = WAW_DIR / "wb_what_a_waste_country.csv"
    waw_iso3: set[str] = set()
    if waw_country_path.exists():
        with waw_country_path.open("r", encoding="utf-8-sig") as f:
            reader = csv.DictReader(f)
            for row in reader:
                code = str(row.get("iso3c", "")).strip().upper()
                if len(code) == 3:
                    waw_iso3.add(code)

    allowed_iso3 = valid_iso3 | waw_iso3

    panel_rows: list[dict[str, Any]] = []
    for code, records in all_records.items():
        for rec in records:
            iso3 = str(rec.get("countryiso3code") or "").strip().upper()
            if len(iso3) != 3 or iso3 not in allowed_iso3:
                continue
            val = rec.get("value")
            year_str = rec.get("date")
            if year_str is None:
                continue
            try:
                year = int(year_str)
            except ValueError:
                continue
            country_name = str(rec.get("country", {}).get("value", "")).strip()
            panel_rows.append(
                {
                    "iso3c": iso3,
                    "country_name": country_name,
                    "indicator": code,
                    "indicator_alias": WB_INDICATORS[code],
                    "year": year,
                    "value": float(val) if val is not None else None,
                }
            )

    WB_API_DIR.mkdir(parents=True, exist_ok=True)
    panel_df = pd.DataFrame(panel_rows).sort_values(["iso3c", "indicator", "year"])
    panel_path = WB_API_DIR / "wb_open_data_panel.csv"
    panel_df.to_csv(panel_path, index=False)
    print(f"[SAVE] {panel_path.name} ({len(panel_df):,} rows, {panel_df['iso3c'].nunique()} countries)")

    # Build wide summary with 2018-aligned (priority [2018, 2017, 2019, 2016]) and latest (2020..2024)
    priority_2018 = [2018, 2017, 2019, 2016]
    latest_years = [2024, 2023, 2022, 2021, 2020]

    country_names = (
        panel_df.dropna(subset=["country_name"])
        .groupby("iso3c")["country_name"]
        .first()
        .to_dict()
    )

    non_null = panel_df.dropna(subset=["value"]).copy()
    lookup: dict[tuple[str, str, int], float] = {
        (row.iso3c, row.indicator, int(row.year)): float(row.value)
        for row in non_null.itertuples(index=False)
    }

    summary_rows: list[dict[str, Any]] = []
    for iso3 in sorted(panel_df["iso3c"].unique()):
        row_out: dict[str, Any] = {
            "iso3c": iso3,
            "wb_country_name": country_names.get(iso3, ""),
        }
        for code, alias in WB_INDICATORS.items():
            val_2018 = None
            yr_2018 = None
            for y in priority_2018:
                if (iso3, code, y) in lookup:
                    val_2018 = lookup[(iso3, code, y)]
                    yr_2018 = y
                    break
            val_latest = None
            yr_latest = None
            for y in latest_years:
                if (iso3, code, y) in lookup:
                    val_latest = lookup[(iso3, code, y)]
                    yr_latest = y
                    break
            row_out[f"{alias}_2018"] = val_2018
            row_out[f"{alias}_2018_year"] = yr_2018
            row_out[f"{alias}_latest"] = val_latest
            row_out[f"{alias}_latest_year"] = yr_latest
        summary_rows.append(row_out)

    latest_df = pd.DataFrame(summary_rows)
    latest_path = WB_API_DIR / "wb_open_data_latest.csv"
    latest_df.to_csv(latest_path, index=False)
    print(f"[SAVE] {_manifest_rel(latest_path)} ({len(latest_df)} countries, {len(latest_df.columns)} cols)")


def main() -> None:
    parser = argparse.ArgumentParser(description="Fetch real Phase 1 raw datasets.")
    parser.add_argument(
        "--force-download",
        "--force",
        dest="force_download",
        action="store_true",
        help="Re-download existing files while still verifying against pinned MANIFEST SHA-256.",
    )
    parser.add_argument(
        "--refresh-manifest",
        action="store_true",
        help="Explicitly accept upstream SHA-256 changes, print hash diffs, and update MANIFEST.json.",
    )
    args = parser.parse_args()

    RAW_DIR.mkdir(parents=True, exist_ok=True)
    WAW_DIR.mkdir(parents=True, exist_ok=True)
    WB_API_DIR.mkdir(parents=True, exist_ok=True)
    EDGAR_DIR.mkdir(parents=True, exist_ok=True)
    pinned_hashes = load_pinned_manifest_hashes(MANIFEST_PATH)
    session = requests.Session()
    session.headers.update({"User-Agent": "sic-waste-simulator/1.0 (academic-research)"})

    manifest: dict[str, Any] = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "files": [],
    }

    # 1. World Bank What a Waste 2.0
    for rel_path, url in WB_FILES.items():
        entry = download_file(session, url, RAW_DIR / rel_path, force=args.force_download)
        verify_against_pinned_manifest(entry, pinned_hashes, refresh_manifest=args.refresh_manifest)
        manifest["files"].append(entry)

    # 2. World Bank Open Data API
    valid_iso3, meta_entry = fetch_wb_country_metadata(session, force=args.force_download)
    verify_against_pinned_manifest(meta_entry, pinned_hashes, refresh_manifest=args.refresh_manifest)
    manifest["files"].append(meta_entry)

    all_records: dict[str, list[dict[str, Any]]] = {}
    for code in WB_INDICATORS:
        records, entry = fetch_wb_indicator(session, code, force=args.force_download)
        verify_against_pinned_manifest(entry, pinned_hashes, refresh_manifest=args.refresh_manifest)
        all_records[code] = records
        manifest["files"].append(entry)

    build_wb_open_data_tables(valid_iso3, all_records)

    # 3. EDGAR 2025
    for filename, cfg in EDGAR_FILES.items():
        dest = EDGAR_DIR / filename
        entry = download_file(session, cfg["url"], dest, force=args.force_download)
        verify_against_pinned_manifest(entry, pinned_hashes, refresh_manifest=args.refresh_manifest)
        if cfg["extract_dir"]:
            extracted = extract_zip(dest, EDGAR_DIR / cfg["extract_dir"], force=args.force_download)
            entry["extracted_files"] = extracted
        manifest["files"].append(entry)

    if not MANIFEST_PATH.exists() or args.refresh_manifest or set(e["file"] for e in manifest["files"]) != set(pinned_hashes):
        MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"[DONE] Manifest written to {MANIFEST_PATH}")
    else:
        print(f"[OK] Pinned manifest verified with 0 hash changes ({MANIFEST_PATH.name})")


if __name__ == "__main__":
    main()
