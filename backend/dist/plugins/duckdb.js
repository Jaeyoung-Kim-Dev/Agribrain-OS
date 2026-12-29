"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const fastify_plugin_1 = __importDefault(require("fastify-plugin"));
const node_api_1 = require("@duckdb/node-api");
const duckdbPlugin = async (fastify) => {
    const instance = await node_api_1.DuckDBInstance.create(':memory:');
    const csvPath = node_path_1.default.resolve(process.cwd(), 'data/field_telemetry.csv');
    let isReady = false;
    let rowCount = 0;
    async function query(sql) {
        const start = performance.now();
        const conn = await instance.connect();
        try {
            const reader = await conn.runAndReadAll(sql);
            const rows = reader.getRowObjects();
            const durationMs = Number((performance.now() - start).toFixed(2));
            return { rows, durationMs };
        }
        finally {
            conn.closeSync();
        }
    }
    if (node_fs_1.default.existsSync(csvPath)) {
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
        const countRes = await query('SELECT COUNT(*)::INTEGER AS cnt FROM telemetry;');
        rowCount = countRes.rows[0]?.cnt ?? 0;
        isReady = true;
        fastify.log.info(`DuckDB loaded ${rowCount.toLocaleString()} telemetry rows in ${countRes.durationMs}ms`);
    }
    else {
        fastify.log.warn(`Telemetry CSV not found at ${csvPath}. Run "npm run gen:telemetry" first.`);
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
exports.default = (0, fastify_plugin_1.default)(duckdbPlugin, { name: 'duckdb' });
//# sourceMappingURL=duckdb.js.map