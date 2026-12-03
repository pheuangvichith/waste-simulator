import { lazy, Suspense, useCallback, useMemo, useState } from "react";
import { Download } from "lucide-react";
import type { CustomSeriesOption, LineSeriesOption } from "echarts/charts";
import type { ECharts } from "echarts/core";
import type { TrajectoryPoint } from "../engine/v2/types.ts";
import type { Lang } from "../i18n/translations.ts";
import { localize } from "./copy.ts";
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

const colors = ["#5c6877", "#147d64", "#344da3", "#884477"];
const worseColor = "#b42318";
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const decimal = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });
const endValuePrecision = 0.005;

function endValue(value: number) {
  const normalized = Math.abs(value) < endValuePrecision ? 0 : value;
  return Math.abs(normalized) >= 1_000 ? compact.format(normalized).replace("K", "k") : decimal.format(normalized);
}

function comparisonGap(baseline: (number | null)[], policy: (number | null)[]): CustomSeriesOption {
  const data = baseline.map((value, index): [number, number | null, number | null] => [index, value, policy[index] ?? null]);
  return {
    type: "custom",
    name: "",
    silent: true,
    tooltip: { show: false },
    legendHoverLink: false,
    z: 1,
    encode: { x: 0, y: [1, 2], tooltip: [] },
    data,
    renderItem(params, api) {
      const [index, b0, p0] = data[params.dataIndex];
      const next = data[params.dataIndex + 1];
      if (!next || b0 === null || p0 === null) return;
      const [nextIndex, b1, p1] = next;
      if (b1 === null || p1 === null) return;
      const visible = api.currentSeriesIndices();
      if (!visible.includes(0) || !visible.includes(1)) return;

      const start = p0 - b0;
      const end = p1 - b1;
      if (start === 0 && end === 0) return;
      const startBaseline = api.coord([index, b0]);
      const startPolicy = api.coord([index, p0]);
      const endBaseline = api.coord([nextIndex, b1]);
      const endPolicy = api.coord([nextIndex, p1]);
      const polygon = (points: number[][], gap: number) => ({
        type: "polygon" as const,
        shape: { points },
        style: { fill: gap > 0 ? "rgba(180, 35, 24, 0.14)" : "rgba(20, 125, 100, 0.16)" },
      });
      let children;
      if (start * end < 0) {
        // Fractional category indices round to a tick, so interpolate in pixel space.
        const fraction = start / (start - end);
        const crossing = startBaseline.map((pixel, axis) => pixel + fraction * (endBaseline[axis] - pixel));
        children = [
          polygon([startBaseline, startPolicy, crossing], start),
          polygon([crossing, endPolicy, endBaseline], end),
        ];
      } else {
        children = [polygon([startBaseline, startPolicy, endPolicy, endBaseline], start || end)];
      }
      const { x, y, width, height } = params.coordSys as { type: string; x: number; y: number; width: number; height: number };
      return { type: "group", clipPath: { type: "rect", shape: { x, y, width, height } }, children };
    },
  };
}

export default function Chart({ series, field, unit, year, lang, markers }: {
  series: Series[];
  field: keyof TrajectoryPoint;
  unit: string;
  year: string;
  lang: Lang;
  markers?: Marker[];
}) {
  const [narrow, setNarrow] = useState(false);
  const [chart, setChart] = useState<ECharts | null>(null);
  const onResize = useCallback((width: number) => setNarrow(width < 420), []);
  const t = localize(lang);
  const pngLabel = t(["ດາວໂຫຼດກຣາຟເປັນ PNG", "Download chart as PNG", "ดาวน์โหลดกราฟเป็น PNG"]);
  const { option, endpoints, endpointYear } = useMemo(() => {
    const paired = series.length === 2;
    const values = series.map(({ trajectory }) => trajectory.map((point) => point[field]));
    const numeric = (i: number) => values[i].map((value) => typeof value === "number" ? value : null);
    const baseline = paired ? numeric(0) : [];
    const policy = paired ? numeric(1) : [];
    const total = (points: (number | null)[]) => points.reduce<number>((sum, value) => sum + (value ?? 0), 0);
    const baseTotal = total(baseline);
    const totalGap = total(policy) - baseTotal;
    const baseEnd = baseline.at(-1);
    const policyEnd = policy.at(-1);
    const endGap = baseEnd != null && policyEnd != null ? policyEnd - baseEnd : 0;
    const worse = totalGap === 0 ? endGap > Math.abs(baseEnd ?? 0) * 0.005 : totalGap > Math.abs(baseTotal) * 0.005;
    const delta = baseEnd != null && policyEnd != null ? `Δ ${endGap >= endValuePrecision ? "+" : ""}${endValue(endGap)}` : null;
    const endpointYear = series[0]?.trajectory.at(-1)?.year;
    const endpoints = [baseEnd, policyEnd].map((end, index) => end == null ? null : {
      value: endValue(end), delta: index === 1 ? delta : null, label: series[index].label,
      color: index === 1 && worse ? worseColor : colors[index],
    });
    const lines = series.map(({ label }, index): LineSeriesOption => {
      const color = index === 1 && worse ? worseColor : colors[index];
      return {
        type: "line", name: label, symbol: "none",
        lineStyle: { width: 2.2, type: index === 0 ? "dashed" : "solid", color },
        itemStyle: { color },
        ...(!paired && index === 1 ? { areaStyle: { color: "rgba(20, 125, 100, 0.08)" } } : {}),
        ...(paired && !narrow && endpoints[index] ? {
          endLabel: {
            show: true,
            distance: 8,
            color,
            fontFamily: "JetBrains Mono, monospace",
            fontSize: 11,
            fontWeight: 600,
            padding: [2, 4],
            borderRadius: 3,
            backgroundColor: "rgba(255, 255, 255, 0.94)",
            formatter: [endpoints[index].value, endpoints[index].delta].filter(Boolean).join("\n"),
          },
          labelLayout: { moveOverlap: "shiftY" },
        } : {}),
        data: values[index],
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
                color: "#33485e",
                backgroundColor: "rgba(255, 255, 255, 0.92)",
                padding: [2, 5],
                borderRadius: 4,
              },
            })),
          },
        } : {}),
      };
    });
    const option = {
      animation: false,
      color: colors,
      grid: { left: 8, right: paired && !narrow ? 88 : 16, top: markers && markers.length > 1 ? 58 : 48, bottom: 62, containLabel: true },
      legend: { type: "scroll", bottom: 4, data: series.map(({ label }) => label) },
      tooltip: { trigger: "axis", confine: true },
      xAxis: { type: "category", name: year, nameLocation: "middle", nameGap: 25,
        data: series[0]?.trajectory.map((point) => point.year) },
      yAxis: { type: "value", name: unit, splitLine: { lineStyle: { color: "#e8eef4", type: "dashed" } } },
      series: paired ? [...lines, comparisonGap(baseline, policy)] : lines,
    };
    return { option, endpoints, endpointYear };
  }, [series, field, unit, year, markers, narrow]);

  function downloadPng() {
    if (!chart) return;
    const link = document.createElement("a");
    link.download = `${field}.png`;
    link.href = chart.getDataURL({ type: "png", pixelRatio: 2, backgroundColor: "#ffffff" });
    link.click();
  }

  return <>
    <Suspense fallback={<div aria-hidden="true" style={{ height: 310 }} />}>
      <EChartBox option={option} height={310} onReady={setChart} onResize={onResize} />
    </Suspense>
    {narrow && endpoints.some(Boolean) && <div className="chart-caption">
      <strong>{t([`ປີ ${endpointYear}`, `Year ${endpointYear}`, `ปี ${endpointYear}`])} · {unit}</strong>
      <dl>{endpoints.map((end) => end && <div key={end.label}>
        <dt>{end.label}</dt>
        <dd style={{ color: end.color }}>{end.value}{end.delta && <small>{end.delta}</small>}</dd>
      </div>)}</dl>
    </div>}
    <div className="chart-actions">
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
      <button type="button" className="chart-download" title={pngLabel} aria-label={pngLabel} disabled={!chart} onClick={downloadPng}>
        <Download size={14} aria-hidden="true" /> PNG
      </button>
    </div>
  </>;
}
