/**
 * test-bridge-truss-sim.js
 * Unit tests for 2D Bridge Truss Tension Stress Heatmap & Vehicle Load Physics Simulator.
 */

const test = require('node:test');
const assert = require('node:assert');
const {
  BridgeTrussSim,
  computeBeamStrain,
  getStressColor,
  MATERIALS
} = require('../assets/js/bridge-truss-sim.js');

test('Beam stress ratio sign: tension > 0, compression < 0', () => {
  const restLength = 100;
  const nodeA = { x: 0, y: 0 };

  // Stretched beam (Tension)
  const nodeTension = { x: 110, y: 0 };
  const strainTension = computeBeamStrain(nodeA, nodeTension, restLength);
  assert.ok(strainTension > 0, 'Stretched beam must yield positive strain (tension)');
  assert.strictEqual(strainTension, 0.1);

  // Compressed beam (Compression)
  const nodeCompression = { x: 90, y: 0 };
  const strainCompression = computeBeamStrain(nodeA, nodeCompression, restLength);
  assert.ok(strainCompression < 0, 'Compressed beam must yield negative strain (compression)');
  assert.strictEqual(strainCompression, -0.1);

  // Neutral beam
  const nodeNeutral = { x: 100, y: 0 };
  assert.strictEqual(computeBeamStrain(nodeA, nodeNeutral, restLength), 0);
});

test('Color interpolation based on tension vs compression stress', () => {
  const maxStrain = 0.15;
  const colorTens = getStressColor(0.12, maxStrain);
  const colorComp = getStressColor(-0.12, maxStrain);
  const colorNeut = getStressColor(0.0, maxStrain);

  assert.ok(colorTens.startsWith('rgb('));
  assert.ok(colorComp.startsWith('rgb('));
  assert.ok(colorNeut.startsWith('rgb('));
  assert.notStrictEqual(colorTens, colorComp);
});

test('Snap fracture removal above breaking strain limit', () => {
  const sim = new BridgeTrussSim();
  sim.clear();

  const n0 = sim.nodes[0]; // fixed anchor at (50, 220)
  const nFree = sim.addNode(150, 220, false);
  const beam = sim.addBeam(n0, nFree, 'steel');

  assert.strictEqual(beam.broken, false);
  assert.strictEqual(beam.breakingStrain, MATERIALS.steel.breakingStrain);

  // Artificially pull free node far away to exceed breaking strain (0.15)
  nFree.x = 200; // Rest length was 100, now length is 150 -> strain = 0.5 > 0.15

  // Step physics to trigger fracture check
  sim.stepPhysics(0.016);

  assert.strictEqual(beam.broken, true, 'Beam must be marked broken when exceeding breaking strain');
});

test('Anchor pinning invariance under heavy gravity load', () => {
  const sim = new BridgeTrussSim();
  // Default Warren Truss loaded
  const leftAnchor = sim.nodes[0];
  const rightAnchor = sim.nodes[1];

  const initX0 = leftAnchor.x;
  const initY0 = leftAnchor.y;
  const initX1 = rightAnchor.x;
  const initY1 = rightAnchor.y;

  // Run 100 physics steps
  for (let s = 0; s < 100; s++) {
    sim.stepPhysics(0.016);
  }

  // Anchor positions must remain strictly invariant
  assert.strictEqual(leftAnchor.x, initX0);
  assert.strictEqual(leftAnchor.y, initY0);
  assert.strictEqual(rightAnchor.x, initX1);
  assert.strictEqual(rightAnchor.y, initY1);
});

test('Budget calculation accuracy', () => {
  const sim = new BridgeTrussSim();
  sim.clear();

  const n0 = sim.nodes[0]; // (50, 220)
  const n1 = sim.addNode(150, 220); // dist = 100px = 10m
  sim.addBeam(n0, n1, 'road'); // 10m * $120 = $1200

  const cost = sim.calculateTotalCost();
  assert.strictEqual(cost, 1200);
});
