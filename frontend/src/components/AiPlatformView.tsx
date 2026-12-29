import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  CheckCircle2,
  FlaskConical,
  Play,
  Terminal,
} from 'lucide-react';
import { agribrainApi } from '../api/agribrainApi';

export function AiPlatformView() {
  const queryClient = useQueryClient();

  const tracesQuery = useQuery({
    queryKey: ['agent', 'traces'],
    queryFn: agribrainApi.getAgentTraces,
  });

  const evalsQuery = useQuery({
    queryKey: ['agent', 'evals'],
    queryFn: agribrainApi.getPromptEvals,
  });

  const runEvalMutation = useMutation({
    mutationFn: agribrainApi.runPromptEval,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['agent', 'evals'] });
      queryClient.invalidateQueries({ queryKey: ['agent', 'traces'] });
    },
  });

  const latestEval = evalsQuery.data?.[0];

  return (
    <div className='space-y-6'>
      {/* Prompt Evaluation Benchmark Section */}
      <section className='bg-white rounded-xl border border-slate-200 p-6 space-y-5'>
        <div className='flex flex-col sm:flex-row sm:items-center justify-between gap-3'>
          <div className='flex items-start gap-3'>
            <div className='p-2.5 rounded-xl bg-indigo-50 text-indigo-600'>
              <FlaskConical className='w-5 h-5' />
            </div>
            <div>
              <h2 className='text-base font-bold text-slate-900'>
                Internal AI Platform — Prompt Evaluation Harness
              </h2>
              <p className='text-xs text-slate-500 mt-0.5'>
                Benchmarks prompt versions against ground-truth field anomalies
                (FLD-02 drought, FLD-04 nitrogen excess) without mutating
                production tasks.
              </p>
            </div>
          </div>

          <button
            type='button'
            disabled={runEvalMutation.isPending}
            onClick={() => runEvalMutation.mutate()}
            className='inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer shrink-0'
          >
            <Play className='w-3.5 h-3.5' />
            {runEvalMutation.isPending
              ? 'Running A/B Eval...'
              : 'Run Prompt A/B Benchmark'}
          </button>
        </div>

        {latestEval ? (
          <div className='space-y-3'>
            <div className='flex items-center justify-between text-xs text-slate-500'>
              <span>
                Latest Run ID:{' '}
                <strong className='font-mono text-slate-800'>
                  {latestEval.evalId}
                </strong>
              </span>
              <span>
                Ground Truth Targets:{' '}
                <strong className='font-mono text-slate-800'>
                  {latestEval.groundTruthAnomalies.join(', ')}
                </strong>
              </span>
            </div>

            <div className='overflow-x-auto border border-slate-200 rounded-xl'>
              <table className='w-full text-left border-collapse text-xs'>
                <thead>
                  <tr className='bg-slate-50 border-b border-slate-200 text-slate-600'>
                    <th className='py-3 px-4 font-semibold'>Prompt Version</th>
                    <th className='py-3 px-4 font-semibold'>Execution Mode</th>
                    <th className='py-3 px-4 font-semibold'>Zod Schema</th>
                    <th className='py-3 px-4 font-semibold'>Anomaly Recall</th>
                    <th className='py-3 px-4 font-semibold'>Fleet Match</th>
                    <th className='py-3 px-4 font-semibold'>Avg Reasoning</th>
                    <th className='py-3 px-4 font-semibold'>Latency</th>
                  </tr>
                </thead>
                <tbody className='divide-y divide-slate-100'>
                  {latestEval.results.map((row) => (
                    <tr
                      key={row.promptVersion}
                      className='hover:bg-slate-50/60'
                    >
                      <td className='py-3 px-4 font-mono font-semibold text-slate-900'>
                        {row.promptVersion}
                      </td>
                      <td className='py-3 px-4 font-mono text-slate-600'>
                        {row.executionMode}
                      </td>
                      <td className='py-3 px-4'>
                        <span className='inline-flex items-center gap-1 text-emerald-700 font-medium'>
                          <CheckCircle2 className='w-3.5 h-3.5' />
                          {row.schemaValid ? 'PASS' : 'FAIL'}
                        </span>
                      </td>
                      <td className='py-3 px-4 font-mono font-semibold text-indigo-700'>
                        {row.anomalyRecallPct}%
                      </td>
                      <td className='py-3 px-4 font-mono text-slate-700'>
                        {row.equipmentAssignedPct}%
                      </td>
                      <td className='py-3 px-4 font-mono text-slate-600'>
                        {row.avgReasoningChars} chars
                      </td>
                      <td className='py-3 px-4 font-mono text-slate-700'>
                        {row.totalDurationMs} ms
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className='rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500'>
            Click <strong>Run Prompt A/B Benchmark</strong> to evaluate
            v1-concise vs v2-agronomist-strict and persist results to MongoDB.
          </div>
        )}
      </section>

      {/* MongoDB Agent Execution Traces */}
      <section className='bg-white rounded-xl border border-slate-200 p-6 space-y-4'>
        <div className='flex items-center justify-between'>
          <div className='flex items-center gap-2.5'>
            <Activity className='w-5 h-5 text-emerald-600' />
            <div>
              <h2 className='text-base font-bold text-slate-900'>
                Agent Observability & Execution Traces (MongoDB NoSQL)
              </h2>
              <p className='text-xs text-slate-500'>
                Audit trail of non-deterministic agent runs, tool invocations,
                and latency breakdowns.
              </p>
            </div>
          </div>
          <span className='text-xs font-mono text-slate-500'>
            {tracesQuery.data?.length ?? 0} trace(s) stored
          </span>
        </div>

        {tracesQuery.isLoading ? (
          <p className='text-xs text-slate-500'>
            Loading traces from MongoDB...
          </p>
        ) : (tracesQuery.data?.length ?? 0) === 0 ? (
          <p className='text-xs text-slate-500'>
            No traces recorded yet. Run the agent workflow or benchmark first.
          </p>
        ) : (
          <div className='space-y-3'>
            {tracesQuery.data?.map((trace) => (
              <details
                key={trace._id}
                className='group rounded-xl border border-slate-200 bg-slate-50/50 p-4'
              >
                <summary className='flex flex-wrap items-center justify-between gap-2 cursor-pointer list-none'>
                  <div className='flex items-center gap-2.5 min-w-0'>
                    <Terminal className='w-4 h-4 text-slate-500 shrink-0' />
                    <span className='text-xs font-mono font-bold text-slate-900'>
                      {trace.traceId}
                    </span>
                    <span className='text-xs px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-mono'>
                      {trace.promptVersion}
                    </span>
                    <span className='text-xs text-slate-600 truncate max-w-md'>
                      {trace.userGoal}
                    </span>
                  </div>

                  <div className='flex items-center gap-3 text-xs font-mono'>
                    <span className='text-emerald-700 font-semibold'>
                      {trace.totalDurationMs} ms
                    </span>
                    <span className='text-slate-400'>
                      {new Date(trace.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                </summary>

                <div className='mt-3 pt-3 border-t border-slate-200/80 space-y-2'>
                  <div className='flex flex-wrap gap-4 text-[11px] font-mono text-slate-600'>
                    <span>Mode: {trace.executionMode}</span>
                    <span>
                      Anomalies: {trace.anomaliesDetected.join(', ') || 'none'}
                    </span>
                    <span>Proposals: {trace.recommendationCount}</span>
                    <span>Schema Valid: {String(trace.schemaValid)}</span>
                  </div>

                  <div className='grid grid-cols-1 md:grid-cols-2 gap-2 pt-1'>
                    {trace.steps.map((s, idx) => (
                      <div
                        key={`${trace.traceId}-${idx}`}
                        className='p-2.5 rounded-lg bg-white border border-slate-200 text-xs'
                      >
                        <div className='flex justify-between font-mono text-[11px]'>
                          <span className='font-semibold text-slate-800'>
                            {s.step}
                          </span>
                          <span className='text-slate-500'>
                            {s.durationMs} ms
                          </span>
                        </div>
                        <p className='text-[11px] font-mono text-indigo-600 mt-0.5'>
                          {s.toolUsed}
                        </p>
                        <p className='text-slate-600 mt-1'>{s.summary}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </details>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
