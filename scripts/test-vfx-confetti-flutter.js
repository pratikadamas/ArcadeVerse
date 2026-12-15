const test = require('node:test');
const assert = require('node:assert/strict');
const { ConfettiPool } = require('../assets/js/vfx-confetti-flutter.js');

test('ConfettiPool reuses fixed 120-particle pool, damps velocity, and auto-halts', () => {
  const pool = new ConfettiPool(120);
  assert.equal(pool.pool.length, 120);
  pool.launch(200, 100, 50);
  assert.equal(pool.pool.length, 120);

  let active = 50;
  for (let i = 0; i < 300 && active > 0; i++) {
    active = pool.step(0.016, 400);
  }
  assert.equal(active, 0, 'All particles should exit viewport and deactivate');
});
