const test = require('node:test');
const assert = require('node:assert');
const { VerletCable, SECTORS, OrbitalTugGame } = require('../games/orbital-tug_babin/game.js');

test('VerletCable relaxes constraints and holds distances between nodes', () => {
  const cable = new VerletCable(4, 10);
  const shipPos = { x: 0, y: 0 };
  const cargoPos = { x: 50, y: 0 };
  cable.isAttached = true;

  cable.relaxConstraints(shipPos, cargoPos, 10);

  assert.strictEqual(cable.nodes[0].x, 0);
  assert.strictEqual(cable.nodes[3].x, 50);
  // Total nominal length is (4-1)*10 = 30. Actual distance is 50 -> cable is taut!
  assert.strictEqual(cable.tension > 0, true);
});

test('VerletCable slack guard results in zero tension when endpoints are close', () => {
  const cable = new VerletCable(4, 20); // total len = 60
  const shipPos = { x: 0, y: 0 };
  const cargoPos = { x: 30, y: 0 }; // distance 30 < 60
  cable.isAttached = true;

  cable.relaxConstraints(shipPos, cargoPos, 4);
  assert.strictEqual(cable.tension, 0);
});

test('All 6 progressive sectors define valid boundaries, drop zones and hazards', () => {
  assert.strictEqual(SECTORS.length, 6);

  SECTORS.forEach((sec, idx) => {
    assert.strictEqual(sec.id, idx + 1);
    assert.strictEqual(sec.shipStart.x >= 0 && sec.shipStart.x <= 800, true);
    assert.strictEqual(sec.shipStart.y >= 0 && sec.shipStart.y <= 600, true);
    assert.strictEqual(sec.dropZone.radius >= 40, true);
    assert.strictEqual(Array.isArray(sec.hazards), true);
    assert.strictEqual(sec.hazards.length >= 2, true);
  });
});

test('OrbitalTugGame updates ship momentum, cable spring impulse and sector loading', () => {
  const game = new OrbitalTugGame(null); // headless mode
  game.loadSector(0);

  assert.strictEqual(game.gameState, 'PLAYING');
  assert.strictEqual(game.ship.fuel, 100);

  // Apply thruster
  game.keys.thrust = true;
  game.update(0.1);

  // Velocity should have increased along initial angle (0 -> vx > 0)
  assert.strictEqual(game.ship.vx > 0, true);
  assert.strictEqual(game.ship.fuel < 100, true);
});
