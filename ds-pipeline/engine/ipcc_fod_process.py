#!/usr/bin/env python3
"""
True IPCC 2006 Vol. 5 Ch. 3 Tier-2 First-Order Decay (FOD) Process Model.

Provides a transparent, purely stoichiometric physics cross-check independent of
cross-country Ridge regression using IPCC 2006 defaults:
  - Waste pool DOC (Gg C / Gg waste, Table 2.4): food=0.15, yard=0.20, paper=0.40,
    wood=0.43 (or blended organic=0.175)
  - Tropical Wet decay constants (Table 3.3, MAT > 20C, MAP/PET > 1):
    food=0.185 /yr, yard=0.100 /yr, paper=0.070 /yr, wood=0.035 /yr
  - Decomposable DOC fraction DOC_f = 0.50, CH4 fraction F = 0.50, C->CH4 = 16/12
  - Methane Correction Factor (Table 3.1): landfill=0.80 (Unmanaged deep >= 5 m /
    high water table), open_dump=0.40 (Unmanaged shallow < 5 m)
  - Oxidation factor OX (0.0 unmanaged/open dump, 0.10 managed cover) & LFG recovery R
  - Composite open-burning fossil CO2 + CH4 + N2O EF = 0.45 t CO2e / ton burned waste
    (IPCC 2006 Vol. 5 Ch. 5 + AR5 GWP_100(CH4) = 28)
  - IPCC AR5 GWP_100(CH4) = 28.0 (aligned with EDGAR 2025 AR5 GHG target)
  - Mass conservation: open burning is drawn first from any unaccounted share, then
    deducted from open dump and landfill so od_net + lf_net + pct_controlled + burn_eff <= 1.0
  - Scope note: this process cross-check covers IPCC 4.A solid waste disposal CH4 plus
    4.C open burning and omits 4.B biological treatment (composting/AD) and 4.C
    controlled waste-to-energy (WTE) fossil CO2, making it a conservative lower bound
    on controlled/WTE scenarios.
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
    "wood": (0.43, 0.035),
    "organic_blended": (0.175, 0.140),
}


def _require_finite_float(val: Any, name: str) -> float:
    if isinstance(val, bool):
        raise ValueError(f"{name} must be a finite number, not bool")
    try:
        out = float(val)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"{name} must be a finite number, got {val!r}") from exc
    if not math.isfinite(out):
        raise ValueError(f"{name} must be finite, got {val!r}")
    return out


def _require_nonneg_int(val: Any, name: str) -> int:
    if isinstance(val, bool) or not isinstance(val, int) or val < 0:
        raise ValueError(f"{name} must be a non-negative int, got {val!r}")
    return int(val)


def _clean_zero(val: float) -> float:
    return 0.0 if val == 0.0 else val


@dataclass(frozen=True)
class IPCCProcessConfig:
    """Explicit physical constants for IPCC 2006 Tier-2 solid-waste CH4 + open burning."""

    food_share: float = 0.34
    yard_share: float = 0.30
    paper_share: float = 0.07
    wood_share: float = 0.0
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

    def __post_init__(self) -> None:
        share_names = ("food_share", "yard_share", "paper_share", "wood_share")
        share_total = 0.0
        for name in share_names:
            val = _require_finite_float(getattr(self, name), name)
            if not (0.0 <= val <= 1.0):
                raise ValueError(f"{name} must be in [0, 1], got {val}")
            share_total += val
        if share_total > 1.0 + 1e-9:
            raise ValueError(f"Degradable waste shares must sum <= 1.0, got {share_total}")

        unit_names = (
            "mcf_landfill",
            "mcf_open_dump",
            "ox_landfill",
            "ox_open_dump",
            "lfg_recovery_r",
            "doc_f",
            "f_ch4",
        )
        for name in unit_names:
            val = _require_finite_float(getattr(self, name), name)
            if not (0.0 <= val <= 1.0):
                raise ValueError(f"{name} must be in [0, 1], got {val}")

        gwp = _require_finite_float(self.gwp_ch4, "gwp_ch4")
        if gwp <= 0.0:
            raise ValueError(f"gwp_ch4 must be > 0, got {gwp}")

        t_scale = _require_finite_float(self.thermal_scale, "thermal_scale")
        if t_scale <= 0.0:
            raise ValueError(f"thermal_scale must be > 0, got {t_scale}")

        _require_nonneg_int(self.spin_up_years, "spin_up_years")

    def active_pools(self) -> list[tuple[str, float, float, float]]:
        """Return active degradable pools as (name, mass_share, doc, k_scaled)."""
        pools: list[tuple[str, float, float, float]] = []
        for pool_name, share_val in (
            ("food", self.food_share),
            ("yard", self.yard_share),
            ("paper", self.paper_share),
            ("wood", self.wood_share),
        ):
            if share_val > 0.0:
                doc, k = IPCC_POOL_DEFAULTS[pool_name]
                pools.append((pool_name, float(share_val), doc, k * self.thermal_scale))
        return pools


def _clip_simplex_state(state: dict[str, float]) -> dict[str, float]:
    raw_od = _require_finite_float(state.get("pct_open_dump", 0.0), "pct_open_dump")
    raw_lf = _require_finite_float(state.get("pct_landfill", 0.0), "pct_landfill")
    raw_ctrl = _require_finite_float(state.get("pct_controlled", 0.0), "pct_controlled")
    raw_burn = _require_finite_float(state.get("pct_open_burn", 0.0), "pct_open_burn")

    od = min(max(raw_od, 0.0), 1.0)
    lf = min(max(raw_lf, 0.0), 1.0)
    ctrl = min(max(raw_ctrl, 0.0), 1.0)
    burn = min(max(raw_burn, 0.0), 0.85)
    s3 = od + lf + ctrl
    if s3 > 1.0:
        inv = 1.0 / s3
        od, lf, ctrl = od * inv, lf * inv, ctrl * inv
        s3_scaled = od + lf + ctrl
        if s3_scaled > 1.0:
            # Guard against 1-ULP IEEE-754 overshoot after scaling
            overshoot = s3_scaled - 1.0
            if ctrl >= overshoot:
                ctrl -= overshoot
            elif lf >= overshoot:
                lf -= overshoot
            else:
                od = max(od - overshoot, 0.0)
    return {
        "pct_open_dump": _clean_zero(od),
        "pct_landfill": _clean_zero(lf),
        "pct_controlled": _clean_zero(ctrl),
        "pct_open_burn": _clean_zero(burn),
    }


def _allocate_mass_conserving_state(state: dict[str, float]) -> dict[str, float]:
    """
    Enforce strict total mass conservation: od_net + lf_net + ctrl + burn_eff <= 1.0.

    Open burning draws first from any unaccounted waste fraction, then deducts
    from open dumping, then from landfill disposal so total waste mass is never
    double-counted between anaerobic CH4 stocks and open-burning oxidation.
    """
    clipped = _clip_simplex_state(state)
    od = clipped["pct_open_dump"]
    lf = clipped["pct_landfill"]
    ctrl = clipped["pct_controlled"]
    burn = clipped["pct_open_burn"]

    unacc = max(1.0 - (od + lf + ctrl), 0.0)
    burn_from_unacc = min(burn, unacc)
    burn_excess = burn - burn_from_unacc
    deduct_od = min(burn_excess, od)
    od_net = od - deduct_od
    rem = burn_excess - deduct_od
    deduct_lf = min(rem, lf)
    lf_net = lf - deduct_lf
    burn_eff = burn_from_unacc + deduct_od + deduct_lf

    return {
        "pct_open_dump": _clean_zero(max(od_net, 0.0)),
        "pct_landfill": _clean_zero(max(lf_net, 0.0)),
        "pct_controlled": _clean_zero(max(ctrl, 0.0)),
        "pct_open_burn": _clean_zero(max(burn_eff, 0.0)),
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
    Simulate stoichiometric IPCC Tier-2 FOD solid-waste GHG trajectory (t CO2e/km2/yr).

    Computes 4.A CH4 generation (via landfill + open-dump MCF-weighted DDOCm pools) and
    4.C open-burning non-biogenic CO2e + CH4 + N2O directly from waste mass and IPCC
    parameters under strict mass conservation (od_net + lf_net + ctrl + burn_eff <= 1.0).
    Omits 4.B biological treatment and 4.C controlled WTE fossil CO2.
    """
    base_wd = _require_finite_float(base_waste_density_kg_km2_day, "base_waste_density_kg_km2_day")
    g = _require_finite_float(growth_rate, "growth_rate")
    pc_g = _require_finite_float(per_capita_growth, "per_capita_growth")
    hist_g = _require_finite_float(hist_growth_rate, "hist_growth_rate")
    n_years = _require_nonneg_int(years, "years")
    n_ramp = _require_nonneg_int(ramp_years, "ramp_years")

    if base_wd < 0.0:
        raise ValueError("base_waste_density_kg_km2_day must be non-negative")
    if g <= -1.0 or pc_g <= -1.0 or hist_g <= -1.0:
        raise ValueError("Growth rates must exceed -1.0")

    cfg = config if config is not None else IPCCProcessConfig()
    pools = cfg.active_pools()
    b = _clip_simplex_state(base_state)
    tgt = _clip_simplex_state(b if target_state is None else {**b, **target_state})
    b_mc = _allocate_mass_conserving_state(b)

    # Separate landfill vs open-dump stocks so distinct oxidation/capture rates stay exact
    lf_stock: dict[str, float] = {p[0]: 0.0 for p in pools}
    od_stock: dict[str, float] = {p[0]: 0.0 for p in pools}

    for u in range(-int(cfg.spin_up_years), 0):
        wd_u = base_wd * ((1.0 + hist_g) ** u)
        msw_t_km2 = 365.0 * wd_u / 1000.0
        for name, share, doc, k in pools:
            keep = math.exp(-k)
            c_avail = msw_t_km2 * share * doc * cfg.doc_f
            lf_stock[name] = lf_stock[name] * keep + c_avail * b_mc["pct_landfill"] * cfg.mcf_landfill
            od_stock[name] = od_stock[name] * keep + c_avail * b_mc["pct_open_dump"] * cfg.mcf_open_dump

    series: list[dict[str, float]] = []
    cum_process_ghg = 0.0
    for t in range(n_years + 1):
        alpha_t = min(t / float(n_ramp), 1.0) if n_ramp > 0 else 1.0
        cur = _allocate_mass_conserving_state(
            {
                "pct_open_dump": b["pct_open_dump"] + alpha_t * (tgt["pct_open_dump"] - b["pct_open_dump"]),
                "pct_landfill": b["pct_landfill"] + alpha_t * (tgt["pct_landfill"] - b["pct_landfill"]),
                "pct_controlled": b["pct_controlled"] + alpha_t * (tgt["pct_controlled"] - b["pct_controlled"]),
                "pct_open_burn": b["pct_open_burn"] + alpha_t * (tgt["pct_open_burn"] - b["pct_open_burn"]),
            }
        )

        wd = base_wd * ((1.0 + g) ** t) * ((1.0 + pc_g) ** t)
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
        if t > 0:
            cum_process_ghg += total_ghg
        ddocm_total = sum(lf_stock.values()) + sum(od_stock.values())

        series.append(
            {
                "year": int(t),
                "waste_density": _clean_zero(round(wd, 3)),
                "ch4_tons_km2_yr": _clean_zero(round(ch4_tons, 4)),
                "ch4_co2e_t_km2_yr": _clean_zero(round(ch4_co2e, 4)),
                "open_burn_co2e_t_km2_yr": _clean_zero(round(burn_co2e, 4)),
                "total_process_ghg_t_km2_yr": _clean_zero(round(total_ghg, 4)),
                "cumulative_process_ghg_t_km2": _clean_zero(round(cum_process_ghg, 2)),
                "ddocm_stock_t_km2": _clean_zero(round(ddocm_total, 2)),
                "effective_open_burn_share": _clean_zero(round(cur["pct_open_burn"], 4)),
                "effective_disposal_share": _clean_zero(round(cur["pct_open_dump"] + cur["pct_landfill"], 4)),
            }
        )
    return series
