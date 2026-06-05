import type {
  BacktestParams,
  BacktestResult,
  EquityCurvePoint,
  HoldingPoint,
  TradeAction,
  TradeReason,
  TradeRecord,
  RebalanceTrigger,
} from '../types/backtest';
import { computeMetrics } from './metrics';
import { computeWeights, getGoverningSnapshotDate, getTopNAt } from './universe';
import {
  getRelevantTickers,
  getSnapshots,
  getTradingDates,
  loadBenchmark,
  loadPricesMatrix,
} from './data-loader';

export type SimResult = Omit<BacktestResult, 'runId'>;

function firstIdxOnOrAfter(dates: string[], target: string): number {
  let lo = 0;
  let hi = dates.length - 1;
  let res = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (dates[mid] >= target) {
      res = mid;
      hi = mid - 1;
    } else lo = mid + 1;
  }
  return res;
}

/** Spec §6.4. Snapshot/period boundaries are mapped onto real trading days. */
export function computeRebalanceDates(
  tradingDates: string[],
  trigger: RebalanceTrigger,
  snapshotDates: string[],
): Set<string> {
  const set = new Set<string>();
  if (trigger === 'ON_COMPOSITION_CHANGE') {
    for (const sd of snapshotDates) {
      const idx = firstIdxOnOrAfter(tradingDates, sd);
      if (idx >= 0) set.add(tradingDates[idx]);
    }
    return set;
  }
  let lastKey = '';
  for (const d of tradingDates) {
    let key = '';
    if (trigger === 'WEEKLY') key = String(weekBucket(d));
    else if (trigger === 'MONTHLY') key = d.slice(0, 7);
    else if (trigger === 'QUARTERLY') key = `${d.slice(0, 4)}Q${Math.floor((Number(d.slice(5, 7)) - 1) / 3)}`;
    else key = d.slice(0, 4); // YEARLY
    if (key !== lastKey) {
      set.add(d);
      lastKey = key;
    }
  }
  return set;
}

/** Monday-aligned week index for an ISO date string (1970-01-01 was a Thursday). */
function weekBucket(dateStr: string): number {
  const dayNum = Math.round(Date.parse(`${dateStr}T00:00:00Z`) / 86_400_000);
  return Math.floor((dayNum - 4) / 7);
}

function mkTrade(
  date: string,
  ticker: string,
  action: TradeAction,
  shares: number,
  price: number,
  reason: TradeReason,
  feeBps: number,
): TradeRecord {
  return { date, ticker, action, shares, price, notional: Math.abs(shares * price), feeBps, reason };
}

function snapshotHoldings(
  positions: Map<string, number>,
  priceOf: (t: string) => number | undefined,
  gross: number,
): HoldingPoint[] {
  const out: HoldingPoint[] = [];
  for (const [t, sh] of positions) {
    const p = priceOf(t);
    if (p === undefined) continue;
    const value = sh * p;
    out.push({ ticker: t, shares: sh, value, weight: gross > 0 ? value / gross : 0 });
  }
  out.sort((a, b) => b.value - a.value);
  return out;
}

export async function simulate(params: BacktestParams): Promise<SimResult> {
  const warnings: string[] = [];

  const tradingDates = await getTradingDates(params.startDate, params.endDate, params.benchmarkTicker);
  if (tradingDates.length < 2) {
    throw new Error('Not enough trading data in the selected date range.');
  }
  const lastAvailable = tradingDates[tradingDates.length - 1];
  if (lastAvailable < params.endDate) {
    warnings.push(`Data ends ${lastAvailable}; results are clamped to that date.`);
  }

  const { map: snapshotMap, mcapByDate, sortedDates: snapshotDates } = await getSnapshots();
  const rebalanceDates = computeRebalanceDates(tradingDates, params.rebalanceTrigger, snapshotDates);
  const relevantTickers = await getRelevantTickers(params.startDate, params.endDate, params.topN);
  const priceMap = await loadPricesMatrix(relevantTickers, tradingDates);

  const positions = new Map<string, number>(); // ticker -> shares
  let cash = params.initialCapital;
  const lastPrice = new Map<string, number>();
  const equityCurve: EquityCurvePoint[] = [];
  const trades: TradeRecord[] = [];
  let peakEquity = params.initialCapital;
  let lastRebalanceEquity = params.initialCapital; // ratchet reference (profit-only re-lever)
  let liquidated = false;
  let liquidatedAt: string | null = null;
  const droppedTickers = new Set<string>();

  const feeRate = params.feeBpsPerTrade / 10_000;
  const dailyBorrow = params.borrowRateAnnualPct / 100 / 365;

  for (let i = 0; i < tradingDates.length; i++) {
    const date = tradingDates[i];
    const prices = priceMap.get(date)!;
    for (const [t, p] of prices) lastPrice.set(t, p);
    const priceOf = (t: string): number | undefined => prices.get(t) ?? lastPrice.get(t);

    // 3a. Mark-to-market
    let grossExposure = 0;
    for (const [t, sh] of positions) {
      const p = priceOf(t);
      if (p !== undefined) grossExposure += sh * p;
    }
    let equity = grossExposure + cash;

    // 3b. Borrow charge on the borrowed portion (negative cash)
    if (!liquidated && cash < 0) {
      const borrowFee = -cash * dailyBorrow;
      cash -= borrowFee;
      equity -= borrowFee;
    }

    // 3c. Liquidation check
    if (!liquidated && params.liquidationEnabled && grossExposure > 0) {
      if (equity / grossExposure < params.maintenanceMarginPct / 100) {
        for (const [t, sh] of positions) {
          const p = priceOf(t);
          if (p !== undefined && sh > 0) {
            const fee = sh * p * feeRate;
            cash += sh * p - fee;
            trades.push(mkTrade(date, t, 'SELL', sh, p, 'LIQUIDATION', params.feeBpsPerTrade));
          }
        }
        positions.clear();
        grossExposure = 0;
        equity = cash;
        liquidated = true;
        liquidatedAt = date;
        warnings.push(`Liquidated on ${date}: equity fell below ${params.maintenanceMarginPct}% of gross exposure.`);
      }
    }

    // 3d. Rebalance (i===0 always = initial deployment)
    // Ratchet gate: when profitOnlyRebalance is on, only act if equity is above
    // the equity at the last rebalance (add profit; never cut into drawdowns).
    const scheduled = i === 0 || rebalanceDates.has(date);
    const profitGateOpen = i === 0 || !params.profitOnlyRebalance || equity > lastRebalanceEquity;
    if (!liquidated && scheduled && profitGateOpen) {
      const targetRaw = getTopNAt(snapshotMap, snapshotDates, date, params.topN);
      const target = targetRaw.filter((t) => {
        const ok = priceOf(t) !== undefined;
        if (!ok) droppedTickers.add(t);
        return ok;
      });
      const targetSet = new Set(target);
      const currentSet = new Set(positions.keys());
      const compositionSame =
        target.length === currentSet.size && target.every((t) => currentSet.has(t));
      const skip = i !== 0 && params.rebalanceTrigger === 'ON_COMPOSITION_CHANGE' && compositionSame;

      if (!skip && target.length > 0) {
        const govDate = getGoverningSnapshotDate(snapshotDates, date);
        const mcaps = govDate ? mcapByDate.get(govDate) : undefined;
        const weights = computeWeights(target, params.weighting, mcaps);
        const targetGross = equity * params.leverage;

        for (const t of new Set<string>([...currentSet, ...targetSet])) {
          const p = priceOf(t);
          if (p === undefined) continue;
          const curShares = positions.get(t) ?? 0;
          const curNotional = curShares * p;
          const tgtNotional = targetSet.has(t) ? targetGross * (weights.get(t) ?? 0) : 0;
          const delta = tgtNotional - curNotional;
          if (Math.abs(delta) < 0.01) continue;

          const deltaShares = delta / p;
          const fee = Math.abs(delta) * feeRate;
          let action: TradeAction;
          let reason: TradeReason;
          if (curNotional === 0) {
            action = 'BUY';
            reason = 'TOPN_ENTRY';
          } else if (tgtNotional === 0) {
            action = 'SELL';
            reason = 'TOPN_EXIT';
          } else {
            action = 'REBAL';
            reason = 'WEIGHT_REBAL';
          }

          const newShares = curShares + deltaShares;
          if (Math.abs(newShares) < 1e-9) positions.delete(t);
          else positions.set(t, newShares);
          cash -= delta + fee;
          trades.push(mkTrade(date, t, action, Math.abs(deltaShares), p, reason, params.feeBpsPerTrade));
        }

        grossExposure = 0;
        for (const [t, sh] of positions) {
          const p = priceOf(t);
          if (p !== undefined) grossExposure += sh * p;
        }
        equity = grossExposure + cash;
      }
      lastRebalanceEquity = equity; // new ratchet baseline at this rebalance
    }

    // 3e. Equity floor (bankruptcy without liquidation, spec §9.2)
    if (equity < 0.01) equity = 0.01;

    if (equity > peakEquity) peakEquity = equity;
    const drawdown = peakEquity > 0 ? (equity - peakEquity) / peakEquity : 0;

    equityCurve.push({
      date,
      equity,
      cash,
      grossExposure,
      leverage: equity !== 0 ? grossExposure / equity : 0,
      drawdown,
      holdings: snapshotHoldings(positions, priceOf, grossExposure),
    });
  }

  if (droppedTickers.size > 0) {
    warnings.push(
      `No price near a rebalance for: ${[...droppedTickers].join(', ')} — skipped on those dates.`,
    );
  }

  const stats = computeMetrics(equityCurve, trades, liquidated, liquidatedAt);
  const benchmarkCurve = await loadBenchmark(params.benchmarkTicker, tradingDates, params.initialCapital);

  return { params, equityCurve, benchmarkCurve, trades, stats, warnings };
}
