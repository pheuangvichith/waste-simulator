"""Unified Closed-Loop Dynamic Waste Simulator (v2.0, IPCC 2019 Vol. 5 + Field KM32 + Apte Box Model)."""

from .benchmark import (
    compare_climate_sources_126,
    compute_multi_denominator_profile,
    triangulate_laos_inventories,
    validate_physics_against_126_countries,
)
from .climate import (
    CLIMATE_PRESETS,
    ClimateProfile,
    classify_ipcc_climate,
    compute_box_model_pm25_increment,
    compute_dry_season_peak_box_pm25,
    get_decay_rates,
)
from .config import (
    GWP_PROFILES,
    INCOME_FALLBACK_COMPOSITION,
    PM25_OPEN_BURN_EF_RANGE_KG_PER_TON,
    VIENTIANE_PRESETS,
    WASTE_FRACTIONS,
)
from .dynamics import CityProfile, PolicyScenario, SimulationOutput, VIENTIANE_SCENARIOS, WasteDynamicModel
from .external_data import (
    EUROSTAT_ISO3_TO_GEO,
    climate_profile_from_cache_entry,
    fetch_climatetrace_country_waste,
    fetch_eurostat_landfill_history,
    fetch_nasa_power_batch,
    fetch_nasa_power_climate,
    load_climatetrace_snapshot,
    load_eurostat_cache,
    load_nasa_power_cache,
    parse_nasa_power_climatology,
    save_climatetrace_snapshot,
    save_eurostat_cache,
    save_nasa_power_cache,
)
from .mass_balance import MassAllocation, TreatmentRouting, allocate_waste_mass, validate_composition
from .global_cities import GLOBAL_10_CITY_SPECS, build_global_10_city_profiles, run_global_10_city_stress_test
from .sensitivity import run_oat_tornado, run_rank_sensitivity

__all__ = [
    "CLIMATE_PRESETS",
    "ClimateProfile",
    "CityProfile",
    "EUROSTAT_ISO3_TO_GEO",
    "GLOBAL_10_CITY_SPECS",
    "GWP_PROFILES",
    "INCOME_FALLBACK_COMPOSITION",
    "MassAllocation",
    "PM25_OPEN_BURN_EF_RANGE_KG_PER_TON",
    "PolicyScenario",
    "SimulationOutput",
    "TreatmentRouting",
    "VIENTIANE_PRESETS",
    "VIENTIANE_SCENARIOS",
    "WASTE_FRACTIONS",
    "WasteDynamicModel",
    "allocate_waste_mass",
    "build_global_10_city_profiles",
    "classify_ipcc_climate",
    "climate_profile_from_cache_entry",
    "compare_climate_sources_126",
    "compute_box_model_pm25_increment",
    "compute_dry_season_peak_box_pm25",
    "compute_multi_denominator_profile",
    "fetch_climatetrace_country_waste",
    "fetch_eurostat_landfill_history",
    "fetch_nasa_power_batch",
    "fetch_nasa_power_climate",
    "get_decay_rates",
    "load_climatetrace_snapshot",
    "load_eurostat_cache",
    "load_nasa_power_cache",
    "parse_nasa_power_climatology",
    "run_oat_tornado",
    "run_global_10_city_stress_test",
    "run_rank_sensitivity",
    "save_climatetrace_snapshot",
    "save_eurostat_cache",
    "save_nasa_power_cache",
    "triangulate_laos_inventories",
    "validate_composition",
    "validate_physics_against_126_countries",
]
