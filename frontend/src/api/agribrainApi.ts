import axios from 'axios';
import type {
  AgentPlanResponse,
  AgentTraceRecord,
  AnalyticsOverviewResponse,
  FieldTimeseriesResponse,
  OpsOverviewResponse,
  PromptEvalReport,
  PromptVersion,
  WorkTask,
} from '../types/agribrain';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1',
  headers: {
    'Content-Type': 'application/json',
  },
});

export const agribrainApi = {
  getAnalyticsOverview: async (): Promise<AnalyticsOverviewResponse> => {
    const { data } = await api.get<AnalyticsOverviewResponse>(
      '/analytics/overview',
    );
    return data;
  },

  getFieldTimeseries: async (
    fieldCode: string,
  ): Promise<FieldTimeseriesResponse> => {
    const { data } = await api.get<FieldTimeseriesResponse>(
      `/analytics/fields/${fieldCode}/timeseries`,
    );
    return data;
  },

  getOpsOverview: async (): Promise<OpsOverviewResponse> => {
    const { data } = await api.get<OpsOverviewResponse>('/ops/overview');
    return data;
  },

  decideWorkTask: async (
    taskId: string,
    decision: 'APPROVE' | 'REJECT',
  ): Promise<{ message: string; task: WorkTask }> => {
    const { data } = await api.patch<{ message: string; task: WorkTask }>(
      `/ops/tasks/${taskId}/decision`,
      { decision },
    );
    return data;
  },

  runAgentPlan: async (payload: {
    goal: string;
    promptVersion: PromptVersion;
  }): Promise<AgentPlanResponse> => {
    const { data } = await api.post<AgentPlanResponse>('/agent/plan', payload);
    return data;
  },

  getAgentTraces: async (): Promise<AgentTraceRecord[]> => {
    const { data } = await api.get<{ traces: AgentTraceRecord[] }>(
      '/agent/traces',
    );
    return data.traces;
  },

  runPromptEval: async (): Promise<PromptEvalReport> => {
    const { data } = await api.post<PromptEvalReport>('/agent/eval');
    return data;
  },

  getPromptEvals: async (): Promise<PromptEvalReport[]> => {
    const { data } = await api.get<{ evals: PromptEvalReport[] }>(
      '/agent/evals',
    );
    return data.evals;
  },
};
