/**
 * Phase 1 data fetch (spec §5.2/§5.3) — pulls REAL data from Yahoo Finance.
 *
 * Uses Yahoo's public v8 chart endpoint directly (the npm `yahoo-finance2`
 * artifact installed here ships a broken build missing the chart module).
 *
 *  - prices.csv         : daily split-adjusted close for the universe + SPY
 *  - mcap-snapshots.csv : month-end market caps = close(monthEnd) * sharesOutstanding,
 *                         using current (split-adjusted) shares held constant. This is
 *                         the spec §5.3 synthesis approach; error is real share-count
 *                         drift only, which is fine for top-N *ranking*.
 *  - instruments.csv    : ticker metadata
 */
import fs from 'node:fs';
import path from 'node:path';
import { SEED_DIR, config } from '../config';
import { logger } from '../logger';
import { ALL_FETCH_ENTRIES, UNIVERSE, BENCHMARK } from '../services/universe';

// Current shares outstanding (billions, split-adjusted to today).
const SHARES_B: Record<string, number> = {
  AAPL: 15.0, MSFT: 7.43, GOOGL: 5.8, GOOG: 5.5, AMZN: 10.5, META: 2.55,
  TSLA: 3.19, NVDA: 24.6, 'BRK.B': 2.0, JPM: 2.86, JNJ: 2.41, V: 1.93,
  MA: 0.92, UNH: 0.92, XOM: 4.4, WMT: 8.04, PG: 2.35, HD: 0.99, BAC: 7.6,
  CVX: 1.8, PFE: 5.68, KO: 4.3, PEP: 1.37, DIS: 1.81, T: 7.17, VZ: 4.21,
  ORCL: 2.77, AVGO: 4.7, NFLX: 0.43, CSCO: 4.0, ABBV: 1.77, COST: 0.44, LLY: 0.95,
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const toDateStr = (d: Date) => d.toISOString().slice(0, 10);

interface PricePoint {
  date: Date;
  close: number; // split-adjusted
  adj: number | null; // split + dividend adjusted (reference)
}

async function fetchChart(symbol: string): Promise<PricePoint[]> {
  const p1 = Math.floor(new Date(config.dataMinDate).getTime() / 1000);
  const p2 = Math.floor(Date.now() / 1000);
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    symbol,
  )}?period1=${p1}&period2=${p2}&interval=1d`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const j = (await res.json()) as any;
  const r = j?.chart?.result?.[0];
  if (!r?.timestamp) throw new Error(j?.chart?.error ? JSON.stringify(j.chart.error) : 'no data');
  const ts: number[] = r.timestamp;
  const close: (number | null)[] = r.indicators.quote[0].close ?? [];
  const adj: (number | null)[] | undefined = r.indicators.adjclose?.[0]?.adjclose;
  const out: PricePoint[] = [];
  for (let i = 0; i < ts.length; i++) {
    const c = close[i];
    if (c == null) continue;
    out.push({ date: new Date(ts[i] * 1000), close: c, adj: adj?.[i] ?? null });
  }
  return out;
}

function writeCsv(file: string, header: string, rows: string[]): void {
  fs.writeFileSync(path.join(SEED_DIR, file), `${header}\n${rows.join('\n')}\n`, 'utf8');
}

async function main() {
  fs.mkdirSync(SEED_DIR, { recursive: true });
  logger.info(`Fetching ${ALL_FETCH_ENTRIES.length} symbols from Yahoo (from ${config.dataMinDate})...`);

  const priceRows: Array<{ ticker: string; date: string; close: number; adj: number | null }> = [];
  const mcapRows: Array<{ ticker: string; date: string; marketCap: number }> = [];
  const failed: string[] = [];

  for (const e of ALL_FETCH_ENTRIES) {
    try {
      const quotes = await fetchChart(e.yahoo);
      if (quotes.length === 0) {
        failed.push(e.ticker);
        continue;
      }
      for (const q of quotes) {
        priceRows.push({ ticker: e.ticker, date: toDateStr(q.date), close: q.close, adj: q.adj });
      }

      if (e.ticker !== BENCHMARK.ticker) {
        const shares = (SHARES_B[e.ticker] ?? 1) * 1e9;
        const byMonth = new Map<string, { date: string; close: number }>();
        for (const q of quotes) {
          const ym = toDateStr(q.date).slice(0, 7);
          byMonth.set(ym, { date: toDateStr(q.date), close: q.close }); // ascending -> last wins
        }
        for (const { date, close } of byMonth.values()) {
          mcapRows.push({ ticker: e.ticker, date, marketCap: close * shares });
        }
      }
      logger.info({ ticker: e.ticker, points: quotes.length }, 'fetched');
    } catch (err) {
      failed.push(e.ticker);
      logger.error({ ticker: e.ticker, err: String(err) }, 'fetch failed');
    }
    await sleep(200);
  }

  writeCsv(
    'instruments.csv',
    'ticker,name,sector,is_active',
    [...UNIVERSE, BENCHMARK].map((e) => `${e.ticker},${JSON.stringify(e.name)},${e.sector},true`),
  );

  priceRows.sort((a, b) => a.ticker.localeCompare(b.ticker) || a.date.localeCompare(b.date));
  writeCsv(
    'prices.csv',
    'ticker,date,close,close_unadjusted',
    priceRows.map((r) => `${r.ticker},${r.date},${r.close},${r.adj ?? ''}`),
  );

  mcapRows.sort((a, b) => a.date.localeCompare(b.date) || b.marketCap - a.marketCap);
  writeCsv(
    'mcap-snapshots.csv',
    'ticker,date,market_cap_usd',
    mcapRows.map((r) => `${r.ticker},${r.date},${Math.round(r.marketCap)}`),
  );

  logger.info({ prices: priceRows.length, mcaps: mcapRows.length, failedCount: failed.length }, `Wrote CSVs to ${SEED_DIR}`);
  if (failed.length) logger.warn({ failed }, 'some symbols failed — dataset is partial');
}

main().then(
  () => process.exit(0),
  (err) => {
    logger.error(err);
    process.exit(1);
  },
);
