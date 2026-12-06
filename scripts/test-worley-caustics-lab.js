const test = require('node:test');
const assert = require('node:assert/strict');
const { worleyF1F2, renderCausticsBuffer } = require('../assets/js/worley-caustics-lab.js');

test('Worley F1 <= F2 and caustics buffer has valid RGBA values', () => {
  const res = worleyF1F2(1.4, 2.7, 0.5);
  assert.ok(res.f1 >= 0 && res.f1 <= res.f2);
  assert.ok(res.edge >= 0);

  const buf = renderCausticsBuffer(16, 16, 3, 0.2);
  assert.equal(buf.length, 16 * 16 * 4);
  assert.equal(buf[3], 255);
});
