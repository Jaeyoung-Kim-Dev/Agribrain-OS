import Fastify from 'fastify';
import cors from '@fastify/cors';
import dotenv from 'dotenv';
import prismaPlugin from './plugins/prisma.js';
import duckdbPlugin from './plugins/duckdb.js';
import mongoPlugin from './plugins/mongo.js';
import { healthRoutes } from './routes/health.js';
import { analyticsRoutes } from './routes/analytics.js';
import { operationsRoutes } from './routes/operations.js';
import { agentRoutes } from './routes/agent.js';

dotenv.config();

async function buildServer() {
  const app = Fastify({
    logger: true,
  });

  await app.register(cors, {
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
    credentials: true,
  });

  await app.register(prismaPlugin);
  await app.register(duckdbPlugin);
  await app.register(mongoPlugin);

  await app.register(healthRoutes, { prefix: '/api/v1' });
  await app.register(analyticsRoutes, { prefix: '/api/v1' });
  await app.register(operationsRoutes, { prefix: '/api/v1' });
  await app.register(agentRoutes, { prefix: '/api/v1' });

  return app;
}

async function start() {
  const app = await buildServer();
  const port = Number(process.env.PORT) || 4000;

  try {
    await app.listen({ port, host: '0.0.0.0' });
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

start();
