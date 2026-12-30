'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  parsePE,
  resolveRva,
  makeSamplePE,
  initWorkbench
} = require('./feature.js');

test('pe-coff-inspector imports cleanly in Node and parses synthetic PE sample', () => {
  assert.equal(typeof parsePE, 'function');
  assert.equal(typeof resolveRva, 'function');
  assert.equal(typeof makeSamplePE, 'function');
  assert.equal(typeof initWorkbench, 'function');

  const sample = makeSamplePE();
  const parsed = parsePE(sample);
  assert.ok(parsed && typeof parsed === 'object');
  assert.ok(Array.isArray(parsed.sections) && parsed.sections.length > 0);

  const firstSec = parsed.sections[0];
  const offset = resolveRva(parsed, firstSec.virtualAddress);
  assert.equal(offset.offset, firstSec.pointerToRawData);
});

test('parsePE rejects malformed or truncated buffers cleanly', () => {
  assert.throws(() => parsePE(new Uint8Array(0)));
  assert.throws(() => parsePE(new Uint8Array(64)));
});

test('feature.css has balanced braces and feature files contain zero Unicode emojis', () => {
  const css = fs.readFileSync(path.join(__dirname, 'feature.css'), 'utf8');
  const openCount = (css.match(/\{/g) || []).length;
  const closeCount = (css.match(/\}/g) || []).length;
  assert.equal(openCount, closeCount);

  const files = [
    path.join(__dirname, 'feature.json'),
    path.join(__dirname, 'feature.js'),
    path.join(__dirname, 'feature.css'),
    path.join(__dirname, 'test.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});
