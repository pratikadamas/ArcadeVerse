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
