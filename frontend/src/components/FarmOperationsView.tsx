import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  Play,
  ShieldCheck,
  Sparkles,
  Tractor,
  XCircle,
} from 'lucide-react';
import { agribrainApi } from '../api/agribrainApi';
import { FieldTrendChart } from './FieldTrendChart';
import type { AgentPlanResponse, PromptVersion } from '../types/agribrain';

const PRIORITY_STYLE: Record<string, string> = {
  CRITICAL: 'bg-red-50 text-red-700 border-red-200',
  HIGH: 'bg-amber-50 text-amber-700 border-amber-200',
  MEDIUM: 'bg-sky-50 text-sky-700 border-sky-200',
  LOW: 'bg-slate-100 text-slate-600 border-slate-200',
};

export function FarmOperationsView() {
  const queryClient = useQueryClient();
  const [selectedFieldCode, setSelectedFieldCode] = useState<string>('FLD-02');
  const [goalInput, setGoalInput] = useState(
    'Identify urgent field anomalies before Friday rain and schedule available equipment.',
  );
  const [promptVersion, setPromptVersion] = useState<PromptVersion>(
    'v2-agronomist-strict',
  );
  const [latestRun, setLatestRun] = useState<AgentPlanResponse | null>(null);

  const analyticsQuery = useQuery({
    queryKey: ['analytics', 'overview'],
    queryFn: agribrainApi.getAnalyticsOverview,
  });

  const timeseriesQuery = useQuery({
    queryKey: ['analytics', 'timeseries', selectedFieldCode],
    queryFn: () => agribrainApi.getFieldTimeseries(selectedFieldCode),
    enabled: Boolean(selectedFieldCode),
  });

  const opsQuery = useQuery({
    queryKey: ['ops', 'overview'],
    queryFn: agribrainApi.getOpsOverview,
  });

  const runAgentMutation = useMutation({
    mutationFn: () =>
      agribrainApi.runAgentPlan({
        goal: goalInput,
        promptVersion,
      }),
    onSuccess: (data) => {
      setLatestRun(data);
      queryClient.invalidateQueries({ queryKey: ['ops', 'overview'] });
      queryClient.invalidateQueries({ queryKey: ['agent', 'traces'] });
    },
  });

  const decisionMutation = useMutation({
    mutationFn: ({
      taskId,
      decision,
    }: {
      taskId: string;
      decision: 'APPROVE' | 'REJECT';
    }) => agribrainApi.decideWorkTask(taskId, decision),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ops', 'overview'] });
    },
  });

  const handleRunCopilot = (e: FormEvent) => {
    e.preventDefault();
    if (!goalInput.trim()) return;
    runAgentMutation.mutate();
  };

  const pendingTasks =
    opsQuery.data?.tasks.filter((t) => t.status === 'PENDING_APPROVAL') ?? [];
  const activeOrHistoryTasks =
    opsQuery.data?.tasks.filter((t) => t.status !== 'PENDING_APPROVAL') ?? [];
  const availableEquipmentCount =
    opsQuery.data?.equipment.filter((e) => e.status === 'AVAILABLE').length ??
    0;

  return (
    <div className='space-y-6'>
      {/* Top KPI & Architecture Telemetry Strip */}
      <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4'>
        <div className='bg-white rounded-xl border border-slate-200 p-4'>
          <div className='flex items-center justify-between text-xs font-medium text-slate-500'>
            <span>Active Farm Operation</span>
            <ShieldCheck className='w-4 h-4 text-emerald-600' />
          </div>
          <p className='text-lg font-bold text-slate-900 mt-1'>
            {opsQuery.data?.farm?.name ?? 'Prairie Horizon Ag'}
          </p>
          <p className='text-xs text-slate-500 mt-0.5'>
            {opsQuery.data?.farm?.region ?? 'Swift Current, SK'} &bull;{' '}
            {opsQuery.data?.farm?.totalAcres.toLocaleString() ?? 4800} acres
          </p>
        </div>

        <div className='bg-white rounded-xl border border-slate-200 p-4'>
          <div className='flex items-center justify-between text-xs font-medium text-slate-500'>
            <span>DuckDB OLAP Query Speed</span>
            <Database className='w-4 h-4 text-indigo-600' />
          </div>
          <p className='text-lg font-bold text-slate-900 mt-1 font-mono'>
            {analyticsQuery.data?.queryDurationMs ?? '--'} ms
          </p>
          <p className='text-xs text-slate-500 mt-0.5'>
            Scanned{' '}
            {analyticsQuery.data?.totalRowsScanned.toLocaleString() ??
              '100,000'}{' '}
            sensor rows
          </p>
        </div>

        <div className='bg-white rounded-xl border border-slate-200 p-4'>
          <div className='flex items-center justify-between text-xs font-medium text-slate-500'>
            <span>Pending AI Approvals</span>
            <Bot className='w-4 h-4 text-amber-600' />
          </div>
          <p className='text-lg font-bold text-slate-900 mt-1'>
            {pendingTasks.length} Task(s)
          </p>
          <p className='text-xs text-slate-500 mt-0.5'>
            Human-in-the-loop safety gate
          </p>
        </div>

        <div className='bg-white rounded-xl border border-slate-200 p-4'>
          <div className='flex items-center justify-between text-xs font-medium text-slate-500'>
            <span>Fleet Availability</span>
            <Tractor className='w-4 h-4 text-sky-600' />
          </div>
          <p className='text-lg font-bold text-slate-900 mt-1'>
            {availableEquipmentCount} / {opsQuery.data?.equipment.length ?? 3}{' '}
            Ready
          </p>
          <p className='text-xs text-slate-500 mt-0.5'>
            Synced with PostgreSQL (Prisma)
          </p>
        </div>
      </div>

      {/* Main Split Workspace: Left Analytics & Tasks | Right LangGraph Copilot */}
      <div className='grid grid-cols-1 xl:grid-cols-12 gap-6'>
        {/* Left Column (7 cols): DuckDB Field Cards, Trend Chart, Work Orders */}
        <div className='xl:col-span-7 space-y-6'>
          {/* DuckDB Field Health Cards */}
          <section className='space-y-3'>
            <div className='flex items-center justify-between'>
              <h2 className='text-sm font-semibold text-slate-900'>
                Field Telemetry Health (Click a field to inspect 30-day trend)
              </h2>
              <span className='text-xs font-mono text-slate-500'>
                Source: DuckDB In-Memory
              </span>
            </div>

            <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3'>
              {analyticsQuery.data?.fields.map((field) => {
                const isSelected = field.fieldCode === selectedFieldCode;
                const hasIssue = field.healthStatus === 'ATTENTION_REQUIRED';

                return (
                  <button
                    key={field.fieldCode}
                    type='button'
                    onClick={() => setSelectedFieldCode(field.fieldCode)}
                    className={`text-left p-3.5 rounded-xl border transition cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-50/60 border-emerald-500 ring-1 ring-emerald-500'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className='flex items-center justify-between gap-1'>
                      <span className='text-xs font-mono font-bold text-slate-800'>
                        {field.fieldCode}
                      </span>
                      {hasIssue ? (
                        <span className='inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200'>
                          <AlertTriangle className='w-3 h-3' />
                          Alert
                        </span>
                      ) : (
                        <span className='inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200'>
                          <CheckCircle2 className='w-3 h-3' />
                          Optimal
                        </span>
                      )}
                    </div>

                    <p className='text-sm font-semibold text-slate-900 mt-1 truncate'>
                      {field.fieldName}
                    </p>
                    <p className='text-[11px] text-slate-500'>
                      {field.cropType} &bull; {field.areaHectares} ha
                    </p>

                    <div className='grid grid-cols-3 gap-1 mt-3 pt-2 border-t border-slate-100 text-[11px]'>
                      <div>
                        <span className='text-slate-400 block'>Moisture</span>
                        <span
                          className={`font-mono font-semibold ${
                            field.avgMoisture < 20
                              ? 'text-red-600'
                              : 'text-slate-700'
                          }`}
                        >
                          {field.avgMoisture}%
                        </span>
                      </div>
                      <div>
                        <span className='text-slate-400 block'>Nitrogen</span>
                        <span
                          className={`font-mono font-semibold ${
                            field.avgNitrogen > 65
                              ? 'text-amber-600'
                              : 'text-slate-700'
                          }`}
                        >
                          {field.avgNitrogen}
                        </span>
                      </div>
                      <div>
                        <span className='text-slate-400 block'>NDVI</span>
                        <span
                          className={`font-mono font-semibold ${
                            field.avgNdvi < 0.58
                              ? 'text-red-600'
                              : 'text-slate-700'
                          }`}
                        >
                          {field.avgNdvi}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 30-Day Trend Chart for Selected Field */}
          {timeseriesQuery.data && (
            <FieldTrendChart
              fieldCode={timeseriesQuery.data.fieldCode}
              queryDurationMs={timeseriesQuery.data.queryDurationMs}
              points={timeseriesQuery.data.points}
            />
          )}

          {/* Human-in-the-Loop Approval Queue & Scheduled Tasks */}
          <section className='bg-white rounded-xl border border-slate-200 p-5 space-y-4'>
            <div className='flex items-center justify-between'>
              <div>
                <h2 className='text-sm font-semibold text-slate-900'>
                  Operator Approval Queue & Work Orders
                </h2>
                <p className='text-xs text-slate-500'>
                  AI recommendations require explicit farmer sign-off before
                  dispatching equipment.
                </p>
              </div>
              <span className='text-xs font-medium px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200'>
                {pendingTasks.length} Awaiting Sign-Off
              </span>
            </div>

            {pendingTasks.length === 0 ? (
              <div className='rounded-lg border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500'>
                No AI proposals waiting for approval. Run the LangGraph Copilot
                on the right to analyze fields.
              </div>
            ) : (
              <div className='space-y-3'>
                {pendingTasks.map((task) => (
                  <div
                    key={task.id}
                    className='rounded-xl border border-amber-200 bg-amber-50/40 p-4 space-y-3'
                  >
                    <div className='flex flex-wrap items-start justify-between gap-2'>
                      <div>
                        <div className='flex items-center gap-2'>
                          <span className='text-xs font-mono font-bold px-2 py-0.5 rounded bg-slate-900 text-white'>
                            {task.field.code}
                          </span>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                              PRIORITY_STYLE[task.priority] ?? ''
                            }`}
                          >
                            {task.priority} &bull; {task.taskType}
                          </span>
                        </div>
                        <h3 className='text-sm font-semibold text-slate-900 mt-1.5'>
                          {task.title}
                        </h3>
                      </div>

                      <div className='flex items-center gap-2'>
                        <button
                          type='button'
                          disabled={decisionMutation.isPending}
                          onClick={() =>
                            decisionMutation.mutate({
                              taskId: task.id,
                              decision: 'REJECT',
                            })
                          }
                          className='inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer'
                        >
                          <XCircle className='w-3.5 h-3.5 text-slate-500' />
                          Reject
                        </button>
                        <button
                          type='button'
                          disabled={decisionMutation.isPending}
                          onClick={() =>
                            decisionMutation.mutate({
                              taskId: task.id,
                              decision: 'APPROVE',
                            })
                          }
                          className='inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-medium text-white cursor-pointer'
                        >
                          <CheckCircle2 className='w-3.5 h-3.5' />
                          Approve & Schedule
                        </button>
                      </div>
                    </div>

                    {task.aiReasoning && (
                      <p className='text-xs text-slate-700 bg-white/80 rounded-lg p-2.5 border border-amber-100 leading-relaxed'>
                        <span className='font-semibold text-slate-900'>
                          Agronomic Evidence:{' '}
                        </span>
                        {task.aiReasoning}
                      </p>
                    )}

                    <div className='flex items-center justify-between text-[11px] text-slate-500'>
                      <span>
                        Assigned Unit:{' '}
                        <strong className='text-slate-700'>
                          {task.equipment
                            ? `${task.equipment.assetCode} (${task.equipment.name})`
                            : 'Unassigned'}
                        </strong>
                      </span>
                      <span>Field: {task.field.name}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Scheduled / Completed / Rejected History */}
            {activeOrHistoryTasks.length > 0 && (
              <div className='pt-3 border-t border-slate-100 space-y-2'>
                <h3 className='text-xs font-semibold uppercase tracking-wider text-slate-400'>
                  Scheduled & Historical Work Orders (
                  {activeOrHistoryTasks.length})
                </h3>
                <div className='divide-y divide-slate-100'>
                  {activeOrHistoryTasks.map((task) => (
                    <div
                      key={task.id}
                      className='py-2.5 flex items-center justify-between gap-3 text-xs'
                    >
                      <div className='min-w-0'>
                        <span className='font-mono font-semibold text-slate-700 mr-2'>
                          [{task.field.code}]
                        </span>
                        <span className='text-slate-800 font-medium'>
                          {task.title}
                        </span>
                      </div>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded-full text-[11px] font-medium ${
                          task.status === 'SCHEDULED'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : task.status === 'REJECTED'
                              ? 'bg-red-50 text-red-600'
                              : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {task.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Right Column (5 cols): LangGraph Agentic Copilot */}
        <div className='xl:col-span-5 space-y-6'>
          <section className='bg-white rounded-xl border border-slate-200 p-5 space-y-4'>
            <div className='flex items-center justify-between'>
              <div className='flex items-center gap-2'>
                <div className='p-2 rounded-lg bg-emerald-50 text-emerald-700'>
                  <Sparkles className='w-4 h-4' />
                </div>
                <div>
                  <h2 className='text-sm font-semibold text-slate-900'>
                    AgriOperations LangGraph Copilot
                  </h2>
                  <p className='text-xs text-slate-500'>
                    Multi-step StateGraph reasoning over DuckDB + PostgreSQL
                  </p>
                </div>
              </div>
            </div>

            <form onSubmit={handleRunCopilot} className='space-y-3'>
              <div>
                <label className='block text-xs font-medium text-slate-700 mb-1'>
                  Operator Objective
                </label>
                <textarea
                  rows={3}
                  value={goalInput}
                  onChange={(e) => setGoalInput(e.target.value)}
                  className='w-full px-3 py-2 border border-slate-300 rounded-lg text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-500'
                  placeholder='Describe your seasonal planning objective...'
                />
              </div>

              <div className='flex flex-wrap items-center justify-between gap-2'>
                <div className='flex items-center gap-2'>
                  <label className='text-xs text-slate-600'>
                    Prompt Policy:
                  </label>
                  <select
                    value={promptVersion}
                    onChange={(e) =>
                      setPromptVersion(e.target.value as PromptVersion)
                    }
                    className='px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-medium bg-white'
                  >
                    <option value='v2-agronomist-strict'>
                      v2-agronomist-strict (Recommended)
                    </option>
                    <option value='v1-concise'>v1-concise (Baseline)</option>
                  </select>
                </div>

                <button
                  type='submit'
                  disabled={runAgentMutation.isPending}
                  className='inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer'
                >
                  <Play className='w-3.5 h-3.5' />
                  {runAgentMutation.isPending
                    ? 'Executing Graph...'
                    : 'Run Agent Workflow'}
                </button>
              </div>
            </form>

            {/* Step-by-Step LangGraph Execution Visualizer */}
            {latestRun ? (
              <div className='pt-3 border-t border-slate-100 space-y-3'>
                <div className='flex items-center justify-between text-xs'>
                  <span className='font-mono text-slate-500'>
                    Trace: {latestRun.traceId}
                  </span>
                  <div className='flex items-center gap-2'>
                    <span className='px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono'>
                      {latestRun.executionMode}
                    </span>
                    <span className='font-mono font-semibold text-emerald-700'>
                      {latestRun.totalDurationMs} ms
                    </span>
                  </div>
                </div>

                {latestRun.plan && (
                  <div className='p-3 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-950'>
                    {latestRun.plan.executiveSummary}
                  </div>
                )}

                <div className='space-y-2'>
                  <h3 className='text-[11px] font-semibold uppercase tracking-wider text-slate-400'>
                    LangGraph Node Execution Pipeline
                  </h3>
                  {latestRun.steps.map((step, idx) => (
                    <div
                      key={`${step.step}-${idx}`}
                      className='p-3 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1'
                    >
                      <div className='flex items-center justify-between text-xs'>
                        <span className='font-mono font-semibold text-slate-800'>
                          {idx + 1}. {step.step}
                        </span>
                        <span className='inline-flex items-center gap-1 font-mono text-[11px] text-slate-500'>
                          <Clock className='w-3 h-3' />
                          {step.durationMs} ms
                        </span>
                      </div>
                      <p className='text-[11px] font-mono text-indigo-600'>
                        Tool: {step.toolUsed}
                      </p>
                      <p className='text-xs text-slate-600'>{step.summary}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className='pt-3 border-t border-slate-100 text-xs text-slate-500 space-y-2'>
                <p className='font-medium text-slate-700'>
                  How this Agentic Workflow operates:
                </p>
                <ol className='list-decimal list-inside space-y-1 text-slate-500'>
                  <li>Queries DuckDB across 100k sensor rows for anomalies</li>
                  <li>Checks PostgreSQL for active tasks & available fleet</li>
                  <li>Generates Zod-validated action proposals</li>
                  <li>
                    Queues tasks for human sign-off & logs trace to MongoDB
                  </li>
                </ol>
              </div>
            )}
          </section>

          {/* Equipment Fleet Status Card */}
          <section className='bg-white rounded-xl border border-slate-200 p-5 space-y-3'>
            <div className='flex items-center gap-2'>
              <Cpu className='w-4 h-4 text-slate-600' />
              <h2 className='text-sm font-semibold text-slate-900'>
                Connected Farm Equipment Fleet
              </h2>
            </div>

            <div className='space-y-2'>
              {opsQuery.data?.equipment.map((eq) => (
                <div
                  key={eq.id}
                  className='flex items-center justify-between p-2.5 rounded-lg bg-slate-50 border border-slate-200/70 text-xs'
                >
                  <div>
                    <span className='font-mono font-bold text-slate-800 mr-2'>
                      {eq.assetCode}
                    </span>
                    <span className='text-slate-700'>{eq.name}</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      eq.status === 'AVAILABLE'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                    }`}
                  >
                    {eq.status}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
