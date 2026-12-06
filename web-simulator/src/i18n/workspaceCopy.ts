import type { PageRoute } from '../simulation/types';

export type WorkspaceLang = 'lo' | 'en' | 'th';

export interface WorkspaceCopy {
  navGroups: {
    core: string;
    env: string;
    rigor: string;
  };
  routes: Record<PageRoute, { label: string; group: string }>;
  topBar: {
    brand: string;
    vientiane: string;
    global: string;
    scenario: string;
    quickJump: string;
    copyLink: string;
    copied: string;
    exportBtn: string;
    downloadCsv: string;
    downloadCsvSub: string;
    downloadJson: string;
    downloadJsonSub: string;
    inspector: string;
  };
  sidebar: {
    resetBau: string;
    footerNote: string;
  };
  inspector: {
    title: string;
    quickPresets: string;
    expertLab: string;
    gwpLabel: string;
    ar5Label: string;
    ar6Label: string;
  };
  overview: {
    subtitle: string;
    title: string;
    spatialBtn: string;
    expertLabBtn: string;
    presetStripLabel: string;
    activeTag: string;
    selectTag: string;
    ghgLens: string;
    overflowLens: string;
    pm25Lens: string;
    whatHappensIn: string;
    ghgDriversTitle: string;
    wasteFateTitle: string;
    pm25Title: string;
    inspectGhgBtn: string;
    inspectLandfillBtn: string;
    inspectPm25Btn: string;
    noOverflow: string;
    overflowYearLabel: string;
  };
}

export const WORKSPACE_COPY: Record<WorkspaceLang, WorkspaceCopy> = {
  en: {
    navGroups: {
      core: 'Core Workspace',
      env: 'Environmental Models',
      rigor: 'Benchmarking & Rigor',
    },
    routes: {
      '/': { label: 'Overview', group: 'Core Workspace' },
      '/spatial': { label: 'Spatial Explorer', group: 'Core Workspace' },
      '/policy-lab': { label: 'Policy Lab', group: 'Core Workspace' },
      '/ghg': { label: 'GHG Trajectory', group: 'Environmental Models' },
      '/landfill': { label: 'Landfill & Mass Flow', group: 'Environmental Models' },
      '/air-quality': { label: 'Air Quality (PM2.5)', group: 'Environmental Models' },
      '/benchmark': { label: 'Cross-Regional', group: 'Benchmarking & Rigor' },
      '/scenarios': { label: 'Scenario Matrix', group: 'Benchmarking & Rigor' },
      '/methodology': { label: 'Methodology', group: 'Benchmarking & Rigor' },
    },
    topBar: {
      brand: 'Waste Simulator',
      vientiane: 'Vientiane Capital',
      global: 'Global Aggregate',
      scenario: 'Scenario',
      quickJump: 'Quick Jump',
      copyLink: 'Copy link',
      copied: 'Copied',
      exportBtn: 'Export',
      downloadCsv: 'Download 15-Year CSV',
      downloadCsvSub: 'Full trajectory & air quality table',
      downloadJson: 'Download Scenario JSON',
      downloadJsonSub: 'Parameters, guardrails & artifact',
      inspector: 'Inspector',
    },
    sidebar: {
      resetBau: 'Reset to BAU 2025',
      footerNote: 'Vientiane & Global MSW · Offline GeoJSON · IPCC FOD',
    },
    inspector: {
      title: 'Simulation Controls',
      quickPresets: 'Quick Presets',
      expertLab: 'Expert Lab',
      gwpLabel: 'GWP100 Basis',
      ar5Label: 'AR5 · CH₄ = 28',
      ar6Label: 'AR6 · CH₄ = 25.3',
    },
    overview: {
      subtitle: '15-Year Municipal Waste, Landfill & Air Quality Workspace',
      title: 'Waste & Climate Scenario Simulator',
      spatialBtn: 'Spatial Explorer',
      expertLabBtn: 'Open Expert Lab',
      presetStripLabel: 'Policy Scenario',
      activeTag: 'Active',
      selectTag: 'Select',
      ghgLens: 'GHG Trajectory',
      overflowLens: 'KM32 Capacity',
      pm25Lens: 'Urban PM2.5',
      whatHappensIn: 'What changes in',
      ghgDriversTitle: 'GHG Drivers',
      wasteFateTitle: 'Waste Fate Breakdown',
      pm25Title: 'Screening Air Quality',
      inspectGhgBtn: 'Inspect GHG curve',
      inspectLandfillBtn: 'Inspect landfill flow',
      inspectPm25Btn: 'Inspect PM2.5',
      noOverflow: 'No overflow through 2040',
      overflowYearLabel: 'Overflow year',
    },
  },
  lo: {
    navGroups: {
      core: 'ໜ້າຫຼັກ',
      env: 'ແບບຈຳລອງສິ່ງແວດລ້ອມ',
      rigor: 'ມາດຕະຖານ ແລະ ວິທີການ',
    },
    routes: {
      '/': { label: 'ພາບລວມ', group: 'ໜ້າຫຼັກ' },
      '/spatial': { label: 'ແຜນທີ່ພື້ນທີ່', group: 'ໜ້າຫຼັກ' },
      '/policy-lab': { label: 'ຫ້ອງທົດລອງນະໂຍບາຍ', group: 'ໜ້າຫຼັກ' },
      '/ghg': { label: 'ທ່າອ່ຽງ GHG', group: 'ແບບຈຳລອງສິ່ງແວດລ້ອມ' },
      '/landfill': { label: 'ຫຼຸມຝັງກົບ ແລະ ມວນສານ', group: 'ແບບຈຳລອງສິ່ງແວດລ້ອມ' },
      '/air-quality': { label: 'ຄຸນນະພາບອາກາດ (PM2.5)', group: 'ແບບຈຳລອງສິ່ງແວດລ້ອມ' },
      '/benchmark': { label: 'ທຽບລະດັບພາກພື້ນ', group: 'ມາດຕະຖານ ແລະ ວິທີການ' },
      '/scenarios': { label: 'ຕາຕະລາງສະຖານະການ', group: 'ມາດຕະຖານ ແລະ ວິທີການ' },
      '/methodology': { label: 'ວິທີການຄິດໄລ່', group: 'ມາດຕະຖານ ແລະ ວິທີການ' },
    },
    topBar: {
      brand: 'ແບບຈຳລອງຂີ້ເຫຍື້ອ',
      vientiane: 'ນະຄອນຫຼວງວຽງຈັນ',
      global: 'ພາບລວມທົ່ວໂລກ',
      scenario: 'ສະຖານະການ',
      quickJump: 'ຄົ້ນຫາດ່ວນ',
      copyLink: 'ຄັດລອກລິ້ງ',
      copied: 'ຄັດລອກແລ້ວ',
      exportBtn: 'ສົ່ງອອກ',
      downloadCsv: 'ດາວໂຫຼດ CSV 15 ປີ',
      downloadCsvSub: 'ຕາຕະລາງການປ່ອຍອາຍພິດ ແລະ ອາກາດ',
      downloadJson: 'ດາວໂຫຼດ JSON',
      downloadJsonSub: 'ຕົວແປ, ເກນກວດສອບ ແລະ ຜົນລັບ',
      inspector: 'ແຜງຄວບຄຸມ',
    },
    sidebar: {
      resetBau: 'ຄືນຄ່າ BAU 2025',
      footerNote: 'ວຽງຈັນ ແລະ ທົ່ວໂລກ · GeoJSON ອອບໄລນ໌ · IPCC FOD',
    },
    inspector: {
      title: 'ຕົວແປຈຳລອງ',
      quickPresets: 'ຊຸດຄ່າດ່ວນ',
      expertLab: 'ປັບລະອຽດ',
      gwpLabel: 'ເກນ GWP100',
      ar5Label: 'AR5 · CH₄ = 28',
      ar6Label: 'AR6 · CH₄ = 25.3',
    },
    overview: {
      subtitle: 'ແບບຈຳລອງຂີ້ເຫຍື້ອ, ຫຼຸມຝັງກົບ ແລະ ອາກາດ 15 ປີ',
      title: 'ລະບົບຈຳລອງນະໂຍບາຍຂີ້ເຫຍື້ອ ແລະ ດິນຟ້າອາກາດ',
      spatialBtn: 'ເປີດແຜນທີ່',
      expertLabBtn: 'ປັບຕົວແປລະອຽດ',
      presetStripLabel: 'ສະຖານະການນະໂຍບາຍ',
      activeTag: 'ກຳລັງໃຊ້',
      selectTag: 'ເລືອກ',
      ghgLens: 'ທ່າອ່ຽງ GHG',
      overflowLens: 'ຄວາມຈຸ KM32',
      pm25Lens: 'PM2.5 ໃນເມືອງ',
      whatHappensIn: 'ສິ່ງທີ່ປ່ຽນໃນປີ',
      ghgDriversTitle: 'ແຫຼ່ງປ່ອຍ GHG',
      wasteFateTitle: 'ປາຍທາງຂີ້ເຫຍື້ອ',
      pm25Title: 'ຄຸນນະພາບອາກາດເບື້ອງຕົ້ນ',
      inspectGhgBtn: 'ເບິ່ງເສັ້ນ GHG',
      inspectLandfillBtn: 'ເບິ່ງຫຼຸມຝັງກົບ',
      inspectPm25Btn: 'ເບິ່ງ PM2.5',
      noOverflow: 'ບໍ່ລົ້ນຈົນຮອດປີ 2040',
      overflowYearLabel: 'ປີທີ່ເລີ່ມລົ້ນ',
    },
  },
  th: {
    navGroups: {
      core: 'พื้นที่ทำงานหลัก',
      env: 'แบบจำลองสิ่งแวดล้อม',
      rigor: 'การเปรียบเทียบและวิธีคำนวณ',
    },
    routes: {
      '/': { label: 'ภาพรวม', group: 'พื้นที่ทำงานหลัก' },
      '/spatial': { label: 'แผนที่เชิงพื้นที่', group: 'พื้นที่ทำงานหลัก' },
      '/policy-lab': { label: 'ห้องทดลองนโยบาย', group: 'พื้นที่ทำงานหลัก' },
      '/ghg': { label: 'แนวโน้ม GHG', group: 'แบบจำลองสิ่งแวดล้อม' },
      '/landfill': { label: 'หลุมฝังกลบและมวลสาร', group: 'แบบจำลองสิ่งแวดล้อม' },
      '/air-quality': { label: 'คุณภาพอากาศ (PM2.5)', group: 'แบบจำลองสิ่งแวดล้อม' },
      '/benchmark': { label: 'เทียบระดับภูมิภาค', group: 'การเปรียบเทียบและวิธีคำนวณ' },
      '/scenarios': { label: 'ตารางเปรียบเทียบฉากทัศน์', group: 'การเปรียบเทียบและวิธีคำนวณ' },
      '/methodology': { label: 'วิธีคำนวณและสมการ', group: 'การเปรียบเทียบและวิธีคำนวณ' },
    },
    topBar: {
      brand: 'แบบจำลองขยะ',
      vientiane: 'นครหลวงเวียงจันทน์',
      global: 'ภาพรวมทั่วโลก',
      scenario: 'ฉากทัศน์',
      quickJump: 'ค้นหาด่วน',
      copyLink: 'คัดลอกลิงก์',
      copied: 'คัดลอกแล้ว',
      exportBtn: 'ส่งออก',
      downloadCsv: 'ดาวน์โหลด CSV 15 ปี',
      downloadCsvSub: 'ตารางผลลัพธ์และคุณภาพอากาศ',
      downloadJson: 'ดาวน์โหลด JSON',
      downloadJsonSub: 'พารามิเตอร์ เกณฑ์เตือน และผลจำลอง',
      inspector: 'แผงควบคุม',
    },
    sidebar: {
      resetBau: 'คืนค่า BAU 2025',
      footerNote: 'เวียงจันทน์และทั่วโลก · GeoJSON ออฟไลน์ · IPCC FOD',
    },
    inspector: {
      title: 'ตัวแปรจำลอง',
      quickPresets: 'ชุดค่ามาตรฐาน',
      expertLab: 'ปรับละเอียด',
      gwpLabel: 'ฐานค่า GWP100',
      ar5Label: 'AR5 · CH₄ = 28',
      ar6Label: 'AR6 · CH₄ = 25.3',
    },
    overview: {
      subtitle: 'แบบจำลองขยะมูลฝอย หลุมฝังกลบ และอากาศ 15 ปี',
      title: 'ระบบจำลองนโยบายขยะและภูมิอากาศ',
      spatialBtn: 'สำรวจแผนที่',
      expertLabBtn: 'เปิดแผงปรับละเอียด',
      presetStripLabel: 'ฉากทัศน์นโยบาย',
      activeTag: 'ใช้งานอยู่',
      selectTag: 'เลือก',
      ghgLens: 'แนวโน้ม GHG',
      overflowLens: 'ความจุ KM32',
      pm25Lens: 'PM2.5 ในเมือง',
      whatHappensIn: 'สิ่งที่เปลี่ยนในปี',
      ghgDriversTitle: 'แหล่งปล่อย GHG',
      wasteFateTitle: 'สัดส่วนปลายทางขยะ',
      pm25Title: 'คุณภาพอากาศเบื้องต้น',
      inspectGhgBtn: 'ดูกราฟ GHG',
      inspectLandfillBtn: 'ดูสมดุลมวลหลุมฝังกลบ',
      inspectPm25Btn: 'ดู PM2.5',
      noOverflow: 'ไม่ล้นหลุมจนถึงปี 2040',
      overflowYearLabel: 'ปีที่เริ่มล้น',
    },
  },
};
