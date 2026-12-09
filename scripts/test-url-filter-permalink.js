const test = require('node:test');
const assert = require('node:assert/strict');
const permalink = require('../assets/js/url-filter-permalink.js');

test('url filter permalink roundtrips state and sanitizes XSS tokens', () => {
  const hash = permalink.encodeState({ category: 'puzzle', sort: 'popular', q: '<script>abacus</script>', tag: 'math' });
  const decoded = permalink.decodeState(hash);
  assert.equal(decoded.category, 'puzzle');
  assert.equal(decoded.sort, 'popular');
  assert.ok(!decoded.q.includes('<'));
  assert.equal(decoded.tag, 'math');
});
