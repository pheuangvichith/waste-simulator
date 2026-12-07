import type { WorkspaceLang } from '../../i18n/workspaceCopy';

interface BoundaryCaptionProps {
  label: string;
  text: string;
  tone?: 'neutral' | 'reference';
  className?: string;
}

const DEFAULT_PREFIX: Record<WorkspaceLang, string> = {
  lo: 'ຂອບເຂດ',
  en: 'Scope',
  th: 'ขอบเขต',
};

export function getBoundaryPrefix(
  lang: WorkspaceLang,
  kind: 'scope' | 'facility' | 'reference' = 'scope',
): string {
  if (kind === 'facility') {
    return lang === 'lo' ? 'ສະຖານທີ່' : lang === 'th' ? 'บ่อ/สถานี' : 'Facility';
  }
  if (kind === 'reference') {
    return lang === 'lo' ? 'ຊຸດຂໍ້ມູນ' : lang === 'th' ? 'ชุดข้อมูล' : 'Dataset';
  }
  return DEFAULT_PREFIX[lang];
}

export function BoundaryCaption({
  label,
  text,
  tone = 'neutral',
  className = '',
}: BoundaryCaptionProps) {
  return (
    <p
      className={`text-[11px] leading-snug ${
        tone === 'reference'
          ? 'rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-slate-600'
          : 'text-slate-600'
      } ${className}`}
    >
      <span className="font-semibold text-slate-700">{label}:</span>{' '}
      <span>{text}</span>
    </p>
  );
}
