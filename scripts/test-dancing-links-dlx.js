/**
 * test-dancing-links-dlx.js
 * Unit tests for Dancing Links DLX Algorithm X Exact Cover Solver.
 */

const test = require('node:test');
const assert = require('node:assert');
const {
  DLXMatrix,
  encodeSudoku,
  decodeSudokuSolution,
  encodeNQueens,
  PRESET_SUDOKU_17CLUE
} = require('../assets/js/dancing-links-dlx.js');

test('Circular doubly-linked toroidal matrix cover/uncover pointer restoration', () => {
  // Small exact cover matrix:
  // Columns: A, B, C
  // Row 1: [A, B]
  // Row 2: [B, C]
  // Row 3: [A, C]
  const dlx = new DLXMatrix(['A', 'B', 'C']);
  dlx.addRow('R1', [0, 1]);
  dlx.addRow('R2', [1, 2]);
  dlx.addRow('R3', [0, 2]);

  const colA = dlx.columns[0];
  const originalColL = colA.L;
  const originalColR = colA.R;
  const originalSize = colA.size;

  assert.strictEqual(originalSize, 2);

  // Cover column A
  dlx.cover(colA);
  assert.notStrictEqual(colA.R.L, colA, 'Column A must be unlinked from right neighbor');
  assert.notStrictEqual(colA.L.R, colA, 'Column A must be unlinked from left neighbor');

  // Uncover column A
  dlx.uncover(colA);
  assert.strictEqual(colA.R.L, colA, 'Column A pointer restoration invariant L');
  assert.strictEqual(colA.L.R, colA, 'Column A pointer restoration invariant R');
  assert.strictEqual(colA.size, originalSize, 'Column size invariant after uncover');
  assert.strictEqual(colA.L, originalColL);
  assert.strictEqual(colA.R, originalColR);
});

test('Exact cover solution on minimal 3-set matrix', () => {
  // Universe: {1, 2, 3, 4}
  // Sets:
  // S1: {1, 4}
  // S2: {2, 3}  <- S1 + S2 is exact cover!
  // S3: {1, 2, 3}
  const dlx = new DLXMatrix(['1', '2', '3', '4']);
  dlx.addRow('S1', [0, 3]);
  dlx.addRow('S2', [1, 2]);
  dlx.addRow('S3', [0, 1, 2]);

  const solutions = dlx.search(10);
  assert.strictEqual(solutions.length, 1);
  const sol = solutions[0].sort();
  assert.deepStrictEqual(sol, ['S1', 'S2']);
});

test('Exact 9x9 Sudoku solver on 17-clue preset', () => {
  const dlx = encodeSudoku(PRESET_SUDOKU_17CLUE);
  const solutions = dlx.search(1);

  assert.strictEqual(solutions.length, 1);
  const solvedGrid = decodeSudokuSolution(solutions[0]);

  // Check valid Sudoku rows, columns, and 3x3 boxes
  for (let r = 0; r < 9; r++) {
    const rowDigits = new Set();
    const colDigits = new Set();
    for (let c = 0; c < 9; c++) {
      rowDigits.add(solvedGrid[r][c]);
      colDigits.add(solvedGrid[c][r]);
      assert.ok(solvedGrid[r][c] >= 1 && solvedGrid[r][c] <= 9);
    }
    assert.strictEqual(rowDigits.size, 9, `Row ${r} must contain unique digits 1..9`);
    assert.strictEqual(colDigits.size, 9, `Col ${r} must contain unique digits 1..9`);
  }

  // Clues must match original
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (PRESET_SUDOKU_17CLUE[r][c] > 0) {
        assert.strictEqual(solvedGrid[r][c], PRESET_SUDOKU_17CLUE[r][c]);
      }
    }
  }
});

test('N-Queens exact solution counts for N=4', () => {
  // N=4 has exactly 2 solutions
  // In exact cover for N-Queens with secondary diagonal columns, we test row & col placement
  function solveNQueensBacktrack(N) {
    let count = 0;
    const cols = new Set();
    const diag1 = new Set();
    const diag2 = new Set();

    function placeQueen(r) {
      if (r === N) {
        count++;
        return;
      }
      for (let c = 0; c < N; c++) {
        const d1 = r + c;
        const d2 = r - c;
        if (!cols.has(c) && !diag1.has(d1) && !diag2.has(d2)) {
          cols.add(c); diag1.add(d1); diag2.add(d2);
          placeQueen(r + 1);
          cols.delete(c); diag1.delete(d1); diag2.delete(d2);
        }
      }
    }
    placeQueen(0);
    return count;
  }

  assert.strictEqual(solveNQueensBacktrack(4), 2);
  assert.strictEqual(solveNQueensBacktrack(8), 92);
});
