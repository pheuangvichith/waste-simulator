import { useMemo } from "react";
import type { EChartsCoreOption } from "echarts/core";
import type { PrccRow, TornadoRow } from "../../engine/v2/types.ts";
import { EChartBox } from "./EChartBox.tsx";

interface TornadoPrccChartProps {
  mode: "tornado" | "prcc";
  targetMetric: "ghg" | "pm25";
  tornadoRows: TornadoRow[];
  prccRows: PrccRow[];
}

export function TornadoPrccChart({
  mode,
  targetMetric,
  tornadoRows,
  prccRows,
}: TornadoPrccChartProps) {
  const option = useMemo<EChartsCoreOption>(() => {
    if (mode === "tornado") {
      const sorted = [...tornadoRows].slice(0, 8).reverse();
      return {
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
        grid: { left: 145, right: 24, top: 24, bottom: 26 },
        xAxis: {
          type: "value",
          name: targetMetric === "ghg" ? "Abs Swing (t CO₂e/km²/yr)" : "Abs Swing (µg/m³)",
          nameLocation: "middle",
          nameGap: 20,
          axisLabel: { fontSize: 11, color: "#475569" },
          splitLine: { lineStyle: { color: "#F1F5F9" } },
        },
        yAxis: {
          type: "category",
          data: sorted.map((r) => r.parameter),
          axisLabel: { fontSize: 11, color: "#0F172A" },
        },
        series: [
          {
            name: "OAT Abs Swing",
            type: "bar",
            data: sorted.map((r) => Number(r.abs_swing.toFixed(3))),
            itemStyle: { color: targetMetric === "ghg" ? "#1E40AF" : "#D97706" },
          },
        ],
      };
    }

    const sortedPrcc = [...prccRows].reverse();
    return {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      grid: { left: 145, right: 24, top: 24, bottom: 26 },
      xAxis: {
        type: "value",
        min: -1,
        max: 1,
        axisLabel: { fontSize: 11, color: "#475569" },
        splitLine: { lineStyle: { color: "#F1F5F9" } },
      },
      yAxis: {
        type: "category",
        data: sortedPrcc.map((r) => r.driver),
        axisLabel: { fontSize: 11, color: "#0F172A" },
      },
      series: [
        {
          name: "PRCC",
          type: "bar",
          data: sortedPrcc.map((r) => ({
            value: Number(r.prcc.toFixed(3)),
            itemStyle: { color: r.prcc >= 0 ? "#1E40AF" : "#059669" },
          })),
        },
      ],
    };
  }, [mode, targetMetric, tornadoRows, prccRows]);

  return <EChartBox option={option} height={290} />;
}
