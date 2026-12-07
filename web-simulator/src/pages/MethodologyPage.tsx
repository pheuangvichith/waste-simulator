import { useSimulation } from '../context/SimulationContext';
import { ResearchValidationTables } from '../policy-lab/components/tabs/ScientificAuditTab';

type CopyTuple = readonly [lo: string, en: string, th: string];

export function MethodologyPage() {
  const { lang } = useSimulation();
  const t = ([lo, en, th]: CopyTuple) => ({ lo, en, th })[lang];

  const baselineRows: Array<{
    dataset: CopyTuple;
    rate: string;
    scope: CopyTuple;
    reconciliation: CopyTuple;
    badge: string;
  }> = [
    {
      dataset: [
        'Field 2024 (v2.2.0 ຂໍ້ມູນຫຼັກ)',
        'Field 2024 (v2.2.0 Primary)',
        'Field 2024 (ชุดข้อมูลหลัก v2.2.0)',
      ],
      rate: '1,167 t/d (426 kt/yr)',
      scope: [
        'ນະຄອນຫຼວງວຽງຈັນ (3,920 km² · 1,028,914 ຄົນ)',
        'Vientiane Capital Prefecture (3,920 km² · 1,028,914 pop)',
        'นครหลวงเวียงจันทน์ (3,920 km² · 1,028,914 คน)',
      ],
      reconciliation: [
        'ລວມຂີ້ເຫຍື້ອຕົ້ນກຳເນີດທັງໝົດ (ລວມການເກັບນອກລະບົບ ແລະ ພາກການຄ້າ/ທ່ອງທ່ຽວ) — ກົງກັບຂີ້ເຫຍື້ອເຂົ້າປະຕູ KM32 ~400–422 t/d ທີ່ອັດຕາເກັບ 40% (~1.13 kg/cap/d).',
        'Source-level Vientiane Prefecture total (including informal capture & commercial/tourism streams), reconciling with ~400–422 t/d KM32 gate intake at 40% formal collection (~1.13 kg/cap/d).',
        'ปริมาณขยะต้นทางรวมทั้งจังหวัดเวียงจันทน์ (รวมการเก็บนอกระบบและภาคพาณิชย์/ท่องเที่ยว) สอดคล้องกับปริมาณเข้าด่าน KM32 ~400–422 t/วัน ที่อัตราเก็บ 40% (~1.13 kg/cap/วัน)',
      ],
      badge: 'Primary v2.2.0',
    },
    {
      dataset: [
        'WB PWMP 2025 ອ້າງອີງ',
        'WB PWMP 2025 Ref',
        'อ้างอิง WB PWMP 2025',
      ],
      rate: '1,065 t/d (389 kt/yr)',
      scope: [
        'ຂອບເຂດປະເມີນໂຄງການ WB P510198',
        'World Bank P510198 appraisal boundary',
        'ขอบเขตการประเมินโครงการ WB P510198',
      ],
      reconciliation: [
        'ຄ່າອ້າງອີງການປະເມີນໂຄງການຄຸ້ມຄອງຂີ້ເຫຍື້ອ ແລະ ພລາສຕິກຂອງທະນາຄານໂລກ (PWMP, P510198) ສຳລັບການຂະຫຍາຍບໍ່ KM32 ໄລຍະທີ 2.',
        'World Bank P510198 appraisal reference used for Plastics & Waste Management Project (PWMP) KM32 Phase-2 sanitary design sensitivity.',
        'ค่าอ้างอิงการประเมินโครงการจัดการขยะและพลาสติกของธนาคารโลก (PWMP, P510198) สำหรับการออกแบบขยายหลุมฝังกลบ KM32 ระยะที่ 2',
      ],
      badge: 'Appraisal Ref',
    },
    {
      dataset: [
        'World Bank 2021 / v1.7 ເກົ່າ',
        'World Bank 2021 / v1.7 Legacy',
        'World Bank 2021 / v1.7 เดิม',
      ],
      rate: '637 t/d (200–330 kt/yr)',
      scope: [
        'ຖານສຳຫຼວດ What a Waste 2.0 (~997k ຄົນ)',
        'Historical What a Waste 2.0 city survey (~997k pop)',
        'ฐานสำรวจ What a Waste 2.0 ในอดีต (~997k คน)',
      ],
      reconciliation: [
        'ເສັ້ນທາງປະຫວັດສາດໃນໂມເດລ v1.7 (WB 2015/2021) — ສະທ້ອນຂອບເຂດເມືອງໃນອະດີດ ແລະ ອັດຕາການເກັບກ່ອນປີ 2024; ແຍກໄວ້ເພື່ອປຽບທຽບຄວາມຕໍ່ເນື່ອງ.',
        'Earlier WB trajectory used in v1.7 Ridge benchmark — reflects pre-2024 municipal survey scope and lower peri-urban capture; kept separate from v2.2.0 physics.',
        'เส้นฐานในอดีตที่ใช้ในโมเดล Ridge v1.7 — สะท้อนขอบเขตสำรวจเมืองยุคก่อนปี 2024 จึงแยกออกจากฟิสิกส์ปิดวงจร v2.2.0 อย่างชัดเจน',
      ],
      badge: 'Legacy v1.7',
    },
    {
      dataset: [
        'ສປປ ລາວ ລະດັບປະເທດ (World Bank)',
        'Lao PDR National (World Bank)',
        'สปป.ลาว ระดับประเทศ (World Bank)',
      ],
      rate: '0.1447 kg/cap/d',
      scope: [
        'ບັນຊີລະດັບປະເທດ (236,800 km² · 7.6× ຕ່ຳກວ່າໃນເມືອງ)',
        'National rural-weighted inventory (236,800 km²)',
        'บัญชีระดับประเทศถ่วงน้ำหนักชนบท (236,800 km²)',
      ],
      reconciliation: [
        'ຄ່າສະເລ່ຍລະດັບຊາດທີ່ຖ່ວງນ້ຳໜັກຊົນນະບົດ ແລະ ຈຸດຖິ້ມຂີ້ເຫຍື້ອ — ບໍ່ແມ່ນຕົວແທນຂອງນະຄອນຫຼວງວຽງຈັນ (1.13 kg/cap/d).',
        'National rural-weighted & disposal-site inventory across 236,800 km² — not representative of urban Vientiane Capital (1.13 kg/cap/d).',
        'ค่าเฉลี่ยระดับประเทศที่ถ่วงน้ำหนักพื้นที่ชนบทและจุดทิ้งขยะทั่ว 236,800 km² ไม่ใช่ตัวแทนของเขตเมืองนครหลวงเวียงจันทน์ (1.13 kg/cap/วัน)',
      ],
      badge: 'National Scope',
    },
  ];

  const references: Array<{
    citation: string;
    detail: CopyTuple;
    url: string;
    linkLabel: string;
  }> = [
    {
      citation: 'IPCC (2019) — 2019 Refinement to the 2006 IPCC Guidelines for National Greenhouse Gas Inventories, Vol. 5: Waste',
      detail: [
        'ບົດທີ 2–5: ການຄິດໄລ່ First-Order Decay (FOD), DOCf, MCF, LFG recovery, ການຍ່ອຍສະຫຼາຍຊີວະພາບ (4.B) ແລະ ການເຜົາໄໝ້/ເຜົາກາງແຈ້ງ (4.C).',
        'Chapters 2–5: Tier-2 First-Order Decay (FOD), DOCf, MCF, LFG recovery, biological treatment (4.B), and incineration/open burning (4.C).',
        'บทที่ 2–5: แบบจำลอง First-Order Decay (FOD), DOCf, MCF, การดักจับก๊าซ LFG, การหมัก/ย่อยสลาย (4.B) และการเผา (4.C)',
      ],
      url: 'https://www.ipcc-nggip.iges.or.jp/public/2019rf/vol5.html',
      linkLabel: 'ipcc-nggip.iges.or.jp/public/2019rf/vol5.html',
    },
    {
      citation: 'Wiedinmyer, C., Yokelson, R. J., & Gullett, B. K. (2014) — Environmental Science & Technology, 48(16), 9523–9530',
      detail: [
        'ປັດໄຈການປ່ອຍມົນລະພິດຈາກການເຜົາຂີ້ເຫຍື້ອກາງແຈ້ງຖານແຫ້ງ: Global Emissions of Trace Gases, PM, and Hazardous Pollutants (PM₂.₅ EF = 9.8 kg/t dry, ຊ່ວງ 7.0–25.0 kg/t; BC = 0.65 kg/t).',
        'Global Emissions of Trace Gases, Particulate Matter, and Hazardous Air Pollutants from Open Burning of Domestic Waste (PM₂.₅ EF = 9.8 kg/t dry, range 7.0–25.0 kg/t; BC = 0.65 kg/t).',
        'ค่าปัจจัยการปล่อยมลพิษจากการเผาขยะกลางแจ้งฐานแห้ง (Global Emissions from Open Burning of Domestic Waste: PM₂.₅ EF = 9.8 kg/t dry, ช่วง 7.0–25.0 kg/t; BC = 0.65 kg/t)',
      ],
      url: 'https://doi.org/10.1021/es502250z',
      linkLabel: 'DOI: 10.1021/es502250z',
    },
    {
      citation: 'World Bank (2021) — What a Waste 2.0 & Lao PDR Urban Solid Waste Management Assessment (P171011)',
      detail: [
        'ຖານຂໍ້ມູນຂີ້ເຫຍື້ອໂລກ 126 ປະເທດ ແລະ ການສຳຫຼວດຂີ້ເຫຍື້ອວຽງຈັນໄລຍະກ່ອນໜ້າ (637 t/d legacy trajectory; Lao PDR national 0.1447 kg/cap/d).',
        'Global 126-country waste benchmark dataset and earlier Lao PDR urban waste baseline (637 t/d legacy trajectory; Lao PDR national 0.1447 kg/cap/d).',
        'ฐานข้อมูลขยะโลก 126 ประเทศ และการประเมินการจัดการขยะชุมชน สปป.ลาว (ฐานเดิม 637 t/วัน; ค่าเฉลี่ยประเทศ 0.1447 kg/cap/วัน)',
      ],
      url: 'https://projects.worldbank.org/en/projects-operations/project-detail/P171011',
      linkLabel: 'World Bank P171011',
    },
    {
      citation: 'World Bank (2025) — Lao PDR Plastics and Waste Management Project (PWMP, P510198)',
      detail: [
        'ເອກະສານປະເມີນໂຄງການ KM32 Sanitary Landfill ໄລຍະທີ 2 ແລະ ອັດຕາອ້າງອີງ 1,065 t/d ສຳລັບນະຄອນຫຼວງວຽງຈັນ.',
        'Project appraisal reference for Vientiane Capital KM32 Phase-2 sanitary cell expansion, LFG recovery, and 1,065 t/d reference intake.',
        'เอกสารประเมินโครงการขยายหลุมฝังกลบ KM32 ระยะที่ 2 ระบบดักจับ LFG และค่าอ้างอิง 1,065 t/วัน สำหรับนครหลวงเวียงจันทน์',
      ],
      url: 'https://projects.worldbank.org/en/projects-operations/project-detail/P510198',
      linkLabel: 'World Bank P510198',
    },
    {
      citation: 'JICA (2021) — Data Collection Survey on Solid Waste Management in Vientiane Capital',
      detail: [
        'ການສຳຫຼວດອັດຕາການເກັບຂີ້ເຫຍື້ອ, ອົງປະກອບຂີ້ເຫຍື້ອ 7 ປະເພດ, ການຣີໄຊເຄິນນອກລະບົບ ແລະ ປະລິມານຂີ້ເຫຍື້ອເຂົ້າປະຕູ KM32 (VCOMS).',
        'Field survey of Vientiane collection coverage, 7-fraction waste composition, informal recovery, and KM32 gate-intake reconciliation with VCOMS.',
        'การสำรวจภาคสนามด้านอัตราการเก็บขยะ องค์ประกอบขยะ 7 กลุ่ม การรีไซเคิลนอกระบบ และปริมาณขยะเข้าบ่อ KM32 (VCOMS)',
      ],
      url: 'https://openjicareport.jica.go.jp/',
      linkLabel: 'openjicareport.jica.go.jp',
    },
    {
      citation: 'Lao Statistics Bureau (2024–2025) — LAOSIS Population & Demographic Projections (Vientiane Capital: 1,028,914)',
      detail: [
        'ຖານຂໍ້ມູນປະຊາກອນທາງການຂອງນະຄອນຫຼວງວຽງຈັນ ແລະ ອັດຕາການຂະຫຍາຍຕົວສຳລັບການຈຳລອງປີ 2025–2040.',
        'Official Vientiane Capital Prefecture demographic baseline (1,028,914 inhabitants) and urban growth calibration for 2025–2040 projections.',
        'ข้อมูลประชากรทางการของนครหลวงเวียงจันทน์ (1,028,914 คน) และอัตราการเติบโตสำหรับแบบจำลองปี 2025–2040',
      ],
      url: 'https://laosis.lsb.gov.la/',
      linkLabel: 'laosis.lsb.gov.la',
    },
    {
      citation: 'European Commission JRC (2024) — EDGAR v8.0 / AR5 Waste GHG (4.A–4.C) & v8.1 Air Pollutant Inventories',
      detail: [
        'ຂໍ້ມູນອ້າງອີງລະດັບໂລກ 126 ປະເທດ ສຳລັບການກວດສອບແບບບໍ່ປັບຄ່າ (Zero-Fit Physics Validation) ໂດຍແຍກ IPCC 4.D Wastewater ອອກ.',
        'Global emissions inventory used for 126-country zero-fit physics validation across IPCC 4.A–4.C (strictly excluding 4.D Wastewater).',
        'ฐานข้อมูลการปล่อยก๊าซเรือนกระจกและมลพิษทางอากาศระดับโลก ใช้ตรวจสอบแบบจำลองฟิสิกส์ 126 ประเทศในหมวด IPCC 4.A–4.C (แยก 4.D น้ำเสียออก)',
      ],
      url: 'https://edgar.jrc.ec.europa.eu/',
      linkLabel: 'edgar.jrc.ec.europa.eu',
    },
    {
      citation: 'Climate TRACE v6 (2024–2025) — Global Solid Waste Disposal Asset Inventory (KM32 Asset #46013692)',
      detail: [
        'ການກວດສອບທາງດາວທຽມ ແລະ ບັນຊີແຫຼ່ງຖິ້ມຂີ້ເຫຍື້ອລະດັບສະຖານທີ່ໃນ ສປປ ລາວ (ລວມທັງຂອບເຂດບາງສ່ວນຂອງ KM32).',
        'Asset-level satellite & facility emissions triangulation for Lao PDR dumpsite assets, including partial-coverage KM32 asset #46013692.',
        'ข้อมูลดาวเทียมระดับสินทรัพย์เพื่อเทียบเคียงการปล่อยก๊าซจากหลุมฝังกลบใน สปป.ลาว (รวมถึงสินทรัพย์ KM32 #46013692)',
      ],
      url: 'https://climatetrace.org/',
      linkLabel: 'climatetrace.org',
    },
  ];

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="border-b border-slate-200 pb-4">
        <div className="text-xs text-slate-500">
          {t([
            'ການປຽບທຽບມາດຕະຖານ & ຄວາມຖືກຕ້ອງ · ຂໍ້ກຳນົດຟີຊິກ v2.2.0 & ຂອບເຂດປ້ອງກັນ',
            'Benchmarking & Rigor · v2.2.0 Physics Specification & Guardrail Invariants',
            'มาตรฐานและความแม่นยำ · ข้อกำหนดฟิสิกส์ v2.2.0 และเกณฑ์ควบคุมความถูกต้อง',
          ])}
        </div>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
          {t([
            'ລະບຽບວິທີການຄຳນວນ ແລະ ຂອບເຂດປ້ອງກັນທາງວິສະວະກຳ',
            'Model Methodology & Engineering Guardrails',
            'ระเบียบวิธีคำนวณของแบบจำลองและเกณฑ์ควบคุมทางวิศวกรรม',
          ])}
        </h1>
      </div>

      {/* 1. Closed-Loop Mass Balance */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="font-display text-base font-semibold text-slate-900">
          {t([
            '1. ຫຼັກການດຸ່ນດ່ຽງມວນຂີ້ເຫຍື້ອແບບປິດວົງຈອນ (100% Closed-Loop Mass Balance)',
            '1. Closed-Loop Mass Balance Invariant',
            '1. หลักการสมดุลมวลขยะแบบปิดวงจร (Closed-Loop Mass Balance)',
          ])}
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          {t([
            'ທຸກໆປີຂອງການຈຳລອງຈະຮັກສາມວນຂີ້ເຫຍື້ອເທດສະບານທີ່ເກີດຂຶ້ນໃຫ້ຄົບ 100.0% ພໍດີຜ່ານຊ່ອງທາງປາຍທາງທີ່ບໍ່ຊ້ຳຊ້ອນກັນ ໂດຍຟັງຊັນ ',
            'Every annual timestep strictly conserves 100.0% of generated municipal solid waste across mutually exclusive end-of-life fates via ',
            'ทุกปีของการจำลองจะรักษามวลขยะมูลฝอยชุมชนที่เกิดขึ้นให้ครบ 100.0% พอดีผ่านปลายทางที่ไม่ทับซ้อนกันโดยฟังก์ชัน ',
          ])}
          <span className="font-mono text-slate-800">allocateWasteMass()</span>:
        </p>
        <div className="rounded-md bg-slate-50 border border-slate-200 px-4 py-3 font-mono text-xs text-slate-800 overflow-x-auto">
          M_total(t) = M_landfill(t) + M_wte(t) + M_recycled(t) + M_animal_feed(t) + M_composted_AD(t) + M_open_burn(t) + M_open_dump(t) + M_aerobic_scattered(t)
        </div>
        <p className="text-xs text-slate-600 leading-relaxed">
          {t([
            'ເມື່ອເປົ້າໝາຍການຣີໄຊເຄິນ ແລະ ການໝັກປຸ໋ຍເຂົ້າໃກ້ອັດຕາການເກັບຂີ້ເຫຍື້ອໃນລະບົບ, ',
            'When user-defined recycling and composting targets approach formal collection coverage, ',
            'เมื่อเป้าหมายการรีไซเคิลและการหมักปุ๋ยเข้าใกล้อัตราการเก็บขยะเข้าระบบ ',
          ])}
          <span className="font-mono text-slate-900">evaluateGuardrails()</span>{' '}
          {t([
            'ຈະແຈ້ງເຕືອນ ',
            'emits a live ',
            'จะแสดงคำเตือน ',
          ])}
          <span className="font-mono text-slate-900">MASS_CONSTRAINT</span>{' '}
          {t([
            'ທັນທີ ແລະ ຕົວຈັດສັນມວນຈະປ້ອງກັນບໍ່ໃຫ້ຂີ້ເຫຍື້ອສ່ວນທີ່ເຫຼືອຕິດລົບ. ຄວາມຈຸ KM32 ຕິດຕາມຄວາມຈຸເດີມທີ່ຍັງເຫຼືອ (',
            'warning, while the allocator prevents negative residual or uncollected mass. KM32 tracks remaining baseline capacity (',
            'ทันที และตัวจัดสรรมวลจะป้องกันไม่ให้มวลคงเหลือติดลบ โดย KM32 ติดตามความจุเดิมที่เหลืออยู่ (',
          ])}
          <span className="font-mono text-slate-800">1.05 Mt</span>
          {t([
            ') ບວກກັບການຂະຫຍາຍບໍ່ສະອາດໄລຍະທີ 2.',
            ') plus optional Phase-2 sanitary expansion.',
            ') ร่วมกับการขยายหลุมฝังกลบถูกหลักสุขาภิบาลระยะที่ 2',
          ])}
        </p>
      </section>

      {/* 2. IPCC FOD & GWP100 */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="font-display text-base font-semibold text-slate-900">
          {t([
            '2. ໂມເດລການຍ່ອຍສະຫຼາຍ IPCC 7 ອົງປະກອບ (FOD) & ຖານ GWP100',
            '2. IPCC 7-Fraction First-Order Decay (FOD) & GWP100 Basis',
            '2. แบบจำลองการย่อยสลายอันดับหนึ่ง IPCC 7 องค์ประกอบ (FOD) และฐาน GWP100',
          ])}
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          {t([
            'ການເກີດມີເທນປະຕິບັດຕາມມາດຕະຖານ IPCC 2006 / 2019 Refinement Volume 5 Tier-2 FOD ແຍກຕາມ 7 ກຸ່ມຂີ້ເຫຍື້ອ (',
            'Methane generation follows the IPCC 2006 / 2019 Refinement Volume 5 Tier-2 FOD model across 7 waste fractions (',
            'การเกิดก๊าซมีเทนคำนวณตามมาตรฐาน IPCC 2006 / 2019 Refinement Volume 5 Tier-2 FOD แยก 7 กลุ่มขยะ (',
          ])}
          <span className="font-mono text-slate-800">food</span>, <span className="font-mono text-slate-800">garden</span>, <span className="font-mono text-slate-800">paper</span>, <span className="font-mono text-slate-800">wood</span>, <span className="font-mono text-slate-800">textiles</span>, <span className="font-mono text-slate-800">plastic</span>, <span className="font-mono text-slate-800">other_inert</span>
          {t([
            ') ພ້ອມການຄຳນວນມວນສະສົມຍ້ອນຫຼັງ 100 ປີແບບ Piecewise:',
            ') with a 100-year piecewise spin-up:',
            ') พร้อมการคำนวณมวลคาร์บอนสะสมย้อนหลัง 100 ปีแบบ Piecewise:',
          ])}
        </p>
        <div className="rounded-md bg-slate-50 border border-slate-200 px-4 py-3 font-mono text-xs text-slate-800 space-y-1 overflow-x-auto">
          <div>DDOCm_decayed,i(t) = DDOCm_pool,i(t−1) · (1 − e^(−k_i(MAT, MAP)))</div>
          <div>CH4_net(t) = Σ_i [CH4_gen,i(t) · MCF] · (1 − R_LFG) · (1 − OX_cover)</div>
          <div>GWP100(CH4): AR5 = 28 (default) · AR6 non-fossil = 25.3 (Expert Lab toggle)</div>
        </div>
        <p className="text-xs text-slate-600 leading-relaxed">
          {t([
            'ອັດຕາການຍ່ອຍສະຫຼາຍຕາມພູມອາກາດ ',
            'Climate-zoned decay rates ',
            'อัตราการย่อยสลายตามเขตภูมิอากาศ ',
          ])}
          <span className="font-mono text-slate-800">k_i</span>{' '}
          {t([
            'ເລືອກຈາກ ',
            'are selected from ',
            'เลือกจาก ',
          ])}
          <span className="font-mono text-slate-800">IPCC_K_RATES</span>{' '}
          {t([
            'ໂດຍໃຊ້ອຸນຫະພູມສະເລ່ຍປີ (',
            'using mean annual temperature (',
            'โดยใช้อุณหภูมิเฉลี่ยรายปี (',
          ])}
          <span className="font-mono text-slate-800">MAT = 26.8 °C</span>) {t(['ແລະ ປະລິມານນ້ຳຝົນ (', 'and precipitation (', 'และปริมาณน้ำฝน ('])}
          <span className="font-mono text-slate-800">MAP = 1,660 mm</span>{' '}
          {t(['ໃນວຽງຈັນ, ', 'in Vientiane, ', 'ในเวียงจันทน์, '])}
          <span className="font-mono text-slate-800">tropical_wet</span>).{' '}
          {t([
            'ສຳປະສິດ MCF ປະກອບມີ ',
            'Methane Correction Factors follow ',
            'ค่าตัวคูณ MCF ประกอบด้วย ',
          ])}
          <span className="font-mono text-slate-800">MCF = 1.0</span>{' '}
          {t(['(ບໍ່ຝັງກົບສະອາດເລິກ), ', '(managed deep anaerobic), ', '(หลุมฝังกลบสะอาดลึก), '])}
          <span className="font-mono text-slate-800">0.8</span>{' '}
          {t(['(ຖິ້ມເລິກບໍ່ມີການຈັດການ), ແລະ ', '(unmanaged deep), and ', '(ทิ้งลึกไม่มีการจัดการ), และ '])}
          <span className="font-mono text-slate-800">0.4</span>{' '}
          {t([
            '(ຖິ້ມຕື້ນ) — ເຊິ່ງສະທ້ອນ "MCF Trap" ເມື່ອສ້າງບໍ່ສະອາດແຕ່ບໍ່ຕິດຕັ້ງລະບົບດູດກ໊າຊ LFG.',
            '(unmanaged shallow) — capturing the MCF Trap when sanitary cells lack LFG recovery.',
            '(ทิ้งตื้น) — ซึ่งสะท้อน "กับดัก MCF" เมื่อขยายหลุมฝังกลบสะอาดโดยไม่ดักจับก๊าซ LFG',
          ])}
        </p>
      </section>

      {/* 3. Separated PM2.5 */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="font-display text-base font-semibold text-slate-900">
          {t([
            '3. ການແຍກປະລິມານຝຸ່ນ PM₂.₅ ຈາກໂມເດລກ່ອງອາກາດຄັດກອງ',
            '3. Separated PM2.5 Emission Loading vs. Screening Box Model',
            '3. การแยกปริมาณการปล่อยฝุ่น PM₂.₅ ออกจากแบบจำลองกล่องอากาศคัดกรอง',
          ])}
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          {t([
            'ຜົນລັບດ້ານຄຸນນະພາບອາກາດແຍກມວນຝຸ່ນທີ່ປ່ອຍອອກສູ່ບັນຍາກາດ ອອກຈາກຄວາມເຂັ້ມຂຸ້ນໃນແອ່ງອາກາດຢ່າງຊັດເຈນ:',
            'Air quality outputs strictly separate emission inventory mass flux from ambient screening concentration:',
            'ผลลัพธ์ด้านคุณภาพอากาศแยกมวลฝุ่นที่ปล่อยออกสู่บรรยากาศออกจากความเข้มข้นเฉลี่ยในแอ่งอากาศอย่างชัดเจน:',
          ])}
        </p>
        <ul className="list-disc pl-5 text-xs text-slate-600 space-y-1.5 leading-relaxed">
          <li>
            <strong className="text-slate-900">
              {t([
                'Track A — ປະລິມານການປ່ອຍຝຸ່ນ (t PM₂.₅/ປີ):',
                'Track A — Emission Loading (t PM2.5/yr):',
                'Track A — ปริมาณการปล่อยฝุ่น (t PM₂.₅/ปี):',
              ])}
            </strong>{' '}
            {t([
              'ໃຊ້ປັດໄຈການເຜົາກາງແຈ້ງຖານແຫ້ງຂອງ Wiedinmyer et al. (2014) ຊ່ວງ ',
              'Uses Wiedinmyer et al. (2014) dry-basis open-burning factors spanning ',
              'ใช้ค่าปัจจัยการเผากลางแจ้งฐานแห้งของ Wiedinmyer et al. (2014) ช่วง ',
            ])}
            <span className="font-mono text-slate-800">7.0–25.0 kg PM2.5/t</span>{' '}
            {t(['(ຄ່າກາງ ', '(flaming to damp smoldering around base ', '(ค่าฐาน '])}
            <span className="font-mono text-slate-800">9.8 kg/t dry</span>; Black Carbon{' '}
            <span className="font-mono text-slate-800">0.65 kg/t dry</span>) + WtE (
            <span className="font-mono text-slate-800">0.02 kg PM2.5/t wet</span>).
          </li>
          <li>
            <strong className="text-slate-900">
              {t([
                'Track B — ໂມເດລກ່ອງອາກາດຄັດກອງ (µg/m³):',
                'Track B — Screening-Level Box Model (µg/m³):',
                'Track B — แบบจำลองกล่องอากาศคัดกรอง (µg/m³):',
              ])}
            </strong>{' '}
            {t(['ຄິດໄລ່ຄວາມເຂັ້ມຂຸ້ນເພີ່ມໃນແອ່ງອາກາດຜ່ານສູດ ', 'Computes basin increment via ', 'คำนวณความเข้มข้นส่วนเพิ่มในแอ่งอากาศผ่านสมการ '])}
            <span className="font-mono text-slate-800">ΔC = (Q_flux · √A) / VC</span>{' '}
            {t(['ທົ່ວນະຄອນຫຼວງວຽງຈັນ (', 'across Vientiane Capital Prefecture (', 'ทั่วนครหลวงเวียงจันทน์ ('])}
            <span className="font-mono text-slate-800">A = 3,920 km²</span>,{' '}
            <span className="font-mono text-slate-800">√A = 62.61 km</span>),{' '}
            {t([
              'ດ້ວຍຄ່າລະບາຍອາກາດລາຍປີ ',
              'with annual harmonic ventilation ',
              'ด้วยค่าการระบายอากาศเฉลี่ยรายปี ',
            ])}
            <span className="font-mono text-slate-800">VC = 1,512 m²/s</span>{' '}
            {t(['ແລະ ລະດູແລ້ງ ', 'and dry-season stagnation ', 'และช่วงอากาศนิ่งฤดูแล้ง '])}
            <span className="font-mono text-slate-800">VC = 830 m²/s</span>{' '}
            {t(['ຄູນຕົວຄູນການເຜົາລະດູແລ້ງ ', 'amplified by a ', 'คูณตัวคูณการเผาฤดูแล้ง '])}
            <span className="font-mono text-slate-800">1.8×</span>.
          </li>
        </ul>
      </section>

      {/* 4. Baseline & Scope Reconciliation (P0-5 + P1-2) */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-slate-900">
            {t([
              '4. ການທຽບ ແລະ ປະສານສອດຄ່ອງຂອບເຂດຂໍ້ມູນຖານ (Baseline & Scope Reconciliation)',
              '4. Baseline & Scope Reconciliation',
              '4. การเทียบและประสานความสอดคล้องของชุดข้อมูลฐาน (Baseline & Scope Reconciliation)',
            ])}
          </h2>
          <span className="font-mono text-[11px] text-slate-500">
            {t(['4 ແຫຼ່ງຂໍ້ມູນອ້າງອີງ', '4 Reference Datasets', '4 ชุดข้อมูลอ้างอิง'])}
          </span>
        </div>
        <p className="text-xs text-slate-600 leading-relaxed">
          {t([
            'ຄວາມແຕກຕ່າງຂອງປະລິມານຂີ້ເຫຍື້ອລະຫວ່າງບົດລາຍງານເກີດຈາກຂອບເຂດການວັດແທກ (ຂີ້ເຫຍື້ອຕົ້ນທາງທັງໝົດ ທຽບກັບ ຂີ້ເຫຍື້ອເຂົ້າປະຕູບໍ່ຝັງກົບ ຫຼື ຄ່າສະເລ່ຍລະດັບຊາດ). ຕາຕະລາງລຸ່ມນີ້ອະທິບາຍຄວາມສອດຄ່ອງຂອງທັງ 4 ຊຸດຂໍ້ມູນຢ່າງໂປ່ງໃສ:',
            'Differences across waste generation figures reflect measurement boundary (source-level prefecture generation vs. KM32 landfill gate intake vs. rural-weighted national inventory). The table below reconciles all four reference datasets transparently:',
            'ความแตกต่างของตัวเลขขยะระหว่างรายงานเกิดจากขอบเขตการวัด (ปริมาณขยะต้นทางทั้งจังหวัด เทียบกับ ขยะเข้าด่านบ่อฝังกลบ หรือค่าเฉลี่ยระดับประเทศ) ตารางด้านล่างประสานความสอดคล้องของทั้ง 4 ชุดข้อมูลอย่างโปร่งใส:',
          ])}
        </p>
        <div className="overflow-x-auto rounded-md border border-slate-200">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
              <tr>
                <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                  {t(['ຊຸດຂໍ້ມູນ', 'Dataset', 'ชุดข้อมูล'])}
                </th>
                <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                  {t(['ອັດຕາ / ປະລິມານ', 'Rate / Volume', 'อัตรา / ปริมาณ'])}
                </th>
                <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                  {t(['ຂອບເຂດພື້ນທີ່', 'Spatial Scope', 'ขอบเขตพื้นที่'])}
                </th>
                <th className="px-3 py-2.5 font-semibold">
                  {t(['ຄຳອະທິບາຍຄວາມສອດຄ່ອງ', 'Reconciliation & Accounting Basis', 'คำอธิบายความสอดคล้อง'])}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {baselineRows.map((row) => (
                <tr key={row.badge} className="hover:bg-slate-50/70 align-top">
                  <td className="px-3 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                    <div>{t(row.dataset)}</div>
                    <span className="mt-1 inline-block rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                      {row.badge}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-mono font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                    {row.rate}
                  </td>
                  <td className="px-3 py-2.5 text-slate-700 min-w-[170px]">{t(row.scope)}</td>
                  <td className="px-3 py-2.5 text-slate-600 leading-relaxed min-w-[240px]">
                    {t(row.reconciliation)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <ResearchValidationTables lang={lang} />

      {/* Vientiane Policy Lab */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="font-display text-base font-semibold text-slate-900">
          {t([
            'ຫ້ອງທົດລອງນະໂຍບາຍວຽງຈັນ (Vientiane Policy Lab)',
            'Vientiane Policy Lab',
            'ห้องปฏิบัติการนโยบายเวียงจันทน์ (Vientiane Policy Lab)',
          ])}
        </h2>
        <p className="text-xs text-slate-600 leading-relaxed">
          {t([
            'Policy Lab ດຳເນີນການຈຳລອງນະໂຍບາຍຂີ້ເຫຍື້ອ ແລະ ການປ່ອຍມົນລະພິດວຽງຈັນ ໂດຍໃຊ້ສະຖານະການ ',
            'Policy Lab runs the Vientiane Waste & Emission Policy Simulator using ',
            'Policy Lab รันแบบจำลองนโยบายขยะและการปล่อยก๊าซของเวียงจันทน์โดยใช้ฉากทัศน์ ',
          ])}
          <span className="font-mono text-slate-800">v2.2.0</span>{' '}
          {t([
            '(Field 2024 ທຽບກັບ WB 2015) ແລະ ລາຍງານຄວາມໜາແໜ້ນ GHG ເປັນ ',
            'scenarios (Field 2024 vs WB 2015 baselines) and reports greenhouse gas intensity in ',
            '(Field 2024 เทียบกับ WB 2015) และรายงานความหนาแน่นก๊าซเรือนกระจกเป็น ',
          ])}
          <span className="font-mono text-slate-800">t CO₂e/km²/yr</span>
          {t([
            ', ຂະນະທີ່ໜ້າຫຼັກລາຍງານປະລິມານລວມຕໍ່ປີເປັນ ',
            ', while the main workspace reports annual totals in ',
            ' ขณะที่พื้นที่ทำงานหลักรายงานปริมาณรวมรายปีเป็น ',
          ])}
          <span className="font-mono text-slate-800">kt CO₂e/yr</span>{' '}
          {t(['ສຳລັບວຽງຈັນ ແລະ ', 'for Vientiane and ', 'สำหรับเวียงจันทน์ และ '])}
          <span className="font-mono text-slate-800">Mt CO₂e/yr</span>{' '}
          {t(['ສຳລັບພາບລວມທົ່ວໂລກ.', 'for Global Aggregate.', 'สำหรับภาพรวมทั่วโลก'])}
        </p>
      </section>

      {/* References & Citations (P1-5) */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="font-display text-base font-semibold text-slate-900">
          {t([
            'ເອກະສານອ້າງອີງ ແລະ ແຫຼ່ງຂໍ້ມູນ (References & Citations)',
            'References & Citations',
            'เอกสารอ้างอิงและแหล่งข้อมูล (References & Citations)',
          ])}
        </h2>
        <ol className="divide-y divide-slate-100 text-xs">
          {references.map((ref, idx) => (
            <li key={ref.citation} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
              <div className="font-medium text-slate-900">
                <span className="font-mono text-slate-500 mr-1.5">[{idx + 1}]</span>
                {ref.citation}
              </div>
              <p className="text-slate-600 leading-relaxed">{t(ref.detail)}</p>
              <div>
                <a
                  href={ref.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-[11px] text-[#0D7A5F] hover:underline"
                >
                  {ref.linkLabel}
                </a>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
