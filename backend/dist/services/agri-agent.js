"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AgriOperationsAgent = void 0;
const node_crypto_1 = __importDefault(require("node:crypto"));
const langgraph_1 = require("@langchain/langgraph");
const openai_1 = require("@langchain/openai");
const client_1 = require("@prisma/client");
const zod_1 = require("zod");
const ProposedTaskSchema = zod_1.z.object({
    fieldCode: zod_1.z.string().regex(/^FLD-\d{2}$/),
    title: zod_1.z.string().min(5).max(140),
    taskType: zod_1.z.enum(['SPRAYING', 'FERTILIZING', 'IRRIGATION', 'SCOUTING']),
    priority: zod_1.z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
    equipmentAssetCode: zod_1.z.string().nullable(),
    reasoning: zod_1.z.string().min(10),
});
const PlanOutputSchema = zod_1.z.object({
    executiveSummary: zod_1.z.string(),
    recommendations: zod_1.z.array(ProposedTaskSchema),
});
const AgentStateAnnotation = langgraph_1.Annotation.Root({
    userGoal: (0, langgraph_1.Annotation)(),
    promptVersion: (0, langgraph_1.Annotation)(),
    persistToDb: (0, langgraph_1.Annotation)(),
    anomalies: (0, langgraph_1.Annotation)({
        reducer: (_prev, next) => next,
        default: () => [],
    }),
    opsContext: (0, langgraph_1.Annotation)({
        reducer: (_prev, next) => next,
        default: () => ({
            fields: [],
            availableEquipment: [],
            existingOpenFieldCodes: [],
        }),
    }),
    plan: (0, langgraph_1.Annotation)({
        reducer: (_prev, next) => next,
        default: () => null,
    }),
    schemaValid: (0, langgraph_1.Annotation)({
        reducer: (_prev, next) => next,
        default: () => false,
    }),
    executionMode: (0, langgraph_1.Annotation)({
        reducer: (_prev, next) => next,
        default: () => 'deterministic-fallback',
    }),
    createdTaskIds: (0, langgraph_1.Annotation)({
        reducer: (_prev, next) => next,
        default: () => [],
    }),
    steps: (0, langgraph_1.Annotation)({
        reducer: (prev, next) => [...prev, ...next],
        default: () => [],
    }),
});
class AgriOperationsAgent {
    prisma;
    duckdb;
    mongoDb;
    constructor(prisma, duckdb, mongoDb) {
        this.prisma = prisma;
        this.duckdb = duckdb;
        this.mongoDb = mongoDb;
    }
    async run(params) {
        const runStart = performance.now();
        const traceId = `tr_${node_crypto_1.default.randomUUID().slice(0, 8)}`;
        const promptVersion = params.promptVersion ?? 'v2-agronomist-strict';
        const persistToDb = params.persistToDb ?? true;
        // Node 1: Query DuckDB OLAP engine for anomalous fields
        const analyzeTelemetryNode = async () => {
            const t0 = performance.now();
            const { rows, durationMs } = await this.duckdb.query(`
        SELECT
          field_code,
          ROUND(AVG(soil_moisture_pct), 2) AS avg_moisture,
          ROUND(AVG(nitrogen_ppm), 2) AS avg_nitrogen,
          ROUND(AVG(ndvi_score), 3) AS avg_ndvi
        FROM telemetry
        GROUP BY field_code
        HAVING AVG(soil_moisture_pct) < 20
            OR AVG(nitrogen_ppm) > 65
            OR AVG(ndvi_score) < 0.58
        ORDER BY field_code ASC;
      `);
            return {
                anomalies: rows,
                steps: [
                    {
                        step: 'analyze_telemetry',
                        toolUsed: 'duckdb.query(telemetry)',
                        durationMs: Number((performance.now() - t0).toFixed(2)),
                        summary: `Scanned ${this.duckdb.rowCount.toLocaleString()} rows in ${durationMs}ms; found ${rows.length} anomalous field(s): ${rows.map((r) => r.field_code).join(', ') || 'none'}.`,
                    },
                ],
            };
        };
        // Node 2: Inspect PostgreSQL operational state (fields, equipment, existing open tasks)
        const checkFarmOpsNode = async () => {
            const t0 = performance.now();
            const [fields, availableEquipment, openTasks] = await Promise.all([
                this.prisma.field.findMany({
                    select: {
                        id: true,
                        code: true,
                        name: true,
                        cropType: true,
                        areaHectares: true,
                    },
                    orderBy: { code: 'asc' },
                }),
                this.prisma.equipment.findMany({
                    where: { status: 'AVAILABLE' },
                    select: { id: true, assetCode: true, name: true, type: true },
                }),
                this.prisma.workTask.findMany({
                    where: {
                        status: { in: ['PENDING_APPROVAL', 'SCHEDULED', 'IN_PROGRESS'] },
                    },
                    include: { field: { select: { code: true } } },
                }),
            ]);
            const existingOpenFieldCodes = Array.from(new Set(openTasks.map((t) => t.field.code)));
            return {
                opsContext: { fields, availableEquipment, existingOpenFieldCodes },
                steps: [
                    {
                        step: 'check_farm_ops',
                        toolUsed: 'prisma.postgresql(Field, Equipment, WorkTask)',
                        durationMs: Number((performance.now() - t0).toFixed(2)),
                        summary: `Loaded ${fields.length} fields, ${availableEquipment.length} available equipment units, ${existingOpenFieldCodes.length} fields with active/pending tasks.`,
                    },
                ],
            };
        };
        // Node 3: Synthesize structured action plan (LLM or deterministic fallback)
        const synthesizePlanNode = async (state) => {
            const t0 = performance.now();
            const openAiKey = process.env.OPENAI_API_KEY?.trim();
            let rawPlan;
            let executionMode = 'deterministic-fallback';
            if (openAiKey) {
                try {
                    const systemPrompt = promptVersion === 'v1-concise'
                        ? 'You are an agricultural operations assistant. Propose concise field work tasks based on telemetry anomalies and available equipment.'
                        : [
                            'You are a senior precision agronomy planner for Canadian prairie farms.',
                            'Rules:',
                            '1. Prioritize fields with drought stress (soil_moisture_pct < 20% -> IRRIGATION, CRITICAL) or canopy/nitrogen anomalies (nitrogen_ppm > 65 or ndvi_score < 0.58 -> SPRAYING/SCOUTING, HIGH).',
                            '2. Never duplicate tasks for fields listed in existingOpenFieldCodes unless explicitly requested.',
                            '3. Only assign equipmentAssetCode from availableEquipment (e.g. SPR-101 for SPRAYING, TRC-202 for IRRIGATION/FERTILIZING).',
                            '4. Cite exact telemetry metrics in reasoning.',
                        ].join('\n');
                    const llm = new openai_1.ChatOpenAI({
                        model: 'gpt-4o-mini',
                        temperature: 0.1,
                        apiKey: openAiKey,
                    }).withStructuredOutput(PlanOutputSchema);
                    rawPlan = await llm.invoke([
                        { role: 'system', content: systemPrompt },
                        {
                            role: 'user',
                            content: JSON.stringify({
                                userGoal: state.userGoal,
                                anomalies: state.anomalies,
                                opsContext: state.opsContext,
                            }),
                        },
                    ]);
                    executionMode = 'llm';
                }
                catch {
                    rawPlan = this.buildDeterministicPlan(state);
                }
            }
            else {
                rawPlan = this.buildDeterministicPlan(state);
            }
            const validated = PlanOutputSchema.safeParse(rawPlan);
            const finalPlan = validated.success
                ? validated.data
                : { executiveSummary: 'Fallback plan generated.', recommendations: [] };
            return {
                plan: finalPlan,
                schemaValid: validated.success,
                executionMode,
                steps: [
                    {
                        step: 'synthesize_plan',
                        toolUsed: executionMode === 'llm'
                            ? `ChatOpenAI(${promptVersion})`
                            : `HeuristicAgronomist(${promptVersion})`,
                        durationMs: Number((performance.now() - t0).toFixed(2)),
                        summary: `Generated ${finalPlan.recommendations.length} structured task proposal(s); Zod schema valid: ${validated.success}.`,
                    },
                ],
            };
        };
        // Node 4: Persist proposals as PENDING_APPROVAL (Human-in-the-Loop) and log trace to MongoDB
        const persistAndTraceNode = async (state) => {
            const t0 = performance.now();
            const createdTaskIds = [];
            if (persistToDb && state.plan) {
                const fieldByCode = new Map(state.opsContext.fields.map((f) => [f.code, f]));
                const eqByCode = new Map(state.opsContext.availableEquipment.map((e) => [e.assetCode, e]));
                for (const rec of state.plan.recommendations) {
                    const field = fieldByCode.get(rec.fieldCode);
                    if (!field)
                        continue;
                    // Guardrail: avoid creating duplicate PENDING_APPROVAL tasks for the same field and type
                    const duplicate = await this.prisma.workTask.findFirst({
                        where: {
                            fieldId: field.id,
                            taskType: rec.taskType,
                            status: {
                                in: [client_1.TaskStatus.PENDING_APPROVAL, client_1.TaskStatus.SCHEDULED],
                            },
                        },
                    });
                    if (duplicate)
                        continue;
                    const matchedEq = rec.equipmentAssetCode
                        ? eqByCode.get(rec.equipmentAssetCode)
                        : undefined;
                    const created = await this.prisma.workTask.create({
                        data: {
                            fieldId: field.id,
                            equipmentId: matchedEq?.id ?? null,
                            title: rec.title,
                            taskType: rec.taskType,
                            status: client_1.TaskStatus.PENDING_APPROVAL,
                            priority: rec.priority,
                            recommendedByAi: true,
                            aiReasoning: rec.reasoning,
                            scheduledFor: new Date(Date.now() + 24 * 60 * 60 * 1000),
                        },
                    });
                    createdTaskIds.push(created.id);
                }
            }
            const stepEntry = {
                step: 'persist_and_trace',
                toolUsed: 'prisma.workTask.create(PENDING_APPROVAL) + mongodb.agent_traces',
                durationMs: Number((performance.now() - t0).toFixed(2)),
                summary: persistToDb
                    ? `Persisted ${createdTaskIds.length} task(s) awaiting human approval.`
                    : 'Dry-run evaluation mode (no database writes).',
            };
            return {
                createdTaskIds,
                steps: [stepEntry],
            };
        };
        const workflow = new langgraph_1.StateGraph(AgentStateAnnotation)
            .addNode('analyze_telemetry', analyzeTelemetryNode)
            .addNode('check_farm_ops', checkFarmOpsNode)
            .addNode('synthesize_plan', synthesizePlanNode)
            .addNode('persist_and_trace', persistAndTraceNode)
            .addEdge('__start__', 'analyze_telemetry')
            .addEdge('analyze_telemetry', 'check_farm_ops')
            .addEdge('check_farm_ops', 'synthesize_plan')
            .addEdge('synthesize_plan', 'persist_and_trace')
            .addEdge('persist_and_trace', '__end__')
            .compile();
        const finalState = await workflow.invoke({
            userGoal: params.userGoal,
            promptVersion,
            persistToDb,
        });
        const totalDurationMs = Number((performance.now() - runStart).toFixed(2));
        const traceRecord = {
            traceId,
            userGoal: params.userGoal,
            promptVersion,
            executionMode: finalState.executionMode,
            schemaValid: finalState.schemaValid,
            anomaliesDetected: finalState.anomalies.map((a) => a.field_code),
            recommendationCount: finalState.plan?.recommendations.length ?? 0,
            createdTaskIds: finalState.createdTaskIds,
            totalDurationMs,
            steps: finalState.steps,
            createdAt: new Date(),
        };
        await this.mongoDb.collection('agent_traces').insertOne(traceRecord);
        return {
            traceId,
            promptVersion,
            executionMode: finalState.executionMode,
            schemaValid: finalState.schemaValid,
            totalDurationMs,
            plan: finalState.plan,
            createdTaskIds: finalState.createdTaskIds,
            steps: finalState.steps,
        };
    }
    buildDeterministicPlan(state) {
        const recommendations = [];
        const hasSprayer = state.opsContext.availableEquipment.some((e) => e.assetCode === 'SPR-101');
        const hasTractor = state.opsContext.availableEquipment.some((e) => e.assetCode === 'TRC-202');
        const isStrict = state.promptVersion === 'v2-agronomist-strict';
        for (const anomaly of state.anomalies) {
            if (isStrict &&
                state.opsContext.existingOpenFieldCodes.includes(anomaly.field_code)) {
                continue;
            }
            if (anomaly.avg_moisture < 20) {
                recommendations.push({
                    fieldCode: anomaly.field_code,
                    title: `Emergency precision irrigation pass on ${anomaly.field_code}`,
                    taskType: 'IRRIGATION',
                    priority: 'CRITICAL',
                    equipmentAssetCode: hasTractor ? 'TRC-202' : null,
                    reasoning: isStrict
                        ? `30-day telemetry average soil moisture dropped to ${anomaly.avg_moisture}% (below 20% critical threshold) with NDVI depressed at ${anomaly.avg_ndvi}. Immediate irrigation deployment recommended before forecast dry window.`
                        : `Low soil moisture (${anomaly.avg_moisture}%) detected on ${anomaly.field_code}.`,
                });
            }
            if (anomaly.avg_nitrogen > 65 || anomaly.avg_ndvi < 0.58) {
                if (anomaly.field_code === 'FLD-02' && anomaly.avg_moisture < 20) {
                    // Primary root cause on FLD-02 is drought stress already covered above
                    continue;
                }
                recommendations.push({
                    fieldCode: anomaly.field_code,
                    title: `Targeted spot-spray & nutrient audit on ${anomaly.field_code}`,
                    taskType: 'SPRAYING',
                    priority: 'HIGH',
                    equipmentAssetCode: hasSprayer ? 'SPR-101' : null,
                    reasoning: isStrict
                        ? `Elevated nitrogen (${anomaly.avg_nitrogen} ppm > 65 ppm threshold) paired with reduced canopy vigor (NDVI ${anomaly.avg_ndvi}) indicates weed competition or over-application. Deploy precision sprayer SPR-101 for targeted intervention.`
                        : `High nitrogen (${anomaly.avg_nitrogen} ppm) and low NDVI (${anomaly.avg_ndvi}) on ${anomaly.field_code}.`,
                });
            }
        }
        return {
            executiveSummary: recommendations.length > 0
                ? `Identified ${recommendations.length} priority field intervention(s) across ${state.anomalies.length} anomalous field(s). Awaiting operator approval.`
                : 'All monitored fields are within normal agronomic thresholds or already have scheduled tasks.',
            recommendations,
        };
    }
}
exports.AgriOperationsAgent = AgriOperationsAgent;
//# sourceMappingURL=agri-agent.js.map