"""External live dataset adapters (NASA POWER MERRA-2 climatology + Climate TRACE v6 waste API)."""

from __future__ import annotations

import hashlib
import json
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .climate import ClimateProfile, classify_ipcc_climate

_MONTHS: tuple[str, ...] = (
    "JAN", "FEB", "MAR", "APR", "MAY", "JUN",
    "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
)
_SOLID_WASTE_SUBSECTORS: tuple[str, ...] = (
    "solid-waste-disposal",
    "biological-treatment-of-solid-waste-and-biogenic",
    "incineration-and-open-burning-of-waste",
)

EUROSTAT_ISO3_TO_GEO: dict[str, str] = {
    "AUT": "AT", "BEL": "BE", "BGR": "BG", "CHE": "CH", "CYP": "CY", "CZE": "CZ",
    "DEU": "DE", "DNK": "DK", "ESP": "ES", "EST": "EE", "FIN": "FI", "FRA": "FR",
    "GRC": "EL", "HRV": "HR", "HUN": "HU", "IRL": "IE", "ISL": "IS", "ITA": "IT",
    "LTU": "LT", "LUX": "LU", "LVA": "LV", "MLT": "MT", "NLD": "NL", "NOR": "NO",
    "POL": "PL", "PRT": "PT", "ROU": "RO", "SVK": "SK", "SVN": "SI", "SWE": "SE",
}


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
    monthly_ws = tuple(float(ws10m[m]) for m in _MONTHS)
    driest_3 = sorted(_MONTHS, key=lambda m: float(precip[m]))[:3]
    dry_p_mean = sum(float(precip[m]) for m in driest_3) / 3.0

    # True harmonic mean of monthly Ventilation Coefficients VC_m = u_m * H
    vc_ann = len(_MONTHS) / sum(
        1.0 / max(float(ws10m[m]) * mixing_height_m, 100.0) for m in _MONTHS
    )
    vc_dry = len(driest_3) / sum(
        1.0 / max(float(ws10m[m]) * dry_mixing_height_m, 80.0) for m in driest_3
    )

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
        monthly_ws10m_ms=monthly_ws,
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


def fetch_nasa_power_batch(
    coords_by_iso: dict[str, tuple[float, float]],
    max_workers: int = 8,
    retries: int = 2,
    timeout_s: float = 15.0,
) -> dict[str, Any]:
    """Concurrently fetch live NASA POWER MERRA-2 climatology normals across multiple ISO3 coordinates."""

    def _fetch_one(item: tuple[str, tuple[float, float]]) -> tuple[str, dict[str, Any]]:
        iso, (lat, lon) = item
        last_err: Exception | None = None
        for attempt in range(retries + 1):
            try:
                clim = fetch_nasa_power_climate(float(lat), float(lon), name=iso, timeout_s=timeout_s)
                entry = {
                    "lat": round(float(lat), 4),
                    "lon": round(float(lon), 4),
                    "mat_c": clim.mat_c,
                    "map_mm": clim.map_mm,
                    "elevation_m": clim.elevation_m,
                    "wind_speed_ms": clim.wind_speed_ms,
                    "mixing_height_m": clim.mixing_height_m,
                    "vc_harmonic_m2_s": clim.vc_harmonic_m2_s,
                    "dry_season_vc_harmonic_m2_s": clim.dry_season_vc_harmonic_m2_s,
                    "dry_season_burn_intensity_mult": clim.dry_season_burn_intensity_mult,
                    "monthly_precip_mm_day": list(clim.monthly_precip_mm_day or ()),
                    "monthly_ws10m_ms": list(clim.monthly_ws10m_ms or ()),
                    "ipcc_zone": classify_ipcc_climate(clim.mat_c, clim.map_mm),
                    "source": clim.source,
                }
                return iso, entry
            except Exception as exc:  # noqa: BLE001
                last_err = exc
                if attempt < retries:
                    time.sleep(0.6 * (attempt + 1))
        raise RuntimeError(f"NASA POWER fetch failed for {iso} ({lat}, {lon}): {last_err}")

    records: dict[str, dict[str, Any]] = {}
    items = sorted(coords_by_iso.items())
    with ThreadPoolExecutor(max_workers=max_workers) as pool:
        for iso, entry in pool.map(_fetch_one, items):
            records[iso] = entry

    return {
        "fetched_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": "https://power.larc.nasa.gov/api/temporal/climatology/point",
        "n_countries": len(records),
        "countries": records,
    }


def climate_profile_from_cache_entry(iso: str, entry: dict[str, Any]) -> ClimateProfile:
    """Reconstruct a ClimateProfile from a cached NASA POWER country record."""
    monthly = entry.get("monthly_precip_mm_day")
    monthly_ws = entry.get("monthly_ws10m_ms")
    return ClimateProfile(
        name=f"{iso} (NASA POWER MERRA-2)",
        mat_c=float(entry["mat_c"]),
        map_mm=float(entry["map_mm"]),
        elevation_m=float(entry.get("elevation_m", 150.0)),
        wind_speed_ms=float(entry["wind_speed_ms"]),
        mixing_height_m=float(entry.get("mixing_height_m", 720.0)),
        vc_harmonic_m2_s=float(entry["vc_harmonic_m2_s"]),
        source=str(entry["source"]),
        dry_season_vc_harmonic_m2_s=(
            float(entry["dry_season_vc_harmonic_m2_s"])
            if entry.get("dry_season_vc_harmonic_m2_s") is not None
            else None
        ),
        dry_season_burn_intensity_mult=float(entry.get("dry_season_burn_intensity_mult", 1.0)),
        monthly_precip_mm_day=tuple(float(x) for x in monthly) if monthly else None,
        monthly_ws10m_ms=tuple(float(x) for x in monthly_ws) if monthly_ws else None,
    )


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


def _save_checksummed_json(data: dict[str, Any], out_path: Path | str) -> str:
    """Persist JSON snapshot with canonical payload SHA-256."""
    path = Path(out_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    clean_payload = {k: v for k, v in data.items() if k != "payload_sha256"}
    canonical = json.dumps(clean_payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    digest = hashlib.sha256(canonical).hexdigest()
    to_write = dict(clean_payload)
    to_write["payload_sha256"] = digest
    path.write_text(json.dumps(to_write, indent=2) + "\n", encoding="utf-8")
    return digest


def _load_checksummed_json(path: Path | str) -> dict[str, Any]:
    """Load JSON snapshot and verify payload_sha256 if present."""
    p = Path(path)
    data = json.loads(p.read_text(encoding="utf-8"))
    if "payload_sha256" in data:
        clean_payload = {k: v for k, v in data.items() if k != "payload_sha256"}
        canonical = json.dumps(clean_payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
        expected = hashlib.sha256(canonical).hexdigest()
        if data["payload_sha256"] != expected:
            raise ValueError(f"Checksum mismatch in {p.name}: {data['payload_sha256']} != {expected}")
    return data


def save_climatetrace_snapshot(data: dict[str, Any], out_path: Path | str) -> str:
    """Persist Climate TRACE snapshot JSON with deterministic payload SHA-256."""
    return _save_checksummed_json(data, out_path)


def load_climatetrace_snapshot(path: Path | str) -> dict[str, Any]:
    """Load cached Climate TRACE JSON snapshot and verify payload_sha256 if present."""
    return _load_checksummed_json(path)


def save_nasa_power_cache(data: dict[str, Any], out_path: Path | str) -> str:
    """Persist 126-country NASA POWER cache JSON with deterministic payload SHA-256."""
    return _save_checksummed_json(data, out_path)


def load_nasa_power_cache(path: Path | str) -> dict[str, Any]:
    """Load cached 126-country NASA POWER JSON snapshot and verify payload_sha256."""
    return _load_checksummed_json(path)


def fetch_eurostat_landfill_history(
    iso3_to_geo: dict[str, str] | None = None,
    timeout_s: float = 20.0,
) -> dict[str, Any]:
    """
    Fetch historical municipal waste landfilling share (DSP_L / GEN, 1995-2024)
    from Eurostat env_wasmun JSON-stat 2.0 API for European pre-ban FOD spin-up.
    """
    mapping = dict(iso3_to_geo or EUROSTAT_ISO3_TO_GEO)
    params: list[tuple[str, str]] = [
        ("format", "JSON"),
        ("unit", "THS_T"),
        ("wst_oper", "GEN"),
        ("wst_oper", "DSP_L_OTH"),
    ]
    for geo in mapping.values():
        params.append(("geo", geo))
    url = f"https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/env_wasmun?{urllib.parse.urlencode(params)}"
    payload = _fetch_json(url, timeout_s=timeout_s)

    dim_ids: list[str] = list(payload["id"])
    sizes: list[int] = [int(s) for s in payload["size"]]
    strides: list[int] = [1] * len(sizes)
    for i in range(len(sizes) - 2, -1, -1):
        strides[i] = strides[i + 1] * sizes[i + 1]

    dim_index = {
        d: payload["dimension"][d]["category"]["index"]
        for d in dim_ids
    }
    values: dict[str, float] = payload.get("value", {})

    def _flat_idx(coords: dict[str, int]) -> int:
        return sum(coords[d] * strides[i] for i, d in enumerate(dim_ids))

    freq_pos = 0
    unit_pos = int(dim_index["unit"]["THS_T"])
    gen_pos = int(dim_index["wst_oper"]["GEN"])
    dspl_pos = int(dim_index["wst_oper"]["DSP_L_OTH"])
    time_cats = sorted(dim_index["time"].items(), key=lambda kv: int(kv[1]))

    records: dict[str, dict[str, float]] = {}
    for iso, geo in sorted(mapping.items()):
        if geo not in dim_index["geo"]:
            continue
        geo_pos = int(dim_index["geo"][geo])
        series: dict[str, float] = {}
        for t_str, t_pos in time_cats:
            c_gen = {"freq": freq_pos, "unit": unit_pos, "wst_oper": gen_pos, "geo": geo_pos, "time": int(t_pos)}
            c_lf = {"freq": freq_pos, "unit": unit_pos, "wst_oper": dspl_pos, "geo": geo_pos, "time": int(t_pos)}
            v_gen = values.get(str(_flat_idx(c_gen)))
            v_lf = values.get(str(_flat_idx(c_lf)))
            if v_gen is not None and v_lf is not None and float(v_gen) > 0.0:
                share = min(max(float(v_lf) / float(v_gen), 0.0), 1.0)
                series[str(t_str)] = round(share, 4)
        if series:
            records[iso] = series

    return {
        "fetched_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/env_wasmun",
        "dataset_updated": payload.get("updated"),
        "n_countries": len(records),
        "countries": records,
    }


def save_eurostat_cache(data: dict[str, Any], out_path: Path | str) -> str:
    """Persist Eurostat landfill history cache JSON with deterministic payload SHA-256."""
    return _save_checksummed_json(data, out_path)


def load_eurostat_cache(path: Path | str) -> dict[str, Any]:
    """Load cached Eurostat landfill history JSON snapshot and verify payload_sha256."""
    return _load_checksummed_json(path)
