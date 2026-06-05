import type { BacktestStats, EquityCurvePoint, TradeRecord } from '../types/backtest';

const TRADING_DAYS = 252;

export function avg(xs: number[]): number {
  if (xs.length === 0) return 0;
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

/** Sample standard deviation (n-1). */
export function stdev(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = avg(xs);
  const variance = xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1);
  return Math.sqrt(variance);
}

/** Month-over-month returns of month-end equity. */
export function computeMonthlyReturns(curve: EquityCurvePoint[]): number[] {
  const monthEnd = new Map<string, number>();
  for (const p of curve) monthEnd.set(p.date.slice(0, 7), p.equity); // last point of month wins
  const equities = [...monthEnd.values()];
  const rets: number[] = [];
  for (let i = 1; i < equities.length; i++) {
    if (equities[i - 1] !== 0) rets.push((equities[i] - equities[i - 1]) / equities[i - 1]);
  }
  return rets;
}

export function computeMetrics(
  curve: EquityCurvePoint[],
  trades: TradeRecord[],
  liquidated: boolean,
  liquidatedAt: string | null,
): BacktestStats {
  const n = curve.length;
  const equity = curve.map((p) => p.equity);
  const dates = curve.map((p) => new Date(p.date));

  const dailyReturns: number[] = [];
  for (let i = 1; i < n; i++) {
    if (equity[i - 1] !== 0) dailyReturns.push((equity[i] - equity[i - 1]) / equity[i - 1]);
  }

  const totalReturn = equity[0] !== 0 ? (equity[n - 1] - equity[0]) / equity[0] : 0;
  const yearsElapsed = Math.max(
    (dates[n - 1].getTime() - dates[0].getTime()) / (365.25 * 86_400_000),
    1 / 365.25,
  );
  const cagr = totalReturn > -1 ? Math.pow(1 + totalReturn, 1 / yearsElapsed) - 1 : -1;

  // Max drawdown + underwater durations (in trading-day steps).
  let peak = equity[0];
  let maxDd = 0;
  let currentDdStart: number | null = null;
  let maxDdDays = 0;
  const ddDaysList: number[] = [];
  for (let i = 0; i < n; i++) {
    if (equity[i] >= peak) {
      peak = equity[i];
      if (currentDdStart !== null) {
        ddDaysList.push(i - currentDdStart);
        maxDdDays = Math.max(maxDdDays, i - currentDdStart);
        currentDdStart = null;
      }
    } else {
      if (currentDdStart === null) currentDdStart = i;
      const dd = (equity[i] - peak) / peak;
      if (dd < maxDd) maxDd = dd;
    }
  }
  if (currentDdStart !== null) {
    const days = n - 1 - currentDdStart;
    ddDaysList.push(days);
    maxDdDays = Math.max(maxDdDays, days);
  }
  const avgDdDays = ddDaysList.length > 0 ? avg(ddDaysList) : 0;

  const meanRet = avg(dailyReturns);
  const stdRet = stdev(dailyReturns);
  const sharpe = stdRet > 0 ? (meanRet / stdRet) * Math.sqrt(TRADING_DAYS) : 0;
  const negRets = dailyReturns.filter((r) => r < 0);
  const downsideStd = stdev(negRets);
  const sortino = downsideStd > 0 ? (meanRet / downsideStd) * Math.sqrt(TRADING_DAYS) : 0;
  const volatilityAnnual = stdRet * Math.sqrt(TRADING_DAYS);

  const monthlyReturns = computeMonthlyReturns(curve);
  const bestMonth = monthlyReturns.length ? Math.max(...monthlyReturns) : 0;
  const worstMonth = monthlyReturns.length ? Math.min(...monthlyReturns) : 0;
  const pctPositiveMonths = monthlyReturns.length
    ? monthlyReturns.filter((r) => r > 0).length / monthlyReturns.length
    : 0;

  const totalTradeNotional = trades.reduce((s, t) => s + Math.abs(t.notional), 0);
  const avgEquity = avg(equity);
  const turnoverAnnual = avgEquity > 0 ? totalTradeNotional / avgEquity / yearsElapsed : 0;

  const numRebalances = new Set(trades.map((t) => t.date)).size;

  return {
    finalEquity: equity[n - 1],
    totalReturn,
    cagr,
    maxDrawdown: maxDd,
    maxDdDays,
    avgDdDays,
    sharpe,
    sortino,
    volatilityAnnual,
    bestMonth,
    worstMonth,
    pctPositiveMonths,
    turnoverAnnual,
    numRebalances,
    liquidated,
    liquidatedAt,
  };
}
