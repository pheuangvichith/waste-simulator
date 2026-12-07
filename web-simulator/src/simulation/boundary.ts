import type { WorkspaceLang } from '../i18n/workspaceCopy';
import { VIENTIANE_SPATIAL_BASELINES } from './presets';
import type { ScopeId, SimulationParams, VientianeZoneId } from './types';

export type BoundaryAreaKind =
  | 'prefecture'
  | 'urban_core'
  | 'wb2025'
  | 'custom_area'
  | 'global';

export type BoundaryFacilityKind =
  | 'km32_prefecture'
  | 'km32_urban_core'
  | 'custom_facility'
  | 'global_engineered';

export type ReferenceBoundaryKind =
  | 'national_lao'
  | 'benchmark_126'
  | 'cities_10'
  | 'prefecture_audit'
  | 'v17_prefecture'
  | 'v17_urban_core';

export interface BoundaryDescriptor {
  areaKind: BoundaryAreaKind;
  facilityKind: BoundaryFacilityKind;
  isGlobal: boolean;
  isCustomArea: boolean;
  isCustomFacility: boolean;
  areaShort: string;
  areaFull: string;
  wasteStreamCaption: string;
  facilityShort: string;
  facilityFull: string;
  airQualityCaption: string;
}

export interface BoundaryInput {
  scope: ScopeId;
  params: Pick<
    SimulationParams,
    'vientianeZone' | 'population' | 'areaKm2' | 'mswTonsPerDay' | 'initialCapacityKt'
  >;
}

type CopyTuple = readonly [lo: string, en: string, th: string];

function pickCopy(lang: WorkspaceLang, [lo, en, th]: CopyTuple): string {
  return lang === 'lo' ? lo : lang === 'th' ? th : en;
}

function approxEq(a: number, b: number, eps = 0.01): boolean {
  return Math.abs(a - b) <= eps;
}

export function resolveAreaKind(scope: ScopeId, params: BoundaryInput['params']): BoundaryAreaKind {
  if (scope === 'global') return 'global';
  const pref = VIENTIANE_SPATIAL_BASELINES.prefecture;
  const urban = VIENTIANE_SPATIAL_BASELINES.urban_core;
  const wb = VIENTIANE_SPATIAL_BASELINES.wb2025;

  if (
    params.vientianeZone === 'urban_core' &&
    approxEq(params.areaKm2, urban.areaKm2) &&
    approxEq(params.population, urban.population, 1) &&
    approxEq(params.mswTonsPerDay, urban.mswTonsPerDay, 0.5)
  ) {
    return 'urban_core';
  }
  if (
    params.vientianeZone === 'prefecture' &&
    approxEq(params.areaKm2, pref.areaKm2) &&
    approxEq(params.population, pref.population, 1) &&
    approxEq(params.mswTonsPerDay, pref.mswTonsPerDay, 0.5)
  ) {
    return 'prefecture';
  }
  if (
    params.vientianeZone === 'prefecture' &&
    approxEq(params.areaKm2, wb.areaKm2) &&
    approxEq(params.population, wb.population, 1) &&
    approxEq(params.mswTonsPerDay, wb.mswTonsPerDay, 0.5)
  ) {
    return 'wb2025';
  }
  return 'custom_area';
}

export function resolveFacilityKind(
  scope: ScopeId,
  areaKind: BoundaryAreaKind,
  params: BoundaryInput['params'],
): BoundaryFacilityKind {
  if (scope === 'global') return 'global_engineered';
  if (areaKind === 'urban_core' && approxEq(params.initialCapacityKt, VIENTIANE_SPATIAL_BASELINES.urban_core.initialCapacityKt, 1)) {
    return 'km32_urban_core';
  }
  if (
    (areaKind === 'prefecture' || areaKind === 'wb2025') &&
    approxEq(params.initialCapacityKt, VIENTIANE_SPATIAL_BASELINES.prefecture.initialCapacityKt, 1)
  ) {
    return 'km32_prefecture';
  }
  return 'custom_facility';
}

export function describeBoundary(
  { scope, params }: BoundaryInput,
  lang: WorkspaceLang = 'en',
): BoundaryDescriptor {
  const areaKind = resolveAreaKind(scope, params);
  const facilityKind = resolveFacilityKind(scope, areaKind, params);
  const fmtInt = new Intl.NumberFormat(lang === 'lo' ? 'en' : lang, { maximumFractionDigits: 0 });
  const areaStr = fmtInt.format(params.areaKm2);
  const popStr = fmtInt.format(params.population);
  const mswStr = fmtInt.format(params.mswTonsPerDay);
  const capMt = (params.initialCapacityKt / 1000).toFixed(2);
  const capKt = fmtInt.format(params.initialCapacityKt);

  const areaShortMap: Record<BoundaryAreaKind, CopyTuple> = {
    prefecture: ['ນະຄອນຫຼວງ (3,920 km²)', 'Vientiane Prefecture (3,920 km²)', 'เวียงจันทน์ (3,920 km²)'],
    urban_core: ['ໃຈກາງເມືອງ (348 km²)', 'Urban Core (348 km²)', '4 เมืองชั้นใน (348 km²)'],
    wb2025: ['ອ້າງອີງ WB (3,920 km²)', 'Vientiane WB Ref (3,920 km²)', 'อ้างอิง WB (3,920 km²)'],
    custom_area: [`ພື້ນທີ່ສົມມຸດ (${areaStr} km²)`, `Custom Area (${areaStr} km²)`, `พื้นที่สมมุติ (${areaStr} km²)`],
    global: ['ລວມທົ່ວໂລກ', 'Global Aggregate', 'ภาพรวมทั่วโลก'],
  };

  const areaFullMap: Record<BoundaryAreaKind, CopyTuple> = {
    prefecture: [
      'ນະຄອນຫຼວງວຽງຈັນ (ທົ່ວແຂວງ) · 3,920 km²',
      'Vientiane Capital Prefecture · 3,920 km²',
      'นครหลวงเวียงจันทน์ (ทั้งจังหวัด) · 3,920 km²',
    ],
    urban_core: [
      '4 ເມືອງໃຈກາງນະຄອນຫຼວງ · 348 km²',
      'Vientiane 4-District Urban Core · 348 km²',
      '4 เขตเมืองชั้นในเวียงจันทน์ · 348 km²',
    ],
    wb2025: [
      'ນະຄອນຫຼວງວຽງຈັນ (ອ້າງອີງ WB 1,065 t/d) · 3,920 km²',
      'Vientiane Prefecture (WB 1,065 t/d Ref) · 3,920 km²',
      'เวียงจันทน์ (อ้างอิง WB 1,065 t/วัน) · 3,920 km²',
    ],
    custom_area: [
      `ພື້ນທີ່ສົມມຸດກຳນົດເອງ · ${areaStr} km² · ${popStr} ຄົນ · ${mswStr} t/ມື້`,
      `Custom Hypothetical Area · ${areaStr} km² · ${popStr} people · ${mswStr} t/day`,
      `พื้นที่สมมุติกำหนดเอง · ${areaStr} km² · ${popStr} คน · ${mswStr} t/วัน`,
    ],
    global: [
      'ຂີ້ເຫຍື້ອເທດສະບານລວມທົ່ວໂລກ · ແບບຈຳລອງຂະໜາດໃຫຍ່',
      'Global MSW Aggregate · Scaled simulation',
      'ขยะชุมชนรวมทั่วโลก · แบบจำลองระดับโลก',
    ],
  };

  const areaShort = pickCopy(lang, areaShortMap[areaKind]);
  const areaFull = pickCopy(lang, areaFullMap[areaKind]);

  const wasteStreamCaption =
    areaKind === 'global'
      ? areaFull
      : pickCopy(lang, [
          `ຂີ້ເຫຍື້ອເທດສະບານທັງໝົດທີ່ເກີດຂຶ້ນໃນ: ${areaFull}`,
          `All municipal solid waste generated in ${areaFull}`,
          `ขยะมูลฝอยชุมชนทั้งหมดที่เกิดขึ้นใน: ${areaFull}`,
        ]);

  const facilityShortMap: Record<BoundaryFacilityKind, CopyTuple> = {
    km32_prefecture: ['KM32', 'KM32', 'KM32'],
    km32_urban_core: ['KM32 (ເຂດໃນ)', 'KM32 (Core)', 'KM32 (ชั้นใน)'],
    custom_facility: ['ບໍ່ຝັງກົບ', 'Landfill', 'บ่อฝังกลบ'],
    global_engineered: ['ຄວາມຈຸລວມ', 'Global Void', 'ความจุรวม'],
  };

  const facilityFullMap: Record<BoundaryFacilityKind, CopyTuple> = {
    km32_prefecture: [
      'ຫຼຸມຝັງກົບຫຼັກ 32 (KM32, ເມືອງໄຊທານີ) · ບໍ່ຝັງກົບແຫ່ງດຽວຮັບຂີ້ເຫຍື້ອລະບົບການເກັບວຽງຈັນ (1.05 Mt ເດີມ)',
      'KM32 Landfill, Xaythany District · Single facility (Vientiane formal collection · 1.05 Mt base)',
      'บ่อฝังกลบหลัก 32 (KM32, เมืองไซทานี) · บ่อเดียวรองรับขยะเก็บเข้าระบบเวียงจันทน์ (ฐานเดิม 1.05 Mt)',
    ],
    km32_urban_core: [
      'ຫຼຸມຝັງກົບ KM32 (ສ່ວນແບ່ງເຂດໃຈກາງເມືອງ) · ບໍ່ຈຳລອງ 1 ແຫ່ງ (ຄວາມຈຸແບ່ງສ່ວນ 0.39 Mt)',
      'KM32 Landfill (Urban Core share) · Single modeled facility (0.39 Mt allocated void)',
      'บ่อฝังกลบ KM32 (ส่วนแบ่ง 4 เมืองชั้นใน) · บ่อจำลอง 1 แห่ง (ความจุแบ่งส่วน 0.39 Mt)',
    ],
    custom_facility: [
      `ບໍ່ຝັງກົບກຳນົດເອງ · ບໍ່ຈຳລອງ 1 ແຫ່ງ (ຄວາມຈຸຕັ້ງຕົ້ນ ${capKt} kt / ${capMt} Mt)`,
      `Custom Landfill Facility · One modeled facility (${capKt} kt / ${capMt} Mt base void)`,
      `บ่อฝังกลบจำลองกำหนดเอง · บ่อจำลอง 1 แห่ง (ความจุตั้งต้น ${capKt} kt / ${capMt} Mt)`,
    ],
    global_engineered: [
      'ຄວາມຈຸບໍ່ຝັງກົບທົ່ວໂລກ (ສັງລວມທຸກພາກພື້ນ)',
      'Global Engineered Landfill Capacity · Scaled aggregate',
      'ความจุบ่อฝังกลบวิศวกรรมรวมทั่วโลก · ระดับรวมทุกภูมิภาค',
    ],
  };

  const airQualityCaption =
    scope === 'global'
      ? pickCopy(lang, [
          'ການປ່ອຍຝຸ່ນ PM₂.₅ ຈາກຂີ້ເຫຍື້ອທົ່ວໂລກ (kt/ປີ) · ແບບຈຳລອງລວມ',
          'Global waste PM₂.₅ emissions (kt/yr) · Scaled aggregate',
          'ปริมาณการปล่อย PM₂.₅ จากขยะทั่วโลก (kt/ปี) · แบบจำลองระดับโลก',
        ])
      : pickCopy(lang, [
          `ຄ່າ ΔPM₂.₅ ສະເລ່ຍທົ່ວແອ່ງອາກາດ (${areaFull}) — ບໍ່ແມ່ນຈຸດວັດແທກດຽວ`,
          `Modeled area-average waste ΔPM₂.₅ (µg/m³) across ${areaFull} (not a single-site sensor reading)`,
          `ค่า ΔPM₂.₅ เฉลี่ยทั้งแอ่งอากาศของ ${areaFull} (ไม่ใช่ค่าจุดตรวจวัดเดียว)`,
        ]);

  return {
    areaKind,
    facilityKind,
    isGlobal: scope === 'global',
    isCustomArea: areaKind === 'custom_area',
    isCustomFacility: facilityKind === 'custom_facility',
    areaShort,
    areaFull,
    wasteStreamCaption,
    facilityShort: pickCopy(lang, facilityShortMap[facilityKind]),
    facilityFull: pickCopy(lang, facilityFullMap[facilityKind]),
    airQualityCaption,
  };
}

export function describePolicyLabScope(zone: VientianeZoneId, lang: WorkspaceLang = 'en') {
  return zone === 'urban_core'
    ? pickCopy(lang, [
        '4 ເມືອງໃຈກາງນະຄອນຫຼວງ · 348 km² (ຄວາມຈຸ KM32 ແບ່ງສ່ວນ 0.39 Mt)',
        'Vientiane 4-District Urban Core · 348 km² (0.39 Mt allocated void)',
        '4 เขตเมืองชั้นในเวียงจันทน์ · 348 km² (ความจุแบ่งส่วน 0.39 Mt)',
      ])
    : pickCopy(lang, [
        'ນະຄອນຫຼວງວຽງຈັນ (ທົ່ວແຂວງ) · 3,920 km² (KM32 1.05 Mt)',
        'Vientiane Capital Prefecture · 3,920 km² (KM32 1.05 Mt)',
        'นครหลวงเวียงจันทน์ (ทั้งจังหวัด) · 3,920 km² (KM32 1.05 Mt)',
      ]);
}

export function describeReferenceBoundary(
  kind: ReferenceBoundaryKind,
  lang: WorkspaceLang = 'en',
): string {
  const map: Record<ReferenceBoundaryKind, CopyTuple> = {
    national_lao: [
      'ສປປ ລາວ · ບັນຊີລະດັບທັງປະເທດ (236,800 km²) — ຄ່າ EDGAR 0.64 t/km²/ປີ ສະເລ່ຍທົ່ວປະເທດ ບໍ່ແມ່ນເຂດເມືອງວຽງຈັນ',
      'Lao PDR · National inventory (236,800 km²) — EDGAR 0.64 t CO₂e/km²/yr averages the whole country, not urban Vientiane',
      'สปป.ลาว · บัญชีระดับทั้งประเทศ (236,800 km²) — ค่า EDGAR 0.64 t/km²/ปี เฉลี่ยทั้งประเทศ ไม่ใช่เฉพาะตัวเมืองเวียงจันทน์',
    ],
    benchmark_126: [
      'ຂໍ້ມູນປຽບທຽບ 126 ປະເທດ · ລະດັບທັງປະເທດ (EDGAR / World Bank)',
      '126-country benchmark · National-level inventories (EDGAR / World Bank)',
      'เกณฑ์เปรียบเทียบ 126 ประเทศ · ข้อมูลบัญชีระดับทั้งประเทศ (EDGAR / World Bank)',
    ],
    cities_10: [
      'ຂໍ້ມູນປຽບທຽບ 10 ເມືອງທົດສອບ · ລະດັບຕົວເມືອງຕໍ່ພື້ນທີ່ (km²)',
      '10-city test benchmark · City-scale area-normalized simulation',
      'เกณฑ์เปรียบเทียบ 10 เมืองทดสอบ · ระดับตัวเมืองหารตามพื้นที่จริง (km²)',
    ],
    prefecture_audit: [
      'ຂໍ້ມູນອ້າງອີງຄຳນວນລ່ວງໜ້າ: ນະຄອນຫຼວງວຽງຈັນ 3,920 km² (Field 2024 · ອາດຕ່າງຈາກພື້ນທີ່ທີ່ເລືອກຢູ່)',
      'Precomputed reference: Vientiane Capital Prefecture · 3,920 km² (Field 2024 · independent of Global / Custom edits)',
      'ชุดข้อมูลอ้างอิงคำนวณล่วงหน้า: นครหลวงเวียงจันทน์ 3,920 km² (Field 2024 · แยกจากโหมด Global / Custom)',
    ],
    v17_prefecture: [
      'ອ້າງອີງບົດສະເໜີ v1.7 (t CO₂e/km²/ປີ) · ນະຄອນຫຼວງວຽງຈັນ 3,920 km²',
      'Proposal v1.7 empirical intensity (t CO₂e/km²/yr) · Vientiane Prefecture 3,920 km²',
      'อ้างอิงข้อเสนอโครงการ v1.7 (t CO₂e/km²/ปี) · นครหลวงเวียงจันทน์ 3,920 km²',
    ],
    v17_urban_core: [
      'ອ້າງອີງບົດສະເໜີ v1.7 (t CO₂e/km²/ປີ) · 4 ເມືອງໃຈກາງ 348 km²',
      'Proposal v1.7 empirical intensity (t CO₂e/km²/yr) · Vientiane Urban Core 348 km²',
      'อ้างอิงข้อเสนอโครงการ v1.7 (t CO₂e/km²/ปี) · 4 เขตเมืองชั้นใน 348 km²',
    ],
  };
  return pickCopy(lang, map[kind]);
}
