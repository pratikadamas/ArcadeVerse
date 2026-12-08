const test = require('node:test');
const assert = require('node:assert/strict');
const { createSurpriseQueue } = require('../assets/js/surprise-me-picker.js');

test('createSurpriseQueue visits all items before repeating', () => {
  const games = [
    { id: 'g1', title: 'One' },
    { id: 'g2', title: 'Two' },
    { id: 'g3', title: 'Three' },
    { id: 'g4', title: 'Four' },
  ];
  const q = createSurpriseQueue(games);
  const seen = new Set();
  for (let i = 0; i < games.length; i++) {
    seen.add(q.next().id);
  }
  assert.equal(seen.size, games.length);
});
