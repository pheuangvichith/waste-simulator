#!/usr/bin/env python3
"""
True IPCC 2006 Vol. 5 Ch. 3 Tier-2 First-Order Decay (FOD) Process Model.

Provides a transparent, purely stoichiometric physics cross-check independent of
cross-country Ridge regression using IPCC defaults:
  - Waste pool DOC (Gg C / Gg waste): food=0.15, yard=0.20, paper/wood=0.40 (or blended organic=0.175)
  - Tropical Wet decay constants (Table 3.3): food=0.185 /yr, yard=0.100 /yr, paper=0.070 /yr
  - Decomposable DOC fraction DOC_f = 0.50, CH4 fraction F = 0.50, C->CH4 = 16/12
  - Methane Correction Factor (Table 3.1): landfill=0.80 (semi-managed/deep), open_dump=0.40 (shallow)
  - Oxidation factor OX (0.0 open dump/unmanaged, 0.10 managed cover) & LFG capture R
  - Open-burning fossil+N2O CO2e EF = 0.45 t CO2e / ton burned waste
  - IPCC AR5 GWP_100(CH4) = 28.0 (aligned with EDGAR 2025 AR5 GHG target)
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any

GWP_CH4_AR5 = 28.0
DOC_F_DEFAULT = 0.50
F_CH4_DEFAULT = 0.50
CH4_CARBON_RATIO = 16.0 / 12.0
EF_OPEN_BURN_CO2E_T_PER_T = 0.45

# IPCC 2006 Vol. 5 Table 2.4 & Table 3.3 defaults (Tropical Wet baseline, MAT > 20C, MAP/PET > 1)
IPCC_POOL_DEFAULTS: dict[str, tuple[float, float]] = {
    "food": (0.15, 0.185),
    "yard": (0.20, 0.100),
    "paper": (0.40, 0.070),
    "organic_blended": (0.175, 0.140),
}


@dataclass(frozen=True)
class IPCCProcessConfig:
    """Explicit physical constants for IPCC 2006 Tier-2 solid-waste CH4 + open burning."""

    food_share: float = 0.34
    yard_share: float = 0.30
    paper_share: float = 0.07
    mcf_landfill: float = 0.80
    mcf_open_dump: float = 0.40
    ox_landfill: float = 0.0
    ox_open_dump: float = 0.0
    lfg_recovery_r: float = 0.0
    doc_f: float = DOC_F_DEFAULT
    f_ch4: float = F_CH4_DEFAULT
    gwp_ch4: float = GWP_CH4_AR5
    thermal_scale: float = 1.0
    spin_up_years: int = 100

    def active_pools(self) -> list[tuple[str, float, float, float]]:
        pools: list[tuple[str, float, float, float]] = []
        if self.food_share > 0.0:
            doc, k = IPCC_POOL_DEFAULTS["food"]
            pools.append(("food", float(self.food_share), doc, k * self.thermal_scale))
        if self.yard_share > 0.0:
            doc, k = IPCC_POOL_DEFAULTS["yard"]
            pools.append(("yard", float(self.yard_share), doc, k * self.thermal_scale))
        if self.paper_share > 0.0:
            doc, k = IPCC_POOL_DEFAULTS["paper"]
            pools.append(("paper", float(self.paper_share), doc, k * self.thermal_scale))
        return pools


def _clip_simplex_state(state: dict[str, float]) -> dict[str, float]:
    od = min(max(float(state.get("pct_open_dump", 0.0)), 0.0), 1.0)
    lf = min(max(float(state.get("pct_landfill", 0.0)), 0.0), 1.0)
    ctrl = min(max(float(state.get("pct_controlled", 0.0)), 0.0), 1.0)
    burn = min(max(float(state.get("pct_open_burn", 0.0)), 0.0), 0.85)
    s3 = od + lf + ctrl
    if s3 > 1.0:
        inv = 1.0 / s3
        od, lf, ctrl = od * inv, lf * inv, ctrl * inv
    return {
        "pct_open_dump": od,
        "pct_landfill": lf,
        "pct_controlled": ctrl,
        "pct_open_burn": burn,
    }


def simulate_ipcc_tier2_fod(
    base_waste_density_kg_km2_day: float,
    base_state: dict[str, float],
    target_state: dict[str, float] | None = None,
    growth_rate: float = 0.035,
    per_capita_growth: float = 0.012,
    ramp_years: int = 5,
    years: int = 15,
    hist_growth_rate: float = 0.035,
    config: IPCCProcessConfig | None = None,
) -> list[dict[str, float]]:
    """
    Simulate 15-year stoichiometric IPCC Tier-2 FOD solid-waste GHG trajectory (t CO2e/km2/yr).

    Computes 4.A CH4 generation (via landfill + open-dump MCF-weighted DDOCm pools) and
    4.C open-burning non-biogenic CO2e directly from waste mass and IPCC parameters.
    """
    if base_waste_density_kg_km2_day < 0.0:
        raise ValueError("base_waste_density_kg_km2_day must be non-negative")
    if growth_rate <= -1.0 or per_capita_growth <= -1.0 or hist_growth_rate <= -1.0:
        raise ValueError("Growth rates must exceed -1.0")
    if years < 0 or ramp_years < 0:
        raise ValueError("years and ramp_years must be non-negative")

    cfg = config or IPCCProcessConfig()
    pools = cfg.active_pools()
    b = _clip_simplex_state(base_state)
    tgt = _clip_simplex_state(b if target_state is None else {**b, **target_state})

    # Separate landfill vs open-dump stocks so distinct oxidation/capture rates stay exact
    lf_stock: dict[str, float] = {p[0]: 0.0 for p in pools}
    od_stock: dict[str, float] = {p[0]: 0.0 for p in pools}

    for u in range(-int(cfg.spin_up_years), 0):
        wd_u = float(base_waste_density_kg_km2_day) * ((1.0 + hist_growth_rate) ** u)
        msw_t_km2 = 365.0 * wd_u / 1000.0
        for name, share, doc, k in pools:
            keep = math.exp(-k)
            c_avail = msw_t_km2 * share * doc * cfg.doc_f
            lf_stock[name] = lf_stock[name] * keep + c_avail * b["pct_landfill"] * cfg.mcf_landfill
            od_stock[name] = od_stock[name] * keep + c_avail * b["pct_open_dump"] * cfg.mcf_open_dump

    series: list[dict[str, float]] = []
    cum_process_ghg = 0.0
    for t in range(years + 1):
        alpha_t = min(t / float(ramp_years), 1.0) if ramp_years > 0 else 1.0
        cur = _clip_simplex_state(
            {
                "pct_open_dump": b["pct_open_dump"] + alpha_t * (tgt["pct_open_dump"] - b["pct_open_dump"]),
                "pct_landfill": b["pct_landfill"] + alpha_t * (tgt["pct_landfill"] - b["pct_landfill"]),
                "pct_controlled": b["pct_controlled"] + alpha_t * (tgt["pct_controlled"] - b["pct_controlled"]),
                "pct_open_burn": b["pct_open_burn"] + alpha_t * (tgt["pct_open_burn"] - b["pct_open_burn"]),
            }
        )

        wd = float(base_waste_density_kg_km2_day) * ((1.0 + growth_rate) ** t) * ((1.0 + per_capita_growth) ** t)
        msw_t_km2 = 365.0 * wd / 1000.0

        ch4_lf = 0.0
        ch4_od = 0.0
        for name, share, doc, k in pools:
            keep = math.exp(-k)
            decay = 1.0 - keep
            c_avail = msw_t_km2 * share * doc * cfg.doc_f

            decomp_lf = lf_stock[name] * decay
            decomp_od = od_stock[name] * decay
            lf_stock[name] = lf_stock[name] * keep + c_avail * cur["pct_landfill"] * cfg.mcf_landfill
            od_stock[name] = od_stock[name] * keep + c_avail * cur["pct_open_dump"] * cfg.mcf_open_dump

            ch4_lf += decomp_lf * cfg.f_ch4 * CH4_CARBON_RATIO
            ch4_od += decomp_od * cfg.f_ch4 * CH4_CARBON_RATIO

        net_ch4_lf = ch4_lf * (1.0 - cfg.lfg_recovery_r) * (1.0 - cfg.ox_landfill)
        net_ch4_od = ch4_od * (1.0 - cfg.ox_open_dump)
        ch4_tons = net_ch4_lf + net_ch4_od
        ch4_co2e = ch4_tons * cfg.gwp_ch4
        burn_co2e = msw_t_km2 * cur["pct_open_burn"] * EF_OPEN_BURN_CO2E_T_PER_T
        total_ghg = ch4_co2e + burn_co2e
        cum_process_ghg += total_ghg
        ddocm_total = sum(lf_stock.values()) + sum(od_stock.values())

        series.append(
            {
                "year": int(t),
                "waste_density": round(wd, 3),
                "ch4_tons_km2_yr": round(ch4_tons, 4),
                "ch4_co2e_t_km2_yr": round(ch4_co2e, 4),
                "open_burn_co2e_t_km2_yr": round(burn_co2e, 4),
                "total_process_ghg_t_km2_yr": round(total_ghg, 4),
                "cumulative_process_ghg_t_km2": round(cum_process_ghg, 2),
                "ddocm_stock_t_km2": round(ddocm_total, 2),
            }
        )
    return series
