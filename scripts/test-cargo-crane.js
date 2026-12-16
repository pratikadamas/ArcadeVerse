const test = require('node:test');
const assert = require('node:assert');
const { CargoCraneGame, CargoType, SHIFTS } = require('../games/cargo-crane_babin/game.js');

test('Trolley acceleration couples angular acceleration into cable pendulum sway', () => {
  const game = new CargoCraneGame(null);
  const cableLen = 140;

  // Static trolley, at theta=0 -> alpha should be 0
  const alphaStatic = game.computePendulumAlpha(0, 0, cableLen, 0);
  assert.strictEqual(Math.abs(alphaStatic) < 0.001, true);

  // Trolley accelerates RIGHT (accel > 0) -> induces negative angular acceleration (sways backwards)
  const alphaAccel = game.computePendulumAlpha(0, 0, cableLen, 200);
  assert.strictEqual(alphaAccel < 0, true);
});

test('Barge Center of Mass and tilt torque shift dynamically based on container positions', () => {
  const game = new CargoCraneGame(null);
  const stacked = [
    { relX: 80, cargoType: CargoType.HEAVY }, // 20T at +80px to the right
    { relX: -20, cargoType: CargoType.LIGHT }  // 5T at -20px
  ];

  const { tiltAccel, centerOfMassX } = game.computeBargeTiltTorque(stacked, 300, 0);
  // Center of mass should be on the right side (positive)
  assert.strictEqual(centerOfMassX > 0, true);
  // Torque should accelerate tilt clockwise
  assert.strictEqual(tiltAccel > 0, true);
});

test('Safe container drop lands on barge and advances manifest queue', () => {
  const game = new CargoCraneGame(null);
  game.loadShift(0);

  // Position trolley directly above barge center (400)
  game.trolley.x = 400;
  game.cable.length = 330; // crate lands near y = 390 (>= 380)
  game.cable.theta = 0;

  game.releaseContainer();

  assert.strictEqual(game.barge.stackedCrates.length, 1);
  assert.strictEqual(game.manifestIndex, 1);
  assert.strictEqual(game.gameState, 'PLAYING');
});

test('All 6 harbor shifts define valid manifests and wave parameters', () => {
  assert.strictEqual(SHIFTS.length, 6);

  SHIFTS.forEach((shift, idx) => {
    assert.strictEqual(shift.id, idx + 1);
    assert.strictEqual(shift.bargeWidth >= 200, true);
    assert.strictEqual(shift.manifest.length >= 5, true);
  });
});
