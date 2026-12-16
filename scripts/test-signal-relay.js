/**
 * scripts/test-signal-relay.js
 * Automated unit test for 'Signal Relay' optical puzzle game
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const SignalRelay = require('../games/signal-relay_babin/game.js');

test('SignalRelay: RGB additive color mask bitwise mixing', () => {
  const red = SignalRelay.COLOR_MASK.RED;       // 1
  const green = SignalRelay.COLOR_MASK.GREEN;   // 2
  const blue = SignalRelay.COLOR_MASK.BLUE;     // 4

  assert.equal(red | green, SignalRelay.COLOR_MASK.YELLOW);   // 3
  assert.equal(red | blue, SignalRelay.COLOR_MASK.MAGENTA);   // 5
  assert.equal(green | blue, SignalRelay.COLOR_MASK.CYAN);    // 6
  assert.equal(red | green | blue, SignalRelay.COLOR_MASK.WHITE); // 7
});

test('SignalRelay: Handcrafted levels data integrity (10 levels)', () => {
  assert.equal(SignalRelay.LEVELS.length, 10, 'Must have at least 10 levels');
  for (let i = 0; i < SignalRelay.LEVELS.length; i++) {
    const lvl = SignalRelay.LEVELS[i];
    assert.ok(lvl.id === i + 1);
    assert.ok(lvl.gridSize >= 6);
    assert.ok(lvl.emitters.length > 0, `Level ${i + 1} must have emitters`);
    assert.ok(lvl.receivers.length > 0, `Level ${i + 1} must have receivers`);
  }
});

test('SignalRelay: Optical raytracing and mirror reflection', () => {
  const raytracer = new SignalRelay.Raytracer(6);
  // Level 1: Emitter at (0, 1) going East, mirror at (3, 1) rot 1 reflects South to (3, 5)
  const lvl1 = {
    gridSize: 6,
    emitters: [{ x: 0, y: 1, dir: 'E', mask: SignalRelay.COLOR_MASK.RED }],
    receivers: [{ x: 3, y: 5, targetMask: SignalRelay.COLOR_MASK.RED }],
    components: [{ x: 3, y: 1, type: SignalRelay.TYPE.MIRROR, rot: 1, fixed: false }]
  };

  const res = raytracer.trace(lvl1);
  assert.equal(res.isSolved, true, 'Level 1 must solve with rot 1 mirror');
  assert.equal(res.receiverEnergies[0], SignalRelay.COLOR_MASK.RED);
});

test('SignalRelay: Infinite mirror feedback loop termination safety', () => {
  const raytracer = new SignalRelay.Raytracer(6);
  // Facing mirrors creating an endless rectangular loop
  const loopLevel = {
    gridSize: 6,
    emitters: [{ x: 0, y: 1, dir: 'E', mask: SignalRelay.COLOR_MASK.BLUE }],
    receivers: [{ x: 5, y: 5, targetMask: SignalRelay.COLOR_MASK.BLUE }],
    components: [
      { x: 3, y: 1, type: SignalRelay.TYPE.MIRROR, rot: 1, fixed: false },
      { x: 3, y: 3, type: SignalRelay.TYPE.MIRROR, rot: 0, fixed: false },
      { x: 1, y: 3, type: SignalRelay.TYPE.MIRROR, rot: 1, fixed: false },
      { x: 1, y: 1, type: SignalRelay.TYPE.MIRROR, rot: 0, fixed: false }
    ]
  };

  // Must not freeze or hang, loop must terminate gracefully
  const res = raytracer.trace(loopLevel);
  assert.ok(res.beams.length > 0);
  assert.equal(res.isSolved, false);
});
