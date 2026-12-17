const test = require('node:test');
const assert = require('node:assert/strict');
const { copyWithTooltip } = require('../assets/js/inline-copy-tooltip.js');

test('copyWithTooltip handles clipboard success and rejection gracefully', async () => {
  const ok = await copyWithTooltip(null, 'https://example.com', {
    writeText: () => Promise.resolve()
  });
  assert.equal(ok, true);

  const fail = await copyWithTooltip(null, 'https://example.com', {
    writeText: () => Promise.reject(new Error('denied'))
  });
  assert.equal(fail, false);
});
