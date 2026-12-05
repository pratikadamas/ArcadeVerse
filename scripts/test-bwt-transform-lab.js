const test = require('node:test');
const assert = require('node:assert/strict');
const BWT = require('../assets/js/bwt-transform-lab.js');

test('BWT + LF-mapping inverseBWT(bwt(s)) === s', () => {
  const samples = ['BANANA$', 'MISSISSIPPI$', 'ABRACADABRA$', 'AAAAAA'];
  for (const s of samples) {
    const res = BWT.bwtTransform(s);
    const restored = BWT.inverseBWT(res.bwt, res.primaryIndex);
    assert.equal(restored, s);
  }
});

test('MTF roundtrip inverseMTF(mtf(s)) === s', () => {
  const samples = ['BNN^AA', 'MISSISSIPPI', 'hello world!'];
  for (const s of samples) {
    const encoded = BWT.mtfEncode(s);
    const decoded = BWT.mtfDecode(encoded);
    assert.equal(decoded, s);
  }
});
