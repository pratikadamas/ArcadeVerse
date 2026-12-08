const test = require('node:test');
const assert = require('node:assert/strict');
const { createFpsCalculator } = require('../assets/js/modal-fps-badge.js');

test('FPS calculator computes rolling average FPS and p95 frame time', () => {
  const calc = createFpsCalculator(10);
  let ts = 0;
  for (let i = 0; i < 10; i++) {
    ts += i === 9 ? 33.33 : 16.67;
    calc.pushTimestamp(ts);
  }
  const { fps, p95Ms } = calc.getMetrics();
  assert.ok(fps > 45 && fps < 65, `expected FPS ~54, got ${fps}`);
  assert.ok(Math.abs(p95Ms - 33.33) < 0.1, `expected p95 ~33.33, got ${p95Ms}`);
});
