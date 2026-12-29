"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fastify_plugin_1 = __importDefault(require("fastify-plugin"));
const mongodb_1 = require("mongodb");
const mongoPlugin = async (fastify) => {
    const uri = process.env.MONGODB_URI || 'mongodb://localhost:27018/agribrain_logs';
    const client = new mongodb_1.MongoClient(uri);
    await client.connect();
    const db = client.db();
    await db.collection('agent_traces').createIndex({ createdAt: -1 });
    await db.collection('prompt_evals').createIndex({ createdAt: -1 });
    fastify.decorate('mongoDb', db);
    fastify.log.info(`Connected to MongoDB at ${uri}`);
    fastify.addHook('onClose', async () => {
        await client.close();
    });
};
exports.default = (0, fastify_plugin_1.default)(mongoPlugin, { name: 'mongo' });
//# sourceMappingURL=mongo.js.map