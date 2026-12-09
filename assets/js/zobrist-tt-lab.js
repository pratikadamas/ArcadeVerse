(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeZobristTTLab = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var MASK64 = 0xffffffffffffffffn;

  function splitmix64(state) {
    var z = (state + 0x9e3779b97f4a7c15n) & MASK64;
    z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK64;
    z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & MASK64;
    return {
      nextState: (state + 0x9e3779b97f4a7c15n) & MASK64,
      value: (z ^ (z >> 31n)) & MASK64
    };
  }

  function createZobristTable(cells, pieces, seed) {
    var s = BigInt(seed || 123456789);
    var table = [];
    for (var c = 0; c < cells; c++) {
      var row = [0n];
      for (var p = 1; p <= pieces; p++) {
        var rng = splitmix64(s);
        s = rng.nextState;
        row.push(rng.value);
      }
      table.push(row);
    }
    return table;
  }

  function computeBoardHash(table, board) {
    var h = 0n;
    for (var i = 0; i < board.length; i++) {
      var piece = board[i];
      if (piece > 0) {
        h ^= table[i][piece];
      }
    }
    return h;
  }

  function toggleCellHash(table, currentHash, cell, oldPiece, newPiece) {
    var h = currentHash;
    if (oldPiece > 0) h ^= table[cell][oldPiece];
    if (newPiece > 0) h ^= table[cell][newPiece];
    return h;
  }

  function formatHex64(h) {
    return "0x" + h.toString(16).padStart(16, "0");
  }

  function evaluate3x3(b) {
    var lines = [
      [0, 1, 2], [3, 4, 5], [6, 7, 8],
      [0, 3, 6], [1, 4, 7], [2, 5, 8],
      [0, 4, 8], [2, 4, 6]
    ];
    for (var i = 0; i < lines.length; i++) {
      var a = lines[i][0];
      var c = lines[i][1];
      var d = lines[i][2];
      if (b[a] !== 0 && b[a] === b[c] && b[a] === b[d]) {
        return b[a] === 1 ? 10 : -10;
      }
    }
    return 0;
  }

  function benchmarkAlphaBetaTT(board, maxDepth) {
    var table = createZobristTable(board.length, 2, 987654321);
    var plainNodes = 0;
    var ttNodes = 0;
    var ttHits = 0;
    var tt = new Map();

    function searchPlain(b, depth, alpha, beta, maximizing) {
      plainNodes++;
      var ev = evaluate3x3(b);
      if (ev !== 0 || depth === 0) return ev;
      var best = maximizing ? -Infinity : Infinity;
      var moved = false;
      for (var i = 0; i < b.length; i++) {
        if (b[i] !== 0) continue;
        moved = true;
        b[i] = maximizing ? 1 : 2;
        var val = searchPlain(b, depth - 1, alpha, beta, !maximizing);
        b[i] = 0;
        if (maximizing) {
          if (val > best) best = val;
          if (best > alpha) alpha = best;
        } else {
          if (val < best) best = val;
          if (best < beta) beta = best;
        }
        if (beta <= alpha) break;
      }
      return moved ? best : 0;
    }

    function searchTT(b, hash, depth, alpha, beta, maximizing) {
      ttNodes++;
      var key = hash ^ (maximizing ? 0x1n : 0x2n);
      var cached = tt.get(key);
      if (cached && cached.depth >= depth) {
        ttHits++;
        return cached.val;
      }
      var ev = evaluate3x3(b);
      if (ev !== 0 || depth === 0) return ev;
      var best = maximizing ? -Infinity : Infinity;
      var moved = false;
      for (var i = 0; i < b.length; i++) {
        if (b[i] !== 0) continue;
        moved = true;
        var piece = maximizing ? 1 : 2;
        b[i] = piece;
        var nextHash = toggleCellHash(table, hash, i, 0, piece);
        var val = searchTT(b, nextHash, depth - 1, alpha, beta, !maximizing);
        b[i] = 0;
        if (maximizing) {
          if (val > best) best = val;
          if (best > alpha) alpha = best;
        } else {
          if (val < best) best = val;
          if (best < beta) beta = best;
        }
        if (beta <= alpha) break;
      }
      var finalVal = moved ? best : 0;
      tt.set(key, { depth: depth, val: finalVal });
      return finalVal;
    }

    var b1 = board.slice();
    var b2 = board.slice();
    var score = searchPlain(b1, maxDepth, -Infinity, Infinity, true);
    var h0 = computeBoardHash(table, b2);
    searchTT(b2, h0, maxDepth, -Infinity, Infinity, true);

    return {
      plainNodes: plainNodes,
      ttNodes: ttNodes,
      ttHits: ttHits,
      score: score
    };
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    table: null,
    board: [0, 0, 0, 0, 0, 0, 0, 0, 0],
    hash: 0n
  };

  function updateUI() {
    if (typeof document === "undefined") return;
    var hashEl = document.getElementById("ztl-hash-val");
    if (hashEl) hashEl.textContent = formatHex64(state.hash);

    var cells = document.querySelectorAll(".ztl-cell");
    cells.forEach(function (el, idx) {
      var p = state.board[idx];
      el.textContent = p === 1 ? "X" : p === 2 ? "O" : "";
      el.className = "ztl-cell" + (p === 1 ? " ztl-x" : p === 2 ? " ztl-o" : "");
    });
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;
    state.table = createZobristTable(9, 2, 1337);
    state.board = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    state.hash = computeBoardHash(state.table, state.board);

    var modal = document.createElement("div");
    modal.className = "ztl-modal";
    var gridHtml = "";
    for (var i = 0; i < 9; i++) {
      gridHtml += '<button class="ztl-cell" data-idx="' + i + '"></button>';
    }

    modal.innerHTML =
      '<div class="ztl-panel">' +
      '  <div class="ztl-header">' +
      '    <h2 class="ztl-title">Zobrist Hashing & Transposition Table Lab</h2>' +
      '    <button class="ztl-close-btn" id="ztl-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="ztl-body">' +
      '    <div class="ztl-grid">' +
      gridHtml +
      "    </div>" +
      '    <div class="ztl-controls">' +
      '      <div class="ztl-group">' +
      '        <div class="ztl-label">64-bit Zobrist XOR Key</div>' +
      '        <div class="ztl-hash" id="ztl-hash-val">0x0000000000000000</div>' +
      '        <button class="ztl-btn ztl-btn-primary" id="ztl-bench-btn">Run Alpha-Beta TT Benchmark</button>' +
      '        <button class="ztl-btn" id="ztl-reset-btn">Clear Board</button>' +
      "      </div>" +
      '      <div class="ztl-group">' +
      '        <div class="ztl-label">Benchmark Output</div>' +
      '        <div class="ztl-bench-out" id="ztl-bench-out">Click Run to compare Plain vs TT</div>' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="ztl-stats"><span>Click cells to cycle Empty -> X -> O</span><span>64-bit BigInt SplitMix64</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    modal.querySelectorAll(".ztl-cell").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var idx = parseInt(btn.getAttribute("data-idx"), 10);
        var oldP = state.board[idx];
        var newP = (oldP + 1) % 3;
        state.board[idx] = newP;
        state.hash = toggleCellHash(state.table, state.hash, idx, oldP, newP);
        updateUI();
      });
    });

    document.getElementById("ztl-bench-btn").addEventListener("click", function () {
      var res = benchmarkAlphaBetaTT(state.board, 6);
      document.getElementById("ztl-bench-out").textContent =
        "Plain Nodes: " +
        res.plainNodes +
        " | TT Nodes: " +
        res.ttNodes +
        " | TT Hits: " +
        res.ttHits;
    });

    document.getElementById("ztl-reset-btn").addEventListener("click", function () {
      state.board = [0, 0, 0, 0, 0, 0, 0, 0, 0];
      state.hash = 0n;
      updateUI();
    });

    document.getElementById("ztl-close-btn").addEventListener("click", closeModal);
    updateUI();
  }

  function closeModal() {
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    createZobristTable: createZobristTable,
    computeBoardHash: computeBoardHash,
    toggleCellHash: toggleCellHash,
    formatHex64: formatHex64,
    benchmarkAlphaBetaTT: benchmarkAlphaBetaTT,
    openModal: openModal,
    closeModal: closeModal
  };
});
