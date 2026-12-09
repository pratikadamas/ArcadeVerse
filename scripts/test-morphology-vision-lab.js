const test = require('node:test');
const assert = require('node:assert/strict');
const { erode, dilate, openOp } = require('../assets/js/morphology-vision-lab.js');

test('morphology satisfies opening idempotence and erosion/dilation duality', () => {
  const w = 8, h = 8;
  const img = new Uint8ClampedArray(w * h);
  for (let y = 2; y <= 5; y++) for (let x = 2; x <= 5; x++) img[y * w + x] = 200;

  const o1 = openOp(img, w, h, 1);
  const o2 = openOp(o1, w, h, 1);
  assert.deepEqual(o1, o2);

  const inv = img.map((v) => 255 - v);
  const erInv = erode(inv, w, h, 1).map((v) => 255 - v);
  assert.deepEqual(dilate(img, w, h, 1), erInv);
});
