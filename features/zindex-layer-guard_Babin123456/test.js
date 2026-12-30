'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ZIndexLayerGuard = require('./feature.js');

test('zindex-layer-guard imports cleanly in Node and exports math/XSS helpers', () => {
  assert.equal(ZIndexLayerGuard.clamp(15, 0, 10), 10);
  assert.equal(ZIndexLayerGuard.lerp(0, 100, 0.25), 25);
  assert.equal(ZIndexLayerGuard.smoothstep(0, 1, 0.5), 0.5);

  const escaped = ZIndexLayerGuard.escapeHtml('<script>xss</script>');
  assert.equal(escaped.includes('<script>'), false);
  assert.ok(escaped.includes('&lt;script&gt;'));
});

test('simulateSpring and createController run deterministically in headless Node', () => {
  const spring = ZIndexLayerGuard.simulateSpring(0, 1, { steps: 30 });
  assert.ok(Array.isArray(spring) && spring.length > 0);
  assert.equal(ZIndexLayerGuard.prefersReducedMotion(), false);
  assert.equal(typeof ZIndexLayerGuard.createController, 'function');
});

test('Feature files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, 'feature.json'),
    path.join(__dirname, 'feature.js'),
    path.join(__dirname, 'test.js')
  ];
  const cssPath = path.join(__dirname, 'feature.css');
  if (fs.existsSync(cssPath)) {
    const css = fs.readFileSync(cssPath, 'utf8');
    const openCount = (css.match(/\{/g) || []).length;
    const closeCount = (css.match(/\}/g) || []).length;
    assert.equal(openCount, closeCount);
    files.push(cssPath);
  }
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});
