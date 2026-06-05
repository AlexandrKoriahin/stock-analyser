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
import codexLogo from './codex-logo.jpeg';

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
          <span className="font-semibold text-slate-100">Stock Analyser</span>
          <span className="text-slate-400 text-sm">Top-N Rotation Lab</span>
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

      <section className="border-b border-slate-800 bg-slate-950">
        <div className="grid gap-6 px-4 py-5 lg:grid-cols-[auto_minmax(0,1fr)_320px] lg:items-center">
          <div className="flex justify-center lg:block">
            <img
              src={codexLogo}
              alt="Codex logo"
              className="h-24 w-24 rounded-[28px] border border-indigo-400/30 object-cover shadow-[0_20px_60px_rgba(99,102,241,0.28)] lg:h-28 lg:w-28"
            />
          </div>

          <div className="space-y-3">
            <div className="space-y-2">
              <div className="text-[11px] font-medium uppercase tracking-[0.24em] text-indigo-300">
                Made with Codex
              </div>
              <h1 className="text-2xl font-semibold tracking-normal text-white lg:text-4xl">
                Stock Analyser
              </h1>
              <p className="max-w-3xl text-sm leading-6 text-slate-300 lg:text-base">
                A local research terminal for testing S&amp;P 500 market-cap rotation strategies,
                comparing runs, and inspecting portfolio behavior with real charts, holdings
                history, and trade-level output.
              </p>
            </div>

            <div className="flex flex-wrap gap-2 text-xs text-slate-300">
              <span className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1">
                React + Vite
              </span>
              <span className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1">
                Fastify + Prisma
              </span>
              <span className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1">
                SQLite research stack
              </span>
              <span className="rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-indigo-200">
                Codex-built open-source release
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-3">
              <div className="text-[11px] uppercase tracking-wide text-slate-400">Focus</div>
              <div className="mt-1 text-sm font-medium text-slate-100">Top-N market-cap rotation</div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-3">
              <div className="text-[11px] uppercase tracking-wide text-slate-400">Workflow</div>
              <div className="mt-1 text-sm font-medium text-slate-100">Backtest, compare, inspect</div>
            </div>
          </div>
        </div>
      </section>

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
