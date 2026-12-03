/**
 * Unit tests for Physarum Slime Simulation (scripts/test-physarum-slime.js)
 */

const test = require('node:test');
const assert = require('node:assert');
const PS = require('../assets/js/physarum-slime.js');

test('3-sensor steering direction decision logic', (t) => {
  const currentAngle = 0.0;
  const turnSpeed = 0.5;

  // Center stronger: keep straight
  assert.strictEqual(PS.decideSteeringAngle(currentAngle, 10.0, 2.0, 2.0, turnSpeed), 0.0);

  // Left sensor stronger: steer left (angle - turnSpeed)
  assert.strictEqual(PS.decideSteeringAngle(currentAngle, 2.0, 10.0, 1.0, turnSpeed), -0.5);

  // Right sensor stronger: steer right (angle + turnSpeed)
  assert.strictEqual(PS.decideSteeringAngle(currentAngle, 2.0, 1.0, 10.0, turnSpeed), 0.5);
});

test('Periodic boundary wrapping around toroidal edges', (t) => {
  const w = 100;
  const h = 100;
  const trail = new Float32Array(w * h);
  trail[0] = 42.0; // Top-left at (0, 0)

  // Sample negative coords should wrap to 99, 99
  trail[99 * w + 99] = 99.0;
  assert.strictEqual(PS.sampleTrail(trail, w, h, -1, -1), 99.0);
  assert.strictEqual(PS.sampleTrail(trail, w, h, 100, 100), 42.0);
});

test('Physarum simulation steps and updates trail buffer', (t) => {
  const sim = PS.createPhysarumSimulation(50, 50, 100);
  assert.strictEqual(sim.agentX.length, 100);
  assert.strictEqual(sim.trail.length, 2500);

  // Step simulation
  PS.stepPhysarum(sim);

  // Verify non-empty trail deposited
  let totalTrail = 0;
  for (let i = 0; i < sim.trail.length; i++) {
    totalTrail += sim.trail[i];
  }
  assert.ok(totalTrail > 0, 'Agents deposited pheromone trails');
});
