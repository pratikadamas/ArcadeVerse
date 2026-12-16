(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeGaleShapleyMatchingLab = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function galeShapley(proposerPrefs, receiverPrefs) {
    var n = proposerPrefs.length;
    var receiverRank = receiverPrefs.map(function (prefs) {
      var rank = new Array(n);
      for (var i = 0; i < n; i++) rank[prefs[i]] = i;
      return rank;
    });

    var nextIdx = new Array(n).fill(0);
    var proposerMatch = new Array(n).fill(-1);
    var receiverMatch = new Array(n).fill(-1);
    var free = [];
    for (var p = 0; p < n; p++) free.push(p);

    var rounds = [];
    while (free.length > 0) {
      var prop = free.shift();
      var recv = proposerPrefs[prop][nextIdx[prop]++];
      var current = receiverMatch[recv];

      if (current === -1) {
        receiverMatch[recv] = prop;
        proposerMatch[prop] = recv;
        rounds.push({ proposer: prop, receiver: recv, accepted: true });
      } else if (receiverRank[recv][prop] < receiverRank[recv][current]) {
        receiverMatch[recv] = prop;
        proposerMatch[prop] = recv;
        proposerMatch[current] = -1;
        free.push(current);
        rounds.push({ proposer: prop, receiver: recv, accepted: true, displaced: current });
      } else {
        free.push(prop);
        rounds.push({ proposer: prop, receiver: recv, accepted: false });
      }
    }

    return {
      proposerMatch: proposerMatch,
      receiverMatch: receiverMatch,
      rounds: rounds
    };
  }

  function findBlockingPairs(proposerMatch, proposerPrefs, receiverPrefs) {
    var n = proposerPrefs.length;
    var pRank = proposerPrefs.map(function (prefs) {
      var r = new Array(n);
      for (var i = 0; i < n; i++) r[prefs[i]] = i;
      return r;
    });
    var rRank = receiverPrefs.map(function (prefs) {
      var r = new Array(n);
      for (var i = 0; i < n; i++) r[prefs[i]] = i;
      return r;
    });

    var receiverMatch = new Array(n).fill(-1);
    for (var p = 0; p < n; p++) {
      if (proposerMatch[p] >= 0) receiverMatch[proposerMatch[p]] = p;
    }

    var blocking = [];
    for (var p2 = 0; p2 < n; p2++) {
      var curR = proposerMatch[p2];
      for (var r2 = 0; r2 < n; r2++) {
        if (r2 === curR) continue;
        var curP = receiverMatch[r2];
        if (pRank[p2][r2] < pRank[p2][curR] && rRank[r2][p2] < rRank[r2][curP]) {
          blocking.push({ proposer: p2, receiver: r2 });
        }
      }
    }
    return blocking;
  }

  function topTradingCycles(prefs, endowments) {
    var n = prefs.length;
    var active = new Array(n).fill(true);
    var houseOwner = new Array(n);
    for (var i = 0; i < n; i++) {
      houseOwner[endowments ? endowments[i] : i] = i;
    }

    var allocation = new Array(n).fill(-1);
    var cycles = [];
    var remaining = n;

    while (remaining > 0) {
      var start = -1;
      for (var a = 0; a < n; a++) {
        if (active[a]) {
          start = a;
          break;
        }
      }

      var visited = new Map();
      var path = [];
      var cur = start;

      while (!visited.has(cur)) {
        visited.set(cur, path.length);
        path.push(cur);
        // Point to top active house, then to its owner
        var topHouse = -1;
        for (var k = 0; k < prefs[cur].length; k++) {
          var h = prefs[cur][k];
          if (active[houseOwner[h]]) {
            topHouse = h;
            break;
          }
        }
        cur = houseOwner[topHouse];
      }

      var cycleStart = visited.get(cur);
      var cycle = path.slice(cycleStart);
      cycles.push(cycle);

      for (var c = 0; c < cycle.length; c++) {
        var agent = cycle[c];
        var nextAgent = cycle[(c + 1) % cycle.length];
        var house = endowments ? endowments[nextAgent] : nextAgent;
        allocation[agent] = house;
        active[agent] = false;
        remaining--;
      }
    }

    return { allocation: allocation, cycles: cycles };
  }

  var modalEl = null;

  function drawMatching(canvas, res, label) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    ctx.fillStyle = '#090e1a';
    ctx.fillRect(0, 0, w, h);

    var n = res.proposerMatch.length;
    var dy = h / (n + 1);

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    for (var p = 0; p < n; p++) {
      var r = res.proposerMatch[p];
      ctx.beginPath();
      ctx.moveTo(90, (p + 1) * dy);
      ctx.lineTo(w - 90, (r + 1) * dy);
      ctx.stroke();
    }

    ctx.font = '12px system-ui, sans-serif';
    for (var i = 0; i < n; i++) {
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(90, (i + 1) * dy, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText('P' + i, 55, (i + 1) * dy + 4);

      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(w - 90, (i + 1) * dy, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText('R' + i, w - 72, (i + 1) * dy + 4);
    }

    ctx.fillStyle = '#94a3b8';
    ctx.fillText(label, 14, 20);
  }

  function openModal() {
    if (typeof document === 'undefined') return;
    if (modalEl) {
      modalEl.classList.add('is-open');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.className = 'gsm-modal is-open';
    modalEl.innerHTML =
      '<div class="gsm-dialog" role="dialog" aria-modal="true" aria-label="Gale-Shapley and TTC Matching Lab">' +
      '  <div class="gsm-header">' +
      '    <h2>Gale-Shapley Stable Marriage &amp; TTC Matching Lab</h2>' +
      '    <button type="button" class="gsm-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="gsm-actions">' +
      '    <button type="button" id="gsm-prop">Proposer-Optimal</button>' +
      '    <button type="button" id="gsm-recv">Receiver-Optimal</button>' +
      '    <span id="gsm-status">Blocking Pairs: 0</span>' +
      '  </div>' +
      '  <canvas id="gsm-canvas" width="520" height="240"></canvas>' +
      '</div>';

    document.body.appendChild(modalEl);

    var canvas = modalEl.querySelector('#gsm-canvas');
    var statusEl = modalEl.querySelector('#gsm-status');
    var pPrefs = [[0, 1, 2, 3], [1, 0, 3, 2], [2, 3, 0, 1], [3, 2, 1, 0]];
    var rPrefs = [[3, 2, 1, 0], [2, 3, 0, 1], [1, 0, 3, 2], [0, 1, 2, 3]];

    function showProp() {
      var res = galeShapley(pPrefs, rPrefs);
      var bp = findBlockingPairs(res.proposerMatch, pPrefs, rPrefs);
      statusEl.textContent = 'Blocking Pairs: ' + bp.length + ' | Rounds: ' + res.rounds.length;
      drawMatching(canvas, res, 'Proposer-Optimal Stable Matching');
    }

    function showRecv() {
      var res = galeShapley(rPrefs, pPrefs);
      var inverted = { proposerMatch: res.receiverMatch };
      var bp = findBlockingPairs(inverted.proposerMatch, pPrefs, rPrefs);
      statusEl.textContent = 'Blocking Pairs: ' + bp.length + ' | Rounds: ' + res.rounds.length;
      drawMatching(canvas, inverted, 'Receiver-Optimal Stable Matching');
    }

    modalEl.querySelector('#gsm-prop').addEventListener('click', showProp);
    modalEl.querySelector('#gsm-recv').addEventListener('click', showRecv);
    modalEl.querySelector('.gsm-close').addEventListener('click', closeModal);
    showProp();
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    galeShapley: galeShapley,
    findBlockingPairs: findBlockingPairs,
    topTradingCycles: topTradingCycles,
    openModal: openModal,
    closeModal: closeModal
  };
});
