const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const rmp = require('../assets/js/rfc7396-merge-patch.js');

test('RFC 7396 mergePatch null deletions, recursive merge, and array replacement', () => {
  const target = {
    title: 'Goodbye!',
    author: { givenName: 'John', familyName: 'Doe' },
    tags: ['example', 'sample'],
    content: 'This will be unchanged'
  };
  const patch = {
    title: 'Hello!',
    phoneNumber: '+01-123-456-7890',
    author: { familyName: null },
    tags: ['example']
  };

  const result = rmp.mergePatch(target, patch);
  assert.deepEqual(result, {
    title: 'Hello!',
    phoneNumber: '+01-123-456-7890',
    author: { givenName: 'John' },
    tags: ['example'],
    content: 'This will be unchanged'
  });
  // Input immutability
  assert.equal(target.title, 'Goodbye!');
  assert.equal(target.author.familyName, 'Doe');
});

test('round-trip invariant apply(A, diff(A, B)) == B without mutation', () => {
  const a = { a: 1, nested: { x: 10, y: 20 }, arr: [1, 2, 3], removed: true };
  const b = { a: 2, nested: { x: 10, z: 30 }, arr: [4, 5], added: 'ok' };

  const diff = rmp.createDiff(a, b);
  const applied = rmp.mergePatch(a, diff);
  assert.deepEqual(applied, b);
});

test('prototype-pollution key safety', () => {
  const malicious = JSON.parse('{"__proto__":{"polluted":true},"constructor":{"polluted":true},"safe":1}');
  const out = rmp.mergePatch({}, malicious);
  assert.equal(({}).polluted, undefined);
  assert.equal(out.safe, 1);
});

test('zero Unicode emojis across JS, CSS, and test files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/rfc7396-merge-patch.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/rfc7396-merge-patch.css'), 'utf8');
  const testSrc = fs.readFileSync(__filename, 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(testSrc), false, 'Test file must not contain Unicode emojis');
});
