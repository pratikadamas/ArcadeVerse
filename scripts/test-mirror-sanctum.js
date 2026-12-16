const test = require('node:test');
const assert = require('node:assert');
const { MirrorSanctumGame, CHAMBERS, solveChamberBFS } = require('../games/mirror-sanctum_babin/game.js');

test('Simultaneous movement mirrors horizontal reflection axis (dx, -dx)', () => {
  const game = new MirrorSanctumGame(null);
  game.loadChamber(0);

  // Chamber 1: Sol at (2, 3), Luna at (6, 3)
  assert.strictEqual(game.sol.x, 2);
  assert.strictEqual(game.luna.x, 6);

  // Move Sol UP (0, -1) -> Sol (2, 2), Luna (6, 2)
  game.move(0, -1);
  assert.strictEqual(game.sol.x, 2);
  assert.strictEqual(game.sol.y, 2);
  assert.strictEqual(game.luna.x, 6);
  assert.strictEqual(game.luna.y, 2);

  // Move Sol RIGHT (1, 0) -> Sol (3, 2), Luna (-1, 0) -> Luna (5, 2)
  game.move(1, 0);
  assert.strictEqual(game.sol.x, 3);
  assert.strictEqual(game.luna.x, 5);
});

test('Wall desync allows one guardian to advance while the other bumps a wall', () => {
  const game = new MirrorSanctumGame(null);
  game.loadChamber(1); // Chamber 2 has wall at (2, 2)

  // Move into position so Sol is at (2, 3) and bumps wall at (2, 2)
  game.sol = { x: 2, y: 3 };
  game.luna = { x: 6, y: 3 };

  // Move UP
  game.move(0, -1);

  // Sol hit wall at (2, 2) and stayed at (2, 3)
  assert.strictEqual(game.sol.y, 3);
  // Luna had no wall at (6, 2) so she advanced to (6, 2)!
  assert.strictEqual(game.luna.y, 2);
});

test('Undo restores guardian positions and move counts cleanly', () => {
  const game = new MirrorSanctumGame(null);
  game.loadChamber(0);

  game.move(0, -1);
  assert.strictEqual(game.moveCount, 1);

  game.undo();
  assert.strictEqual(game.moveCount, 0);
  assert.strictEqual(game.sol.y, 3);
  assert.strictEqual(game.luna.y, 3);
});

test('Automated BFS solver mathematically proves all 12 chambers are solvable within move bounds', () => {
  assert.strictEqual(CHAMBERS.length, 12);

  CHAMBERS.forEach((chamber, idx) => {
    const res = solveChamberBFS(chamber, 20);
    assert.strictEqual(res.solvable, true, `Chamber ${idx + 1} (${chamber.name}) must be solvable`);
    assert.strictEqual(res.minMoves <= chamber.par + 3, true);
  });
});
