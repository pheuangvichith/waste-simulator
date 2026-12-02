"""Single Source of Truth for physical constants, IPCC 2019 Vol. 5 parameters, and field presets."""

from __future__ import annotations

from dataclasses import dataclass

MODEL_VERSION: str = "2.2.0"
SCHEMA_VERSION: str = "2.2.0"

FRACTION_ORDER: tuple[str, ...] = (
    "food",
    "garden",
    "paper",
    "wood",
    "textiles",
    "plastic",
    "other_inert",
)
BIODEGRADABLE_POOLS: tuple[str, ...] = ("food", "garden", "paper", "wood", "textiles")
BIO_ORGANIC_POOLS: tuple[str, ...] = ("food", "garden")

GWP_PROFILES: dict[str, dict[str, float]] = {
    # AR5 follows UNFCCC / EDGAR inventory reporting convention (excludes AR5 Table 8.A.1 fossil CH4=30)
    "AR5": {"ch4_biogenic": 28.0, "ch4_fossil": 28.0, "n2o": 265.0},
    # AR6 follows IPCC AR6 WGI Errata (Oct 2025) GWP100 values
    "AR6": {"ch4_biogenic": 25.3, "ch4_fossil": 28.1, "n2o": 267.0},
}


@dataclass(frozen=True)
class WasteFractionParams:
    """IPCC 2019 Vol. 5 Ch. 2 Table 2.4 & Ch. 3 Table 3.0 per-fraction physical parameters."""

    dm: float       # dry matter fraction (wet -> dry basis)
    doc_wet: float  # degradable organic carbon on wet weight (t C / t wet waste)
    doc_f: float    # fraction of DOC dissimilated (IPCC 2019 Table 3.0)
    cf: float       # carbon fraction of dry matter (t C / t dry waste)
    fcf: float      # fossil carbon fraction of total C (0 = biogenic, 1 = fossil)


# IPCC 2019 Vol. 5 Table 2.4 (NR from 2006) & Table 3.0 (waste-specific DOCf)
WASTE_FRACTIONS: dict[str, WasteFractionParams] = {
    "food": WasteFractionParams(dm=0.40, doc_wet=0.15, doc_f=0.70, cf=0.38, fcf=0.00),
    "garden": WasteFractionParams(dm=0.40, doc_wet=0.20, doc_f=0.70, cf=0.49, fcf=0.00),
    "paper": WasteFractionParams(dm=0.90, doc_wet=0.40, doc_f=0.50, cf=0.46, fcf=0.01),
    "wood": WasteFractionParams(dm=0.85, doc_wet=0.43, doc_f=0.10, cf=0.50, fcf=0.00),
    "textiles": WasteFractionParams(dm=0.80, doc_wet=0.24, doc_f=0.50, cf=0.50, fcf=0.20),
    "plastic": WasteFractionParams(dm=1.00, doc_wet=0.00, doc_f=0.00, cf=0.75, fcf=1.00),
    "other_inert": WasteFractionParams(dm=1.00, doc_wet=0.00, doc_f=0.00, cf=0.00, fcf=0.00),
}

# IPCC 2019 Refinement Table 3.1 Methane Correction Factors (MCF)
MCF_DEFAULTS: dict[str, float] = {
    "managed_anaerobic": 1.00,
    "managed_semi_aerobic_well": 0.50,
    "managed_semi_aerobic_poor": 0.70,
    "managed_active_aeration_well": 0.40,
    "managed_active_aeration_poor": 0.70,
    "unmanaged_deep": 0.80,
    "unmanaged_shallow": 0.40,
    "uncategorized": 0.60,
}

# IPCC 2006 / 2019 Table 3.2 Oxidation Factor (OX)
OX_DEFAULTS: dict[str, float] = {
    "managed_covered": 0.10,
    "unmanaged": 0.00,
}

# IPCC 2006 / 2019 Table 3.3 First-Order Decay constants k (/yr)
IPCC_K_RATES: dict[str, dict[str, float]] = {
    "tropical_wet": {"food": 0.400, "garden": 0.170, "paper": 0.070, "wood": 0.035, "textiles": 0.070},
    "tropical_dry": {"food": 0.085, "garden": 0.065, "paper": 0.045, "wood": 0.025, "textiles": 0.045},
    "temperate_boreal_wet": {"food": 0.185, "garden": 0.100, "paper": 0.060, "wood": 0.030, "textiles": 0.060},
    "temperate_boreal_dry": {"food": 0.060, "garden": 0.050, "paper": 0.040, "wood": 0.020, "textiles": 0.040},
}

# IPCC 2006 Ch. 4 Table 4.1 + Corrigenda (2019 NR), wet-weight basis (t gas / t wet waste treated)
BIO_TREATMENT_EF: dict[str, float] = {
    "compost_ch4_t_per_t_wet": 0.004,
    "compost_n2o_t_per_t_wet": 0.00024,
    "ad_ch4_t_per_t_wet": 0.0008,
    "ad_n2o_t_per_t_wet": 0.0,
}

# IPCC 2019 Ch. 5 Table 5.2 (open burn OF raised 0.58 -> 0.71), Sec. 5.4.2 (wet CH4, continuous-stoker WTE default), Table 5.6 (dry N2O)
THERMAL_EF: dict[str, float] = {
    "open_burn_of": 0.71,
    "wte_of": 1.00,
    "open_burn_ch4_t_per_t_wet": 0.0065,
    "open_burn_n2o_t_per_t_dry": 0.00015,
    "wte_ch4_t_per_t_wet": 0.0000002,
    "wte_n2o_t_per_t_wet": 0.00005,
}

# Wiedinmyer et al. (2014) / Akagi et al. (2011) / Christian et al. (2010) open-burning EFs (kg pollutant / ton DRY waste burned, sum_f m_f * dm_f)
AIR_OPEN_BURN_EF_KG_PER_TON: dict[str, float] = {
    "pm25": 9.8,
    "pm10": 11.9,
    "bc": 0.65,
    "co": 38.0,
}
# Open-burning PM2.5 emission factor sensitivity bounds (kg/t DRY burned):
# Low flaming ~7.0 vs baseline dry-mass 9.8 (Wiedinmyer et al. 2014) vs high damp/smoldering sensitivity ~25.0 (Jayarathne et al. 2018; Stockwell et al. 2016)
PM25_OPEN_BURN_EF_RANGE_KG_PER_TON: dict[str, float] = {
    "low_flaming": 7.0,
    "base_wiedinmyer": 9.8,
    "high_smoldering_damp": 25.0,
}
# Screening-level controlled-stack WTE PM2.5 nominal default (varies by APCD/ESP/baghouse technology)
WTE_PM25_KG_PER_TON: float = 0.02

F_CH4: float = 0.50
C_TO_CH4: float = 16.0 / 12.0
C_TO_CO2: float = 44.0 / 12.0

# IPCC Vol. 5 Table 2.3 income-tier composition fallbacks when sub-fractions are missing (each sums to 1.0)
INCOME_FALLBACK_COMPOSITION: dict[str, dict[str, float]] = {
    "LIC": {"food": 0.44, "garden": 0.14, "paper": 0.07, "wood": 0.05, "textiles": 0.03, "plastic": 0.09, "other_inert": 0.18},
    "LMC": {"food": 0.42, "garden": 0.12, "paper": 0.11, "wood": 0.05, "textiles": 0.03, "plastic": 0.12, "other_inert": 0.15},
    "UMC": {"food": 0.36, "garden": 0.12, "paper": 0.17, "wood": 0.05, "textiles": 0.04, "plastic": 0.13, "other_inert": 0.13},
    "HIC": {"food": 0.27, "garden": 0.13, "paper": 0.25, "wood": 0.05, "textiles": 0.04, "plastic": 0.12, "other_inert": 0.14},
}

# Real Vientiane field & legacy comparison presets (GGGI 2021, JICA 2019-2023, WB PWMP P510198 2024-2025)
VIENTIANE_PRESETS: dict[str, dict[str, object]] = {
    "vientiane_prefecture_field_2024": {
        "name": "Vientiane Capital Prefecture (Field 2024: GGGI/JICA/WB PWMP)",
        "spatial_scale": "metro_prefecture",
        "area_km2": 3920.0,
        "landfill_inside_boundary": True,
        "population": 1_028_914,
        "msw_tons_per_day": 1167.0,
        "growth_rate": 0.035,
        "per_capita_growth": 0.012,
        "hist_growth_rate": 0.035,
        "climate_preset": "vientiane_tropical_wet",
        "composition": {
            "food": 0.443,
            "garden": 0.167,
            "wood": 0.060,
            "paper": 0.088,
            "textiles": 0.040,
            "plastic": 0.121,
            "other_inert": 0.081,
        },
        "formal_collection_rate": 0.40,
        "informal_capture": {"plastic": 0.35, "paper": 0.30, "other_inert": 0.30, "textiles": 0.10},
        "food_animal_feed_share": 0.0,
        "compost_share_of_collected_bio": 0.0,
        "ad_share_of_collected_bio": 0.0,
        "wte_share_of_collected_residual": 0.0,
        "open_burn_share_of_uncollected": 0.55,
        "overflow_burn_share": 0.25,
        "km32_remaining_capacity_tons": 1_050_000.0,
        "landfill_mcf_key": "unmanaged_deep",
        "landfill_ox_key": "unmanaged",
        "lfg_capture_efficiency": 0.0,
        "source": "GGGI Vientiane Strategy (2021/2024 proj.), JICA Survey, WB PWMP P510198 (2024-2025)",
        "provenance_notes": {
            "measured_or_published": "Prefecture area 3,920 km2, GGGI 2024 proj. 1,167 t/d & 1,028,914 pop; GGGI 2020 31% hh contracted, PWMP 44% reaching KM32 at ~400 t/d (5-7 yr = 0.73-1.02 Mt); GGGI 44.3% food, 22.7% combined garden+wood.",
            "scenario_assumptions": "Post-recovery formal_collection_rate=0.40; KM32 remaining=1.05 Mt upper-range scenario assumption; garden/wood split (0.167/0.060); textiles=0.04; open_burn_share=0.55; Phase-2 1.50 Mt Yr2 (vs PWMP 1.15M m3 design).",
        },
    },
    "vientiane_urban_core_field_2024": {
        "name": "Vientiane 4-District Urban Core (Field 2024, Scope 3 KM32 Export)",
        "spatial_scale": "urban_district",
        "area_km2": 348.0,
        "landfill_inside_boundary": False,
        "population": 380_000,
        "msw_tons_per_day": 431.0,
        "growth_rate": 0.035,
        "per_capita_growth": 0.012,
        "hist_growth_rate": 0.035,
        "climate_preset": "vientiane_tropical_wet",
        "composition": {
            "food": 0.443,
            "garden": 0.167,
            "wood": 0.060,
            "paper": 0.088,
            "textiles": 0.040,
            "plastic": 0.121,
            "other_inert": 0.081,
        },
        "formal_collection_rate": 0.65,
        "informal_capture": {"plastic": 0.35, "paper": 0.30, "other_inert": 0.30, "textiles": 0.10},
        "food_animal_feed_share": 0.0,
        "compost_share_of_collected_bio": 0.0,
        "ad_share_of_collected_bio": 0.0,
        "wte_share_of_collected_residual": 0.0,
        "open_burn_share_of_uncollected": 0.55,
        "overflow_burn_share": 0.25,
        "km32_remaining_capacity_tons": 390_000.0,
        "landfill_mcf_key": "unmanaged_deep",
        "landfill_ox_key": "unmanaged",
        "lfg_capture_efficiency": 0.0,
        "source": "4-District Urban Core scaled from GGGI 2024 & PWMP 49% inner-city service coverage; Scope 3 export to KM32",
        "provenance_notes": {
            "measured_or_published": "4-district area ~348 km2; PWMP inner-city service coverage 49%.",
            "scenario_assumptions": "431 t/d scaled by 380,000/1,028,914 of prefecture GGGI load; post-recovery collection=0.65; proportional KM32 cap allocation=390,000 t.",
        },
    },
    "vientiane_wb2015_legacy": {
        "name": "Vientiane Capital (WB What a Waste 2.0 2015 Baseline)",
        "spatial_scale": "metro_prefecture",
        "area_km2": 3920.0,
        "landfill_inside_boundary": True,
        "population": 997_000,
        "msw_tons_per_day": 637.0,
        "growth_rate": 0.03543,
        "per_capita_growth": 0.012,
        "hist_growth_rate": 0.035,
        "climate_preset": "vientiane_tropical_wet",
        "composition": {
            "food": 0.34,
            "garden": 0.30,
            "wood": 0.00,
            "paper": 0.07,
            "textiles": 0.00,
            "plastic": 0.12,
            "other_inert": 0.17,
        },
        "formal_collection_rate": 0.48,
        "informal_capture": {"plastic": 0.25, "paper": 0.20, "other_inert": 0.20, "textiles": 0.0},
        "food_animal_feed_share": 0.0,
        "compost_share_of_collected_bio": 0.0,
        "ad_share_of_collected_bio": 0.0,
        "wte_share_of_collected_residual": 0.0,
        "open_burn_share_of_uncollected": 0.45,
        "overflow_burn_share": 0.25,
        "km32_remaining_capacity_tons": None,
        "landfill_mcf_key": "unmanaged_deep",
        "landfill_ox_key": "unmanaged",
        "lfg_capture_efficiency": 0.0,
        "source": "World Bank What a Waste 2.0 / 2011 Vientiane study historical baseline (v1.7 bridge reference)",
        "provenance_notes": {
            "measured_or_published": "637 t/d legacy study load; 48% service coverage.",
            "scenario_assumptions": "Open-burn 45% proxy; unbounded landfill capacity.",
        },
    },
}
