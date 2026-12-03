/**
 * dancing-links-dlx.js
 * Donald Knuth's Algorithm X using Circular Doubly-Linked Toroidal Matrix (Dancing Links / DLX).
 * 
 * Features:
 * - Pure Circular Doubly-Linked Toroidal Matrix representation:
 *     - DLXNode with Left (L), Right (R), Up (U), Down (D), Column header (C)
 *     - Column header nodes tracking size S (number of 1s in column)
 *     - Minimum Remaining Values (MRV) heuristic for fastest column selection
 *     - Reversible O(1) cover(c) and uncover(c) operations
 * - Exact Cover Encoders:
 *     1. Classic 9x9 Sudoku: 324 exact-cover constraint columns
 *        (Row-Col cell filled, Row-Num, Col-Num, Box-Num)
 *     2. N-Queens (N = 4 through 8): 2N exact-cover rank/file constraints + 4N-2 diagonal constraints
 * - Step-by-step solver tracer emitting events: choose_col, try_row, backtrack, solution_found
 * - Preset hard puzzles (e.g. 17-clue Sudoku)
 * 
 * Pure Vanilla JS, zero external libraries, zero emojis.
 */

(function (global) {
  'use strict';

  function DLXNode(columnHeader, rowId) {
    this.L = this;
    this.R = this;
    this.U = this;
    this.D = this;
    this.C = columnHeader || this;
    this.rowId = rowId !== undefined ? rowId : null;
  }

  function DLXColumn(name) {
    DLXNode.call(this, this);
    this.name = name;
    this.size = 0; // S: number of 1s in this column
  }
  DLXColumn.prototype = Object.create(DLXNode.prototype);
  DLXColumn.prototype.constructor = DLXColumn;

  function DLXMatrix(columnNames) {
    this.root = new DLXColumn('ROOT');
    this.columns = [];
    this.nodeCount = 0;
    this.unlinkCount = 0;
    this.relinkCount = 0;

    var prev = this.root;
    for (var i = 0; i < columnNames.length; i++) {
      var col = new DLXColumn(columnNames[i]);
      col.L = prev;
      col.R = this.root;
      prev.R = col;
      this.root.L = col;
      this.columns.push(col);
      prev = col;
    }
  }

  DLXMatrix.prototype.addRow = function (rowId, colIndices) {
    var firstNode = null;
    for (var i = 0; i < colIndices.length; i++) {
      var col = this.columns[colIndices[i]];
      if (!col) continue;

      var node = new DLXNode(col, rowId);
      this.nodeCount++;

      // Insert vertically into column at bottom
      node.U = col.U;
      node.D = col;
      col.U.D = node;
      col.U = node;
      col.size++;

      // Insert horizontally into row
      if (!firstNode) {
        firstNode = node;
      } else {
        node.L = firstNode.L;
        node.R = firstNode;
        firstNode.L.R = node;
        firstNode.L = node;
      }
    }
  };

  DLXMatrix.prototype.cover = function (col) {
    this.unlinkCount++;
    col.R.L = col.L;
    col.L.R = col.R;

    for (var row = col.D; row !== col; row = row.D) {
      for (var node = row.R; node !== row; node = node.R) {
        node.D.U = node.U;
        node.U.D = node.D;
        node.C.size--;
        this.unlinkCount++;
      }
    }
  };

  DLXMatrix.prototype.uncover = function (col) {
    this.relinkCount++;
    for (var row = col.U; row !== col; row = row.U) {
      for (var node = row.L; node !== row; node = node.L) {
        node.C.size++;
        node.D.U = node;
        node.U.D = node;
        this.relinkCount++;
      }
    }
    col.R.L = col;
    col.L.R = col;
  };

  // Algorithm X search using MRV heuristic
  DLXMatrix.prototype.search = function (maxSolutions, onStep) {
    maxSolutions = maxSolutions || 1;
    var solutions = [];
    var currentPartial = [];
    var self = this;

    function solve() {
      if (self.root.R === self.root) {
        // All columns covered: solution found!
        solutions.push(currentPartial.slice());
        if (typeof onStep === 'function') {
          onStep({ type: 'solution_found', partial: currentPartial.slice() });
        }
        return solutions.length >= maxSolutions;
      }

      // Choose column with minimum remaining values (MRV heuristic)
      var minCol = null;
      var minSize = Infinity;

      for (var col = self.root.R; col !== self.root; col = col.R) {
        if (col.size < minSize) {
          minSize = col.size;
          minCol = col;
          if (minSize === 0) break; // Dead end branch
        }
      }

      if (minSize === 0 || !minCol) return false;

      self.cover(minCol);
      if (typeof onStep === 'function') {
        onStep({ type: 'choose_col', colName: minCol.name });
      }

      for (var row = minCol.D; row !== minCol; row = row.D) {
        currentPartial.push(row.rowId);
        if (typeof onStep === 'function') {
          onStep({ type: 'try_row', rowId: row.rowId });
        }

        // Cover all columns satisfied by this row
        for (var n = row.R; n !== row; n = n.R) {
          self.cover(n.C);
        }

        var stop = solve();

        // Backtrack: uncover columns satisfied by this row
        for (var nRev = row.L; nRev !== row; nRev = nRev.L) {
          self.uncover(nRev.C);
        }

        currentPartial.pop();
        if (typeof onStep === 'function') {
          onStep({ type: 'backtrack', rowId: row.rowId });
        }

        if (stop) {
          self.uncover(minCol);
          return true;
        }
      }

      self.uncover(minCol);
      return false;
    }

    solve();
    return solutions;
  };

  // --- Sudoku 9x9 Exact Cover Encoder ---
  function encodeSudoku(grid9x9) {
    // 4 constraint groups:
    // 1. Cell (r, c) filled: 81 columns (0..80)
    // 2. Row r has digit d: 81 columns (81..161)
    // 3. Col c has digit d: 81 columns (162..242)
    // 4. Box b has digit d: 81 columns (243..323)
    var colNames = [];
    for (var i = 0; i < 324; i++) {
      colNames.push('C' + i);
    }

    var dlx = new DLXMatrix(colNames);

    for (var r = 0; r < 9; r++) {
      for (var c = 0; c < 9; c++) {
        var val = grid9x9[r][c];
        var dStart = val > 0 ? val : 1;
        var dEnd = val > 0 ? val : 9;

        for (var d = dStart; d <= dEnd; d++) {
          var digitIdx = d - 1;
          var box = Math.floor(r / 3) * 3 + Math.floor(c / 3);

          var c1 = r * 9 + c;
          var c2 = 81 + r * 9 + digitIdx;
          var c3 = 162 + c * 9 + digitIdx;
          var c4 = 243 + box * 9 + digitIdx;

          var rowId = { r: r, c: c, d: d };
          dlx.addRow(rowId, [c1, c2, c3, c4]);
        }
      }
    }

    return dlx;
  }

  function decodeSudokuSolution(rows) {
    var grid = [];
    for (var r = 0; r < 9; r++) {
      grid.push(new Int32Array(9));
    }
    for (var i = 0; i < rows.length; i++) {
      var item = rows[i];
      grid[item.r][item.c] = item.d;
    }
    return grid;
  }

  // --- N-Queens Exact Cover Encoder ---
  function encodeNQueens(N) {
    // Columns:
    // N row constraints (0..N-1)
    // N col constraints (N..2N-1)
    // 2N-1 diag1 constraints (optional: secondary columns can be handled as rows)
    var colNames = [];
    for (var i = 0; i < 2 * N; i++) {
      colNames.push(i < N ? 'R' + i : 'C' + (i - N));
    }
    // Main diagonals: (2N-1), Anti-diagonals: (2N-1)
    var numDiags = 2 * N - 1;
    for (var d1 = 0; d1 < numDiags; d1++) colNames.push('D1_' + d1);
    for (var d2 = 0; d2 < numDiags; d2++) colNames.push('D2_' + d2);

    var dlx = new DLXMatrix(colNames);

    for (var r = 0; r < N; r++) {
      for (var c = 0; c < N; c++) {
        var rowCol = r;
        var colCol = N + c;
        var diag1Col = 2 * N + (r + c);
        var diag2Col = 2 * N + numDiags + (r - c + (N - 1));

        dlx.addRow({ r: r, c: c }, [rowCol, colCol, diag1Col, diag2Col]);
      }
    }

    return dlx;
  }

  var PRESET_SUDOKU_17CLUE = [
    [0, 0, 0, 0, 0, 0, 0, 1, 0],
    [4, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 2, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 5, 0, 4, 0, 7],
    [0, 0, 8, 0, 0, 0, 3, 0, 0],
    [0, 0, 1, 0, 9, 0, 0, 0, 0],
    [3, 0, 0, 4, 0, 0, 2, 0, 0],
    [0, 5, 0, 1, 0, 0, 0, 0, 0],
    [0, 0, 0, 8, 0, 6, 0, 0, 0]
  ];

  var API = {
    DLXNode: DLXNode,
    DLXColumn: DLXColumn,
    DLXMatrix: DLXMatrix,
    encodeSudoku: encodeSudoku,
    decodeSudokuSolution: decodeSudokuSolution,
    encodeNQueens: encodeNQueens,
    PRESET_SUDOKU_17CLUE: PRESET_SUDOKU_17CLUE
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof global !== 'undefined') {
    global.DancingLinksDLXAPI = API;
  }
})(typeof window !== 'undefined' ? window : globalThis);
