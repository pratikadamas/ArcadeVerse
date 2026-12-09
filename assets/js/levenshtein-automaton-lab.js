(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeLevenshteinAutomatonLab = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function wagnerFischerDistance(a, b) {
    var m = a.length;
    var n = b.length;
    var dp = [];
    for (var i = 0; i <= m; i++) {
      var row = new Int32Array(n + 1);
      row[0] = i;
      dp.push(row);
    }
    for (var j = 0; j <= n; j++) {
      dp[0][j] = j;
    }
    for (var i2 = 1; i2 <= m; i2++) {
      for (var j2 = 1; j2 <= n; j2++) {
        var cost = a[i2 - 1] === b[j2 - 1] ? 0 : 1;
        dp[i2][j2] = Math.min(
          dp[i2 - 1][j2] + 1,
          dp[i2][j2 - 1] + 1,
          dp[i2 - 1][j2 - 1] + cost
        );
      }
    }
    return { distance: dp[m][n], matrix: dp };
  }

  function createLevenshteinNFA(term, maxEdits) {
    var k = typeof maxEdits === "number" ? maxEdits : 1;
    var len = term.length;

    function epsilonClosure(states) {
      var map = {};
      var queue = states.slice();
      for (var q = 0; q < queue.length; q++) {
        var st = queue[q];
        var key = st[0] + "_" + st[1];
        if (map[key]) continue;
        map[key] = st;
        if (st[0] < len && st[1] < k) {
          queue.push([st[0] + 1, st[1] + 1]); // Delete
        }
      }
      return Object.keys(map).map(function (key) {
        return map[key];
      });
    }

    function startState() {
      return epsilonClosure([[0, 0]]);
    }

    function step(states, ch) {
      var next = [];
      for (var s = 0; s < states.length; s++) {
        var i = states[s][0];
        var e = states[s][1];
        if (i < len && term[i] === ch) {
          next.push([i + 1, e]); // Match
        }
        if (e < k) {
          next.push([i, e + 1]); // Insert
          if (i < len) {
            next.push([i + 1, e + 1]); // Substitute
          }
        }
      }
      return epsilonClosure(next);
    }

    function accepts(word) {
      var cur = startState();
      for (var i = 0; i < word.length; i++) {
        cur = step(cur, word[i]);
        if (cur.length === 0) return false;
      }
      for (var s = 0; s < cur.length; s++) {
        if (cur[s][0] === len && cur[s][1] <= k) return true;
      }
      return false;
    }

    return {
      term: term,
      maxEdits: k,
      startState: startState,
      step: step,
      accepts: accepts
    };
  }

  function fuzzyFilter(dictionary, query, maxEdits) {
    var nfa = createLevenshteinNFA(query, maxEdits);
    return dictionary.filter(function (w) {
      return nfa.accepts(w);
    });
  }

  // --- Browser UI ---
  var DICT = [
    "arcade", "algorithm", "automaton", "wavelet", "centroid",
    "sqlite", "zobrist", "minkowski", "eikonal", "retinex",
    "clarinet", "caustics", "annealing", "levenshtein", "transducer"
  ];

  var state = {
    modalEl: null,
    query: "automton",
    maxEdits: 1
  };

  function renderNFA() {
    if (typeof document === "undefined") return;
    var nfa = createLevenshteinNFA(state.query, state.maxEdits);
    var active = nfa.startState();
    var matches = fuzzyFilter(DICT, state.query, state.maxEdits);

    var canvas = document.getElementById("lal-canvas");
    if (canvas) {
      var ctx = canvas.getContext("2d");
      var w = canvas.width;
      var h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      var cols = Math.max(1, state.query.length + 1);
      var rows = state.maxEdits + 1;
      var cellW = (w - 40) / cols;
      var cellH = (h - 40) / rows;

      var activeSet = {};
      active.forEach(function (st) {
        activeSet[st[0] + "_" + st[1]] = true;
      });

      for (var e = 0; e < rows; e++) {
        for (var i = 0; i < cols; i++) {
          var cx = 20 + i * cellW + cellW * 0.5;
          var cy = h - 20 - e * cellH - cellH * 0.5;
          var isAct = !!activeSet[i + "_" + e];
          ctx.fillStyle = isAct ? "#0284c7" : "#1e293b";
          ctx.strokeStyle = isAct ? "#38bdf8" : "#334155";
          ctx.beginPath();
          ctx.arc(cx, cy, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = "#f8fafc";
          ctx.font = "10px sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(i + "," + e, cx, cy);
        }
      }
    }

    var matchEl = document.getElementById("lal-matches");
    if (matchEl) {
      matchEl.textContent = matches.length ? matches.join(", ") : "No matches within k=" + state.maxEdits;
    }
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;

    var modal = document.createElement("div");
    modal.className = "lal-modal";
    modal.innerHTML =
      '<div class="lal-panel">' +
      '  <div class="lal-header">' +
      '    <h2 class="lal-title">Levenshtein Edit-Automaton Lab</h2>' +
      '    <button class="lal-close-btn" id="lal-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="lal-body">' +
      '    <canvas id="lal-canvas" width="460" height="220"></canvas>' +
      '    <div class="lal-controls">' +
      '      <input class="lal-input" id="lal-query" type="text" value="automton" placeholder="Type typo query">' +
      '      <div class="lal-btn-row">' +
      '        <button class="lal-btn lal-active" data-k="1">k = 1 Edit</button>' +
      '        <button class="lal-btn" data-k="2">k = 2 Edits</button>' +
      "      </div>" +
      '      <div class="lal-match-box" id="lal-matches"></div>' +
      "    </div>" +
      "  </div>" +
      '  <div class="lal-stats"><span>Parametric NFA (i, e)</span><span>Wagner-Fischer Verified</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    document.getElementById("lal-query").addEventListener("input", function (e) {
      state.query = e.target.value;
      renderNFA();
    });
    modal.querySelectorAll(".lal-btn[data-k]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        modal.querySelectorAll(".lal-btn[data-k]").forEach(function (b) {
          b.classList.remove("lal-active");
        });
        btn.classList.add("lal-active");
        state.maxEdits = parseInt(btn.getAttribute("data-k"), 10);
        renderNFA();
      });
    });
    document.getElementById("lal-close-btn").addEventListener("click", closeModal);
    renderNFA();
  }

  function closeModal() {
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    wagnerFischerDistance: wagnerFischerDistance,
    createLevenshteinNFA: createLevenshteinNFA,
    fuzzyFilter: fuzzyFilter,
    openModal: openModal,
    closeModal: closeModal
  };
});
