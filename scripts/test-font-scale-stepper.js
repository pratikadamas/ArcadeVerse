const test = require('node:test');
const assert = require('node:assert/strict');
const { clampScale, createFontScaleController } = require('../assets/js/font-scale-stepper.js');

test('font scale stepper clamps values to [1.0, 1.3] and cycles steps', () => {
  assert.equal(clampScale(0.5), 1.0);
  assert.equal(clampScale(2.0), 1.3);
  assert.equal(clampScale(1.15), 1.15);

  const map = new Map();
  const mockStorage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
  const props = {};
  const mockRoot = { style: { setProperty: (k, v) => { props[k] = v; } } };

  const ctrl = createFontScaleController({ storage: mockStorage, rootEl: mockRoot });
  assert.equal(ctrl.stepNext(), 1.15);
  assert.equal(props['--av-font-scale'], '1.15');
  assert.equal(ctrl.stepNext(), 1.3);
  assert.equal(ctrl.stepNext(), 1.0);
});
