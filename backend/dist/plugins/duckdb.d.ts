import { FastifyPluginAsync } from 'fastify';
export interface DuckDbService {
    query<T extends Record<string, unknown>>(sql: string): Promise<{
        rows: T[];
        durationMs: number;
    }>;
    isReady: boolean;
    rowCount: number;
}
declare module 'fastify' {
    interface FastifyInstance {
        duckdb: DuckDbService;
    }
}
declare const _default: FastifyPluginAsync;
export default _default;
//# sourceMappingURL=duckdb.d.ts.map