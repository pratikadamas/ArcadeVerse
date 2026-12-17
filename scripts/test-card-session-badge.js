const test = require('node:test');
const assert = require('node:assert/strict');
const { classifySessionLength, hasSavedScore, buildSessionBadgeHtml } = require('../assets/js/card-session-badge.js');

test('classifySessionLength and hasSavedScore classify deterministically', () => {
  assert.equal(classifySessionLength({ category: 'arcade' }), 'Quick Play (2m)');
  assert.equal(classifySessionLength({ category: 'strategy' }), 'Deep Run (10m+)');
  assert.equal(classifySessionLength({ category: 'puzzle' }), 'Standard (5m)');

  const mockStorage = { getItem: (k) => (k === 'arcadeverse_highscore_g1' ? '450' : null) };
  assert.equal(hasSavedScore(mockStorage, 'g1'), true);
  assert.equal(hasSavedScore(mockStorage, 'g2'), false);
  assert.ok(buildSessionBadgeHtml({ id: 'g1', category: 'arcade' }, mockStorage).includes('High Score Saved'));
});
