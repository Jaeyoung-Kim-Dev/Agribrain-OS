import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';

interface FieldMetricRow extends Record<string, unknown> {
  field_code: string;
  reading_count: number;
  avg_moisture: number;
  min_moisture: number;
  avg_nitrogen: number;
  max_nitrogen: number;
  avg_spray_vol: number;
  avg_ndvi: number;
  avg_temp_c: number;
}

interface DailyTrendRow extends Record<string, unknown> {
  day: string;
  avg_moisture: number;
  avg_nitrogen: number;
  avg_ndvi: number;
}

export const analyticsRoutes: FastifyPluginAsync = async (fastify) => {
  // GET /api/v1/analytics/overview
  fastify.get('/analytics/overview', async (_request, reply) => {
    if (!fastify.duckdb.isReady) {
      return reply.status(503).send({
        message:
          'DuckDB telemetry table is not initialized. Run npm run gen:telemetry.',
      });
    }

    const { rows, durationMs } = await fastify.duckdb.query<FieldMetricRow>(`
      SELECT
        field_code,
        COUNT(*)::INTEGER AS reading_count,
        ROUND(AVG(soil_moisture_pct), 2) AS avg_moisture,
        ROUND(MIN(soil_moisture_pct), 2) AS min_moisture,
        ROUND(AVG(nitrogen_ppm), 2) AS avg_nitrogen,
        ROUND(MAX(nitrogen_ppm), 2) AS max_nitrogen,
        ROUND(AVG(spray_volume_l_ha), 2) AS avg_spray_vol,
        ROUND(AVG(ndvi_score), 3) AS avg_ndvi,
        ROUND(AVG(temp_c), 1) AS avg_temp_c
      FROM telemetry
      GROUP BY field_code
      ORDER BY field_code ASC;
    `);

    const fieldsMetadata = await fastify.prisma.field.findMany({
      orderBy: { code: 'asc' },
    });
    const metaByCode = new Map(fieldsMetadata.map((f) => [f.code, f]));

    const enriched = rows.map((row) => {
      const meta = metaByCode.get(row.field_code);
      const anomalies: string[] = [];

      if (row.avg_moisture < 20) {
        anomalies.push(`DROUGHT_STRESS (${row.avg_moisture}% moisture)`);
      }
      if (row.avg_nitrogen > 65) {
        anomalies.push(`NITROGEN_EXCESS (${row.avg_nitrogen} ppm)`);
      }
      if (row.avg_ndvi < 0.58) {
        anomalies.push(`LOW_CANOPY_VIGOR (NDVI ${row.avg_ndvi})`);
      }

      return {
        fieldCode: row.field_code,
        fieldName: meta?.name ?? row.field_code,
        cropType: meta?.cropType ?? 'Unknown',
        areaHectares: meta?.areaHectares ?? 0,
        readingCount: row.reading_count,
        avgMoisture: row.avg_moisture,
        minMoisture: row.min_moisture,
        avgNitrogen: row.avg_nitrogen,
        maxNitrogen: row.max_nitrogen,
        avgSprayVol: row.avg_spray_vol,
        avgNdvi: row.avg_ndvi,
        avgTempC: row.avg_temp_c,
        healthStatus: anomalies.length > 0 ? 'ATTENTION_REQUIRED' : 'OPTIMAL',
        anomalies,
      };
    });

    return reply.send({
      engine: 'DuckDB In-Memory OLAP',
      totalRowsScanned: fastify.duckdb.rowCount,
      queryDurationMs: durationMs,
      fields: enriched,
    });
  });

  // GET /api/v1/analytics/fields/:code/timeseries
  fastify.get('/analytics/fields/:code/timeseries', async (request, reply) => {
    const paramsSchema = z.object({
      code: z.string().regex(/^FLD-\d{2}$/),
    });
    const parsed = paramsSchema.safeParse(request.params);
    if (!parsed.success) {
      return reply
        .status(400)
        .send({ message: 'Invalid field code format (expected FLD-01).' });
    }

    const { code } = parsed.data;
    const { rows, durationMs } = await fastify.duckdb.query<DailyTrendRow>(`
      SELECT
        STRFTIME(DATE_TRUNC('day', recorded_at), '%Y-%m-%d') AS day,
        ROUND(AVG(soil_moisture_pct), 2) AS avg_moisture,
        ROUND(AVG(nitrogen_ppm), 2) AS avg_nitrogen,
        ROUND(AVG(ndvi_score), 3) AS avg_ndvi
      FROM telemetry
      WHERE field_code = '${code}'
      GROUP BY 1
      ORDER BY 1 ASC;
    `);

    return reply.send({
      fieldCode: code,
      queryDurationMs: durationMs,
      points: rows.map((r) => ({
        day: r.day,
        avgMoisture: r.avg_moisture,
        avgNitrogen: r.avg_nitrogen,
        avgNdvi: r.avg_ndvi,
      })),
    });
  });
};
