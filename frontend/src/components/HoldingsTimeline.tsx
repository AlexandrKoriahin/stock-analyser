import { useEffect, useMemo, useRef, useState } from 'react';
import type { EquityCurvePoint } from '../types';
import { useChartSync } from './chart-sync';
import { fmtPct } from '../format';

const LABEL_W = 56;
const ROW_H = 18;
const TOP_PAD = 4;
const AXIS_H = 16;

interface Tip {
  x: number;
  y: number;
  ticker: string;
  date: string;
  weight: number;
  shares: number;
}

export function HoldingsTimeline({
  curve,
  tradeDates,
}: {
  curve: EquityCurvePoint[];
  tradeDates: string[];
}) {
  const { hoverTime } = useChartSync();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  const [tip, setTip] = useState<Tip | null>(null);

  const { tickers, dateIndex, n } = useMemo(() => {
    const firstSeen = new Map<string, number>();
    const idx = new Map<string, number>();
    curve.forEach((p, i) => {
      idx.set(p.date, i);
      for (const h of p.holdings) if (!firstSeen.has(h.ticker)) firstSeen.set(h.ticker, i);
    });
    const list = [...firstSeen.keys()].sort(
      (a, b) => firstSeen.get(a)! - firstSeen.get(b)! || a.localeCompare(b),
    );
    return { tickers: list, dateIndex: idx, n: curve.length };
  }, [curve]);

  const height = TOP_PAD + tickers.length * ROW_H + AXIS_H;
  const plotW = width - LABEL_W;
  const step = n > 0 ? plotW / n : 0;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => setWidth(entries[0].contentRect.width));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || n === 0) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // Rebalance lines
    ctx.strokeStyle = 'rgba(148,163,184,0.12)';
    ctx.lineWidth = 1;
    for (const d of tradeDates) {
      const i = dateIndex.get(d);
      if (i === undefined) continue;
      const x = Math.round(LABEL_W + i * step) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, TOP_PAD);
      ctx.lineTo(x, TOP_PAD + tickers.length * ROW_H);
      ctx.stroke();
    }

    // Holding cells
    const rowOf = new Map(tickers.map((t, r) => [t, r]));
    for (let i = 0; i < curve.length; i++) {
      const x = LABEL_W + i * step;
      for (const h of curve[i].holdings) {
        const r = rowOf.get(h.ticker);
        if (r === undefined) continue;
        ctx.fillStyle = `rgba(99,102,241,${(0.3 + 0.65 * Math.min(h.weight, 1)).toFixed(3)})`;
        ctx.fillRect(x, TOP_PAD + r * ROW_H + 1, Math.max(1, step), ROW_H - 3);
      }
    }

    // Labels
    ctx.font = '10px JetBrains Mono, monospace';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#94a3b8';
    tickers.forEach((t, r) => ctx.fillText(t, 4, TOP_PAD + r * ROW_H + ROW_H / 2));

    // Year ticks
    ctx.fillStyle = '#64748b';
    ctx.textBaseline = 'top';
    let lastYear = '';
    curve.forEach((p, i) => {
      const y = p.date.slice(0, 4);
      if (y !== lastYear) {
        lastYear = y;
        ctx.fillText(y, LABEL_W + i * step, TOP_PAD + tickers.length * ROW_H + 2);
      }
    });
  }, [curve, tickers, dateIndex, tradeDates, width, height, step, n]);

  const onMove = (e: React.MouseEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const i = Math.floor((px - LABEL_W) / step);
    const r = Math.floor((py - TOP_PAD) / ROW_H);
    if (i < 0 || i >= n || r < 0 || r >= tickers.length) {
      setTip(null);
      return;
    }
    const ticker = tickers[r];
    const h = curve[i].holdings.find((x) => x.ticker === ticker);
    if (!h) {
      setTip(null);
      return;
    }
    setTip({ x: px, y: py, ticker, date: curve[i].date, weight: h.weight, shares: h.shares });
  };

  // Synced vertical line from the other charts' crosshair.
  const hoverIdx = hoverTime ? dateIndex.get(hoverTime) : undefined;
  const hoverX = hoverIdx !== undefined ? LABEL_W + hoverIdx * step : null;

  return (
    <div ref={wrapRef} className="relative w-full" style={{ height }}>
      <canvas
        ref={canvasRef}
        style={{ width, height }}
        onMouseMove={onMove}
        onMouseLeave={() => setTip(null)}
      />
      {hoverX !== null && (
        <div
          className="absolute top-0 w-px bg-indigo-400/60 pointer-events-none"
          style={{ left: hoverX, height: TOP_PAD + tickers.length * ROW_H }}
        />
      )}
      {tip && (
        <div
          className="absolute z-10 bg-slate-900/95 border border-slate-700 rounded px-2 py-1 text-[11px] font-mono pointer-events-none whitespace-nowrap"
          style={{ left: Math.min(tip.x + 8, width - 140), top: tip.y + 8 }}
        >
          <div className="text-slate-200">
            {tip.ticker} · {tip.date}
          </div>
          <div className="text-slate-400">
            weight {fmtPct(tip.weight)} · {tip.shares.toFixed(2)} sh
          </div>
        </div>
      )}
      {n === 0 && <div className="text-xs text-slate-600 p-4">No holdings.</div>}
    </div>
  );
}
