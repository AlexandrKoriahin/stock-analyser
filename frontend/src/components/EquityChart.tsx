import { useEffect, useId, useRef, useState } from 'react';
import {
  ColorType,
  CrosshairMode,
  LineStyle,
  createChart,
  type IChartApi,
  type ISeriesApi,
} from 'lightweight-charts';
import { useChartSync, type ChartSeries } from './chart-sync';
import { fmtMoney } from '../format';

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

interface LegendItem {
  label: string;
  color: string;
  value: number | undefined;
}

export function EquityChart({ series, logScale }: { series: ChartSeries[]; logScale: boolean }) {
  const id = useId();
  const { register } = useChartSync();
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const dataSeriesRef = useRef<Array<{ label: string; color: string; api: ISeriesApi<'Line'> }>>([]);
  const [legend, setLegend] = useState<{ date: string; items: LegendItem[] } | null>(null);

  // Create the chart once.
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

    chart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        setLegend(null);
        return;
      }
      const items = dataSeriesRef.current.map((m) => ({
        label: m.label,
        color: m.color,
        value: (param.seriesData.get(m.api) as { value?: number } | undefined)?.value,
      }));
      setLegend({ date: String(param.time), items });
    });

    return () => {
      unregister();
      chart.remove();
      chartRef.current = null;
      dataSeriesRef.current = []; // drop refs to the disposed chart's series
    };
  }, [id, register]);

  // Update series + scale when data changes.
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    for (const m of dataSeriesRef.current) {
      try {
        chart.removeSeries(m.api);
      } catch {
        /* series belonged to a disposed chart (StrictMode remount) */
      }
    }
    dataSeriesRef.current = [];

    for (const s of series) {
      const api = chart.addLineSeries({
        color: s.color,
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: false,
        lineStyle: s.dashed ? LineStyle.Dashed : LineStyle.Solid,
      });
      api.setData(s.points as never);
      dataSeriesRef.current.push({ label: s.label, color: s.color, api });
    }
    chart.priceScale('right').applyOptions({ mode: logScale ? 1 : 0 });
    chart.timeScale().fitContent();
  }, [series, logScale]);

  return (
    <div className="relative h-full w-full">
      <div ref={containerRef} className="h-full w-full" />
      {legend && (
        <div className="absolute top-2 left-2 bg-slate-900/90 border border-slate-700 rounded px-2 py-1 text-[11px] font-mono pointer-events-none">
          <div className="text-slate-400">{legend.date}</div>
          {legend.items.map((it) => (
            <div key={it.label} className="flex items-center gap-1.5">
              <span className="inline-block w-2 h-2 rounded-full" style={{ background: it.color }} />
              <span className="text-slate-300">{it.label}</span>
              <span className="text-slate-100">{it.value !== undefined ? fmtMoney(it.value) : '—'}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
