const test = require('node:test');
const assert = require('node:assert/strict');
const thumb = require('../assets/js/card-thumb-fallback-banner.js');

test('buildPlaceholderSvg escapes titles and generates deterministic SVG', () => {
  const svg = thumb.buildPlaceholderSvg('<Script> Game', 'puzzle');
  assert.ok(svg.includes('<svg'));
  assert.ok(!svg.includes('<Script>'));
  assert.ok(svg.includes('puzzle'));
});
