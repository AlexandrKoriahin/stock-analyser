import { useEffect, useId, useRef } from 'react';
import {
  ColorType,
  CrosshairMode,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type SeriesMarker,
  type Time,
} from 'lightweight-charts';
import { useChartSync, type ChartSeries } from './chart-sync';

const baseOptions = {
  layout: { background: { type: ColorType.Solid, color: 'transparent' }, textColor: '#94a3b8', fontFamily: 'JetBrains Mono, monospace', fontSize: 11 },
  grid: { vertLines: { color: 'rgba(148,163,184,0.06)' }, horzLines: { color: 'rgba(148,163,184,0.06)' } },
  rightPriceScale: { borderColor: '#1e293b' },
  timeScale: { borderColor: '#1e293b' },
  crosshair: {
    mode: CrosshairMode.Normal,
    vertLine: { color: '#64748b', labelBackgroundColor: '#334155', width: 1 as const },
    horzLine: { color: '#64748b', labelBackgroundColor: '#334155' },
  },
  autoSize: true,
};

const pctFormat = { type: 'custom' as const, formatter: (v: number) => `${v.toFixed(0)}%` };

export function DrawdownChart({
  series,
  marker,
}: {
  series: ChartSeries[];
  marker?: { time: string; text: string };
}) {
  const id = useId();
  const { register } = useChartSync();
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<'Area' | 'Line'>[]>([]);

  useEffect(() => {
    if (!containerRef.current) return;
    const chart = createChart(containerRef.current, baseOptions);
    chartRef.current = chart;
    const anchor = chart.addLineSeries({
      color: 'rgba(0,0,0,0)',
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });
    const unregister = register(id, chart, anchor);
    return () => {
      unregister();
      chart.remove();
      chartRef.current = null;
      seriesRef.current = []; // drop refs to the disposed chart's series
    };
  }, [id, register]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    for (const s of seriesRef.current) {
      try {
        chart.removeSeries(s);
      } catch {
        /* series belonged to a disposed chart (StrictMode remount) */
      }
    }
    seriesRef.current = [];

    const single = series.length === 1;
    for (const s of series) {
      if (single) {
        const api = chart.addAreaSeries({
          lineColor: '#f43f5e',
          topColor: 'rgba(244,63,94,0.05)',
          bottomColor: 'rgba(244,63,94,0.45)',
          invertFilledArea: true,
          lineWidth: 1,
          priceFormat: pctFormat,
          priceLineVisible: false,
          lastValueVisible: false,
        });
        api.setData(s.points as never);
        if (marker) {
          const m: SeriesMarker<Time> = {
            time: marker.time as Time,
            position: 'belowBar',
            color: '#fca5a5',
            shape: 'arrowDown',
            text: marker.text,
          };
          api.setMarkers([m]);
        }
        seriesRef.current.push(api);
      } else {
        const api = chart.addLineSeries({
          color: s.color,
          lineWidth: 2,
          priceFormat: pctFormat,
          priceLineVisible: false,
          lastValueVisible: false,
        });
        api.setData(s.points as never);
        seriesRef.current.push(api);
      }
    }
    chart.timeScale().fitContent();
  }, [series, marker]);

  return <div ref={containerRef} className="h-full w-full" />;
}
