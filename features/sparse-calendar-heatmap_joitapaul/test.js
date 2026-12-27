'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const heatmap = require('./feature.js');

test('an explicit zero does not turn an unchecked nearby date into zero', () => {
  const days = heatmap.buildCalendarDays(2026, [
    { date: '2026-01-01', count: 0 }
  ]);

  assert.equal(days[0].status, 'zero');
  assert.equal(days[0].count, 0);
  assert.equal(days[1].status, 'missing');
  assert.equal(days[1].count, null);
});

test('adding a zero entry leaves other omitted dates missing', () => {
  const entries = [{ date: '2026-01-01', count: 0 }];
  const before = heatmap.buildCalendarDays(2026, entries);
  const after = heatmap.buildCalendarDays(2026, entries.concat({
    date: '2026-01-03',
    count: 0
  }));

  assert.equal(before[1].status, 'missing');
  assert.equal(after[1].status, 'missing');
  assert.equal(after[2].status, 'zero');
});

test('focus descriptions explain the difference between zero and missing', () => {
  const days = heatmap.buildCalendarDays(2026, [
    { date: '2026-01-01', count: 0 }
  ]);

  assert.match(heatmap.describeDay(days[0]), /Zero activity recorded.*explicit entry of 0/);
  assert.match(heatmap.describeDay(days[1]), /Missing data.*not treated as zero/);
});

test('the calendar includes leap days and assigns activity levels', () => {
  const days = heatmap.buildCalendarDays(2024, [
    { date: '2024-02-29', count: 10 }
  ]);
  const leapDay = days.find((day) => day.date === '2024-02-29');

  assert.equal(days.length, 366);
  assert.equal(leapDay.status, 'activity');
  assert.equal(leapDay.level, 4);
});

test('invalid, duplicate, and out-of-year entries are rejected', () => {
  assert.throws(() => heatmap.buildCalendarDays(2026, [
    { date: '2026-02-30', count: 0 }
  ]), /valid calendar date/);
  assert.throws(() => heatmap.buildCalendarDays(2026, [
    { date: '2026-01-01', count: 0 },
    { date: '2026-01-01', count: 1 }
  ]), /Duplicate entry date/);
  assert.throws(() => heatmap.buildCalendarDays(2026, [
    { date: '2025-12-31', count: 1 }
  ]), /selected year/);
});
