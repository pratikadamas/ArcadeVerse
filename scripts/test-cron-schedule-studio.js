const test = require('node:test');
const assert = require('node:assert/strict');
const Cron = require('../assets/js/cron-schedule-studio.js');

test('Cron parser handles step intervals and leap-year Feb 29 schedules', () => {
  const stepRuns = Cron.getNextOccurrences('*/15 * * * *', new Date('2024-01-01T00:00:00Z'), 4);
  assert.deepEqual(
    stepRuns.map((d) => d.toISOString()),
    [
      '2024-01-01T00:15:00.000Z',
      '2024-01-01T00:30:00.000Z',
      '2024-01-01T00:45:00.000Z',
      '2024-01-01T01:00:00.000Z'
    ]
  );

  const leapRuns = Cron.getNextOccurrences('0 12 29 2 *', new Date('2024-01-01T00:00:00Z'), 2);
  assert.equal(leapRuns[0].toISOString(), '2024-02-29T12:00:00.000Z');
  assert.equal(leapRuns[1].toISOString(), '2028-02-29T12:00:00.000Z');
});

test('Cron parser throws diagnostics on invalid field counts or out-of-range values', () => {
  assert.throws(() => Cron.parseCron('* * *'), /Expected 5 cron fields/);
  assert.throws(() => Cron.parseCron('65 * * * *'), /Out-of-bounds/);
});
