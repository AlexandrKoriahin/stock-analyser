import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../db';
import { config } from '../config';
import { simulate } from '../services/backtest-engine';
import type { BacktestParams } from '../types/backtest';

export const BacktestParamsSchema = z
  .object({
    topN: z.number().int().min(1).max(10),
    weighting: z.enum(['EQUAL', 'MCAP']).default('EQUAL'),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    initialCapital: z.number().positive().max(1e9),
    leverage: z.number().min(0.5).max(5.0),
    borrowRateAnnualPct: z.number().min(0).max(30).default(5.5),
    rebalanceTrigger: z
      .enum(['ON_COMPOSITION_CHANGE', 'WEEKLY', 'MONTHLY', 'QUARTERLY', 'YEARLY'])
      .default('MONTHLY'),
    profitOnlyRebalance: z.boolean().default(false),
    feeBpsPerTrade: z.number().min(0).max(100).default(5),
    liquidationEnabled: z.boolean().default(false),
    maintenanceMarginPct: z.number().min(5).max(50).default(25),
    benchmarkTicker: z.string().default('SPY'),
    label: z.string().max(100).optional(),
  })
  .refine((d) => new Date(d.endDate) > new Date(d.startDate), {
    message: 'endDate must be after startDate',
  })
  .refine((d) => new Date(d.startDate) >= new Date(config.dataMinDate), {
    message: `startDate must be >= ${config.dataMinDate} (data limit)`,
  });

export async function persistRun(params: BacktestParams, stats: import('../types/backtest').BacktestStats) {
  return prisma.backtestRun.create({
    data: {
      label: params.label ?? null,
      paramsJson: JSON.stringify(params),
      finalEquity: stats.finalEquity,
      totalReturn: stats.totalReturn,
      cagr: stats.cagr,
      maxDrawdown: stats.maxDrawdown,
      maxDdDays: stats.maxDdDays,
      sharpe: stats.sharpe,
      volatility: stats.volatilityAnnual,
      turnover: stats.turnoverAnnual,
      liquidated: stats.liquidated,
      liquidatedAt: stats.liquidatedAt ? new Date(stats.liquidatedAt) : null,
    },
  });
}

export async function backtestRoutes(app: FastifyInstance) {
  app.post('/api/backtest', async (req, reply) => {
    const parsed = BacktestParamsSchema.safeParse(req.body);
    if (!parsed.success) {
      reply.code(400);
      return { error: 'Invalid parameters', details: parsed.error.flatten() };
    }
    const params = parsed.data as BacktestParams;

    try {
      const sim = await simulate(params);
      const run = await persistRun(params, sim.stats);
      return { runId: run.id, ...sim };
    } catch (err) {
      req.log.error(err);
      reply.code(500);
      return { error: 'Engine error', message: String(err instanceof Error ? err.message : err) };
    }
  });
}
