"""Component-specific closed mass-balance allocation with informal recovery and landfill overflow."""

from __future__ import annotations

import math
from dataclasses import dataclass, field

from .config import BIO_ORGANIC_POOLS, FRACTION_ORDER


def _require_unit_rate(val: float, name: str) -> float:
    if isinstance(val, bool):
        raise ValueError(f"{name} must be float in [0, 1], not bool")
    fval = float(val)
    if not math.isfinite(fval) or fval < -1e-9 or fval > 1.0 + 1e-9:
        raise ValueError(f"{name} must be in [0, 1], got {val!r}")
    return min(max(fval, 0.0), 1.0)


def validate_composition(composition: dict[str, float]) -> dict[str, float]:
    """Validate and normalize 7-fraction composition dictionary summing to 1.0 (+/- 1e-4)."""
    unknown = [str(k) for k in composition if str(k) not in FRACTION_ORDER]
    if unknown:
        raise ValueError(f"Unknown composition fraction(s): {unknown}")
    clean: dict[str, float] = {}
    total = 0.0
    for frac in FRACTION_ORDER:
        val = float(composition.get(frac, 0.0))
        if not math.isfinite(val) or val < 0.0:
            raise ValueError(f"Composition fraction '{frac}' must be finite >= 0, got {val!r}")
        clean[frac] = val
        total += val
    if abs(total - 1.0) > 1e-4:
        raise ValueError(f"Composition fractions must sum to 1.0, got {total:.6f}")
    if total > 0.0:
        clean = {k: v / total for k, v in clean.items()}
    return clean


@dataclass(frozen=True)
class TreatmentRouting:
    """Component-aware MSW routing rates (all fractional rates constrained in [0, 1])."""

    formal_collection_rate: float = 0.40
    informal_capture: dict[str, float] = field(default_factory=dict)
    food_animal_feed_share: float = 0.0
    compost_share_of_collected_bio: float = 0.0
    ad_share_of_collected_bio: float = 0.0
    wte_share_of_collected_residual: float = 0.0
    open_burn_share_of_uncollected: float = 0.55
    overflow_burn_share: float = 0.25
    aerobic_scattered_share_of_uncollected: float = 0.0

    def __post_init__(self) -> None:
        _require_unit_rate(self.formal_collection_rate, "formal_collection_rate")
        _require_unit_rate(self.food_animal_feed_share, "food_animal_feed_share")
        _require_unit_rate(self.compost_share_of_collected_bio, "compost_share_of_collected_bio")
        _require_unit_rate(self.ad_share_of_collected_bio, "ad_share_of_collected_bio")
        _require_unit_rate(self.wte_share_of_collected_residual, "wte_share_of_collected_residual")
        _require_unit_rate(self.open_burn_share_of_uncollected, "open_burn_share_of_uncollected")
        _require_unit_rate(self.overflow_burn_share, "overflow_burn_share")
        _require_unit_rate(self.aerobic_scattered_share_of_uncollected, "aerobic_scattered_share_of_uncollected")
        if self.compost_share_of_collected_bio + self.ad_share_of_collected_bio > 1.0 + 1e-9:
            raise ValueError(
                "compost_share_of_collected_bio + ad_share_of_collected_bio must be <= 1.0"
            )
        if self.open_burn_share_of_uncollected + self.aerobic_scattered_share_of_uncollected > 1.0 + 1e-9:
            raise ValueError(
                "open_burn_share_of_uncollected + aerobic_scattered_share_of_uncollected must be <= 1.0"
            )
        for frac, rate in self.informal_capture.items():
            if frac not in FRACTION_ORDER:
                raise ValueError(f"Unknown waste fraction in informal_capture: {frac!r}")
            _require_unit_rate(rate, f"informal_capture[{frac}]")


@dataclass(frozen=True)
class MassAllocation:
    """Closed mass-balance output per waste fraction and summary totals (metric tons)."""

    generated: dict[str, float]
    recycled: dict[str, float]
    animal_feed: dict[str, float]
    composted: dict[str, float]
    anaerobic_digested: dict[str, float]
    wte_incinerated: dict[str, float]
    landfilled: dict[str, float]
    open_burned: dict[str, float]
    open_dumped: dict[str, float]
    total_generated_tons: float
    total_landfilled_tons: float
    landfill_overflow_tons: float
    total_recycled_tons: float
    total_open_burned_tons: float
    total_open_dumped_tons: float
    total_composted_tons: float
    total_ad_tons: float
    total_wte_tons: float
    total_animal_feed_tons: float
    residual_landfill_composition: dict[str, float]
    aerobic_scattered: dict[str, float] = field(default_factory=dict)
    total_aerobic_scattered_tons: float = 0.0


def allocate_waste_mass(
    total_tons: float,
    composition: dict[str, float],
    routing: TreatmentRouting,
    remaining_landfill_capacity_tons: float | None = None,
) -> MassAllocation:
    """
    Allocate total MSW tonnage across 7 material fractions into 9 mutually exclusive fates:
      recycled, animal_feed, composted, anaerobic_digested, wte_incinerated,
      landfilled, open_burned, open_dumped, aerobic_scattered (IPCC MCF=0 rural surface dispersion).
    Enforces exact per-fraction mass conservation and landfill capacity overflow feedback.
    """
    if not math.isfinite(total_tons) or total_tons < 0.0:
        raise ValueError(f"total_tons must be finite >= 0, got {total_tons!r}")
    if remaining_landfill_capacity_tons is not None:
        if not math.isfinite(remaining_landfill_capacity_tons) or remaining_landfill_capacity_tons < 0.0:
            raise ValueError(
                f"remaining_landfill_capacity_tons must be finite >= 0, got {remaining_landfill_capacity_tons!r}"
            )

    comp = validate_composition(composition)
    gen = {f: float(total_tons) * comp[f] for f in FRACTION_ORDER}
    recycled: dict[str, float] = {}
    animal_feed: dict[str, float] = {}
    composted: dict[str, float] = {}
    ad: dict[str, float] = {}
    wte: dict[str, float] = {}
    lf_routed: dict[str, float] = {}
    open_burn: dict[str, float] = {}
    open_dump: dict[str, float] = {}
    aerobic_scattered: dict[str, float] = {}

    coll_r = _require_unit_rate(routing.formal_collection_rate, "formal_collection_rate")
    feed_r = _require_unit_rate(routing.food_animal_feed_share, "food_animal_feed_share")
    comp_r = _require_unit_rate(routing.compost_share_of_collected_bio, "compost_share_of_collected_bio")
    ad_r = _require_unit_rate(routing.ad_share_of_collected_bio, "ad_share_of_collected_bio")
    wte_r = _require_unit_rate(routing.wte_share_of_collected_residual, "wte_share_of_collected_residual")
    burn_r = _require_unit_rate(routing.open_burn_share_of_uncollected, "open_burn_share_of_uncollected")
    ov_burn_r = _require_unit_rate(routing.overflow_burn_share, "overflow_burn_share")
    scat_r = _require_unit_rate(routing.aerobic_scattered_share_of_uncollected, "aerobic_scattered_share_of_uncollected")
    if burn_r + scat_r > 1.0 + 1e-9:
        raise ValueError("open_burn_share_of_uncollected + aerobic_scattered_share_of_uncollected must be <= 1.0")

    for f in FRACTION_ORDER:
        m_gen = gen[f]
        # Stage 1: Component-specific pre-disposal recovery (waste pickers + food-to-animal-feed)
        r_inf = float(routing.informal_capture.get(f, 0.0))
        r_feed = feed_r if f == "food" else 0.0
        if r_inf + r_feed > 1.0:
            scale = 1.0 / (r_inf + r_feed)
            r_inf *= scale
            r_feed *= scale

        m_rec = m_gen * r_inf
        m_feed = m_gen * r_feed
        m_rem = max(m_gen - m_rec - m_feed, 0.0)

        # Stage 2: Formal collection vs uncollected on remaining stream
        m_coll = m_rem * coll_r
        m_uncoll = max(m_rem - m_coll, 0.0)

        if f in BIO_ORGANIC_POOLS:
            m_comp = m_coll * comp_r
            m_ad = m_coll * ad_r
            m_coll_res = max(m_coll - m_comp - m_ad, 0.0)
        else:
            m_comp = 0.0
            m_ad = 0.0
            m_coll_res = m_coll

        m_wte = m_coll_res * wte_r
        m_lf = max(m_coll_res - m_wte, 0.0)

        m_burn = m_uncoll * burn_r
        m_scat = m_uncoll * scat_r
        m_dump = max(m_uncoll - m_burn - m_scat, 0.0)

        recycled[f] = m_rec
        animal_feed[f] = m_feed
        composted[f] = m_comp
        ad[f] = m_ad
        wte[f] = m_wte
        lf_routed[f] = m_lf
        open_burn[f] = m_burn
        open_dump[f] = m_dump
        aerobic_scattered[f] = m_scat

    # Stage 3: Hard landfill capacity ceiling -> explicit overflow conservation
    total_lf_routed = sum(lf_routed.values())
    landfilled: dict[str, float] = {}
    overflow_tons = 0.0
    if remaining_landfill_capacity_tons is not None and total_lf_routed > remaining_landfill_capacity_tons + 1e-9:
        accept_ratio = remaining_landfill_capacity_tons / total_lf_routed if total_lf_routed > 0.0 else 0.0
        for f in FRACTION_ORDER:
            m_acc = lf_routed[f] * accept_ratio
            m_ov = max(lf_routed[f] - m_acc, 0.0)
            overflow_tons += m_ov
            landfilled[f] = m_acc
            open_burn[f] += m_ov * ov_burn_r
            open_dump[f] += m_ov * (1.0 - ov_burn_r)
    else:
        landfilled = lf_routed

    # Assert exact per-fraction mass conservation
    tol = max(1e-6, total_tons * 1e-9)
    for f in FRACTION_ORDER:
        sum_fates = (
            recycled[f]
            + animal_feed[f]
            + composted[f]
            + ad[f]
            + wte[f]
            + landfilled[f]
            + open_burn[f]
            + open_dump[f]
            + aerobic_scattered[f]
        )
        if abs(sum_fates - gen[f]) > tol:
            raise AssertionError(
                f"Mass conservation violated for fraction '{f}': {sum_fates:.8f} != {gen[f]:.8f}"
            )

    tot_lf = sum(landfilled.values())
    if tot_lf > 1e-9:
        res_comp = {f: landfilled[f] / tot_lf for f in FRACTION_ORDER}
    else:
        res_comp = {f: 0.0 for f in FRACTION_ORDER}

    return MassAllocation(
        generated=gen,
        recycled=recycled,
        animal_feed=animal_feed,
        composted=composted,
        anaerobic_digested=ad,
        wte_incinerated=wte,
        landfilled=landfilled,
        open_burned=open_burn,
        open_dumped=open_dump,
        total_generated_tons=total_tons,
        total_landfilled_tons=tot_lf,
        landfill_overflow_tons=overflow_tons,
        total_recycled_tons=sum(recycled.values()),
        total_open_burned_tons=sum(open_burn.values()),
        total_open_dumped_tons=sum(open_dump.values()),
        total_composted_tons=sum(composted.values()),
        total_ad_tons=sum(ad.values()),
        total_wte_tons=sum(wte.values()),
        total_animal_feed_tons=sum(animal_feed.values()),
        residual_landfill_composition=res_comp,
        aerobic_scattered=aerobic_scattered,
        total_aerobic_scattered_tons=sum(aerobic_scattered.values()),
    )
