export type SpeedUnit = 'B/s' | 'KB/s' | 'MB/s';
export type ConnectionType = 'wifi' | 'mobile' | 'none';
export type TrafficProfile = 'browsing' | 'streaming' | 'download' | 'idle';

export interface FormattedSpeed {
  value: string;
  unit: SpeedUnit;
  formatted: string;
}

export interface SpeedSample {
  /** Monotonic tick index (seconds since session start) */
  t: number;
  /** Download bytes per second */
  rxPerSec: number;
  /** Upload bytes per second */
  txPerSec: number;
  /** Total bytes per second */
  totalPerSec: number;
}

export interface SpeedDeltaResult {
  rxPerSec: number;
  txPerSec: number;
  totalPerSec: number;
  rxDelta: number;
  txDelta: number;
  valid: boolean;
}

export const HISTORY_WINDOW_SECONDS = 30;
export const TRAFFIC_STATS_UNSUPPORTED = -1;

/**
 * Formats bytes per second automatically into B/s, KB/s, or MB/s.
 * Mirrors lib/utils/speed_formatter.dart exactly.
 */
export function formatSpeed(bytesPerSecond: number): FormattedSpeed {
  const safe = Number.isFinite(bytesPerSecond) && bytesPerSecond > 0 ? bytesPerSecond : 0;

  if (safe < 1024) {
    const value = Math.round(safe).toString();
    return { value, unit: 'B/s', formatted: `${value} B/s` };
  }

  const kb = safe / 1024;
  if (kb < 1024) {
    const value = kb < 10 ? kb.toFixed(1) : Math.round(kb).toString();
    return { value, unit: 'KB/s', formatted: `${value} KB/s` };
  }

  const mb = kb / 1024;
  const value = mb < 100 ? mb.toFixed(2) : mb.toFixed(1);
  return { value, unit: 'MB/s', formatted: `${value} MB/s` };
}

/**
 * Formats cumulative byte totals for session download/upload summaries.
 */
export function formatTotalBytes(bytes: number): string {
  const safe = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  if (safe < 1024) return `${Math.round(safe)} B`;
  const kb = safe / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}

/**
 * Calculates per-second download and upload speeds from consecutive
 * Android TrafficStats counter snapshots.
 */
export function computeSpeedDelta(
  prevRx: number,
  prevTx: number,
  currRx: number,
  currTx: number,
  elapsedMs: number
): SpeedDeltaResult {
  if (
    prevRx === TRAFFIC_STATS_UNSUPPORTED ||
    prevTx === TRAFFIC_STATS_UNSUPPORTED ||
    currRx === TRAFFIC_STATS_UNSUPPORTED ||
    currTx === TRAFFIC_STATS_UNSUPPORTED ||
    elapsedMs <= 0
  ) {
    return {
      rxPerSec: 0,
      txPerSec: 0,
      totalPerSec: 0,
      rxDelta: 0,
      txDelta: 0,
      valid: false,
    };
  }

  // Guard against counter resets when switching radios or rebooting counters.
  const rxDelta = currRx >= prevRx ? currRx - prevRx : 0;
  const txDelta = currTx >= prevTx ? currTx - prevTx : 0;
  const elapsedSec = elapsedMs / 1000;

  const rxPerSec = rxDelta / elapsedSec;
  const txPerSec = txDelta / elapsedSec;

  return {
    rxPerSec,
    txPerSec,
    totalPerSec: rxPerSec + txPerSec,
    rxDelta,
    txDelta,
    valid: true,
  };
}

/**
 * Appends a new sample to the sliding history window, keeping at most maxSamples.
 */
export function pushHistorySample(
  history: SpeedSample[],
  sample: SpeedSample,
  maxSamples: number = HISTORY_WINDOW_SECONDS
): SpeedSample[] {
  const next = [...history, sample];
  return next.length > maxSamples ? next.slice(next.length - maxSamples) : next;
}

/**
 * Computes a clean adaptive chart ceiling (in bytes/sec) so both low KB/s
 * browsing and multi-MB/s downloads stay readable on the 30s line chart.
 */
export function computeChartCeiling(samples: SpeedSample[]): number {
  const maxVal = samples.reduce(
    (acc, s) => Math.max(acc, s.rxPerSec, s.txPerSec),
    0
  );
  if (maxVal <= 0) return 10 * 1024; // 10 KB/s baseline
  const padded = maxVal * 1.25;
  if (padded < 1024) return Math.ceil(padded / 256) * 256;
  if (padded < 1024 * 1024) {
    const step = padded < 100 * 1024 ? 10 * 1024 : 100 * 1024;
    return Math.ceil(padded / step) * step;
  }
  const step = padded < 10 * 1024 * 1024 ? 1024 * 1024 : 5 * 1024 * 1024;
  return Math.ceil(padded / step) * step;
}

/**
 * Generates realistic byte deltas for the interactive simulator preview.
 * Always returns 0 when disconnected.
 */
export function simulateNextByteDelta(
  connection: ConnectionType,
  profile: TrafficProfile,
  tick: number
): { rxDelta: number; txDelta: number } {
  if (connection === 'none') {
    return { rxDelta: 0, txDelta: 0 };
  }

  const wave = 0.5 + 0.5 * Math.sin(tick * 0.55);
  const pulse = 0.5 + 0.5 * Math.cos(tick * 0.27);
  const jitter = 0.8 + ((Math.sin(tick * 12.9898) * 43758.5453) % 1 + 1) % 1 * 0.4;
  const radioFactor = connection === 'wifi' ? 1 : 0.62;

  switch (profile) {
    case 'idle':
      return {
        rxDelta: Math.round((180 + wave * 640) * jitter * radioFactor),
        txDelta: Math.round((90 + pulse * 320) * jitter * radioFactor),
      };
    case 'browsing': {
      const burst = tick % 5 === 0 ? 3.2 : 1;
      return {
        rxDelta: Math.round((85_000 + wave * 420_000) * burst * jitter * radioFactor),
        txDelta: Math.round((18_000 + pulse * 95_000) * jitter * radioFactor),
      };
    }
    case 'streaming':
      return {
        rxDelta: Math.round((1_400_000 + wave * 1_900_000 + pulse * 700_000) * jitter * radioFactor),
        txDelta: Math.round((65_000 + pulse * 140_000) * jitter * radioFactor),
      };
    case 'download':
      return {
        rxDelta: Math.round((5_200_000 + wave * 4_600_000) * jitter * radioFactor),
        txDelta: Math.round((240_000 + pulse * 480_000) * jitter * radioFactor),
      };
  }
}

/**
 * Creates a deterministic initial 30-second series so the preview chart
 * renders immediately with realistic movement.
 */
export function createSeedHistory(
  connection: ConnectionType,
  profile: TrafficProfile
): { history: SpeedSample[]; totalRx: number; totalTx: number; tick: number } {
  const history: SpeedSample[] = [];
  let totalRx = 0;
  let totalTx = 0;

  for (let i = 0; i < HISTORY_WINDOW_SECONDS; i++) {
    const { rxDelta, txDelta } = simulateNextByteDelta(connection, profile, i);
    totalRx += rxDelta;
    totalTx += txDelta;
    history.push({
      t: i,
      rxPerSec: rxDelta,
      txPerSec: txDelta,
      totalPerSec: rxDelta + txDelta,
    });
  }

  return { history, totalRx, totalTx, tick: HISTORY_WINDOW_SECONDS };
}
