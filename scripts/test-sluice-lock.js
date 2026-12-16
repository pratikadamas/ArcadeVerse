const test = require('node:test');
const assert = require('node:assert');
const { SluiceLockGame, LEVELS } = require('../games/sluice-lock_babin/game.js');

test('Mass-conserving hydrostatic equalization equalizes water levels across chambers proportional to width', () => {
  const game = new SluiceLockGame(null);
  // Equal chambers: width 100 each. Levels 100 and 20 -> equalizes to (100*100 + 20*100) / 200 = 60
  const cA = { width: 100, waterLevel: 100 };
  const cB = { width: 100, waterLevel: 20 };

  const delta = game.equalizeHydrostaticLevels(cA, cB);
  assert.strictEqual(cA.waterLevel, 60);
  assert.strictEqual(cB.waterLevel, 60);
  assert.strictEqual(delta, 4000); // 40 * 100
});

test('Asymmetric basin widths equalize correctly according to volume conservation', () => {
  const game = new SluiceLockGame(null);
  // Chamber A width 140, level 90 -> vol 12600
  // Chamber B width 60, level 30 -> vol 1800
  // Total volume 14400, total width 200 -> final level 72
  const cA = { width: 140, waterLevel: 90 };
  const cB = { width: 60, waterLevel: 30 };

  game.equalizeHydrostaticLevels(cA, cB);
  assert.strictEqual(cA.waterLevel, 72);
  assert.strictEqual(cB.waterLevel, 72);
});

test('Lock gate transit succeeds only when adjacent chamber levels match within tolerance', () => {
  const game = new SluiceLockGame(null);
  game.loadLevel(0);

  // Initially: C0 is 100, C1 is 20 (height diff 80 > 5 -> fails and damages hull!)
  const initialHull = game.barge.hull;
  const transitMismatched = game.transitGate('G0');
  assert.strictEqual(transitMismatched, false);
  assert.strictEqual(game.barge.hull < initialHull, true);

  // Now equalize with valve V0
  game.toggleValve('V0');
  // Both C0 and C1 become 60 (diff = 0 <= 5 -> safe passage!)
  const transitMatched = game.transitGate('G0');
  assert.strictEqual(transitMatched, true);
  assert.strictEqual(game.barge.currentChamberId, 'C1');
});

test('All 10 hydraulic canal levels define valid chambers, gates and valves', () => {
  assert.strictEqual(LEVELS.length, 10);

  LEVELS.forEach((lvl, idx) => {
    assert.strictEqual(lvl.id, idx + 1);
    assert.strictEqual(lvl.chambers.length >= 3, true);
    assert.strictEqual(lvl.gates.length >= 2, true);
    assert.strictEqual(lvl.valves.length >= 2, true);
    assert.strictEqual(lvl.parWater >= 80, true);
  });
});
