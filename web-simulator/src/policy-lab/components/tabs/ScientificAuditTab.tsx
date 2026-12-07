import { CheckCircle2, ChevronDown, Database, ShieldCheck } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { BoundaryCaption, getBoundaryPrefix } from '../../../components/layout/BoundaryCaption';
import { useSimulation } from '../../../context/SimulationContext';
import modelArtifacts from '../../../data/model_artifacts.json';
import v2Bundle from '../../../data/v2_model_bundle.json';
import { describeReferenceBoundary } from '../../../simulation/boundary';
import type { Language, ModelArtifacts } from '../../engine/types';
import type { Translations } from '../../i18n/translations';
import { cn } from '../../lib/cn';

interface ScientificAuditTabProps {
  t: Translations;
  artifacts: ModelArtifacts;
}

export function ScientificAuditTab({ t, artifacts }: ScientificAuditTabProps) {
  const { lang } = useSimulation();
  const [openAuditId, setOpenAuditId] = useState<string | null>(
    artifacts.performance.audits[0]?.id ?? null
  );

  const { v220, v17Legacy, provenance, audits } = artifacts.performance;

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
          {t.auditTab.title}
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          {t.auditTab.subtitle}
        </p>
        <BoundaryCaption
          tone="reference"
          label={getBoundaryPrefix(lang, 'reference')}
          text={`${describeReferenceBoundary('benchmark_126', lang)} · ${describeReferenceBoundary('prefecture_audit', lang)}`}
          className="mt-2 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300"
        />
      </div>

      {/* Model Performance Comparison */}
      <div className="space-y-2.5">
        <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          {t.auditTab.perfHeading}
        </h4>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* v2.2.0 Zero-Fit IPCC Physics */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                {t.auditTab.v220CardTitle}
              </span>
              <span className="text-xs font-mono text-emerald-700 dark:text-emerald-400 font-semibold">
                Zero-Fit Physics
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">R² (log1p)</div>
                <div className="font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-slate-50">
                  {v220.r2Log1p.toFixed(4)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Pearson r</div>
                <div className="font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-slate-50">
                  {v220.pearsonR.toFixed(3)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Global MedAPE</div>
                <div className="font-mono tabular-nums text-lg font-bold text-amber-700 dark:text-amber-400">
                  {v220.medApePct.toFixed(2)}%
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Laos Ratio</div>
                <div className="font-mono tabular-nums text-lg font-bold text-emerald-700 dark:text-emerald-400">
                  {v220.laosRatio.toFixed(3)}x
                </div>
              </div>
            </div>
          </div>

          {/* v1.7 Legacy Ridge */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                {t.auditTab.v17CardTitle}
              </span>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                Empirical Baseline
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">5 × 10 Repeated Ridge CV R²</div>
                <div className="font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-slate-50">
                  {v17Legacy.ridgeCvR2Mean.toFixed(4)}{' '}
                  <span className="text-xs font-normal text-slate-500">
                    ± {v17Legacy.ridgeCvR2Std.toFixed(4)}
                  </span>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Key Limitation</div>
                <div className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
                  Cannot resolve anaerobic MCF Trap or First-Order Decay methane lag.
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <ResearchValidationTables lang={lang} />

      {/* Data Provenance & 4.D Wastewater Exclusion */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
            {t.auditTab.provenanceHeading}
          </h4>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 py-2 border-y border-slate-100 dark:border-slate-800">
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Country Screening Funnel</div>
            <div className="font-mono tabular-nums text-base font-bold text-slate-900 dark:text-slate-50">
              {provenance.rawCountries} → {provenance.filteredCountries} economies
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Excluded IPCC Category</div>
            <div className="text-sm font-semibold text-red-700 dark:text-red-400">
              {provenance.excludedCategory}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Laos 4.D Share ({provenance.referenceYear})
            </div>
            <div className="font-mono tabular-nums text-base font-bold text-slate-900 dark:text-slate-50">
              {provenance.laosWastewaterSharePct.toFixed(2)}% of total 4.x GHG
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          {t.auditTab.provenanceBody}
        </p>
      </div>

      {/* Statistical Audits Accordions */}
      <div className="space-y-2.5">
        <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          {t.auditTab.auditsHeading}
        </h4>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
          {audits.map((audit) => {
            const isOpen = openAuditId === audit.id;
            return (
              <div key={audit.id}>
                <button
                  type="button"
                  onClick={() => setOpenAuditId(isOpen ? null : audit.id)}
                  aria-expanded={isOpen}
                  className="w-full px-4 py-3 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {audit.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono tabular-nums text-xs font-semibold text-blue-700 dark:text-blue-400">
                      {audit.metric}
                    </span>
                    <ChevronDown
                      className={cn(
                        'w-4 h-4 text-slate-400 transition-transform duration-150',
                        isOpen && 'rotate-180'
                      )}
                    />
                  </div>
                </button>
                {isOpen && (
                  <div className="px-4 pb-4 pt-1 bg-slate-50/60 dark:bg-slate-800/25 space-y-1.5 text-xs leading-relaxed">
                    <p className="font-medium text-slate-800 dark:text-slate-200">{audit.summary}</p>
                    <p className="text-slate-600 dark:text-slate-400">{audit.detail}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Artifact Integrity Footer */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{t.auditTab.artifactIntegrity}</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
          <div>
            <span className="text-slate-400 dark:text-slate-500">Artifact Version: </span>
            <span className="text-slate-800 dark:text-slate-200">{artifacts.modelVersion}</span>
          </div>
          <div>
            <span className="text-slate-400 dark:text-slate-500">Git Commit: </span>
            <span className="text-slate-800 dark:text-slate-200">{artifacts.gitCommit}</span>
          </div>
          <div>
            <span className="text-slate-400 dark:text-slate-500">Generated: </span>
            <span className="text-slate-800 dark:text-slate-200">{artifacts.generatedAt}</span>
          </div>
        </div>
        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 break-all pt-1 border-t border-slate-200/70 dark:border-slate-800">
          <span className="text-slate-400 dark:text-slate-500">SHA-256: </span>
          {artifacts.sha256}
        </div>
      </div>
    </div>
  );
}

const { model_comparison: modelComparison, selected_model: ridge } = modelArtifacts;
const bootstrap = modelArtifacts.scientific_hardening.bootstrap_uncertainty_bands_95;
const sde = modelArtifacts.entropy_and_stochastic_analysis;
const { summary: validation } = v2Bundle.validation_126;
const triangulation = v2Bundle.triangulation_lao;
const asset = triangulation.vientiane_asset_46013692;
const v2AreaKm2 = v2Bundle.city_presets.vientiane_prefecture_field_2024.area_km2;
const v2PiScenarios = [
  ['bau_km32_overflow', 'BAU (KM32 Overflow)'],
  ['pwmp_sanitary_no_lfg_trap', 'PWMP Sanitary (No LFG · MCF Trap)'],
  ['pwmp_sanitary_with_lfg', 'PWMP Sanitary + 50% LFG'],
  ['integrated_policy_action', 'Integrated Policy Action'],
  ['integrated_zero_overflow', 'Integrated Zero-Overflow'],
] as const;
const densityUnit = 't CO₂e/km²/yr';

const panelClass = 'min-w-0 space-y-3 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900';
const headingClass = 'font-display text-base font-semibold text-slate-900 dark:text-slate-100';
const noteClass = 'text-xs leading-relaxed text-slate-600 dark:text-slate-300';
const cellClass = 'px-3 py-2 text-right font-mono';
const rowHeadingClass = 'px-3 py-2 text-left font-medium text-slate-900 dark:text-slate-100';

function AuditTable({ label, columns, children }: { label: string; columns: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-md border border-slate-200 dark:border-slate-700">
      <table aria-label={label} className="w-full text-xs tabular-nums text-slate-700 dark:text-slate-200">
        <thead className="bg-slate-50 dark:bg-slate-800">
          <tr>{columns.map((column, index) => (
            <th scope="col" key={column} className={`px-3 py-2 font-semibold ${index === 0 ? 'text-left' : 'text-right'}`}>{column}</th>
          ))}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">{children}</tbody>
      </table>
    </div>
  );
}

export function ResearchValidationTables({ lang }: { lang: Language }) {
  const [year, setYear] = useState(sde.sde_specification.horizon_years);
  const t = ([lo, en, th]: readonly [string, string, string]) => ({ lo, en, th })[lang];
  const number = new Intl.NumberFormat(lang, { maximumFractionDigits: 4 });
  const format = (value: number) => number.format(value);
  const formatPercent = (value: number) => `${format(value)}%`;
  const interval = (low: number, high: number) => `${format(low)}–${format(high)}`;
  const yearOptions = sde.sde_scenarios.mid.annual_quantiles.map((point) => point.year);
  const cvTitle = t(['ປຽບທຽບ 4 ໂມເດລ', 'Four-model comparison', 'เปรียบเทียบ 4 โมเดล']);
  const ridgeTitle = t(['ຄວາມສຳຄັນຂອງຕົວແປ Ridge', 'Ridge feature importance', 'ความสำคัญของตัวแปร Ridge']);
  const v2PiTitle = t([
    'v2.2.0 ໂມເດລຟີຊິກ IPCC 90% PI (Field 2024 · 1,167 t/d)',
    'v2.2.0 IPCC Dynamic Model 90% PI (Field 2024 · 1,167 t/d)',
    'v2.2.0 โมเดลฟิสิกส์ IPCC 90% PI (Field 2024 · 1,167 t/วัน)',
  ]);
  const intervalTitle = t([
    'Legacy v1.7 ຊ່ວງຄວາມບໍ່ແນ່ນອນ Ridge ເຊີງປະຈັກ (WB 2015 · 637 t/d)',
    'Legacy v1.7 Empirical Ridge Intervals (WB 2015 · 637 t/d)',
    'Legacy v1.7 ช่วงความไม่แน่นอน Ridge เชิงประจักษ์ (WB 2015 · 637 t/วัน)',
  ]);
  const bootstrapLabel = t(['ຊ່ວງຄວາມເຊື່ອໝັ້ນ Bootstrap 95% (P02.5–P97.5)', 'Bootstrap 95% CI (P02.5–P97.5)', 'ช่วงความเชื่อมั่น Bootstrap 95% (P02.5–P97.5)']);
  const monteCarloLabel = t(['Monte Carlo P05–P95 (ຊ່ວງກາງ 90%)', 'Monte Carlo P05–P95 (90% central interval)', 'Monte Carlo P05–P95 (ช่วงกลาง 90%)']);
  const prefectureLabel = t(['ນະຄອນຫຼວງວຽງຈັນ', 'Vientiane Prefecture', 'นครหลวงเวียงจันทน์']);
  const urbanLabel = t(['ເຂດໃຈກາງເມືອງ', 'Urban Core', 'เขตเมืองชั้นใน']);
  const triangulationTitle = t(['ການທຽບບັນຊີ GHG ຂອງລາວ', 'Lao PDR emissions triangulation', 'การเทียบข้อมูลการปล่อย GHG ของ สปป.ลาว']);
  const validationTitle = t(['ການກວດສອບ 3 ຊຸດຂໍ້ມູນ', 'Zero-fit validation across three subsets', 'การตรวจสอบแบบไม่ปรับเทียบใน 3 ชุดข้อมูล']);
  const scenarios = [
    ['low', t(['ຕ່ຳ (ດຳເນີນນະໂຍບາຍ)', 'Low (Policy Action)', 'ต่ำ (ดำเนินนโยบาย)'])],
    ['mid', t(['ກາງ (BAU)', 'Mid (BAU)', 'กลาง (BAU)'])],
    ['high', t(['ສູງ (ຄວາມກົດດັນເມືອງ)', 'High (Urban Stress)', 'สูง (แรงกดดันในเมือง)'])],
  ] as const;
  const subsets = [
    [t(['ຄົບທຸກປະເທດ', 'All', 'ทุกประเทศ']), t(['ຜົນຫຼັກ', 'Primary', 'ผลหลัก']), validation],
    ['Prov', t(['ກວດຄວາມໄວຕາມແຫຼ່ງຂໍ້ມູນນຳເຂົ້າ', 'Input-provenance sensitivity (non-primary)', 'ความไวตามแหล่งข้อมูลนำเข้า (ผลรอง)']), validation.input_provenance_subset],
    ['QC-Clean', t(['ກວດຄວາມໄວຫຼັງກວດເປົ້າໝາຍ', 'Target-audited sensitivity (non-primary)', 'ความไวหลังตรวจข้อมูลเป้าหมาย (ผลรอง)']), validation.qc_clean_subset],
  ] as const;

  return (
    <div className="min-w-0 space-y-4">
      <BoundaryCaption
        tone="reference"
        label={getBoundaryPrefix(lang, 'reference')}
        text={`${describeReferenceBoundary('benchmark_126', lang)} · ${describeReferenceBoundary('national_lao', lang)}`}
        className="dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300"
      />
      <section className={panelClass} aria-label={cvTitle}>
        <h3 className={headingClass}>{cvTitle}</h3>
        <p className={noteClass}>{t(['ການກວດສອບໄຂວ້ 5 ສ່ວນ ຊ້ຳ 10 ຄັ້ງ', 'Repeated cross-validation, 5 folds × 10 repeats', 'การตรวจสอบไขว้ 5 ส่วน ทำซ้ำ 10 รอบ'])}</p>
        <AuditTable label={cvTitle} columns={[t(['ໂມເດລ', 'Model', 'โมเดล']), 'CV R² (log1p)', 'CV R² SD', 'CV RMSE (log1p)', 'CV MedAPE', 'CV sMAPE']}>
          {modelComparison.map((model) => (
            <tr key={model.name} className={model.name === ridge.name ? 'bg-emerald-50/70 dark:bg-emerald-950/30' : undefined}>
              <th scope="row" className={rowHeadingClass}>{model.name}</th>
              <td className={cellClass}>{format(model.cv_r2)}</td>
              <td className={cellClass}>{format(model.cv_r2_std)}</td>
              <td className={cellClass}>{format(model.cv_rmse_log)}</td>
              <td className={cellClass}>{formatPercent(model.cv_median_ape)}</td>
              <td className={cellClass}>{formatPercent(model.cv_smape)}</td>
            </tr>
          ))}
        </AuditTable>
        <h4 className="pt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">{ridgeTitle} (α = {ridge.alpha})</h4>
        <AuditTable label={ridgeTitle} columns={[
          t(['ຕົວແປ', 'Feature', 'ตัวแปร']),
          t(['ສຳປະສິດມາດຕະຖານ', 'Standardized coefficient', 'สัมประสิทธิ์มาตรฐาน']),
          t(['ຄວາມສຳຄັນຈາກການສັບລຳດັບ (± SD)', 'Permutation importance (± SD)', 'ความสำคัญจากการสับค่า (± SD)']),
        ]}>
          {ridge.feature_importance.map((feature) => (
            <tr key={feature.feature}>
              <th scope="row" className={rowHeadingClass}>{feature.label}</th>
              <td className={cellClass}>{format(feature.standardized_coef)}</td>
              <td className={cellClass}>{format(feature.permutation_importance)} ± {format(feature.permutation_std)}</td>
            </tr>
          ))}
        </AuditTable>
      </section>
      <section className={panelClass} aria-label={v2PiTitle}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className={headingClass}>{v2PiTitle}</h3>
          <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
            {t(['ປີທີ 15 · ນະຄອນຫຼວງ (3,920 km²)', 'Year-15 · Vientiane Prefecture (3,920 km²)', 'ปีที่ 15 · เวียงจันทน์ (3,920 km²)'])}
          </span>
        </div>
        <AuditTable
          label={v2PiTitle}
          columns={[
            t(['ສະຖານະການ v2.2.0', 'v2.2.0 Scenario', 'ฉากทัศน์ v2.2.0']),
            t(['ຄ່າກາງ ປີ 15 (kt CO₂e/yr)', 'Yr-15 Median (kt CO₂e/yr)', 'มัธยฐานปี 15 (kt CO₂e/yr)']),
            '90% PI P05–P95 (kt CO₂e/yr)',
            t([`ຄ່າກາງ ປີ 15 (${densityUnit})`, `Yr-15 Median (${densityUnit})`, `มัธยฐานปี 15 (${densityUnit})`]),
            `90% PI P05–P95 (${densityUnit})`,
          ]}
        >
          {v2PiScenarios.map(([key, label]) => {
            const sc = v2Bundle.precomputed_vientiane[key];
            const st = sc.stochastic;
            const toKt = (density: number) => (density * v2AreaKm2) / 1000;
            return (
              <tr key={key}>
                <th scope="row" className={rowHeadingClass}>{label}</th>
                <td className={`${cellClass} whitespace-nowrap`}>{number.format(Number(toKt(st.yr15_ghg_density_p50).toFixed(1)))}</td>
                <td className={`${cellClass} whitespace-nowrap`}>
                  {interval(Number(toKt(st.yr15_ghg_density_p05).toFixed(1)), Number(toKt(st.yr15_ghg_density_p95).toFixed(1)))}
                </td>
                <td className={`${cellClass} whitespace-nowrap`}>{format(Number(st.yr15_ghg_density_p50.toFixed(2)))}</td>
                <td className={`${cellClass} whitespace-nowrap`}>
                  {interval(Number(st.yr15_ghg_density_p05.toFixed(2)), Number(st.yr15_ghg_density_p95.toFixed(2)))}
                </td>
              </tr>
            );
          })}
        </AuditTable>
        <p className={noteClass}>
          {t([
            `ຊ່ວງ 90% PI (P05–P95) ຈາກການຈຳລອງ Monte Carlo 150 ເສັ້ນທາງຂອງໂມເດລຟີຊິກປິດວົງຈອນ v2.2.0 (Vientiane Field 2024, 1,167 t/d).`,
            `90% central prediction intervals (P05–P95) across 150 Monte Carlo paths from the primary v2.2.0 closed-loop IPCC Tier-2 dynamic model (Vientiane Field 2024, 1,167 t/d).`,
            `ช่วงความเชื่อมั่นทำนาย 90% (P05–P95) จากเส้นทาง Monte Carlo 150 เส้นทางของแบบจำลองฟิสิกส์ปิดวงจรหลัก v2.2.0 (Vientiane Field 2024, 1,167 t/วัน)`,
          ])}
        </p>
      </section>
      <section className={panelClass} aria-label={intervalTitle}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className={headingClass}>{intervalTitle} ({densityUnit})</h3>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
            {t(['ປີຈຳລອງ', 'Simulation year', 'ปีที่จำลอง'])}
            <select className="rounded-md border border-slate-300 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-950" value={year} onChange={(event) => setYear(Number(event.target.value))}>
              {yearOptions.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
        </div>
        <AuditTable label={intervalTitle} columns={[
          t(['ສະຖານະການ', 'Scenario', 'ฉากทัศน์']),
          `${prefectureLabel} · ${bootstrapLabel}`,
          `${urbanLabel} · ${bootstrapLabel}`,
          `${prefectureLabel} · ${monteCarloLabel}`,
        ]}>
          {scenarios.map(([key, label]) => {
            const prefecture = bootstrap.spatial_views.prefecture[key].find((point) => point.year === year);
            const urban = bootstrap.spatial_views.urban_core[key].find((point) => point.year === year);
            const stochastic = sde.sde_scenarios[key].annual_quantiles.find((point) => point.year === year);
            return (
              <tr key={key}>
                <th scope="row" className={rowHeadingClass}>{label}</th>
                <td className={`${cellClass} whitespace-nowrap`}>{prefecture ? interval(prefecture.p025, prefecture.p975) : 'N/A'}</td>
                <td className={`${cellClass} whitespace-nowrap`}>{urban ? interval(urban.p025, urban.p975) : 'N/A'}</td>
                <td className={`${cellClass} whitespace-nowrap`}>{stochastic ? interval(stochastic.p05, stochastic.p95_var95) : 'N/A'}</td>
              </tr>
            );
          })}
        </AuditTable>
        <p className={noteClass}>{t([
          `Bootstrap ໃຊ້ ${format(bootstrap.n_boot)} ຕົວຢ່າງຊ້ຳລະດັບປະເທດເພື່ອປະເມີນຄວາມບໍ່ແນ່ນອນຂອງຄ່າກາງຈາກ Ridge. Monte Carlo ສະແດງຊ່ວງກາງຂອງ ${format(sde.sde_specification.n_paths)} ເສັ້ນທາງຈຳລອງ.`,
          `The bootstrap uses ${format(bootstrap.n_boot)} country-level resamples to estimate parameter uncertainty in the Ridge conditional median. The Monte Carlo interval spans the central 90% of ${format(sde.sde_specification.n_paths)} simulated paths.`,
          `Bootstrap สุ่มซ้ำระดับประเทศ ${format(bootstrap.n_boot)} ครั้งเพื่อประเมินความไม่แน่นอนของพารามิเตอร์ในค่ามัธยฐานแบบมีเงื่อนไขของ Ridge ส่วน Monte Carlo แสดงช่วงกลาง 90% ของเส้นทางจำลอง ${format(sde.sde_specification.n_paths)} เส้นทาง`,
        ])}</p>
      </section>
      <section className={panelClass} aria-label={triangulationTitle}>
        <h3 className={headingClass}>{triangulationTitle}</h3>
        <AuditTable label={triangulationTitle} columns={[t(['ແຫຼ່ງຂໍ້ມູນ', 'Source', 'แหล่งข้อมูล']), `${t(['ຄວາມໜາແໜ້ນລະດັບປະເທດ', 'National density', 'ความหนาแน่นระดับประเทศ'])} (${densityUnit})`]}>
          {([
            [t(['ໂມເດລຟີຊິກແບບບໍ່ປັບຄ່າ', 'Zero-fit physics model', 'โมเดลฟิสิกส์แบบไม่ปรับเทียบ']), triangulation.v2_zero_fit_physics_national_t_km2_yr],
            ['EDGAR AR5', triangulation.edgar_ar5_national_t_km2_yr],
            ['Climate TRACE v6', triangulation.climatetrace_v6_national_t_km2_yr],
          ] as const).map(([source, value]) => (
            <tr key={source}><th scope="row" className={rowHeadingClass}>{source}</th><td className={cellClass}>{format(value)}</td></tr>
          ))}
        </AuditTable>
        <p className={noteClass}>{t([
          `Climate TRACE v6 ກວດພົບສະຖານທີ່ຖິ້ມຂີ້ເຫຍື້ອ ${triangulation.n_dumpsite_assets} ແຫ່ງໃນລາວ. ຂໍ້ມູນໂຄງການ KM32 #${asset.id} ຄອບຄຸມບາງສ່ວນ.`,
          `Climate TRACE v6 lists ${triangulation.n_dumpsite_assets} dumpsite assets in Lao PDR. KM32 asset #${asset.id} has partial coverage.`,
          `Climate TRACE v6 ระบุสถานที่ทิ้งขยะ ${triangulation.n_dumpsite_assets} แห่งใน สปป.ลาว ข้อมูลสินทรัพย์ KM32 #${asset.id} ครอบคลุมเพียงบางส่วน`,
        ])} <span lang="en">{asset.coverage_note}.</span></p>
        <p className={noteClass}>KM32 #{asset.id} · {format(asset.emissions_co2e_100yr_t_yr)} t CO₂e/yr</p>
      </section>
      <section className={panelClass} aria-label={validationTitle}>
        <h3 className={headingClass}>{validationTitle}</h3>
        <p className={noteClass}><span lang="en">{validation.sector_boundary}</span> · EDGAR {validation.gwp_profile}</p>
        <AuditTable label={validationTitle} columns={[
          t(['ຊຸດຂໍ້ມູນ', 'Subset', 'ชุดข้อมูล']), 'n', 'Pearson r (log1p)', 'R² (log1p)', 'MedAPE', t(['ຄ່າກາງ ໂມເດລ / EDGAR', 'Median model / EDGAR', 'มัธยฐานโมเดล / EDGAR']),
        ]}>
          {subsets.map(([subset, role, scores]) => (
            <tr key={subset}>
              <th scope="row" className={rowHeadingClass}>
                {subset} {scores.n_countries}
                <span className="block font-normal text-slate-600 dark:text-slate-300">{role}</span>
              </th>
              <td className={cellClass}>{scores.n_countries}</td>
              <td className={cellClass}>{format(scores.zero_fit_pearson_r_log1p)}</td>
              <td className={cellClass}>{format(scores.zero_fit_r2_log1p)}</td>
              <td className={cellClass}>{formatPercent(scores.zero_fit_median_ape_pct)}</td>
              <td className={cellClass}>{format(scores.zero_fit_median_pred_over_actual_ratio)}×</td>
            </tr>
          ))}
        </AuditTable>
        <p className={noteClass}>{t([
          'Prov ໃຊ້ປະເທດທີ່ລາຍງານອົງປະກອບຂີ້ເຫຍື້ອຄົບ 3 ກຸ່ມຂອງ World Bank. QC-Clean ຕັດແຖວທີ່ມີທຸງກວດສອບຄ່າເປົ້າໝາຍ EDGAR ພາຍຫຼັງ.',
          'Prov requires observed data for all three World Bank waste-composition groups. QC-Clean excludes rows flagged by the post-hoc EDGAR target audit.',
          'Prov ใช้ประเทศที่มีข้อมูลสังเกตองค์ประกอบขยะครบทั้งสามกลุ่มของธนาคารโลก ส่วน QC-Clean ตัดแถวที่ถูกระบุในการตรวจข้อมูลเป้าหมาย EDGAR ภายหลัง',
        ])}</p>
        <div className="rounded-md bg-slate-50 p-3 dark:bg-slate-800">
          <h4 className="mb-1 text-xs font-semibold text-slate-900 dark:text-slate-100">{t(['ຂອບເຂດການກວດສອບ', 'Validation scope', 'ขอบเขตการตรวจสอบ'])}</h4>
          <p className={noteClass}>{t([
            'ຕົວເລກຂີ້ເຫຍື້ອເຂົ້າ KM32 ກວດສອບສະເພາະການຈັດສັນມວນຂີ້ເຫຍື້ອ. ການປະເມີນ CH₄ ໃຊ້ IPCC 2019 Tier-2 ແລະ PM₂.₅ ໃຊ້ຄ່າປັດໄຈການປ່ອຍຂອງ Wiedinmyer ພ້ອມຊ່ວງຄວາມບໍ່ແນ່ນອນ.',
            'KM32 intake figures validate mass routing only. CH₄ estimates use IPCC 2019 Tier-2, and PM₂.₅ estimates use Wiedinmyer emission factors. Both rely on modeled uncertainty bands.',
            'ยอดขยะเข้า KM32 ใช้ตรวจสอบเฉพาะการจัดสรรมวลขยะ การประมาณ CH₄ ใช้ IPCC 2019 Tier-2 และ PM₂.₅ ใช้ปัจจัยการปล่อยของ Wiedinmyer โดยทั้งสองค่ามีช่วงความไม่แน่นอนจากแบบจำลอง',
          ])}</p>
        </div>
      </section>
    </div>
  );
}
