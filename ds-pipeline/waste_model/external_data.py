"""External live dataset adapters (NASA POWER MERRA-2 climatology + Climate TRACE v6 waste API)."""

from __future__ import annotations

import hashlib
import json
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .climate import ClimateProfile

_MONTHS: tuple[str, ...] = (
    "JAN", "FEB", "MAR", "APR", "MAY", "JUN",
    "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
)
_SOLID_WASTE_SUBSECTORS: tuple[str, ...] = (
    "solid-waste-disposal",
    "biological-treatment-of-solid-waste-and-biogenic",
    "incineration-and-open-burning-of-waste",
)


def _fetch_json(url: str, timeout_s: float = 15.0) -> Any:
    req = urllib.request.Request(url, headers={"User-Agent": "waste-simulator-v2/1.0"})
    with urllib.request.urlopen(req, timeout=timeout_s) as resp:
        return json.loads(resp.read().decode("utf-8"))


def parse_nasa_power_climatology(
    payload: dict[str, Any],
    name: str,
    lat: float,
    lon: float,
    mixing_height_m: float = 720.0,
    dry_mixing_height_m: float = 420.0,
) -> ClimateProfile:
    """
    Parse NASA POWER temporal/climatology/point JSON into a ClimateProfile.
    Computes annual Ventilation Coefficient and 3-driest-month dry-season VC/burn seasonality.
    """
    params = payload["properties"]["parameter"]
    t2m = params["T2M"]
    precip = params["PRECTOTCORR"]
    ws10m = params["WS10M"]

    mat_c = float(t2m["ANN"])
    ann_precip_mm_day = float(precip["ANN"])
    map_mm = ann_precip_mm_day * 365.0
    wind_ann = float(ws10m["ANN"])
    coords = payload.get("geometry", {}).get("coordinates", [lon, lat, 150.0])
    elev_m = float(coords[2]) if len(coords) >= 3 else 150.0

    monthly_p = tuple(float(precip[m]) for m in _MONTHS)
    driest_3 = sorted(_MONTHS, key=lambda m: float(precip[m]))[:3]
    ws_dry = sum(float(ws10m[m]) for m in driest_3) / 3.0
    dry_p_mean = sum(float(precip[m]) for m in driest_3) / 3.0

    vc_ann = max(wind_ann * mixing_height_m, 100.0)
    vc_dry = max(ws_dry * dry_mixing_height_m, 80.0)

    seasonality_ratio = dry_p_mean / max(ann_precip_mm_day, 1e-6)
    if seasonality_ratio < 0.25:
        burn_mult = 1.8
    elif seasonality_ratio < 0.55:
        burn_mult = 1.2
    else:
        burn_mult = 1.0

    return ClimateProfile(
        name=name,
        mat_c=round(mat_c, 2),
        map_mm=round(map_mm, 1),
        elevation_m=round(elev_m, 1),
        wind_speed_ms=round(wind_ann, 2),
        mixing_height_m=round(mixing_height_m, 1),
        vc_harmonic_m2_s=round(vc_ann, 1),
        source=f"NASA POWER MERRA-2 Climatology (lat={lat:.4f}, lon={lon:.4f})",
        dry_season_vc_harmonic_m2_s=round(vc_dry, 1),
        dry_season_burn_intensity_mult=burn_mult,
        monthly_precip_mm_day=monthly_p,
    )


def fetch_nasa_power_climate(
    lat: float,
    lon: float,
    name: str | None = None,
    timeout_s: float = 15.0,
) -> ClimateProfile:
    """Fetch live MERRA-2 30-yr climatological normals (T2M, PRECTOTCORR, WS10M) from NASA POWER."""
    query = urllib.parse.urlencode(
        {
            "parameters": "T2M,PRECTOTCORR,WS10M",
            "community": "RE",
            "longitude": f"{lon:.4f}",
            "latitude": f"{lat:.4f}",
            "format": "JSON",
        }
    )
    url = f"https://power.larc.nasa.gov/api/temporal/climatology/point?{query}"
    payload = _fetch_json(url, timeout_s=timeout_s)
    label = name or f"NASA POWER Site ({lat:.3f}, {lon:.3f})"
    return parse_nasa_power_climatology(payload, name=label, lat=lat, lon=lon)


def fetch_climatetrace_country_waste(
    country: str = "LAO",
    since: int = 2021,
    to: int = 2024,
    timeout_s: float = 15.0,
) -> dict[str, Any]:
    """Fetch live Climate TRACE v6 dumpsite assets and waste subsector emissions for a country."""
    if to < since:
        raise ValueError(f"Invalid year span: since={since}, to={to}")
    n_years = to - since + 1

    assets_url = (
        f"https://api.climatetrace.org/v6/assets?"
        f"{urllib.parse.urlencode({'countries': country, 'subsectors': 'solid-waste-disposal', 'limit': 100})}"
    )
    assets_resp = _fetch_json(assets_url, timeout_s=timeout_s)
    # Drop Thumbnail URLs containing third-party map tile access_token query strings
    assets_list = [
        {k: v for k, v in a.items() if k != "Thumbnail"}
        for a in assets_resp.get("assets", [])
    ]

    subsector_totals: dict[str, dict[str, float]] = {}
    for sub in _SOLID_WASTE_SUBSECTORS:
        q = urllib.parse.urlencode({"countries": country, "since": since, "to": to, "subsectors": sub})
        rows = _fetch_json(f"https://api.climatetrace.org/v6/country/emissions?{q}", timeout_s=timeout_s)
        em = rows[0].get("emissions", {}) if rows else {}
        co2e_period = float(em.get("co2e_100yr", 0.0) or 0.0)
        ch4_period = float(em.get("ch4", 0.0) or 0.0)
        n2o_period = float(em.get("n2o", 0.0) or 0.0)
        co2_period = float(em.get("co2", 0.0) or 0.0)
        subsector_totals[sub] = {
            "period_co2e_100yr_t": round(co2e_period, 3),
            "annual_avg_co2e_100yr_t": round(co2e_period / n_years, 3),
            "annual_avg_ch4_t": round(ch4_period / n_years, 3),
            "annual_avg_n2o_t": round(n2o_period / n_years, 3),
            "annual_avg_co2_t": round(co2_period / n_years, 3),
        }

    # Also pull single-year latest snapshot (year=to)
    q_latest = urllib.parse.urlencode(
        {"countries": country, "since": to, "to": to, "subsectors": ",".join(_SOLID_WASTE_SUBSECTORS)}
    )
    latest_rows = _fetch_json(f"https://api.climatetrace.org/v6/country/emissions?{q_latest}", timeout_s=timeout_s)
    latest_em = latest_rows[0].get("emissions", {}) if latest_rows else {}

    annual_total_co2e = sum(v["annual_avg_co2e_100yr_t"] for v in subsector_totals.values())
    return {
        "country": country,
        "since": since,
        "to": to,
        "fetched_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": "https://api.climatetrace.org/v6",
        "annual_avg_total_co2e_100yr_t": round(annual_total_co2e, 3),
        "latest_year_total_co2e_100yr_t": round(float(latest_em.get("co2e_100yr", 0.0) or 0.0), 3),
        "subsectors": subsector_totals,
        "n_dumpsite_assets": len(assets_list),
        "dumpsite_assets": assets_list,
    }


def save_climatetrace_snapshot(data: dict[str, Any], out_path: Path | str) -> str:
    """Persist Climate TRACE snapshot JSON with deterministic payload SHA-256."""
    path = Path(out_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    clean_payload = {k: v for k, v in data.items() if k != "payload_sha256"}
    canonical = json.dumps(clean_payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    digest = hashlib.sha256(canonical).hexdigest()
    to_write = dict(clean_payload)
    to_write["payload_sha256"] = digest
    path.write_text(json.dumps(to_write, indent=2) + "\n", encoding="utf-8")
    return digest


def load_climatetrace_snapshot(path: Path | str) -> dict[str, Any]:
    """Load cached Climate TRACE JSON snapshot and verify payload_sha256 if present."""
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    if "payload_sha256" in data:
        clean_payload = {k: v for k, v in data.items() if k != "payload_sha256"}
        canonical = json.dumps(clean_payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
        expected = hashlib.sha256(canonical).hexdigest()
        if data["payload_sha256"] != expected:
            raise ValueError(f"Checksum mismatch in {Path(path).name}: {data['payload_sha256']} != {expected}")
    return data
