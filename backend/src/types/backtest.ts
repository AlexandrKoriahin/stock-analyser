export type Weighting = 'EQUAL' | 'MCAP';
export type RebalanceTrigger =
  | 'ON_COMPOSITION_CHANGE'
  | 'WEEKLY'
  | 'MONTHLY'
  | 'QUARTERLY'
  | 'YEARLY';
export type TradeAction = 'BUY' | 'SELL' | 'REBAL';
export type TradeReason = 'TOPN_ENTRY' | 'TOPN_EXIT' | 'WEIGHT_REBAL' | 'LIQUIDATION';

export interface BacktestParams {
  // Universe / strategy
  topN: number; // 1..10
  weighting: Weighting; // default EQUAL

  // Period
  startDate: string; // ISO "YYYY-MM-DD"
  endDate: string;

  // Capital
  initialCapital: number; // USD

  // Leverage
  leverage: number; // 0.5..5.0 step 0.25
  borrowRateAnnualPct: number; // % annual on borrowed portion

  // Rebalance
  rebalanceTrigger: RebalanceTrigger;
  // Ratchet: re-lever to target only when equity is above the last rebalance's
  // equity (add profit, never cut into drawdowns). No-op-ish at leverage <= 1.
  profitOnlyRebalance: boolean;

  // Costs
  feeBpsPerTrade: number; // default 5

  // Risk
  liquidationEnabled: boolean; // default false
  maintenanceMarginPct: number; // default 25

  // Misc
  benchmarkTicker: string; // default SPY
  label?: string;
}

export interface HoldingPoint {
  ticker: string;
  shares: number;
  value: number;
  weight: number; // value / grossExposure
}

export interface EquityCurvePoint {
  date: string;
  equity: number;
  cash: number;
  grossExposure: number;
  leverage: number;
  drawdown: number; // <= 0
  holdings: HoldingPoint[];
}

export interface TradeRecord {
  date: string;
  ticker: string;
  action: TradeAction;
  shares: number;
  price: number;
  notional: number;
  feeBps: number;
  reason: TradeReason;
}

export interface BacktestStats {
  finalEquity: number;
  totalReturn: number;
  cagr: number;
  maxDrawdown: number; // negative
  maxDdDays: number;
  avgDdDays: number;
  sharpe: number;
  sortino: number;
  volatilityAnnual: number;
  bestMonth: number;
  worstMonth: number;
  pctPositiveMonths: number;
  turnoverAnnual: number;
  numRebalances: number;
  liquidated: boolean;
  liquidatedAt: string | null;
}

export interface BacktestResult {
  runId: string;
  params: BacktestParams;
  equityCurve: EquityCurvePoint[];
  benchmarkCurve: Array<{ date: string; value: number }>;
  trades: TradeRecord[];
  stats: BacktestStats;
  warnings: string[];
}

export interface RunSummary {
  runId: string;
  label: string | null;
  createdAt: string;
  params: BacktestParams;
  summary: {
    finalEquity: number;
    cagr: number;
    maxDrawdown: number;
    sharpe: number;
    liquidated: boolean;
  };
}
