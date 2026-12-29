import fp from 'fastify-plugin';
import { FastifyPluginAsync } from 'fastify';
import { Db, MongoClient } from 'mongodb';

declare module 'fastify' {
  interface FastifyInstance {
    mongoDb: Db;
  }
}

const mongoPlugin: FastifyPluginAsync = async (fastify) => {
  const uri =
    process.env.MONGODB_URI || 'mongodb://localhost:27018/agribrain_logs';
  const client = new MongoClient(uri);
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

export default fp(mongoPlugin, { name: 'mongo' });
