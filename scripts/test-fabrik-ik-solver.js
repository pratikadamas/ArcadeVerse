const test = require('node:test');
const assert = require('node:assert/strict');
const { FabrikChain } = require('../assets/js/fabrik-ik-solver.js');

test('FABRIK preserves exact bone lengths and converges on reachable target', () => {
  const lengths = [50, 40, 30];
  const chain = new FabrikChain({ x: 0, y: 0 }, lengths);
  const target = { x: 70, y: 50 };
  chain.solve(target, 20, 0.1);

  const end = chain.joints[chain.joints.length - 1];
  assert.ok(Math.hypot(end.x - target.x, end.y - target.y) < 0.5);

  for (let i = 0; i < lengths.length; i++) {
    const a = chain.joints[i];
    const b = chain.joints[i + 1];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    assert.ok(Math.abs(d - lengths[i]) < 1e-4);
  }
});

test('FABRIK extends collinearly when target is out of reach', () => {
  const chain = new FabrikChain({ x: 0, y: 0 }, [40, 40]);
  chain.solve({ x: 200, y: 0 });
  assert.ok(Math.abs(chain.joints[2].x - 80) < 1e-4);
  assert.ok(Math.abs(chain.joints[2].y) < 1e-4);
});
