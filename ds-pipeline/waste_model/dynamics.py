"""Unified closed-loop dynamic waste-emission engine (IPCC 2019 Vol. 5 + capacity feedback + Layer-2 box model)."""

from __future__ import annotations

import json
import math
from collections.abc import Callable
from dataclasses import asdict, dataclass, field, replace
from pathlib import Path
from typing import Any

import numpy as np

from .climate import (
    CLIMATE_PRESETS,
    ClimateProfile,
    compute_box_model_pm25_increment,
    compute_dry_season_peak_box_pm25,
    get_decay_rates,
)
from .config import (
    AIR_OPEN_BURN_EF_KG_PER_TON,
    BIO_TREATMENT_EF,
    BIODEGRADABLE_POOLS,
    C_TO_CH4,
    C_TO_CO2,
    F_CH4,
    FRACTION_ORDER,
    GWP_PROFILES,
    MCF_DEFAULTS,
    OX_DEFAULTS,
    PM25_OPEN_BURN_EF_RANGE_KG_PER_TON,
    THERMAL_EF,
    VIENTIANE_PRESETS,
    WASTE_FRACTIONS,
    WTE_PM25_KG_PER_TON,
)
from .mass_balance import TreatmentRouting, allocate_waste_mass, validate_composition


def _interp_alpha(t: int, ramp_years: int, mode: str) -> float:
    if ramp_years <= 0:
        return 1.0 if t > 0 else 0.0
    if t <= 0:
        return 0.0
    if t >= ramp_years:
        return 1.0
    x = t / float(ramp_years)
    if mode == "linear":
        return x
    if mode == "s_curve":
        k_steep = 6.0
        s0 = 1.0 / (1.0 + math.exp(0.5 * k_steep))
        s1 = 1.0 / (1.0 + math.exp(-0.5 * k_steep))
        st = 1.0 / (1.0 + math.exp(-k_steep * (x - 0.5)))
        return float(min(max((st - s0) / (s1 - s0), 0.0), 1.0))
    raise ValueError(f"Unknown ramp_mode {mode!r}; expected 'linear' or 's_curve'")


def _effective_remaining_capacity(
    expanded_applied: bool,
    closure_policy: str,
    legacy_closed: bool,
    legacy_rem_cap: float | None,
    sanitary_rem_cap: float | None,
) -> float | None:
    if not expanded_applied:
        return legacy_rem_cap
    if closure_policy == "close_on_expansion" or legacy_closed:
        return sanitary_rem_cap
    if legacy_rem_cap is None or sanitary_rem_cap is None:
        return None
    return legacy_rem_cap + sanitary_rem_cap


def _lerp(a: float, b: float, alpha: float) -> float:
    return a + alpha * (b - a)


@dataclass(frozen=True)
class CityProfile:
    """City/prefecture waste baseline configuration."""

    preset_id: str
    name: str
    spatial_scale: str
    area_km2: float
    population: int
    msw_tons_per_day: float
    composition: dict[str, float]
    base_routing: TreatmentRouting
    climate: ClimateProfile
    growth_rate: float = 0.035
    per_capita_growth: float = 0.012
    hist_growth_rate: float = 0.035
    landfill_inside_boundary: bool = True
    landfill_remaining_capacity_tons: float | None = None
    landfill_mcf_key: str = "unmanaged_deep"
    landfill_ox_key: str = "unmanaged"
    base_lfg_capture_efficiency: float = 0.0
    open_dump_mcf_key: str = "unmanaged_shallow"
    provenance: dict[str, Any] = field(default_factory=dict)

    @classmethod
    def from_preset(cls, preset_id: str) -> "CityProfile":
        if preset_id not in VIENTIANE_PRESETS:
            raise KeyError(f"Unknown preset '{preset_id}'. Available: {list(VIENTIANE_PRESETS)}")
        cfg: dict[str, Any] = VIENTIANE_PRESETS[preset_id]
        routing = TreatmentRouting(
            formal_collection_rate=float(cfg["formal_collection_rate"]),
            informal_capture={str(k): float(v) for k, v in dict(cfg["informal_capture"]).items()},
            food_animal_feed_share=float(cfg["food_animal_feed_share"]),
            compost_share_of_collected_bio=float(cfg["compost_share_of_collected_bio"]),
            ad_share_of_collected_bio=float(cfg["ad_share_of_collected_bio"]),
            wte_share_of_collected_residual=float(cfg["wte_share_of_collected_residual"]),
            open_burn_share_of_uncollected=float(cfg["open_burn_share_of_uncollected"]),
            overflow_burn_share=float(cfg["overflow_burn_share"]),
        )
        cap = cfg["km32_remaining_capacity_tons"]
        prov = dict(cfg.get("provenance_notes", {})) if isinstance(cfg.get("provenance_notes"), dict) else {}
        if "source" in cfg:
            prov["source"] = str(cfg["source"])
        return cls(
            preset_id=preset_id,
            name=str(cfg["name"]),
            spatial_scale=str(cfg["spatial_scale"]),
            area_km2=float(cfg["area_km2"]),
            population=int(cfg["population"]),
            msw_tons_per_day=float(cfg["msw_tons_per_day"]),
            composition=validate_composition(dict(cfg["composition"])),
            base_routing=routing,
            climate=CLIMATE_PRESETS[str(cfg["climate_preset"])],
            growth_rate=float(cfg["growth_rate"]),
            per_capita_growth=float(cfg["per_capita_growth"]),
            hist_growth_rate=float(cfg["hist_growth_rate"]),
            landfill_inside_boundary=bool(cfg["landfill_inside_boundary"]),
            landfill_remaining_capacity_tons=float(cap) if cap is not None else None,
            landfill_mcf_key=str(cfg["landfill_mcf_key"]),
            landfill_ox_key=str(cfg["landfill_ox_key"]),
            base_lfg_capture_efficiency=float(cfg["lfg_capture_efficiency"]),
            provenance=prov,
        )

    @classmethod
    def from_json(
        cls,
        path: Path | str,
        climate_override: ClimateProfile | None = None,
    ) -> "CityProfile":
        """Load a relocatable city configuration from JSON, with optional ClimateProfile override."""
        raw: dict[str, Any] = json.loads(Path(path).read_text(encoding="utf-8"))
        routing_raw: dict[str, Any] = dict(raw.get("routing", raw))
        routing = TreatmentRouting(
            formal_collection_rate=float(routing_raw["formal_collection_rate"]),
            informal_capture={
                str(k): float(v) for k, v in dict(routing_raw.get("informal_capture", {})).items()
            },
            food_animal_feed_share=float(routing_raw.get("food_animal_feed_share", 0.0)),
            compost_share_of_collected_bio=float(routing_raw.get("compost_share_of_collected_bio", 0.0)),
            ad_share_of_collected_bio=float(routing_raw.get("ad_share_of_collected_bio", 0.0)),
            wte_share_of_collected_residual=float(routing_raw.get("wte_share_of_collected_residual", 0.0)),
            open_burn_share_of_uncollected=float(routing_raw.get("open_burn_share_of_uncollected", 0.0)),
            overflow_burn_share=float(routing_raw.get("overflow_burn_share", 0.25)),
            aerobic_scattered_share_of_uncollected=float(
                routing_raw.get("aerobic_scattered_share_of_uncollected", 0.0)
            ),
        )

        if climate_override is not None:
            climate = climate_override
        elif isinstance(raw.get("climate"), dict):
            c_dict = dict(raw["climate"])
            if "monthly_precip_mm_day" in c_dict and c_dict["monthly_precip_mm_day"] is not None:
                c_dict["monthly_precip_mm_day"] = tuple(float(x) for x in c_dict["monthly_precip_mm_day"])
            climate = ClimateProfile(**c_dict)
        else:
            cp_key = str(raw["climate_preset"])
            if cp_key not in CLIMATE_PRESETS:
                raise KeyError(f"Unknown climate_preset '{cp_key}'. Available: {list(CLIMATE_PRESETS)}")
            climate = CLIMATE_PRESETS[cp_key]

        cap = raw.get("landfill_remaining_capacity_tons", raw.get("km32_remaining_capacity_tons"))
        raw_prov = raw.get("provenance", raw.get("provenance_notes", {}))
        prov = dict(raw_prov) if isinstance(raw_prov, dict) else {}
        if "source" in raw:
            prov["source"] = str(raw["source"])
        return cls(
            preset_id=str(raw.get("preset_id", Path(path).stem)),
            name=str(raw["name"]),
            spatial_scale=str(raw.get("spatial_scale", "urban_district")),
            area_km2=float(raw["area_km2"]),
            population=int(raw["population"]),
            msw_tons_per_day=float(raw["msw_tons_per_day"]),
            composition=validate_composition(dict(raw["composition"])),
            base_routing=routing,
            climate=climate,
            growth_rate=float(raw.get("growth_rate", 0.035)),
            per_capita_growth=float(raw.get("per_capita_growth", 0.012)),
            hist_growth_rate=float(raw.get("hist_growth_rate", 0.035)),
            landfill_inside_boundary=bool(raw.get("landfill_inside_boundary", True)),
            landfill_remaining_capacity_tons=float(cap) if cap is not None else None,
            landfill_mcf_key=str(raw.get("landfill_mcf_key", "unmanaged_deep")),
            landfill_ox_key=str(raw.get("landfill_ox_key", "unmanaged")),
            base_lfg_capture_efficiency=float(
                raw.get("base_lfg_capture_efficiency", raw.get("lfg_capture_efficiency", 0.0))
            ),
            open_dump_mcf_key=str(raw.get("open_dump_mcf_key", "unmanaged_shallow")),
            provenance=prov,
        )

    def to_dict(self) -> dict[str, Any]:
        """Serialize CityProfile cleanly to JSON-compatible dict."""
        return asdict(self)


@dataclass(frozen=True)
class PolicyScenario:
    """Dynamic policy transition and optional landfill upgrade schedule."""

    scenario_id: str
    label: str
    target_routing: TreatmentRouting
    ramp_years: int = 5
    ramp_mode: str = "s_curve"
    growth_rate: float | None = None
    per_capita_growth: float | None = None
    capacity_expansion_year: int | None = None
    expansion_capacity_tons: float = 0.0
    expansion_mcf_key: str | None = None
    expansion_ox_key: str | None = None
    target_lfg_capture_efficiency: float = 0.0
    lfg_ramp_years: int = 3
    legacy_capping_lfg_efficiency: float = 0.0
    legacy_capping_ox_key: str | None = None
    legacy_closure_policy: str = "fill_legacy_first"


VIENTIANE_SCENARIOS: dict[str, PolicyScenario] = {
    "bau_km32_overflow": PolicyScenario(
        scenario_id="bau_km32_overflow",
        label="BAU (KM32 Hits Capacity & Overflows)",
        target_routing=TreatmentRouting(
            formal_collection_rate=0.40,
            informal_capture={"plastic": 0.35, "paper": 0.30, "other_inert": 0.30, "textiles": 0.10},
            open_burn_share_of_uncollected=0.55,
            overflow_burn_share=0.25,
        ),
        ramp_years=5,
        ramp_mode="linear",
    ),
    "pwmp_sanitary_no_lfg_trap": PolicyScenario(
        scenario_id="pwmp_sanitary_no_lfg_trap",
        label="PWMP Sanitary Expansion WITHOUT LFG Capture (+25% MCF Trap)",
        target_routing=TreatmentRouting(
            formal_collection_rate=0.55,
            informal_capture={"plastic": 0.35, "paper": 0.30, "other_inert": 0.30, "textiles": 0.10},
            open_burn_share_of_uncollected=0.50,
            overflow_burn_share=0.25,
        ),
        ramp_years=5,
        ramp_mode="s_curve",
        capacity_expansion_year=2,
        expansion_capacity_tons=1_500_000.0,
        expansion_mcf_key="managed_anaerobic",
        expansion_ox_key="managed_covered",
        target_lfg_capture_efficiency=0.0,
    ),
    "pwmp_sanitary_with_lfg": PolicyScenario(
        scenario_id="pwmp_sanitary_with_lfg",
        label="PWMP Sanitary Expansion WITH 50% LFG Capture + Legacy Capping (20%)",
        target_routing=TreatmentRouting(
            formal_collection_rate=0.55,
            informal_capture={"plastic": 0.35, "paper": 0.30, "other_inert": 0.30, "textiles": 0.10},
            open_burn_share_of_uncollected=0.45,
            overflow_burn_share=0.25,
        ),
        ramp_years=5,
        ramp_mode="s_curve",
        capacity_expansion_year=2,
        expansion_capacity_tons=1_500_000.0,
        expansion_mcf_key="managed_anaerobic",
        expansion_ox_key="managed_covered",
        target_lfg_capture_efficiency=0.50,
        lfg_ramp_years=3,
        legacy_capping_lfg_efficiency=0.20,
        legacy_capping_ox_key="managed_covered",
    ),
    "integrated_policy_action": PolicyScenario(
        scenario_id="integrated_policy_action",
        label="Integrated Policy (Collection 80%, Compost+AD 35%, Burn 10%, PWMP+LFG)",
        target_routing=TreatmentRouting(
            formal_collection_rate=0.80,
            informal_capture={"plastic": 0.45, "paper": 0.40, "other_inert": 0.40, "textiles": 0.20},
            compost_share_of_collected_bio=0.25,
            ad_share_of_collected_bio=0.10,
            open_burn_share_of_uncollected=0.10,
            overflow_burn_share=0.15,
        ),
        ramp_years=6,
        ramp_mode="s_curve",
        per_capita_growth=0.005,
        capacity_expansion_year=2,
        expansion_capacity_tons=1_500_000.0,
        expansion_mcf_key="managed_anaerobic",
        expansion_ox_key="managed_covered",
        target_lfg_capture_efficiency=0.50,
        lfg_ramp_years=3,
        legacy_capping_lfg_efficiency=0.20,
        legacy_capping_ox_key="managed_covered",
    ),
    "integrated_zero_overflow": PolicyScenario(
        scenario_id="integrated_zero_overflow",
        label="Zero-Overflow Deep Diversion (Compost+AD 55%, WTE 25%, Phase-2 2.2Mt Cap)",
        target_routing=TreatmentRouting(
            formal_collection_rate=0.80,
            informal_capture={"plastic": 0.48, "paper": 0.45, "other_inert": 0.45, "textiles": 0.25},
            compost_share_of_collected_bio=0.35,
            ad_share_of_collected_bio=0.20,
            wte_share_of_collected_residual=0.25,
            open_burn_share_of_uncollected=0.08,
            overflow_burn_share=0.10,
        ),
        ramp_years=5,
        ramp_mode="s_curve",
        per_capita_growth=0.003,
        capacity_expansion_year=2,
        expansion_capacity_tons=2_200_000.0,
        expansion_mcf_key="managed_anaerobic",
        expansion_ox_key="managed_covered",
        target_lfg_capture_efficiency=0.55,
        lfg_ramp_years=3,
        legacy_capping_lfg_efficiency=0.20,
        legacy_capping_ox_key="managed_covered",
    ),
}


@dataclass
class SimulationOutput:
    """Deterministic simulation result across t=0..years."""

    city: CityProfile
    scenario_id: str
    gwp_profile: str
    trajectory: list[dict[str, Any]]
    first_overflow_year: int | None
    cumulative_ghg_t_co2e: float
    cumulative_scope1_ghg_t_co2e: float
    cumulative_scope3_ghg_t_co2e: float
    cumulative_pm25_tons: float
    cumulative_overflow_tons: float


class WasteDynamicModel:
    """Closed-loop dynamic IPCC 2019 Vol. 5 waste GHG + Wiedinmyer air + Box-model dispersion engine."""

    def __init__(
        self,
        gwp_profile: str = "AR5",
        spin_up_years: int = 100,
        spin_up_mode: str = "piecewise",
    ) -> None:
        if gwp_profile not in GWP_PROFILES:
            raise ValueError(f"Unknown gwp_profile {gwp_profile!r}; choose 'AR5' or 'AR6'")
        if spin_up_years < 0:
            raise ValueError(f"spin_up_years must be >= 0, got {spin_up_years}")
        if spin_up_mode not in ("piecewise", "constant"):
            raise ValueError(f"Unknown spin_up_mode {spin_up_mode!r}; choose 'piecewise' or 'constant'")
        self.gwp_profile = gwp_profile
        self.gwp = GWP_PROFILES[gwp_profile]
        self.spin_up_years = int(spin_up_years)
        self.spin_up_mode = spin_up_mode

    def _historical_msw_series(self, base_msw_yr: float, hist_growth_rate: float) -> dict[int, float]:
        """Reconstruct backward historical MSW (u = -spin_up_years..-1) without unbounded compounding."""
        if self.spin_up_years <= 0:
            return {}
        if self.spin_up_mode == "constant":
            return {
                u: base_msw_yr * ((1.0 + hist_growth_rate) ** u)
                for u in range(-self.spin_up_years, 0)
            }
        series: dict[int, float] = {}
        cur = base_msw_yr
        for u in range(-1, -self.spin_up_years - 1, -1):
            if u <= -55:
                g_u = 0.015
            elif u <= -25:
                g_u = min(max(hist_growth_rate, 0.005), 0.030)
            else:
                g_u = max(hist_growth_rate, 0.0)
            cur = cur / (1.0 + g_u)
            series[u] = cur
        return series

    def _interpolate_routing(
        self,
        base: TreatmentRouting,
        tgt: TreatmentRouting,
        alpha: float,
    ) -> TreatmentRouting:
        keys = set(base.informal_capture) | set(tgt.informal_capture)
        inf_cap = {
            k: _lerp(base.informal_capture.get(k, 0.0), tgt.informal_capture.get(k, 0.0), alpha)
            for k in keys
        }
        return TreatmentRouting(
            formal_collection_rate=_lerp(base.formal_collection_rate, tgt.formal_collection_rate, alpha),
            informal_capture=inf_cap,
            food_animal_feed_share=_lerp(base.food_animal_feed_share, tgt.food_animal_feed_share, alpha),
            compost_share_of_collected_bio=_lerp(
                base.compost_share_of_collected_bio, tgt.compost_share_of_collected_bio, alpha
            ),
            ad_share_of_collected_bio=_lerp(base.ad_share_of_collected_bio, tgt.ad_share_of_collected_bio, alpha),
            wte_share_of_collected_residual=_lerp(
                base.wte_share_of_collected_residual, tgt.wte_share_of_collected_residual, alpha
            ),
            open_burn_share_of_uncollected=_lerp(
                base.open_burn_share_of_uncollected, tgt.open_burn_share_of_uncollected, alpha
            ),
            overflow_burn_share=_lerp(base.overflow_burn_share, tgt.overflow_burn_share, alpha),
            aerobic_scattered_share_of_uncollected=_lerp(
                base.aerobic_scattered_share_of_uncollected,
                tgt.aerobic_scattered_share_of_uncollected,
                alpha,
            ),
        )

    def _compute_annual_instantaneous_fluxes(
        self,
        alloc: Any,
    ) -> dict[str, float]:
        """Compute IPCC 4.B bio, separated 4.C open burn + 1.A WTE Energy, biogenic memo, and dry-basis Wiedinmyer air EFs."""
        # 4.B Biological treatment (wet-weight EFs from IPCC Corrigenda Table 4.1)
        ch4_4b = (
            alloc.total_composted_tons * BIO_TREATMENT_EF["compost_ch4_t_per_t_wet"]
            + alloc.total_ad_tons * BIO_TREATMENT_EF["ad_ch4_t_per_t_wet"]
        )
        n2o_4b = (
            alloc.total_composted_tons * BIO_TREATMENT_EF["compost_n2o_t_per_t_wet"]
            + alloc.total_ad_tons * BIO_TREATMENT_EF["ad_n2o_t_per_t_wet"]
        )

        # Separated 4.C Open Burn (OF=0.71, wet CH4 on combustible mass, dry N2O) vs WTE Energy (OF=1.00)
        dry_burned_tons = 0.0
        c_total_ob = 0.0
        c_fossil_ob = 0.0
        m_comb_ob = 0.0
        c_total_wte = 0.0
        c_fossil_wte = 0.0
        m_comb_wte = 0.0

        of_burn = THERMAL_EF["open_burn_of"]
        of_wte = THERMAL_EF["wte_of"]
        for f in FRACTION_ORDER:
            wf = WASTE_FRACTIONS[f]
            mb = alloc.open_burned[f]
            mw = alloc.wte_incinerated[f]
            dry_burned_tons += mb * wf.dm
            if wf.cf > 0.0:
                m_comb_ob += mb
                c_ob_f = mb * wf.dm * wf.cf
                c_total_ob += c_ob_f
                c_fossil_ob += c_ob_f * wf.fcf

                m_comb_wte += mw
                c_wte_f = mw * wf.dm * wf.cf
                c_total_wte += c_wte_f
                c_fossil_wte += c_wte_f * wf.fcf

        # Carbon-weighted fossil vs biogenic CH4 split on combustible thermal streams (inert cf=0 emits 0 CH4)
        ch4_ob_total = m_comb_ob * THERMAL_EF["open_burn_ch4_t_per_t_wet"]
        f_fossil_ob = (c_fossil_ob / c_total_ob) if c_total_ob > 0.0 else 0.0
        ch4_ob_fossil = ch4_ob_total * f_fossil_ob
        ch4_ob_biogenic = ch4_ob_total * (1.0 - f_fossil_ob)

        ch4_wte_total = m_comb_wte * THERMAL_EF["wte_ch4_t_per_t_wet"]
        f_fossil_wte = (c_fossil_wte / c_total_wte) if c_total_wte > 0.0 else 0.0
        ch4_wte_fossil = ch4_wte_total * f_fossil_wte
        ch4_wte_biogenic = ch4_wte_total * (1.0 - f_fossil_wte)

        # Reconcile oxidized fossil CO2 against emitted fossil CH4 carbon (prevents double counting at OF=1.0)
        ch4_to_c = 12.0 / 16.0
        fossil_co2_ob = max(c_fossil_ob * of_burn - ch4_ob_fossil * ch4_to_c, 0.0) * C_TO_CO2
        fossil_co2_wte = max(c_fossil_wte * of_wte - ch4_wte_fossil * ch4_to_c, 0.0) * C_TO_CO2

        c_bio_ob = max(c_total_ob - c_fossil_ob, 0.0)
        c_bio_wte = max(c_total_wte - c_fossil_wte, 0.0)
        memo_biogenic_co2 = (
            max(c_bio_ob * of_burn - ch4_ob_biogenic * ch4_to_c, 0.0)
            + max(c_bio_wte * of_wte - ch4_wte_biogenic * ch4_to_c, 0.0)
        ) * C_TO_CO2

        n2o_ob = dry_burned_tons * THERMAL_EF["open_burn_n2o_t_per_t_dry"]
        n2o_wte = alloc.total_wte_tons * THERMAL_EF["wte_n2o_t_per_t_wet"]

        ghg_4c_open_burn = (
            fossil_co2_ob
            + ch4_ob_fossil * self.gwp["ch4_fossil"]
            + ch4_ob_biogenic * self.gwp["ch4_biogenic"]
            + n2o_ob * self.gwp["n2o"]
        )
        ghg_wte_energy = (
            fossil_co2_wte
            + ch4_wte_fossil * self.gwp["ch4_fossil"]
            + ch4_wte_biogenic * self.gwp["ch4_biogenic"]
            + n2o_wte * self.gwp["n2o"]
        )

        # Wiedinmyer et al. (2014) dry-mass open-burning EFs applied strictly to dry_burned_tons (sum_f m_f * dm_f)
        pm25_ob_kg = dry_burned_tons * AIR_OPEN_BURN_EF_KG_PER_TON["pm25"]
        pm25_wte_kg = alloc.total_wte_tons * WTE_PM25_KG_PER_TON
        pm25_kg = pm25_ob_kg + pm25_wte_kg
        pm10_kg = dry_burned_tons * AIR_OPEN_BURN_EF_KG_PER_TON["pm10"]
        bc_kg = dry_burned_tons * AIR_OPEN_BURN_EF_KG_PER_TON["bc"]
        co_kg = dry_burned_tons * AIR_OPEN_BURN_EF_KG_PER_TON["co"]

        return {
            "ghg_4b_co2e_t": ch4_4b * self.gwp["ch4_biogenic"] + n2o_4b * self.gwp["n2o"],
            "ghg_4c_open_burn_co2e_t": ghg_4c_open_burn,
            "ghg_wte_energy_co2e_t": ghg_wte_energy,
            "ghg_4c_co2e_t": ghg_4c_open_burn + ghg_wte_energy,
            "memo_biogenic_co2_t": memo_biogenic_co2,
            "dry_burned_tons": dry_burned_tons,
            "pm25_kg": pm25_kg,
            "pm25_ob_kg": pm25_ob_kg,
            "pm25_wte_kg": pm25_wte_kg,
            "pm10_kg": pm10_kg,
            "bc_kg": bc_kg,
            "co_kg": co_kg,
        }

    def simulate(
        self,
        city: CityProfile,
        scenario: PolicyScenario,
        years: int = 15,
        k_mult: float = 1.0,
        doc_f_mult: float = 1.0,
        open_burn_mult: float = 1.0,
        ef_pm25_mult: float = 1.0,
        growth_overrides: list[float] | None = None,
        historical_routing_fn: Callable[[int], TreatmentRouting] | None = None,
    ) -> SimulationOutput:
        """Run deterministic dynamic closed-loop IPCC 2019 simulation across t = 0..years."""
        k_rates = {p: v * k_mult for p, v in get_decay_rates(city.climate).items()}
        keep = {p: math.exp(-k_rates[p]) for p in BIODEGRADABLE_POOLS}
        decomp_frac = {p: 1.0 - keep[p] for p in BIODEGRADABLE_POOLS}

        mcf_lf_base = MCF_DEFAULTS[city.landfill_mcf_key]
        mcf_od = MCF_DEFAULTS[city.open_dump_mcf_key]
        ox_lf_base = OX_DEFAULTS[city.landfill_ox_key]
        mcf_sanitary = (
            MCF_DEFAULTS[scenario.expansion_mcf_key]
            if scenario.expansion_mcf_key is not None
            else mcf_lf_base
        )

        base_msw_yr = city.msw_tons_per_day * 365.0
        comp = validate_composition(city.composition)

        ddoc_lf_legacy = {p: 0.0 for p in BIODEGRADABLE_POOLS}
        ddoc_lf_sanitary = {p: 0.0 for p in BIODEGRADABLE_POOLS}
        ddoc_od = {p: 0.0 for p in BIODEGRADABLE_POOLS}

        if scenario.legacy_closure_policy not in ("fill_legacy_first", "close_on_expansion"):
            raise ValueError(
                f"Unknown legacy_closure_policy {scenario.legacy_closure_policy!r}; "
                "choose 'fill_legacy_first' or 'close_on_expansion'"
            )
        if not math.isfinite(scenario.expansion_capacity_tons) or scenario.expansion_capacity_tons < 0.0:
            raise ValueError(
                f"expansion_capacity_tons must be finite >= 0, got {scenario.expansion_capacity_tons!r}"
            )

        # Historical FOD spin-up into legacy cell stock (IPCC Vol. 5 Ch. 3 Eq. 3.2-3.4, 100 yrs)
        hist_msw = self._historical_msw_series(base_msw_yr, city.hist_growth_rate)
        for u in range(-self.spin_up_years, 0):
            m_u = hist_msw[u]
            routing_u = historical_routing_fn(u) if historical_routing_fn is not None else city.base_routing
            alloc_u = allocate_waste_mass(m_u, comp, routing_u, remaining_landfill_capacity_tons=None)
            for p in BIODEGRADABLE_POOLS:
                wf = WASTE_FRACTIONS[p]
                doc_f_eff = min(wf.doc_f * doc_f_mult, 1.0)
                ddoc_lf_legacy[p] = (
                    ddoc_lf_legacy[p] * keep[p]
                    + alloc_u.landfilled[p] * wf.doc_wet * doc_f_eff * mcf_lf_base
                )
                ddoc_od[p] = ddoc_od[p] * keep[p] + alloc_u.open_dumped[p] * wf.doc_wet * doc_f_eff * mcf_od

        g = city.growth_rate if scenario.growth_rate is None else scenario.growth_rate
        c = city.per_capita_growth if scenario.per_capita_growth is None else scenario.per_capita_growth

        legacy_rem_cap: float | None = city.landfill_remaining_capacity_tons
        sanitary_rem_cap: float | None = None
        expanded_applied = False
        legacy_closed = False
        legacy_closed_year: int | None = None
        first_overflow_year: int | None = None
        m_cur = base_msw_yr

        base_ob_ef = PM25_OPEN_BURN_EF_RANGE_KG_PER_TON["base_wiedinmyer"]
        ef_low_ratio = PM25_OPEN_BURN_EF_RANGE_KG_PER_TON["low_flaming"] / base_ob_ef
        ef_high_ratio = PM25_OPEN_BURN_EF_RANGE_KG_PER_TON["high_smoldering_damp"] / base_ob_ef

        traj: list[dict[str, Any]] = []
        cum_ghg = 0.0
        cum_s1 = 0.0
        cum_s3 = 0.0
        cum_pm25_t = 0.0
        cum_ov = 0.0

        for t in range(years + 1):
            if t > 0:
                if growth_overrides is not None:
                    m_cur = m_cur * max(1.0 + growth_overrides[t - 1], 0.05)
                else:
                    m_cur = m_cur * (1.0 + g) * (1.0 + c)

            # Scheduled capacity expansion / new sanitary cell commission (e.g. WB PWMP)
            if (
                not expanded_applied
                and scenario.capacity_expansion_year is not None
                and t >= scenario.capacity_expansion_year
            ):
                expanded_applied = True
                if scenario.legacy_closure_policy == "close_on_expansion":
                    legacy_rem_cap = 0.0
                    legacy_closed = True
                    legacy_closed_year = t
                    sanitary_rem_cap = float(scenario.expansion_capacity_tons)
                elif scenario.expansion_capacity_tons > 0.0 or legacy_rem_cap is not None:
                    sanitary_rem_cap = float(scenario.expansion_capacity_tons)

            if (
                expanded_applied
                and not legacy_closed
                and legacy_rem_cap is not None
                and legacy_rem_cap <= 1e-6
            ):
                legacy_closed = True
                legacy_closed_year = t

            # Separate LFG & OX for legacy unlined cell vs new sanitary engineered cell
            start_lfg = scenario.capacity_expansion_year if scenario.capacity_expansion_year is not None else 0
            if scenario.target_lfg_capture_efficiency > city.base_lfg_capture_efficiency and t >= start_lfg:
                a_san = _interp_alpha(t - start_lfg, scenario.lfg_ramp_years, "linear")
                lfg_sanitary_cur = _lerp(
                    city.base_lfg_capture_efficiency,
                    scenario.target_lfg_capture_efficiency,
                    a_san,
                )
            else:
                lfg_sanitary_cur = city.base_lfg_capture_efficiency

            if scenario.capacity_expansion_year is None:
                # Single-cell retrofit when no separate expansion cell exists
                lfg_legacy_cur = lfg_sanitary_cur
                ox_legacy_cur = (
                    OX_DEFAULTS[scenario.expansion_ox_key]
                    if scenario.expansion_ox_key is not None
                    else ox_lf_base
                )
            else:
                if (
                    legacy_closed
                    and legacy_closed_year is not None
                    and scenario.legacy_capping_lfg_efficiency > city.base_lfg_capture_efficiency
                    and t >= legacy_closed_year
                ):
                    a_leg = _interp_alpha(
                        t - legacy_closed_year,
                        scenario.lfg_ramp_years,
                        "linear",
                    )
                    lfg_legacy_cur = _lerp(
                        city.base_lfg_capture_efficiency,
                        scenario.legacy_capping_lfg_efficiency,
                        a_leg,
                    )
                else:
                    lfg_legacy_cur = city.base_lfg_capture_efficiency
                ox_legacy_cur = (
                    OX_DEFAULTS[scenario.legacy_capping_ox_key]
                    if (legacy_closed and scenario.legacy_capping_ox_key is not None)
                    else ox_lf_base
                )

            ox_sanitary_cur = (
                OX_DEFAULTS[scenario.expansion_ox_key]
                if (expanded_applied and scenario.expansion_ox_key is not None)
                else ox_lf_base
            )

            alpha_pol = _interp_alpha(t, scenario.ramp_years, scenario.ramp_mode)
            cur_routing = self._interpolate_routing(city.base_routing, scenario.target_routing, alpha_pol)
            if abs(open_burn_mult - 1.0) > 1e-12:
                burn_adj = min(max(cur_routing.open_burn_share_of_uncollected * open_burn_mult, 0.0), 1.0)
                scat_adj = min(cur_routing.aerobic_scattered_share_of_uncollected, max(1.0 - burn_adj, 0.0))
                cur_routing = TreatmentRouting(
                    formal_collection_rate=cur_routing.formal_collection_rate,
                    informal_capture=cur_routing.informal_capture,
                    food_animal_feed_share=cur_routing.food_animal_feed_share,
                    compost_share_of_collected_bio=cur_routing.compost_share_of_collected_bio,
                    ad_share_of_collected_bio=cur_routing.ad_share_of_collected_bio,
                    wte_share_of_collected_residual=cur_routing.wte_share_of_collected_residual,
                    open_burn_share_of_uncollected=burn_adj,
                    overflow_burn_share=cur_routing.overflow_burn_share,
                    aerobic_scattered_share_of_uncollected=scat_adj,
                )

            # Eq. 3.4: 1-year delay decomposition of prior-year DDOC stock (legacy & sanitary tracked separately)
            decomp_lf_legacy = {p: ddoc_lf_legacy[p] * decomp_frac[p] for p in BIODEGRADABLE_POOLS}
            decomp_lf_sanitary = {p: ddoc_lf_sanitary[p] * decomp_frac[p] for p in BIODEGRADABLE_POOLS}
            decomp_od = {p: ddoc_od[p] * decomp_frac[p] for p in BIODEGRADABLE_POOLS}

            total_rem_cap = _effective_remaining_capacity(
                expanded_applied,
                scenario.legacy_closure_policy,
                legacy_closed,
                legacy_rem_cap,
                sanitary_rem_cap,
            )

            # t=0 is baseline annual snapshot unless expansion is explicitly scheduled at year 0
            enforce_cap_now = (t > 0) or (expanded_applied and scenario.capacity_expansion_year == 0)
            cap_for_alloc = total_rem_cap if enforce_cap_now else None
            alloc = allocate_waste_mass(
                m_cur,
                comp,
                cur_routing,
                remaining_landfill_capacity_tons=cap_for_alloc,
            )
            total_lf = alloc.total_landfilled_tons
            if t == 0 and not enforce_cap_now:
                if expanded_applied and scenario.legacy_closure_policy == "close_on_expansion":
                    landfilled_legacy = 0.0
                    landfilled_sanitary = total_lf
                else:
                    landfilled_legacy = total_lf
                    landfilled_sanitary = 0.0
            elif not expanded_applied:
                landfilled_legacy = total_lf
                landfilled_sanitary = 0.0
                if legacy_rem_cap is not None:
                    legacy_rem_cap = max(legacy_rem_cap - landfilled_legacy, 0.0)
            elif legacy_closed or (legacy_rem_cap is not None and legacy_rem_cap <= 1e-6):
                landfilled_legacy = 0.0
                landfilled_sanitary = total_lf
                if sanitary_rem_cap is not None:
                    sanitary_rem_cap = max(sanitary_rem_cap - landfilled_sanitary, 0.0)
            elif legacy_rem_cap is not None:
                landfilled_legacy = min(total_lf, legacy_rem_cap)
                landfilled_sanitary = max(total_lf - landfilled_legacy, 0.0)
                legacy_rem_cap = max(legacy_rem_cap - landfilled_legacy, 0.0)
                if sanitary_rem_cap is not None:
                    sanitary_rem_cap = max(sanitary_rem_cap - landfilled_sanitary, 0.0)
            else:
                landfilled_legacy = total_lf
                landfilled_sanitary = 0.0

            if enforce_cap_now and alloc.landfill_overflow_tons > 1e-6 and first_overflow_year is None:
                first_overflow_year = t

            rem_cap = _effective_remaining_capacity(
                expanded_applied,
                scenario.legacy_closure_policy,
                legacy_closed,
                legacy_rem_cap,
                sanitary_rem_cap,
            )

            if total_lf > 1e-9:
                leg_frac = landfilled_legacy / total_lf
                mcf_lf_active = (landfilled_legacy * mcf_lf_base + landfilled_sanitary * mcf_sanitary) / total_lf
                lfg_active = (landfilled_legacy * lfg_legacy_cur + landfilled_sanitary * lfg_sanitary_cur) / total_lf
            else:
                leg_frac = 0.0 if (expanded_applied and legacy_closed) else 1.0
                mcf_lf_active = mcf_sanitary if (expanded_applied and legacy_closed) else mcf_lf_base
                lfg_active = lfg_sanitary_cur if (expanded_applied and legacy_closed) else lfg_legacy_cur
            san_frac = 1.0 - leg_frac

            # Eq. 3.2 & 3.3: deposit current year DDOC proportionally across legacy and sanitary stocks
            for p in BIODEGRADABLE_POOLS:
                wf = WASTE_FRACTIONS[p]
                doc_f_eff = min(wf.doc_f * doc_f_mult, 1.0)
                lf_dep = alloc.landfilled[p] * wf.doc_wet * doc_f_eff
                ddoc_lf_legacy[p] = ddoc_lf_legacy[p] * keep[p] + (lf_dep * leg_frac) * mcf_lf_base
                ddoc_lf_sanitary[p] = ddoc_lf_sanitary[p] * keep[p] + (lf_dep * san_frac) * mcf_sanitary
                ddoc_od[p] = ddoc_od[p] * keep[p] + alloc.open_dumped[p] * wf.doc_wet * doc_f_eff * mcf_od

            ch4_lf_leg_emit = max(sum(decomp_lf_legacy.values()) * F_CH4 * C_TO_CH4 * (1.0 - lfg_legacy_cur), 0.0) * (1.0 - ox_legacy_cur)
            ch4_lf_san_emit = max(sum(decomp_lf_sanitary.values()) * F_CH4 * C_TO_CH4 * (1.0 - lfg_sanitary_cur), 0.0) * (1.0 - ox_sanitary_cur)
            ch4_od_emit = sum(decomp_od.values()) * F_CH4 * C_TO_CH4

            ghg_4a_lf_leg_t = ch4_lf_leg_emit * self.gwp["ch4_biogenic"]
            ghg_4a_lf_san_t = ch4_lf_san_emit * self.gwp["ch4_biogenic"]
            ghg_4a_lf_t = ghg_4a_lf_leg_t + ghg_4a_lf_san_t
            ghg_4a_od_t = ch4_od_emit * self.gwp["ch4_biogenic"]
            ghg_4a_t = ghg_4a_lf_t + ghg_4a_od_t

            inst = self._compute_annual_instantaneous_fluxes(alloc)
            total_ghg_t = ghg_4a_t + inst["ghg_4b_co2e_t"] + inst["ghg_4c_co2e_t"]
            if city.landfill_inside_boundary:
                scope1_t = total_ghg_t
                scope3_t = 0.0
            else:
                scope3_t = ghg_4a_lf_t
                scope1_t = total_ghg_t - scope3_t

            pm25_ob_loading_km2 = (inst["pm25_ob_kg"] * ef_pm25_mult) / city.area_km2
            pm25_wte_loading_km2 = inst["pm25_wte_kg"] / city.area_km2
            pm25_loading_km2 = pm25_ob_loading_km2 + pm25_wte_loading_km2
            pm25_low_km2 = (inst["pm25_ob_kg"] * ef_low_ratio * ef_pm25_mult + inst["pm25_wte_kg"]) / city.area_km2
            pm25_high_km2 = (inst["pm25_ob_kg"] * ef_high_ratio * ef_pm25_mult + inst["pm25_wte_kg"]) / city.area_km2
            pm25_kg_adj = inst["pm25_ob_kg"] * ef_pm25_mult + inst["pm25_wte_kg"]

            box = compute_box_model_pm25_increment(
                pm25_loading_km2, city.area_km2, city.climate.vc_harmonic_m2_s
            )
            box_dry = compute_dry_season_peak_box_pm25(
                pm25_ob_loading_km2,
                city.area_km2,
                city.climate,
                wte_pm25_loading_kg_km2_yr=pm25_wte_loading_km2,
            )

            if t > 0:
                cum_ghg += total_ghg_t
                cum_s1 += scope1_t
                cum_s3 += scope3_t
                cum_pm25_t += pm25_kg_adj / 1000.0
                cum_ov += alloc.landfill_overflow_tons

            traj.append(
                {
                    "year": t,
                    "msw_generated_tons_yr": round(m_cur, 1),
                    "waste_density_kg_km2_day": round((m_cur * 1000.0 / 365.0) / city.area_km2, 3),
                    "landfilled_tons_yr": round(alloc.total_landfilled_tons, 1),
                    "landfilled_legacy_tons_yr": round(landfilled_legacy, 1),
                    "landfilled_sanitary_tons_yr": round(landfilled_sanitary, 1),
                    "overflow_tons_yr": round(alloc.landfill_overflow_tons, 1),
                    "remaining_capacity_tons": round(rem_cap, 1) if rem_cap is not None else None,
                    "legacy_remaining_capacity_tons": round(legacy_rem_cap, 1) if legacy_rem_cap is not None else None,
                    "sanitary_remaining_capacity_tons": round(sanitary_rem_cap, 1) if sanitary_rem_cap is not None else None,
                    "open_burned_tons_yr": round(alloc.total_open_burned_tons, 1),
                    "open_dumped_tons_yr": round(alloc.total_open_dumped_tons, 1),
                    "recycled_tons_yr": round(alloc.total_recycled_tons, 1),
                    "compost_ad_tons_yr": round(alloc.total_composted_tons + alloc.total_ad_tons, 1),
                    "landfill_mcf_active": round(mcf_lf_active, 2),
                    "lfg_capture_active": round(lfg_active, 3),
                    "lfg_capture_legacy": round(lfg_legacy_cur, 3),
                    "lfg_capture_sanitary": round(lfg_sanitary_cur, 3),
                    "ghg_4a_landfill_legacy_t_co2e": round(ghg_4a_lf_leg_t, 1),
                    "ghg_4a_landfill_sanitary_t_co2e": round(ghg_4a_lf_san_t, 1),
                    "ghg_4a_landfill_t_co2e": round(ghg_4a_lf_t, 1),
                    "ghg_4a_open_dump_t_co2e": round(ghg_4a_od_t, 1),
                    "ghg_4b_bio_t_co2e": round(inst["ghg_4b_co2e_t"], 1),
                    "ghg_4c_open_burn_t_co2e": round(inst["ghg_4c_open_burn_co2e_t"], 1),
                    "ghg_wte_energy_t_co2e": round(inst["ghg_wte_energy_co2e_t"], 1),
                    "ghg_4c_thermal_t_co2e": round(inst["ghg_4c_co2e_t"], 1),
                    "total_ghg_t_co2e": round(total_ghg_t, 1),
                    "cumulative_ghg_t_co2e": round(cum_ghg, 1),
                    "ghg_density_t_km2_yr": round(total_ghg_t / city.area_km2, 4),
                    "scope1_ghg_t_co2e": round(scope1_t, 1),
                    "scope3_exported_ghg_t_co2e": round(scope3_t, 1),
                    "memo_biogenic_co2_t": round(inst["memo_biogenic_co2_t"], 1),
                    "pm25_loading_kg_km2_yr": round(pm25_loading_km2, 3),
                    "pm25_loading_ef_low_kg_km2_yr": round(pm25_low_km2, 3),
                    "pm25_loading_ef_high_kg_km2_yr": round(pm25_high_km2, 3),
                    "pm25_box_delta_c_ug_m3": box["delta_c_ug_m3"],
                    "stagnation_risk": box["holzworth_stagnation_risk"],
                    "pm25_box_dry_peak_delta_c_ug_m3": box_dry["delta_c_ug_m3"],
                    "dry_peak_stagnation_risk": box_dry["holzworth_stagnation_risk"],
                }
            )

        return SimulationOutput(
            city=city,
            scenario_id=scenario.scenario_id,
            gwp_profile=self.gwp_profile,
            trajectory=traj,
            first_overflow_year=first_overflow_year,
            cumulative_ghg_t_co2e=round(cum_ghg, 1),
            cumulative_scope1_ghg_t_co2e=round(cum_s1, 1),
            cumulative_scope3_ghg_t_co2e=round(cum_s3, 1),
            cumulative_pm25_tons=round(cum_pm25_t, 2),
            cumulative_overflow_tons=round(cum_ov, 1),
        )

    def run_stochastic(
        self,
        city: CityProfile,
        scenario: PolicyScenario,
        years: int = 15,
        n_paths: int = 300,
        seed: int = 42,
        include_capacity_uncertainty: bool = True,
        return_annual_fan: bool = False,
    ) -> dict[str, Any]:
        """Integrated conditional stochastic ensemble combining parameter uncertainty + independent capacity + growth volatility + jumps."""
        rng = np.random.default_rng(seed)
        g = city.growth_rate if scenario.growth_rate is None else scenario.growth_rate
        c = city.per_capita_growth if scenario.per_capita_growth is None else scenario.per_capita_growth
        mu_g = (1.0 + g) * (1.0 + c) - 1.0

        ghg_dens = np.zeros((n_paths, years + 1), dtype=float)
        pm25_load = np.zeros((n_paths, years + 1), dtype=float)
        box_dc = np.zeros((n_paths, years + 1), dtype=float)
        dry_dc = np.zeros((n_paths, years + 1), dtype=float)
        overflow_years: list[int] = []

        for i in range(n_paths):
            k_m = float(np.clip(rng.normal(1.0, 0.20), 0.50, 1.60))
            df_m = float(np.clip(rng.normal(1.0, 0.15), 0.65, 1.35))
            ob_m = float(np.clip(rng.normal(1.0, 0.20), 0.40, 1.60))
            # Kodros (2016) / Wiedinmyer (2014) lognormal factor-of-2 uncertainty around 9.8 kg/t dry
            pm_m = float(np.clip(math.exp(rng.normal(0.0, 0.35)), 0.40, 2.50))

            if include_capacity_uncertainty:
                leg_cap_m = float(np.clip(rng.normal(1.0, 0.15), 0.70, 1.30))
                san_cap_m = float(np.clip(rng.normal(1.0, 0.15), 0.70, 1.30))
                c_i = (
                    replace(
                        city,
                        landfill_remaining_capacity_tons=max(city.landfill_remaining_capacity_tons * leg_cap_m, 0.0),
                    )
                    if city.landfill_remaining_capacity_tons is not None
                    else city
                )
                s_i = (
                    replace(scenario, expansion_capacity_tons=max(scenario.expansion_capacity_tons * san_cap_m, 0.0))
                    if scenario.expansion_capacity_tons > 0.0
                    else scenario
                )
            else:
                c_i, s_i = city, scenario

            annual_g = rng.normal(mu_g, 0.015, size=years)
            jumps = (rng.random(size=years) < 0.069) * rng.normal(0.0, 0.045, size=years)
            g_seq = (annual_g + jumps).tolist()

            out = self.simulate(
                c_i,
                s_i,
                years=years,
                k_mult=k_m,
                doc_f_mult=df_m,
                open_burn_mult=ob_m,
                ef_pm25_mult=pm_m,
                growth_overrides=g_seq,
            )
            ghg_dens[i, :] = [pt["ghg_density_t_km2_yr"] for pt in out.trajectory]
            pm25_load[i, :] = [pt["pm25_loading_kg_km2_yr"] for pt in out.trajectory]
            box_dc[i, :] = [pt["pm25_box_delta_c_ug_m3"] for pt in out.trajectory]
            dry_dc[i, :] = [pt["pm25_box_dry_peak_delta_c_ug_m3"] for pt in out.trajectory]
            if out.first_overflow_year is not None:
                overflow_years.append(out.first_overflow_year)

        p_ov = len(overflow_years) / float(n_paths)
        p_ov_se = math.sqrt(p_ov * (1.0 - p_ov) / float(n_paths)) if n_paths > 0 else 0.0

        ghg_end = [round(float(v), 3) for v in np.percentile(ghg_dens[:, -1], [5, 50, 95])]
        pm_end = [round(float(v), 2) for v in np.percentile(pm25_load[:, -1], [5, 50, 95])]
        dry_end = [round(float(v), 4) for v in np.percentile(dry_dc[:, -1], [5, 50, 95])]

        res: dict[str, Any] = {
            "n_paths": n_paths,
            "horizon_years": years,
            "seed": seed,
            "include_capacity_uncertainty": include_capacity_uncertainty,
            "conditional_note": (
                "Conditional on fixed composition, LFG capture schedule, commissioning year, and ventilation normals."
            ),
            "prob_capacity_overflow": round(p_ov, 4),
            "prob_capacity_overflow_se": round(p_ov_se, 4),
            "median_overflow_year": float(np.median(overflow_years)) if overflow_years else None,
            "yr_end_ghg_density_p05": ghg_end[0],
            "yr_end_ghg_density_p50": ghg_end[1],
            "yr_end_ghg_density_p95": ghg_end[2],
            "yr15_ghg_density_p05": ghg_end[0],
            "yr15_ghg_density_p50": ghg_end[1],
            "yr15_ghg_density_p95": ghg_end[2],
            "yr15_pm25_loading_p05": pm_end[0],
            "yr15_pm25_loading_p50": pm_end[1],
            "yr15_pm25_loading_p95": pm_end[2],
            "yr15_box_delta_c_p50_ug_m3": round(float(np.percentile(box_dc[:, -1], 50)), 4),
            "yr15_box_delta_c_p95_ug_m3": round(float(np.percentile(box_dc[:, -1], 95)), 4),
            "yr15_dry_peak_dc_p05": dry_end[0],
            "yr15_dry_peak_dc_p50": dry_end[1],
            "yr15_dry_peak_dc_p95": dry_end[2],
        }
        if return_annual_fan:
            res["annual_ghg_density_p05"] = [round(float(x), 3) for x in np.percentile(ghg_dens, 5, axis=0)]
            res["annual_ghg_density_p50"] = [round(float(x), 3) for x in np.percentile(ghg_dens, 50, axis=0)]
            res["annual_ghg_density_p95"] = [round(float(x), 3) for x in np.percentile(ghg_dens, 95, axis=0)]
        return res
