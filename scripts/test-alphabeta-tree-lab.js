const test = require('node:test');
const assert = require('node:assert');
const { WIN, Board, search, compare } = require('../assets/js/alphabeta-tree-lab.js');

/** Plays a repeatable run of random moves, stopping before the game ends. */
function seededPosition(game, seed, plies) {
  const board = new Board(game);
  let state = seed;
  for (let i = 0; i < plies; i += 1) {
    state = (state * 48271) % 2147483647;
    const moves = board.moves();
    const move = moves[state % moves.length];
    board.place(move, board.turn);
    if (board.winner()) {
      board.undo(move);
      break;
    }
  }
  return board;
}

const CASES = [
  { game: 'tictactoe', depth: 9, plies: 2 },
  { game: 'four', depth: 4, plies: 5 },
  { game: 'connect', depth: 6, plies: 4 }
];

test('all modes return the same root score and move across seeded positions', () => {
  for (const { game, depth, plies } of CASES) {
    for (let seed = 1; seed <= 25; seed += 1) {
      const board = seededPosition(game, seed, plies);
      const before = board.cells.slice();
      const [minimax, pruned, cached] = compare(board, depth);
      const label = game + ' seed ' + seed;
      assert.strictEqual(pruned.score, minimax.score, label);
      assert.strictEqual(cached.score, minimax.score, label);
      assert.strictEqual(pruned.bestMove, minimax.bestMove, label);
      assert.strictEqual(cached.bestMove, minimax.bestMove, label);
      assert.ok(pruned.stats.evaluations <= minimax.stats.evaluations, label);
      assert.ok(cached.stats.evaluations <= pruned.stats.evaluations, label);
      assert.deepStrictEqual(board.cells, before, 'search must restore the board');
    }
  }
});

test('perfect play from an empty 3x3 board is a draw', () => {
  const [minimax, pruned, cached] = compare(new Board('tictactoe'), 9);
  assert.deepStrictEqual([minimax.score, pruned.score, cached.score], [0, 0, 0]);
  assert.strictEqual(minimax.stats.nodes, 549946);
  assert.ok(pruned.stats.nodes < minimax.stats.nodes / 10);
  assert.ok(cached.stats.hits > 0);
  assert.ok(cached.stats.nodes < pruned.stats.nodes);
});

test('takes an immediate win and blocks an immediate threat', () => {
  // X X . / O O . / . . .  with X to move
  const win = new Board('tictactoe', [1, 1, 0, 2, 2, 0, 0, 0, 0]);
  const best = search(win, { mode: 'alphabeta' });
  assert.strictEqual(best.bestMove, 2);
  assert.strictEqual(best.score, WIN - 1);

  // X X . / . O . / . . .  with O to move
  const block = new Board('tictactoe', [1, 1, 0, 0, 2, 0, 0, 0, 0]);
  assert.strictEqual(search(block, { mode: 'zobrist' }).bestMove, 2);
});

test('zobrist hash ignores move order and is restored by undo', () => {
  const first = new Board('four');
  first.place(0, 1);
  first.place(5, 2);
  first.place(10, 1);
  const second = new Board('four');
  second.place(10, 1);
  second.place(5, 2);
  second.place(0, 1);
  assert.strictEqual(first.hash, second.hash);
  const before = first.hash;
  first.place(3, 2);
  assert.notStrictEqual(first.hash, before);
  first.undo(3);
  assert.strictEqual(first.hash, before);
});

test('gravity boards only allow the lowest free cell of each column', () => {
  const board = new Board('connect');
  assert.deepStrictEqual(board.moves().slice().sort((a, b) => a - b), [12, 13, 14, 15]);
  board.place(12, 1);
  assert.deepStrictEqual(board.moves().slice().sort((a, b) => a - b), [8, 13, 14, 15]);
});

test('the display tree records windows and pruned branches', () => {
  const result = search(new Board('tictactoe'), { mode: 'alphabeta', treeDepth: 3 });
  const all = [];
  const walk = (node) => {
    all.push(node);
    node.children.forEach(walk);
  };
  walk(result.tree);
  assert.strictEqual(result.tree.children.length, 9);
  assert.ok(all.some((node) => node.pruned));
  assert.ok(all.filter((node) => !node.pruned).every((node) => node.alpha < node.beta));
});

test('finished positions and node limits are reported', () => {
  const done = new Board('tictactoe', [1, 1, 1, 2, 2, 0, 0, 0, 0]);
  const result = search(done, { mode: 'alphabeta' });
  assert.strictEqual(result.bestMove, null);
  assert.strictEqual(result.score, WIN);
  const capped = search(new Board('four'), { mode: 'minimax', depth: 6, nodeLimit: 500 });
  assert.strictEqual(capped.stats.aborted, true);
});
