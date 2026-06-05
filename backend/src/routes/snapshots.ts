import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../db';
import { toUtcDate, toDateStr } from '../services/data-loader';

const QuerySchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  topN: z.coerce.number().int().min(1).max(20).default(10),
});

export async function snapshotRoutes(app: FastifyInstance) {
  app.get('/api/snapshots', async (req, reply) => {
    const parsed = QuerySchema.safeParse(req.query);
    if (!parsed.success) {
      reply.code(400);
      return { error: 'Invalid query', details: parsed.error.flatten() };
    }
    const { from, to, topN } = parsed.data;

    const rows = await prisma.topNSnapshot.findMany({
      where: {
        rank: { lte: topN },
        ...(from || to
          ? { date: { ...(from ? { gte: toUtcDate(from) } : {}), ...(to ? { lte: toUtcDate(to) } : {}) } }
          : {}),
      },
      orderBy: [{ date: 'asc' }, { rank: 'asc' }],
      include: { instrument: { select: { ticker: true } } },
    });

    const byDate = new Map<string, Array<{ rank: number; ticker: string; marketCap: number }>>();
    for (const r of rows) {
      const ds = toDateStr(r.date);
      let arr = byDate.get(ds);
      if (!arr) {
        arr = [];
        byDate.set(ds, arr);
      }
      arr.push({ rank: r.rank, ticker: r.instrument.ticker, marketCap: r.marketCap });
    }

    return {
      snapshots: [...byDate.entries()].map(([date, holdings]) => ({ date, holdings })),
    };
  });
}
