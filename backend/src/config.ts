import 'dotenv/config';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
// backend/src -> project root
export const PROJECT_ROOT = path.resolve(here, '..', '..');
export const DATA_DIR = path.join(PROJECT_ROOT, 'data');
export const SEED_DIR = path.join(DATA_DIR, 'seed');
export const DB_PATH = path.join(DATA_DIR, 'db.sqlite');

export const config = {
  port: Number(process.env.PORT ?? 3001),
  host: process.env.HOST ?? '127.0.0.1',
  logLevel: process.env.LOG_LEVEL ?? 'info',
  // Earliest date we have data for (spec §9.1)
  dataMinDate: '2010-01-01',
} as const;
