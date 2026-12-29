"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.healthRoutes = void 0;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const healthRoutes = async (fastify) => {
    fastify.get('/health', async (_request, reply) => {
        // Verify PostgreSQL connectivity
        await fastify.prisma.$queryRaw `SELECT 1`;
        const telemetryPath = node_path_1.default.resolve(process.cwd(), 'data/field_telemetry.csv');
        const telemetryDatasetReady = node_fs_1.default.existsSync(telemetryPath);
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
exports.healthRoutes = healthRoutes;
//# sourceMappingURL=health.js.map