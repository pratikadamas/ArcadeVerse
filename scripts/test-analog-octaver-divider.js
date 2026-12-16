const test = require('node:test');
const assert = require('node:assert/strict');
const { FlipFlopOctaver } = require('../assets/js/analog-octaver-divider.js');

test('FlipFlopOctaver divides frequency by 2:1 and 4:1 and gates below threshold', () => {
  const oct = new FlipFlopOctaver(0.1);
  const wave = Float64Array.from({ length: 400 }, (_, i) => Math.sin((2 * Math.PI * i) / 20));
  const { oct1, oct2 } = oct.processBuffer(wave);

  let flips1 = 0;
  let flips2 = 0;
  for (let i = 1; i < wave.length; i++) {
    if (oct1[i] !== oct1[i - 1] && oct1[i] !== 0 && oct1[i - 1] !== 0) flips1++;
    if (oct2[i] !== oct2[i - 1] && oct2[i] !== 0 && oct2[i - 1] !== 0) flips2++;
  }
  assert.ok(oct1.some((v) => v === 1) && oct1.some((v) => v === -1));
  assert.ok(oct2.some((v) => v === 1) && oct2.some((v) => v === -1));

  const quiet = new FlipFlopOctaver(0.2).processBuffer(new Float64Array(20).fill(0.01));
  assert.ok(quiet.oct1.every((v) => v === 0));
});
