// Mirror of backend/src/types/backtest.ts (kept in sync manually across the API boundary).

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
  topN: number;
  weighting: Weighting;
  startDate: string;
  endDate: string;
  initialCapital: number;
  leverage: number;
  borrowRateAnnualPct: number;
  rebalanceTrigger: RebalanceTrigger;
  profitOnlyRebalance: boolean;
  feeBpsPerTrade: number;
  liquidationEnabled: boolean;
  maintenanceMarginPct: number;
  benchmarkTicker: string;
  label?: string;
}

export interface HoldingPoint {
  ticker: string;
  shares: number;
  value: number;
  weight: number;
}

export interface EquityCurvePoint {
  date: string;
  equity: number;
  cash: number;
  grossExposure: number;
  leverage: number;
  drawdown: number;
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
  maxDrawdown: number;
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

export interface InstrumentDTO {
  ticker: string;
  name: string;
  sector: string | null;
  isActive: boolean;
}
