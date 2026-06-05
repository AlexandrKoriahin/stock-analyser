import { createContext, useCallback, useContext, useRef, useState } from 'react';
import type { IChartApi, ISeriesApi, LogicalRange, MouseEventParams, Time } from 'lightweight-charts';

interface Entry {
  id: string;
  chart: IChartApi;
  series: ISeriesApi<'Line'>;
}

interface Ctx {
  register: (id: string, chart: IChartApi, series: ISeriesApi<'Line'>) => () => void;
  hoverTime: string | null;
}

const ChartSyncContext = createContext<Ctx | null>(null);

export function ChartSyncProvider({ children }: { children: React.ReactNode }) {
  const entries = useRef<Entry[]>([]);
  const syncing = useRef(false);
  const [hoverTime, setHoverTime] = useState<string | null>(null);

  const register = useCallback((id: string, chart: IChartApi, series: ISeriesApi<'Line'>) => {
    entries.current.push({ id, chart, series });

    const rangeHandler = (range: LogicalRange | null) => {
      if (!range || syncing.current) return;
      syncing.current = true;
      for (const e of entries.current) {
        if (e.id !== id) e.chart.timeScale().setVisibleLogicalRange(range);
      }
      syncing.current = false;
    };

    const crossHandler = (param: MouseEventParams) => {
      setHoverTime((param.time as string) ?? null);
      for (const e of entries.current) {
        if (e.id === id) continue;
        if (param.time === undefined) e.chart.clearCrosshairPosition();
        else e.chart.setCrosshairPosition(0, param.time as Time, e.series);
      }
    };

    chart.timeScale().subscribeVisibleLogicalRangeChange(rangeHandler);
    chart.subscribeCrosshairMove(crossHandler);

    return () => {
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(rangeHandler);
      chart.unsubscribeCrosshairMove(crossHandler);
      entries.current = entries.current.filter((e) => e.id !== id);
    };
  }, []);

  return <ChartSyncContext.Provider value={{ register, hoverTime }}>{children}</ChartSyncContext.Provider>;
}

export function useChartSync(): Ctx {
  const c = useContext(ChartSyncContext);
  if (!c) throw new Error('useChartSync must be used within ChartSyncProvider');
  return c;
}

export interface ChartSeries {
  id: string;
  label: string;
  color: string;
  points: Array<{ time: string; value: number }>;
  dashed?: boolean;
}
