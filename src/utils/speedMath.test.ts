import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatSpeed,
  formatTotalBytes,
  computeSpeedDelta,
  pushHistorySample,
  computeChartCeiling,
  simulateNextByteDelta,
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

test('formatTotalBytes formats cumulative data usage cleanly', () => {
  assert.equal(formatTotalBytes(0), '0 B');
  assert.equal(formatTotalBytes(2048), '2.0 KB');
  assert.equal(formatTotalBytes(5.4 * 1024 * 1024), '5.4 MB');
  assert.equal(formatTotalBytes(1.25 * 1024 * 1024 * 1024), '1.25 GB');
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

test('simulateNextByteDelta returns zero bytes when disconnected', () => {
  assert.deepEqual(simulateNextByteDelta('none', 'download', 5), { rxDelta: 0, txDelta: 0 });
  const wifi = simulateNextByteDelta('wifi', 'streaming', 5);
  assert.ok(wifi.rxDelta > 0);
  assert.ok(wifi.txDelta > 0);
});
