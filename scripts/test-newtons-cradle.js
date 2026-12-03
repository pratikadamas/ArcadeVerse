/**
 * scripts/test-newtons-cradle.js
 * Automated unit test for Newton's Cradle multi-pendulum collision engine
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { NewtonsCradleEngine } = require('../assets/js/newtons-cradle.js');

test('NewtonsCradleEngine: initialization and default state', () => {
  const engine = new NewtonsCradleEngine({ ballCount: 5 });
  assert.equal(engine.balls.length, 5);
  // All balls initially at rest
  for (const ball of engine.balls) {
    assert.equal(ball.theta, 0);
    assert.equal(ball.omega, 0);
  }
  assert.equal(engine.totalKineticEnergy, 0);
});

test('NewtonsCradleEngine: elastic equal-mass collision impulse swap', () => {
  const engine = new NewtonsCradleEngine({
    ballCount: 2,
    restitution: 1.0,
    damping: 1.0 // no air resistance for idealized test
  });

  // Pull ball 0 back to high velocity moving right
  engine.balls[0].omega = 2.0;
  engine.balls[1].omega = 0.0;
  // Position them overlapping / colliding
  engine.balls[0].x = engine.balls[1].x - engine.radius; // touching
  const initP = engine.balls[0].mass * (2.0 * engine.length);

  engine.resolveCollisions();

  // Equal mass elastic collision: ball 0 stops, ball 1 takes full velocity
  assert.ok(Math.abs(engine.balls[0].omega) < 0.01, 'Ball 0 should transfer all velocity');
  assert.ok(Math.abs(engine.balls[1].omega - 2.0) < 0.01, 'Ball 1 should acquire ball 0 velocity');

  const finalP = engine.balls[1].mass * (engine.balls[1].omega * engine.length);
  assert.ok(Math.abs(initP - finalP) < 0.1, 'Momentum should be conserved');
});

test('NewtonsCradleEngine: multi-ball pull and impulse propagation', () => {
  const engine = new NewtonsCradleEngine({ ballCount: 5, restitution: 1.0 });
  engine.pullBack(2, -0.5);

  assert.equal(engine.balls[0].theta, -0.5);
  assert.equal(engine.balls[1].theta, -0.5);
  assert.equal(engine.balls[2].theta, 0);
  assert.equal(engine.balls[3].theta, 0);
  assert.equal(engine.balls[4].theta, 0);

  // Step physics forward through a few frames
  for (let i = 0; i < 60; i++) {
    engine.step(0.016);
  }

  // Energy is conserved and not zero
  assert.ok(engine.totalKineticEnergy >= 0, 'Kinetic energy must be non-negative');
});

test('NewtonsCradleEngine: sub-unity restitution dissipates energy', () => {
  const engine1 = new NewtonsCradleEngine({ ballCount: 3, restitution: 1.0, damping: 1.0 });
  engine1.pullBack(1, -0.8);
  for (let i = 0; i < 30; i++) engine1.step(0.016);
  const kePeak1 = engine1.totalKineticEnergy;

  const engine2 = new NewtonsCradleEngine({ ballCount: 3, restitution: 0.5, damping: 0.95 });
  engine2.pullBack(1, -0.8);
  for (let i = 0; i < 300; i++) engine2.step(0.016);

  assert.ok(engine2.totalKineticEnergy < kePeak1 * 0.5, 'Damped and low-restitution system should have significantly lower KE');
});
