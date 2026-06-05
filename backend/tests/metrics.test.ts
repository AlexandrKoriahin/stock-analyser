import { describe, it, expect } from 'vitest';
import { avg, stdev, computeMonthlyReturns, computeMetrics } from '../src/services/metrics';
import type { EquityCurvePoint } from '../src/types/backtest';

const pt = (date: string, equity: number): EquityCurvePoint => ({
  date,
  equity,
  cash: 0,
  grossExposure: equity,
  leverage: 1,
  drawdown: 0,
  holdings: [],
});

describe('stat helpers', () => {
  it('avg', () => {
    expect(avg([1, 2, 3, 4])).toBe(2.5);
    expect(avg([])).toBe(0);
  });
  it('sample stdev', () => {
    expect(stdev([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2.138, 2);
    expect(stdev([5])).toBe(0);
  });
});

describe('computeMonthlyReturns', () => {
  it('computes month-over-month from month-end equity', () => {
    const curve = [pt('2020-01-31', 100), pt('2020-02-28', 110), pt('2020-03-31', 99)];
    const rets = computeMonthlyReturns(curve);
    expect(rets).toHaveLength(2);
    expect(rets[0]).toBeCloseTo(0.1, 6);
    expect(rets[1]).toBeCloseTo(-0.1, 6);
  });
});

describe('computeMetrics', () => {
  it('total return and zero drawdown for a monotonic curve', () => {
    const curve = [pt('2020-01-02', 100), pt('2020-01-03', 110), pt('2020-01-06', 121)];
    const m = computeMetrics(curve, [], false, null);
    expect(m.totalReturn).toBeCloseTo(0.21, 6);
    expect(m.finalEquity).toBe(121);
    expect(m.maxDrawdown).toBeCloseTo(0, 6);
  });

  it('captures the deepest drawdown', () => {
    const curve = [pt('2020-01-02', 100), pt('2020-01-03', 120), pt('2020-01-06', 90), pt('2020-01-07', 150)];
    const m = computeMetrics(curve, [], false, null);
    expect(m.maxDrawdown).toBeCloseTo(-0.25, 6); // 90 vs peak 120
    expect(m.finalEquity).toBe(150);
    expect(m.maxDdDays).toBeGreaterThanOrEqual(1);
  });

  it('passes through liquidation flags', () => {
    const curve = [pt('2020-01-02', 100), pt('2020-01-03', 50)];
    const m = computeMetrics(curve, [], true, '2020-01-03');
    expect(m.liquidated).toBe(true);
    expect(m.liquidatedAt).toBe('2020-01-03');
  });
});
