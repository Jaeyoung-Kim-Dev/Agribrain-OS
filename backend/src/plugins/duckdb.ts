import fs from 'node:fs';
import path from 'node:path';
import fp from 'fastify-plugin';
import { FastifyPluginAsync } from 'fastify';
import { DuckDBInstance } from '@duckdb/node-api';

export interface DuckDbService {
  query<T extends Record<string, unknown>>(
    sql: string,
  ): Promise<{ rows: T[]; durationMs: number }>;
  isReady: boolean;
  rowCount: number;
}

declare module 'fastify' {
  interface FastifyInstance {
    duckdb: DuckDbService;
  }
}

const duckdbPlugin: FastifyPluginAsync = async (fastify) => {
  const instance = await DuckDBInstance.create(':memory:');
  const csvPath = path.resolve(process.cwd(), 'data/field_telemetry.csv');

  let isReady = false;
  let rowCount = 0;

  async function query<T extends Record<string, unknown>>(
    sql: string,
  ): Promise<{ rows: T[]; durationMs: number }> {
    const start = performance.now();
    const conn = await instance.connect();
    try {
      const reader = await conn.runAndReadAll(sql);
      const rows = reader.getRowObjects() as unknown as T[];
      const durationMs = Number((performance.now() - start).toFixed(2));
      return { rows, durationMs };
    } finally {
      conn.closeSync();
    }
  }

  if (fs.existsSync(csvPath)) {
    const escapedPath = csvPath.replace(/'/g, "''");
    await query(`
      CREATE TABLE telemetry AS
      SELECT
        reading_id::INTEGER AS reading_id,
        field_code::VARCHAR AS field_code,
        zone_id::VARCHAR AS zone_id,
        recorded_at::TIMESTAMP AS recorded_at,
        soil_moisture_pct::DOUBLE AS soil_moisture_pct,
        nitrogen_ppm::DOUBLE AS nitrogen_ppm,
        spray_volume_l_ha::DOUBLE AS spray_volume_l_ha,
        ndvi_score::DOUBLE AS ndvi_score,
        temp_c::DOUBLE AS temp_c
      FROM read_csv_auto('${escapedPath}');
    `);

    const countRes = await query<{ cnt: number }>(
      'SELECT COUNT(*)::INTEGER AS cnt FROM telemetry;',
    );
    rowCount = countRes.rows[0]?.cnt ?? 0;
    isReady = true;
    fastify.log.info(
      `DuckDB loaded ${rowCount.toLocaleString()} telemetry rows in ${countRes.durationMs}ms`,
    );
  } else {
    fastify.log.warn(
      `Telemetry CSV not found at ${csvPath}. Run "npm run gen:telemetry" first.`,
    );
  }

  fastify.decorate('duckdb', {
    query,
    isReady,
    rowCount,
  });

  fastify.addHook('onClose', async () => {
    instance.closeSync();
  });
};

export default fp(duckdbPlugin, { name: 'duckdb' });
