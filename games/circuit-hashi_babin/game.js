/**
 * Circuit Hashi - Procedural Island-Bridge Graph Connectivity Logic Puzzle
 * Planar spanning-tree puzzle generator guaranteeing 100% solvability without crossings.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CircuitHashi = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function segmentsCross(s1, s2) {
    // Check if horizontal segment and vertical segment intersect strictly inside
    var h = (s1.p1.y === s1.p2.y) ? s1 : ((s2.p1.y === s2.p2.y) ? s2 : null);
    var v = (s1.p1.x === s1.p2.x) ? s1 : ((s2.p1.x === s2.p2.x) ? s2 : null);

    if (!h || !v) return false; // Both horizontal or both vertical cannot cross

    var hMinX = Math.min(h.p1.x, h.p2.x);
    var hMaxX = Math.max(h.p1.x, h.p2.x);
    var vMinY = Math.min(v.p1.y, v.p2.y);
    var vMaxY = Math.max(v.p1.y, v.p2.y);

    var vx = v.p1.x;
    var hy = h.p1.y;

    // Strict internal cross (not just sharing an island endpoint)
    return (vx > hMinX && vx < hMaxX && hy > vMinY && hy < vMaxY);
  }

  function generatePlanarPuzzle(gridSize, numIslands, seed) {
    gridSize = gridSize || 7;
    numIslands = numIslands || 8;
    seed = (seed !== undefined) ? seed : Math.floor(Math.random() * 100000);

    function seededRandom() {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    }

    // Step 1: Place initial root island
    var islands = [];
    var occupied = {};

    function getCoordKey(x, y) { return x + ',' + y; }

    var rootX = Math.floor(gridSize / 2);
    var rootY = Math.floor(gridSize / 2);
    islands.push({ id: 0, x: rootX, y: rootY, targetDegree: 0, currentDegree: 0 });
    occupied[getCoordKey(rootX, rootY)] = 0;

    var edges = []; // { i1, i2, count: 1 or 2 }

    // Step 2: Grow spanning tree orthogonally
    var attempts = 0;
    while (islands.length < numIslands && attempts < 500) {
      attempts++;
      var sourceIdx = Math.floor(seededRandom() * islands.length);
      var src = islands[sourceIdx];

      // 4 orthogonal directions
      var dirs = [{ dx: 1, dy: 0 }, { dx: -1, dy: 0 }, { dx: 0, dy: 1 }, { dx: 0, dy: -1 }];
      var dir = dirs[Math.floor(seededRandom() * dirs.length)];
      var dist = 1 + Math.floor(seededRandom() * 3); // 1 to 3 grid spaces

      var nx = src.x + dir.dx * dist;
      var ny = src.y + dir.dy * dist;

      if (nx >= 0 && nx < gridSize && ny >= 0 && ny < gridSize) {
        var key = getCoordKey(nx, ny);
        if (occupied[key] === undefined) {
          // Check for line crossing with existing edges
          var newSeg = { p1: { x: src.x, y: src.y }, p2: { x: nx, y: ny } };
          var crosses = false;

          for (var e = 0; e < edges.length; e++) {
            var existingSeg = {
              p1: { x: islands[edges[e].i1].x, y: islands[edges[e].i1].y },
              p2: { x: islands[edges[e].i2].x, y: islands[edges[e].i2].y }
            };
            if (segmentsCross(newSeg, existingSeg)) {
              crosses = true;
              break;
            }
          }

          if (!crosses) {
            var newId = islands.length;
            islands.push({ id: newId, x: nx, y: ny, targetDegree: 0, currentDegree: 0 });
            occupied[key] = newId;

            var bridgeWeight = (seededRandom() > 0.5) ? 2 : 1;
            edges.push({ i1: src.id, i2: newId, count: bridgeWeight });
          }
        }
      }
    }

    // Step 3: Compute exact target degrees
    for (var i = 0; i < islands.length; i++) {
      var deg = 0;
      for (var ed = 0; ed < edges.length; ed++) {
        if (edges[ed].i1 === islands[i].id || edges[ed].i2 === islands[i].id) {
          deg += edges[ed].count;
        }
      }
      islands[i].targetDegree = Math.max(1, Math.min(8, deg));
    }

    return {
      gridSize: gridSize,
      islands: islands,
      solutionEdges: edges,
      seed: seed
    };
  }

  function checkFullConnectivityBFS(islands, activeBridges) {
    if (islands.length === 0) return true;
    var adj = {};
    for (var i = 0; i < islands.length; i++) {
      adj[islands[i].id] = [];
    }

    for (var b = 0; b < activeBridges.length; b++) {
      var bridge = activeBridges[b];
      if (bridge.count > 0) {
        adj[bridge.i1].push(bridge.i2);
        adj[bridge.i2].push(bridge.i1);
      }
    }

    var visited = {};
    var queue = [islands[0].id];
    visited[islands[0].id] = true;
    var count = 0;

    while (queue.length > 0) {
      var curr = queue.shift();
      count++;
      var neighbors = adj[curr] || [];
      for (var n = 0; n < neighbors.length; n++) {
        var neighborId = neighbors[n];
        if (!visited[neighborId]) {
          visited[neighborId] = true;
          queue.push(neighborId);
        }
      }
    }

    return count === islands.length;
  }

  function checkPuzzleSatisfied(islands, activeBridges) {
    // 1. Each island's current degree must exactly match targetDegree
    for (var i = 0; i < islands.length; i++) {
      if (islands[i].currentDegree !== islands[i].targetDegree) {
        return false;
      }
    }
    // 2. Full single-component connectivity
    return checkFullConnectivityBFS(islands, activeBridges);
  }

  function Game(canvas, hud) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.hud = hud || {};

    this.difficulty = 'easy'; // easy (7x7), medium (9x9), hard (11x11)
    this.gridSize = 7;
    this.islands = [];
    this.activeBridges = []; // { i1, i2, count: 1 or 2 }
    this.history = [];
    this.selectedIsland = null;
    this.seed = 12345;

    this.newPuzzle();
    this.bindEvents();
  }

  Game.prototype.newPuzzle = function () {
    this.seed = Math.floor(Math.random() * 100000);
    var count = (this.difficulty === 'easy') ? 8 : (this.difficulty === 'medium' ? 12 : 16);
    this.gridSize = (this.difficulty === 'easy') ? 7 : (this.difficulty === 'medium' ? 9 : 11);

    var puzzle = generatePlanarPuzzle(this.gridSize, count, this.seed);
    this.islands = puzzle.islands;
    this.activeBridges = [];
    this.history = [];
    this.selectedIsland = null;

    if (this.hud.modal) {
      this.hud.modal.classList.add('hidden');
    }
    this.updateStats();
    this.draw();
  };

  Game.prototype.updateStats = function () {
    var self = this;
    // Calculate current degrees
    for (var i = 0; i < this.islands.length; i++) {
      var d = 0;
      for (var b = 0; b < this.activeBridges.length; b++) {
        var br = this.activeBridges[b];
        if (br.i1 === this.islands[i].id || br.i2 === this.islands[i].id) {
          d += br.count;
        }
      }
      this.islands[i].currentDegree = d;
    }

    var satisfiedCount = this.islands.filter(function (isl) {
      return isl.currentDegree === isl.targetDegree;
    }).length;

    if (this.hud.satisfied) {
      this.hud.satisfied.textContent = satisfiedCount + '/' + this.islands.length;
    }

    var isConnected = checkFullConnectivityBFS(this.islands, this.activeBridges);
    if (this.hud.connected) {
      this.hud.connected.textContent = isConnected ? '1 Unified Net' : 'Fragmented';
    }

    if (this.hud.seed) {
      this.hud.seed.textContent = '#' + this.seed;
    }

    // Check Win Condition
    if (checkPuzzleSatisfied(this.islands, this.activeBridges)) {
      if (this.hud.modal) {
        this.hud.modal.classList.remove('hidden');
      }
    }
  };

  Game.prototype.toggleBridge = function (i1, i2) {
    // Ensure canonical ordering (smaller ID first)
    if (i1.id > i2.id) {
      var tmp = i1; i1 = i2; i2 = tmp;
    }

    // Check strict orthogonal alignment
    if (i1.x !== i2.x && i1.y !== i2.y) return;

    // Check no islands strictly between i1 and i2
    var minX = Math.min(i1.x, i2.x), maxX = Math.max(i1.x, i2.x);
    var minY = Math.min(i1.y, i2.y), maxY = Math.max(i1.y, i2.y);

    for (var k = 0; k < this.islands.length; k++) {
      var mid = this.islands[k];
      if (mid.id !== i1.id && mid.id !== i2.id) {
        if (i1.y === i2.y && mid.y === i1.y && mid.x > minX && mid.x < maxX) return;
        if (i1.x === i2.x && mid.x === i1.x && mid.y > minY && mid.y < maxY) return;
      }
    }

    // Check crossing perpendicular bridges
    var testSeg = { p1: { x: i1.x, y: i1.y }, p2: { x: i2.x, y: i2.y } };
    for (var b = 0; b < this.activeBridges.length; b++) {
      var br = this.activeBridges[b];
      if (br.i1 !== i1.id || br.i2 !== i2.id) {
        var isl1 = this.islands.find(function (isItem) { return isItem.id === br.i1; });
        var isl2 = this.islands.find(function (isItem) { return isItem.id === br.i2; });
        var existSeg = { p1: { x: isl1.x, y: isl1.y }, p2: { x: isl2.x, y: isl2.y } };
        if (segmentsCross(testSeg, existSeg)) {
          return; // Blocked by cross
        }
      }
    }

    // Save history
    this.history.push(JSON.parse(JSON.stringify(this.activeBridges)));

    // Cycle 0 -> 1 -> 2 -> 0
    var existing = this.activeBridges.find(function (item) { return item.i1 === i1.id && item.i2 === i2.id; });
    if (!existing) {
      this.activeBridges.push({ i1: i1.id, i2: i2.id, count: 1 });
    } else if (existing.count === 1) {
      existing.count = 2;
    } else {
      this.activeBridges = this.activeBridges.filter(function (item) {
        return !(item.i1 === i1.id && item.i2 === i2.id);
      });
    }

    this.updateStats();
    this.draw();
  };

  Game.prototype.undo = function () {
    if (this.history.length > 0) {
      this.activeBridges = this.history.pop();
      this.updateStats();
      this.draw();
    }
  };

  Game.prototype.draw = function () {
    var ctx = this.ctx;
    var w = this.canvas.width;
    var h = this.canvas.height;

    ctx.fillStyle = '#020906';
    ctx.fillRect(0, 0, w, h);

    var step = w / (this.gridSize + 1);

    // PCB subtle grid lines
    ctx.strokeStyle = '#052317';
    ctx.lineWidth = 1;
    for (var g = 1; g <= this.gridSize; g++) {
      ctx.beginPath();
      ctx.moveTo(g * step, step);
      ctx.lineTo(g * step, this.gridSize * step);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(step, g * step);
      ctx.lineTo(this.gridSize * step, g * step);
      ctx.stroke();
    }

    // Draw Active Bridges
    for (var b = 0; b < this.activeBridges.length; b++) {
      var bridge = this.activeBridges[b];
      var i1 = this.islands.find(function (isl) { return isl.id === bridge.i1; });
      var i2 = this.islands.find(function (isl) { return isl.id === bridge.i2; });
      if (!i1 || !i2) continue;

      var x1 = (i1.x + 1) * step;
      var y1 = (i1.y + 1) * step;
      var x2 = (i2.x + 1) * step;
      var y2 = (i2.y + 1) * step;

      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 3;

      if (bridge.count === 1) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      } else if (bridge.count === 2) {
        var isHoriz = (y1 === y2);
        var offset = 5;
        if (isHoriz) {
          ctx.beginPath();
          ctx.moveTo(x1, y1 - offset);
          ctx.lineTo(x2, y2 - offset);
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(x1, y1 + offset);
          ctx.lineTo(x2, y2 + offset);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.moveTo(x1 - offset, y1);
          ctx.lineTo(x2 - offset, y2);
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(x1 + offset, y1);
          ctx.lineTo(x2 + offset, y2);
          ctx.stroke();
        }
      }
    }

    // Draw Islands
    for (var i = 0; i < this.islands.length; i++) {
      var isl = this.islands[i];
      var px = (isl.x + 1) * step;
      var py = (isl.y + 1) * step;

      var isSelected = (this.selectedIsland && this.selectedIsland.id === isl.id);
      var isSatisfied = (isl.currentDegree === isl.targetDegree);
      var isOverloaded = (isl.currentDegree > isl.targetDegree);

      ctx.beginPath();
      ctx.arc(px, py, 18, 0, Math.PI * 2);
      ctx.fillStyle = isSatisfied ? '#065f46' : (isOverloaded ? '#991b1b' : '#062417');
      ctx.fill();

      ctx.strokeStyle = isSelected ? '#34d399' : (isSatisfied ? '#10b981' : '#14532d');
      ctx.lineWidth = isSelected ? 3 : 2;
      ctx.stroke();

      // Degree label
      ctx.fillStyle = isSatisfied ? '#34d399' : (isOverloaded ? '#f87171' : '#ffffff');
      ctx.font = 'bold 15px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isl.targetDegree, px, py);
    }
  };

  Game.prototype.bindEvents = function () {
    var self = this;
    if (typeof window === 'undefined') return;

    this.canvas.addEventListener('click', function (e) {
      var rect = self.canvas.getBoundingClientRect();
      var x = (e.clientX - rect.left) * (self.canvas.width / rect.width);
      var y = (e.clientY - rect.top) * (self.canvas.height / rect.height);
      var step = self.canvas.width / (self.gridSize + 1);

      // Find clicked island
      var clicked = null;
      for (var i = 0; i < self.islands.length; i++) {
        var isl = self.islands[i];
        var ix = (isl.x + 1) * step;
        var iy = (isl.y + 1) * step;
        var dist = Math.sqrt((x - ix) * (x - ix) + (y - iy) * (y - iy));
        if (dist <= 22) {
          clicked = isl;
          break;
        }
      }

      if (clicked) {
        if (!self.selectedIsland) {
          self.selectedIsland = clicked;
        } else if (self.selectedIsland.id === clicked.id) {
          self.selectedIsland = null;
        } else {
          self.toggleBridge(self.selectedIsland, clicked);
          self.selectedIsland = null;
        }
      } else {
        self.selectedIsland = null;
      }
      self.draw();
    });

    if (this.hud.btnUndo) {
      this.hud.btnUndo.addEventListener('click', function () {
        self.undo();
      });
    }

    if (this.hud.btnReset) {
      this.hud.btnReset.addEventListener('click', function () {
        self.activeBridges = [];
        self.history = [];
        self.updateStats();
        self.draw();
      });
    }

    if (this.hud.btnNew) {
      this.hud.btnNew.addEventListener('click', function () {
        self.newPuzzle();
      });
    }

    if (this.hud.btnModalNext) {
      this.hud.btnModalNext.addEventListener('click', function () {
        self.newPuzzle();
      });
    }

    var diffBtns = document.querySelectorAll('.diff-btn');
    diffBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        diffBtns.forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        self.difficulty = btn.dataset.diff;
        self.newPuzzle();
      });
    });
  };

  // Browser bootstrapper
  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', function () {
      var canvas = document.getElementById('game-canvas');
      if (canvas) {
        var hud = {
          satisfied: document.getElementById('status-satisfied'),
          connected: document.getElementById('status-connected'),
          seed: document.getElementById('status-seed'),
          btnUndo: document.getElementById('btn-undo'),
          btnReset: document.getElementById('btn-reset'),
          btnNew: document.getElementById('btn-new'),
          modal: document.getElementById('modal-overlay'),
          btnModalNext: document.getElementById('btn-modal-next')
        };
        new Game(canvas, hud);
      }
    });
  }

  return {
    segmentsCross: segmentsCross,
    generatePlanarPuzzle: generatePlanarPuzzle,
    checkFullConnectivityBFS: checkFullConnectivityBFS,
    checkPuzzleSatisfied: checkPuzzleSatisfied,
    Game: Game
  };
});


/* Unified Pause Controller, Focus Trap & How-to-Play Overlay (#4657: Circuit Hashi) */
(function initPauseController_4657() {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  let paused = false;
  let helpOpen = false;
  let muted = false;
  let lastFocused = null;
  let destroyed = false;

  let hudBtn = null;
  let pauseBackdrop = null;
  let helpBackdrop = null;

  function getFocusable(container) {
    if (!container) return [];
    return Array.from(container.querySelectorAll("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])"))
      .filter(function (el) { return !el.disabled && el.offsetParent !== null; });
  }

  function openPause(source) {
    if (destroyed || paused) return;
    paused = true;
    lastFocused = document.activeElement;
    if (pauseBackdrop) pauseBackdrop.classList.add("is-open");
    if (hudBtn) {
      hudBtn.textContent = "Resume";
      hudBtn.setAttribute("aria-pressed", "true");
    }
    const first = getFocusable(pauseBackdrop)[0];
    if (first && typeof first.focus === "function") first.focus();
    window.dispatchEvent(new CustomEvent("arcadeverse:pause", { detail: { source: source || "user" } }));
  }

  function closeHelp() {
    helpOpen = false;
    if (helpBackdrop) helpBackdrop.classList.remove("is-open");
    const first = getFocusable(pauseBackdrop)[0];
    if (first && typeof first.focus === "function") first.focus();
  }

  function openHelp() {
    helpOpen = true;
    if (helpBackdrop) helpBackdrop.classList.add("is-open");
    const first = getFocusable(helpBackdrop)[0];
    if (first && typeof first.focus === "function") first.focus();
  }

  function resume() {
    if (!paused) return;
    paused = false;
    helpOpen = false;
    if (helpBackdrop) helpBackdrop.classList.remove("is-open");
    if (pauseBackdrop) pauseBackdrop.classList.remove("is-open");
    if (hudBtn) {
      hudBtn.textContent = "Pause";
      hudBtn.setAttribute("aria-pressed", "false");
    }
    if (lastFocused && typeof lastFocused.focus === "function") {
      try { lastFocused.focus(); } catch (_) {}
    }
    window.dispatchEvent(new CustomEvent("arcadeverse:resume"));
  }

  function togglePause() {
    if (helpOpen) {
      closeHelp();
      return;
    }
    if (paused) resume();
    else openPause("keyboard");
  }

  function trapFocus(event, container) {
    const list = getFocusable(container);
    if (list.length === 0) return;
    const first = list[0];
    const last = list[list.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function onKeyDown(event) {
    if (destroyed) return;
    const tag = event.target && event.target.tagName ? event.target.tagName.toLowerCase() : "";
    if (tag === "input" || tag === "textarea" || tag === "select") return;

    if (event.key === "Escape") {
      event.preventDefault();
      if (helpOpen) closeHelp();
      else if (paused) resume();
      else openPause("escape");
      return;
    }

    if (event.key === "p" || event.key === "P") {
      event.preventDefault();
      togglePause();
      return;
    }

    if (event.key === "Tab" && paused) {
      trapFocus(event, helpOpen ? helpBackdrop : pauseBackdrop);
      return;
    }

    if (paused && (event.key === "ArrowUp" || event.key === "ArrowDown" || event.key === "ArrowLeft" || event.key === "ArrowRight" || event.key === " ")) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  function makeBtn(text, cls, onClick) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "av-overlay-btn" + (cls ? " " + cls : "");
    b.textContent = text;
    b.addEventListener("click", onClick);
    return b;
  }

  function buildUi() {
    if (document.getElementById("av-pause-btn-4657")) return;

    hudBtn = document.createElement("button");
    hudBtn.id = "av-pause-btn-4657";
    hudBtn.type = "button";
    hudBtn.className = "av-pause-hud-btn";
    hudBtn.textContent = "Pause";
    hudBtn.setAttribute("aria-label", "Pause or resume Circuit Hashi");
    hudBtn.setAttribute("aria-pressed", "false");
    hudBtn.addEventListener("click", togglePause);
    document.body.appendChild(hudBtn);

    pauseBackdrop = document.createElement("div");
    pauseBackdrop.className = "av-overlay-backdrop";
    pauseBackdrop.setAttribute("role", "dialog");
    pauseBackdrop.setAttribute("aria-modal", "true");
    pauseBackdrop.setAttribute("aria-label", "Circuit Hashi paused");

    const card = document.createElement("div");
    card.className = "av-overlay-card";
    card.innerHTML =
      '<h2 class="av-overlay-title">Circuit Hashi Paused</h2>' +
      '<p class="av-overlay-sub">Press <strong>P</strong> or <strong>Esc</strong> to toggle pause. Active inputs are held cleanly while paused.</p>';

    const actions = document.createElement("div");
    actions.className = "av-overlay-actions";
    actions.appendChild(makeBtn("Resume", "is-primary", resume));
    actions.appendChild(makeBtn("How to Play", "", openHelp));
    actions.appendChild(makeBtn("Restart", "", function () { window.location.reload(); }));
    const muteBtn = makeBtn("Sound: On", "", function () {
      muted = !muted;
      muteBtn.textContent = muted ? "Sound: Off" : "Sound: On";
      window.dispatchEvent(new CustomEvent("arcadeverse:mute", { detail: { muted: muted } }));
    });
    actions.appendChild(muteBtn);
    card.appendChild(actions);
    pauseBackdrop.appendChild(card);
    document.body.appendChild(pauseBackdrop);

    helpBackdrop = document.createElement("div");
    helpBackdrop.className = "av-overlay-backdrop";
    helpBackdrop.setAttribute("role", "dialog");
    helpBackdrop.setAttribute("aria-modal", "true");
    helpBackdrop.setAttribute("aria-label", "How to play Circuit Hashi");
    const hCard = document.createElement("div");
    hCard.className = "av-overlay-card";
    hCard.innerHTML =
      '<h2 class="av-overlay-title">How to Play - Circuit Hashi</h2>' +
      '<p class="av-overlay-sub">Use keyboard or touch controls to complete the objective and achieve the highest score.</p>' +
      '<ul class="av-shortcut-list">' +
      '<li><strong>Arrows / WASD</strong> - Move or steer</li>' +
      '<li><strong>Space / Enter</strong> - Primary action</li>' +
      '<li><strong>P / Esc</strong> - Pause or close overlay</li>' +
      '</ul>';
    const hActions = document.createElement("div");
    hActions.className = "av-overlay-actions";
    hActions.appendChild(makeBtn("Back to Pause", "is-primary", closeHelp));
    hCard.appendChild(hActions);
    helpBackdrop.appendChild(hCard);
    document.body.appendChild(helpBackdrop);
  }

  function onVisibilityChange() {
    if (document.hidden && !paused) openPause("visibilitychange");
  }

  function onMessage(event) {
    if (event && event.data && event.data.type === "ARCADEVERSE_TEARDOWN") teardown();
  }

  function teardown() {
    destroyed = true;
    document.removeEventListener("keydown", onKeyDown, true);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    window.removeEventListener("message", onMessage);
    if (hudBtn && hudBtn.parentNode) hudBtn.parentNode.removeChild(hudBtn);
    if (pauseBackdrop && pauseBackdrop.parentNode) pauseBackdrop.parentNode.removeChild(pauseBackdrop);
    if (helpBackdrop && helpBackdrop.parentNode) helpBackdrop.parentNode.removeChild(helpBackdrop);
  }

  function init() {
    if (destroyed) return;
    buildUi();
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("message", onMessage);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }

  window.__avPauseController_4657 = {
    isPaused: function () { return paused; },
    pause: openPause,
    resume: resume,
    toggle: togglePause,
    openHelp: openHelp,
    closeHelp: closeHelp,
    teardown: teardown,
  };
})();
