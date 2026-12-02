import { useMemo } from "react";
import type { EChartsCoreOption } from "echarts/core";
import type { Country126Row } from "../../engine/v2/types.ts";
import { EChartBox } from "./EChartBox.tsx";

export type SubsetMode = "all126" | "prov115" | "qc119";

interface GlobalScatter126ChartProps {
  countries: Country126Row[];
  subsetMode: SubsetMode;
  selectedIso3: string;
  onSelectCountry: (iso3: string) => void;
}

export function GlobalScatter126Chart({
  countries,
  subsetMode,
  selectedIso3,
  onSelectCountry,
}: GlobalScatter126ChartProps) {
  const option = useMemo<EChartsCoreOption>(() => {
    const filtered = countries.filter((c) => {
      if (subsetMode === "prov115") return c.has_observed_comp;
      if (subsetMode === "qc119") return !c.qc_flagged;
      return true;
    });

    const normalPts: Array<{ value: [number, number]; raw: Country126Row }> = [];
    const flaggedPts: Array<{ value: [number, number]; raw: Country126Row }> = [];
    let laoPt: { value: [number, number]; raw: Country126Row } | null = null;

    let maxLog = 6;
    for (const c of filtered) {
      const lx = Number(Math.log1p(c.actual).toFixed(3));
      const ly = Number(Math.log1p(c.predicted).toFixed(3));
      maxLog = Math.max(maxLog, lx, ly);
      const item = { value: [lx, ly] as [number, number], raw: c };
      if (c.iso3 === selectedIso3 || c.iso3 === "LAO") {
        if (c.iso3 === selectedIso3) laoPt = item;
      }
      if (c.qc_flagged) flaggedPts.push(item);
      else normalPts.push(item);
    }

    return {
      tooltip: {
        trigger: "item",
        formatter: (params: { data?: { raw?: Country126Row } }) => {
          const r = params?.data?.raw;
          if (!r) return "";
          return `
            <div style="font-family:var(--font-mono);font-size:11px">
              <strong>${r.iso3}</strong> (${r.income_id} · ${r.ipcc_zone})<br/>
              Actual EDGAR: ${r.actual.toFixed(2)} t/km²/yr<br/>
              Pred v2.1.0: ${r.predicted.toFixed(2)} t/km²/yr<br/>
              Ratio: <strong>${r.ratio.toFixed(3)}x</strong> (APE ${r.pct_error.toFixed(1)}%)
              ${r.qc_flagged ? `<br/><span style="color:#DC2626">QC Flag: ${r.qc_flags.join(", ")}</span>` : ""}
            </div>`;
        },
      },
      legend: { top: 0, type: "scroll", textStyle: { fontSize: 11, color: "#475569" } },
      grid: { left: 54, right: 20, top: 58, bottom: 42 },
      xAxis: {
        type: "value",
        name: "log1p(Actual EDGAR AR5)",
        nameLocation: "middle",
        nameGap: 26,
        min: 0,
        max: Math.ceil(maxLog),
        axisLabel: { fontSize: 11, color: "#475569" },
        splitLine: { lineStyle: { color: "#F1F5F9" } },
      },
      yAxis: {
        type: "value",
        name: "log1p(Pred Physics)",
        nameGap: 12,
        nameTextStyle: { fontSize: 11, color: "#475569", align: "left" },
        min: 0,
        max: Math.ceil(maxLog),
        axisLabel: { fontSize: 11, color: "#475569" },
        splitLine: { lineStyle: { color: "#F1F5F9" } },
      },
      series: [
        {
          name: "1:1 Perfect Identity",
          type: "line",
          data: [
            [0, 0],
            [Math.ceil(maxLog), Math.ceil(maxLog)],
          ],
          lineStyle: { color: "#64748B", type: "dashed", width: 1.5 },
          symbol: "none",
          silent: true,
        },
        {
          name: "Countries",
          type: "scatter",
          symbolSize: 8,
          itemStyle: { color: "#3B82F6", opacity: 0.78 },
          data: normalPts,
        },
        {
          name: "QC Flagged (Audit)",
          type: "scatter",
          symbol: "diamond",
          symbolSize: 10,
          itemStyle: { color: "#DC2626" },
          data: flaggedPts,
        },
        ...(laoPt
          ? [
              {
                name: `Highlight (${selectedIso3})`,
                type: "scatter",
                symbol: "pin",
                symbolSize: 22,
                itemStyle: { color: "#059669" },
                label: {
                  show: true,
                  position: "top",
                  formatter: selectedIso3,
                  color: "#059669",
                  fontWeight: "bold",
                  fontSize: 11,
                },
                data: [laoPt],
              },
            ]
          : []),
      ],
    };
  }, [countries, subsetMode, selectedIso3]);

  return (
    <EChartBox
      option={option}
      height={340}
      onPointClick={(params) => {
        const p = params as { data?: { raw?: Country126Row } };
        if (p?.data?.raw?.iso3) onSelectCountry(p.data.raw.iso3);
      }}
    />
  );
}
