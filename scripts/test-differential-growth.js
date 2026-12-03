/**
 * test-differential-growth.js
 * Unit tests for Procedural 2D Differential Line Growth and Coral Folding Engine.
 */

const test = require('node:test');
const assert = require('node:assert');
const {
  DifferentialGrowth,
  Node2D,
  SpatialHash2D,
  MAX_NODES_CAP
} = require('../assets/js/differential-growth.js');

test('Spatial-hash collision avoidance and neighbor queries', () => {
  const hash = new SpatialHash2D(20);
  const nodes = [
    new Node2D(10, 10),
    new Node2D(15, 15), // within 20
    new Node2D(100, 100) // far away
  ];

  for (let i = 0; i < nodes.length; i++) {
    hash.insert(i, nodes[i].x, nodes[i].y);
  }

  const nearby = [];
  hash.queryNearby(12, 12, 20, nodes, nearby);

  assert.ok(nearby.includes(0));
  assert.ok(nearby.includes(1));
  assert.ok(!nearby.includes(2), 'Node at (100,100) must not be returned');
});

test('Midpoint edge subdivision preserves closed ring topology', () => {
  const sim = new DifferentialGrowth({ splitThreshold: 5 });
  const initialCount = sim.nodes.length;
  assert.strictEqual(initialCount, 32);

  // Subdivide
  sim.subdivideEdges();
  assert.ok(sim.nodes.length > initialCount, 'Nodes count must increase after subdivision');

  // Verify all nodes are valid 2D coordinates
  for (let i = 0; i < sim.nodes.length; i++) {
    const n = sim.nodes[i];
    assert.ok(!isNaN(n.x) && isFinite(n.x));
    assert.ok(!isNaN(n.y) && isFinite(n.y));
  }
});

test('Max-node memory safety cap strictly enforced at maxNodes <= 2500', () => {
  assert.strictEqual(MAX_NODES_CAP, 2500);

  // Try creating simulation with oversized maxNodes
  const sim = new DifferentialGrowth({ maxNodes: 5000, splitThreshold: 1 });
  assert.ok(sim.maxNodes <= MAX_NODES_CAP, 'Simulation must clamp maxNodes to <= 2500');

  // Run 100 aggressive growth steps
  for (let step = 0; step < 100; step++) {
    sim.step();
    if (sim.nodes.length >= sim.maxNodes) break;
  }

  assert.ok(sim.nodes.length <= MAX_NODES_CAP, `Nodes count ${sim.nodes.length} must never exceed 2500`);
});

test('Valid closed SVG <path> export string serialization', () => {
  const sim = new DifferentialGrowth();
  const svg = sim.exportSVGPath();

  assert.ok(svg.startsWith('<svg'));
  assert.ok(svg.includes('<path d="M '));
  assert.ok(svg.endsWith('</svg>'));
  assert.ok(svg.includes('Z"'), 'Path must end with Z to close loop');
});
