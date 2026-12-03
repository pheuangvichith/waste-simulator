import { lazy, Suspense, useCallback, useMemo, useState, type ReactNode } from "react";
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
  shortLabel?: string;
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

function overflowMarkers(markers: Marker[], years: number[], narrow: boolean): CustomSeriesOption {
  const visible = markers.filter((marker) => years.includes(marker.year));
  return {
    type: "custom",
    data: visible.map(({ year }) => [years.indexOf(year)]),
    silent: true,
    tooltip: { show: false },
    z: 5,
    renderItem(params, api) {
      const marker = visible[params.dataIndex];
      const plot = params.coordSys as { type: string; x: number; y: number; width: number };
      const [position] = api.coord([api.value(0), 0]);
      const color = marker.color ?? "#ad6a17";
      const inset = narrow ? 23 : 52;
      const x = Math.max(plot.x + inset, Math.min(plot.x + plot.width - inset, position));
      const y = plot.y - 8 - params.dataIndex * 19;
      const text = narrow ? marker.shortLabel ?? marker.label : marker.label;
      return {
        type: "group",
        children: [
          { type: "line", shape: { x1: Math.max(plot.x, position - 10), x2: Math.min(plot.x + plot.width, position + 10), y1: y, y2: y }, style: { stroke: color, lineWidth: 2 } },
          { type: "text", style: { x, y: y - 5, text, fill: color,
            align: "center", verticalAlign: "bottom", font: "600 11px sans-serif" } },
        ],
      };
    },
  };
}

export default function Chart({ series, field, unit, year, lang, markers, heading, controls }: {
  series: Series[];
  field: keyof TrajectoryPoint;
  unit: string;
  year: string;
  lang: Lang;
  markers?: Marker[];
  heading?: ReactNode;
  controls?: ReactNode;
}) {
  const [narrow, setNarrow] = useState(false);
  const [chart, setChart] = useState<ECharts | null>(null);
  const onResize = useCallback((width: number) => setNarrow(width < 420), []);
  const t = localize(lang);
  const valueFormat = new Intl.NumberFormat(lang === "lo" ? "en-US" : lang, { maximumFractionDigits: 3 });
  const pngLabel = t(["ດາວໂຫຼດກຣາຟເປັນ PNG", "Download chart as PNG", "ดาวน์โหลดกราฟเป็น PNG"]);
  const { option, endpoints, endpointYear } = useMemo(() => {
    const paired = series.length === 2;
    const years = series[0]?.trajectory.map((point) => point.year) ?? [];
    const values = series.map(({ trajectory }) => trajectory.map((point) => point[field]));
    const numeric = (i: number) => values[i].map((value) => typeof value === "number" ? value : null);
    const baseline = paired ? numeric(0) : [];
    const policy = paired ? numeric(1) : [];
    const baseEnd = paired ? baseline.at(-1) : numeric(0).at(-1);
    const policyEnd = policy.at(-1);
    const endGap = baseEnd != null && policyEnd != null ? policyEnd - baseEnd : 0;
    const worse = endGap >= endValuePrecision;
    const delta = baseEnd != null && policyEnd != null ? `Δ ${endGap >= endValuePrecision ? "+" : ""}${endValue(endGap)}` : null;
    const endpointYear = series[0]?.trajectory.at(-1)?.year;
    const endpoints = (series.length > 2 ? [] : [baseEnd, policyEnd]).map((end, index) => end == null ? null : {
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
        ...(!narrow && endpoints[index] ? {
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
            formatter: [`${endpoints[index].value} ${unit}`, endpoints[index].delta].filter(Boolean).join("\n"),
          },
          labelLayout: { moveOverlap: "shiftY" },
        } : {}),
        data: values[index],

      };
    });
    const option = {
      animation: false,
      color: colors,
      textStyle: { fontFamily: "Plus Jakarta Sans, Noto Sans Lao, Noto Sans Thai, sans-serif" },
      grid: { left: 8, right: !narrow && endpoints.length ? 120 : 16, top: markers?.length ? 55 + (markers.length - 1) * 19 : 40, bottom: 62, containLabel: true },
      legend: { type: "scroll", bottom: 4, data: series.map(({ label }) => label) },
      tooltip: { trigger: "axis", confine: true },
      xAxis: { type: "category", name: year, nameLocation: "middle", nameGap: 25,
        data: years },
      yAxis: { type: "value", name: unit, splitLine: { lineStyle: { color: "#e8eef4", type: "dashed" } } },
      series: [...lines, ...(paired ? [comparisonGap(baseline, policy)] : []),
        ...(markers?.length ? [overflowMarkers(markers, years, narrow)] : [])],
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
    <div className="chart-toolbar">
      {heading && <div className="chart-heading">{heading}</div>}
      {controls}
      <button type="button" className="chart-download" title={pngLabel} aria-label={pngLabel} disabled={!chart} onClick={downloadPng}>
        <Download size={14} aria-hidden="true" /> PNG 2×
      </button>
    </div>
    {!!markers?.length && <ul className="sr-only" aria-label={t(["ປີທີ່ເລີ່ມລົ້ນ", "First overflow year", "ปีที่เริ่มล้น"])}>
      {markers.map(({ label, year }) => <li key={year}>{label}</li>)}
    </ul>}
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
      <details><summary>{t(["ຕາຕະລາງຂໍ້ມູນກຣາຟ", "Chart data table", "ตารางข้อมูลกราฟ"])} · {unit}</summary><div className="scroll-table"><table>
        <thead><tr><th>{year}</th>{series.map(({ label }) => <th key={label}>{label}</th>)}</tr></thead>
        <tbody>{series[0]?.trajectory.map((point, index) => <tr key={point.year}>
          <th scope="row">{point.year}</th>
          {series.map(({ label, trajectory }) => {
            const value = trajectory[index]?.[field];
            return <td key={label}>{typeof value === "number" ? valueFormat.format(value) : value}</td>;
          })}
        </tr>)}</tbody>
      </table></div></details>
    </div>
  </>;
}
