"""IPCC 2019 Table 3.3 climate kinetics and Apte (2012) / Holzworth (1967) Layer-2 Box Model."""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any

from .config import IPCC_K_RATES

# Unit conversion: 1 kg / km2 / yr -> 1e3 ug/m2 / 31,536,000 s = 3.170979e-5 ug / m2 / s
_KG_KM2_YR_TO_UG_M2_S: float = 1e9 / (1e6 * 365.0 * 86400.0)


@dataclass(frozen=True)
class ClimateProfile:
    """Published city meteorological normal + harmonic Ventilation Coefficient for Layer-2 dispersion."""

    name: str
    mat_c: float              # Mean Annual Temperature (C)
    map_mm: float             # Mean Annual Precipitation (mm/yr)
    elevation_m: float
    wind_speed_ms: float      # Climatological 10m wind speed (m/s)
    mixing_height_m: float    # Climatological boundary layer height (m)
    vc_harmonic_m2_s: float   # Harmonic-mean Ventilation Coefficient across monthly normals u * H (m2/s)
    source: str
    dry_season_vc_harmonic_m2_s: float | None = None
    dry_season_burn_intensity_mult: float = 1.0
    monthly_precip_mm_day: tuple[float, ...] | None = None
    monthly_ws10m_ms: tuple[float, ...] | None = None


CLIMATE_PRESETS: dict[str, ClimateProfile] = {
    "vientiane_tropical_wet": ClimateProfile(
        name="Vientiane Capital (Tropical Wet Monsoon)",
        mat_c=26.8,
        map_mm=1660.0,
        elevation_m=171.0,
        wind_speed_ms=2.1,
        mixing_height_m=720.0,
        vc_harmonic_m2_s=1512.0,
        source="WMO / DMH Lao PDR Climatological Normals (1991-2020) + typical tropical PBLH",
        dry_season_vc_harmonic_m2_s=830.0,
        dry_season_burn_intensity_mult=1.8,
    ),
    "luang_prabang_valley": ClimateProfile(
        name="Luang Prabang (Intermontane Tropical Valley)",
        mat_c=25.4,
        map_mm=1402.0,
        elevation_m=305.0,
        wind_speed_ms=1.4,
        mixing_height_m=550.0,
        vc_harmonic_m2_s=770.0,
        source="WMO / DMH Lao PDR Normals (valley-sheltered low ventilation)",
        dry_season_vc_harmonic_m2_s=350.0,
        dry_season_burn_intensity_mult=1.8,
    ),
    "riyadh_arid_dry": ClimateProfile(
        name="Riyadh (Arid / Tropical Dry)",
        mat_c=26.2,
        map_mm=100.0,
        elevation_m=612.0,
        wind_speed_ms=3.4,
        mixing_height_m=1250.0,
        vc_harmonic_m2_s=4250.0,
        source="WMO Saudi NCM Normals (deep desert convective mixing)",
        dry_season_vc_harmonic_m2_s=2800.0,
        dry_season_burn_intensity_mult=1.0,
    ),
    "moscow_boreal_wet": ClimateProfile(
        name="Moscow (Temperate/Boreal Wet)",
        mat_c=6.3,
        map_mm=707.0,
        elevation_m=156.0,
        wind_speed_ms=3.6,
        mixing_height_m=700.0,
        vc_harmonic_m2_s=2520.0,
        source="Roshydromet / WMO Normals (1991-2020)",
        dry_season_vc_harmonic_m2_s=1400.0,
        dry_season_burn_intensity_mult=1.2,
    ),
}


def classify_ipcc_climate(mat_c: float, map_mm: float, map_pet_ratio: float | None = None) -> str:
    """
    Classify site climate using IPCC 2006/2019 Vol. 5 Table 3.3 thresholds.
    Note: when PET is unavailable in cool climates (MAT <= 20 C), uses MAP >= 500 mm
    as a climate-zone proxy for MAP/PET > 1.
    """
    if not (math.isfinite(mat_c) and math.isfinite(map_mm)) or map_mm < 0.0:
        raise ValueError(f"Invalid climate parameters: mat_c={mat_c}, map_mm={map_mm}")
    if mat_c > 20.0:
        return "tropical_wet" if map_mm >= 1000.0 else "tropical_dry"
    if map_pet_ratio is not None:
        return "temperate_boreal_wet" if map_pet_ratio > 1.0 else "temperate_boreal_dry"
    # Standard annual P > ~450-500 mm proxy for MAP/PET > 1 when PET is unavailable in cool climates
    return "temperate_boreal_wet" if map_mm >= 500.0 else "temperate_boreal_dry"


def get_decay_rates(climate: ClimateProfile) -> dict[str, float]:
    """Return IPCC Table 3.3 per-pool k values (/yr) for a ClimateProfile."""
    zone = classify_ipcc_climate(climate.mat_c, climate.map_mm)
    return dict(IPCC_K_RATES[zone])


def compute_box_model_pm25_increment(
    pm25_loading_kg_km2_yr: float,
    area_km2: float,
    vc_harmonic_m2_s: float,
) -> dict[str, Any]:
    """
    Screening-level Apte et al. (2012) urban box model linking emission loading Q (kg/km2/yr)
    to a screening-level ambient Delta_C increment (ug/m3):
        Delta_C = (3.17098e-5 * Q * sqrt(A_m2)) / VC
    Combined with Holzworth (1967) Ventilation Coefficient threshold (VC < 6,000 m2/s).
    Note: Screening-level box-model increment only; NOT a validated local ambient AQI monitor.
    """
    if pm25_loading_kg_km2_yr < 0.0 or not math.isfinite(pm25_loading_kg_km2_yr):
        raise ValueError(f"pm25_loading_kg_km2_yr must be finite >= 0, got {pm25_loading_kg_km2_yr}")
    if area_km2 <= 0.0 or not math.isfinite(area_km2):
        raise ValueError(f"area_km2 must be finite > 0, got {area_km2}")
    if vc_harmonic_m2_s <= 0.0 or not math.isfinite(vc_harmonic_m2_s):
        raise ValueError(f"vc_harmonic_m2_s must be finite > 0, got {vc_harmonic_m2_s}")

    fetch_m = math.sqrt(area_km2 * 1e6)
    flux_ug_m2_s = pm25_loading_kg_km2_yr * _KG_KM2_YR_TO_UG_M2_S
    delta_c_ug_m3 = (flux_ug_m2_s * fetch_m) / vc_harmonic_m2_s

    if vc_harmonic_m2_s < 6000.0:
        stagnation_risk = "high"
    elif vc_harmonic_m2_s < 12000.0:
        stagnation_risk = "moderate"
    else:
        stagnation_risk = "low"

    return {
        "dispersion_tier": "screening_level_box_model",
        "delta_c_ug_m3": round(delta_c_ug_m3, 4),
        "vc_harmonic_m2_s": round(vc_harmonic_m2_s, 1),
        "fetch_length_km": round(fetch_m / 1000.0, 2),
        "holzworth_stagnation_risk": stagnation_risk,
    }


def compute_dry_season_peak_box_pm25(
    pm25_loading_kg_km2_yr: float,
    area_km2: float,
    climate: ClimateProfile,
    wte_pm25_loading_kg_km2_yr: float = 0.0,
) -> dict[str, Any]:
    """
    Screening-level seasonal dispersion sensitivity for dry-season inversion / stagnant valley conditions.
    Applies dry-season harmonic Ventilation Coefficient and scales ONLY open-burning loading
    with dry_season_burn_intensity_mult (keeping controlled WTE stack loading unscaled).
    (NOT a validated local ambient AQI monitor.)
    """
    if wte_pm25_loading_kg_km2_yr < 0.0 or not math.isfinite(wte_pm25_loading_kg_km2_yr):
        raise ValueError(
            f"wte_pm25_loading_kg_km2_yr must be finite >= 0, got {wte_pm25_loading_kg_km2_yr}"
        )
    vc_dry = (
        climate.dry_season_vc_harmonic_m2_s
        if climate.dry_season_vc_harmonic_m2_s is not None
        else climate.vc_harmonic_m2_s * 0.6
    )
    q_peak = pm25_loading_kg_km2_yr * climate.dry_season_burn_intensity_mult + wte_pm25_loading_kg_km2_yr
    res = compute_box_model_pm25_increment(q_peak, area_km2, vc_dry)
    res["burn_intensity_mult"] = round(climate.dry_season_burn_intensity_mult, 2)
    return res
