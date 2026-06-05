import { describe, it, expect, vi } from 'vitest';
import type { BacktestParams } from '../src/types/backtest';

// Four weekly checkpoints (Mondays), one ticker that goes up, DOWN, then up.
vi.mock('../src/services/data-loader', () => {
  const dates = ['2020-01-06', '2020-01-13', '2020-01-20', '2020-01-27'];
  const px = [100, 120, 90, 110];
  return {
    getTradingDates: async () => dates,
    getSnapshots: async () => ({
      map: new Map([['2020-01-01', ['A']]]),
      mcapByDate: new Map([['2020-01-01', new Map([['A', 1000]])]]),
      sortedDates: ['2020-01-01'],
    }),
    getRelevantTickers: async () => ['A'],
    loadPricesMatrix: async () => {
      const m = new Map<string, Map<string, number>>();
      dates.forEach((d, i) => m.set(d, new Map([['A', px[i]]])));
      return m;
    },
    loadBenchmark: async () => [],
  };
});

const { simulate } = await import('../src/services/backtest-engine');

const base = (over: Partial<BacktestParams> = {}): BacktestParams => ({
  topN: 1,
  weighting: 'EQUAL',
  startDate: '2020-01-06',
  endDate: '2020-01-27',
  initialCapital: 1000,
  leverage: 2,
  borrowRateAnnualPct: 0,
  rebalanceTrigger: 'WEEKLY',
  profitOnlyRebalance: false,
  feeBpsPerTrade: 0,
  liquidationEnabled: false,
  maintenanceMarginPct: 25,
  benchmarkTicker: 'SPY',
  ...over,
});

describe('profit-only re-lever (ratchet)', () => {
  it('symmetric weekly DE-LEVERS on the down week', async () => {
    const r = await simulate(base({ profitOnlyRebalance: false }));
    const downWeekTrades = r.trades.filter((t) => t.date === '2020-01-20');
    expect(downWeekTrades.length).toBeGreaterThan(0);
    // Trimming a still-held position to de-lever is a weight rebalance, not a full exit.
    expect(downWeekTrades[0].action).toBe('REBAL');
  });

  it('ratchet does NOT trade on the down week (sits through the drawdown)', async () => {
    const r = await simulate(base({ profitOnlyRebalance: true }));
    expect(r.trades.filter((t) => t.date === '2020-01-20').length).toBe(0);
    expect(r.trades.filter((t) => t.date === '2020-01-27').length).toBe(0);
    // Only the opening BUY and the up-week add remain.
    expect(r.trades.map((t) => t.date)).toEqual(['2020-01-06', '2020-01-13']);
  });

  it('ratchet ends richer than symmetric here (kept more shares into the recovery)', async () => {
    const sym = await simulate(base({ profitOnlyRebalance: false }));
    const rat = await simulate(base({ profitOnlyRebalance: true }));
    expect(rat.stats.finalEquity).toBeGreaterThan(sym.stats.finalEquity);
    expect(rat.stats.finalEquity).toBeCloseTo(1166.67, 1);
    expect(sym.stats.finalEquity).toBeCloseTo(1011.11, 1);
  });
});
