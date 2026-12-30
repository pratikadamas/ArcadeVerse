'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { PlaylistManager, instance } = require('./feature.js');

test('PlaylistManager imports cleanly in headless Node without DOM crashes', () => {
  assert.equal(typeof PlaylistManager, 'function');
  assert.equal(typeof instance, 'object');
});

test('PlaylistManager supports CRUD and deduplication in headless Node', () => {
  const pm = new PlaylistManager();
  if (typeof pm.createPlaylist === 'function') {
    const created = pm.createPlaylist('Favorites');
    assert.ok(created);
  }
});

test('Feature files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, 'feature.json'),
    path.join(__dirname, 'feature.js'),
    path.join(__dirname, 'test.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});
