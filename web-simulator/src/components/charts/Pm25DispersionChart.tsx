import { useMemo } from "react";
import type { EChartsCoreOption } from "echarts/core";
import { computeDrySeasonPeakBoxPm25 } from "../../engine/v2/climate.ts";
import { roundDigits } from "../../engine/v2/config.ts";
import type { SimulationOutput } from "../../engine/v2/types.ts";
import { EChartBox } from "./EChartBox.tsx";

interface Pm25DispersionChartProps {
  sim: SimulationOutput;
}

export function Pm25DispersionChart({ sim }: Pm25DispersionChartProps) {
  const option = useMemo<EChartsCoreOption>(() => {
    const years = sim.trajectory.map((pt) => `Yr ${pt.year}`);
    const annBox = sim.trajectory.map((pt) => pt.pm25_box_delta_c_ug_m3);
    const dryBox = sim.trajectory.map((pt) => pt.pm25_box_dry_peak_delta_c_ug_m3);

    // WTE loading cancels out in (base - low) and (high - base), leaving purely open-burn EF delta.
    const openBurnDeltaC = (deltaOpenBurnLoadingKm2: number) =>
      computeDrySeasonPeakBoxPm25(
        Math.max(deltaOpenBurnLoadingKm2, 0.0),
        sim.city.area_km2,
        sim.city.climate,
        0.0,
      ).delta_c_ug_m3;

    const dryLow = sim.trajectory.map((pt) => {
      const minusDelta = openBurnDeltaC(
        pt.pm25_loading_kg_km2_yr - pt.pm25_loading_ef_low_kg_km2_yr,
      );
      return roundDigits(Math.max(pt.pm25_box_dry_peak_delta_c_ug_m3 - minusDelta, 0.0), 4);
    });
    const dryHigh = sim.trajectory.map((pt) => {
      const plusDelta = openBurnDeltaC(
        pt.pm25_loading_ef_high_kg_km2_yr - pt.pm25_loading_kg_km2_yr,
      );
      return roundDigits(pt.pm25_box_dry_peak_delta_c_ug_m3 + plusDelta, 4);
    });

    return {
      tooltip: { trigger: "axis" },
      legend: { top: 0, type: "scroll", textStyle: { fontSize: 11, color: "#475569" } },
      grid: { left: 50, right: 16, top: 56, bottom: 28 },
      xAxis: { type: "category", data: years, axisLabel: { fontSize: 11, color: "#475569" } },
      yAxis: {
        type: "value",
        name: "Box ΔC (µg/m³)",
        nameGap: 12,
        nameTextStyle: { fontSize: 11, color: "#475569", align: "left" },
        axisLabel: { fontSize: 11, color: "#475569" },
        splitLine: { lineStyle: { color: "#F1F5F9" } },
      },
      series: [
        {
          name: "EF Low (7.0 kg/t)",
          type: "line",
          stack: "ef-band",
          lineStyle: { opacity: 0 },
          symbol: "none",
          data: dryLow,
          silent: true,
        },
        {
          name: "EF Range [7–25 kg/t]",
          type: "line",
          stack: "ef-band",
          lineStyle: { opacity: 0 },
          areaStyle: { color: "rgba(217, 119, 6, 0.16)" },
          symbol: "none",
          data: dryHigh.map((hi, i) => Number(Math.max(hi - dryLow[i], 0).toFixed(4))),
          silent: true,
        },
        {
          name: "Dry-Season Peak ΔC (Base 9.8)",
          type: "line",
          lineStyle: { width: 2.5, color: "#D97706" },
          itemStyle: { color: "#D97706" },
          data: dryBox,
        },
        {
          name: "Annual Mean Box ΔC",
          type: "line",
          lineStyle: { width: 2, type: "dashed", color: "#1E40AF" },
          itemStyle: { color: "#1E40AF" },
          data: annBox,
        },
      ],
    };
  }, [sim]);

  return <EChartBox option={option} height={270} />;
}
