const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ssh = require('../assets/js/structured-search-hints.js');

test('parseStructuredQuery extracts tag:, author:, quoted phrases, and free terms', () => {
  const parsed = ssh.parseStructuredQuery('tag:physics author:pratik "crane rigging" boom');
  assert.deepEqual(parsed.tags, ['physics']);
  assert.deepEqual(parsed.authors, ['pratik']);
  assert.deepEqual(parsed.phrases, ['crane rigging']);
  assert.deepEqual(parsed.terms, ['boom']);

  const game = { title: 'Derrick Rig', description: 'Heavy boom crane rigging', author: 'Pratik', github: 'pratikadamas', tags: ['physics', 'action'] };
  assert.equal(ssh.matchesStructuredQuery(game, parsed), true);
  assert.equal(ssh.matchesStructuredQuery({ ...game, tags: ['puzzle'] }, parsed), false);
});

test('zero Unicode emojis across structured-search-hints files', () => {
  const rx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const rel of ['../assets/js/structured-search-hints.js', '../assets/css/structured-search-hints.css']) {
    assert.equal(rx.test(fs.readFileSync(path.join(__dirname, rel), 'utf8')), false);
  }
});
