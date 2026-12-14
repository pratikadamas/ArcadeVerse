const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const gpi = require('../assets/js/git-object-pack-inspector.js');

test('exact canonical Git object framing and SHA-1 hash parity', () => {
  const res = gpi.frameGitObject('blob', 'hello world\n');
  assert.equal(res.sha1, '3b18e512dba79e4c8300dd08aeb37f8e728b8dad');
  assert.equal(res.framed.length, 'blob 12\0hello world\n'.length);
});

test('binary tree entry mode, path, and SHA-1 unpacking', () => {
  const header = Buffer.from('100644 README.md\0', 'utf8');
  const hash = Buffer.from('3b18e512dba79e4c8300dd08aeb37f8e728b8dad', 'hex');
  const treeBytes = new Uint8Array(Buffer.concat([header, hash]));

  const entries = gpi.parseTreeEntries(treeBytes);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].mode, '100644');
  assert.equal(entries[0].path, 'README.md');
  assert.equal(entries[0].sha1, '3b18e512dba79e4c8300dd08aeb37f8e728b8dad');
});

test('faithful OFS_DELTA reconstruction across multi-copy and insert hunks', () => {
  const base = Buffer.from('Hello Git Packfile!', 'utf8');
  // Target: "Hello Delta Packfile!" (21 bytes)
  // Delta:
  // baseSize = 19 (0x13), targetSize = 21 (0x15)
  // COPY offset=0, size=6 ("Hello ") -> cmd = 0x80 | 0x10 = 0x90, size=0x06
  // INSERT 5 bytes ("Delta") -> cmd = 0x05, "Delta"
  // COPY offset=9, size=10 (" Packfile!") -> cmd = 0x80 | 0x01 | 0x10 = 0x91, off=0x09, size=0x0a
  const delta = new Uint8Array([
    0x13, 0x15,
    0x90, 0x06,
    0x05, 0x44, 0x65, 0x6c, 0x74, 0x61,
    0x91, 0x09, 0x0a
  ]);

  const res = gpi.applyOfsDelta(base, delta);
  assert.equal(res.baseSize, 19);
  assert.equal(res.targetSize, 21);
  assert.equal(Buffer.from(res.bytes).toString('utf8'), 'Hello Delta Packfile!');
  assert.equal(res.opcodes.length, 3);
  assert.equal(res.opcodes[0].op, 'COPY');
  assert.equal(res.opcodes[1].op, 'INSERT');
  assert.equal(res.opcodes[2].op, 'COPY');
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/git-object-pack-inspector.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/git-object-pack-inspector.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});
