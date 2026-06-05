import type { FastifyInstance } from 'fastify';
import { loadInstruments } from '../services/data-loader';

export async function instrumentRoutes(app: FastifyInstance) {
  app.get('/api/instruments', async () => {
    const instruments = await loadInstruments();
    return { instruments };
  });
}
