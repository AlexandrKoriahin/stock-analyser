import { describe, it, expect, vi } from 'vitest';
import type { BacktestParams } from '../src/types/backtest';

// Deterministic 3-day, 2-ticker world. A rises 100->110->121, B flat at 50.
vi.mock('../src/services/data-loader', () => {
  const dates = ['2020-01-02', '2020-01-03', '2020-01-06'];
  const px: Record<string, number[]> = { A: [100, 110, 121], B: [50, 50, 50] };
  return {
    getTradingDates: async () => dates,
    getSnapshots: async () => ({
      map: new Map([['2020-01-01', ['A', 'B']]]),
      mcapByDate: new Map([['2020-01-01', new Map([['A', 1000], ['B', 500]])]]),
      sortedDates: ['2020-01-01'],
    }),
    getRelevantTickers: async () => ['A', 'B'],
    loadPricesMatrix: async () => {
      const m = new Map<string, Map<string, number>>();
      dates.forEach((d, i) => m.set(d, new Map([['A', px.A[i]], ['B', px.B[i]]])));
      return m;
    },
    loadBenchmark: async () => [],
  };
});

const { simulate, computeRebalanceDates } = await import('../src/services/backtest-engine');

const base = (over: Partial<BacktestParams> = {}): BacktestParams => ({
  topN: 1,
  weighting: 'EQUAL',
  startDate: '2020-01-02',
  endDate: '2020-01-06',
  initialCapital: 1000,
  leverage: 1,
  borrowRateAnnualPct: 0,
  rebalanceTrigger: 'ON_COMPOSITION_CHANGE',
  profitOnlyRebalance: false,
  feeBpsPerTrade: 0,
  liquidationEnabled: false,
  maintenanceMarginPct: 25,
  benchmarkTicker: 'SPY',
  ...over,
});

describe('backtest-engine simulate', () => {
  it('tracks an unlevered single position 1:1', async () => {
    const r = await simulate(base());
    expect(r.equityCurve).toHaveLength(3);
    expect(r.stats.finalEquity).toBeCloseTo(1210, 4);
    expect(r.stats.totalReturn).toBeCloseTo(0.21, 6);
    expect(r.stats.maxDrawdown).toBeCloseTo(0, 6);
    expect(r.equityCurve[0].leverage).toBeCloseTo(1, 4);
  });

  it('amplifies returns under 2x leverage (no costs)', async () => {
    const r = await simulate(base({ leverage: 2 }));
    expect(r.stats.finalEquity).toBeCloseTo(1420, 4); // 2 * 21% on 1000
    expect(r.equityCurve[0].leverage).toBeCloseTo(2, 4);
    expect(r.equityCurve[0].cash).toBeCloseTo(-1000, 4);
  });

  it('charges borrow cost on the levered portion', async () => {
    const r = await simulate(base({ leverage: 2, borrowRateAnnualPct: 36.5 }));
    expect(r.stats.finalEquity).toBeLessThan(1420);
    expect(r.stats.finalEquity).toBeGreaterThan(1415);
  });

  it('deducts trade fees', async () => {
    const r = await simulate(base({ feeBpsPerTrade: 100 })); // 1% on the 1000 deploy
    expect(r.stats.finalEquity).toBeCloseTo(1200, 4);
  });

  it('records an opening BUY trade', async () => {
    const r = await simulate(base());
    expect(r.trades[0]).toMatchObject({ ticker: 'A', action: 'BUY', reason: 'TOPN_ENTRY' });
  });
});

describe('computeRebalanceDates', () => {
  const dates = ['2020-01-02', '2020-01-31', '2020-02-03', '2020-04-01', '2021-01-04'];

  it('MONTHLY picks the first trading day of each month', () => {
    const set = computeRebalanceDates(dates, 'MONTHLY', []);
    expect([...set].sort()).toEqual(['2020-01-02', '2020-02-03', '2020-04-01', '2021-01-04']);
  });

  it('YEARLY picks the first trading day of each year', () => {
    const set = computeRebalanceDates(dates, 'YEARLY', []);
    expect([...set].sort()).toEqual(['2020-01-02', '2021-01-04']);
  });

  it('WEEKLY picks the first trading day of each ISO week', () => {
    const wk = ['2020-01-06', '2020-01-07', '2020-01-13', '2020-01-21', '2020-01-27'];
    const set = computeRebalanceDates(wk, 'WEEKLY', []);
    expect([...set].sort()).toEqual(['2020-01-06', '2020-01-13', '2020-01-21', '2020-01-27']);
  });

  it('ON_COMPOSITION_CHANGE maps snapshot dates to the next trading day', () => {
    const set = computeRebalanceDates(dates, 'ON_COMPOSITION_CHANGE', ['2020-01-15', '2020-03-31']);
    expect(set.has('2020-01-31')).toBe(true); // first trading day >= 2020-01-15
    expect(set.has('2020-04-01')).toBe(true); // first trading day >= 2020-03-31
  });
});
