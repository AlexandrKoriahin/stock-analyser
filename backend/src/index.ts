import Fastify from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import fs from 'node:fs';
import path from 'node:path';
import { config, PROJECT_ROOT } from './config';
import { logger } from './logger';
import { instrumentRoutes } from './routes/instruments';
import { snapshotRoutes } from './routes/snapshots';
import { backtestRoutes } from './routes/backtest';
import { runRoutes } from './routes/runs';

async function main() {
  const app = Fastify({ logger });

  await app.register(cors, { origin: true });

  app.get('/api/health', async () => ({ ok: true, ts: new Date().toISOString() }));

  await app.register(instrumentRoutes);
  await app.register(snapshotRoutes);
  await app.register(backtestRoutes);
  await app.register(runRoutes);

  // Serve the built frontend in prod-like runs (npm run build && npm start).
  const distDir = path.join(PROJECT_ROOT, 'frontend', 'dist');
  if (fs.existsSync(distDir)) {
    await app.register(fastifyStatic, { root: distDir });
    app.setNotFoundHandler((req, reply) => {
      if (req.raw.url?.startsWith('/api')) {
        reply.code(404).send({ error: 'Not found' });
        return;
      }
      reply.sendFile('index.html');
    });
  }

  try {
    await app.listen({ port: config.port, host: config.host });
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

main();
