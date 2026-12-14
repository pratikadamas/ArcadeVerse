const test = require('node:test');
const assert = require('node:assert/strict');
const xml = require('../assets/js/xml-tokenizer-wellformed.js');

test('XML 1.0 tokenizer validates well-formedness, duplicate attributes, and CDATA', () => {
  const ok = xml.tokenizeAndValidate('<root id="1"><![CDATA[<raw>]]></root>');
  assert.equal(ok.wellFormed, true);
  assert.ok(ok.tokens.some((t) => t.type === 'CDATA' && t.value === '<raw>'));

  const badTag = xml.tokenizeAndValidate('<a><b></a>');
  assert.equal(badTag.wellFormed, false);

  const dupAttr = xml.tokenizeAndValidate('<item a="1" a="2"/>');
  assert.equal(dupAttr.wellFormed, false);
});

test('xml-tokenizer-wellformed exposes modal UI helpers and contains zero emojis', () => {
  const m = require('../assets/js/xml-tokenizer-wellformed.js');
  assert.equal(typeof m.openModal, 'function');
  assert.equal(typeof m.closeModal, 'function');
  const f = require('node:fs');
  const p = require('node:path');
  const rx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  assert.equal(rx.test(f.readFileSync(p.join(__dirname, '../assets/js/xml-tokenizer-wellformed.js'), 'utf8')), false);
  assert.equal(rx.test(f.readFileSync(p.join(__dirname, '../assets/css/xml-tokenizer-wellformed.css'), 'utf8')), false);
});
