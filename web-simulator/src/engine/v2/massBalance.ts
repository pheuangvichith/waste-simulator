import { BIO_ORGANIC_POOLS, FRACTION_ORDER } from "./config.ts";
import type { FractionKey, MassAllocation, TreatmentRouting } from "./types.ts";

function requireUnitRate(val: number, name: string): number {
  if (!Number.isFinite(val) || val < -1e-9 || val > 1.0 + 1e-9) {
    throw new Error(`${name} must be in [0, 1], got ${val}`);
  }
  return Math.min(Math.max(val, 0.0), 1.0);
}

export function validateComposition(
  composition: Record<string, number>,
): Record<FractionKey, number> {
  const cleaned = {} as Record<FractionKey, number>;
  let total = 0;
  for (const frac of FRACTION_ORDER) {
    const val = Number(composition[frac] ?? 0.0);
    if (!Number.isFinite(val) || val < 0.0) {
      throw new Error(`Invalid fraction '${frac}': ${val}`);
    }
    cleaned[frac] = val;
    total += val;
  }
  if (total <= 0.0) {
    throw new Error("Composition shares must sum to > 0");
  }
  for (const frac of FRACTION_ORDER) {
    cleaned[frac] = cleaned[frac] / total;
  }
  return cleaned;
}

export function allocateWasteMass(
  totalTons: number,
  composition: Record<string, number>,
  routing: TreatmentRouting,
  remainingLandfillCapacityTons: number | null = null,
): MassAllocation {
  if (!Number.isFinite(totalTons) || totalTons < 0.0) {
    throw new Error(`totalTons must be finite >= 0, got ${totalTons}`);
  }
  if (remainingLandfillCapacityTons !== null) {
    if (!Number.isFinite(remainingLandfillCapacityTons) || remainingLandfillCapacityTons < 0.0) {
      throw new Error(`Invalid remainingLandfillCapacityTons: ${remainingLandfillCapacityTons}`);
    }
  }

  const comp = validateComposition(composition);
  const gen = {} as Record<FractionKey, number>;
  const recycled = {} as Record<FractionKey, number>;
  const animalFeed = {} as Record<FractionKey, number>;
  const composted = {} as Record<FractionKey, number>;
  const ad = {} as Record<FractionKey, number>;
  const wte = {} as Record<FractionKey, number>;
  const lfRouted = {} as Record<FractionKey, number>;
  const openBurn = {} as Record<FractionKey, number>;
  const openDump = {} as Record<FractionKey, number>;
  const aerobicScattered = {} as Record<FractionKey, number>;

  const collR = requireUnitRate(routing.formal_collection_rate, "formal_collection_rate");
  const feedR = requireUnitRate(routing.food_animal_feed_share, "food_animal_feed_share");
  const compR = requireUnitRate(routing.compost_share_of_collected_bio, "compost_share_of_collected_bio");
  const adR = requireUnitRate(routing.ad_share_of_collected_bio, "ad_share_of_collected_bio");
  const wteR = requireUnitRate(routing.wte_share_of_collected_residual, "wte_share_of_collected_residual");
  const burnR = requireUnitRate(routing.open_burn_share_of_uncollected, "open_burn_share_of_uncollected");
  const ovBurnR = requireUnitRate(routing.overflow_burn_share, "overflow_burn_share");
  const scatR = requireUnitRate(
    routing.aerobic_scattered_share_of_uncollected ?? 0.0,
    "aerobic_scattered_share_of_uncollected",
  );
  if (burnR + scatR > 1.0 + 1e-9) {
    throw new Error("open_burn_share_of_uncollected + aerobic_scattered_share_of_uncollected must be <= 1.0");
  }

  let totalLfRouted = 0;
  for (const f of FRACTION_ORDER) {
    const mGen = totalTons * comp[f];
    gen[f] = mGen;

    let rInf = Number(routing.informal_capture[f] ?? 0.0);
    let rFeed = f === "food" ? feedR : 0.0;
    if (rInf + rFeed > 1.0) {
      const scale = 1.0 / (rInf + rFeed);
      rInf *= scale;
      rFeed *= scale;
    }

    const mRec = mGen * rInf;
    const mFeed = mGen * rFeed;
    const mRem = mGen - mRec - mFeed;

    const mColl = mRem * collR;
    const mUncoll = mRem - mColl;

    let mComp = 0;
    let mAd = 0;
    let mCollRes = mColl;
    if (BIO_ORGANIC_POOLS.has(f)) {
      mComp = mColl * compR;
      mAd = mColl * adR;
      mCollRes = mColl - mComp - mAd;
    }

    const mWte = mCollRes * wteR;
    const mLf = mCollRes - mWte;

    const mBurn = mUncoll * burnR;
    const mScat = mUncoll * scatR;
    const mDump = Math.max(mUncoll - mBurn - mScat, 0.0);

    recycled[f] = mRec;
    animalFeed[f] = mFeed;
    composted[f] = mComp;
    ad[f] = mAd;
    wte[f] = mWte;
    lfRouted[f] = mLf;
    openBurn[f] = mBurn;
    openDump[f] = mDump;
    aerobicScattered[f] = mScat;
    totalLfRouted += mLf;
  }

  const landfilled = {} as Record<FractionKey, number>;
  let overflowTons = 0.0;
  if (
    remainingLandfillCapacityTons !== null &&
    totalLfRouted > remainingLandfillCapacityTons + 1e-9
  ) {
    const acceptRatio = totalLfRouted > 0.0 ? remainingLandfillCapacityTons / totalLfRouted : 0.0;
    for (const f of FRACTION_ORDER) {
      const mAcc = lfRouted[f] * acceptRatio;
      const mOv = lfRouted[f] - mAcc;
      overflowTons += mOv;
      landfilled[f] = mAcc;
      openBurn[f] += mOv * ovBurnR;
      openDump[f] += mOv * (1.0 - ovBurnR);
    }
  } else {
    for (const f of FRACTION_ORDER) {
      landfilled[f] = lfRouted[f];
    }
  }

  const sumValues = (rec: Record<FractionKey, number>) =>
    FRACTION_ORDER.reduce((acc, k) => acc + rec[k], 0);

  const totLf = sumValues(landfilled);
  const resComp = {} as Record<FractionKey, number>;
  for (const f of FRACTION_ORDER) {
    resComp[f] = totLf > 1e-9 ? landfilled[f] / totLf : 0.0;
  }

  return {
    generated: gen,
    recycled,
    animal_feed: animalFeed,
    composted,
    anaerobic_digested: ad,
    wte_incinerated: wte,
    landfilled,
    open_burned: openBurn,
    open_dumped: openDump,
    aerobic_scattered: aerobicScattered,
    total_generated_tons: totalTons,
    total_landfilled_tons: totLf,
    landfill_overflow_tons: overflowTons,
    total_recycled_tons: sumValues(recycled),
    total_open_burned_tons: sumValues(openBurn),
    total_open_dumped_tons: sumValues(openDump),
    total_composted_tons: sumValues(composted),
    total_ad_tons: sumValues(ad),
    total_wte_tons: sumValues(wte),
    total_animal_feed_tons: sumValues(animalFeed),
    total_aerobic_scattered_tons: sumValues(aerobicScattered),
    residual_landfill_composition: resComp,
  };
}
