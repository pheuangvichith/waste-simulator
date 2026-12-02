import { useMemo } from "react";
import type { EChartsCoreOption } from "echarts/core";
import type { SimulationOutput } from "../../engine/v2/types.ts";
import { EChartBox } from "./EChartBox.tsx";

interface GhgTrajectoryChartProps {
  sim: SimulationOutput;
  bauBaseline: SimulationOutput;
  p05Band?: number[];
  p95Band?: number[];
}

export function GhgTrajectoryChart({
  sim,
  bauBaseline,
  p05Band,
  p95Band,
}: GhgTrajectoryChartProps) {
  const option = useMemo<EChartsCoreOption>(() => {
    const years = sim.trajectory.map((pt) => `Yr ${pt.year}`);
    const areaKm2 = sim.city.area_km2;

    const legacyDens = sim.trajectory.map((pt) =>
      Number((pt.ghg_4a_landfill_legacy_t_co2e / areaKm2).toFixed(2)),
    );
    const sanitaryDens = sim.trajectory.map((pt) =>
      Number((pt.ghg_4a_landfill_sanitary_t_co2e / areaKm2).toFixed(2)),
    );
    const dumpDens = sim.trajectory.map((pt) =>
      Number((pt.ghg_4a_open_dump_t_co2e / areaKm2).toFixed(2)),
    );
    const bioThermalDens = sim.trajectory.map((pt) =>
      Number(((pt.ghg_4b_bio_t_co2e + pt.ghg_4c_thermal_t_co2e) / areaKm2).toFixed(2)),
    );
    const totalDens = sim.trajectory.map((pt) => pt.ghg_density_t_km2_yr);
    const bauDens = bauBaseline.trajectory.map((pt) => pt.ghg_density_t_km2_yr);

    const series: unknown[] = [
      {
        name: "Legacy Landfill (4.A)",
        type: "line",
        stack: "total",
        areaStyle: { opacity: 0.72 },
        itemStyle: { color: "#1E40AF" },
        symbol: "none",
        data: legacyDens,
      },
      {
        name: "Sanitary Cell (4.A)",
        type: "line",
        stack: "total",
        areaStyle: { opacity: 0.72 },
        itemStyle: { color: "#3B82F6" },
        symbol: "none",
        data: sanitaryDens,
      },
      {
        name: "Open Dump (4.A)",
        type: "line",
        stack: "total",
        areaStyle: { opacity: 0.65 },
        itemStyle: { color: "#D97706" },
        symbol: "none",
        data: dumpDens,
      },
      {
        name: "Bio (4.B) + Thermal (4.C)",
        type: "line",
        stack: "total",
        areaStyle: { opacity: 0.65 },
        itemStyle: { color: "#059669" },
        symbol: "none",
        data: bioThermalDens,
      },
      {
        name: "Active Total GHG Density",
        type: "line",
        smooth: false,
        lineStyle: { width: 2.5, color: "#0F172A" },
        itemStyle: { color: "#0F172A" },
        symbolSize: 5,
        data: totalDens,
        markLine:
          sim.first_overflow_year !== null
            ? {
                symbol: "none",
                label: {
                  formatter: `KM32 Overflow (Yr ${sim.first_overflow_year})`,
                  color: "#DC2626",
                  fontWeight: "bold",
                },
                lineStyle: { color: "#DC2626", type: "dashed", width: 1.5 },
                data: [{ xAxis: `Yr ${sim.first_overflow_year}` }],
              }
            : undefined,
      },
      {
        name: "BAU Reference",
        type: "line",
        lineStyle: { width: 2, type: "dashed", color: "#DC2626" },
        itemStyle: { color: "#DC2626" },
        symbol: "none",
        data: bauDens,
      },
    ];

    if (p05Band && p95Band && p05Band.length === years.length) {
      series.push(
        {
          name: "MC P05",
          type: "line",
          stack: "mc-band",
          lineStyle: { opacity: 0 },
          symbol: "none",
          data: p05Band,
          silent: true,
        },
        {
          name: "MC P05–P95 Band",
          type: "line",
          stack: "mc-band",
          lineStyle: { opacity: 0 },
          areaStyle: { color: "rgba(30, 64, 175, 0.14)" },
          symbol: "none",
          data: p95Band.map((hi, i) => Number(Math.max(hi - p05Band[i], 0).toFixed(3))),
          silent: true,
        },
      );
    }

    return {
      tooltip: { trigger: "axis" },
      legend: { top: 0, type: "scroll", textStyle: { fontSize: 11, color: "#475569" } },
      grid: { left: 56, right: 18, top: 56, bottom: 28 },
      xAxis: { type: "category", data: years, axisLabel: { fontSize: 11, color: "#475569" } },
      yAxis: {
        type: "value",
        name: "t CO₂e/km²/yr",
        nameGap: 12,
        nameTextStyle: { fontSize: 11, color: "#475569", align: "left" },
        axisLabel: { fontSize: 11, color: "#475569" },
        splitLine: { lineStyle: { color: "#F1F5F9" } },
      },
      series,
    };
  }, [sim, bauBaseline, p05Band, p95Band]);

  return <EChartBox option={option} height={310} />;
}
