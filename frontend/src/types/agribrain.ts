export type EquipmentStatus = 'AVAILABLE' | 'IN_USE' | 'MAINTENANCE';
export type TaskType = 'SPRAYING' | 'FERTILIZING' | 'IRRIGATION' | 'SCOUTING';
export type TaskStatus =
  | 'PENDING_APPROVAL'
  | 'SCHEDULED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'REJECTED';
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type PromptVersion = 'v1-concise' | 'v2-agronomist-strict';

export interface FieldAnalytics {
  fieldCode: string;
  fieldName: string;
  cropType: string;
  areaHectares: number;
  readingCount: number;
  avgMoisture: number;
  minMoisture: number;
  avgNitrogen: number;
  maxNitrogen: number;
  avgSprayVol: number;
  avgNdvi: number;
  avgTempC: number;
  healthStatus: 'OPTIMAL' | 'ATTENTION_REQUIRED';
  anomalies: string[];
}

export interface AnalyticsOverviewResponse {
  engine: string;
  totalRowsScanned: number;
  queryDurationMs: number;
  fields: FieldAnalytics[];
}

export interface DailyTelemetryPoint {
  day: string;
  avgMoisture: number;
  avgNitrogen: number;
  avgNdvi: number;
}

export interface FieldTimeseriesResponse {
  fieldCode: string;
  queryDurationMs: number;
  points: DailyTelemetryPoint[];
}

export interface Farm {
  id: string;
  name: string;
  region: string;
  totalAcres: number;
}

export interface Equipment {
  id: string;
  farmId: string;
  assetCode: string;
  name: string;
  type: string;
  status: EquipmentStatus;
}

export interface WorkTask {
  id: string;
  fieldId: string;
  equipmentId: string | null;
  title: string;
  taskType: TaskType;
  status: TaskStatus;
  priority: TaskPriority;
  recommendedByAi: boolean;
  aiReasoning: string | null;
  scheduledFor: string | null;
  createdAt: string;
  updatedAt: string;
  field: {
    code: string;
    name: string;
    cropType: string;
  };
  equipment: {
    assetCode: string;
    name: string;
    status: string;
  } | null;
}

export interface OpsOverviewResponse {
  farm: Farm | null;
  fields: Array<{
    id: string;
    code: string;
    name: string;
    cropType: string;
    areaHectares: number;
    soilType: string;
  }>;
  equipment: Equipment[];
  tasks: WorkTask[];
}

export interface TraceStep {
  step: string;
  toolUsed: string;
  durationMs: number;
  summary: string;
}

export interface AgentPlanResponse {
  traceId: string;
  promptVersion: PromptVersion;
  executionMode: 'llm' | 'deterministic-fallback';
  schemaValid: boolean;
  totalDurationMs: number;
  plan: {
    executiveSummary: string;
    recommendations: Array<{
      fieldCode: string;
      title: string;
      taskType: TaskType;
      priority: TaskPriority;
      equipmentAssetCode: string | null;
      reasoning: string;
    }>;
  } | null;
  createdTaskIds: string[];
  steps: TraceStep[];
}

export interface AgentTraceRecord {
  _id: string;
  traceId: string;
  userGoal: string;
  promptVersion: PromptVersion;
  executionMode: 'llm' | 'deterministic-fallback';
  schemaValid: boolean;
  anomaliesDetected: string[];
  recommendationCount: number;
  createdTaskIds: string[];
  totalDurationMs: number;
  steps: TraceStep[];
  createdAt: string;
}

export interface PromptEvalResultItem {
  promptVersion: PromptVersion;
  executionMode: 'llm' | 'deterministic-fallback';
  schemaValid: boolean;
  totalDurationMs: number;
  anomalyRecallPct: number;
  equipmentAssignedPct: number;
  avgReasoningChars: number;
  recommendationsCount: number;
}

export interface PromptEvalReport {
  _id?: string;
  evalId: string;
  groundTruthAnomalies: string[];
  results: PromptEvalResultItem[];
  createdAt: string;
}
