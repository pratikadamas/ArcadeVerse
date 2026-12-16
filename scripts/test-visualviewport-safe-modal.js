const test = require('node:test');
const assert = require('node:assert/strict');
const { computeSafeStageBounds } = require('../assets/js/visualviewport-safe-modal.js');

test('VisualViewport adapter clamps stage height and handles absent visualViewport without NaN', () => {
  const b1 = computeSafeStageBounds({ height: 400, offsetTop: 12 }, { headerReserve: 60, minHeight: 200 });
  assert.equal(b1.height, 340);
  assert.equal(b1.offsetTop, 12);

  const bSmall = computeSafeStageBounds({ height: 150, offsetTop: 0 }, { headerReserve: 60, minHeight: 220 });
  assert.equal(bSmall.height, 220);

  const bFallback = computeSafeStageBounds(null, { fallbackHeight: 720, insetTop: NaN, insetBottom: NaN });
  assert.ok(Number.isFinite(bFallback.height) && bFallback.height > 0);
  assert.equal(bFallback.insetTop, 0);
  assert.equal(bFallback.insetBottom, 0);
});
