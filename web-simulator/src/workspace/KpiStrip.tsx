import type { ReactNode } from "react";
import { ChartNoAxesCombined, Cloud, Layers3 } from "lucide-react";

type Kpi = {
  id: "ghg" | "overflow" | "pm25";
  label: string;
  value: string;
  unit: string;
  tone?: "good" | "bad" | "neutral";
  badge?: string | null;
  details?: ReactNode;
};

const icons = { ghg: ChartNoAxesCombined, overflow: Layers3, pm25: Cloud };

export default function KpiStrip({ metrics, label, displayKey }: {
  metrics: Kpi[];
  label: string;
  displayKey?: string;
}) {
  return <dl className="kpi-strip" aria-label={label}>
    {metrics.map(({ id, label, value, unit, tone = "neutral", badge, details }) => {
      const Icon = icons[id];
      return <div className="kpi-card" key={id}>
        <dt><Icon size={15} aria-hidden="true" />{label}</dt>
        <dd className={`kpi-value delta-${tone}`} key={displayKey}>
          <span>{value} <small>{unit}</small></span>
          {badge && <span className={`delta-pill ${tone}`}>{badge}</span>}
        </dd>
        {details && <dd className="kpi-details">{details}</dd>}
      </div>;
    })}
  </dl>;
}
