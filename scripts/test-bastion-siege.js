/**
 * Unit tests for Bastion Siege (scripts/test-bastion-siege.js)
 */

const test = require('node:test');
const assert = require('node:assert');
const BS = require('../games/bastion-siege_babin/game.js');

test('Wind projectile integration alters trajectory velocity', (t) => {
  const proj = { x: 0, y: 0, vx: 100, vy: -50 };
  const windX = 50;
  const dt = 0.1;

  BS.integrateProjectile(proj, windX, dt);
  assert.strictEqual(proj.vx, 105, 'vx accelerated by wind');
  assert.ok(proj.vy > -50, 'vy accelerated downward by gravity');
  assert.ok(proj.x > 0, 'Projected x forward');
});

test('Material HP damage vs momentum threshold', (t) => {
  const heavyProj = { x: 10, y: 0, mass: 8.0, vx: 200, vy: 0, r: 10 };
  const glassBlock = { x: 10, y: 0, w: 20, h: 20, hp: 35, material: BS.MAT_GLASS };

  const impacted = BS.resolveBlockImpact(heavyProj, glassBlock);
  assert.strictEqual(impacted, true, 'Impact detected and resolved');
  assert.ok(glassBlock.hp < 0, 'Heavy projectile shattered fragile glass block');
});

test('Cluster split projectile conservation and spread angles', (t) => {
  const parentProj = { x: 200, y: 150, vx: 200, vy: -100, r: 12, mass: 6.0 };
  const subProjs = BS.splitClusterProjectile(parentProj);

  assert.strictEqual(subProjs.length, 3, 'Splits into exactly 3 sub-projectiles');
  let totalMass = 0;
  subProjs.forEach(sp => {
    totalMass += sp.mass;
    assert.strictEqual(sp.x, parentProj.x);
    assert.strictEqual(sp.y, parentProj.y);
  });
  assert.ok(Math.abs(totalMass - parentProj.mass) < 1e-4, 'Mass conserved across sub-projectiles');
});

test('All 8 handcrafted fortress levels pass structural validation', (t) => {
  assert.strictEqual(BS.FORTRESS_LEVELS.length, 8, 'Exactly 8 fortress levels');
  BS.FORTRESS_LEVELS.forEach((lvl, idx) => {
    assert.strictEqual(lvl.id, idx + 1, `Level ${idx + 1} has valid ID`);
    assert.ok(lvl.blocks.length >= 3, `Level ${lvl.id} has sufficient structural blocks`);
    const coreCount = lvl.blocks.filter(b => b.material.isCore).length;
    assert.ok(coreCount >= 1, `Level ${lvl.id} has at least 1 core objective`);
  });
});
