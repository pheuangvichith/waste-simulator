import { lazy, Suspense, useMemo } from "react";
import type { TrajectoryPoint } from "../engine/v2/types.ts";
const EChartBox = lazy(() => import("../components/charts/EChartBox.tsx").then((module) => ({ default: module.EChartBox })));

export interface Series {
  label: string;
  trajectory: TrajectoryPoint[];
}

export interface Marker {
  year: number;
  label: string;
  color?: string;
}

const colors = ["#5c6877", "#147d64", "#ad6a17", "#344da3"];

export default function Chart({ series, field, unit, year, markers }: {
  series: Series[];
  field: keyof TrajectoryPoint;
  unit: string;
  year: string;
  markers?: Marker[];
}) {
  const option = useMemo(() => ({
    animation: false,
    color: colors,
    grid: { left: 8, right: 16, top: 40, bottom: 62, containLabel: true },
    legend: { type: "scroll", bottom: 4 },
    tooltip: { trigger: "axis", confine: true },
    xAxis: { type: "category", name: year, nameLocation: "middle", nameGap: 25,
      data: series[0]?.trajectory.map((point) => point.year) },
    yAxis: { type: "value", name: unit },
    series: series.map(({ label, trajectory }, index) => ({
      type: "line", name: label, symbol: "none",
      lineStyle: { width: 2.2, type: index === 0 ? "dashed" : "solid" },
      data: trajectory.map((point) => point[field]),
      ...(index === 0 && markers?.length ? {
        markLine: {
          symbol: ["none", "none"],
          silent: true,
          label: { formatter: "{b}", position: "insideEndTop", fontSize: 11, fontWeight: 600 },
          data: markers.map((marker) => ({
            xAxis: String(marker.year),
            name: marker.label,
            lineStyle: { color: marker.color ?? "#ad6a17", type: "dotted", width: 1.5 },
            label: { color: marker.color ?? "#ad6a17" },
          })),
        },
      } : {}),
    })),
  }), [series, field, unit, year, markers]);
  return <>
    <Suspense fallback={<div aria-hidden="true" style={{ height: 310 }} />}><EChartBox option={option} height={310} /></Suspense>
    <details><summary>{unit} · {year}</summary><div className="scroll-table"><table>
      <thead><tr><th>{year}</th>{series.map(({ label }) => <th key={label}>{label}</th>)}</tr></thead>
      <tbody>{series[0]?.trajectory.map((point, index) => <tr key={point.year}>
        <th scope="row">{point.year}</th>
        {series.map(({ label, trajectory }) => {
          const value = trajectory[index]?.[field];
          return <td key={label}>{typeof value === "number" ? value.toFixed(3) : value}</td>;
        })}
      </tr>)}</tbody>
    </table></div></details>
  </>;
}
