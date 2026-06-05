import type { BacktestStats } from '../types';
import { fmtMoney, fmtNum, fmtPct } from '../format';

function Metric({
  label,
  value,
  tooltip,
  tone = 'text-slate-100',
}: {
  label: string;
  value: string;
  tooltip?: string;
  tone?: string;
}) {
  return (
    <div className="bg-slate-900/60 border border-slate-800 rounded-md px-3 py-2" title={tooltip}>
      <div className="text-[11px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`font-mono text-lg font-semibold tabular-nums ${tone}`}>{value}</div>
    </div>
  );
}

export function StatsPanel({ stats, benchCagr }: { stats: BacktestStats; benchCagr?: number }) {
  const ddTone = stats.maxDrawdown < -0.5 ? 'text-rose-500' : 'text-slate-100';
  const sharpeTone = stats.sharpe < 0.3 ? 'text-amber-500' : 'text-slate-100';
  const cagrTone =
    benchCagr !== undefined
      ? stats.cagr >= benchCagr
        ? 'text-emerald-500'
        : 'text-amber-500'
      : 'text-slate-100';
  const retTone = stats.totalReturn >= 0 ? 'text-emerald-500' : 'text-rose-500';

  return (
    <div className="space-y-2">
      {stats.liquidated && (
        <div className="text-xs font-semibold text-rose-300 bg-rose-950/40 border border-rose-800 rounded px-3 py-1.5">
          LIQUIDATED on {stats.liquidatedAt} — equity flatlined thereafter.
        </div>
      )}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        <Metric label="Final" value={fmtMoney(stats.finalEquity)} />
        <Metric label="Total return" value={fmtPct(stats.totalReturn, 1, true)} tone={retTone} />
        <Metric
          label="CAGR"
          value={fmtPct(stats.cagr)}
          tone={cagrTone}
          tooltip={benchCagr !== undefined ? `Benchmark CAGR ${fmtPct(benchCagr)}` : undefined}
        />
        <Metric label="Max DD" value={fmtPct(stats.maxDrawdown)} tone={ddTone} />
        <Metric label="Sharpe" value={fmtNum(stats.sharpe)} tone={sharpeTone} tooltip="Annualized, rf=0" />
        <Metric label="Sortino" value={fmtNum(stats.sortino)} tooltip="Downside-only deviation" />
        <Metric label="DD days (max)" value={String(stats.maxDdDays)} tooltip="Longest underwater stretch" />
        <Metric label="Avg DD days" value={fmtNum(stats.avgDdDays, 0)} />
        <Metric label="Volatility" value={fmtPct(stats.volatilityAnnual)} tooltip="Annualized" />
        <Metric label="Turnover/yr" value={fmtPct(stats.turnoverAnnual, 0)} />
        <Metric label="Best month" value={fmtPct(stats.bestMonth, 1, true)} tone="text-emerald-400" />
        <Metric label="Worst month" value={fmtPct(stats.worstMonth, 1, true)} tone="text-rose-400" />
        <Metric label="% pos months" value={fmtPct(stats.pctPositiveMonths, 0)} />
        <Metric label="Rebalances" value={String(stats.numRebalances)} />
      </div>
    </div>
  );
}

export interface CompareRow {
  runId: string;
  label: string;
  color: string;
  stats: BacktestStats;
}

export function CompareStats({ rows }: { rows: CompareRow[] }) {
  const metrics: Array<{ name: string; fn: (s: BacktestStats) => string }> = [
    { name: 'Final', fn: (s) => fmtMoney(s.finalEquity) },
    { name: 'Total return', fn: (s) => fmtPct(s.totalReturn, 1, true) },
    { name: 'CAGR', fn: (s) => fmtPct(s.cagr) },
    { name: 'Max DD', fn: (s) => fmtPct(s.maxDrawdown) },
    { name: 'DD days (max)', fn: (s) => String(s.maxDdDays) },
    { name: 'Sharpe', fn: (s) => fmtNum(s.sharpe) },
    { name: 'Sortino', fn: (s) => fmtNum(s.sortino) },
    { name: 'Volatility', fn: (s) => fmtPct(s.volatilityAnnual) },
    { name: 'Turnover/yr', fn: (s) => fmtPct(s.turnoverAnnual, 0) },
    { name: '% pos months', fn: (s) => fmtPct(s.pctPositiveMonths, 0) },
    { name: 'Liquidated', fn: (s) => (s.liquidated ? 'YES' : 'no') },
  ];
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm font-mono tabular-nums">
        <thead>
          <tr className="text-slate-400 text-left">
            <th className="py-1 pr-3 font-medium">Metric</th>
            {rows.map((r) => (
              <th key={r.runId} className="py-1 px-3 font-medium whitespace-nowrap">
                <span className="inline-block w-2 h-2 rounded-full mr-1.5" style={{ background: r.color }} />
                {r.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {metrics.map((m) => (
            <tr key={m.name} className="border-t border-slate-800">
              <td className="py-1 pr-3 text-slate-400 font-sans">{m.name}</td>
              {rows.map((r) => (
                <td key={r.runId} className="py-1 px-3">
                  {m.fn(r.stats)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
