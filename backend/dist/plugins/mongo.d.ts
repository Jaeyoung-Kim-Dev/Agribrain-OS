import { FastifyPluginAsync } from 'fastify';
import { Db } from 'mongodb';
declare module 'fastify' {
    interface FastifyInstance {
        mongoDb: Db;
    }
}
declare const _default: FastifyPluginAsync;
export default _default;
//# sourceMappingURL=mongo.d.ts.map