import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../db';
import { simulate } from '../services/backtest-engine';
import type { BacktestParams, RunSummary } from '../types/backtest';

const ListQuery = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(20),
  offset: z.coerce.number().int().min(0).default(0),
  sortBy: z.enum(['createdAt', 'cagr', 'maxDrawdown', 'sharpe', 'finalEquity']).default('createdAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
});

function toSummary(run: {
  id: string;
  label: string | null;
  createdAt: Date;
  paramsJson: string;
  finalEquity: number;
  cagr: number;
  maxDrawdown: number;
  sharpe: number;
  liquidated: boolean;
}): RunSummary {
  return {
    runId: run.id,
    label: run.label,
    createdAt: run.createdAt.toISOString(),
    params: JSON.parse(run.paramsJson) as BacktestParams,
    summary: {
      finalEquity: run.finalEquity,
      cagr: run.cagr,
      maxDrawdown: run.maxDrawdown,
      sharpe: run.sharpe,
      liquidated: run.liquidated,
    },
  };
}

function csvEscape(v: unknown): string {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function runRoutes(app: FastifyInstance) {
  app.get('/api/runs', async (req, reply) => {
    const parsed = ListQuery.safeParse(req.query);
    if (!parsed.success) {
      reply.code(400);
      return { error: 'Invalid query', details: parsed.error.flatten() };
    }
    const { limit, offset, sortBy, order } = parsed.data;
    const [rows, total] = await Promise.all([
      prisma.backtestRun.findMany({ orderBy: { [sortBy]: order }, take: limit, skip: offset }),
      prisma.backtestRun.count(),
    ]);
    return { runs: rows.map(toSummary), total };
  });

  app.get('/api/runs/:runId', async (req, reply) => {
    const { runId } = req.params as { runId: string };
    const run = await prisma.backtestRun.findUnique({ where: { id: runId } });
    if (!run) {
      reply.code(404);
      return { error: 'Run not found' };
    }
    const params = JSON.parse(run.paramsJson) as BacktestParams;
    const sim = await simulate(params); // deterministic re-derivation
    return { runId: run.id, ...sim };
  });

  app.delete('/api/runs/:runId', async (req, reply) => {
    const { runId } = req.params as { runId: string };
    try {
      await prisma.backtestRun.delete({ where: { id: runId } });
      return { ok: true };
    } catch {
      reply.code(404);
      return { error: 'Run not found' };
    }
  });

  app.post('/api/runs/:runId/label', async (req, reply) => {
    const { runId } = req.params as { runId: string };
    const body = z.object({ label: z.string().max(100) }).safeParse(req.body);
    if (!body.success) {
      reply.code(400);
      return { error: 'Invalid body' };
    }
    try {
      const run = await prisma.backtestRun.update({
        where: { id: runId },
        data: { label: body.data.label },
      });
      return toSummary(run);
    } catch {
      reply.code(404);
      return { error: 'Run not found' };
    }
  });

  // Export equity curve or trades as CSV (spec §7.8; single CSV per part, Excel-friendly).
  app.get('/api/runs/:runId/export', async (req, reply) => {
    const { runId } = req.params as { runId: string };
    const part = (req.query as { part?: string }).part === 'trades' ? 'trades' : 'equity';
    const run = await prisma.backtestRun.findUnique({ where: { id: runId } });
    if (!run) {
      reply.code(404);
      return { error: 'Run not found' };
    }
    const params = JSON.parse(run.paramsJson) as BacktestParams;
    const sim = await simulate(params);

    let csv: string;
    if (part === 'trades') {
      const header = 'date,ticker,action,shares,price,notional,feeBps,reason';
      const lines = sim.trades.map((t) =>
        [t.date, t.ticker, t.action, t.shares, t.price, t.notional, t.feeBps, t.reason]
          .map(csvEscape)
          .join(','),
      );
      csv = `${header}\n${lines.join('\n')}\n`;
    } else {
      const header = 'date,equity,cash,grossExposure,leverage,drawdown';
      const lines = sim.equityCurve.map((p) =>
        [p.date, p.equity, p.cash, p.grossExposure, p.leverage, p.drawdown].map(csvEscape).join(','),
      );
      csv = `${header}\n${lines.join('\n')}\n`;
    }

    reply
      .header('Content-Type', 'text/csv')
      .header('Content-Disposition', `attachment; filename="run-${runId}-${part}.csv"`)
      .send(csv);
  });
}
