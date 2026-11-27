"""Portable Climate & Location-Adaptive Solid Waste Emission Engine + IPCC Tier-2 FOD."""

from .geo_waste_engine import (
    CLIMATE_PROFILES,
    ClimatePhysicsProfile,
    GeoWasteEngine,
    LocationProfile,
    SimulationResult,
    classify_climate_zone,
)
from .ipcc_fod_process import (
    IPCCProcessConfig,
    simulate_ipcc_tier2_fod,
)

__all__ = [
    "CLIMATE_PROFILES",
    "ClimatePhysicsProfile",
    "GeoWasteEngine",
    "IPCCProcessConfig",
    "LocationProfile",
    "SimulationResult",
    "classify_climate_zone",
    "simulate_ipcc_tier2_fod",
]
