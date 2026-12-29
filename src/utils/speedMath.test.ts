import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatSpeed,
  formatTotalBytes,
  computeQuotaPercent,
  computeSpeedDelta,
  pushHistorySample,
  computeChartCeiling,
  buildSpeedCsvReport,
  simulatePingCheck,
  simulateNextByteDelta,
  computeSeriesStats,
  buildRangeSamples,
  getWifiSignalPercent,
  evaluateSmartAlert,
  TRAFFIC_STATS_UNSUPPORTED,
  HISTORY_WINDOW_SECONDS,
  type SpeedSample,
} from './speedMath';

test('formatSpeed scales automatically across B/s, KB/s, and MB/s', () => {
  assert.deepEqual(formatSpeed(0), { value: '0', unit: 'B/s', formatted: '0 B/s' });
  assert.deepEqual(formatSpeed(-150), { value: '0', unit: 'B/s', formatted: '0 B/s' });
  assert.deepEqual(formatSpeed(512.4), { value: '512', unit: 'B/s', formatted: '512 B/s' });
  assert.deepEqual(formatSpeed(1024), { value: '1.0', unit: 'KB/s', formatted: '1.0 KB/s' });
  assert.deepEqual(formatSpeed(256 * 1024), { value: '256', unit: 'KB/s', formatted: '256 KB/s' });
  assert.deepEqual(formatSpeed(1024 * 1024), { value: '1.00', unit: 'MB/s', formatted: '1.00 MB/s' });
  assert.deepEqual(formatSpeed(12.5 * 1024 * 1024), {
    value: '12.50',
    unit: 'MB/s',
    formatted: '12.50 MB/s',
  });
});

test('formatSpeed converts accurately to bits mode (bps, Kbps, Mbps)', () => {
  assert.deepEqual(formatSpeed(100, 'bits'), { value: '800', unit: 'bps', formatted: '800 bps' });
  assert.deepEqual(formatSpeed(1000, 'bits'), { value: '8.0', unit: 'Kbps', formatted: '8.0 Kbps' });
  assert.deepEqual(formatSpeed(1_250_000, 'bits'), {
    value: '10.00',
    unit: 'Mbps',
    formatted: '10.00 Mbps',
  });
});

test('formatTotalBytes and computeQuotaPercent calculate cleanly', () => {
  assert.equal(formatTotalBytes(0), '0 B');
  assert.equal(formatTotalBytes(2048), '2.0 KB');
  assert.equal(formatTotalBytes(5.4 * 1024 * 1024), '5.4 MB');
  assert.equal(formatTotalBytes(1.25 * 1024 * 1024 * 1024), '1.25 GB');

  assert.equal(computeQuotaPercent(5 * 1024 * 1024 * 1024, 10), 50);
  assert.equal(computeQuotaPercent(15 * 1024 * 1024 * 1024, 10), 100);
  assert.equal(computeQuotaPercent(1000, 0), 0);
});

test('computeSpeedDelta calculates accurate per-second rates with variable elapsedMs', () => {
  const res = computeSpeedDelta(1000, 500, 6000, 1500, 2000);
  assert.equal(res.valid, true);
  assert.equal(res.rxDelta, 5000);
  assert.equal(res.txDelta, 1000);
  assert.equal(res.rxPerSec, 2500);
  assert.equal(res.txPerSec, 500);
  assert.equal(res.totalPerSec, 3000);
});

test('computeSpeedDelta handles TrafficStats.UNSUPPORTED and counter resets', () => {
  const unsupported = computeSpeedDelta(
    TRAFFIC_STATS_UNSUPPORTED,
    100,
    500,
    200,
    1000
  );
  assert.equal(unsupported.valid, false);
  assert.equal(unsupported.totalPerSec, 0);

  const reset = computeSpeedDelta(9000, 5000, 1200, 6000, 1000);
  assert.equal(reset.valid, true);
  assert.equal(reset.rxPerSec, 0);
  assert.equal(reset.txPerSec, 1000);

  const zeroElapsed = computeSpeedDelta(0, 0, 100, 100, 0);
  assert.equal(zeroElapsed.valid, false);
});

test('pushHistorySample keeps sliding window capped at 30 samples', () => {
  let buf: SpeedSample[] = [];
  for (let i = 0; i < 42; i++) {
    buf = pushHistorySample(buf, {
      t: i,
      rxPerSec: i * 100,
      txPerSec: i * 10,
      totalPerSec: i * 110,
    });
  }
  assert.equal(buf.length, HISTORY_WINDOW_SECONDS);
  assert.equal(buf[0].t, 12);
  assert.equal(buf[buf.length - 1].t, 41);
});

test('computeChartCeiling always exceeds peak sample with readable step', () => {
  assert.equal(computeChartCeiling([]), 10 * 1024);
  const ceiling = computeChartCeiling([
    { t: 0, rxPerSec: 1.5 * 1024 * 1024, txPerSec: 120 * 1024, totalPerSec: 1.62 * 1024 * 1024 },
  ]);
  assert.ok(ceiling > 1.5 * 1024 * 1024);
});

test('buildSpeedCsvReport outputs headers, escaped events, and selected unit mode', () => {
  const csv = buildSpeedCsvReport(
    [{ t: 1, rxPerSec: 1_250_000, txPerSec: 0, totalPerSec: 1_250_000 }],
    [{ id: '1', timestamp: '09:00:00', kind: 'disconnect', message: 'انقطاع "قصير"' }],
    'bits'
  );
  assert.ok(csv.includes('total_formatted_bits'));
  assert.ok(csv.includes('"10.00 Mbps"'));
  assert.ok(csv.includes('""قصير""'));
});

test('simulatePingCheck reports 100% packet loss when offline or captive', () => {
  const offline = simulatePingCheck('none', 1);
  assert.equal(offline.packetLossPct, 100);
  assert.equal(offline.latencyMs, 0);

  const captive = simulatePingCheck('captive', 1);
  assert.equal(captive.packetLossPct, 100);

  const wifi = simulatePingCheck('wifi', 2);
  assert.ok(wifi.latencyMs > 0);
  assert.equal(wifi.packetLossPct, 0);
});

test('simulateNextByteDelta returns zero bytes when disconnected', () => {
  assert.deepEqual(simulateNextByteDelta('none', 'download', 5), { rxDelta: 0, txDelta: 0 });
  const wifi = simulateNextByteDelta('wifi', 'streaming', 5);
  assert.ok(wifi.rxDelta > 0);
  assert.ok(wifi.txDelta > 0);
});

test('computeSeriesStats classifies stable and unstable series accurately', () => {
  const stable = computeSeriesStats([
    { t: 1, rxPerSec: 1000, txPerSec: 100, totalPerSec: 1100 },
    { t: 2, rxPerSec: 1050, txPerSec: 110, totalPerSec: 1160 },
    { t: 3, rxPerSec: 980, txPerSec: 95, totalPerSec: 1075 },
  ]);
  assert.equal(stable.stability, 'stable');
  assert.ok(stable.peakTotalPerSec >= stable.avgTotalPerSec);

  const unstable = computeSeriesStats([
    { t: 1, rxPerSec: 100, txPerSec: 0, totalPerSec: 100 },
    { t: 2, rxPerSec: 9000, txPerSec: 0, totalPerSec: 9000 },
    { t: 3, rxPerSec: 50, txPerSec: 0, totalPerSec: 50 },
  ]);
  assert.equal(unstable.stability, 'unstable');
});

test('buildRangeSamples preserves sample length and smooths longer windows', () => {
  const live = [
    { t: 1, rxPerSec: 1000, txPerSec: 200, totalPerSec: 1200 },
    { t: 2, rxPerSec: 3000, txPerSec: 400, totalPerSec: 3400 },
    { t: 3, rxPerSec: 2000, txPerSec: 300, totalPerSec: 2300 },
  ];
  assert.equal(buildRangeSamples(live, '30s'), live);
  assert.equal(buildRangeSamples(live, '5m').length, live.length);
  assert.equal(buildRangeSamples(live, '1h').length, live.length);
});

test('getWifiSignalPercent clamps RSSI dBm cleanly between 0 and 100', () => {
  assert.equal(getWifiSignalPercent(-110), 0);
  assert.equal(getWifiSignalPercent(-30), 100);
  assert.equal(getWifiSignalPercent(-65), 50);
});

test('evaluateSmartAlert triggers low speed and session limit alerts correctly', () => {
  const low = evaluateSmartAlert(
    { enabled: true, lowSpeedThresholdKbps: 200, sessionLimitMb: 500 },
    100 * 1024,
    10 * 1024 * 1024,
    'wifi'
  );
  assert.equal(low?.kind, 'low_speed');

  const cap = evaluateSmartAlert(
    { enabled: true, lowSpeedThresholdKbps: 100, sessionLimitMb: 100 },
    2 * 1024 * 1024,
    120 * 1024 * 1024,
    'mobile'
  );
  assert.equal(cap?.kind, 'session_limit');

  const off = evaluateSmartAlert(
    { enabled: false, lowSpeedThresholdKbps: 500, sessionLimitMb: 1 },
    10,
    999999999,
    'wifi'
  );
  assert.equal(off, null);
});
