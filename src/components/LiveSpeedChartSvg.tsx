import {
  computeChartCeiling,
  formatSpeed,
  HISTORY_WINDOW_SECONDS,
  type ChartRange,
  type SpeedSample,
  type SpeedUnitMode,
} from '../utils/speedMath';

interface LiveSpeedChartSvgProps {
  samples: SpeedSample[];
  isDark: boolean;
  unitMode?: SpeedUnitMode;
  range?: ChartRange;
}

const WIDTH = 320;
const HEIGHT = 126;
const PAD_LEFT = 50;
const PAD_RIGHT = 12;
const PAD_TOP = 10;
const PAD_BOTTOM = 20;

const PLOT_W = WIDTH - PAD_LEFT - PAD_RIGHT;
const PLOT_H = HEIGHT - PAD_TOP - PAD_BOTTOM;

const RANGE_LABELS: Record<ChartRange, { start: string; mid: string; aria: string }> = {
  '30s': {
    start: '-29s',
    mid: '-15s',
    aria: 'آخر 30 ثانية',
  },
  '5m': {
    start: '-5m',
    mid: '-2.5m',
    aria: 'آخر 5 دقائق',
  },
  '1h': {
    start: '-1h',
    mid: '-30m',
    aria: 'آخر ساعة',
  },
};

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;

  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const midX = (p0.x + p1.x) / 2;
    d += ` C ${midX.toFixed(1)} ${p0.y.toFixed(1)}, ${midX.toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

function formatAxisLabel(bytesPerSec: number, mode: SpeedUnitMode): string {
  const { value, unit } = formatSpeed(bytesPerSec, mode);
  return `${value} ${unit.replace('/s', '')}`;
}

export function LiveSpeedChartSvg({
  samples,
  isDark,
  unitMode = 'bytes',
  range = '30s',
}: LiveSpeedChartSvgProps) {
  const ceiling = computeChartCeiling(samples);
  const offset = Math.max(0, HISTORY_WINDOW_SECONDS - samples.length);
  const rangeMeta = RANGE_LABELS[range];

  const toX = (slotIndex: number) =>
    PAD_LEFT + (slotIndex / (HISTORY_WINDOW_SECONDS - 1)) * PLOT_W;
  const toY = (value: number) => {
    const clamped = Math.max(0, Math.min(value, ceiling));
    return PAD_TOP + PLOT_H - (clamped / ceiling) * PLOT_H;
  };

  const downloadPoints = samples.map((s, idx) => ({
    x: toX(offset + idx),
    y: toY(s.rxPerSec),
  }));
  const uploadPoints = samples.map((s, idx) => ({
    x: toX(offset + idx),
    y: toY(s.txPerSec),
  }));

  const dlLine = buildSmoothPath(downloadPoints);
  const ulLine = buildSmoothPath(uploadPoints);

  const dlArea =
    downloadPoints.length > 1
      ? `${dlLine} L ${downloadPoints[downloadPoints.length - 1].x.toFixed(1)} ${(PAD_TOP + PLOT_H).toFixed(1)} L ${downloadPoints[0].x.toFixed(1)} ${(PAD_TOP + PLOT_H).toFixed(1)} Z`
      : '';

  const ulArea =
    uploadPoints.length > 1
      ? `${ulLine} L ${uploadPoints[uploadPoints.length - 1].x.toFixed(1)} ${(PAD_TOP + PLOT_H).toFixed(1)} L ${uploadPoints[0].x.toFixed(1)} ${(PAD_TOP + PLOT_H).toFixed(1)} Z`
      : '';

  const dlColor = isDark ? '#38BDF8' : '#0284C7';
  const ulColor = isDark ? '#34D399' : '#059669';
  const gridColor = isDark ? '#242E3D' : '#E2E8F0';
  const labelColor = isDark ? '#94A3B8' : '#64748B';

  const yTicks = [ceiling, ceiling / 2, 0];

  return (
    <div
      className="w-full"
      dir="ltr"
      data-testid="live-speed-chart"
      data-range={range}
      aria-label={`رسم بياني لحظي لحركة سرعة التحميل والرفع خلال ${rangeMeta.aria}`}
    >
      {samples.length === 0 ? (
        <div className="h-[126px] flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
          بانتظار قراءة البيانات الفعلية...
        </div>
      ) : (
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="w-full h-auto block overflow-visible"
          role="img"
          aria-label={`منحنى سرعة التحميل والرفع خلال ${rangeMeta.aria}`}
        >
          <defs>
            <linearGradient id="dlAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={dlColor} stopOpacity={isDark ? 0.28 : 0.2} />
              <stop offset="100%" stopColor={dlColor} stopOpacity="0.01" />
            </linearGradient>
            <linearGradient id="ulAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={ulColor} stopOpacity={isDark ? 0.16 : 0.12} />
              <stop offset="100%" stopColor={ulColor} stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Horizontal grid lines + Y-axis labels */}
          {yTicks.map((tickVal, idx) => {
            const y = toY(tickVal);
            return (
              <g key={idx}>
                <line
                  x1={PAD_LEFT}
                  x2={WIDTH - PAD_RIGHT}
                  y1={y}
                  y2={y}
                  stroke={gridColor}
                  strokeWidth="1"
                  strokeDasharray={idx === yTicks.length - 1 ? undefined : '3 3'}
                />
                <text
                  x={PAD_LEFT - 6}
                  y={y + 3}
                  textAnchor="end"
                  fill={labelColor}
                  fontSize="8.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {formatAxisLabel(tickVal, unitMode)}
                </text>
              </g>
            );
          })}

          {/* Area fills */}
          {dlArea && <path d={dlArea} fill="url(#dlAreaGrad)" />}
          {ulArea && <path d={ulArea} fill="url(#ulAreaGrad)" />}

          {/* Curves */}
          {ulLine && (
            <path
              d={ulLine}
              fill="none"
              stroke={ulColor}
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {dlLine && (
            <path
              d={dlLine}
              fill="none"
              stroke={dlColor}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Latest sample anchor points */}
          {downloadPoints.length > 0 && (
            <circle
              cx={downloadPoints[downloadPoints.length - 1].x}
              cy={downloadPoints[downloadPoints.length - 1].y}
              r="3"
              fill={dlColor}
            />
          )}
          {uploadPoints.length > 0 && (
            <circle
              cx={uploadPoints[uploadPoints.length - 1].x}
              cy={uploadPoints[uploadPoints.length - 1].y}
              r="2.5"
              fill={ulColor}
            />
          )}

          {/* X-axis dynamic time range labels */}
          <text
            x={PAD_LEFT}
            y={HEIGHT - 5}
            textAnchor="start"
            fill={labelColor}
            fontSize="8.5"
            fontFamily="JetBrains Mono, monospace"
            data-testid="chart-x-start"
          >
            {rangeMeta.start}
          </text>
          <text
            x={PAD_LEFT + PLOT_W / 2}
            y={HEIGHT - 5}
            textAnchor="middle"
            fill={labelColor}
            fontSize="8.5"
            fontFamily="JetBrains Mono, monospace"
          >
            {rangeMeta.mid}
          </text>
          <text
            x={WIDTH - PAD_RIGHT}
            y={HEIGHT - 5}
            textAnchor="end"
            fill={labelColor}
            fontSize="8.5"
            fontFamily="IBM Plex Sans Arabic, sans-serif"
          >
            الآن
          </text>
        </svg>
      )}
    </div>
  );
}
