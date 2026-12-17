const test = require('node:test');
const assert = require('node:assert/strict');
const { buildEmptyShelfHtml } = require('../assets/js/empty-shelf-artwork.js');

test('buildEmptyShelfHtml renders valid SVG markup and escapes XSS', () => {
  const html = buildEmptyShelfHtml('favorites', '<script>alert(1)</script>');
  assert.ok(html.includes('<svg'));
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('Explore Popular'));
});
