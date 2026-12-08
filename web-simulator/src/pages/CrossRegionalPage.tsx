import { Component, lazy, Suspense, useMemo, useState, type ReactNode } from 'react';
import { ArrowUpDown, Info, MapPin } from 'lucide-react';
import type { EChartsOption } from 'echarts';
import countryCoords from '../../../ds-pipeline/data/processed/country_coords.json';
import modelArtifacts from '../data/model_artifacts.json';
import v2Bundle from '../data/v2_model_bundle.json';
import type { Language } from '../policy-lab/engine/types';
import { TRANSLATIONS } from '../policy-lab/i18n/translations';
import type { BenchmarkMarker } from './BenchmarkMap';
import './benchmark-map.css';
import { BoundaryCaption, getBoundaryPrefix } from '../components/layout/BoundaryCaption';
import { describeBoundary, describeReferenceBoundary } from '../simulation/boundary';
import { REGIONAL_BENCHMARKS } from '../simulation/presets';
import { formatMetricOrNA, isValidNumeric, safeMean } from '../simulation/model';
import { useSimulation } from '../context/SimulationContext';
import type { RegionalBenchmarkRow } from '../simulation/types';

type SortKey =
  | 'regionOrCity'
  | 'mswTonsPerDay'
  | 'areaKm2'
  | 'collectionPct'
  | 'ghgDensityTKm2Yr'
  | 'ghgKgCo2ePerTonne'
  | 'annualPm25UgM3';

interface EnrichedBenchmarkRow extends RegionalBenchmarkRow {
  mswTonsPerDay: number | null;
  areaKm2: number | null;
  ghgDensityTKm2Yr: number | null;
  routingNote: string | null;
}

export function CrossRegionalPage() {
  const { currentPoint, selectedYear, scope, params, lang } = useSimulation();
  const t = localize(lang);
  const boundary = describeBoundary({ scope, params }, lang);
  const [clusterFilter, setClusterFilter] = useState<string>('All');
  const [sortKey, setSortKey] = useState<SortKey>('ghgKgCo2ePerTonne');
  const [sortAsc, setSortAsc] = useState<boolean>(false);
  const [highlightMissing, setHighlightMissing] = useState<boolean>(true);
  const [selectedCountryIso, setSelectedCountryIso] = useState<string>('LAO');

  const clusters: Record<string, Copy> = {
    All: ['ທັງໝົດ', 'All', 'ทั้งหมด'],
    'Southeast Asia': ['ອາຊີອາຄະເນ', 'Southeast Asia', 'เอเชียตะวันออกเฉียงใต้'],
    'East Asia': ['ອາຊີຕາເວັນອອກ', 'East Asia', 'เอเชียตะวันออก'],
    Europe: ['ເອີຣົບ', 'Europe', 'ยุโรป'],
    'Sub-Saharan Africa': ['ອາຟຣິກາໃຕ້ຊາຮາຣາ', 'Sub-Saharan Africa', 'แอฟริกาใต้สะฮารา'],
    'Latin America': ['ລາຕິນອາເມຣິກາ', 'Latin America', 'ลาตินอเมริกา'],
    'Global Benchmark': ['ຄ່າປຽບທຽບໂລກ', 'Global Benchmark', 'เกณฑ์เปรียบเทียบโลก'],
  };

  const collectionHeaderTooltip = t([
    'ອັດຕາສ່ວນການເກັບຂີ້ເຫຍື້ອຢ່າງເປັນທາງການກ່ອນ KM32 ລົ້ນ — ເມື່ອ KM32 ລົ້ນ, ຂີ້ເຫຍື້ອທີ່ເກັບເກີນຄວາມຈຸຈະຖືກສົ່ງໄປເຜົາກາງແຈ້ງ/ຖິ້ມກາງແຈ້ງ, ສະນັ້ນ % ຝັງກົບ + % ຣີໄຊເຄິນນອກລະບົບ ອາດຕ່າງຈາກ % ການເກັບ.',
    'Formal collection share before KM32 overflow — when KM32 overflows, excess collected waste routes to Open Burn/Dump, so Landfilled % + Informal Recycled % can differ from Collection %.',
    'สัดส่วนการเก็บขยะเข้าระบบก่อน KM32 ล้น — เมื่อ KM32 ล้น ขยะส่วนเกินจะถูกส่งไปเผา/ทิ้งกลางแจ้ง ดังนั้น % ฝังกลบ + % รีไซเคิลนอกระบบ อาจต่างจาก % การเก็บ.',
  ]);

  // Dynamically inject live Vientiane simulator metrics into the Vientiane focus row ONLY in local Vientiane scope
  const liveRows = useMemo<EnrichedBenchmarkRow[]>(() => {
    const cityById = new Map(v2Bundle.global_10_cities.cities.map((c) => [c.city_id, c]));

    return REGIONAL_BENCHMARKS.map((row) => {
      const city = cityById.get(row.id);
      const baseEnriched: EnrichedBenchmarkRow = {
        ...row,
        mswTonsPerDay: city ? city.msw_t_per_day : null,
        areaKm2: city ? city.area_km2 : null,
        ghgDensityTKm2Yr: city ? city.bau_yr15_ghg_t_km2_yr : null,
        routingNote:
          row.id === 'vientiane'
            ? localize(lang)([
                `ກ່ອນ KM32 ລົ້ນ: ເກັບ ${row.collectionPct ?? 40}% · ເຜົາກາງແຈ້ງ ${row.openBurningPct ?? '—'}%`,
                `Pre-overflow baseline: Collection ${row.collectionPct ?? 40}% · Open Burn ${row.openBurningPct ?? '—'}%`,
                `ฐานก่อน KM32 ล้น: เก็บ ${row.collectionPct ?? 40}% · เผากลางแจ้ง ${row.openBurningPct ?? '—'}%`,
              ])
            : null,
      };

      if (scope !== 'vientiane' || row.id !== 'vientiane') {
        return baseEnriched;
      }

      const preOverflowCollectionPct =
        (currentPoint.mass.collectedTonnesYr / Math.max(1, currentPoint.mass.totalTonnesYr)) * 100;
      const simulatedGhgIntensity =
        (currentPoint.ghgTotal * 1_000_000) / Math.max(1, currentPoint.mass.totalTonnesYr);
      const simulatedGhgDensity =
        (currentPoint.ghgTotal * 1_000) / Math.max(1, params.areaKm2);

      return {
        ...baseEnriched,
        regionOrCity: `${boundary.areaShort} (${localize(lang)(['ຈຳລອງ', 'Sim', 'จำลอง'])} ${selectedYear})`,
        mswTonsPerDay: currentPoint.mass.totalTonnesYr / 365,
        areaKm2: params.areaKm2,
        collectionPct: preOverflowCollectionPct,
        recyclingPct: currentPoint.mass.recycledPct,
        openBurningPct: currentPoint.mass.openBurnedPct,
        ghgDensityTKm2Yr: simulatedGhgDensity,
        ghgKgCo2ePerTonne: simulatedGhgIntensity,
        annualPm25UgM3: currentPoint.airQuality.screeningDeltaPm25UgM3,
        routingNote: localize(lang)([
          `ເກັບກ່ອນ KM32 ລົ້ນ ${preOverflowCollectionPct.toFixed(1)}% · ຝັງກົບ ${currentPoint.mass.landfilledPct.toFixed(1)}% · ຣີໄຊເຄິນ ${currentPoint.mass.recycledPct.toFixed(1)}% · ເຜົາກາງແຈ້ງ ${currentPoint.mass.openBurnedPct.toFixed(1)}%`,
          `Pre-overflow collection ${preOverflowCollectionPct.toFixed(1)}% · Landfilled ${currentPoint.mass.landfilledPct.toFixed(1)}% · Informal Recycled ${currentPoint.mass.recycledPct.toFixed(1)}% · Open Burn ${currentPoint.mass.openBurnedPct.toFixed(1)}%`,
          `เก็บก่อน KM32 ล้น ${preOverflowCollectionPct.toFixed(1)}% · ฝังกลบ ${currentPoint.mass.landfilledPct.toFixed(1)}% · รีไซเคิล ${currentPoint.mass.recycledPct.toFixed(1)}% · เผากลางแจ้ง ${currentPoint.mass.openBurnedPct.toFixed(1)}%`,
        ]),
        dataNote: localize(lang)([
          `ຜົນຈຳລອງປີ ${selectedYear} (${boundary.areaFull}).`,
          `Live ${selectedYear} simulator output (${boundary.areaFull}).`,
          `ผลจำลองปี ${selectedYear} (${boundary.areaFull}).`,
        ]),
      };
    });
  }, [boundary.areaFull, boundary.areaShort, currentPoint, lang, params.areaKm2, scope, selectedYear]);

  const filteredRows = useMemo(() => {
    const subset =
      clusterFilter === 'All'
        ? liveRows
        : liveRows.filter((r) => r.cluster === clusterFilter);

    // NaN-safe sort: always place missing (null/NaN) values at the bottom regardless of asc/desc
    return [...subset].sort((a, b) => {
      if (sortKey === 'regionOrCity') {
        return sortAsc
          ? a.regionOrCity.localeCompare(b.regionOrCity)
          : b.regionOrCity.localeCompare(a.regionOrCity);
      }
      const va = a[sortKey];
      const vb = b[sortKey];
      const aOk = isValidNumeric(va);
      const bOk = isValidNumeric(vb);
      if (!aOk && !bOk) return 0;
      if (!aOk) return 1;
      if (!bOk) return -1;
      return sortAsc ? va - vb : vb - va;
    });
  }, [clusterFilter, liveRows, sortAsc, sortKey]);

  // NaN-safe column averages
  const statsMsw = safeMean(filteredRows.map((r) => r.mswTonsPerDay));
  const statsArea = safeMean(filteredRows.map((r) => r.areaKm2));
  const statsCollection = safeMean(filteredRows.map((r) => r.collectionPct));
  const statsGhgDensity = safeMean(filteredRows.map((r) => r.ghgDensityTKm2Yr));
  const statsGhg = safeMean(filteredRows.map((r) => r.ghgKgCo2ePerTonne));
  const statsPm25 = safeMean(filteredRows.map((r) => r.annualPm25UgM3));

  const totalMissingCells =
    statsMsw.missingCount +
    statsArea.missingCount +
    statsCollection.missingCount +
    statsGhgDensity.missingCount +
    statsGhg.missingCount +
    statsPm25.missingCount;

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
            {t(['ປຽບທຽບຂີ້ເຫຍື້ອເທດສະບານຂ້າມພາກພື້ນ', 'Cross-Regional MSW Benchmark', 'เปรียบเทียบขยะมูลฝอยชุมชนข้ามภูมิภาค'])}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setHighlightMissing((p) => !p)}
          aria-pressed={highlightMissing}
          className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
            highlightMissing
              ? 'border-amber-300 bg-amber-50 text-amber-900'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          {t(['ເນັ້ນຄ່າທີ່ບໍ່ໄດ້ລາຍງານ (N/A)', 'Highlight unreported values (N/A)', 'เน้นค่าที่ไม่มีรายงาน (N/A)'])}
        </button>
      </div>

      <BenchmarkAtlas
        lang={lang}
        selectedCountryIso={selectedCountryIso}
        onSelectCountry={setSelectedCountryIso}
      />
      <CountryValidation
        lang={lang}
        selectedCountryIso={selectedCountryIso}
        onSelectCountry={setSelectedCountryIso}
      />
      <CountryIndicatorRanking lang={lang} />

      <div className="space-y-1.5">
        <h2 className="font-display text-base font-semibold text-slate-900">
          {t(['ປຽບທຽບເມືອງແລະພາກພື້ນ', 'City and regional comparison', 'เปรียบเทียบเมืองและภูมิภาค'])}
        </h2>
        <BoundaryCaption
          tone={scope === 'global' ? 'reference' : 'neutral'}
          label={getBoundaryPrefix(lang, scope === 'vientiane' ? 'scope' : 'reference')}
          text={
            scope === 'vientiane'
              ? boundary.areaFull
              : 'Global MSW Aggregate mode is active — Vientiane reference row below shows calibrated city baseline (switch to Vientiane scope to inject live local scenario).'
          }
        />
      </div>
      <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
        <Info className="h-4 w-4 text-[#0D7A5F] shrink-0 mt-0.5" />
        <div>
          {t([
            `ມີ ${totalMissingCells} ຄ່າທີ່ບໍ່ໄດ້ລາຍງານ (N/A) ໃນມຸມມອງນີ້. ຄ່າເຫຼົ່ານີ້ຢູ່ທ້າຍຕາຕະລາງ ແລະ ຖືກຕັດອອກຈາກຄ່າສະເລ່ຍຂອງແຕ່ລະຖັນ.`,
            `This view has ${totalMissingCells} unreported values (N/A). They sort to the bottom and are excluded from each column’s mean.`,
            `มุมมองนี้มี ${totalMissingCells} ค่าที่ไม่มีรายงาน (N/A) ระบบเรียงไว้ท้ายตารางและตัดออกจากค่าเฉลี่ยของแต่ละคอลัมน์`,
          ])}
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t(['ກອງຕາມພາກພື້ນ', 'Filter by region', 'กรองตามภูมิภาค'])}>
        {Object.entries(clusters).map(([cluster, label]) => (
          <button
            key={cluster}
            type="button"
            onClick={() => setClusterFilter(cluster)}
            aria-pressed={clusterFilter === cluster}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              clusterFilter === cluster
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            {t(label)}
          </button>
        ))}
      </div>

      {/* NaN-Safe Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 font-mono tabular-nums">
        {[
          { label: t(['ປະລິມານຂີ້ເຫຍື້ອສະເລ່ຍ', 'Mean MSW (t/day)', 'ปริมาณขยะเฉลี่ย (t/วัน)']), stat: statsMsw, suffix: ' t/d', dec: 0 },
          { label: t(['ພື້ນທີ່ເມືອງສະເລ່ຍ', 'Mean Area (km²)', 'พื้นที่เมืองเฉลี่ย (km²)']), stat: statsArea, suffix: ' km²', dec: 0 },
          { label: t(['ຄວາມໜາແໜ້ນ GHG ສະເລ່ຍ', 'Mean GHG Density', 'ความหนาแน่น GHG เฉลี่ย']), stat: statsGhgDensity, suffix: ' t CO₂e/km²/yr', dec: 0 },
          { label: t(['ຄວາມເຂັ້ມ GHG ສະເລ່ຍ', 'Mean GHG Intensity', 'ความเข้ม GHG เฉลี่ย']), stat: statsGhg, suffix: ' kg/t', dec: 0 },
          { label: t(['ΔPM₂.₅ ຈາກຂີ້ເຫຍື້ອສະເລ່ຍ', 'Mean Box ΔPM₂.₅', 'ΔPM₂.₅ กล่องอากาศเฉลี่ย']), stat: statsPm25, suffix: ' µg/m³', dec: 2 },
        ].map((item) => (
          <div key={item.label} className="rounded-lg border border-slate-200 bg-white p-3.5">
            <div className="font-sans text-[11px] text-slate-500">{item.label}</div>
            <div className="mt-1 text-lg font-semibold text-slate-900">
              {formatMetricOrNA(item.stat.mean, item.dec, item.suffix)}
            </div>
            <div className="mt-0.5 text-[10px] text-slate-500">
              n={item.stat.validCount} {t(['ມີຄ່າ', 'valid', 'ค่าที่ใช้ได้'])} · {item.stat.missingCount} N/A
            </div>
          </div>
        ))}
      </div>

      {/* Comparative Data Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                {[
                  { key: 'regionOrCity' as SortKey, label: t(['ເມືອງ / ພາກພື້ນ', 'City / Region', 'เมือง / ภูมิภาค']), align: 'left', title: undefined },
                  { key: 'mswTonsPerDay' as SortKey, label: t(['ຂີ້ເຫຍື້ອ (t/ມື້)', 'MSW (t/day)', 'ขยะ (t/วัน)']), align: 'right', title: undefined },
                  { key: 'areaKm2' as SortKey, label: t(['ພື້ນທີ່ (km²)', 'Area (km²)', 'พื้นที่ (km²)']), align: 'right', title: undefined },
                  {
                    key: 'collectionPct' as SortKey,
                    label: t([
                      'ອັດຕາເກັບທາງການ % (ກ່ອນລົ້ນ)',
                      'Formal Collected % (pre-overflow)',
                      'อัตราเก็บทางการ % (ก่อนล้น)',
                    ]),
                    align: 'right',
                    title: collectionHeaderTooltip,
                  },
                  { key: 'ghgDensityTKm2Yr' as SortKey, label: 'GHG (t CO₂e/km²/yr)', align: 'right', title: undefined },
                  { key: 'ghgKgCo2ePerTonne' as SortKey, label: 'GHG (kg CO₂e/t)', align: 'right', title: undefined },
                  { key: 'annualPm25UgM3' as SortKey, label: 'Annual Box ΔPM₂.₅ (µg/m³)', align: 'right', title: undefined },
                ].map((col) => (
                  <th
                    key={col.key}
                    title={col.title}
                    className={`py-2.5 px-3 font-medium whitespace-nowrap ${
                      col.align === 'right' ? 'text-right' : 'text-left'
                    }`}
                  >
                    <button
                      type="button"
                      title={col.title}
                      onClick={() => toggleSort(col.key)}
                      className={`inline-flex items-center gap-1 hover:text-slate-900 ${
                        sortKey === col.key ? 'text-slate-900 font-semibold' : ''
                      }`}
                    >
                      {col.label}
                      <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                ))}
                <th className="py-2.5 px-3 font-medium">{t(['ແຫຼ່ງຂໍ້ມູນ', 'Data provenance', 'ที่มาของข้อมูล'])}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.map((row) => {
                const renderCell = (val: number | null, dec: number, suffix = '') => {
                  const missing = !isValidNumeric(val);
                  return (
                    <td
                      className={`py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                        missing && highlightMissing
                          ? 'bg-amber-50/80 text-amber-800 italic'
                          : missing
                          ? 'text-slate-400 italic'
                          : 'text-slate-800'
                      }`}
                    >
                      {formatMetricOrNA(val, dec, suffix)}
                    </td>
                  );
                };

                return (
                  <tr
                    key={row.id}
                    className={
                      row.isFocus
                        ? 'bg-[#0D7A5F]/8 font-medium'
                        : 'hover:bg-slate-50/80 transition-colors'
                    }
                  >
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-medium text-slate-900">{row.regionOrCity}</div>
                      <div className="text-[11px] text-slate-500">
                        {clusters[row.cluster] ? t(clusters[row.cluster]) : row.cluster} · {row.incomeGroup}
                      </div>
                    </td>
                    {renderCell(row.mswTonsPerDay, 0)}
                    {renderCell(row.areaKm2, 0)}
                    {renderCell(row.collectionPct, 1, '%')}
                    {renderCell(row.ghgDensityTKm2Yr, 1)}
                    {renderCell(row.ghgKgCo2ePerTonne, 0)}
                    {renderCell(row.annualPm25UgM3, 2)}
                    <td className="py-2.5 px-3 text-[11px] text-slate-500 min-w-[220px]">
                      <div>{row.dataNote}</div>
                      {row.routingNote && (
                        <div className="mt-1 font-mono text-[10px] text-[#0D7A5F]">{row.routingNote}</div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="border-t border-slate-100 bg-slate-50 px-4 py-2.5 text-[11px] leading-relaxed text-slate-600">
          <span className="font-semibold text-slate-700">
            {t(['ໝາຍເຫດ Collection %:', 'Note on Collection %:', 'หมายเหตุ Collection %:'])}
          </span>{' '}
          {collectionHeaderTooltip}
        </div>
      </div>
    </div>
  );
}

const BenchmarkMap = lazy(() => import('./BenchmarkMap'));
const ValidationChart = lazy(() => import('../policy-lab/components/EChartBox').then(({ EChartBox }) => ({ default: EChartBox })));

type Copy = readonly [lo: string, en: string, th: string];

function localize(lang: Language) {
  return ([lo, en, th]: Copy) => ({ lo, en, th })[lang];
}

const {
  validation_126: { countries, summary },
  global_10_cities: { cities },
} = v2Bundle;
const benchmarkCountries = modelArtifacts.benchmarks.countries;
const benchmarkByIso = new Map(benchmarkCountries.map((country) => [country.iso3, country]));
const { early_warning_value: earlyWarningValue, tipping_point_value: tippingPointValue } = modelArtifacts.benchmarks;
const coordinates: Record<string, number[]> = countryCoords;
const countryNames = new Map(benchmarkCountries.map(({ iso3, name }) => [iso3, name]));
const countryLocations = countries.flatMap((country) => {
  const point = coordinates[country.iso3];
  if (point?.length !== 2 || !point.every(Number.isFinite)) return [];
  const [lat, lon] = point;
  return [{ ...country, lat, lon }];
});

const cityNames: Record<string, Copy> = {
  vientiane: ['ວຽງຈັນ', 'Vientiane', 'เวียงจันทน์'],
  bangkok: ['ບາງກອກ', 'Bangkok', 'กรุงเทพฯ'],
  dhaka: ['ດາກາ', 'Dhaka', 'ธากา'],
  delhi: ['ເດລີ', 'Delhi', 'เดลี'],
  riyadh: ['ຣິຢາດ', 'Riyadh', 'ริยาด'],
  nairobi: ['ໄນໂຣບີ', 'Nairobi', 'ไนโรบี'],
  kampala: ['ກຳປາລາ', 'Kampala', 'กัมปาลา'],
  stockholm: ['ສະຕັອກໂຮມ', 'Stockholm', 'สตอกโฮล์ม'],
  santiago: ['ຊານຕິອາໂກ', 'Santiago', 'ซันติอาโก'],
  toronto: ['ໂຕຣອນໂຕ', 'Toronto', 'โทรอนโต'],
};
const ghgUnit = 't CO₂e/km²/yr';
const ratioLabel: Copy = ['ອັດຕາສ່ວນໂມເດລ / EDGAR', 'Model / EDGAR ratio', 'อัตราส่วนโมเดล / EDGAR'];
const densityLabel: Copy = ['ຄວາມໜາແໜ້ນ GHG ຈາກໂມເດລ', 'Model GHG density', 'ความหนาแน่น GHG จากโมเดล'];
const year15Change: Copy = ['ການປ່ຽນແປງ GHG ປີທີ 15 ທຽບກໍລະນີຖານ', 'Year 15 policy GHG change vs BAU', 'การเปลี่ยนแปลง GHG ปีที่ 15 เทียบกรณีฐาน'];
type Band = Pick<BenchmarkMarker, 'color' | 'size' | 'glyph'> & { label: string; includes: (value: number) => boolean };

const ratioBands: Band[] = [
  { label: '<0.5×', color: '#75a9f5', size: 9, includes: (v) => v < 0.5 },
  { label: '0.5–<0.8×', color: '#7ae3d0', size: 10, includes: (v) => v < 0.8 },
  { label: '0.8–1.2×', color: '#c2f4c8', size: 11, includes: (v) => v <= 1.2 },
  { label: '>1.2–2×', color: '#ffcb78', size: 12, includes: (v) => v <= 2 },
  { label: '>2×', color: '#ff9ab6', size: 14, includes: () => true },
];
const densityBands: Band[] = [
  { label: '<1', color: '#5984ac', size: 8, includes: (v) => v < 1 },
  { label: '1–<10', color: '#79afe1', size: 10, includes: (v) => v < 10 },
  { label: '10–<100', color: '#81dfdc', size: 12, includes: (v) => v < 100 },
  { label: '≥100', color: '#b0f4ce', size: 14, includes: () => true },
];
const cityBands: Band[] = [
  { label: '<0%', color: '#83e3c8', size: 16, glyph: '−', includes: (v) => v < 0 },
  { label: '0%', color: '#b0bed1', size: 16, glyph: '=', includes: (v) => v === 0 },
  { label: '>0%', color: '#ff98b6', size: 16, glyph: '+', includes: () => true },
];

function countryName(iso3: string, t: ReturnType<typeof localize>) {
  return iso3 === 'LAO' ? t(['ລາວ', 'Lao PDR', 'ลาว']) : countryNames.get(iso3) ?? iso3;
}

class MapErrorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function BenchmarkAtlas({
  lang,
  selectedCountryIso,
  onSelectCountry,
}: {
  lang: Language;
  selectedCountryIso: string;
  onSelectCountry: (iso3: string) => void;
}) {
  const [mode, setMode] = useState<'countries' | 'cities'>('countries');
  const [metric, setMetric] = useState<'ratio' | 'predicted'>('ratio');
  const [cityId, setCityId] = useState('vientiane');
  const t = localize(lang);
  const number = new Intl.NumberFormat(lang, { maximumFractionDigits: 4 });
  const signed = new Intl.NumberFormat(lang, { maximumFractionDigits: 1, signDisplay: 'exceptZero' });
  const isCountry = mode === 'countries';
  const country = countries.find(({ iso3 }) => iso3 === selectedCountryIso) ?? summary.laos_check;
  const city = cities.find(({ city_id }) => city_id === cityId) ?? cities[0];
  const selectedId = isCountry ? country.iso3 : city.city_id;
  const setSelected = isCountry ? onSelectCountry : setCityId;
  const countryTabsLabel = t(['ຊຸດຂໍ້ມູນແຜນທີ່', 'Map datasets', 'ชุดข้อมูลแผนที่']);
  const countryTab = t([`${countries.length} ປະເທດ`, `${countries.length} Countries`, `${countries.length} ประเทศ`]);
  const cityTab = t([`${cities.length} ເມືອງທົດສອບ`, `${cities.length} Test Cities`, `${cities.length} เมืองทดสอบ`]);
  const title = t(['ແຜນທີ່ປຽບທຽບຂີ້ເຫຍື້ອ', 'Waste benchmark map', 'แผนที่เปรียบเทียบขยะ']);
  const loadingLabel = t(['ກຳລັງໂຫຼດແຜນທີ່…', 'Loading map…', 'กำลังโหลดแผนที่…']);
  const unavailableLabel = t(['ເປີດແຜນທີ່ບໍ່ໄດ້. ຍັງເລືອກແລະອ່ານຄ່າໄດ້ຈາກລາຍຊື່.', 'Map unavailable. Use the selector to compare values.', 'เปิดแผนที่ไม่ได้ ใช้รายการเลือกเพื่อเปรียบเทียบค่า']);
  const bands = isCountry ? (metric === 'ratio' ? ratioBands : densityBands) : cityBands;
  const formatCountryMetric = (row: typeof country) =>
    `${number.format(row[metric])}${metric === 'ratio' ? '×' : ` ${ghgUnit}`}`;
  const formatCityMetric = (row: typeof city) => `${signed.format(row.policy_ghg_delta_pct)}%`;
  const markers: BenchmarkMarker[] = isCountry
    ? countryLocations.map((row) => {
        const band = bands.find(({ includes }) => includes(row[metric])) ?? bands[0];
        return { ...band, id: row.iso3, label: countryName(row.iso3, t), lat: row.lat, lon: row.lon, value: formatCountryMetric(row) };
      })
    : cities.map((row) => {
        const band = bands.find(({ includes }) => includes(row.policy_ghg_delta_pct)) ?? bands[0];
        return { ...band, id: row.city_id, label: cityNames[row.city_id] ? t(cityNames[row.city_id]) : row.name, lat: row.lat, lon: row.lon, value: formatCityMetric(row) };
      });
  const selectedMarker = markers.find(({ id }) => id === selectedId);
  const readoutValue = isCountry ? formatCountryMetric(country) : formatCityMetric(city);
  const readoutLabel = isCountry ? t(metric === 'ratio' ? ratioLabel : densityLabel) : t(year15Change);
  const readoutRows = isCountry
    ? [
        ['EDGAR AR5', `${number.format(country.actual)} ${ghgUnit}`],
        [metric === 'ratio' ? t(densityLabel) : t(ratioLabel), metric === 'ratio' ? `${number.format(country.predicted)} ${ghgUnit}` : `${number.format(country.ratio)}×`],
      ]
    : [
        [t(['ພື້ນທີ່', 'Area', 'พื้นที่']), `${number.format(city.area_km2)} km²`],
        ['BAU GHG', `${number.format(city.bau_yr15_ghg_t_km2_yr)} ${ghgUnit}`],
        [t(['GHG ຕາມນະໂຍບາຍ', 'Policy GHG', 'GHG ตามนโยบาย']), `${number.format(city.policy_yr15_ghg_t_km2_yr)} ${ghgUnit}`],
        [t(['ການປ່ຽນແປງ PM₂.₅', 'PM₂.₅ change', 'การเปลี่ยนแปลง PM₂.₅']), `${signed.format(city.policy_pm25_delta_pct)}%`],
      ];
  const readout = (
    <div className="benchmark-map-readout" aria-live="polite">
      <h3>{selectedMarker?.label}{isCountry && <small className="ml-2 font-mono">{country.iso3}</small>}</h3>
      <strong>{readoutValue}</strong>
      <span>{readoutLabel}</span>
      <dl>{readoutRows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      {!isCountry && city.boundary_note && (
        <p className="mt-2 text-[11px] leading-snug text-slate-500">{city.boundary_note}</p>
      )}
    </div>
  );

  return (
    <section className="benchmark-map-scope" aria-labelledby="benchmark-atlas-heading">
      <header className="benchmark-map-header">
        <div>
          <h2 id="benchmark-atlas-heading" className="flex items-center gap-2 font-display text-base font-semibold">
            <MapPin size={17} aria-hidden="true" />{title}
          </h2>
          <BoundaryCaption
            tone="reference"
            label={getBoundaryPrefix(lang, 'reference')}
            text={describeReferenceBoundary(isCountry ? 'benchmark_126' : 'cities_10', lang)}
            className="mt-1.5"
          />
        </div>
        <div className="benchmark-map-metrics" role="group" aria-label={countryTabsLabel}>
          <button type="button" aria-pressed={isCountry} onClick={() => setMode('countries')}>{countryTab}</button>
          <button type="button" aria-pressed={!isCountry} onClick={() => setMode('cities')}>{cityTab}</button>
        </div>
      </header>
      <div className="benchmark-map-dock">
        {isCountry && (
          <div className="benchmark-map-metrics" role="group" aria-label={t(['ຕົວຊີ້ວັດແຜນທີ່', 'Map metric', 'ตัวชี้วัดแผนที่'])}>
            <button type="button" aria-pressed={metric === 'ratio'} onClick={() => setMetric('ratio')}>{t(ratioLabel)}</button>
            <button type="button" aria-pressed={metric === 'predicted'} onClick={() => setMetric('predicted')}>{t(densityLabel)}</button>
          </div>
        )}
        <label>
          {isCountry ? t(['ເລືອກປະເທດ', 'Select country', 'เลือกประเทศ']) : t(['ເລືອກເມືອງ', 'Select city', 'เลือกเมือง'])}
          <select value={selectedId} onChange={(event) => setSelected(event.target.value)}>
            {[...markers].sort((a, b) => a.label.localeCompare(b.label, lang)).map(({ id, label }) => (
              <option key={id} value={id}>{isCountry ? `${label} (${id})` : label}</option>
            ))}
          </select>
        </label>
      </div>
      <MapErrorBoundary key={mode} fallback={<div className="benchmark-map-stage benchmark-map-stage--unavailable"><p role="status">{unavailableLabel}</p>{readout}</div>}>
        <Suspense fallback={<div className="benchmark-map-stage" role="status" aria-busy="true">{loadingLabel}</div>}>
          <BenchmarkMap {...{ markers, selectedId, setSelected, lang, loadingLabel, unavailableLabel, readout }} mapLabel={`${title} · ${isCountry ? countryTab : cityTab}`} />
        </Suspense>
      </MapErrorBoundary>
      <div className="benchmark-map-dock benchmark-map-legend">
        <span>{readoutLabel}{isCountry && metric === 'predicted' ? ` (${ghgUnit})` : ''}</span>
        <ul aria-label={t(['ຄຳອະທິບາຍສັນຍະລັກ', 'Map legend', 'คำอธิบายสัญลักษณ์'])}>
          {bands.map(({ color, size, glyph, label }) => (
            <li key={label}><span aria-hidden="true" className="benchmark-map-symbol" style={{ color, width: size, height: size }}>{glyph}</span>{label}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}

type ClusterTierId = 0 | 1 | 2;

const LANDMARK_LABEL_POSITIONS: Record<string, 'top' | 'bottom' | 'left' | 'right'> = {
  LAO: 'top',
  KHM: 'bottom',
  IDN: 'top',
  JPN: 'left',
  VNM: 'bottom',
  THA: 'right',
  SGP: 'top',
};

const TIER_META: Record<ClusterTierId, { color: string; badgeClass: string }> = {
  0: { color: '#10b981', badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
  1: { color: '#f59e0b', badgeClass: 'border-amber-200 bg-amber-50 text-amber-800' },
  2: { color: '#ef4444', badgeClass: 'border-rose-200 bg-rose-50 text-rose-800' },
};

function CountryValidation({
  lang,
  selectedCountryIso,
  onSelectCountry,
}: {
  lang: Language;
  selectedCountryIso: string;
  onSelectCountry: (iso3: string) => void;
}) {
  const [tierFilter, setTierFilter] = useState<'all' | ClusterTierId>('all');
  const t = localize(lang);
  const title = t(['ກວດສອບໂມເດລລະດັບປະເທດ', 'Zero-fit country validation', 'การตรวจสอบระดับประเทศแบบไม่ปรับเทียบ']);
  const observed = t(['ຄ່າ EDGAR AR5', 'EDGAR AR5 observed', 'ค่าจาก EDGAR AR5']);
  const modeled = t(['ຄ່າຈາກໂມເດລ', 'Modeled', 'ค่าจากโมเดล']);
  const number = new Intl.NumberFormat(lang, { maximumFractionDigits: 4 });
  const shortNum = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 });
  const thresholdNum = new Intl.NumberFormat(lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const clusterCopy = TRANSLATIONS[lang].benchmarkTab;
  const tierLabels: Record<ClusterTierId, string> = {
    0: clusterCopy.clusterHighControl,
    1: clusterCopy.clusterLowDensity,
    2: clusterCopy.clusterHighStress,
  };

  const enrichedCountries = useMemo(() => countries.map((row) => {
    const bm = benchmarkByIso.get(row.iso3);
    const tierId = ((bm?.cluster_id === 0 || bm?.cluster_id === 1 || bm?.cluster_id === 2) ? bm.cluster_id : 1) as ClusterTierId;
    return {
      ...row,
      tierId,
      displayName: countryName(row.iso3, t),
      logActual: Math.log1p(row.actual),
      logPredicted: Math.log1p(row.predicted),
    };
  }), [lang]);

  const tierCounts = useMemo<Record<ClusterTierId, number>>(() => {
    const counts: Record<ClusterTierId, number> = { 0: 0, 1: 0, 2: 0 };
    for (const row of enrichedCountries) counts[row.tierId] += 1;
    return counts;
  }, [enrichedCountries]);

  const sortedCountryOptions = useMemo(
    () => [...enrichedCountries].sort((a, b) => a.displayName.localeCompare(b.displayName, lang)),
    [enrichedCountries, lang],
  );

  const selectedRow = enrichedCountries.find((r) => r.iso3 === selectedCountryIso)
    ?? enrichedCountries.find((r) => r.iso3 === 'LAO')
    ?? enrichedCountries[0];

  const riskStatus = selectedRow.actual >= tippingPointValue
    ? {
        label: t(['ເກີນຈຸດວິກິດ (≥ 29.40)', 'Above Tipping Point (≥ 29.40)', 'เกินจุดวิกฤต (≥ 29.40)']),
        badgeClass: 'border-rose-200 bg-rose-50 text-rose-800',
      }
    : selectedRow.actual >= earlyWarningValue
      ? {
          label: t(['ເຂດເຕືອນໄພ (17.12–<29.40)', 'Early Warning Zone (17.12–<29.40)', 'โซนเฝ้าระวัง (17.12–<29.40)']),
          badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
        }
      : {
          label: t(['ຕ່ຳກວ່າເກນເຕືອນໄພ (< 17.12)', 'Below Early Warning (< 17.12)', 'ต่ำกว่าเกณฑ์เฝ้าระวัง (< 17.12)']),
          badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
        };

  const max = Math.ceil(Math.max(...enrichedCountries.flatMap((r) => [r.logActual, r.logPredicted])));
  const earlyWarningX = Math.log1p(earlyWarningValue);
  const tippingPointX = Math.log1p(tippingPointValue);

  const buildScatterDatum = (row: (typeof enrichedCountries)[number], isSelected: boolean) => {
    const landmarkPos = LANDMARK_LABEL_POSITIONS[row.iso3];
    const isTierActive = tierFilter === 'all' || tierFilter === row.tierId;
    const showLandmark = !isSelected && Boolean(landmarkPos) && isTierActive;
    return {
      name: row.iso3,
      value: [row.logActual, row.logPredicted] as [number, number],
      raw: row,
      ...(showLandmark
        ? {
            label: {
              show: true,
              formatter: row.iso3,
              position: landmarkPos,
              fontSize: 10,
              fontWeight: 600,
              color: '#334155',
              textBorderColor: '#ffffff',
              textBorderWidth: 2,
            },
          }
        : {}),
    };
  };

  const tierSeries = ([0, 1, 2] as ClusterTierId[]).map((tierId) => {
    const isActive = tierFilter === 'all' || tierFilter === tierId;
    return {
      name: tierLabels[tierId],
      type: 'scatter' as const,
      symbolSize: 8,
      z: isActive ? 5 : 2,
      itemStyle: {
        color: TIER_META[tierId].color,
        opacity: isActive ? 0.85 : 0.14,
        borderColor: '#ffffff',
        borderWidth: 0.8,
      },
      data: enrichedCountries
        .filter((row) => row.tierId === tierId && row.iso3 !== selectedRow.iso3)
        .map((row) => buildScatterDatum(row, false)),
    };
  });

  const spotlightDatum = buildScatterDatum(selectedRow, true);
  const option: EChartsOption = {
    animation: false,
    grid: { left: 54, right: 28, top: 44, bottom: 52 },
    tooltip: {
      trigger: 'item',
      confine: true,
      backgroundColor: 'rgba(15, 23, 42, 0.96)',
      borderColor: '#334155',
      textStyle: { color: '#f8fafc', fontSize: 12 },
      formatter: (params: unknown) => {
        const p = params as { data?: { raw?: (typeof enrichedCountries)[number] } };
        const row = p?.data?.raw;
        if (!row) return '';
        const tierColor = TIER_META[row.tierId].color;
        const tierLabel = tierLabels[row.tierId];
        return [
          `<div style="min-width:210px;line-height:1.45">`,
          `<div style="font-weight:700;font-size:13px;margin-bottom:4px">${row.displayName} <span style="opacity:.75;font-family:monospace">(${row.iso3})</span></div>`,
          `<div style="display:flex;align-items:center;gap:6px;margin-bottom:6px;font-size:11px"><span style="display:inline-block;width:8px;height:8px;border-radius:999px;background:${tierColor}"></span><span>${tierLabel}</span></div>`,
          `<div style="display:flex;justify-content:space-between;gap:12px"><span>${observed}:</span><strong>${number.format(row.actual)} ${ghgUnit}</strong></div>`,
          `<div style="display:flex;justify-content:space-between;gap:12px"><span>${modeled}:</span><strong>${number.format(row.predicted)} ${ghgUnit}</strong></div>`,
          `<div style="display:flex;justify-content:space-between;gap:12px"><span>${t(ratioLabel)}:</span><strong>${number.format(row.ratio)}×</strong></div>`,
          `<div style="margin-top:4px;font-size:10px;opacity:.75;font-family:monospace">log1p(${shortNum.format(row.logActual)}, ${shortNum.format(row.logPredicted)})</div>`,
          `</div>`,
        ].join('');
      },
    },
    graphic: [
      {
        type: 'text',
        left: 64,
        top: 52,
        silent: true,
        style: {
          text: t(['ໂມເດລສູງກວ່າ EDGAR', 'Model > EDGAR', 'โมเดลสูงกว่า EDGAR']),
          fill: '#64748b',
          fontSize: 11,
          fontWeight: 500,
        },
      },
      {
        type: 'text',
        right: 36,
        bottom: 62,
        silent: true,
        style: {
          text: t(['ໂມເດລຕ່ຳກວ່າ EDGAR', 'Model < EDGAR', 'โมเดลต่ำกว่า EDGAR']),
          fill: '#64748b',
          fontSize: 11,
          fontWeight: 500,
        },
      },
    ],
    xAxis: { type: 'value', min: 0, max, name: `log1p(${observed})`, nameLocation: 'middle', nameGap: 32 },
    yAxis: { type: 'value', min: 0, max, name: `log1p(${modeled})`, nameTextStyle: { align: 'left' } },
    series: [
      {
        name: '1:1',
        type: 'line',
        silent: true,
        symbol: 'none',
        lineStyle: { type: 'dashed', color: '#64748b', width: 1.3 },
        data: [[0, 0], [max, max]],
        endLabel: {
          show: true,
          formatter: t(['1:1 ກົງກັນພໍດີ', '1:1 exact match', '1:1 ตรงกันพอดี']),
          color: '#475569',
          fontSize: 10,
          align: 'right',
          offset: [-6, 16],
        },
        markLine: {
          silent: true,
          symbol: ['none', 'none'],
          lineStyle: { type: 'dashed', width: 1.2 },
          data: [
            {
              xAxis: earlyWarningX,
              lineStyle: { color: '#d97706' },
              label: {
                show: true,
                formatter: `${thresholdNum.format(earlyWarningValue)}`,
                position: 'insideEndTop',
                color: '#b45309',
                fontSize: 10,
                fontWeight: 600,
              },
            },
            {
              xAxis: tippingPointX,
              lineStyle: { color: '#dc2626' },
              label: {
                show: true,
                formatter: `${thresholdNum.format(tippingPointValue)}`,
                position: 'insideEndTop',
                color: '#b91c1c',
                fontSize: 10,
                fontWeight: 600,
              },
            },
          ],
        },
      },
      ...tierSeries,
      {
        name: selectedRow.iso3,
        type: 'scatter',
        z: 20,
        symbolSize: 15,
        itemStyle: {
          color: TIER_META[selectedRow.tierId].color,
          borderColor: '#0f172a',
          borderWidth: 2.5,
        },
        label: {
          show: true,
          formatter: selectedRow.iso3,
          position: 'top',
          fontSize: 11,
          fontWeight: 700,
          color: '#0f172a',
          textBorderColor: '#ffffff',
          textBorderWidth: 3,
        },
        markLine: {
          silent: true,
          symbol: ['none', 'none'],
          lineStyle: { type: 'dotted', color: '#0f172a', width: 1.2 },
          label: { show: false },
          data: [{ xAxis: selectedRow.logActual }, { yAxis: selectedRow.logPredicted }],
        },
        data: [spotlightDatum],
      },
    ],
  };

  return (
    <section className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">{title}</h2>
          <p className="mt-1 text-xs tabular-nums text-slate-600">
            n={summary.n_countries} · R²(log1p) = {number.format(summary.zero_fit_r2_log1p)} ·
            Pearson r(log1p) = {number.format(summary.zero_fit_pearson_r_log1p)} · MedAPE = {number.format(summary.zero_fit_median_ape_pct)}%
          </p>
          <BoundaryCaption
            tone="reference"
            label={getBoundaryPrefix(lang, 'reference')}
            text={describeReferenceBoundary('national_lao', lang)}
            className="mt-1.5"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
            <span>{t(['ເບິ່ງຕຳແໜ່ງປະເທດ', 'Locate country', 'ดูตำแหน่งประเทศ'])}</span>
            <select
              value={selectedRow.iso3}
              onChange={(event) => onSelectCountry(event.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800"
            >
              {sortedCountryOptions.map((row) => (
                <option key={row.iso3} value={row.iso3}>
                  {row.displayName} ({row.iso3})
                </option>
              ))}
            </select>
          </label>
          {selectedRow.iso3 !== 'LAO' && (
            <button
              type="button"
              onClick={() => onSelectCountry('LAO')}
              className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              {t(['ກັບໄປ LAO', 'Back to LAO', 'กลับไปที่ LAO'])}
            </button>
          )}
        </div>
      </div>

      {/* 3-Tier Filter Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t(['ກອງຕາມລະດັບ K-Means', 'Filter by K-Means tier', 'กรองตามระดับ K-Means'])}>
          <button
            type="button"
            onClick={() => setTierFilter('all')}
            aria-pressed={tierFilter === 'all'}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
              tierFilter === 'all'
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span>{t([`ທັງໝົດ (${enrichedCountries.length})`, `All (${enrichedCountries.length})`, `ทั้งหมด (${enrichedCountries.length})`])}</span>
          </button>
          {([0, 1, 2] as ClusterTierId[]).map((tierId) => {
            const active = tierFilter === tierId;
            return (
              <button
                key={tierId}
                type="button"
                onClick={() => setTierFilter((prev) => (prev === tierId ? 'all' : tierId))}
                aria-pressed={active}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? TIER_META[tierId].badgeClass
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: TIER_META[tierId].color }} aria-hidden="true" />
                <span>{tierLabels[tierId]}</span>
                <span className="font-mono text-[11px] opacity-75">({tierCounts[tierId]})</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 tabular-nums">
          <span className="inline-flex items-center gap-1">
            <span className="inline-block w-3 border-t-2 border-dashed border-amber-600" aria-hidden="true" />
            <span>{t(['ເຕືອນໄພ 17.12', 'Early Warning 17.12', 'เฝ้าระวัง 17.12'])}</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block w-3 border-t-2 border-dashed border-rose-600" aria-hidden="true" />
            <span>{t(['ຈຸດວິກິດ 29.40', 'Tipping Point 29.40', 'จุดวิกฤต 29.40'])}</span>
          </span>
        </div>
      </div>

      {/* Selected-Country Status Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/90 px-3.5 py-2.5 text-xs" aria-live="polite">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-slate-900">
            {selectedRow.displayName} <span className="font-mono text-slate-500">({selectedRow.iso3})</span>
          </span>
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${TIER_META[selectedRow.tierId].badgeClass}`}>
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: TIER_META[selectedRow.tierId].color }} aria-hidden="true" />
            {tierLabels[selectedRow.tierId]}
          </span>
          <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${riskStatus.badgeClass}`}>
            {riskStatus.label}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums text-slate-700">
          <span>
            <span className="font-sans text-slate-500">{observed}: </span>
            <strong className="text-slate-900">{number.format(selectedRow.actual)}</strong> {ghgUnit}
          </span>
          <span>
            <span className="font-sans text-slate-500">{modeled}: </span>
            <strong className="text-slate-900">{number.format(selectedRow.predicted)}</strong> {ghgUnit}
          </span>
          <span>
            <span className="font-sans text-slate-500">{t(ratioLabel)}: </span>
            <strong className="text-slate-900">{number.format(selectedRow.ratio)}×</strong>
          </span>
        </div>
      </div>

      <Suspense fallback={<div className="h-[340px]" aria-busy="true" />}>
        <ValidationChart
          option={option}
          height={340}
          ariaLabel={title}
          onItemClick={({ name }) => {
            if (name && benchmarkByIso.has(name)) onSelectCountry(name);
          }}
        />
      </Suspense>

      <details className="text-xs text-slate-700">
        <summary className="min-h-6 cursor-pointer font-medium">{t(['ຕາຕະລາງຜົນກວດສອບ', 'Country validation data', 'ตารางข้อมูลการตรวจสอบรายประเทศ'])}</summary>
        <div className="mt-2 max-h-72 overflow-auto rounded-md border border-slate-200">
          <table className="w-full text-left tabular-nums">
            <thead className="sticky top-0 bg-slate-50 text-slate-600">
              <tr>
                {[
                  'ISO3 / ' + t(['ປະເທດ', 'Country', 'ประเทศ']),
                  t(['ລະດັບ (K-Means)', 'Tier (K-Means)', 'ระดับ (K-Means)']),
                  `${observed} (${ghgUnit})`,
                  `${modeled} (${ghgUnit})`,
                  t(ratioLabel),
                ].map((label) => (
                  <th key={label} scope="col" className="px-3 py-2 font-medium">{label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {enrichedCountries.map((row) => {
                const isSelected = row.iso3 === selectedRow.iso3;
                return (
                  <tr
                    key={row.iso3}
                    onClick={() => onSelectCountry(row.iso3)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-emerald-50/80 font-medium' : 'hover:bg-slate-50'
                    }`}
                  >
                    <th scope="row" className="px-3 py-2 font-medium text-slate-900">
                      <span className="font-mono">{row.iso3}</span>{' '}
                      <span className="font-normal text-slate-600">· {row.displayName}</span>
                    </th>
                    <td className="px-3 py-2">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: TIER_META[row.tierId].color }} aria-hidden="true" />
                        <span>{tierLabels[row.tierId]}</span>
                      </span>
                    </td>
                    <td className="px-3 py-2">{number.format(row.actual)}</td>
                    <td className="px-3 py-2">{number.format(row.predicted)}</td>
                    <td className="px-3 py-2">{number.format(row.ratio)}×</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

const indicators = [
  { key: 'msw_kg_per_capita_day', unit: 'kg/person/day', label: ['ຂີ້ເຫຍື້ອຕໍ່ຄົນ', 'MSW generation per capita', 'ขยะมูลฝอยต่อคน'] },
  { key: 'waste_density', unit: 'kg/km²/day', label: ['ຄວາມໜາແໜ້ນຂີ້ເຫຍື້ອ', 'Waste generation density', 'ความหนาแน่นของการเกิดขยะ'] },
  { key: 'collection_rate', unit: '%', label: ['ອັດຕາເກັບຂີ້ເຫຍື້ອ', 'Collection rate', 'อัตราการเก็บขยะ'] },
  { key: 'pct_open_burn', unit: '%', label: ['ການເຜົາກາງແຈ້ງ', 'Open burning', 'การเผากลางแจ้ง'] },
  { key: 'pct_open_dump', unit: '%', label: ['ການຖິ້ມກາງແຈ້ງ', 'Open dumping', 'การทิ้งขยะกลางแจ้ง'] },
  { key: 'pct_landfill', unit: '%', label: ['ການຝັງກົບ', 'Landfill disposal', 'การฝังกลบ'] },
  { key: 'pct_recycle', unit: '%', label: ['ການຣີໄຊເຄິນ', 'Recycling', 'การรีไซเคิล'] },
  { key: 'pct_controlled', unit: '%', label: ['ການນຳກັບມາໃຊ້ແບບຄວບຄຸມ', 'Controlled recovery & WtE', 'การนำกลับมาใช้แบบควบคุมและผลิตพลังงาน'] },
  { key: 'comp_organic_pct', unit: '%', label: ['ສັດສ່ວນອິນຊີ', 'Organic composition', 'สัดส่วนขยะอินทรีย์'] },
  { key: 'comp_plastic_pct', unit: '%', label: ['ສັດສ່ວນພລາສຕິກ', 'Plastic composition', 'สัดส่วนพลาสติก'] },
  { key: 'actual_emission', unit: ghgUnit, label: ['GHG ຂອງ EDGAR', 'EDGAR waste-sector GHG density', 'ความหนาแน่น GHG ภาคขยะจาก EDGAR'] },
  { key: 'actual_pm25', unit: 'kg PM₂.₅/km²/yr', label: ['PM₂.₅ ຂອງ EDGAR 4.C', 'EDGAR 4.C PM₂.₅ loading', 'ปริมาณการปล่อย PM₂.₅ จาก EDGAR 4.C'] },
] as const;

export function CountryIndicatorRanking({ lang }: { lang: Language }) {
  const [key, setKey] = useState<string>(indicators[0].key);
  const t = localize(lang);
  const { key: metric, label, unit } = indicators.find((indicator) => indicator.key === key) ?? indicators[0];
  const ranked = useMemo(() => benchmarkCountries.flatMap((country) => {
    const value = country[metric];
    return isValidNumeric(value) ? [{ ...country, value }] : [];
  }).sort((a, b) => b.value - a.value || a.iso3.localeCompare(b.iso3)), [metric]);

  const max = ranked[0]?.value;
  const min = ranked.at(-1)?.value;
  const middle = Math.floor(ranked.length / 2);
  const median = ranked.length ? (ranked[middle].value + ranked[Math.floor((ranked.length - 1) / 2)].value) / 2 : undefined;
  const laos = ranked.find(({ iso3 }) => iso3 === 'LAO');
  const laosRank = laos ? ranked.findIndex(({ value }) => value === laos.value) + 1 : undefined;
  const number = new Intl.NumberFormat(lang, { maximumFractionDigits: unit === '%' ? 2 : 4, style: unit === '%' ? 'percent' : 'decimal' });
  const format = (value?: number) => value === undefined ? 'N/A' : `${number.format(value)}${unit === '%' ? '' : ` ${unit}`}`;
  const clusterCopy = TRANSLATIONS[lang].benchmarkTab;
  const clusterLabels = [clusterCopy.clusterHighControl, clusterCopy.clusterLowDensity, clusterCopy.clusterHighStress];
  const title = t(['ການຈັດອັນດັບຕົວຊີ້ວັດປະເທດ', 'Country indicator ranking', 'การจัดอันดับตัวชี้วัดรายประเทศ']);

  return (
    <section className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900" aria-label={title}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{t(label)} · {unit} · n={ranked.length}/{benchmarkCountries.length}</p>
          <BoundaryCaption
            tone="reference"
            label={getBoundaryPrefix(lang, 'reference')}
            text={describeReferenceBoundary('benchmark_126', lang)}
            className="mt-1.5 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300"
          />
        </div>
        <label className="grid min-w-0 gap-1 text-xs font-medium text-slate-700 dark:text-slate-200">
          {t(['ຕົວຊີ້ວັດ', 'Indicator', 'ตัวชี้วัด'])}
          <select value={key} onChange={(event) => setKey(event.target.value)} className="max-w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-950">
            {indicators.map((item) => <option key={item.key} value={item.key}>{t(item.label)}</option>)}
          </select>
        </label>
      </div>
      <dl className="grid grid-cols-2 gap-2 rounded-md bg-slate-50 p-3 text-xs tabular-nums dark:bg-slate-800/60 sm:grid-cols-4" aria-live="polite">
        {[
          [t(['ຕ່ຳສຸດ', 'Min', 'ต่ำสุด']), format(min)],
          [t(['ຄ່າກາງ', 'Median', 'มัธยฐาน']), format(median)],
          [t(['ສູງສຸດ', 'Max', 'สูงสุด']), format(max)],
          [countryName('LAO', t), laos ? `${format(laos.value)} · #${laosRank}/${ranked.length}` : 'N/A'],
        ].map(([name, value]) => <div key={name}><dt className="text-slate-600 dark:text-slate-300">{name}</dt><dd className="mt-1 font-semibold text-slate-900 dark:text-slate-100">{value}</dd></div>)}
      </dl>
      <div className="grid gap-4 sm:grid-cols-2">
        {[
          { title: t(['5 ປະເທດຄ່າຕ່ຳສຸດ', 'Bottom 5 countries', '5 ประเทศที่มีค่าต่ำสุด']), rows: ranked.slice(-5).reverse() },
          { title: t(['5 ປະເທດຄ່າສູງສຸດ', 'Top 5 countries', '5 ประเทศที่มีค่าสูงสุด']), rows: ranked.slice(0, 5) },
        ].map(({ title: listTitle, rows }) => (
          <div key={listTitle}>
            <h3 className="mb-1 text-xs font-semibold text-slate-800 dark:text-slate-200">{listTitle}</h3>
            <ol className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map(({ iso3, value, cluster_id }) => {
                const fraction = min === undefined || max === undefined || max === min ? 0 : (value - min) / (max - min);
                return (
                  <li key={iso3} className="space-y-1 py-2 text-xs">
                    <div className="flex flex-wrap justify-between gap-x-2 gap-y-0.5">
                      <span className="font-medium text-slate-900 dark:text-slate-100">{countryName(iso3, t)} <small className="text-slate-500 dark:text-slate-400">{iso3}</small></span>
                      <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">{format(value)}</span>
                    </div>
                    <div className="h-1 rounded-full bg-slate-100 dark:bg-slate-800" aria-hidden="true">
                      <div className="h-full rounded-full bg-emerald-600" style={{ width: `${fraction * 100}%` }} />
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">{clusterLabels[cluster_id]}</p>
                  </li>
                );
              })}
              {!rows.length && <li className="text-xs text-slate-500">N/A</li>}
            </ol>
          </div>
        ))}
      </div>
      <p className="text-xs text-slate-600 dark:text-slate-400">
        {t(['ອັນດັບ 1 ແມ່ນຄ່າສູງສຸດ. ແຖບທຽບຈາກຄ່າຕ່ຳສຸດຫາຄ່າສູງສຸດ.', 'Rank 1 is the highest value. Bars are scaled from the minimum to the maximum.', 'อันดับ 1 คือค่าสูงสุด ความยาวแถบปรับจากค่าต่ำสุดถึงค่าสูงสุด'])}
      </p>
      {key === 'msw_kg_per_capita_day' && (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
          {t([
            'ໝາຍເຫດ: ຄ່າຕໍ່ຫົວຄົນຂອງ ສປປ ລາວ ເປັນຄ່າລະດັບຊາດທີ່ຖ່ວງນ້ຳຊົນນະບົດ ແລະ ບໍ່ແມ່ນອັດຕາການຜະລິດຂີ້ເຫຍື້ອໃນຕົວເມືອງວຽງຈັນ.',
            'Note: Lao PDR’s per-capita figure is a national, rural-weighted inventory — not the urban Vientiane generation rate (~1.13 kg/person/day).',
            'หมายเหตุ: ค่าต่อหัวของ สปป. ลาว เป็นค่าคลังระดับประเทศที่ถ่วงน้ำหนักชนบท ไม่ใช่อัตราการเกิดขยะในเขตเมืองเวียงจันทน์ (~1.13 กก./คน/วัน)',
          ])}
        </p>
      )}
    </section>
  );
}
