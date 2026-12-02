import { useMemo } from "react";
import type { EChartsCoreOption } from "echarts/core";
import type { SimulationOutput } from "../../engine/v2/types.ts";
import { EChartBox } from "./EChartBox.tsx";

interface MassBalanceChartProps {
  sim: SimulationOutput;
}

export function MassBalanceChart({ sim }: MassBalanceChartProps) {
  const option = useMemo<EChartsCoreOption>(() => {
    const yr0 = sim.trajectory[0];
    const yr15 = sim.trajectory[sim.trajectory.length - 1];

    const cats = [
      "Recycled",
      "Compost + AD",
      "Animal Feed",
      "WTE Incin.",
      "LF Legacy",
      "LF Sanitary",
      "Open Burn",
      "Open Dump",
      "Aerobic Scat.",
    ];

    const toPct = (val: number, total: number) =>
      Number(((val / Math.max(total, 1e-6)) * 100.0).toFixed(2));

    const vals0 = [
      toPct(yr0.recycled_tons_yr, yr0.msw_generated_tons_yr),
      toPct(yr0.compost_ad_tons_yr, yr0.msw_generated_tons_yr),
      toPct(yr0.animal_feed_tons_yr, yr0.msw_generated_tons_yr),
      toPct(yr0.wte_tons_yr, yr0.msw_generated_tons_yr),
      toPct(yr0.landfilled_legacy_tons_yr, yr0.msw_generated_tons_yr),
      toPct(yr0.landfilled_sanitary_tons_yr, yr0.msw_generated_tons_yr),
      toPct(yr0.open_burned_tons_yr, yr0.msw_generated_tons_yr),
      toPct(yr0.open_dumped_tons_yr, yr0.msw_generated_tons_yr),
      toPct(yr0.aerobic_scattered_tons_yr, yr0.msw_generated_tons_yr),
    ];

    const vals15 = [
      toPct(yr15.recycled_tons_yr, yr15.msw_generated_tons_yr),
      toPct(yr15.compost_ad_tons_yr, yr15.msw_generated_tons_yr),
      toPct(yr15.animal_feed_tons_yr, yr15.msw_generated_tons_yr),
      toPct(yr15.wte_tons_yr, yr15.msw_generated_tons_yr),
      toPct(yr15.landfilled_legacy_tons_yr, yr15.msw_generated_tons_yr),
      toPct(yr15.landfilled_sanitary_tons_yr, yr15.msw_generated_tons_yr),
      toPct(yr15.open_burned_tons_yr, yr15.msw_generated_tons_yr),
      toPct(yr15.open_dumped_tons_yr, yr15.msw_generated_tons_yr),
      toPct(yr15.aerobic_scattered_tons_yr, yr15.msw_generated_tons_yr),
    ];

    return {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      legend: { top: 0, textStyle: { fontSize: 11, color: "#475569" } },
      grid: { left: 94, right: 20, top: 32, bottom: 26 },
      xAxis: {
        type: "value",
        name: "% MSW",
        nameTextStyle: { fontSize: 11, color: "#475569" },
        axisLabel: { fontSize: 11, color: "#475569" },
        splitLine: { lineStyle: { color: "#F1F5F9" } },
      },
      yAxis: {
        type: "category",
        data: cats,
        axisLabel: { fontSize: 11, color: "#0F172A" },
      },
      series: [
        {
          name: "Year 0 Baseline",
          type: "bar",
          data: vals0,
          itemStyle: { color: "#94A3B8" },
        },
        {
          name: `Year ${yr15.year} Policy`,
          type: "bar",
          data: vals15,
          itemStyle: { color: "#1E40AF" },
        },
      ],
    };
  }, [sim]);

  return <EChartBox option={option} height={270} />;
}
