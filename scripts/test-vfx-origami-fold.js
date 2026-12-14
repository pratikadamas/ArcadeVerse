const test = require('node:test');
const assert = require('node:assert/strict');
const { computePanelPhases } = require('../assets/js/vfx-origami-fold.js');

test('Origami fold computes staggered dihedral angles, cos(theta) luminance, and inverse order', () => {
  const fwd = computePanelPhases(0.5, 4, false);
  assert.equal(fwd.length, 4);
  assert.ok(fwd[0].angleDeg < fwd[3].angleDeg, 'First panel should unfold ahead of last panel');
  assert.ok(fwd[0].luminance > fwd[3].luminance);

  const inv = computePanelPhases(0.5, 4, true);
  assert.ok(inv[3].angleDeg < inv[0].angleDeg, 'Inverse fold should lead from last panel');
});
