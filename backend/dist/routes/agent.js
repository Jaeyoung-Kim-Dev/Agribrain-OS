"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.agentRoutes = void 0;
const zod_1 = require("zod");
const agri_agent_js_1 = require("../services/agri-agent.js");
const agentRoutes = async (fastify) => {
    const agent = new agri_agent_js_1.AgriOperationsAgent(fastify.prisma, fastify.duckdb, fastify.mongoDb);
    // POST /api/v1/agent/plan
    fastify.post('/agent/plan', async (request, reply) => {
        const bodySchema = zod_1.z.object({
            goal: zod_1.z
                .string()
                .min(3)
                .default('Identify urgent field anomalies before Friday rain and schedule tasks.'),
            promptVersion: zod_1.z
                .enum(['v1-concise', 'v2-agronomist-strict'])
                .default('v2-agronomist-strict'),
        });
        const parsed = bodySchema.safeParse(request.body ?? {});
        if (!parsed.success) {
            return reply
                .status(400)
                .send({
                message: 'Invalid agent request body.',
                issues: parsed.error.issues,
            });
        }
        const result = await agent.run({
            userGoal: parsed.data.goal,
            promptVersion: parsed.data.promptVersion,
            persistToDb: true,
        });
        return reply.send(result);
    });
    // GET /api/v1/agent/traces (Internal AI Platform Observability)
    fastify.get('/agent/traces', async (_request, reply) => {
        const traces = await fastify.mongoDb
            .collection('agent_traces')
            .find({})
            .sort({ createdAt: -1 })
            .limit(20)
            .toArray();
        return reply.send({ traces });
    });
    // POST /api/v1/agent/eval (Prompt A/B Evaluation Suite)
    fastify.post('/agent/eval', async (_request, reply) => {
        const versions = ['v1-concise', 'v2-agronomist-strict'];
        const benchmarkGoal = 'Evaluate all prairie fields for critical moisture or nitrogen anomalies and assign available equipment.';
        const results = [];
        for (const version of versions) {
            const runRes = await agent.run({
                userGoal: benchmarkGoal,
                promptVersion: version,
                persistToDb: false, // Dry-run evaluation
            });
            const recs = runRes.plan?.recommendations ?? [];
            const detectedCodes = new Set(recs.map((r) => r.fieldCode));
            // Ground truth anomalies seeded in Step 1: FLD-02 (drought) & FLD-04 (nitrogen/NDVI)
            const recallHitCount = ['FLD-02', 'FLD-04'].filter((code) => detectedCodes.has(code)).length;
            const recallScore = Number(((recallHitCount / 2) * 100).toFixed(0));
            const equipmentAssignedRate = recs.length === 0
                ? 0
                : Number(((recs.filter((r) => Boolean(r.equipmentAssetCode)).length /
                    recs.length) *
                    100).toFixed(0));
            const avgReasoningLength = recs.length === 0
                ? 0
                : Math.round(recs.reduce((acc, r) => acc + r.reasoning.length, 0) /
                    recs.length);
            results.push({
                promptVersion: version,
                executionMode: runRes.executionMode,
                schemaValid: runRes.schemaValid,
                totalDurationMs: runRes.totalDurationMs,
                anomalyRecallPct: recallScore,
                equipmentAssignedPct: equipmentAssignedRate,
                avgReasoningChars: avgReasoningLength,
                recommendationsCount: recs.length,
            });
        }
        const evalSummary = {
            evalId: `eval_${Date.now()}`,
            groundTruthAnomalies: ['FLD-02', 'FLD-04'],
            results,
            createdAt: new Date(),
        };
        await fastify.mongoDb.collection('prompt_evals').insertOne(evalSummary);
        return reply.send(evalSummary);
    });
    // GET /api/v1/agent/evals
    fastify.get('/agent/evals', async (_request, reply) => {
        const evals = await fastify.mongoDb
            .collection('prompt_evals')
            .find({})
            .sort({ createdAt: -1 })
            .limit(10)
            .toArray();
        return reply.send({ evals });
    });
};
exports.agentRoutes = agentRoutes;
//# sourceMappingURL=agent.js.map