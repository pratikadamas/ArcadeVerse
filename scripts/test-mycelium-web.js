import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { MyceliumGraphFlow, MyceliumWebGame, SOIL_MAPS } = require('../games/mycelium-web_your-name/game.js');

describe('Mycelium Web Bio-Expansion Strategy Engine', () => {
  it('contains at least 8 forest soil maps', () => {
    assert.ok(SOIL_MAPS.length >= 8);
    SOIL_MAPS.forEach(m => {
      assert.ok(m.id);
      assert.ok(m.name);
      assert.ok(m.nodeCount >= 14);
    });
  });

  it('calculates passive nutrient flow rates from owned soil nodes', () => {
    const nodes = [
      { id: 0, owner: 'PLAYER', type: 'SPORE_BASE' }, // +0.5
      { id: 1, owner: 'PLAYER', type: 'MOISTURE' },   // +1.5
      { id: 2, owner: 'PLAYER', type: 'HUMUS' },      // +3.0
      { id: 3, owner: 'RIVAL', type: 'HUMUS' }
    ];
    const flow = MyceliumGraphFlow.calculateFlowRate(nodes, [], 'PLAYER');
    assert.strictEqual(flow, 5.0);
  });

  it('rival AI chooses valid expansion edges and avoids toxic nodes', () => {
    const nodes = [
      { id: 0, owner: 'RIVAL', isToxic: false },
      { id: 1, owner: 'NEUTRAL', isToxic: true },
      { id: 2, owner: 'NEUTRAL', isToxic: false }
    ];
    const edges = [
      { id: 10, n1: 0, n2: 1 },
      { id: 11, n1: 0, n2: 2 }
    ];

    const decision = MyceliumGraphFlow.evaluateRivalGrowth(nodes, edges, 50);
    assert.ok(decision);
    assert.strictEqual(decision.to, 2); // Avoids toxic node 1
  });

  it('growing hypha branches deducts biomass and claims nodes', () => {
    const game = new MyceliumWebGame(800, 540);
    const startBiomass = game.playerBiomass;

    // Connect node 0 to first neighbor
    const edge = game.edges.find(e => e.n1 === 0 || e.n2 === 0);
    assert.ok(edge);
    const targetId = edge.n1 === 0 ? edge.n2 : edge.n1;

    const ok = game.growBranch(0, targetId);
    if (ok) {
      assert.strictEqual(game.playerBiomass, startBiomass - 25);
      const targetNode = game.nodes.find(n => n.id === targetId);
      assert.strictEqual(targetNode.owner, 'PLAYER');
    }
  });
});
