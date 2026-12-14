const test = require('node:test');
const assert = require('node:assert/strict');
const utf8 = require('../assets/js/utf8-codepoint-validator.js');

test('RFC 3629 UTF-8 validator rejects overlong and surrogate sequences and decodes valid planes', () => {
  const valid = utf8.decodeUtf8([0x41, 0xe2, 0x82, 0xac, 0xf0, 0x9f, 0x9a, 0x80]);
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.codepoints, [0x41, 0x20ac, 0x1f680]);

  const overlong = utf8.decodeUtf8([0xc0, 0xaf]);
  assert.equal(overlong.valid, false);

  const surrogate = utf8.decodeUtf8([0xed, 0xa0, 0x80]);
  assert.equal(surrogate.valid, false);
});

test('utf8-codepoint-validator exposes modal UI helpers and contains zero emojis', () => {
  const m = require('../assets/js/utf8-codepoint-validator.js');
  assert.equal(typeof m.openModal, 'function');
  assert.equal(typeof m.closeModal, 'function');
  const f = require('node:fs');
  const p = require('node:path');
  const rx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  assert.equal(rx.test(f.readFileSync(p.join(__dirname, '../assets/js/utf8-codepoint-validator.js'), 'utf8')), false);
  assert.equal(rx.test(f.readFileSync(p.join(__dirname, '../assets/css/utf8-codepoint-validator.css'), 'utf8')), false);
});
