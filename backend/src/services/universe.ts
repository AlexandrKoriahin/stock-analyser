import type { SnapshotMap } from '../types/domain';

export interface UniverseEntry {
  ticker: string; // canonical ticker stored in DB
  yahoo: string; // Yahoo Finance symbol
  name: string;
  sector: string;
}

// Tickers that were ever in the top-20 S&P 500 by market cap, 2010 -> present (spec §5.1).
// FB is served under META on Yahoo (history back to the 2012 IPO).
export const UNIVERSE: UniverseEntry[] = [
  { ticker: 'AAPL', yahoo: 'AAPL', name: 'Apple Inc.', sector: 'Technology' },
  { ticker: 'MSFT', yahoo: 'MSFT', name: 'Microsoft Corp.', sector: 'Technology' },
  { ticker: 'GOOGL', yahoo: 'GOOGL', name: 'Alphabet Inc. (A)', sector: 'Communication Services' },
  { ticker: 'GOOG', yahoo: 'GOOG', name: 'Alphabet Inc. (C)', sector: 'Communication Services' },
  { ticker: 'AMZN', yahoo: 'AMZN', name: 'Amazon.com Inc.', sector: 'Consumer Discretionary' },
  { ticker: 'META', yahoo: 'META', name: 'Meta Platforms Inc.', sector: 'Communication Services' },
  { ticker: 'TSLA', yahoo: 'TSLA', name: 'Tesla Inc.', sector: 'Consumer Discretionary' },
  { ticker: 'NVDA', yahoo: 'NVDA', name: 'NVIDIA Corp.', sector: 'Technology' },
  { ticker: 'BRK.B', yahoo: 'BRK-B', name: 'Berkshire Hathaway (B)', sector: 'Financials' },
  { ticker: 'JPM', yahoo: 'JPM', name: 'JPMorgan Chase & Co.', sector: 'Financials' },
  { ticker: 'JNJ', yahoo: 'JNJ', name: 'Johnson & Johnson', sector: 'Health Care' },
  { ticker: 'V', yahoo: 'V', name: 'Visa Inc.', sector: 'Financials' },
  { ticker: 'MA', yahoo: 'MA', name: 'Mastercard Inc.', sector: 'Financials' },
  { ticker: 'UNH', yahoo: 'UNH', name: 'UnitedHealth Group', sector: 'Health Care' },
  { ticker: 'XOM', yahoo: 'XOM', name: 'Exxon Mobil Corp.', sector: 'Energy' },
  { ticker: 'WMT', yahoo: 'WMT', name: 'Walmart Inc.', sector: 'Consumer Staples' },
  { ticker: 'PG', yahoo: 'PG', name: 'Procter & Gamble', sector: 'Consumer Staples' },
  { ticker: 'HD', yahoo: 'HD', name: 'Home Depot Inc.', sector: 'Consumer Discretionary' },
  { ticker: 'BAC', yahoo: 'BAC', name: 'Bank of America', sector: 'Financials' },
  { ticker: 'CVX', yahoo: 'CVX', name: 'Chevron Corp.', sector: 'Energy' },
  { ticker: 'PFE', yahoo: 'PFE', name: 'Pfizer Inc.', sector: 'Health Care' },
  { ticker: 'KO', yahoo: 'KO', name: 'Coca-Cola Co.', sector: 'Consumer Staples' },
  { ticker: 'PEP', yahoo: 'PEP', name: 'PepsiCo Inc.', sector: 'Consumer Staples' },
  { ticker: 'DIS', yahoo: 'DIS', name: 'Walt Disney Co.', sector: 'Communication Services' },
  { ticker: 'T', yahoo: 'T', name: 'AT&T Inc.', sector: 'Communication Services' },
  { ticker: 'VZ', yahoo: 'VZ', name: 'Verizon Communications', sector: 'Communication Services' },
  { ticker: 'ORCL', yahoo: 'ORCL', name: 'Oracle Corp.', sector: 'Technology' },
  { ticker: 'AVGO', yahoo: 'AVGO', name: 'Broadcom Inc.', sector: 'Technology' },
  { ticker: 'NFLX', yahoo: 'NFLX', name: 'Netflix Inc.', sector: 'Communication Services' },
  { ticker: 'CSCO', yahoo: 'CSCO', name: 'Cisco Systems', sector: 'Technology' },
  { ticker: 'ABBV', yahoo: 'ABBV', name: 'AbbVie Inc.', sector: 'Health Care' },
  { ticker: 'COST', yahoo: 'COST', name: 'Costco Wholesale', sector: 'Consumer Staples' },
  { ticker: 'LLY', yahoo: 'LLY', name: 'Eli Lilly & Co.', sector: 'Health Care' },
];

export const BENCHMARK = { ticker: 'SPY', yahoo: 'SPY', name: 'SPDR S&P 500 ETF', sector: 'Index' };

export const ALL_FETCH_ENTRIES: UniverseEntry[] = [...UNIVERSE, BENCHMARK];

/** Latest snapshot date on-or-before `date` (forward-fill), or null. */
export function getGoverningSnapshotDate(
  sortedSnapshotDates: string[],
  date: string,
): string | null {
  let lo = 0;
  let hi = sortedSnapshotDates.length - 1;
  let idx = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (sortedSnapshotDates[mid] <= date) {
      idx = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return idx < 0 ? null : sortedSnapshotDates[idx];
}

/** Most recent snapshot composition on-or-before `date`, truncated to top-N. */
export function getTopNAt(
  snapshotMap: SnapshotMap,
  sortedSnapshotDates: string[],
  date: string,
  topN: number,
): string[] {
  const sd = getGoverningSnapshotDate(sortedSnapshotDates, date);
  if (!sd) return [];
  return (snapshotMap.get(sd) ?? []).slice(0, topN);
}

/** Target weight fractions (sum to 1) for the given tickers under a weighting scheme. */
export function computeWeights(
  tickers: string[],
  weighting: 'EQUAL' | 'MCAP',
  mcaps: Map<string, number> | undefined,
): Map<string, number> {
  const weights = new Map<string, number>();
  if (tickers.length === 0) return weights;
  if (weighting === 'MCAP' && mcaps) {
    let total = 0;
    for (const t of tickers) total += mcaps.get(t) ?? 0;
    if (total > 0) {
      for (const t of tickers) weights.set(t, (mcaps.get(t) ?? 0) / total);
      return weights;
    }
  }
  const w = 1 / tickers.length;
  for (const t of tickers) weights.set(t, w);
  return weights;
}
