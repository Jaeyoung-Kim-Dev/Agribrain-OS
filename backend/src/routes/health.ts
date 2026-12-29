import fs from 'node:fs';
import path from 'node:path';
import { FastifyPluginAsync } from 'fastify';

export const healthRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/health', async (_request, reply) => {
    // Verify PostgreSQL connectivity
    await fastify.prisma.$queryRaw`SELECT 1`;

    const telemetryPath = path.resolve(
      process.cwd(),
      'data/field_telemetry.csv',
    );
    const telemetryDatasetReady = fs.existsSync(telemetryPath);

    return reply.send({
      status: 'ok',
      timestamp: new Date().toISOString(),
      services: {
        postgres: 'connected',
        telemetryDatasetReady,
      },
    });
  });
};
