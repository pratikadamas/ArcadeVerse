import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { TrussPhysicsSolver, TimberTrussGame, TRUSS_CANYONS } = require('../games/timber-truss_your-name/game.js');

describe('Timber Truss Bridge Stress Physics Engine', () => {
  it('contains 10 progressive canyon crossing levels', () => {
    assert.strictEqual(TRUSS_CANYONS.length, 10);
    TRUSS_CANYONS.forEach(c => {
      assert.ok(c.id);
      assert.ok(c.name);
      assert.ok(c.span > 0);
      assert.ok(c.budget > 0);
    });
  });

  it('computes axial tension/compression stress in deformed beams', () => {
    const nodes = [
      { id: 0, x: 0, y: 0, vx: 0, vy: 0, isFixed: true },
      { id: 1, x: 100, y: 0, vx: 0, vy: 0, isFixed: false }
    ];
    const beams = [
      {
        id: 0,
        node1: 0,
        node2: 1,
        restLength: 100,
        yieldLimit: 0.20,
        currentStress: 0,
        isCompression: false,
        isBroken: false
      }
    ];

    // Displace node 1 outward by 10 units (10% strain)
    nodes[1].x = 110;

    TrussPhysicsSolver.relaxTruss(nodes, beams, 1, 0);
    assert.ok(beams[0].currentStress > 0.4);
    assert.strictEqual(beams[0].isCompression, false);
  });

  it('snaps beams when axial strain exceeds yield limit', () => {
    const nodes = [
      { id: 0, x: 0, y: 0, vx: 0, vy: 0, isFixed: true },
      { id: 1, x: 150, y: 0, vx: 0, vy: 0, isFixed: false }
    ];
    const beams = [
      {
        id: 0,
        node1: 0,
        node2: 1,
        restLength: 100,
        yieldLimit: 0.15, // 15% max strain
        currentStress: 0,
        isCompression: false,
        isBroken: false
      }
    ];

    TrussPhysicsSolver.relaxTruss(nodes, beams, 1, 0);
    assert.strictEqual(beams[0].isBroken, true);
  });

  it('adds beams and deducts construction budget', () => {
    const game = new TimberTrussGame(760, 480);
    const initBudget = game.budget;

    const b = game.addBeam(0, 1, 'TIMBER');
    assert.ok(b);
    assert.strictEqual(game.budget, initBudget - 20);
    assert.strictEqual(game.beams.length, 1);
  });
});
