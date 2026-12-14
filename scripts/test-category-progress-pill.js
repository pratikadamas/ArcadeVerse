const test = require('node:test');
const assert = require('node:assert/strict');
const mod = require('../assets/js/category-progress-pill.js');

test('category-progress-pill sanitizes text, clamps values, and persists state safely', () => {
  assert.equal(mod.FEATURE_ID, 'category-progress-pill');
  assert.equal(mod.sanitizeText('<script>ok</script>'), 'scriptok/script');
  assert.equal(mod.clamp(150, 0, 100), 100);
  const mem = new Map();
  const mockStorage = { getItem: (k) => mem.get(k) || null, setItem: (k, v) => mem.set(k, v) };
  const saved = mod.saveState(mockStorage, { enabled: false });
  assert.equal(saved.enabled, false);
  const loaded = mod.loadState(mockStorage);
  assert.equal(loaded.enabled, false);
  const summary = mod.formatSummary(['a', 'b']);
  assert.equal(summary.count, 2);
});