import { PrismaClient } from '@prisma/client';
import { Db } from 'mongodb';
import { DuckDbService } from '../plugins/duckdb.js';
export type PromptVersion = 'v1-concise' | 'v2-agronomist-strict';
export interface TraceStep {
    step: string;
    toolUsed: string;
    durationMs: number;
    summary: string;
}
export declare class AgriOperationsAgent {
    private readonly prisma;
    private readonly duckdb;
    private readonly mongoDb;
    constructor(prisma: PrismaClient, duckdb: DuckDbService, mongoDb: Db);
    run(params: {
        userGoal: string;
        promptVersion?: PromptVersion;
        persistToDb?: boolean;
    }): Promise<{
        traceId: string;
        promptVersion: PromptVersion;
        executionMode: "deterministic-fallback" | "llm";
        schemaValid: boolean;
        totalDurationMs: number;
        plan: {
            executiveSummary: string;
            recommendations: {
                fieldCode: string;
                title: string;
                taskType: "FERTILIZING" | "IRRIGATION" | "SCOUTING" | "SPRAYING";
                priority: "CRITICAL" | "HIGH" | "LOW" | "MEDIUM";
                equipmentAssetCode: string | null;
                reasoning: string;
            }[];
        } | null;
        createdTaskIds: string[];
        steps: TraceStep[];
    }>;
    private buildDeterministicPlan;
}
//# sourceMappingURL=agri-agent.d.ts.map