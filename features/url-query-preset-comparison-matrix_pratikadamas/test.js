'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  DEFAULT_PRESET_A,
  DEFAULT_PRESET_B,
  createMatrix,
  init,
  destroy
} = require('./feature.js');

describe('URL Query Preset Comparison Matrix', () => {
  it('updates only the changed diff row in preset A without altering preset B', () => {
    const matrix = createMatrix();
    const before = matrix.getSnapshot();
    const modeBefore = before.rows.find((r) => r.key === 'mode');
    assert.equal(modeBefore.diff, false);

    const after = matrix.setField('A', 'mode', 'puzzle');
    const modeAfter = after.rows.find((r) => r.key === 'mode');
    const themeAfter = after.rows.find((r) => r.key === 'theme');

    assert.equal(after.presetA.mode, 'puzzle');
    assert.equal(after.presetB.mode, DEFAULT_PRESET_B.mode);
    assert.equal(modeAfter.diff, true);
    assert.equal(themeAfter.diff, false);

    const resetSnap = matrix.reset();
    assert.deepEqual(resetSnap.presetA, DEFAULT_PRESET_A);
    assert.deepEqual(resetSnap.presetB, DEFAULT_PRESET_B);
  });

  it('initializes and tears down cleanly without DOM', () => {
    const instance = init(null);
    assert.ok(instance);
    destroy();
  });
});
