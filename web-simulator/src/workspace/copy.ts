import type { Lang } from "../i18n/translations.ts";

export type Copy = readonly [string, string, string];

export const localize = (lang: Lang) => (values: Copy) => values[lang === "lo" ? 0 : lang === "en" ? 1 : 2];

export function numberLocale(lang: Lang) {
  return lang === "lo" ? "en-US" : lang;
}

export const laoPdr = ["ສປປ ລາວ", "Lao PDR", "สปป.ลาว"] as const;

export const climateNames: Record<string, Copy> = {
  tropical_wet: ["ເຂດຮ້ອນຊຸ່ມ", "Tropical wet", "เขตร้อนชื้น"],
  tropical_dry: ["ເຂດຮ້ອນແຫ້ງ", "Tropical dry", "เขตร้อนแห้ง"],
  temperate_boreal_wet: ["ເຂດອົບອຸ່ນ–ໜາວຊຸ່ມ", "Temperate–boreal wet", "เขตอบอุ่น–หนาวชื้น"],
  temperate_boreal_dry: ["ເຂດອົບອຸ່ນ–ໜາວແຫ້ງ", "Temperate–boreal dry", "เขตอบอุ่น–หนาวแห้ง"],
};

export const passes: Copy = ["ຜ່ານ", "Pass", "ผ่าน"];
export const fails: Copy = ["ບໍ່ຜ່ານ", "Fail", "ไม่ผ่าน"];

export function emissionVerdict(metric: string, delta: number): Copy {
  if (delta < 0) return [`${metric} ຫຼຸດລົງ`, `${metric} falls`, `${metric} ลดลง`];
  if (delta > 0) return [`${metric} ເພີ່ມຂຶ້ນ`, `${metric} rises`, `${metric} เพิ่มขึ้น`];
  return [`${metric} ຄົງເດີມ`, `${metric} stays level`, `${metric} เท่าเดิม`];
}

export function overflowVerdict(baseline: number | null, policy: number | null, cumulative: number): Copy {
  if (cumulative === 0) return baseline === null
    ? ["ບໍ່ພົບຂີ້ເຫຍື້ອລົ້ນ", "No overflow", "ไม่มีขยะล้น"]
    : ["ກຳຈັດຂີ້ເຫຍື້ອລົ້ນ", "Eliminates overflow", "กำจัดขยะล้นได้ทั้งหมด"];
  if (baseline === null) return ["ເກີດຂີ້ເຫຍື້ອລົ້ນ", "Introduces overflow", "เริ่มมีขยะล้น"];
  if (policy === null) return ["ມີຂີ້ເຫຍື້ອລົ້ນ", "Overflow remains", "ยังมีขยะล้น"];
  if (policy === baseline) return ["ລົ້ນໃນປີດຽວກັນ", "Same overflow year", "ขยะล้นปีเดียวกัน"];
  if (policy < baseline) return ["ຂີ້ເຫຍື້ອລົ້ນໄວຂຶ້ນ", "Earlier overflow", "ขยะล้นเร็วขึ้น"];
  return ["ຊະລໍຂີ້ເຫຍື້ອລົ້ນ", "Delays overflow", "ชะลอขยะล้น"];
}

export const routes = [
  ["/", ["ພາບລວມ", "Overview Dashboard", "ภาพรวม"]],
  ["/benchmark", ["ປຽບທຽບທົ່ວໂລກ", "Global Benchmark", "เปรียบเทียบทั่วโลก"]],
  ["/country", ["ຂໍ້ມູນປະເທດ", "Country Profile", "ข้อมูลประเทศ"]],
  ["/vientiane", ["ວຽງຈັນ", "Vientiane City", "เวียงจันทน์"]],
  ["/simulator", ["ຈຳລອງນະໂຍບາຍ", "Scenario Simulator", "จำลองนโยบาย"]],
  ["/risk", ["ຄວາມສ່ຽງ", "Risk & Uncertainty", "ความเสี่ยงและความไม่แน่นอน"]],
  ["/air", ["ມົນລະພິດອາກາດ", "Air Pollution", "มลพิษอากาศ"]],
  ["/data-model", ["ຂໍ້ມູນແລະແບບຈຳລອງ", "Data & Model", "ข้อมูลและโมเดล"]],
  ["/reports", ["ລາຍງານ", "Reports & Export", "รายงานและส่งออก"]],
] as const;

export const cityNames: Record<string, Copy> = {
  vientiane_prefecture_field_2024: ["ນະຄອນຫຼວງວຽງຈັນ", "Vientiane Capital", "นครหลวงเวียงจันทน์"],
  vientiane_urban_core_field_2024: ["4 ເມືອງໃຈກາງວຽງຈັນ", "Vientiane four-district urban core", "เขตเมืองเวียงจันทน์ 4 เขต"],
  luang_prabang_urban_2024: ["ເຂດເມືອງຫຼວງພະບາງ", "Luang Prabang urban core", "เขตเมืองหลวงพระบาง"],
  vientiane_wb2015_legacy: ["ວຽງຈັນ WB 2015", "Vientiane WB 2015 (historical)", "เวียงจันทน์ WB 2015 (ย้อนหลัง)"],
};

export const scenarioNames: Record<string, Copy> = {
  bau_km32_overflow: ["ກໍລະນີຖານ", "Baseline", "กรณีฐาน"],
  pwmp_sanitary_no_lfg_trap: ["ຝັງກົບແບບສຸຂາພິບານ ບໍ່ດັກກາຊ", "Sanitary landfill without gas capture", "ฝังกลบถูกหลักสุขาภิบาลโดยไม่ดักก๊าซ"],
  pwmp_sanitary_with_lfg: ["ຝັງກົບພ້ອມດັກກາຊ", "Sanitary landfill with gas capture", "ฝังกลบพร้อมดักก๊าซ"],
  integrated_policy_action: ["ນະໂຍບາຍປະສົມປະສານ", "Integrated policy", "นโยบายบูรณาการ"],
  integrated_zero_overflow: ["ແຜນຈຳກັດຂີ້ເຫຍື້ອລົ້ນ", "Overflow prevention plan", "แผนป้องกันขยะล้น"],
};

export function adjustedScenarioName(id: string, capture: number): Copy {
  const names = id === "pwmp_sanitary_no_lfg_trap" && capture > 0
    ? ["ຝັງກົບແບບສຸຂາພິບານ", "Sanitary landfill", "ฝังกลบถูกหลักสุขาภิบาล"]
    : scenarioNames[id];
  return [`${names[0]} · ປັບແລ້ວ`, `${names[1]} · Adjusted`, `${names[2]} · ปรับแล้ว`];
}

export const technicalTips = {
  mcf: {
    label: ["ກັບດັກ MCF", "MCF trap", "กับดัก MCF"],
    explanation: [
      "ຫຼຸມຝັງກົບແບບສຸຂາພິບານອາດສ້າງມີເທນຫຼາຍຂຶ້ນເມື່ອຂີ້ເຫຍື້ອຍ່ອຍສະຫຼາຍໂດຍຂາດອົກຊີ ຈຶ່ງອາດເພີ່ມ GHG ຖ້າບໍ່ດັກກາຊ.",
      "Waste can generate more methane in a sanitary landfill's low-oxygen conditions, so GHG can rise without gas capture.",
      "ขยะในหลุมฝังกลบสุขาภิบาลอาจสร้างมีเทนมากขึ้นเมื่อย่อยสลายในสภาพออกซิเจนต่ำ จึงอาจปล่อย GHG สูงขึ้นเมื่อเดินระบบโดยไม่ดักก๊าซ",
    ],
  },
  screening: {
    label: ["ລະດັບຄັດກອງ", "Screening level", "ระดับคัดกรอง"],
    explanation: [
      "ແບບຈຳລອງ Box ປະເມີນວ່າຂີ້ເຫຍື້ອເພີ່ມຄວາມເຂັ້ມຂຸ້ນ PM₂.₅ ເທົ່າໃດ ເພື່ອຄັດກອງເບື້ອງຕົ້ນ.",
      "The box model estimates how much waste adds to PM₂.₅ concentrations for preliminary screening.",
      "แบบจำลอง Box ประมาณว่าขยะเพิ่มความเข้มข้น PM₂.₅ เท่าใดเพื่อใช้คัดกรองเบื้องต้น",
    ],
  },
} as const;

export const comparisonLabels = {
    collection: ["ເພີ່ມການເກັບ", "More collection", "เพิ่มการเก็บขยะ"],
    burning: ["ຫຼຸດການເຜົາ", "Less open burning", "ลดการเผา"],
    capture: ["ເພີ່ມການດັກກາຊ", "More gas capture", "เพิ่มการดักก๊าซ"],
  } as const;

export const inputNames: Record<string, Copy> = {
  population: ["ປະຊາກອນ", "Population", "ประชากร"],
  area_km2: ["ເນື້ອທີ່", "Area", "ขนาดพื้นที่"],
  msw_tons_per_day: ["ຂີ້ເຫຍື້ອຕໍ່ມື້", "Waste generated per day", "ปริมาณขยะต่อวัน"],
  landfill_remaining_capacity_tons: ["ຄວາມຈຸຝັງກົບທີ່ເຫຼືອ", "Remaining landfill capacity", "ความจุหลุมฝังกลบที่เหลือ"],
  growth_rate: ["ອັດຕາເຕີບໂຕລາຍປີ", "Annual growth rate", "อัตราการเติบโตต่อปี"],
  base_lfg_capture_efficiency: ["ອັດຕາດັກກາຊປັດຈຸບັນ", "Current landfill gas capture", "อัตราดักก๊าซปัจจุบัน"],
  "base_routing.formal_collection_rate": ["ອັດຕາເກັບຂີ້ເຫຍື້ອ", "Formal waste collection", "อัตราเก็บขยะในระบบ"],
  "base_routing.open_burn_share_of_uncollected": ["ສັດສ່ວນເຜົາຂອງຂີ້ເຫຍື້ອທີ່ບໍ່ຖືກເກັບ", "Open burning share of uncollected waste", "สัดส่วนเผาของขยะที่เก็บไม่ได้"],
  "base_routing.overflow_burn_share": ["ສັດສ່ວນເຜົາຂີ້ເຫຍື້ອລົ້ນ", "Burning share of overflow", "สัดส่วนเผาขยะล้น"],
  "base_routing.aerobic_scattered_share_of_uncollected": ["ສັດສ່ວນກະຈາຍ", "Scattering share of uncollected waste", "สัดส่วนที่กระจายของขยะที่เก็บไม่ได้"],
  "base_routing.food_animal_feed_share": ["ສັດສ່ວນເສດອາຫານສຳລັບລ້ຽງສັດ", "Food waste to animal feed", "สัดส่วนเศษอาหารที่ใช้เลี้ยงสัตว์"],
  "base_routing.wte_share_of_collected_residual": ["ຂີ້ເຫຍື້ອເຫຼືອໃຊ້ຜະລິດພະລັງງານ", "Collected residual to energy", "สัดส่วนขยะเหลือที่นำไปผลิตพลังงาน"],
  "base_routing.compost_share_of_collected_bio": ["ສັດສ່ວນອິນຊີທີ່ເຮັດຝຸ່ນ", "Collected organics to compost", "สัดส่วนขยะอินทรีย์ที่เก็บได้ไปทำปุ๋ย"],
  "base_routing.ad_share_of_collected_bio": ["ສັດສ່ວນອິນຊີທີ່ໝັກແບບບໍ່ໃຊ້ອົກຊີ", "Collected organics to anaerobic digestion", "สัดส่วนขยะอินทรีย์ที่เก็บได้ไปย่อยแบบไร้อากาศ"],
  "composition.food": ["ເສດອາຫານ", "Food", "เศษอาหาร"],
  "composition.garden": ["ເສດສວນ", "Garden waste", "เศษสวน"],
  "composition.wood": ["ໄມ້", "Wood", "ไม้"],
  "composition.paper": ["ເຈ້ຍ", "Paper", "กระดาษ"],
  "composition.textiles": ["ສິ່ງທໍ", "Textiles", "สิ่งทอ"],
  "composition.plastic": ["ພລາສຕິກ", "Plastic", "พลาสติก"],
  "composition.other_inert": ["ວັດສະດຸອື່ນ", "Other inert material", "วัสดุเฉื่อยอื่น"],
};
