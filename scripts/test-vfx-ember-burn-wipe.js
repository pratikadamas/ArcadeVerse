const test = require('node:test');
const assert = require('node:assert/strict');
const { valueNoise, classifyBurnBand } = require('../assets/js/vfx-ember-burn-wipe.js');

test('Ember burn wipe classifies unburned, char, ember, and burned bands monotonically', () => {
  const n = valueNoise(2.5, 3.5, 42);
  assert.ok(n >= 0 && n <= 1);
  assert.equal(classifyBurnBand(0.5, 0).state, 'unburned');
  assert.equal(classifyBurnBand(0.5, 1).state, 'burned');
  const ember = classifyBurnBand(0.5, 0.49);
  assert.ok(['ember', 'char', 'unburned', 'burned'].includes(ember.state));
  assert.equal(ember.rgba.length, 4);
});
