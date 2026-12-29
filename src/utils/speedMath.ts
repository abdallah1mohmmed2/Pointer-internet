export type SpeedUnit = 'B/s' | 'KB/s' | 'MB/s' | 'bps' | 'Kbps' | 'Mbps';
export type SpeedUnitMode = 'bytes' | 'bits';
export type ConnectionType = 'wifi' | 'mobile' | 'captive' | 'none';
export type TrafficProfile = 'browsing' | 'streaming' | 'download' | 'idle';
export type ChartRange = '30s' | '5m' | '1h';
export type StabilityLevel = 'stable' | 'moderate' | 'unstable';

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

export interface SeriesStats {
  avgTotalPerSec: number;
  peakTotalPerSec: number;
  stability: StabilityLevel;
  stabilityLabel: string;
}

export interface WifiDetails {
  ssid: string;
  rssiDbm: number;
  band: '2.4 GHz' | '5 GHz' | '6 GHz';
  linkSpeedMbps: number;
  validated: boolean;
}

export interface SmartAlertConfig {
  enabled: boolean;
  lowSpeedThresholdKbps: number;
  sessionLimitMb: number;
}

export interface SpeedDeltaResult {
  rxPerSec: number;
  txPerSec: number;
  totalPerSec: number;
  rxDelta: number;
  txDelta: number;
  valid: boolean;
}

export interface AppUsageEntry {
  packageName: string;
  appName: string;
  wifiBytes: number;
  mobileBytes: number;
}

export interface NetworkEventEntry {
  id: string;
  timestamp: string;
  kind: 'disconnect' | 'reconnect' | 'low_speed' | 'quota_warning' | 'captive' | 'session_limit';
  message: string;
}

export interface PingMeasurement {
  latencyMs: number;
  jitterMs: number;
  packetLossPct: number;
  host: string;
  measuredAt: string;
}

export const HISTORY_WINDOW_SECONDS = 30;
export const TRAFFIC_STATS_UNSUPPORTED = -1;

/**
 * Formats bytes per second automatically into either:
 * - Bytes/sec (B/s, KB/s, MB/s) when mode === 'bytes'
 * - Bits/sec (bps, Kbps, Mbps) when mode === 'bits'
 * Mirrors lib/utils/speed_formatter.dart exactly.
 */
export function formatSpeed(
  bytesPerSecond: number,
  mode: SpeedUnitMode = 'bytes'
): FormattedSpeed {
  const safe = Number.isFinite(bytesPerSecond) && bytesPerSecond > 0 ? bytesPerSecond : 0;

  if (mode === 'bits') {
    const bps = safe * 8;
    if (bps < 1000) {
      const value = Math.round(bps).toString();
      return { value, unit: 'bps', formatted: `${value} bps` };
    }
    const kbps = bps / 1000;
    if (kbps < 1000) {
      const value = kbps < 10 ? kbps.toFixed(1) : Math.round(kbps).toString();
      return { value, unit: 'Kbps', formatted: `${value} Kbps` };
    }
    const mbps = kbps / 1000;
    const value = mbps < 100 ? mbps.toFixed(2) : mbps.toFixed(1);
    return { value, unit: 'Mbps', formatted: `${value} Mbps` };
  }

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
 * Formats cumulative byte totals for session & quota summaries.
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
 * Computes mobile data quota usage percentage clamped between 0 and 100.
 */
export function computeQuotaPercent(usedBytes: number, limitGb: number): number {
  if (!Number.isFinite(limitGb) || limitGb <= 0) return 0;
  const limitBytes = limitGb * 1024 * 1024 * 1024;
  const pct = (Math.max(0, usedBytes) / limitBytes) * 100;
  return Math.min(100, Math.round(pct * 10) / 10);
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
  if (maxVal <= 0) return 10 * 1024;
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
 * Generates an RFC 4180-safe CSV report combining speed history and outage events.
 */
export function buildSpeedCsvReport(
  samples: SpeedSample[],
  events: NetworkEventEntry[],
  unitMode: SpeedUnitMode
): string {
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const lines: string[] = [
    `sample_second,download_bytes_per_sec,upload_bytes_per_sec,total_formatted_${unitMode}`,
  ];

  for (const s of samples) {
    const formattedTotal = formatSpeed(s.totalPerSec, unitMode).formatted;
    lines.push(
      `${s.t},${Math.round(s.rxPerSec)},${Math.round(s.txPerSec)},${esc(formattedTotal)}`
    );
  }

  if (events.length > 0) {
    lines.push('');
    lines.push('event_time,event_kind,event_message');
    for (const ev of events) {
      lines.push(`${esc(ev.timestamp)},${esc(ev.kind)},${esc(ev.message)}`);
    }
  }

  return lines.join('\n');
}

/**
 * Simulates a realistic on-demand Ping / Latency check for the preview.
 */
export function simulatePingCheck(
  connection: ConnectionType,
  seed: number
): PingMeasurement {
  const measuredAt = new Date().toLocaleTimeString('ar-EG', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  if (connection === 'none' || connection === 'captive') {
    return {
      latencyMs: 0,
      jitterMs: 0,
      packetLossPct: 100,
      host: '1.1.1.1',
      measuredAt,
    };
  }
  const base = connection === 'wifi' ? 21 : 48;
  const variance = Math.round(Math.abs(Math.sin(seed * 1.7)) * (connection === 'wifi' ? 14 : 26));
  const jitterMs = Math.max(2, Math.round(variance * 0.35));
  const packetLossPct = connection === 'mobile' && seed % 3 === 0 ? 5 : 0;
  return {
    latencyMs: base + variance,
    jitterMs,
    packetLossPct,
    host: '1.1.1.1',
    measuredAt,
  };
}

/**
 * Generates realistic byte deltas for the interactive simulator preview.
 */
export function simulateNextByteDelta(
  connection: ConnectionType,
  profile: TrafficProfile,
  tick: number
): { rxDelta: number; txDelta: number } {
  if (connection === 'none') {
    return { rxDelta: 0, txDelta: 0 };
  }
  if (connection === 'captive') {
    // Connected to router/captive portal with tiny keepalive probes but no internet
    return {
      rxDelta: tick % 4 === 0 ? 120 : 0,
      txDelta: tick % 4 === 0 ? 80 : 0,
    };
  }

  const wave = 0.5 + 0.5 * Math.sin(tick * 0.55);
  const pulse = 0.5 + 0.5 * Math.cos(tick * 0.27);
  const jitter = 0.8 + (((Math.sin(tick * 12.9898) * 43758.5453) % 1) + 1) % 1 * 0.4;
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
        rxDelta: Math.round(
          (1_400_000 + wave * 1_900_000 + pulse * 700_000) * jitter * radioFactor
        ),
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
 * Computes average, peak, and coefficient-of-variation stability label
 * for the selected chart window.
 */
export function computeSeriesStats(samples: SpeedSample[]): SeriesStats {
  if (samples.length === 0) {
    return {
      avgTotalPerSec: 0,
      peakTotalPerSec: 0,
      stability: 'stable',
      stabilityLabel: 'بانتظار البيانات',
    };
  }

  let sum = 0;
  let peak = 0;
  for (const s of samples) {
    sum += s.totalPerSec;
    if (s.totalPerSec > peak) peak = s.totalPerSec;
  }
  const avg = sum / samples.length;
  if (avg <= 0) {
    return {
      avgTotalPerSec: 0,
      peakTotalPerSec: 0,
      stability: 'unstable',
      stabilityLabel: 'منقطع',
    };
  }

  let varianceSum = 0;
  for (const s of samples) {
    const diff = s.totalPerSec - avg;
    varianceSum += diff * diff;
  }
  const stdDev = Math.sqrt(varianceSum / samples.length);
  const cv = stdDev / avg;

  if (cv < 0.35) {
    return { avgTotalPerSec: avg, peakTotalPerSec: peak, stability: 'stable', stabilityLabel: 'مستقر' };
  }
  if (cv < 0.7) {
    return { avgTotalPerSec: avg, peakTotalPerSec: peak, stability: 'moderate', stabilityLabel: 'متوسط' };
  }
  return { avgTotalPerSec: avg, peakTotalPerSec: peak, stability: 'unstable', stabilityLabel: 'متذبذب' };
}

/**
 * Projects the live 30s buffer into smoothed 5m or 1h historical series
 * for the interactive multi-range selector.
 */
export function buildRangeSamples(
  liveSamples: SpeedSample[],
  range: ChartRange
): SpeedSample[] {
  if (range === '30s' || liveSamples.length === 0) return liveSamples;
  const factor = range === '5m' ? 0.86 : 0.74;
  return liveSamples.map((s, idx) => {
    const smoothPrev = liveSamples[Math.max(0, idx - 1)];
    const smoothNext = liveSamples[Math.min(liveSamples.length - 1, idx + 1)];
    const wave = 0.92 + 0.14 * Math.sin(idx * (range === '5m' ? 0.45 : 0.25));
    const rxPerSec = ((smoothPrev.rxPerSec + s.rxPerSec + smoothNext.rxPerSec) / 3) * factor * wave;
    const txPerSec = ((smoothPrev.txPerSec + s.txPerSec + smoothNext.txPerSec) / 3) * factor * wave;
    return {
      t: s.t,
      rxPerSec,
      txPerSec,
      totalPerSec: rxPerSec + txPerSec,
    };
  });
}

/**
 * Converts RSSI dBm (-100..-30) to a clean 0..100% Wi-Fi signal strength meter.
 */
export function getWifiSignalPercent(rssiDbm: number): number {
  if (!Number.isFinite(rssiDbm)) return 0;
  return Math.max(0, Math.min(100, Math.round(((rssiDbm + 95) / 60) * 100)));
}

/**
 * Evaluates custom smart alert thresholds against current live metrics.
 */
export function evaluateSmartAlert(
  config: SmartAlertConfig,
  totalBytesPerSec: number,
  sessionTotalBytes: number,
  connection: ConnectionType
): { kind: 'low_speed' | 'session_limit'; message: string } | null {
  if (!config.enabled || connection === 'none' || connection === 'captive') {
    return null;
  }
  const thresholdBytes = config.lowSpeedThresholdKbps * 1024;
  if (thresholdBytes > 0 && totalBytesPerSec > 0 && totalBytesPerSec < thresholdBytes) {
    return {
      kind: 'low_speed',
      message: `تنبيه: هبطت السرعة دون ${config.lowSpeedThresholdKbps} KB/s`,
    };
  }
  const limitBytes = config.sessionLimitMb * 1024 * 1024;
  if (limitBytes > 0 && sessionTotalBytes >= limitBytes) {
    return {
      kind: 'session_limit',
      message: `تنبيه: تجاوز استهلاك الجلسة ${config.sessionLimitMb} MB`,
    };
  }
  return null;
}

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

/**
 * Sample per-app NetworkStatsManager entries for the interactive preview.
 */
export const SEED_APP_USAGE: AppUsageEntry[] = [
  {
    packageName: 'com.google.android.youtube',
    appName: 'YouTube',
    wifiBytes: 1_840_000_000,
    mobileBytes: 420_000_000,
  },
  {
    packageName: 'com.instagram.android',
    appName: 'Instagram',
    wifiBytes: 620_000_000,
    mobileBytes: 310_000_000,
  },
  {
    packageName: 'com.android.chrome',
    appName: 'Chrome',
    wifiBytes: 410_000_000,
    mobileBytes: 165_000_000,
  },
  {
    packageName: 'org.telegram.messenger',
    appName: 'Telegram',
    wifiBytes: 280_000_000,
    mobileBytes: 94_000_000,
  },
  {
    packageName: 'com.whatsapp',
    appName: 'WhatsApp',
    wifiBytes: 145_000_000,
    mobileBytes: 82_000_000,
  },
];

export const SEED_NETWORK_EVENTS: NetworkEventEntry[] = [
  {
    id: 'ev-1',
    timestamp: '09:38:12',
    kind: 'reconnect',
    message: 'تم الاتصال بشبكة Wi-Fi بنجاح',
  },
  {
    id: 'ev-2',
    timestamp: '09:14:04',
    kind: 'low_speed',
    message: 'هبوط مؤقت في السرعة أقل من 120 KB/s',
  },
  {
    id: 'ev-3',
    timestamp: '09:11:49',
    kind: 'disconnect',
    message: 'انقطع الاتصال بالإنترنت لمدة 18 ثانية',
  },
];
