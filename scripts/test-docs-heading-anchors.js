const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const anchors = require('../assets/js/docs-heading-anchors.js');

test('slugifyHeading deduplicates collisions deterministically', () => {
  const counts = {};
  assert.equal(anchors.slugifyHeading('Quick Setup!', counts), 'quick-setup');
  assert.equal(anchors.slugifyHeading('Quick Setup!', counts), 'quick-setup-2');
  assert.equal(anchors.slugifyHeading('Quick Setup!', counts), 'quick-setup-3');
  assert.equal(
    anchors.buildPermalinkUrl('https://example.com/docs.html#old', 'quick-setup-2'),
    'https://example.com/docs.html#quick-setup-2'
  );
});

test('zero Unicode emojis across docs-heading-anchors files', () => {
  const rx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const rel of ['../assets/js/docs-heading-anchors.js', '../assets/css/docs-heading-anchors.css']) {
    assert.equal(rx.test(fs.readFileSync(path.join(__dirname, rel), 'utf8')), false);
  }
});
