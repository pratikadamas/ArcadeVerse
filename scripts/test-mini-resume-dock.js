'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  shouldShowDock,
  computeSafeBottomOffset,
  saveSession,
  loadSession,
  clearSession
} = require('../assets/js/mini-resume-dock.js');

test('shouldShowDock gates visibility on scrollY >= heroHeight and active session', () => {
  assert.equal(shouldShowDock(0, 320, true), false);
  assert.equal(shouldShowDock(320, 320, true), true);
  assert.equal(shouldShowDock(500, 320, false), false);
});

test('computeSafeBottomOffset avoids #mobile-dock and #back-to-top-btn collisions', () => {
  assert.equal(computeSafeBottomOffset({ baseOffset: 16 }), 16);
  assert.equal(computeSafeBottomOffset({ baseOffset: 16, mobileDockVisible: true, mobileDockHeight: 60 }), 76);
  assert.equal(computeSafeBottomOffset({
    baseOffset: 16,
    mobileDockVisible: true,
    mobileDockHeight: 60,
    backToTopVisible: true,
    backToTopHeight: 44
  }), 120);
});

test('saveSession, loadSession, and clearSession work with custom storage', () => {
  const map = new Map();
  const mockStorage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k)
  };

  saveSession({ id: 'neon-pong', title: 'Neon Pong', status: 'paused' }, mockStorage);
  const loaded = loadSession(mockStorage);
  assert.equal(loaded.id, 'neon-pong');
  assert.equal(loaded.status, 'paused');

  clearSession(mockStorage);
  assert.equal(loadSession(mockStorage), null);
});

test('Invalid inputs throw descriptive errors', () => {
  assert.throws(() => shouldShowDock(-1, 300, true));
  assert.throws(() => saveSession({}));
});

test('Source files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, '../assets/js/mini-resume-dock.js'),
    path.join(__dirname, '../assets/css/mini-resume-dock.css'),
    path.join(__dirname, 'test-mini-resume-dock.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});
