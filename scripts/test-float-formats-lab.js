const test = require('node:test');
const assert = require('node:assert/strict');
const { float16BitsToFloat, float32ToBFloat16Bits, bfloat16BitsToFloat } = require('../assets/js/float-formats-lab.js');

test('IEEE-754 FP16 subnormals/Inf/NaN and BF16 truncation behave accurately', () => {
  assert.equal(float16BitsToFloat(0x7c00), Infinity);
  assert.equal(float16BitsToFloat(0xfc00), -Infinity);
  assert.ok(Number.isNaN(float16BitsToFloat(0x7e00)));
  assert.ok(float16BitsToFloat(0x0001) > 0 && float16BitsToFloat(0x0001) < 1e-6);

  const bf = float32ToBFloat16Bits(1.5);
  assert.equal(bfloat16BitsToFloat(bf), 1.5);
});
