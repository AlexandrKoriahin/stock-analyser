import { PrismaClient } from '@prisma/client';
import { DB_PATH } from './config';

// Override the datasource URL with an absolute path so the client works
// regardless of the current working directory (spec uses data/db.sqlite at root).
export const prisma = new PrismaClient({
  datasources: { db: { url: `file:${DB_PATH}` } },
});
