"""Unified Closed-Loop Dynamic Waste Simulator (v2.0, IPCC 2019 Vol. 5 + Field KM32 + Apte Box Model)."""

from .benchmark import (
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
    fetch_climatetrace_country_waste,
    fetch_nasa_power_climate,
    load_climatetrace_snapshot,
    parse_nasa_power_climatology,
    save_climatetrace_snapshot,
)
from .mass_balance import MassAllocation, TreatmentRouting, allocate_waste_mass, validate_composition

__all__ = [
    "CLIMATE_PRESETS",
    "ClimateProfile",
    "CityProfile",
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
    "classify_ipcc_climate",
    "compute_box_model_pm25_increment",
    "compute_dry_season_peak_box_pm25",
    "compute_multi_denominator_profile",
    "fetch_climatetrace_country_waste",
    "fetch_nasa_power_climate",
    "get_decay_rates",
    "load_climatetrace_snapshot",
    "parse_nasa_power_climatology",
    "save_climatetrace_snapshot",
    "triangulate_laos_inventories",
    "validate_composition",
    "validate_physics_against_126_countries",
]
