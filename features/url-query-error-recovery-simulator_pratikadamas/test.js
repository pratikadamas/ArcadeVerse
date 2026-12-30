'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  DEFAULT_FIXTURE,
  validateQuery,
  createSimulator,
  init,
  destroy
} = require('./feature.js');

describe('URL Query Error Recovery Simulator', () => {
  it('preserves the last valid preview output when invalid inputs are submitted', () => {
    const sim = createSimulator(DEFAULT_FIXTURE);
    assert.equal(sim.getState().lastValidQuery, '?mode=arcade&level=3');
    assert.equal(sim.getState().hasError, false);

    const badEncoding = sim.submit('?bad=%E0%A4%A');
    assert.equal(badEncoding.hasError, true);
    assert.equal(badEncoding.lastValidQuery, '?mode=arcade&level=3');
    assert.match(badEncoding.hint, /percent-encoding/i);

    const missingKey = sim.submit('?mode=arcade&=orphan');
    assert.equal(missingKey.hasError, true);
    assert.equal(missingKey.lastValidQuery, '?mode=arcade&level=3');
    assert.match(missingKey.hint, /missing its key/i);

    const doublePrefix = sim.submit('??double=1');
    assert.equal(doublePrefix.hasError, true);
    assert.equal(doublePrefix.lastValidQuery, '?mode=arcade&level=3');
    assert.match(doublePrefix.hint, /duplicate leading/i);
  });

  it('updates preview on valid input and resets cleanly to fixture', () => {
    const sim = createSimulator();
    const updated = sim.submit('?mode=puzzle&sort=desc');
    assert.equal(updated.hasError, false);
    assert.equal(updated.lastValidQuery, '?mode=puzzle&sort=desc');

    const resetState = sim.reset();
    assert.equal(resetState.hasError, false);
    assert.equal(resetState.lastValidQuery, DEFAULT_FIXTURE);
  });

  it('validates empty input and tears down init()/destroy() safely', () => {
    assert.equal(validateQuery('   ').valid, false);
    const instance = init(null);
    assert.ok(instance);
    destroy();
  });
});
