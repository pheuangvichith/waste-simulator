import type { Language, ScenarioSimulationResult, SpatialScopeId } from '../engine/types';

export interface Translations {
  appTitle: string;
  appSubtitle: string;
  sicTag: string;
  modelV220: string;
  modelV17: string;
  calField2024: string;
  calWb2015: string;
  scopePrefecture: string;
  scopeUrbanCore: string;
  extrapolationBadge: string;
  extrapolationBanner: string;
  presentationMode: string;
  exitPresentation: string;
  exportReport: string;
  darkMode: string;
  lightMode: string;
  directionalDisclaimer: string;
  scenarios: {
    bau: { title: string; subtitle: string; badge: string };
    mcf_trap: { title: string; subtitle: string; badge: string };
    integrated: { title: string; subtitle: string; badge: string };
    custom: { title: string; subtitle: string; badge: string };
  };
  kpis: {
    ghgTitle: string;
    ghgUnit: string;
    vsBau: string;
    piTooltip: string;
    km32Title: string;
    km32CapacityLabel: string;
    overflowsInYear: string;
    zeroOverflow: string;
    cumulativeOverflow: string;
    cumulativeImpactTitle: string;
    ghgAvoided: string;
    ghgIncreased: string;
    carsEquivalent: string;
    uncollectedReduced: string;
    pm25Title: string;
    emissionLoading: string;
    boxModelConc: string;
    drySeasonPeakLabel: string;
    annualAvgLabel: string;
    epaCarNote: string;
    screeningOnly: string;
  };
  sidebar: {
    title: string;
    massBalanceTitle: string;
    massBalanceTotal: string;
    mcfAlertTitle: string;
    mcfAlertBody: string;
    mcfFixButton: string;
    groupCollection: string;
    groupDiversion: string;
    groupLandfill: string;
    collectionRate: string;
    openBurningReduction: string;
    recyclingRate: string;
    compostAdRate: string;
    wteShare: string;
    sanitaryLandfillShare: string;
    lfgCaptureEfficiency: string;
    phase2CapacityMt: string;
    resetPreset: string;
    adjustSlidersBtn: string;
    closeControls: string;
  };
  tabs: {
    emissions: string;
    landfill: string;
    pm25: string;
    benchmark: string;
    audit: string;
  };
  emissionsTab: {
    title: string;
    subtitle: string;
    uncertaintyToggle: string;
    compareV17Toggle: string;
    earlyWarningLabel: string;
    criticalRefLabel: string;
    km32OverflowAnnotation: string;
    extrapolationZoneLabel: string;
    keyTakeawayHeading: string;
  };
  landfillTab: {
    capacityTitle: string;
    capacitySubtitle: string;
    remainingCap: string;
    annualOverflow: string;
    sankeyTitle: string;
    sankeySubtitle: string;
    pathwayTableTitle: string;
  };
  pm25Tab: {
    loadingTitle: string;
    loadingSubtitle: string;
    seasonalityTitle: string;
    seasonalitySubtitle: string;
    annualBarLabel: string;
    dryPeakBarLabel: string;
    deltaCAxisLabel: string;
    calloutTitle: string;
    calloutBody: string;
  };
  benchmarkTab: {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    filterAll: string;
    filterAsean: string;
    clusterHighControl: string;
    clusterLowDensity: string;
    clusterHighStress: string;
    vientianeTrajectory: string;
    countryCol: string;
    clusterCol: string;
    wasteDensityCol: string;
    ghgCol: string;
    pm25Col: string;
    notReported: string;
  };
  auditTab: {
    title: string;
    subtitle: string;
    perfHeading: string;
    v220CardTitle: string;
    v17CardTitle: string;
    provenanceHeading: string;
    provenanceBody: string;
    auditsHeading: string;
    artifactIntegrity: string;
  };
  exportModal: {
    title: string;
    subtitle: string;
    downloadJson: string;
    downloadCsv: string;
    copySummary: string;
    copied: string;
    close: string;
  };
}

export const TRANSLATIONS: Record<Language, Translations> = {
  en: {
    appTitle: 'Vientiane Waste Simulator',
    appSubtitle: 'Cross-Regional Waste Density & IPCC Policy Simulator · Lao PDR',
    sicTag: 'SIC Center 2026',
    modelV220: 'v2.2.0 IPCC',
    modelV17: 'v1.7 Ridge',
    calField2024: 'Field 2024 (1,167 t/d)',
    calWb2015: 'WB 2015 (637 t/d)',
    scopePrefecture: 'Prefecture (3,920 km²)',
    scopeUrbanCore: 'Urban Core (348 km²)',
    extrapolationBadge: 'Exceeds P95 — Extrapolation Zone',
    extrapolationBanner:
      'Urban Core (348 km²) exceeds the training P95 waste-density envelope (1,014.5 kg/km²/day). Use values for relative policy comparison only.',
    presentationMode: 'Present',
    exitPresentation: 'Exit Presentation',
    exportReport: 'Export',
    darkMode: 'Dark',
    lightMode: 'Light',
    directionalDisclaimer:
      'Directional Scenario Comparison Only — designed to evaluate relative policy direction rather than single-point forecasting (Global MedAPE ~42.88%).',
    scenarios: {
      bau: {
        title: 'BAU (Business as Usual)',
        subtitle: 'Status-quo collection & unmanaged KM32 dump',
        badge: 'Baseline Crisis',
      },
      mcf_trap: {
        title: 'PWMP Sanitary (No LFG)',
        subtitle: 'Deep anaerobic landfilling without methane capture',
        badge: 'MCF Trap',
      },
      integrated: {
        title: 'Integrated Zero-Overflow',
        subtitle: 'Source diversion + Compost/AD + LFG + Phase-2',
        badge: 'Recommended',
      },
      custom: {
        title: 'Custom Policy Lab',
        subtitle: 'Live user-calibrated policy combination',
        badge: 'Interactive',
      },
    },
    kpis: {
      ghgTitle: 'Year-15 GHG Intensity',
      ghgUnit: 't CO₂e/km²/yr',
      vsBau: 'vs BAU',
      piTooltip: '95% Prediction Interval reflects global cross-regional MedAPE (~42.88%). Directional comparison only.',
      km32Title: 'KM32 Landfill Countdown',
      km32CapacityLabel: 'Capacity',
      overflowsInYear: 'Overflows in Year',
      zeroOverflow: 'Zero Overflow',
      cumulativeOverflow: 'Cumulative Overflow',
      cumulativeImpactTitle: '15-Year Cumulative Impact',
      ghgAvoided: 't CO₂e avoided vs BAU',
      ghgIncreased: 't CO₂e excess vs BAU',
      carsEquivalent: 'cars/yr',
      uncollectedReduced: 'uncollected waste avoided',
      pm25Title: 'PM2.5 Air Quality Screening',
      emissionLoading: 'Emission Loading',
      boxModelConc: 'Box Model ΔC',
      drySeasonPeakLabel: 'Dry Peak (VC 830)',
      annualAvgLabel: 'Annual (VC 1,512)',
      epaCarNote: 'US EPA 4.6 t CO₂e/car·yr',
      screeningOnly: 'Screening-Level Only',
    },
    sidebar: {
      title: 'Policy Controls',
      massBalanceTitle: 'Closed-Loop Mass Balance',
      massBalanceTotal: '100% conserved',
      mcfAlertTitle: 'MCF Trap Warning',
      mcfAlertBody:
        'High sanitary landfilling without LFG capture deepens anaerobic conditions (MCF → 1.0) and accelerates methane emissions.',
      mcfFixButton: '1-Click Fix: Enable LFG Capture (70%)',
      groupCollection: 'Collection & Open Burning',
      groupDiversion: 'Source Diversion',
      groupLandfill: 'Landfill Engineering (KM32)',
      collectionRate: 'Municipal Collection Rate',
      openBurningReduction: 'Open Burning Reduction',
      recyclingRate: 'Sorting & Recycling Rate',
      compostAdRate: 'Composting & Anaerobic Digestion',
      wteShare: 'Residual Waste-to-Energy (WtE)',
      sanitaryLandfillShare: 'Sanitary Landfill Share (MCF)',
      lfgCaptureEfficiency: 'Methane LFG Capture Efficiency',
      phase2CapacityMt: 'KM32 Phase-2 Capacity Expansion',
      resetPreset: 'Reset to Preset',
      adjustSlidersBtn: 'Adjust Policy Sliders',
      closeControls: 'Close Controls',
    },
    tabs: {
      emissions: '15-Year Emissions',
      landfill: 'KM32 & Mass Flow',
      pm25: 'PM2.5 & Seasonality',
      benchmark: '126-Country Benchmark',
      audit: 'Scientific Audit',
    },
    emissionsTab: {
      title: '15-Year GHG Emission Intensity & Empirical Thresholds',
      subtitle: 'IPCC Tier-2 First-Order Decay trajectories across policy scenarios (Year 0–15)',
      uncertaintyToggle: '95% Uncertainty Band',
      compareV17Toggle: 'Overlay v1.7 Ridge',
      earlyWarningLabel: 'Early Warning (17.12)',
      criticalRefLabel: 'Critical Reference (29.40)',
      km32OverflowAnnotation: 'KM32 Full (Yr',
      extrapolationZoneLabel: 'Exceeds Training P95 — Extrapolation Zone',
      keyTakeawayHeading: 'Live Policy Takeaway',
    },
    landfillTab: {
      capacityTitle: 'KM32 Landfill Remaining Capacity & Overflow Volume',
      capacitySubtitle: 'Baseline 1.05 Mt capacity plus optional Phase-2 expansion across 15 years',
      remainingCap: 'Remaining Capacity (Mt)',
      annualOverflow: 'Annual Overflow Volume (Mt)',
      sankeyTitle: 'Closed-Loop Mass Flow: 7 Compositions → 9 Pathways (Year 15)',
      sankeySubtitle: 'Interactive Sankey verifying strict 100% municipal solid waste conservation',
      pathwayTableTitle: 'Year-15 Pathway Distribution',
    },
    pm25Tab: {
      loadingTitle: 'PM2.5 Open-Burning Emission Loading (EF Range: 7.0–25.0 kg/t dry)',
      loadingSubtitle: 'Year-15 open-burning particulate flux per km² with emission-factor sensitivity bounds (central 9.8 kg/t dry)',
      seasonalityTitle: 'v2.2.0 Annual Harmonic vs. Dry-Season Stagnation Peak ΔC (µg/m³)',
      seasonalitySubtitle: 'DMH Vientiane Ventilation Coefficient: Annual VC = 1,512 m²/s vs. Dry-Season VC = 830 m²/s (1.8× burn mult.)',
      annualBarLabel: 'Annual Harmonic (VC = 1,512 m²/s)',
      dryPeakBarLabel: 'Dry-Season Peak (VC = 830 m²/s, 1.8×)',
      deltaCAxisLabel: 'Screening ΔC (µg/m³)',
      calloutTitle: 'Emission Loading vs. Ambient Air Concentration',
      calloutBody:
        'Emission loading (kg/km²/yr) quantifies total PM2.5 mass released from waste burning (central 9.8 kg/t dry [7.0–25.0]), whereas Box Model ΔC (µg/m³) divides open-burning emissions by Vientiane’s DMH Ventilation Coefficient (Annual harmonic VC = 1,512 m²/s; Dry-season VC = 830 m²/s with 1.8× dry-season open-burn multiplier, non-seasonal WtE). Screening-level only.',
    },
    benchmarkTab: {
      title: 'Global 126-Country Benchmark (K-Means Policy Clusters)',
      subtitle: 'Positioning Lao PDR and Vientiane Year 0 → Year 15 trajectory against 126 global economies',
      searchPlaceholder: 'Search country or ISO3 (e.g. Thailand, JPN, LAO)...',
      filterAll: 'All 126 Countries',
      filterAsean: 'ASEAN Peers (10)',
      clusterHighControl: 'High-Control (JPN, KOR, SGP)',
      clusterLowDensity: 'Low-Density (LAO, KHM, IND)',
      clusterHighStress: 'High-Stress (THA, VNM, PHL, IDN)',
      vientianeTrajectory: 'Vientiane Trajectory (Yr 0 → Yr 15)',
      countryCol: 'Country',
      clusterCol: 'Cluster',
      wasteDensityCol: 'Waste Density (kg/km²/day)',
      ghgCol: 'GHG Intensity (t CO₂e/km²/yr)',
      pm25Col: 'EDGAR 4.C PM2.5 (kg/km²/yr)',
      notReported: 'N/A (Not Reported)',
    },
    auditTab: {
      title: 'Scientific Audit & Model Card',
      subtitle: 'Empirical validation, dataset provenance, robustness audits, and artifact integrity checksums',
      perfHeading: 'Cross-Regional Model Performance',
      v220CardTitle: 'v2.2.0 Zero-Fit IPCC Physics (Active)',
      v17CardTitle: 'v1.7 Legacy Ridge Regression Benchmark',
      provenanceHeading: 'Dataset Provenance & 4.D Wastewater Exclusion',
      provenanceBody:
        'Screened from 217 raw territories down to 126 complete solid-waste inventories. IPCC category 4.D (Wastewater Treatment & Discharge) is strictly excluded because wastewater represented 78.18% of Lao PDR’s 2018 reported waste-sector GHG, which would otherwise confound municipal solid-waste policy signals.',
      auditsHeading: 'Statistical Robustness Audits',
      artifactIntegrity: 'Artifact Integrity Verification',
    },
    exportModal: {
      title: 'Export Policy Snapshot & Report',
      subtitle: 'Download current scenario parameters, 15-year simulation series, or copy executive briefing.',
      downloadJson: 'Download JSON Snapshot',
      downloadCsv: 'Download 15-Year CSV',
      copySummary: 'Copy Executive Brief',
      copied: 'Copied to clipboard',
      close: 'Close',
    },
  },
  th: {
    appTitle: 'แบบจำลองนโยบายขยะ เวียงจันทน์',
    appSubtitle: 'เครื่องมือจำลองความหนาแน่นขยะและการปล่อยก๊าซเรือนกระจก · นครหลวงเวียงจันทน์ สปป.ลาว',
    sicTag: 'SIC Center 2026',
    modelV220: 'v2.2.0 IPCC',
    modelV17: 'v1.7 Ridge',
    calField2024: 'ภาคสนาม 2024 (1,167 ตัน/วัน)',
    calWb2015: 'WB 2015 (637 ตัน/วัน)',
    scopePrefecture: 'นครหลวงฯ (3,920 ตร.กม.)',
    scopeUrbanCore: 'เมืองชั้นใน (348 ตร.กม.)',
    extrapolationBadge: 'เกินขอบเขต P95 — โซนประมาณค่านอกช่วง',
    extrapolationBanner:
      'เขตเมืองชั้นใน (348 ตร.กม.) มีค่าความหนาแน่นขยะเกินขอบเขตข้อมูลฝึกสอน P95 (1,014.5 kg/km²/day) กรุณาใช้เพื่อเปรียบเทียบทิศทางนโยบายเท่านั้น',
    presentationMode: 'นำเสนอ',
    exitPresentation: 'ออกจากโหมดนำเสนอ',
    exportReport: 'ส่งออกรายงาน',
    darkMode: 'โหมดมืด',
    lightMode: 'โหมดสว่าง',
    directionalDisclaimer:
      'เพื่อเปรียบเทียบทิศทางนโยบายเท่านั้น (Directional Scenario Comparison Only) ไม่ใช่การพยากรณ์ค่าเดี่ยว (Global MedAPE ~42.88%)',
    scenarios: {
      bau: {
        title: 'BAU (ปล่อยตามเดิม)',
        subtitle: 'การจัดเก็บและเทกอง ณ KM32 ตามแนวโน้มปัจจุบัน',
        badge: 'วิกฤตฐานเดิม',
      },
      mcf_trap: {
        title: 'PWMP ฝังกลบสุขาภิบาล (ไร้ LFG)',
        subtitle: 'ฝังกลบแบบปิดสนิทโดยไม่ดักจับก๊าซมีเทน',
        badge: 'กับดัก MCF',
      },
      integrated: {
        title: 'Integrated Zero-Overflow',
        subtitle: 'คัดแยก + ปุ๋ยหมัก/AD + ดักจับก๊าซ LFG + เฟส 2',
        badge: 'นโยบายแนะนำ',
      },
      custom: {
        title: 'Custom Policy Lab',
        subtitle: 'ฉากทัศน์ปรับแต่งพารามิเตอร์เองแบบเรียลไทม์',
        badge: 'ทดลองปรับเอง',
      },
    },
    kpis: {
      ghgTitle: 'ความเข้มข้น GHG ปีที่ 15',
      ghgUnit: 't CO₂e/km²/yr',
      vsBau: 'เทียบ BAU',
      piTooltip: 'ช่วงความเชื่อมั่น 95% PI สะท้อนค่า MedAPE ระดับโลก (~42.88%) ใช้เปรียบเทียบทิศทางนโยบายเท่านั้น',
      km32Title: 'นับถอยหลังความจุหลุม KM32',
      km32CapacityLabel: 'ความจุรวม',
      overflowsInYear: 'ล้นในปีที่',
      zeroOverflow: 'ขยะล้น 0 ตัน',
      cumulativeOverflow: 'ขยะล้นสะสม',
      cumulativeImpactTitle: 'ผลกระทบสะสม 15 ปี',
      ghgAvoided: 't CO₂e ที่ลดได้เทียบ BAU',
      ghgIncreased: 't CO₂e ที่เพิ่มขึ้นเทียบ BAU',
      carsEquivalent: 'คันรถ/ปี',
      uncollectedReduced: 'ลดขยะตกค้างได้',
      pm25Title: 'คัดกรองคุณภาพอากาศ PM2.5',
      emissionLoading: 'ปริมาณการปล่อย (Loading)',
      boxModelConc: 'Box Model ΔC',
      drySeasonPeakLabel: 'ฤดูแล้งสูงสุด (VC 830)',
      annualAvgLabel: 'เฉลี่ยทั้งปี (VC 1,512)',
      epaCarNote: 'US EPA 4.6 t CO₂e/คัน·ปี',
      screeningOnly: 'คัดกรองเบื้องต้นเท่านั้น',
    },
    sidebar: {
      title: 'แผงควบคุมตัวแปรนโยบาย',
      massBalanceTitle: 'สมดุลมวลระบบปิด (Closed-Loop)',
      massBalanceTotal: 'ครบ 100%',
      mcfAlertTitle: 'ระวังกับดัก MCF',
      mcfAlertBody:
        'หลุมฝังกลบแบบปิดสนิทโดยไม่ดักจับก๊าซจะเพิ่มสภาพไร้ออกซิเจน (MCF → 1.0) และเร่งการปล่อยก๊าซมีเทนสูงกว่าเดิม',
      mcfFixButton: 'แก้ทันที: เปิดระบบดักจับก๊าซ LFG (70%)',
      groupCollection: 'การจัดเก็บและการเผาในที่โล่ง',
      groupDiversion: 'การคัดแยกที่ต้นทาง',
      groupLandfill: 'วิศวกรรมหลุมฝังกลบ (KM32)',
      collectionRate: 'อัตราการจัดเก็บขยะ',
      openBurningReduction: 'การลดการเผาในที่โล่ง',
      recyclingRate: 'การคัดแยกและรีไซเคิล',
      compostAdRate: 'ปุ๋ยหมัก / หมักไร้อากาศ (AD)',
      wteShare: 'แปรรูปขยะเป็นพลังงาน (WtE)',
      sanitaryLandfillShare: 'สัดส่วนฝังกลบสุขาภิบาล (MCF)',
      lfgCaptureEfficiency: 'ประสิทธิภาพดักจับก๊าซมีเทน (LFG)',
      phase2CapacityMt: 'ขยายความจุหลุม KM32 เฟส 2',
      resetPreset: 'คืนค่าฉากทัศน์',
      adjustSlidersBtn: 'ปรับตัวแปรนโยบาย',
      closeControls: 'ปิดแผงควบคุม',
    },
    tabs: {
      emissions: 'GHG 15 ปีและเกณฑ์วิกฤต',
      landfill: 'หลุม KM32 และสมดุลมวล',
      pm25: 'PM2.5 และฤดูกาล',
      benchmark: 'เทียบ 126 ประเทศทั่วโลก',
      audit: 'การตรวจสอบทางวิทยาศาสตร์',
    },
    emissionsTab: {
      title: 'แนวโน้มความเข้มข้นก๊าซเรือนกระจก 15 ปี และเส้นเกณฑ์อ้างอิง',
      subtitle: 'เปรียบเทียบวิถีการปล่อยก๊าซตามสมการฟิสิกส์ IPCC Tier-2 ตลอดปีที่ 0–15',
      uncertaintyToggle: 'แถบความไม่แน่นอน 95%',
      compareV17Toggle: 'เทียบเส้น v1.7 Ridge',
      earlyWarningLabel: 'เกณฑ์เฝ้าระวัง (17.12)',
      criticalRefLabel: 'เกณฑ์วิกฤตอ้างอิง (29.40)',
      km32OverflowAnnotation: 'KM32 เต็ม (ปีที่',
      extrapolationZoneLabel: 'เกินขอบเขต P95 — โซนประมาณค่านอกช่วง',
      keyTakeawayHeading: 'สรุปข้อค้นพบสำคัญ (อัปเดตอัตโนมัติ)',
    },
    landfillTab: {
      capacityTitle: 'ความจุคงเหลือของหลุมฝังกลบ KM32 และปริมาณขยะล้น',
      capacitySubtitle: 'ความจุฐานเดิม 1.05 Mt รวมการขยายเฟส 2 ตลอด 15 ปี',
      remainingCap: 'ความจุคงเหลือ (Mt)',
      annualOverflow: 'ปริมาณขยะล้นรายปี (Mt)',
      sankeyTitle: 'การไหลของมวลขยะระบบปิด: 7 องค์ประกอบ → 9 เส้นทางการจัดการ (ปีที่ 15)',
      sankeySubtitle: 'แผนภาพ Sankey แสดงเส้นทางปลายทางขยะรวมครบ 100% แบบเรียลไทม์',
      pathwayTableTitle: 'สัดส่วนเส้นทางการจัดการขยะ ณ ปีที่ 15',
    },
    pm25Tab: {
      loadingTitle: 'ปริมาณการปล่อยฝุ่น PM2.5 จากการเผาในที่โล่ง (EF: 7.0–25.0 kg/t แห้ง)',
      loadingSubtitle: 'เปรียบเทียบปริมาณปล่อยต่อตารางกิโลเมตร ณ ปีที่ 15 พร้อมช่วงความไวของค่า EF (ค่ากลาง 9.8 kg/t)',
      seasonalityTitle: 'Box Model ΔC เฉลี่ยทั้งปี เทียบกับ ช่วงฤดูแล้งสูงสุด (µg/m³)',
      seasonalitySubtitle: 'ค่าการระบายอากาศ DMH เวียงจันทน์: เฉลี่ยทั้งปี VC = 1,512 m²/s เทียบฤดูแล้ง VC = 830 m²/s (เผาเพิ่ม 1.8×)',
      annualBarLabel: 'เฉลี่ยทั้งปี (VC = 1,512 m²/s)',
      dryPeakBarLabel: 'ฤดูแล้งสูงสุด (VC = 830 m²/s, 1.8×)',
      deltaCAxisLabel: 'ΔC คัดกรองเบื้องต้น (µg/m³)',
      calloutTitle: 'ความแตกต่างระหว่างปริมาณการปล่อย (Loading) กับความเข้มข้นในบรรยากาศจริง',
      calloutBody:
        'Emission Loading (kg/km²/yr) คือปริมาณมวลฝุ่น PM2.5 ที่ถูกปล่อยจากการเผาขยะ (ค่ากลาง 9.8 kg/t แห้ง [7.0–25.0]) ส่วน Box Model ΔC (µg/m³) เป็นการคัดกรองเบื้องต้นโดยเปรียบเทียบค่า VC เฉลี่ยทั้งปี (1,512 m²/s) กับฤดูแล้ง (830 m²/s, ตัวคูณการเผา 1.8×) ไม่ใช่ค่าตรวจวัดจากสถานีตรวจวัดอากาศจริง',
    },
    benchmarkTab: {
      title: 'เปรียบเทียบเกณฑ์มาตรฐาน 126 ประเทศทั่วโลก (กลุ่ม K-Means)',
      subtitle: 'ตำแหน่งของ สปป.ลาว และเส้นทางนโยบายของเวียงจันทน์จากปีที่ 0 → ปีที่ 15 เทียบประเทศคู่เทียบ',
      searchPlaceholder: 'ค้นหาประเทศหรือรหัส ISO3 (เช่น Thailand, JPN, LAO)...',
      filterAll: 'ทั้งหมด 126 ประเทศ',
      filterAsean: 'กลุ่มอาเซียน (10 ประเทศ)',
      clusterHighControl: 'ควบคุมสูง (JPN, KOR, SGP)',
      clusterLowDensity: 'ความหนาแน่นต่ำ (LAO, KHM, IND)',
      clusterHighStress: 'แรงกดดันสูง (THA, VNM, PHL, IDN)',
      vientianeTrajectory: 'เส้นทางเวียงจันทน์ (ปีที่ 0 → ปีที่ 15)',
      countryCol: 'ประเทศ',
      clusterCol: 'กลุ่ม (Cluster)',
      wasteDensityCol: 'ความหนาแน่นขยะ (kg/km²/day)',
      ghgCol: 'GHG Intensity (t CO₂e/km²/yr)',
      pm25Col: 'EDGAR 4.C PM2.5 (kg/km²/yr)',
      notReported: 'N/A (Not Reported)',
    },
    auditTab: {
      title: 'ศูนย์ความโปร่งใสและการตรวจสอบทางวิทยาศาสตร์ (Model Card)',
      subtitle: 'ผลทดสอบประสิทธิภาพโมเดล แหล่งที่มาข้อมูล การทดสอบความคงทนทางสถิติ และลายเซ็นไฟล์ข้อมูล',
      perfHeading: 'ประสิทธิภาพโมเดลระดับข้ามภูมิภาค',
      v220CardTitle: 'v2.2.0 Zero-Fit IPCC Physics (ใช้งานอยู่)',
      v17CardTitle: 'v1.7 Legacy Ridge Regression Benchmark',
      provenanceHeading: 'ที่มาข้อมูล (217 → 126 ประเทศ) และเหตุผลการตัดหมวด 4.D น้ำเสีย',
      provenanceBody:
        'คัดกรองจาก 217 เขตเศรษฐกิจเหลือ 126 ประเทศที่มีข้อมูลขยะมูลฝอยครบถ้วน และตัดหมวด IPCC 4.D (น้ำเสีย) ออกอย่างเคร่งครัด เนื่องจากน้ำเสียคิดเป็นถึง 78.18% ของ GHG ภาคขยะในลาวปี 2018 ซึ่งจะบดบังผลกระทบจริงของนโยบายขยะมูลฝอย',
      auditsHeading: 'ชุดการตรวจสอบทางสถิติ (Statistical Audits)',
      artifactIntegrity: 'ความสมบูรณ์ของไฟล์แบบจำลอง (Artifact Integrity)',
    },
    exportModal: {
      title: 'ส่งออกรายงานและ Snapshot นโยบาย',
      subtitle: 'ดาวน์โหลดค่าพารามิเตอร์ ตารางผลลัพธ์ 15 ปี หรือคัดลอกบทสรุปสำหรับผู้บริหาร',
      downloadJson: 'ดาวน์โหลด JSON Snapshot',
      downloadCsv: 'ดาวน์โหลด CSV 15 ปี',
      copySummary: 'คัดลอกบทสรุปผู้บริหาร',
      copied: 'คัดลอกเรียบร้อยแล้ว',
      close: 'ปิด',
    },
  },
  lo: {
    appTitle: 'ແບບຈຳລອງຂີ້ເຫຍື້ອ ວຽງຈັນ',
    appSubtitle: 'ເຄື່ອງມືຈຳລອງຄວາມໜາແໜ້ນຂີ້ເຫຍື້ອ ແລະ ການປ່ອຍອາຍພິດເຮືອນແກ້ວ · ສປປ ລາວ',
    sicTag: 'SIC Center 2026',
    modelV220: 'v2.2.0 IPCC',
    modelV17: 'v1.7 Ridge',
    calField2024: 'ພາກສະໜາມ 2024 (1,167 t/d)',
    calWb2015: 'WB 2015 (637 t/d)',
    scopePrefecture: 'ນະຄອນຫຼວງ (3,920 km²)',
    scopeUrbanCore: '4 ເມືອງໃຈກາງ (348 km²)',
    extrapolationBadge: 'ເກີນຂອບເຂດ P95 — ເຂດຄາດຄະເນນອກຊ່ວງ',
    extrapolationBanner:
      '4 ເມືອງໃຈກາງ (348 km²) ມີຄວາມໜາແໜ້ນຂີ້ເຫຍື້ອເກີນຂອບເຂດ P95 ຂອງຂໍ້ມູນຝຶກສອນ (1,014.5 kg/km²/day). ໃຊ້ເພື່ອປຽບທຽບທິດທາງນະໂຍບາຍເທົ່ານັ້ນ.',
    presentationMode: 'ນຳສະເໜີ',
    exitPresentation: 'ອອກຈາກໂໝດນຳສະເໜີ',
    exportReport: 'ສົ່ງອອກ',
    darkMode: 'ໂໝດມືດ',
    lightMode: 'ໂໝດສະຫວ່າງ',
    directionalDisclaimer:
      'ເພື່ອປຽບທຽບທິດທາງນະໂຍບາຍເທົ່ານັ້ນ (Directional Scenario Comparison Only) ບໍ່ແມ່ນການພະຍາກອນຄ່າດຽວ (Global MedAPE ~42.88%).',
    scenarios: {
      bau: {
        title: 'BAU (ປ່ອຍຕາມເດີມ)',
        subtitle: 'ການເກັບມ້ຽນ ແລະ ຖິ້ມຂີ້ເຫຍື້ອ KM32 ຕາມປັດຈຸບັນ',
        badge: 'ວິກິດພື້ນຖານ',
      },
      mcf_trap: {
        title: 'PWMP ຝັງກົບສຸຂາພິບານ (ບໍ່ມີ LFG)',
        subtitle: 'ຝັງກົບແບບປິດໂດຍບໍ່ດັກຈັບອາຍແກັສມີເທນ',
        badge: 'ກັບດັກ MCF',
      },
      integrated: {
        title: 'Integrated Zero-Overflow',
        subtitle: 'ແຍກຂີ້ເຫຍື້ອ + ຝຸ່ນບົ່ມ/AD + ດັກຈັບ LFG + ໄລຍະ 2',
        badge: 'ແນະນຳ',
      },
      custom: {
        title: 'Custom Policy Lab',
        subtitle: 'ປັບແຕ່ງຕົວແປນະໂຍບາຍດ້ວຍຕົນເອງ',
        badge: 'ທົດລອງເອງ',
      },
    },
    kpis: {
      ghgTitle: 'ຄວາມເຂັ້ມຂຸ້ນ GHG ປີທີ 15',
      ghgUnit: 't CO₂e/km²/yr',
      vsBau: 'ທຽບ BAU',
      piTooltip: 'ຊ່ວງຄວາມເຊື່ອໝັ້ນ 95% PI ອີງຕາມ Global MedAPE (~42.88%). ໃຊ້ປຽບທຽບທິດທາງເທົ່ານັ້ນ.',
      km32Title: 'ນັບຖອຍຫຼັງຄວາມຈຸ KM32',
      km32CapacityLabel: 'ຄວາມຈຸລວມ',
      overflowsInYear: 'ລົ້ນໃນປີທີ',
      zeroOverflow: 'ບໍ່ມີຂີ້ເຫຍື້ອລົ້ນ',
      cumulativeOverflow: 'ຂີ້ເຫຍື້ອລົ້ນສະສົມ',
      cumulativeImpactTitle: 'ຜົນກະທົບສະສົມ 15 ປີ',
      ghgAvoided: 't CO₂e ຫຼຸດລົງທຽບ BAU',
      ghgIncreased: 't CO₂e ເພີ່ມຂຶ້ນທຽບ BAU',
      carsEquivalent: 'ຄັນລົດ/ປີ',
      uncollectedReduced: 'ຫຼຸດຂີ້ເຫຍື້ອຕົກຄ້າງ',
      pm25Title: 'ຄັດກອງຄຸນນະພາບອາກາດ PM2.5',
      emissionLoading: 'ປະລິມານການປ່ອຍ',
      boxModelConc: 'Box Model ΔC',
      drySeasonPeakLabel: 'ລະດູແລ້ງສູງສຸດ (VC 830)',
      annualAvgLabel: 'ສະເລ່ຍປີ (VC 1,512)',
      epaCarNote: 'US EPA 4.6 t CO₂e/ຄັນ·ປີ',
      screeningOnly: 'ຄັດກອງເບື້ອງຕົ້ນເທົ່ານັ້ນ',
    },
    sidebar: {
      title: 'ແຜງຄວບຄຸມນະໂຍບາຍ',
      massBalanceTitle: 'ສົມດຸນມວນສານລະບົບປິດ',
      massBalanceTotal: 'ຄົບ 100%',
      mcfAlertTitle: 'ລະວັງກັບດັກ MCF',
      mcfAlertBody:
        'ການຝັງກົບແບບປິດໂດຍບໍ່ດັກຈັບອາຍແກັສຈະເພີ່ມສະພາບໄຮ້ອົກຊີແຊນ (MCF → 1.0) ແລະ ເລັ່ງການປ່ອຍມີເທນ.',
      mcfFixButton: 'ແກ້ໄຂທັນທີ: ເປີດລະບົບດັກຈັບ LFG (70%)',
      groupCollection: 'ການເກັບມ້ຽນ ແລະ ການເຜົາ',
      groupDiversion: 'ການແຍກຂີ້ເຫຍື້ອຕົ້ນທາງ',
      groupLandfill: 'ວິສະວະກຳຫຼຸມຝັງກົບ (KM32)',
      collectionRate: 'ອັດຕາການເກັບມ້ຽນຂີ້ເຫຍື້ອ',
      openBurningReduction: 'ການຫຼຸດຜ່ອນການເຜົາກາງແຈ້ງ',
      recyclingRate: 'ອັດຕາການຣີໄຊເຄິນ',
      compostAdRate: 'ຝຸ່ນບົ່ມ / ໝັກໄຮ້ອາກາດ (AD)',
      wteShare: 'ແປຮູບຂີ້ເຫຍື້ອເປັນພະລັງງານ (WtE)',
      sanitaryLandfillShare: 'ສັດສ່ວນຝັງກົບສຸຂາພິບານ (MCF)',
      lfgCaptureEfficiency: 'ປະສິດທິພາບດັກຈັບ LFG',
      phase2CapacityMt: 'ຂະຫຍາຍຄວາມຈຸ KM32 ໄລຍະ 2',
      resetPreset: 'ຄືນຄ່າເດີມ',
      adjustSlidersBtn: 'ປັບຕົວແປນະໂຍບາຍ',
      closeControls: 'ປິດແຜງຄວບຄຸມ',
    },
    tabs: {
      emissions: 'GHG 15 ປີ ແລະ ເກນວິກິດ',
      landfill: 'KM32 ແລະ ການໄຫຼມວນສານ',
      pm25: 'PM2.5 ແລະ ລະດູການ',
      benchmark: 'ທຽບ 126 ປະເທດ',
      audit: 'ກວດສອບທາງວິທະຍາສາດ',
    },
    emissionsTab: {
      title: 'ທ່າອ່ຽງການປ່ອຍອາຍພິດ 15 ປີ ແລະ ເສັ້ນເກນອ້າງອີງ',
      subtitle: 'ປຽບທຽບການປ່ອຍອາຍພິດຕາມຟີຊິກ IPCC Tier-2 ແຕ່ປີທີ 0–15',
      uncertaintyToggle: 'ແຖບຄວາມບໍ່ແນ່ນອນ 95%',
      compareV17Toggle: 'ທຽບ v1.7 Ridge',
      earlyWarningLabel: 'ເກນເຝົ້າລະວັງ (17.12)',
      criticalRefLabel: 'ເກນວິກິດອ້າງອີງ (29.40)',
      km32OverflowAnnotation: 'KM32 ເຕັມ (ປີທີ',
      extrapolationZoneLabel: 'ເກີນຂອບເຂດ P95 — ເຂດຄາດຄະເນນອກຊ່ວງ',
      keyTakeawayHeading: 'ບົດສະຫຼຸບສຳຄັນ (ອັບເດດອັດຕະໂນມັດ)',
    },
    landfillTab: {
      capacityTitle: 'ຄວາມຈຸທີ່ຍັງເຫຼືອຂອງ KM32 ແລະ ຂີ້ເຫຍື້ອລົ້ນ',
      capacitySubtitle: 'ຄວາມຈຸພື້ນຖານ 1.05 Mt ບວກການຂະຫຍາຍໄລຍະ 2 ຕະຫຼອດ 15 ປີ',
      remainingCap: 'ຄວາມຈຸທີ່ຍັງເຫຼືອ (Mt)',
      annualOverflow: 'ຂີ້ເຫຍື້ອລົ້ນປະຈຳປີ (Mt)',
      sankeyTitle: 'ການໄຫຼມວນສານລະບົບປິດ: 7 ອົງປະກອບ → 9 ເສັ້ນທາງ (ປີທີ 15)',
      sankeySubtitle: 'ແຜນພາບ Sankey ສະແດງປາຍທາງຂີ້ເຫຍື້ອຄົບ 100%',
      pathwayTableTitle: 'ສັດສ່ວນເສັ້ນທາງຈັດການຂີ້ເຫຍື້ອ ປີທີ 15',
    },
    pm25Tab: {
      loadingTitle: 'ການປ່ອຍຝຸ່ນ PM2.5 ຈາກການເຜົາກາງແຈ້ງ (EF: 7.0–25.0 kg/t ແຫ້ງ)',
      loadingSubtitle: 'ປະລິມານການປ່ອຍຕໍ່ km² ໃນປີທີ 15 ພ້ອມຊ່ວງຄວາມໄວ EF (ຄ່າກາງ 9.8 kg/t)',
      seasonalityTitle: 'Box Model ΔC ສະເລ່ຍປີ ທຽບກັບ ລະດູແລ້ງສູງສຸດ (µg/m³)',
      seasonalitySubtitle: 'ຄ່າລະບາຍອາກາດ DMH ວຽງຈັນ: ສະເລ່ຍປີ VC = 1,512 m²/s ທຽບລະດູແລ້ງ VC = 830 m²/s (ເຜົາເພີ່ມ 1.8×)',
      annualBarLabel: 'ສະເລ່ຍປີ (VC = 1,512 m²/s)',
      dryPeakBarLabel: 'ລະດູແລ້ງສູງສຸດ (VC = 830 m²/s, 1.8×)',
      deltaCAxisLabel: 'ΔC ຄັດກອງເບື້ອງຕົ້ນ (µg/m³)',
      calloutTitle: 'ຄວາມແຕກຕ່າງລະຫວ່າງປະລິມານການປ່ອຍ ແລະ ຄວາມເຂັ້ມຂຸ້ນໃນອາກາດ',
      calloutBody:
        'Emission Loading (kg/km²/yr) ແມ່ນປະລິມານຝຸ່ນ PM2.5 ທີ່ປ່ອຍອອກຈາກການເຜົາຂີ້ເຫຍື້ອ (9.8 kg/t ແຫ້ງ [7.0–25.0]), ສ່ວນ Box Model ΔC (µg/m³) ປຽບທຽບ VC ສະເລ່ຍປີ (1,512 m²/s) ກັບ ລະດູແລ້ງ (830 m²/s, ຕົວຄູນ 1.8×), ບໍ່ແມ່ນຄ່າວັດແທກຈາກສະຖານີອາກາດຕົວຈິງ.',
    },
    benchmarkTab: {
      title: 'ປຽບທຽບມາດຕະຖານ 126 ປະເທດທົ່ວໂລກ (ກຸ່ມ K-Means)',
      subtitle: 'ຕຳແໜ່ງຂອງ ສປປ ລາວ ແລະ ທິດທາງຂອງວຽງຈັນ ປີທີ 0 → ປີທີ 15 ທຽບ 126 ປະເທດ',
      searchPlaceholder: 'ຄົ້ນຫາປະເທດ ຫຼື ISO3 (ເຊັ່ນ Thailand, JPN, LAO)...',
      filterAll: 'ທັງໝົດ 126 ປະເທດ',
      filterAsean: 'ອາຊຽນ (10 ປະເທດ)',
      clusterHighControl: 'ຄວບຄຸມສູງ (JPN, KOR, SGP)',
      clusterLowDensity: 'ຄວາມໜາແໜ້ນຕ່ຳ (LAO, KHM, IND)',
      clusterHighStress: 'ຄວາມກົດດັນສູງ (THA, VNM, PHL, IDN)',
      vientianeTrajectory: 'ເສັ້ນທາງວຽງຈັນ (ປີທີ 0 → ປີທີ 15)',
      countryCol: 'ປະເທດ',
      clusterCol: 'ກຸ່ມ',
      wasteDensityCol: 'ຄວາມໜາແໜ້ນຂີ້ເຫຍື້ອ (kg/km²/day)',
      ghgCol: 'GHG Intensity (t CO₂e/km²/yr)',
      pm25Col: 'EDGAR 4.C PM2.5 (kg/km²/yr)',
      notReported: 'N/A (Not Reported)',
    },
    auditTab: {
      title: 'ການກວດສອບທາງວິທະຍາສາດ ແລະ Model Card',
      subtitle: 'ຜົນກວດສອບປະສິດທິພາບ, ແຫຼ່ງຂໍ້ມູນ, ການທົດສອບສະຖິຕິ ແລະ ລະຫັດກວດສອບໄຟລ໌',
      perfHeading: 'ປະສິດທິພາບແບບຈຳລອງຂ້າມພາກພື້ນ',
      v220CardTitle: 'v2.2.0 Zero-Fit IPCC Physics (ກຳລັງໃຊ້)',
      v17CardTitle: 'v1.7 Legacy Ridge Regression Benchmark',
      provenanceHeading: 'ແຫຼ່ງຂໍ້ມູນ (217 → 126 ປະເທດ) ແລະ ການຕັດໝວດ 4.D ນ້ຳເສຍ',
      provenanceBody:
        'ຄັດກອງຈາກ 217 ເຂດເສດຖະກິດເຫຼືອ 126 ປະເທດທີ່ມີຂໍ້ມູນຂີ້ເຫຍື້ອແຂງຄົບຖ້ວນ ແລະ ຕັດໝວດ IPCC 4.D (ນ້ຳເສຍ) ອອກ ເນື່ອງຈາກນ້ຳເສຍກວມເອົາ 78.18% ຂອງ GHG ພາກຂີ້ເຫຍື້ອໃນລາວປີ 2018.',
      auditsHeading: 'ການກວດສອບຄວາມໝັ້ນຄົງທາງສະຖິຕິ',
      artifactIntegrity: 'ການຢັ້ງຢືນຄວາມຖືກຕ້ອງຂອງໄຟລ໌ຂໍ້ມູນ',
    },
    exportModal: {
      title: 'ສົ່ງອອກລາຍງານ ແລະ ຂໍ້ມູນນະໂຍບາຍ',
      subtitle: 'ດາວໂຫຼດຕົວແປນະໂຍບາຍ, ຕາຕະລາງ 15 ປີ ຫຼື ຄັດລອກບົດສະຫຼຸບຜູ້ບໍລິຫານ.',
      downloadJson: 'ດາວໂຫຼດ JSON Snapshot',
      downloadCsv: 'ດາວໂຫຼດ CSV 15 ປີ',
      copySummary: 'ຄັດລອກບົດສະຫຼຸບ',
      copied: 'ຄັດລອກແລ້ວ',
      close: 'ປິດ',
    },
  },
};

export function buildDynamicTakeaway(
  lang: Language,
  active: ScenarioSimulationResult,
  bau: ScenarioSimulationResult,
  scope: SpatialScopeId
): [string, string] {
  const deltaSign = active.year15GhgDeltaVsBauPct > 0 ? '+' : '';
  const deltaStr = `${deltaSign}${active.year15GhgDeltaVsBauPct.toFixed(1)}%`;

  if (lang === 'th') {
    const line1 = active.isMcfTrapActive
      ? `เตือนกับดัก MCF: การเพิ่มสัดส่วนฝังกลบสุขาภิบาล (${active.params.sanitaryLandfillShare}%) โดยไม่ดักจับก๊าซ LFG (${active.params.lfgCaptureEfficiency}%) ดัน GHG ปีที่ 15 พุ่งเป็น ${active.year15Ghg.toFixed(2)} t CO₂e/km²/yr (${deltaStr} เทียบ BAU)`
      : `ฉากทัศน์ปัจจุบันให้ค่า GHG ปีที่ 15 ที่ ${active.year15Ghg.toFixed(2)} t CO₂e/km²/yr (${deltaStr} เทียบ BAU ${bau.year15Ghg.toFixed(2)}) และ${
          active.overflowYear === null
            ? 'ควบคุมไม่ให้หลุม KM32 ล้นตลอด 15 ปี (0.00 Mt)'
            : `หลุมฝังกลบ KM32 จะเต็มในปีที่ ${active.overflowYear} (ขยะล้นสะสม ${active.cumulativeOverflowMt.toFixed(2)} Mt)`
        }`;
    const line2 =
      scope === 'urban_core'
        ? `หมายเหตุ: เขตเมืองชั้นใน (348 ตร.กม.) มีความหนาแน่นขยะเกินขอบเขตฝึกสอน P95 (1,014.5 kg/km²/day) — ค่า PM2.5 Loading อยู่ที่ ${active.year15Pm25Loading.toFixed(1)} kg/km²/yr (Box Model ΔC ฤดูแล้ง ${active.year15BoxDryPeakDeltaC.toFixed(2)} / ทั้งปี ${active.year15BoxDeltaC.toFixed(2)} µg/m³)`
        : active.cumulativeGhgAvoidedTCo2e > 0
          ? `ลดก๊าซเรือนกระจกสะสมได้ ${active.cumulativeGhgAvoidedTCo2e.toLocaleString()} t CO₂e ใน 15 ปี (≈ ${active.carsEquivalentPerYear.toLocaleString()} คัน/ปี; US EPA 4.6 t CO₂e/คัน·ปี) พร้อมลด PM2.5 ΔC ฤดูแล้งเหลือ ${active.year15BoxDryPeakDeltaC.toFixed(2)} µg/m³`
          : `ปริมาณปล่อย PM2.5 อยู่ที่ ${active.year15Pm25Loading.toFixed(1)} kg/km²/yr (ΔC ฤดูแล้ง ${active.year15BoxDryPeakDeltaC.toFixed(2)} µg/m³, ช่วง EF: ${active.year15Pm25Low.toFixed(1)}–${active.year15Pm25High.toFixed(1)}) — แนะนำเปิดระบบดักจับ LFG ร่วมกับการคัดแยกอินทรีย์`;
    return [line1, line2];
  }

  if (lang === 'lo') {
    const line1 = active.isMcfTrapActive
      ? `ເຕືອນກັບດັກ MCF: ການຝັງກົບສຸຂາພິບານ (${active.params.sanitaryLandfillShare}%) ໂດຍບໍ່ດັກຈັບ LFG (${active.params.lfgCaptureEfficiency}%) ເຮັດໃຫ້ GHG ປີທີ 15 ພຸ່ງເປັນ ${active.year15Ghg.toFixed(2)} t CO₂e/km²/yr (${deltaStr} ທຽບ BAU).`
      : `ສະຖານະການປັດຈຸບັນມີ GHG ປີທີ 15 ຢູ່ທີ ${active.year15Ghg.toFixed(2)} t CO₂e/km²/yr (${deltaStr} ທຽບ BAU) ແລະ ${
          active.overflowYear === null
            ? 'ບໍ່ມີຂີ້ເຫຍື້ອລົ້ນຈາກ KM32 ຕະຫຼອດ 15 ປີ (0.00 Mt).'
            : `KM32 ຈະລົ້ນໃນປີທີ ${active.overflowYear} (ລົ້ນສະສົມ ${active.cumulativeOverflowMt.toFixed(2)} Mt).`
        }`;
    const line2 =
      active.cumulativeGhgAvoidedTCo2e > 0
        ? `ຫຼຸດ GHG ສະສົມໄດ້ ${active.cumulativeGhgAvoidedTCo2e.toLocaleString()} t CO₂e ໃນ 15 ປີ (≈ ${active.carsEquivalentPerYear.toLocaleString()} ຄັນລົດ/ປີ; US EPA 4.6 t CO₂e/ຄັນ·ປີ) ແລະ ຫຼຸດ PM2.5 ΔC ລະດູແລ້ງເຫຼືອ ${active.year15BoxDryPeakDeltaC.toFixed(2)} µg/m³.`
        : `PM2.5 Loading ປີທີ 15 ຢູ່ທີ ${active.year15Pm25Loading.toFixed(1)} kg/km²/yr (ΔC ລະດູແລ້ງ ${active.year15BoxDryPeakDeltaC.toFixed(2)} / ສະເລ່ຍປີ ${active.year15BoxDeltaC.toFixed(2)} µg/m³) — ແນະນຳເປີດລະບົບດັກຈັບ LFG ແລະ ແຍກຂີ້ເຫຍື້ອອິນຊີ.`;
    return [line1, line2];
  }

  const line1 = active.isMcfTrapActive
    ? `MCF Trap active: Deep sanitary landfilling (${active.params.sanitaryLandfillShare}%) without adequate LFG capture (${active.params.lfgCaptureEfficiency}%) drives Year-15 GHG to ${active.year15Ghg.toFixed(2)} t CO₂e/km²/yr (${deltaStr} vs BAU).`
    : `Selected policy reaches ${active.year15Ghg.toFixed(2)} t CO₂e/km²/yr by Year 15 (${deltaStr} vs BAU ${bau.year15Ghg.toFixed(2)}), with ${
        active.overflowYear === null
          ? 'zero KM32 landfill overflow (0.00 Mt) across the full 15-year horizon.'
          : `KM32 overflowing in Year ${active.overflowYear} (${active.cumulativeOverflowMt.toFixed(2)} Mt cumulative overflow).`
      }`;
  const line2 =
    scope === 'urban_core'
      ? `Urban Core scope (348 km²) exceeds the P95 waste-density bound (1,014.5 kg/km²/day); Year-15 PM2.5 loading is ${active.year15Pm25Loading.toFixed(1)} kg/km²/yr (Box ΔC Dry Peak: ${active.year15BoxDryPeakDeltaC.toFixed(2)} / Annual: ${active.year15BoxDeltaC.toFixed(2)} µg/m³).`
      : active.cumulativeGhgAvoidedTCo2e > 0
        ? `Avoids ${active.cumulativeGhgAvoidedTCo2e.toLocaleString()} t CO₂e cumulatively over 15 years (≈ ${active.carsEquivalentPerYear.toLocaleString()} cars/yr; US EPA 4.6 t CO₂e/car·yr) while cutting dry-season peak PM2.5 ΔC to ${active.year15BoxDryPeakDeltaC.toFixed(2)} µg/m³.`
        : `Year-15 open-burning PM2.5 loading stands at ${active.year15Pm25Loading.toFixed(1)} kg/km²/yr (Dry Peak ΔC: ${active.year15BoxDryPeakDeltaC.toFixed(2)} µg/m³, EF [7.0–25.0]: ${active.year15Pm25Low.toFixed(1)}–${active.year15Pm25High.toFixed(1)}); pair organic diversion with LFG capture to reverse emissions.`;
  return [line1, line2];
}
