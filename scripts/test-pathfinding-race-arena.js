/**
 * scripts/test-pathfinding-race-arena.js
 * Automated unit test for Pathfinding Race Arena & MinHeap
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const PathfindingArena = require('../assets/js/pathfinding-race-arena.js');

test('PathfindingArena: MinHeap priority ordering', () => {
  const heap = new PathfindingArena.MinHeap((a, b) => a.val - b.val);
  heap.push({ val: 50 });
  heap.push({ val: 10 });
  heap.push({ val: 30 });
  heap.push({ val: 5 });
  heap.push({ val: 20 });

  assert.equal(heap.pop().val, 5);
  assert.equal(heap.pop().val, 10);
  assert.equal(heap.pop().val, 20);
  assert.equal(heap.pop().val, 30);
  assert.equal(heap.pop().val, 50);
  assert.equal(heap.isEmpty(), true);
});

test('PathfindingArena: Dijkstra and A* path cost optimality on open grid', () => {
  const grid = new PathfindingArena.PathGrid(10, 10);
  const start = { x: 1, y: 1 };
  const goal = { x: 8, y: 8 };

  const dijkstra = new PathfindingArena.DijkstraSolver(grid, start, goal);
  while (!dijkstra.completed) dijkstra.step();

  const astar = new PathfindingArena.AStarSolver(grid, start, goal, 'manhattan');
  while (!astar.completed) astar.step();

  assert.equal(dijkstra.found, true);
  assert.equal(astar.found, true);
  assert.equal(dijkstra.pathCost, astar.pathCost, 'Both solvers must find identical optimal path cost');
  assert.ok(astar.nodesExpanded <= dijkstra.nodesExpanded, 'A* should expand fewer or equal nodes than Dijkstra');
});

test('PathfindingArena: Weighted terrain mud and water cost calculation', () => {
  const grid = new PathfindingArena.PathGrid(10, 10);
  // Put mud across row 2 except at col 1
  for (let x = 0; x < 10; x++) {
    if (x !== 1) grid.set(x, 2, PathfindingArena.TERRAIN.MUD);
  }

  const dijkstra = new PathfindingArena.DijkstraSolver(grid, { x: 1, y: 1 }, { x: 1, y: 3 });
  while (!dijkstra.completed) dijkstra.step();

  // Route passes through empty cell at (1, 2) costing 1 + 1 = 2 steps
  assert.equal(dijkstra.pathCost, 2);
});

test('PathfindingArena: Unreachable goal inside enclosed walls', () => {
  const grid = new PathfindingArena.PathGrid(10, 10);
  // Enclose goal in walls
  grid.set(7, 8, PathfindingArena.TERRAIN.WALL);
  grid.set(9, 8, PathfindingArena.TERRAIN.WALL);
  grid.set(8, 7, PathfindingArena.TERRAIN.WALL);
  grid.set(8, 9, PathfindingArena.TERRAIN.WALL);

  const astar = new PathfindingArena.AStarSolver(grid, { x: 1, y: 1 }, { x: 8, y: 8 });
  while (!astar.completed) astar.step();

  assert.equal(astar.found, false);
  assert.equal(astar.completed, true);
});
