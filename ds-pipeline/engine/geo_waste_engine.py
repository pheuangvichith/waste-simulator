#!/usr/bin/env python3
"""
Portable Geo-Adaptive Waste Emission Engine.

Architecture:
  - Invariant Statistical Core: 5-feature Ridge model (B_phys_5) trained on N=126 countries,
    proven climate-invariant under Leave-One-Climate-Zone-Out validation.
  - Pluggable 6-Trait Regional Physics Adapter:
      1) IPCC 2006 Vol. 5 Table 3.3 climate decay kinetics (k_fast, k_slow, thermal braking)
      2) Local real waste composition (organic_share, paper_share)
      3) Landfill Gas Capture Efficiency (LFG R factor for USA/EU/Japan vs developing/Russia)
      4) Filtered Waste-to-Energy (WTE) vs informal open burning PM2.5 physics
      5) Hemisphere phase (+6 mo if lat < 0) & winter snow-cover open-burn suppression
      6) Local urban growth maturity & per-capita MSW saturation
"""

from __future__ import annotations

import json
import math
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

AIR_EF_OPEN_BURN = {
    "pm25": 0.0098,   # 9.8 kg / ton open burned (Wiedinmyer 2014 / IPCC)
    "pm10": 0.0119,
    "bc": 0.00065,
    "co": 0.038,
}
WTE_FILTERED_PM25_EF = 0.00002  # 0.02 kg PM2.5 / ton (~500x cleaner than open burning)
CAPTURABLE_LFG_SHARE = 0.70     # Share of solid-waste landfill GHG from capturable CH4


@dataclass(frozen=True)
class ClimatePhysicsProfile:
    zone_id: str
    label: str
    half_life_fast_yrs: float
    half_life_slow_yrs: float
    thermal_accel_factor: float
    peak_burn_month: int            # 1..12 (Northern Hemisphere reference)
    seasonal_amplitude: float
    winter_snow_suppression: float  # [0, 1] dampening during off-peak winter months
    ipcc_reference: str

    @property
    def k_fast(self) -> float:
        return math.log(2.0) / self.half_life_fast_yrs

    @property
    def k_slow(self) -> float:
        return math.log(2.0) / self.half_life_slow_yrs


CLIMATE_PROFILES: dict[str, ClimatePhysicsProfile] = {
    "tropical_wet": ClimatePhysicsProfile(
        zone_id="tropical_wet",
        label="Tropical Wet (Indochina / Monsoon)",
        half_life_fast_yrs=4.0,
        half_life_slow_yrs=12.0,
        thermal_accel_factor=1.00,
        peak_burn_month=3,          # March dry-season smoke peak in Vientiane / ASEAN
        seasonal_amplitude=0.85,
        winter_snow_suppression=0.0,
        ipcc_reference="IPCC 2006 Vol. 5 Table 3.3 Moist & Wet Tropical (MAT > 20C, MAP/PET > 1)",
    ),
    "temperate_wet": ClimatePhysicsProfile(
        zone_id="temperate_wet",
        label="Temperate Wet (USA / W. Europe / Japan)",
        half_life_fast_yrs=6.5,
        half_life_slow_yrs=14.0,
        thermal_accel_factor=0.68,
        peak_burn_month=7,          # Mid-summer warm decomposition/burn window
        seasonal_amplitude=0.30,
        winter_snow_suppression=0.10,
        ipcc_reference="IPCC 2006 Vol. 5 Table 3.3 Moist & Wet Temperate (MAT <= 20C)",
    ),
    "arid_dry": ClimatePhysicsProfile(
        zone_id="arid_dry",
        label="Arid / Dry (Middle East / Steppe)",
        half_life_fast_yrs=9.0,
        half_life_slow_yrs=16.0,
        thermal_accel_factor=0.52,
        peak_burn_month=7,
        seasonal_amplitude=0.40,
        winter_snow_suppression=0.0,
        ipcc_reference="IPCC 2006 Vol. 5 Table 3.3 Dry Tropical/Temperate (moisture-limited decay)",
    ),
    "boreal_subarctic": ClimatePhysicsProfile(
        zone_id="boreal_subarctic",
        label="Boreal / Subarctic (Northern Russia / Nordics)",
        half_life_fast_yrs=14.0,
        half_life_slow_yrs=26.0,
        thermal_accel_factor=0.35,
        peak_burn_month=7,          # Brief July summer thaw; winter snow suppresses burning
        seasonal_amplitude=0.70,
        winter_snow_suppression=0.50,
        ipcc_reference="IPCC 2006 Vol. 5 Boreal/Frozen thermal braking (MAT < 5C, snow cover)",
    ),
}


def _require_finite(val: float, name: str) -> float:
    """Convert val to float and raise ValueError if it is NaN or infinite."""
    v = float(val)
    if not math.isfinite(v):
        raise ValueError(f"{name} must be a finite number, got {val!r}")
    return v


def _require_nonneg_int(val: Any, name: str) -> int:
    """Validate that val is a non-negative integer (rejecting bool and floats)."""
    if isinstance(val, bool) or not isinstance(val, (int, np.integer)) or int(val) < 0:
        raise ValueError(f"{name} must be a non-negative integer, got {val!r}")
    return int(val)


def classify_climate_zone(latitude: float, region_id: str = "") -> str:
    """Map latitude & World Bank region to the IPCC climate physics zone."""
    alat = abs(float(latitude))
    if alat >= 54.0:
        return "boreal_subarctic"
    if region_id == "MEA" or (alat >= 18.0 and region_id == "SSF"):
        return "arid_dry"
    if alat >= 30.0:
        return "temperate_wet"
    return "tropical_wet"


def compute_monthly_seasonal_weights(
    climate: ClimatePhysicsProfile,
    latitude: float,
) -> list[float]:
    """Compute normalized 12-month multipliers (mean = 1.0) with hemisphere & snow physics."""
    peak_m = climate.peak_burn_month
    if float(latitude) < 0.0:
        peak_m = ((peak_m - 1 + 6) % 12) + 1
    raw = []
    for m in range(1, 13):
        cos_val = math.cos(2.0 * math.pi * (m - peak_m) / 12.0)
        winter_mask = max(-cos_val, 0.0)
        val = (1.0 + climate.seasonal_amplitude * cos_val) * (
            1.0 - climate.winter_snow_suppression * winter_mask
        )
        raw.append(max(val, 0.05))
    mean_raw = sum(raw) / 12.0
    return [round(v / mean_raw, 4) for v in raw]


@dataclass
class LocationProfile:
    location_id: str
    name: str
    iso3: str
    source: str
    latitude: float
    longitude: float
    climate_zone: str
    area_km2: float
    population: int
    msw_kg_per_capita_day: float
    base_waste_density_kg_km2_day: float
    organic_share: float
    paper_share: float
    lfg_capture_efficiency: float
    default_urban_growth_rate: float
    default_per_capita_growth: float
    base_state: dict[str, float]


@dataclass
class SimulationResult:
    location: LocationProfile
    climate: ClimatePhysicsProfile
    scenario_name: str
    years_to_tipping_point: float | None
    years_to_tipping_point_lfg_adjusted: float | None
    years_to_early_warning: float | None
    monthly_seasonal_weights: list[float]
    trajectory: list[dict[str, float]]


# Curated municipal areas (official administrative bounds) paired directly with
# World Bank What a Waste 2.0 city stats & Open Data urban growth.
WORLD_CITY_META: dict[str, dict[str, Any]] = {
    "laos_vientiane_prefecture": {
        "iso3": "LAO",
        "city_match": "Vientiane",
        "name": "Vientiane Prefecture (3,920 km2)",
        "lat": 17.9757,
        "lon": 102.6331,
        "area_km2": 3920.0,
        "lfg_capture": 0.00,
        "climate_override": "tropical_wet",
        "use_v2_vientiane_baseline": True,
    },
    "laos_vientiane_urban_core": {
        "iso3": "LAO",
        "city_match": "Vientiane",
        "name": "Vientiane 4-District Core (348 km2)",
        "lat": 17.9757,
        "lon": 102.6331,
        "area_km2": 348.0,
        "pop_override": 380000,
        "lfg_capture": 0.00,
        "climate_override": "tropical_wet",
        "use_v2_vientiane_baseline": True,
    },
    "asean_bangkok": {
        "iso3": "THA",
        "city_match": "Bangkok",
        "name": "Bangkok Metropolitan (THA)",
        "lat": 13.7563,
        "lon": 100.5018,
        "area_km2": 1568.7,
        "lfg_capture": 0.05,
        "climate_override": "tropical_wet",
    },
    "asean_hanoi": {
        "iso3": "VNM",
        "city_match": "Hanoi",
        "name": "Hanoi Municipality (VNM)",
        "lat": 21.0278,
        "lon": 105.8342,
        "area_km2": 3359.0,
        "lfg_capture": 0.05,
        "climate_override": "tropical_wet",
    },
    "usa_seattle": {
        "iso3": "USA",
        "city_match": "Seattle",
        "name": "Seattle City (USA)",
        "lat": 47.6062,
        "lon": -122.3321,
        "area_km2": 217.0,
        "lfg_capture": 0.40,
        "climate_override": "temperate_wet",
    },
    "europe_berlin": {
        "iso3": "DEU",
        "city_match": "Berlin",
        "name": "Berlin City-State (DEU)",
        "lat": 52.5200,
        "lon": 13.4050,
        "area_km2": 891.7,
        "lfg_capture": 0.45,
        "climate_override": "temperate_wet",
    },
    "europe_stockholm": {
        "iso3": "SWE",
        "city_match": "Stockholm",
        "name": "Stockholm Municipality (SWE)",
        "lat": 59.3293,
        "lon": 18.0686,
        "area_km2": 188.0,
        "lfg_capture": 0.45,
        "climate_override": "boreal_subarctic",
    },
    "russia_moscow": {
        "iso3": "RUS",
        "city_match": "Moscow",
        "name": "Moscow Metropolis (RUS)",
        "lat": 55.7558,
        "lon": 37.6173,
        "area_km2": 2511.0,
        "lfg_capture": 0.05,
        "climate_override": "boreal_subarctic",
    },
    "russia_kemerovo_siberia": {
        "iso3": "RUS",
        "city_match": "Kemerovo",
        "name": "Kemerovo, Siberia (RUS)",
        "lat": 55.3547,
        "lon": 86.0873,
        "area_km2": 294.0,
        "lfg_capture": 0.00,
        "climate_override": "boreal_subarctic",
    },
    "japan_yokohama": {
        "iso3": "JPN",
        "city_match": "Yokohama",
        "name": "Yokohama City (JPN)",
        "lat": 35.4437,
        "lon": 139.6380,
        "area_km2": 437.4,
        "lfg_capture": 0.40,
        "climate_override": "temperate_wet",
    },
}


class GeoWasteEngine:
    """Location- and climate-portable waste emission simulation engine."""

    def __init__(
        self,
        artifacts: dict[str, Any],
        df_clean: pd.DataFrame,
        df_cities: pd.DataFrame,
        df_wb_latest: pd.DataFrame,
        coords_by_iso3: dict[str, tuple[float, float]],
    ) -> None:
        self.artifacts = artifacts
        self.selected_model = artifacts["selected_model"]
        self.legacy_cfg = artifacts["legacy_decay_config"]
        self.tipping_point = float(artifacts["benchmarks"]["tipping_point_value"])
        self.early_warning = float(artifacts["benchmarks"]["early_warning_value"])

        self.df_clean = df_clean
        self.df_cities = df_cities
        self.df_wb_latest = df_wb_latest
        self.coords_by_iso3 = coords_by_iso3

        self._country_clean = {str(r["iso3c"]): r for _, r in df_clean.iterrows()}
        self._country_art = {str(c["iso3"]): c for c in artifacts["benchmarks"]["countries"]}
        self._wb_by_iso3 = {str(r["iso3c"]): r for _, r in df_wb_latest.iterrows()}

    @classmethod
    def from_workspace(cls, root_dir: str | Path | None = None) -> "GeoWasteEngine":
        root = Path(root_dir) if root_dir is not None else Path(__file__).resolve().parents[2]
        raw = root / "ds-pipeline" / "data" / "raw"
        proc = root / "ds-pipeline" / "data" / "processed"
        artifacts = json.loads((root / "web-simulator" / "src" / "data" / "model_artifacts.json").read_text(encoding="utf-8"))
        df_clean = pd.read_csv(proc / "clean_merged_dataset.csv")
        df_cities = pd.read_csv(raw / "worldbank_what_a_waste" / "wb_what_a_waste_city.csv")
        df_wb_latest = pd.read_csv(raw / "worldbank_open_data" / "wb_open_data_latest.csv")
        wb_meta_path = raw / "worldbank_open_data" / "wb_api_countries_meta.json"
        coords_fallback_path = proc / "country_coords.json"
        coords: dict[str, tuple[float, float]] = {}
        if wb_meta_path.exists():
            wb_meta = json.loads(wb_meta_path.read_text(encoding="utf-8"))
            for row in wb_meta[1]:
                iso = row.get("id")
                if iso and row.get("latitude") not in (None, "") and row.get("longitude") not in (None, ""):
                    coords[str(iso)] = (float(row["latitude"]), float(row["longitude"]))
        elif coords_fallback_path.exists():
            raw_coords = json.loads(coords_fallback_path.read_text(encoding="utf-8"))
            for iso, pair in raw_coords.items():
                if isinstance(pair, (list, tuple)) and len(pair) == 2:
                    coords[str(iso)] = (float(pair[0]), float(pair[1]))
        else:
            raise FileNotFoundError(
                f"Neither {wb_meta_path} nor offline fallback {coords_fallback_path} was found; "
                "cannot resolve country coordinates."
            )
        return cls(artifacts, df_clean, df_cities, df_wb_latest, coords)

    @staticmethod
    def list_city_presets() -> list[str]:
        return list(WORLD_CITY_META.keys())

    def _default_income_per_cap_growth(self, income_id: str) -> float:
        return {"HIC": 0.002, "UMC": 0.008, "LMC": 0.012, "LIC": 0.015}.get(income_id, 0.008)

    def _default_lfg_by_country(self, iso3: str, income_id: str, region_id: str) -> float:
        if iso3 in {"USA", "CAN", "GBR", "DEU", "FRA", "SWE", "NOR", "DNK", "NLD", "CHE", "AUS", "NZL", "JPN", "KOR", "SGP"}:
            return 0.45 if region_id == "ECS" else 0.40
        if income_id == "HIC":
            return 0.35
        if income_id == "UMC":
            return 0.05
        return 0.0

    def _default_urban_growth(self, iso3: str) -> float:
        wb_row = self._wb_by_iso3.get(iso3)
        if wb_row is not None and pd.notna(wb_row.get("urban_pop_growth_pct_latest")):
            return float(np.clip(float(wb_row["urban_pop_growth_pct_latest"]) / 100.0, -0.02, 0.06))
        c_row = self._country_clean.get(iso3)
        if c_row is not None and pd.notna(c_row.get("urban_growth_rate")):
            return float(np.clip(float(c_row["urban_growth_rate"]), -0.02, 0.06))
        return 0.02

    def from_country(self, iso3: str) -> LocationProfile:
        code = iso3.upper().strip()
        if code not in self._country_clean:
            raise KeyError(f"Country '{code}' not found in clean_merged_dataset.csv (N=126)")
        r = self._country_clean[code]
        lat, lon = self.coords_by_iso3[code]
        region_id = str(r["region_id"])
        income_id = str(r["income_id"])
        climate_zone = classify_climate_zone(lat, region_id)
        org = float(r["comp_organic_pct"]) if pd.notna(r.get("comp_organic_pct")) else 0.45
        pap = float(r["comp_paper_wood_pct"]) if pd.notna(r.get("comp_paper_wood_pct")) else 0.15

        return LocationProfile(
            location_id=f"country_{code.lower()}",
            name=f"{r['country_name']} ({code})",
            iso3=code,
            source="World Bank What a Waste 2.0 + WB Open Data + EDGAR",
            latitude=lat,
            longitude=lon,
            climate_zone=climate_zone,
            area_km2=float(r["land_area_km2"]),
            population=int(round(float(r["population_waw"]))),
            msw_kg_per_capita_day=float(r["msw_kg_per_capita_day"]),
            base_waste_density_kg_km2_day=float(r["waste_density_kg_km2_day"]),
            organic_share=float(np.clip(org, 0.05, 0.85)),
            paper_share=float(np.clip(pap, 0.02, 0.60)),
            lfg_capture_efficiency=self._default_lfg_by_country(code, income_id, region_id),
            default_urban_growth_rate=self._default_urban_growth(code),
            default_per_capita_growth=self._default_income_per_cap_growth(income_id),
            base_state={
                "collection_rate": float(r["collection_rate"]),
                "pct_open_dump": float(r["pct_open_dump"]),
                "pct_landfill": float(r["pct_landfill"]),
                "pct_controlled": float(r["pct_controlled"]),
                "pct_wte": float(r["pct_incineration"]),
                "pct_open_burn": float(r["pct_open_burn"]),
            },
        )

    def from_preset(self, preset_id: str) -> LocationProfile:
        if preset_id not in WORLD_CITY_META:
            raise KeyError(f"Unknown preset '{preset_id}'. Available: {self.list_city_presets()}")
        meta = WORLD_CITY_META[preset_id]
        iso3 = str(meta["iso3"])

        # Special exact v2 parity presets for Vientiane
        if meta.get("use_v2_vientiane_baseline"):
            vte = self.artifacts["vientiane_baseline"]
            view_key = "urban_core" if preset_id == "laos_vientiane_urban_core" else "prefecture"
            sp = self.artifacts["vientiane_spatial_presets"][view_key]
            return LocationProfile(
                location_id=preset_id,
                name=meta["name"],
                iso3="LAO",
                source=vte["source"],
                latitude=float(meta["lat"]),
                longitude=float(meta["lon"]),
                climate_zone="tropical_wet",
                area_km2=float(sp["area_km2"]),
                population=int(sp["population"]),
                msw_kg_per_capita_day=float(vte["msw_kg_per_capita_day"]),
                base_waste_density_kg_km2_day=float(sp["base_waste_density_kg_km2_day"]),
                organic_share=float(self.legacy_cfg["organic_fast_share"]),
                paper_share=float(self.legacy_cfg["paper_slow_share"]),
                lfg_capture_efficiency=0.0,
                default_urban_growth_rate=0.035,
                default_per_capita_growth=0.012,
                base_state={
                    "collection_rate": float(vte["collection_rate"]),
                    "pct_open_dump": float(vte["pct_open_dump"]),
                    "pct_landfill": float(vte["pct_landfill"]),
                    "pct_controlled": float(vte["pct_controlled"]),
                    "pct_wte": 0.0,
                    "pct_open_burn": float(vte["pct_open_burn"]),
                },
            )

        # Match real city row in wb_what_a_waste_city.csv with clean country fallback
        sub = self.df_cities[
            (self.df_cities["iso3c"] == iso3) & (self.df_cities["city_name"] == meta["city_match"])
        ]
        if sub.empty:
            raise KeyError(f"City '{meta['city_match']}' ({iso3}) not found in wb_what_a_waste_city.csv")
        crow = sub.iloc[0]
        cntry = self._country_clean.get(iso3)
        wb_row = self._wb_by_iso3.get(iso3)

        pop = int(round(float(meta.get("pop_override", crow["population_population_number_of_people"]))))
        msw_tons = float(pd.to_numeric(crow["total_msw_total_msw_generated_tons_year"], errors="coerce"))
        area_km2 = float(meta["area_km2"])
        msw_per_cap = (msw_tons * 1000.0) / (pop * 365.0)
        wd = (msw_tons * 1000.0) / (area_km2 * 365.0)

        def val_pct(col: str, default: float = 0.0) -> float:
            if col in crow and pd.notna(crow[col]):
                return float(crow[col]) / 100.0
            return default

        # Composition
        food = val_pct("composition_food_organic_waste_percent", 0.0)
        yard = val_pct("composition_yard_garden_green_waste_percent", 0.0)
        org = food + yard
        if org <= 0.0:
            org = float(cntry["comp_organic_pct"]) if (cntry is not None and pd.notna(cntry.get("comp_organic_pct"))) else 0.35
        pap = val_pct("composition_paper_cardboard_percent", 0.0)
        if pap <= 0.0:
            pap = float(cntry["comp_paper_wood_pct"]) if (cntry is not None and pd.notna(cntry.get("comp_paper_wood_pct"))) else 0.20

        # Treatment & collection shares from real city data (read all WB coverage metrics before national fallback)
        inc_id = str(cntry["income_id"]) if cntry is not None else ("UMC" if iso3 == "RUS" else "HIC")
        coll_cols = [
            "waste_collection_coverage_total_percent_of_population_percent_of_population",
            "waste_collection_coverage_total_percent_of_waste_percent_of_waste",
            "waste_collection_coverage_total_percent_of_households_percent_of_households",
            "waste_collection_coverage_total_percent_of_geographic_area_percent_of_geographic_area",
        ]
        coll_city = next((crow.get(c) for c in coll_cols if c in crow and pd.notna(crow.get(c))), None)
        if coll_city is not None:
            coll = float(np.clip(float(coll_city) / 100.0, 0.0, 1.0))
        elif cntry is not None:
            coll = float(cntry["collection_rate"])
        else:
            tier_sub = self.df_clean[self.df_clean["income_id"] == inc_id]["collection_rate"]
            coll = float(tier_sub.mean()) if len(tier_sub) else float(self.df_clean["collection_rate"].mean())

        od = val_pct("waste_treatment_open_dump_percent", -1.0)
        lf = val_pct("waste_treatment_controlled_landfill_percent", 0.0) + val_pct(
            "waste_treatment_sanitary_landfill_landfill_gas_system_percent", 0.0
        ) + val_pct("waste_treatment_landfill_unspecified_percent", 0.0)
        rec = val_pct("waste_treatment_recycling_percent", 0.0) + val_pct("waste_treatment_compost_percent", 0.0)
        wte = val_pct("waste_treatment_incineration_percent", 0.0)
        other_pct = val_pct("waste_treatment_other_percent", 0.0)
        unacc_pct = val_pct("waste_treatment_unaccounted_for_percent", 0.0)
        ctrl = rec + wte
        if od < 0.0:
            # Do not inject national rural open dump onto cities with complete city-level treatment accounting
            if (lf + ctrl) >= 0.90 or (lf + ctrl + other_pct + unacc_pct) >= 0.95:
                od = 0.0
            elif cntry is not None:
                od = min(float(cntry["pct_open_dump"]), max(1.0 - (lf + ctrl), 0.0))
            else:
                od = max(1.0 - (lf + ctrl), 0.0) if iso3 == "RUS" else 0.0

        # Mass balance normalization if city report exceeds 100% (e.g., Yokohama double-count)
        s3 = od + lf + ctrl
        if s3 > 1.0:
            od, lf, ctrl = od / s3, lf / s3, ctrl / s3
            wte = wte / s3
            s3 = 1.0

        # Open burning proxy (alpha based on income tier; monotonically decreases with collection)
        alpha_tier = {"HIC": 0.02, "UMC": 0.25, "LMC": 0.45, "LIC": 0.55}.get(inc_id, 0.25)
        unacc = max(1.0 - s3, 0.0)
        burn = float(np.clip(alpha_tier * (0.6 * (1.0 - coll) + 0.4 * (od + 0.5 * unacc)), 0.0, 0.85))

        urb_g = self._default_urban_growth(iso3)
        if urb_g == 0.02 and wb_row is not None and pd.notna(wb_row.get("urban_pop_growth_pct_latest")):
            urb_g = float(np.clip(float(wb_row["urban_pop_growth_pct_latest"]) / 100.0, 0.0, 0.06))

        return LocationProfile(
            location_id=preset_id,
            name=meta["name"],
            iso3=iso3,
            source=f"World Bank What a Waste 2.0 City ({meta['city_match']}) + WB Open Data",
            latitude=float(meta["lat"]),
            longitude=float(meta["lon"]),
            climate_zone=str(meta.get("climate_override") or classify_climate_zone(meta["lat"])),
            area_km2=area_km2,
            population=pop,
            msw_kg_per_capita_day=round(msw_per_cap, 4),
            base_waste_density_kg_km2_day=round(wd, 2),
            organic_share=round(float(np.clip(org, 0.05, 0.85)), 4),
            paper_share=round(float(np.clip(pap, 0.02, 0.60)), 4),
            lfg_capture_efficiency=float(meta["lfg_capture"]),
            default_urban_growth_rate=round(urb_g, 5),
            default_per_capita_growth=self._default_income_per_cap_growth(inc_id),
            base_state={
                "collection_rate": round(coll, 4),
                "pct_open_dump": round(od, 4),
                "pct_landfill": round(lf, 4),
                "pct_controlled": round(ctrl, 4),
                "pct_wte": round(wte, 4),
                "pct_open_burn": round(burn, 4),
            },
        )

    @staticmethod
    def _normalize_waste_state(state: dict[str, float]) -> dict[str, float]:
        coll = float(np.clip(_require_finite(state.get("collection_rate", 0.0), "collection_rate"), 0.0, 1.0))
        od = float(np.clip(_require_finite(state.get("pct_open_dump", 0.0), "pct_open_dump"), 0.0, 1.0))
        lf = float(np.clip(_require_finite(state.get("pct_landfill", 0.0), "pct_landfill"), 0.0, 1.0))
        ctrl = float(np.clip(_require_finite(state.get("pct_controlled", 0.0), "pct_controlled"), 0.0, 1.0))
        wte = float(np.clip(_require_finite(state.get("pct_wte", 0.0), "pct_wte"), 0.0, ctrl))
        burn = float(np.clip(_require_finite(state.get("pct_open_burn", 0.0), "pct_open_burn"), 0.0, 0.85))
        s3 = od + lf + ctrl
        if s3 > 1.0:
            sc3 = 1.0 / s3
            od, lf, ctrl = od * sc3, lf * sc3, ctrl * sc3
            wte = wte * sc3
        return {
            "collection_rate": coll,
            "pct_open_dump": od,
            "pct_landfill": lf,
            "pct_controlled": ctrl,
            "pct_wte": wte,
            "pct_open_burn": burn,
        }

    def from_custom(
        self,
        name: str,
        latitude: float,
        area_km2: float,
        population: int,
        msw_kg_per_capita_day: float,
        base_state: dict[str, float],
        climate_zone: str | None = None,
        organic_share: float = 0.45,
        paper_share: float = 0.18,
        lfg_capture_efficiency: float = 0.0,
        urban_growth_rate: float = 0.02,
        per_capita_growth: float = 0.008,
        longitude: float = 0.0,
        base_waste_density_override: float | None = None,
    ) -> LocationProfile:
        lat = _require_finite(latitude, "latitude")
        lon = _require_finite(longitude, "longitude")
        area = _require_finite(area_km2, "area_km2")
        pop = _require_nonneg_int(population, "population")
        msw = _require_finite(msw_kg_per_capita_day, "msw_kg_per_capita_day")
        org = _require_finite(organic_share, "organic_share")
        pap = _require_finite(paper_share, "paper_share")
        lfg = _require_finite(lfg_capture_efficiency, "lfg_capture_efficiency")
        urb_g = _require_finite(urban_growth_rate, "urban_growth_rate")
        cap_g = _require_finite(per_capita_growth, "per_capita_growth")
        if not (-90.0 <= lat <= 90.0):
            raise ValueError(f"latitude must be in [-90.0, 90.0], got {lat}")
        if not (-180.0 <= lon <= 180.0):
            raise ValueError(f"longitude must be in [-180.0, 180.0], got {lon}")
        if area <= 0.0:
            raise ValueError(f"area_km2 must be positive, got {area_km2}")
        if msw < 0.0:
            raise ValueError("msw_kg_per_capita_day must be non-negative")
        if urb_g <= -1.0 or cap_g <= -1.0:
            raise ValueError("Growth rates must exceed -1.0 (-100%)")
        wd_override: float | None = None
        if base_waste_density_override is not None:
            wd_override = _require_finite(base_waste_density_override, "base_waste_density_override")
            if wd_override < 0.0:
                raise ValueError(f"base_waste_density_override must be non-negative, got {wd_override}")
        zone = climate_zone or classify_climate_zone(lat)
        if zone not in CLIMATE_PROFILES:
            raise ValueError(f"Unknown climate_zone '{zone}'. Expected one of {list(CLIMATE_PROFILES)}")
        wd = wd_override if wd_override is not None else (pop * msw) / area
        org = float(np.clip(org, 0.05, 0.85))
        pap = float(np.clip(pap, 0.02, 0.60))
        if org + pap > 1.0:
            scale_comp = 1.0 / (org + pap)
            org *= scale_comp
            pap *= scale_comp
        return LocationProfile(
            location_id=f"custom_{name.lower().replace(' ', '_')}",
            name=name,
            iso3="CUST",
            source="User Custom Location",
            latitude=lat,
            longitude=lon,
            climate_zone=zone,
            area_km2=area,
            population=int(pop),
            msw_kg_per_capita_day=msw,
            base_waste_density_kg_km2_day=round(wd, 3),
            organic_share=org,
            paper_share=pap,
            lfg_capture_efficiency=float(np.clip(lfg, 0.0, 0.85)),
            default_urban_growth_rate=urb_g,
            default_per_capita_growth=cap_g,
            base_state=self._normalize_waste_state(base_state),
        )

    def _predict_ridge(self, feats: dict[str, float]) -> float:
        m = self.selected_model
        z = float(m["intercept"])
        for f in m["features"]:
            z += float(m["coefficients"][f]) * (
                (float(feats[f]) - float(m["scaler_mean"][f])) / float(m["scaler_std"][f])
            )
        return float(max(math.expm1(z), 0.0))

    @staticmethod
    def _compute_crossing(traj: list[dict[str, float]], threshold: float, key: str) -> float | None:
        if not traj:
            return None
        if traj[0][key] >= threshold:
            return 0.0
        for idx in range(1, len(traj)):
            p_y, c_y = traj[idx - 1][key], traj[idx][key]
            if c_y >= threshold and c_y > p_y:
                return round((idx - 1) + (threshold - p_y) / (c_y - p_y), 2)
        return None

    def simulate(
        self,
        location: LocationProfile,
        target_state: dict[str, float] | None = None,
        growth_rate: float | None = None,
        per_capita_growth: float | None = None,
        ramp_years: int = 5,
        years: int = 15,
        hist_growth_rate: float | None = None,
        scenario_name: str = "custom",
    ) -> SimulationResult:
        if location.climate_zone not in CLIMATE_PROFILES:
            raise ValueError(f"Unknown climate_zone '{location.climate_zone}'")
        years = _require_nonneg_int(years, "years")
        ramp_years = _require_nonneg_int(ramp_years, "ramp_years")
        _require_finite(location.base_waste_density_kg_km2_day, "location.base_waste_density_kg_km2_day")
        _require_finite(location.latitude, "location.latitude")
        _require_finite(location.organic_share, "location.organic_share")
        _require_finite(location.paper_share, "location.paper_share")
        _require_finite(location.lfg_capture_efficiency, "location.lfg_capture_efficiency")
        climate = CLIMATE_PROFILES[location.climate_zone]
        g = _require_finite(location.default_urban_growth_rate if growth_rate is None else growth_rate, "growth_rate")
        c = _require_finite(location.default_per_capita_growth if per_capita_growth is None else per_capita_growth, "per_capita_growth")
        hist_g = _require_finite(g if hist_growth_rate is None else hist_growth_rate, "hist_growth_rate")
        if g <= -1.0 or c <= -1.0 or hist_g <= -1.0:
            raise ValueError("Growth rates must exceed -1.0 (-100%)")
        if location.location_id in {"laos_vientiane_prefecture", "laos_vientiane_urban_core"} and hist_growth_rate is None:
            hist_g = 0.035

        # Normalize baseline & partial target states before spin-up so spin-up matches t=0 identically
        b = self._normalize_waste_state(location.base_state)
        tgt = self._normalize_waste_state(b if target_state is None else {**b, **target_state})
        b_wte = float(b["pct_wte"])
        t_wte = float(tgt["pct_wte"])

        k_fast = climate.k_fast
        k_slow = climate.k_slow
        decay_fast = 1.0 - math.exp(-k_fast)
        decay_slow = 1.0 - math.exp(-k_slow)
        keep_fast = math.exp(-k_fast)
        keep_slow = math.exp(-k_slow)

        # Steady-state climate-adapted pre-baseline spin-up (default 100 yrs avoids slow-pool transient)
        spin_up_years = int(self.legacy_cfg.get("spin_up_years", 100))
        disposal_base = min(float(b["pct_landfill"]) + float(b["pct_open_dump"]), 1.0)
        # Treat < 5% baseline disposal like 0% so ramping landfill does not divide by tiny flux_0
        has_base_disposal = disposal_base >= 0.05
        stock_fast = 0.0
        stock_slow = 0.0
        ref_fast = 0.0
        ref_slow = 0.0
        for u in range(-spin_up_years, 0):
            wd_u = location.base_waste_density_kg_km2_day * ((1.0 + hist_g) ** u)
            d_full = 365.0 * wd_u / 1000.0
            d_u = d_full * disposal_base
            stock_fast = stock_fast * keep_fast + d_u * location.organic_share
            stock_slow = stock_slow * keep_slow + d_u * location.paper_share
            if not has_base_disposal:
                ref_fast = ref_fast * keep_fast + d_full * location.organic_share
                ref_slow = ref_slow * keep_slow + d_full * location.paper_share

        ref_flux_full = 0.0
        if not has_base_disposal:
            d0_full = 365.0 * location.base_waste_density_kg_km2_day / 1000.0
            ref_fast = ref_fast * keep_fast + d0_full * location.organic_share
            ref_slow = ref_slow * keep_slow + d0_full * location.paper_share
            ref_flux_full = max(ref_fast * decay_fast + ref_slow * decay_slow, 1e-9)

        seasonal_wave = compute_monthly_seasonal_weights(climate, location.latitude)
        peak_mult = max(seasonal_wave)

        series: list[dict[str, float]] = []
        cum_uncollected = 0.0
        cum_ghg_lfg = 0.0
        cum_pm25 = 0.0
        flux_0: float | None = None
        ghg_lfg_0: float | None = None
        w_ridge = float(self.legacy_cfg["ridge_equilibrium_weight"])
        w_fod = float(self.legacy_cfg["fod_legacy_weight"])

        for t in range(years + 1):
            alpha_t = min(t / float(ramp_years), 1.0) if ramp_years > 0 else 1.0
            coll = float(np.clip(b["collection_rate"] + alpha_t * (tgt["collection_rate"] - b["collection_rate"]), 0.0, 1.0))
            od = float(np.clip(b["pct_open_dump"] + alpha_t * (tgt["pct_open_dump"] - b["pct_open_dump"]), 0.0, 1.0))
            lf = float(np.clip(b["pct_landfill"] + alpha_t * (tgt["pct_landfill"] - b["pct_landfill"]), 0.0, 1.0))
            ctrl = float(np.clip(b["pct_controlled"] + alpha_t * (tgt["pct_controlled"] - b["pct_controlled"]), 0.0, 1.0))
            wte = float(np.clip(b_wte + alpha_t * (t_wte - b_wte), 0.0, ctrl))
            burn = float(np.clip(b["pct_open_burn"] + alpha_t * (tgt["pct_open_burn"] - b["pct_open_burn"]), 0.0, 0.85))

            s3 = od + lf + ctrl
            if s3 > 1.0:
                sc3 = 1.0 / s3
                od, lf, ctrl = od * sc3, lf * sc3, ctrl * sc3
                wte = wte * sc3

            wd = location.base_waste_density_kg_km2_day * ((1.0 + g) ** t) * ((1.0 + c) ** t)
            w_net = wd * (1.0 - coll)
            if t > 0:
                cum_uncollected += 365.0 * w_net / 1000.0

            # Climate-adapted FOD legacy stock & decay flux (safe when disposal_base == 0)
            d_t = 365.0 * wd * min(lf + od, 1.0) / 1000.0
            stock_fast = stock_fast * keep_fast + d_t * location.organic_share
            stock_slow = stock_slow * keep_slow + d_t * location.paper_share
            decay_flux = stock_fast * decay_fast + stock_slow * decay_slow

            ghg_ridge = self._predict_ridge(
                {
                    "log_waste_density": math.log1p(wd),
                    "pct_open_dump": od,
                    "pct_landfill": lf,
                    "pct_controlled": ctrl,
                    "collection_rate": coll,
                }
            )
            lfg_factor = max(1.0 - location.lfg_capture_efficiency * lf * CAPTURABLE_LFG_SHARE, 0.25)
            ghg_lfg = ghg_ridge * lfg_factor
            if ghg_lfg_0 is None:
                ghg_lfg_0 = ghg_lfg

            if has_base_disposal:
                if flux_0 is None:
                    flux_0 = max(decay_flux, 1e-9)
                legacy_idx = decay_flux / flux_0
                ghg_legacy = w_ridge * ghg_lfg + w_fod * (ghg_lfg_0 * legacy_idx)
            else:
                # Zero/tiny historical disposal stock at t=0: measure change relative to full-disposal reference
                if flux_0 is None:
                    flux_0 = decay_flux
                rel_delta_flux = (decay_flux - flux_0) / ref_flux_full
                legacy_idx = max(1.0 + rel_delta_flux, 0.0)
                ghg_legacy = max(ghg_lfg * (1.0 + w_fod * rel_delta_flux), 0.0)
            if t > 0:
                cum_ghg_lfg += ghg_legacy

            burned_kg_yr = 365.0 * wd * burn
            wte_kg_yr = 365.0 * wd * wte
            pm25 = burned_kg_yr * AIR_EF_OPEN_BURN["pm25"] + wte_kg_yr * WTE_FILTERED_PM25_EF
            if t > 0:
                cum_pm25 += pm25

            series.append(
                {
                    "year": t,
                    "waste_density": round(wd, 3),
                    "uncollected_waste_density": round(w_net, 3),
                    "cumulative_uncollected_tons_km2": round(cum_uncollected, 2),
                    "legacy_stock_tons_km2": round(stock_fast + stock_slow, 2),
                    "fod_decay_flux_t_km2_yr": round(decay_flux, 2),
                    "legacy_decay_index": round(legacy_idx, 4),
                    "emission": round(ghg_ridge, 4),
                    "emission_lfg_adjusted": round(ghg_lfg, 4),
                    "emission_with_legacy": round(ghg_legacy, 4),
                    "cumulative_ghg_t_km2": round(cum_ghg_lfg, 2),
                    "pm25_kg_km2_yr": round(pm25, 3),
                    "pm25_peak_month_rate_kg_km2_yr": round(pm25 * peak_mult, 3),
                    "cumulative_pm25_kg_km2": round(cum_pm25, 2),
                }
            )

        return SimulationResult(
            location=location,
            climate=climate,
            scenario_name=scenario_name,
            years_to_tipping_point=self._compute_crossing(series, self.tipping_point, "emission"),
            years_to_tipping_point_lfg_adjusted=self._compute_crossing(series, self.tipping_point, "emission_lfg_adjusted"),
            years_to_early_warning=self._compute_crossing(series, self.early_warning, "emission_lfg_adjusted"),
            monthly_seasonal_weights=seasonal_wave,
            trajectory=series,
        )

    def to_summary_dict(self, res: SimulationResult) -> dict[str, Any]:
        return {
            "location": asdict(res.location),
            "climate": asdict(res.climate),
            "scenario_name": res.scenario_name,
            "years_to_tipping_point": res.years_to_tipping_point,
            "years_to_tipping_point_lfg_adjusted": res.years_to_tipping_point_lfg_adjusted,
            "years_to_early_warning": res.years_to_early_warning,
            "monthly_seasonal_weights": res.monthly_seasonal_weights,
            "year0": res.trajectory[0],
            "year15": res.trajectory[-1],
            "trajectory": res.trajectory,
        }
