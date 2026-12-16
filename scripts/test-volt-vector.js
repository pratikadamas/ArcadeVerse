/**
 * Unit tests for Volt Vector (scripts/test-volt-vector.js)
 */

const test = require('node:test');
const assert = require('node:assert');
const VV = require('../games/volt-vector_babin/game.js');

test('Magnetic force calculation repulsion vs attraction sign rules', (t) => {
  const pNorth = VV.POLARITY_NORTH;
  const pSouth = VV.POLARITY_SOUTH;
  const rNorth = VV.POLARITY_NORTH;
  const rSouth = VV.POLARITY_SOUTH;

  // Floor rail (normalY = -1 pointing UP)
  // Matching polarity (North + North): interactionSign = 1.
  // forceY = 1 * (-1) * mag = negative Y (pushed upward away from floor rail)
  const repelFloor = VV.computeMagneticForce(pNorth, rNorth, 30, -1);
  assert.ok(repelFloor < 0, 'Matching polarity repels player upward away from floor');

  // Opposite polarity (South + North floor): interactionSign = -1.
  // forceY = -1 * (-1) * mag = positive Y (pulled downward into floor rail)
  const attractFloor = VV.computeMagneticForce(pSouth, rNorth, 30, -1);
  assert.ok(attractFloor > 0, 'Opposite polarity attracts player toward floor rail');
});

test('Barrier phase-pass vs collision rules', (t) => {
  assert.strictEqual(VV.canPhaseBarrier(VV.POLARITY_NORTH, VV.POLARITY_NORTH), true, 'Matching NORTH phases safely');
  assert.strictEqual(VV.canPhaseBarrier(VV.POLARITY_SOUTH, VV.POLARITY_SOUTH), true, 'Matching SOUTH phases safely');
  assert.strictEqual(VV.canPhaseBarrier(VV.POLARITY_NORTH, VV.POLARITY_SOUTH), false, 'Mismatched polarity crashes');
  assert.strictEqual(VV.canPhaseBarrier(VV.POLARITY_SOUTH, VV.POLARITY_NORTH), false, 'Mismatched polarity crashes');
});

test('Procedural track segment generation guaranteed-clearable bounds', (t) => {
  const seg0 = VV.generateProceduralSegment(0, 400, 0);
  assert.ok(seg0.rails.length >= 2, 'Has ceiling and floor rails');
  assert.strictEqual(seg0.endX, 400, 'End coordinate matches length');

  const seg3 = VV.generateProceduralSegment(400, 400, 3);
  // Segment 3 has chasm gap on floor rail
  const floorRails = seg3.rails.filter(r => r.type === 'floor');
  assert.strictEqual(floorRails.length, 0, 'Chasm gap generated without floor rail');
});
