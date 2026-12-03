import { useEffect, useLayoutEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { CustomChart, LineChart, ScatterChart } from "echarts/charts";
import {
  GridComponent,
  TooltipComponent,
  LegendComponent,
  MarkLineComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { LabelLayout } from "echarts/features";
import type { EChartsCoreOption } from "echarts/core";

echarts.use([
  CustomChart,
  LineChart,
  ScatterChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  MarkLineComponent,
  LabelLayout,
  CanvasRenderer,
]);

interface EChartBoxProps {
  option: EChartsCoreOption;
  height?: number;
  className?: string;
  onPointClick?: (params: unknown) => void;
  onReady?: (chart: echarts.ECharts | null) => void;
  onResize?: (width: number) => void;
}

export function EChartBox({ option, height = 300, className = "", onPointClick, onReady, onResize }: EChartBoxProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const onReadyRef = useRef(onReady);
  const onResizeRef = useRef(onResize);

  useLayoutEffect(() => {
    onReadyRef.current = onReady;
    onResizeRef.current = onResize;
  }, [onReady, onResize]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const chart = echarts.init(el, undefined, { renderer: "canvas" });
    chartRef.current = chart;
    onReadyRef.current?.(chart);

    const ro = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width === 0) return;
      chart.resize();
      onResizeRef.current?.(entry.contentRect.width);
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.dispose();
      chartRef.current = null;
      onReadyRef.current?.(null);
    };
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.setOption(option, { notMerge: true, lazyUpdate: false });
  }, [option]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !onPointClick) return;
    chart.on("click", onPointClick);
    return () => {
      chart.off("click", onPointClick);
    };
  }, [onPointClick]);

  return (
    <div
      ref={containerRef}
      style={{ height: `${height}px`, width: "100%" }}
      className={className}
    />
  );
}
