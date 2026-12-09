const test = require('node:test');
const assert = require('node:assert/strict');
const overflow = require('../assets/js/card-badge-overflow.js');

test('formatTagOverflow clamps visible tags and computes +N label deterministically', () => {
  const res = overflow.formatTagOverflow(['arcade', 'physics', 'retro', 'puzzle', '2d'], 3);
  assert.deepEqual(res.visible, ['arcade', 'physics', 'retro']);
  assert.deepEqual(res.hidden, ['puzzle', '2d']);
  assert.equal(res.overflowCount, 2);
  assert.equal(res.overflowLabel, '+2');
});
