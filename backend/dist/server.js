"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fastify_1 = __importDefault(require("fastify"));
const cors_1 = __importDefault(require("@fastify/cors"));
const dotenv_1 = __importDefault(require("dotenv"));
const prisma_js_1 = __importDefault(require("./plugins/prisma.js"));
const duckdb_js_1 = __importDefault(require("./plugins/duckdb.js"));
const mongo_js_1 = __importDefault(require("./plugins/mongo.js"));
const health_js_1 = require("./routes/health.js");
const analytics_js_1 = require("./routes/analytics.js");
const operations_js_1 = require("./routes/operations.js");
const agent_js_1 = require("./routes/agent.js");
dotenv_1.default.config();
async function buildServer() {
    const app = (0, fastify_1.default)({
        logger: true,
    });
    await app.register(cors_1.default, {
        origin: process.env.FRONTEND_URL || 'http://localhost:5173',
        credentials: true,
    });
    await app.register(prisma_js_1.default);
    await app.register(duckdb_js_1.default);
    await app.register(mongo_js_1.default);
    await app.register(health_js_1.healthRoutes, { prefix: '/api/v1' });
    await app.register(analytics_js_1.analyticsRoutes, { prefix: '/api/v1' });
    await app.register(operations_js_1.operationsRoutes, { prefix: '/api/v1' });
    await app.register(agent_js_1.agentRoutes, { prefix: '/api/v1' });
    return app;
}
async function start() {
    const app = await buildServer();
    const port = Number(process.env.PORT) || 4000;
    try {
        await app.listen({ port, host: '0.0.0.0' });
    }
    catch (err) {
        app.log.error(err);
        process.exit(1);
    }
}
start();
//# sourceMappingURL=server.js.map