/**
 * Phase 1 seed (spec §5.4): CSV -> SQLite, then compute the TopNSnapshot table.
 * Does NOT touch BacktestRun rows, so saved runs survive a re-seed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { prisma } from '../db';
import { SEED_DIR } from '../config';
import { logger } from '../logger';

const toUtcDate = (s: string) => new Date(`${s}T00:00:00.000Z`);

function parseCsv(file: string): string[][] {
  const text = fs.readFileSync(path.join(SEED_DIR, file), 'utf8').trim();
  const lines = text.split(/\r?\n/);
  lines.shift(); // header
  return lines.filter(Boolean).map(parseLine);
}

function parseLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQ) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else inQ = false;
      } else cur += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

async function batchInsert<T>(rows: T[], fn: (chunk: T[]) => Promise<unknown>, size = 1000) {
  for (let i = 0; i < rows.length; i += size) {
    await fn(rows.slice(i, i + size));
  }
}

async function seed() {
  for (const f of ['instruments.csv', 'prices.csv', 'mcap-snapshots.csv']) {
    if (!fs.existsSync(path.join(SEED_DIR, f))) {
      throw new Error(`Missing ${f} in ${SEED_DIR}. Run "npm run fetch" first.`);
    }
  }

  logger.info('Clearing existing market data (BacktestRun rows are preserved)...');
  await prisma.topNSnapshot.deleteMany();
  await prisma.marketCap.deleteMany();
  await prisma.price.deleteMany();
  await prisma.instrument.deleteMany();

  // 1. Instruments
  const instruments = parseCsv('instruments.csv'); // ticker,name,sector,is_active
  await prisma.instrument.createMany({
    data: instruments.map(([ticker, name, sector, isActive]) => ({
      ticker,
      name,
      sector: sector || null,
      isActive: isActive !== 'false',
    })),
  });
  const idByTicker = new Map<string, number>();
  for (const inst of await prisma.instrument.findMany({ select: { id: true, ticker: true } })) {
    idByTicker.set(inst.ticker, inst.id);
  }
  logger.info(`Inserted ${instruments.length} instruments`);

  // 2. Prices
  const priceRows = parseCsv('prices.csv'); // ticker,date,close,close_unadjusted
  const priceData = priceRows
    .filter(([t]) => idByTicker.has(t))
    .map(([ticker, date, close, closeUnadj]) => ({
      instrumentId: idByTicker.get(ticker)!,
      date: toUtcDate(date),
      close: Number(close),
      closeUnadj: closeUnadj ? Number(closeUnadj) : null,
    }));
  await batchInsert(priceData, (chunk) => prisma.price.createMany({ data: chunk }));
  logger.info(`Inserted ${priceData.length} prices`);

  // 3. Market caps
  const mcapRows = parseCsv('mcap-snapshots.csv'); // ticker,date,market_cap_usd
  const mcapData = mcapRows
    .filter(([t]) => idByTicker.has(t))
    .map(([ticker, date, mcap]) => ({
      instrumentId: idByTicker.get(ticker)!,
      date: toUtcDate(date),
      marketCap: Number(mcap),
    }));
  await batchInsert(mcapData, (chunk) => prisma.marketCap.createMany({ data: chunk }));
  logger.info(`Inserted ${mcapData.length} market caps`);

  // 4. Compute TopNSnapshot (top 20 by mcap on each snapshot date).
  const byDate = new Map<string, Array<{ instrumentId: number; marketCap: number }>>();
  for (const m of mcapData) {
    const ds = m.date.toISOString().slice(0, 10);
    let arr = byDate.get(ds);
    if (!arr) {
      arr = [];
      byDate.set(ds, arr);
    }
    arr.push({ instrumentId: m.instrumentId, marketCap: m.marketCap });
  }
  const snapData: Array<{ date: Date; rank: number; instrumentId: number; marketCap: number }> = [];
  for (const [ds, arr] of byDate) {
    arr.sort((a, b) => b.marketCap - a.marketCap);
    const top = arr.slice(0, 20);
    top.forEach((row, i) => {
      snapData.push({ date: toUtcDate(ds), rank: i + 1, instrumentId: row.instrumentId, marketCap: row.marketCap });
    });
  }
  await batchInsert(snapData, (chunk) => prisma.topNSnapshot.createMany({ data: chunk }));
  logger.info(`Computed ${snapData.length} TopNSnapshot rows across ${byDate.size} dates`);

  validate(byDate.size, priceData.length);
}

function validate(snapshotDates: number, priceCount: number) {
  const warnings: string[] = [];
  if (snapshotDates < 12) warnings.push(`only ${snapshotDates} snapshot dates — rotation resolution is coarse`);
  if (priceCount < 50_000) warnings.push(`only ${priceCount} price rows — dataset may be partial`);
  if (warnings.length) logger.warn({ warnings }, 'seed validation warnings');
  else logger.info('seed validation passed');
}

seed()
  .then(async () => {
    await prisma.$disconnect();
    logger.info('Seed complete.');
    process.exit(0);
  })
  .catch(async (err) => {
    logger.error(err);
    await prisma.$disconnect();
    process.exit(1);
  });
