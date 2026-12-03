/**
 * scripts/test-mcts-tree-lab.js
 * Automated unit test for Monte Carlo Tree Search (MCTS) & UCB1
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const MctsLab = require('../assets/js/mcts-tree-lab.js');

test('MctsLab: UCB1 formula calculations and unvisited priority', () => {
  // Visits === 0 must return Infinity
  assert.equal(MctsLab.calculateUCB1(0, 0, 10), Infinity);

  // Normal UCB1 values
  const score1 = MctsLab.calculateUCB1(5, 10, 100, 1.414);
  assert.ok(typeof score1 === 'number');
  assert.ok(score1 > 0.5, 'Score should include exploration bonus');

  // Higher win rate gives higher score for same visits
  const score2 = MctsLab.calculateUCB1(8, 10, 100, 1.414);
  assert.ok(score2 > score1, 'Higher wins must yield higher UCB1');
});

test('MctsLab: Connect-4 horizontal and vertical win detection', () => {
  const b1 = new MctsLab.Connect4Board();
  // 4 in a row horizontally
  b1.makeMove(0); // P1
  b1.makeMove(0); // P2
  b1.makeMove(1); // P1
  b1.makeMove(1); // P2
  b1.makeMove(2); // P1
  b1.makeMove(2); // P2
  b1.makeMove(3); // P1 wins horizontal
  assert.equal(b1.winner, 1);

  const b2 = new MctsLab.Connect4Board();
  // 4 in a column vertically
  b2.makeMove(0); // P1
  b2.makeMove(1); // P2
  b2.makeMove(0); // P1
  b2.makeMove(1); // P2
  b2.makeMove(0); // P1
  b2.makeMove(1); // P2
  b2.makeMove(0); // P1 wins vertical
  assert.equal(b2.winner, 1);
});

test('MctsLab: Backpropagation total visit accumulation', () => {
  const board = new MctsLab.Connect4Board();
  const agent = new MctsLab.MctsAgent();
  agent.init(board);

  agent.runSimulations(25);
  assert.equal(agent.root.visits, 25);

  const childSum = agent.root.children.reduce((acc, c) => acc + c.visits, 0);
  assert.equal(childSum, 25, 'Child visits must sum to total simulations');
});

test('MctsLab: Immediate forced winning-move selection', () => {
  const board = new MctsLab.Connect4Board();
  // Setup 3 P2 discs in row 5 at col 0, 1, 2
  // P2 to move (turn = 2)
  board.turn = 2;
  board.grid[5 * 7 + 0] = 2;
  board.grid[5 * 7 + 1] = 2;
  board.grid[5 * 7 + 2] = 2;

  const agent = new MctsLab.MctsAgent(1.414);
  agent.init(board);
  agent.runSimulations(120);

  const bestMove = agent.getBestMove();
  assert.equal(bestMove, 3, 'MCTS must select immediate winning move at column 3');
});
