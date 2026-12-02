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
    grid: { left: 8, right: 16, top: markers && markers.length > 1 ? 58 : 48, bottom: 62, containLabel: true },
    legend: { type: "scroll", bottom: 4 },
    tooltip: { trigger: "axis", confine: true },
    xAxis: { type: "category", name: year, nameLocation: "middle", nameGap: 25,
      data: series[0]?.trajectory.map((point) => point.year) },
    yAxis: { type: "value", name: unit, splitLine: { lineStyle: { color: "#e8eef4", type: "dashed" } } },
    series: series.map(({ label, trajectory }, index) => ({
      type: "line", name: label, symbol: "none",
      lineStyle: { width: 2.2, type: index === 0 ? "dashed" : "solid" },
      ...(index === 1 ? { areaStyle: { color: "rgba(20, 125, 100, 0.08)" } } : {}),
      data: trajectory.map((point) => point[field]),
      ...(index === 0 && markers?.length ? {
        markLine: {
          symbol: ["none", "none"],
          silent: true,
          data: markers.map((marker, idx) => ({
            xAxis: String(marker.year),
            name: marker.label,
            lineStyle: { color: marker.color ?? "#ad6a17", type: "dotted", width: 1.5 },
            label: {
              formatter: "{b}",
              position: "end",
              distance: idx % 2 === 1 ? 22 : 4,
              rotate: 0,
              fontSize: 11,
              fontWeight: 600,
              color: marker.color ?? "#ad6a17",
              backgroundColor: "rgba(255, 255, 255, 0.92)",
              padding: [2, 5],
              borderRadius: 4,
            },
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
