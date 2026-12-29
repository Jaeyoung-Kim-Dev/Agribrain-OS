import type { DailyTelemetryPoint } from '../types/agribrain';

interface FieldTrendChartProps {
  fieldCode: string;
  queryDurationMs: number;
  points: DailyTelemetryPoint[];
}

export function FieldTrendChart({
  fieldCode,
  queryDurationMs,
  points,
}: FieldTrendChartProps) {
  if (points.length === 0) {
    return (
      <div className='bg-white rounded-xl border border-slate-200 p-6 text-sm text-slate-500'>
        No daily telemetry points available for {fieldCode}.
      </div>
    );
  }

  const width = 640;
  const height = 180;
  const padX = 28;
  const padY = 20;

  const buildPolyline = (values: number[], minVal: number, maxVal: number) => {
    const span = Math.max(1, maxVal - minVal);
    return values
      .map((val, idx) => {
        const x =
          padX + (idx / Math.max(1, values.length - 1)) * (width - padX * 2);
        const y = height - padY - ((val - minVal) / span) * (height - padY * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const moistureLine = buildPolyline(
    points.map((p) => p.avgMoisture),
    0,
    50,
  );
  const nitrogenLine = buildPolyline(
    points.map((p) => p.avgNitrogen),
    0,
    100,
  );
  const ndviLine = buildPolyline(
    points.map((p) => p.avgNdvi * 100),
    0,
    100,
  );

  const firstDay = points[0]?.day ?? '';
  const lastDay = points[points.length - 1]?.day ?? '';

  return (
    <div className='bg-white rounded-xl border border-slate-200 p-5 space-y-3'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <div>
          <h3 className='text-sm font-semibold text-slate-900'>
            30-Day Telemetry Trend — {fieldCode}
          </h3>
          <p className='text-xs text-slate-500'>
            Aggregated via DuckDB OLAP in{' '}
            <span className='font-mono font-semibold text-emerald-700'>
              {queryDurationMs} ms
            </span>
          </p>
        </div>

        <div className='flex items-center gap-4 text-xs font-medium'>
          <span className='inline-flex items-center gap-1.5 text-sky-700'>
            <span className='w-2.5 h-2.5 rounded-full bg-sky-500' />
            Soil Moisture (%)
          </span>
          <span className='inline-flex items-center gap-1.5 text-amber-700'>
            <span className='w-2.5 h-2.5 rounded-full bg-amber-500' />
            Nitrogen (ppm)
          </span>
          <span className='inline-flex items-center gap-1.5 text-emerald-700'>
            <span className='w-2.5 h-2.5 rounded-full bg-emerald-500' />
            NDVI (x100)
          </span>
        </div>
      </div>

      <div className='w-full overflow-x-auto'>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className='w-full h-44 bg-slate-50/70 rounded-lg border border-slate-100'
        >
          {/* Horizontal reference grid lines */}
          {[0.25, 0.5, 0.75].map((ratio) => {
            const y = padY + ratio * (height - padY * 2);
            return (
              <line
                key={ratio}
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                stroke='#e2e8f0'
                strokeDasharray='4 4'
              />
            );
          })}

          <polyline
            fill='none'
            stroke='#0ea5e9'
            strokeWidth='2.2'
            points={moistureLine}
          />
          <polyline
            fill='none'
            stroke='#f59e0b'
            strokeWidth='2.2'
            points={nitrogenLine}
          />
          <polyline
            fill='none'
            stroke='#10b981'
            strokeWidth='2.2'
            points={ndviLine}
          />
        </svg>
      </div>

      <div className='flex justify-between text-[11px] font-mono text-slate-400 px-1'>
        <span>{firstDay}</span>
        <span>{points.length} daily buckets</span>
        <span>{lastDay}</span>
      </div>
    </div>
  );
}
