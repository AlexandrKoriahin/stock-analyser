import { useMemo, useState } from 'react';
import { useStore } from './store/backtest-store';
import { useRunDetail, useRunDetails } from './api/client';
import { ParamPanel } from './components/ParamPanel';
import { RunsList } from './components/RunsList';
import { StatsPanel, CompareStats, type CompareRow } from './components/StatsPanel';
import { TradesTable } from './components/TradesTable';
import { HoldingsTimeline } from './components/HoldingsTimeline';
import { EquityChart } from './components/EquityChart';
import { DrawdownChart } from './components/DrawdownChart';
import { ChartSyncProvider, type ChartSeries } from './components/chart-sync';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DisclaimerStrip } from './components/DisclaimerStrip';
import { cagrOfCurve, runColor } from './format';
import type { BacktestResult } from './types';

const BENCH_COLOR = '#64748b';

function Panel({ title, right, children, className = '' }: { title: string; right?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`bg-slate-900/40 border border-slate-800 rounded-lg ${className}`}>
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-slate-800">
        <h2 className="text-[11px] uppercase tracking-wide text-slate-400">{title}</h2>
        {right}
      </div>
      <div className="p-3">{children}</div>
    </section>
  );
}

function labelOf(r: BacktestResult): string {
  return r.params.label?.trim() || `Top-${r.params.topN} @ ${r.params.leverage}x`;
}

function troughMarker(r: BacktestResult): { time: string; text: string } | undefined {
  if (r.equityCurve.length === 0) return undefined;
  let min = 0;
  let at = r.equityCurve[0].date;
  for (const p of r.equityCurve) {
    if (p.drawdown < min) {
      min = p.drawdown;
      at = p.date;
    }
  }
  return { time: at, text: `${r.stats.maxDdDays}d` };
}

export default function App() {
  const { activeRunId, compareMode, setCompareMode, selectedRunIds } = useStore();
  const [logScale, setLogScale] = useState(false);
  const [showBenchmark, setShowBenchmark] = useState(true);

  const single = useRunDetail(compareMode ? null : activeRunId);
  const compare = useRunDetails(compareMode ? selectedRunIds : []);

  const compareResults = useMemo(
    () => compare.map((q) => q.data).filter((d): d is BacktestResult => !!d),
    [compare],
  );

  const result = single.data;

  // Single-run chart series
  const equitySeries = useMemo<ChartSeries[]>(() => {
    if (!result) return [];
    const out: ChartSeries[] = [
      { id: 'eq', label: labelOf(result), color: runColor(0), points: result.equityCurve.map((p) => ({ time: p.date, value: p.equity })) },
    ];
    if (showBenchmark && result.benchmarkCurve.length) {
      out.push({ id: 'bench', label: result.params.benchmarkTicker, color: BENCH_COLOR, dashed: true, points: result.benchmarkCurve.map((b) => ({ time: b.date, value: b.value })) });
    }
    return out;
  }, [result, showBenchmark]);

  const drawdownSeries = useMemo<ChartSeries[]>(() => {
    if (!result) return [];
    return [{ id: 'dd', label: 'Drawdown', color: '#f43f5e', points: result.equityCurve.map((p) => ({ time: p.date, value: p.drawdown * 100 })) }];
  }, [result]);

  // Compare chart series
  const cmpEquity = useMemo<ChartSeries[]>(
    () =>
      compareResults.map((r, i) => ({
        id: r.runId,
        label: labelOf(r),
        color: runColor(i),
        points: r.equityCurve.map((p) => ({ time: p.date, value: p.equity })),
      })),
    [compareResults],
  );
  const cmpDrawdown = useMemo<ChartSeries[]>(
    () =>
      compareResults.map((r, i) => ({
        id: r.runId,
        label: labelOf(r),
        color: runColor(i),
        points: r.equityCurve.map((p) => ({ time: p.date, value: p.drawdown * 100 })),
      })),
    [compareResults],
  );
  const compareRows: CompareRow[] = compareResults.map((r, i) => ({ runId: r.runId, label: labelOf(r), color: runColor(i), stats: r.stats }));

  const showCompare = compareMode && compareResults.length >= 1;
  const eqSeries = showCompare ? cmpEquity : equitySeries;
  const ddSeries = showCompare ? cmpDrawdown : drawdownSeries;

  const warnings = !compareMode ? result?.warnings ?? [] : [];
  const boundaryKey = compareMode ? selectedRunIds.join(',') || 'cmp' : activeRunId ?? 'none';

  return (
    <div className="h-screen flex flex-col">
      <header className="flex items-center justify-between px-4 py-2 border-b border-slate-800">
        <div className="flex items-baseline gap-2">
          <span className="font-semibold text-slate-100">txLabs</span>
          <span className="text-slate-400 text-sm">Top-N Rotation</span>
          <span className="rounded border border-slate-700 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-slate-400">
            Made with Codex
          </span>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <label className="flex items-center gap-1.5 text-slate-400 cursor-pointer">
            <input type="checkbox" className="accent-indigo-500" checked={showBenchmark} onChange={(e) => setShowBenchmark(e.target.checked)} />
            SPY
          </label>
          <label className="flex items-center gap-1.5 text-slate-400 cursor-pointer">
            <input type="checkbox" className="accent-indigo-500" checked={logScale} onChange={(e) => setLogScale(e.target.checked)} />
            Log scale
          </label>
          <button
            onClick={() => setCompareMode(!compareMode)}
            className={`px-2.5 py-1 rounded font-medium ${compareMode ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}
          >
            Compare {compareMode ? 'ON' : 'OFF'}
          </button>
        </div>
      </header>

      <div className="flex-1 flex min-h-0">
        {/* Left column */}
        <aside className="w-[300px] shrink-0 border-r border-slate-800 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto p-3">
            <ParamPanel />
          </div>
          <div className="h-[34%] overflow-y-auto border-t border-slate-800 p-2">
            <RunsList />
          </div>
        </aside>

        {/* Right column */}
        <main className="flex-1 overflow-y-auto p-3 space-y-3 min-w-0">
         <ErrorBoundary key={boundaryKey}>
          {warnings.length > 0 && (
            <div className="text-xs text-amber-300 bg-amber-950/30 border border-amber-900/60 rounded px-3 py-1.5 space-y-0.5">
              {warnings.map((w, i) => (
                <div key={i}>⚠ {w}</div>
              ))}
            </div>
          )}

          {compareMode && compareResults.length < 2 && (
            <div className="text-sm text-slate-500 p-2">
              Select 2+ runs in History (checkboxes) to compare.
            </div>
          )}
          {!compareMode && !activeRunId && (
            <div className="text-sm text-slate-500 p-2">
              Set parameters on the left and hit <span className="text-indigo-400">Run Backtest</span>.
            </div>
          )}

          <ChartSyncProvider>
            {eqSeries.length > 0 && (
              <>
                <Panel title={showCompare ? 'Equity — compare' : 'Equity curve'}>
                  <div style={{ height: 280 }}>
                    <EquityChart series={eqSeries} logScale={logScale} />
                  </div>
                </Panel>

                <Panel title="Drawdown (underwater)">
                  <div style={{ height: 150 }}>
                    <DrawdownChart series={ddSeries} marker={!showCompare && result ? troughMarker(result) : undefined} />
                  </div>
                </Panel>

                {!showCompare && result && (
                  <Panel title="Holdings timeline">
                    <HoldingsTimeline curve={result.equityCurve} tradeDates={[...new Set(result.trades.map((t) => t.date))]} />
                  </Panel>
                )}
              </>
            )}
          </ChartSyncProvider>

          {showCompare ? (
            <Panel title="Comparison">
              <CompareStats rows={compareRows} />
            </Panel>
          ) : (
            result && (
              <>
                <Panel title="Stats">
                  <StatsPanel stats={result.stats} benchCagr={cagrOfCurve(result.benchmarkCurve)} />
                </Panel>
                <Panel title="Trades">
                  <TradesTable runId={result.runId} trades={result.trades} />
                </Panel>
              </>
            )
          )}
         </ErrorBoundary>
        </main>
      </div>

      <DisclaimerStrip />
    </div>
  );
}
