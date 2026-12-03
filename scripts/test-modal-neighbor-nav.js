const test = require('node:test');
const assert = require('node:assert');
const NeighborNav = require('../assets/js/modal-neighbor-nav.js');

test('NeighborNav exports computeNeighbors and NeighborNavController', () => {
  assert.strictEqual(typeof NeighborNav.computeNeighbors, 'function');
  assert.strictEqual(typeof NeighborNav.NeighborNavController, 'function');
});

test('computeNeighbors returns hasNeighbors=false for empty or single-item lists', () => {
  const emptyRes = NeighborNav.computeNeighbors([], 'game-1');
  assert.strictEqual(emptyRes.hasNeighbors, false);
  assert.strictEqual(emptyRes.prevGame, null);
  assert.strictEqual(emptyRes.nextGame, null);

  const singleRes = NeighborNav.computeNeighbors([{ id: 'solo', title: 'Solo Game' }], 'solo');
  assert.strictEqual(singleRes.hasNeighbors, false);
  assert.strictEqual(singleRes.totalCount, 1);
  assert.strictEqual(singleRes.prevGame, null);
});

test('computeNeighbors correctly calculates wrap-around adjacent games', () => {
  const games = [
    { id: 'game-a', title: 'Game A' },
    { id: 'game-b', title: 'Game B' },
    { id: 'game-c', title: 'Game C' }
  ];

  // Middle item
  const midRes = NeighborNav.computeNeighbors(games, 'game-b');
  assert.strictEqual(midRes.hasNeighbors, true);
  assert.strictEqual(midRes.currentIndex, 1);
  assert.strictEqual(midRes.prevGame.id, 'game-a');
  assert.strictEqual(midRes.nextGame.id, 'game-c');

  // First item wraps previous to last item
  const firstRes = NeighborNav.computeNeighbors(games, 'game-a');
  assert.strictEqual(firstRes.currentIndex, 0);
  assert.strictEqual(firstRes.prevGame.id, 'game-c');
  assert.strictEqual(firstRes.nextGame.id, 'game-b');

  // Last item wraps next to first item
  const lastRes = NeighborNav.computeNeighbors(games, 'game-c');
  assert.strictEqual(lastRes.currentIndex, 2);
  assert.strictEqual(lastRes.prevGame.id, 'game-b');
  assert.strictEqual(lastRes.nextGame.id, 'game-a');
});

test('computeNeighbors falls back safely when currentGameId is not in list', () => {
  const games = [
    { id: 'game-1', title: 'First' },
    { id: 'game-2', title: 'Second' }
  ];

  const res = NeighborNav.computeNeighbors(games, 'unknown-id');
  assert.strictEqual(res.hasNeighbors, true);
  assert.strictEqual(res.currentIndex, 0);
  assert.strictEqual(res.prevGame.id, 'game-2');
  assert.strictEqual(res.nextGame.id, 'game-2');
});

test('NeighborNavController lifecycle and selection callback', () => {
  let selected = null;
  const mockGames = [
    { id: 'alpha', title: 'Alpha' },
    { id: 'beta', title: 'Beta' },
    { id: 'gamma', title: 'Gamma' }
  ];

  const controller = new NeighborNav.NeighborNavController({
    onSelectGame: (id, game) => {
      selected = { id, game };
    },
    getFilteredGames: () => mockGames
  });

  const res = controller.update('beta');
  assert.strictEqual(res.hasNeighbors, true);
  assert.strictEqual(res.prevGame.id, 'alpha');
  assert.strictEqual(res.nextGame.id, 'gamma');

  controller.destroy();
});
