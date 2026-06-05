import { prisma } from '../db';
import type { InstrumentDTO, PriceMatrix, SnapshotMap } from '../types/domain';

export function toDateStr(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function toUtcDate(s: string): Date {
  return new Date(`${s}T00:00:00.000Z`);
}

function daysBetween(aStr: string, bStr: string): number {
  const a = toUtcDate(aStr).getTime();
  const b = toUtcDate(bStr).getTime();
  return Math.abs(b - a) / 86_400_000;
}

interface Cache {
  instruments: InstrumentDTO[];
  idToTicker: Map<number, string>;
  // ticker -> (dateStr -> close)
  priceByTicker: Map<string, Map<string, number>>;
  // ticker -> sorted dateStr[]
  priceDatesByTicker: Map<string, string[]>;
  // snapshotDate -> [ticker ordered by rank]
  snapshotMap: SnapshotMap;
  // snapshotDate -> (ticker -> marketCap)
  snapshotMcap: Map<string, Map<string, number>>;
  sortedSnapshotDates: string[];
}

let cachePromise: Promise<Cache> | null = null;

async function buildCache(): Promise<Cache> {
  const instrumentRows = await prisma.instrument.findMany();
  const idToTicker = new Map<number, string>();
  for (const r of instrumentRows) idToTicker.set(r.id, r.ticker);

  const instruments: InstrumentDTO[] = instrumentRows
    .map((r) => ({ ticker: r.ticker, name: r.name, sector: r.sector, isActive: r.isActive }))
    .sort((a, b) => a.ticker.localeCompare(b.ticker));

  const priceRows = await prisma.price.findMany({
    select: { instrumentId: true, date: true, close: true },
  });
  const priceByTicker = new Map<string, Map<string, number>>();
  for (const p of priceRows) {
    const ticker = idToTicker.get(p.instrumentId);
    if (!ticker) continue;
    let series = priceByTicker.get(ticker);
    if (!series) {
      series = new Map();
      priceByTicker.set(ticker, series);
    }
    series.set(toDateStr(p.date), p.close);
  }
  const priceDatesByTicker = new Map<string, string[]>();
  for (const [ticker, series] of priceByTicker) {
    priceDatesByTicker.set(ticker, [...series.keys()].sort());
  }

  const snapRows = await prisma.topNSnapshot.findMany({
    orderBy: [{ date: 'asc' }, { rank: 'asc' }],
    select: { date: true, rank: true, instrumentId: true, marketCap: true },
  });
  const snapshotMap: SnapshotMap = new Map();
  const snapshotMcap = new Map<string, Map<string, number>>();
  for (const s of snapRows) {
    const ticker = idToTicker.get(s.instrumentId);
    if (!ticker) continue;
    const ds = toDateStr(s.date);
    let arr = snapshotMap.get(ds);
    if (!arr) {
      arr = [];
      snapshotMap.set(ds, arr);
    }
    arr.push(ticker); // already rank-ordered by the query
    let mc = snapshotMcap.get(ds);
    if (!mc) {
      mc = new Map();
      snapshotMcap.set(ds, mc);
    }
    mc.set(ticker, s.marketCap);
  }
  const sortedSnapshotDates = [...snapshotMap.keys()].sort();

  return {
    instruments,
    idToTicker,
    priceByTicker,
    priceDatesByTicker,
    snapshotMap,
    snapshotMcap,
    sortedSnapshotDates,
  };
}

function getCache(): Promise<Cache> {
  if (!cachePromise) cachePromise = buildCache();
  return cachePromise;
}

export function clearCache(): void {
  cachePromise = null;
}

export async function loadInstruments(): Promise<InstrumentDTO[]> {
  return (await getCache()).instruments;
}

export async function getSnapshots(): Promise<{
  map: SnapshotMap;
  mcapByDate: Map<string, Map<string, number>>;
  sortedDates: string[];
}> {
  const c = await getCache();
  return { map: c.snapshotMap, mcapByDate: c.snapshotMcap, sortedDates: c.sortedSnapshotDates };
}

/** Canonical trading calendar = the benchmark's price dates, restricted to [start, end]. */
export async function getTradingDates(
  start: string,
  end: string,
  benchmarkTicker = 'SPY',
): Promise<string[]> {
  const c = await getCache();
  const cal = c.priceDatesByTicker.get(benchmarkTicker) ?? unionOfAllDates(c);
  return cal.filter((d) => d >= start && d <= end);
}

function unionOfAllDates(c: Cache): string[] {
  const set = new Set<string>();
  for (const dates of c.priceDatesByTicker.values()) for (const d of dates) set.add(d);
  return [...set].sort();
}

/** Build date -> ticker -> close, forward-filling gaps of <= 7 calendar days. */
export async function loadPricesMatrix(
  tickers: string[],
  tradingDates: string[],
): Promise<PriceMatrix> {
  const c = await getCache();
  const matrix: PriceMatrix = new Map();
  for (const d of tradingDates) matrix.set(d, new Map());

  for (const ticker of tickers) {
    const series = c.priceByTicker.get(ticker);
    if (!series) continue;
    let lastVal: number | undefined;
    let lastActualDate: string | undefined;
    for (const d of tradingDates) {
      const actual = series.get(d);
      if (actual !== undefined) {
        lastVal = actual;
        lastActualDate = d;
        matrix.get(d)!.set(ticker, actual);
      } else if (lastVal !== undefined && lastActualDate && daysBetween(lastActualDate, d) <= 7) {
        matrix.get(d)!.set(ticker, lastVal);
      }
    }
  }
  return matrix;
}

/** Tickers that appear at rank <= topN in any snapshot within [start, end]. */
export async function getRelevantTickers(
  start: string,
  end: string,
  topN: number,
): Promise<string[]> {
  const c = await getCache();
  const set = new Set<string>();
  // Include the snapshot just before `start` too (it governs the opening composition).
  let priorDate: string | undefined;
  for (const ds of c.sortedSnapshotDates) {
    if (ds < start) priorDate = ds;
  }
  const relevantDates = c.sortedSnapshotDates.filter(
    (ds) => (ds >= start && ds <= end) || ds === priorDate,
  );
  for (const ds of relevantDates) {
    const comp = c.snapshotMap.get(ds) ?? [];
    for (const t of comp.slice(0, topN)) set.add(t);
  }
  return [...set];
}

/** Benchmark curve normalized so value[0] = initialCapital (no leverage). */
export async function loadBenchmark(
  ticker: string,
  tradingDates: string[],
  initialCapital: number,
): Promise<Array<{ date: string; value: number }>> {
  const c = await getCache();
  const series = c.priceByTicker.get(ticker);
  if (!series || tradingDates.length === 0) return [];
  // Anchor on the first trading date that has a price.
  let base: number | undefined;
  for (const d of tradingDates) {
    const v = series.get(d);
    if (v !== undefined) {
      base = v;
      break;
    }
  }
  if (base === undefined) return [];
  const out: Array<{ date: string; value: number }> = [];
  let last = base;
  for (const d of tradingDates) {
    const v = series.get(d);
    if (v !== undefined) last = v;
    out.push({ date: d, value: (last / base) * initialCapital });
  }
  return out;
}
