/**
 * Unit tests for Circuit Hashi (scripts/test-circuit-hashi.js)
 */

const test = require('node:test');
const assert = require('node:assert');
const Hashi = require('../games/circuit-hashi_babin/game.js');

test('Segment crossing collision detector prevents perpendicular intersections', (t) => {
  const horizontalSeg = { p1: { x: 1, y: 3 }, p2: { x: 5, y: 3 } };
  const crossingVertical = { p1: { x: 3, y: 1 }, p2: { x: 3, y: 5 } };
  const nonCrossingVertical = { p1: { x: 6, y: 1 }, p2: { x: 6, y: 5 } };

  assert.strictEqual(Hashi.segmentsCross(horizontalSeg, crossingVertical), true, 'Detects internal crossing intersection');
  assert.strictEqual(Hashi.segmentsCross(horizontalSeg, nonCrossingVertical), false, 'Allows non-intersecting parallel/offset segments');
});

test('Planar puzzle generator produces connected solvable graph with zero crossing edges', (t) => {
  const puzzle = Hashi.generatePlanarPuzzle(7, 8, 9999);
  assert.ok(puzzle.islands.length >= 6, 'Generated sufficient islands');
  assert.ok(puzzle.solutionEdges.length >= puzzle.islands.length - 1, 'Solution contains spanning tree edges');

  // Verify solution edges do not cross each other
  for (let i = 0; i < puzzle.solutionEdges.length; i++) {
    for (let j = i + 1; j < puzzle.solutionEdges.length; j++) {
      const e1 = puzzle.solutionEdges[i];
      const e2 = puzzle.solutionEdges[j];
      const s1 = {
        p1: { x: puzzle.islands[e1.i1].x, y: puzzle.islands[e1.i1].y },
        p2: { x: puzzle.islands[e1.i2].x, y: puzzle.islands[e1.i2].y }
      };
      const s2 = {
        p1: { x: puzzle.islands[e2.i1].x, y: puzzle.islands[e2.i1].y },
        p2: { x: puzzle.islands[e2.i2].x, y: puzzle.islands[e2.i2].y }
      };
      assert.strictEqual(Hashi.segmentsCross(s1, s2), false, 'Planar solution has zero crossing edges');
    }
  }

  // Verify BFS connectivity of solution
  assert.strictEqual(Hashi.checkFullConnectivityBFS(puzzle.islands, puzzle.solutionEdges), true, 'Solution is 100% connected via BFS');
});

test('Degree sum conservation theorem (Sum(degrees) === 2 * Sum(edges))', (t) => {
  const puzzle = Hashi.generatePlanarPuzzle(7, 8, 4242);
  let totalTargetDegree = 0;
  puzzle.islands.forEach(isl => {
    totalTargetDegree += isl.targetDegree;
  });

  let totalEdgeWeight = 0;
  puzzle.solutionEdges.forEach(ed => {
    totalEdgeWeight += ed.count;
  });

  assert.strictEqual(totalTargetDegree, 2 * totalEdgeWeight, 'Sum of degrees equals twice the edge count');
});
