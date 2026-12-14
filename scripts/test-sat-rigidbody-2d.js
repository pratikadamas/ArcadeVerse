const test = require('node:test');
const assert = require('node:assert/strict');
const { RigidBody, makeRegularPolygon, satCollide, resolveImpulse } = require('../assets/js/sat-rigidbody-2d.js');

test('SAT detects overlap and computes valid MTV and impulse sign', () => {
  const a = new RigidBody({ x: 100, y: 100, angle: 0.4, verts: makeRegularPolygon(4, 30), vy: 50 });
  const b = new RigidBody({ x: 120, y: 120, angle: -0.2, verts: makeRegularPolygon(4, 30), vy: -50 });
  const m = satCollide(a, b);
  assert.ok(m !== null, 'Expected overlapping rotated squares to collide');
  assert.ok(m.depth > 0);
  const vyBefore = a.vy;
  resolveImpulse(a, b, m);
  assert.ok(a.vy < vyBefore, 'Impulse should push body A upward/away');

  const far = new RigidBody({ x: 400, y: 400, verts: makeRegularPolygon(4, 20) });
  assert.equal(satCollide(a, far), null);
});
