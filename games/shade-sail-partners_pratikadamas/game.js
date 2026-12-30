(function () {
  'use strict';

  var canvas = document.getElementById('ssp-canvas');
  var ctx = canvas.getContext('2d');
  var scoreEl = document.getElementById('ssp-score');
  var levelEl = document.getElementById('ssp-level');
  var shadeEl = document.getElementById('ssp-shade');
  var pauseBtn = document.getElementById('ssp-pause-btn');
  var restartBtn = document.getElementById('ssp-restart-btn');
  var helpBtn = document.getElementById('ssp-help-btn');
  var closeHelpBtn = document.getElementById('ssp-close-help');
  var clearP1Btn = document.getElementById('ssp-clear-p1');
  var clearP2Btn = document.getElementById('ssp-clear-p2');
  var modalEl = document.getElementById('ssp-modal');

  var COLS = 8;
  var ROWS = 5;
  var PAD_X = 70;
  var PAD_Y = 55;
  var CELL_W = (canvas.width - PAD_X * 2) / (COLS - 1);
  var CELL_H = (canvas.height - PAD_Y * 2) / (ROWS - 1);

  var state = {
    score: 0,
    level: 1,
    paused: false,
    p1Cursor: { c: 1, r: 1 },
    p2Cursor: { c: 6, r: 3 },
    p1Anchors: [],
    p2Anchors: [],
    targetRect: { x: 220, y: 120, w: 320, h: 180 },
    coverage: 0
  };

  function gridToPx(c, r) {
    return {
      x: PAD_X + c * CELL_W,
      y: PAD_Y + r * CELL_H
    };
  }

  function generateTarget(level) {
    var w = Math.max(150, 320 - level * 18);
    var h = Math.max(110, 190 - level * 10);
    var x = 140 + ((level * 73) % Math.max(40, canvas.width - 280 - w));
    var y = 85 + ((level * 41) % Math.max(30, canvas.height - 170 - h));
    state.targetRect = { x: x, y: y, w: w, h: h };
  }

  function resetGame() {
    state.score = 0;
    state.level = 1;
    state.paused = false;
    state.p1Anchors = [];
    state.p2Anchors = [];
    state.p1Cursor = { c: 1, r: 1 };
    state.p2Cursor = { c: 6, r: 3 };
    generateTarget(1);
    pauseBtn.textContent = 'Pause';
    evaluateShade();
    draw();
  }

  function pointInPoly(px, py, poly) {
    var inside = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var xi = poly[i].x, yi = poly[i].y;
      var xj = poly[j].x, yj = poly[j].y;
      var intersect = ((yi > py) !== (yj > py)) &&
        (px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function sortPolygonCCW(pts) {
    var cx = pts.reduce(function (s, p) { return s + p.x; }, 0) / pts.length;
    var cy = pts.reduce(function (s, p) { return s + p.y; }, 0) / pts.length;
    return pts.slice().sort(function (a, b) {
      return Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx);
    });
  }

  function evaluateShade() {
    var all = state.p1Anchors.concat(state.p2Anchors).map(function (a) {
      return gridToPx(a.c, a.r);
    });
    if (all.length < 3) {
      state.coverage = 0;
      updateHud();
      return;
    }

    var poly = sortPolygonCCW(all);
    var tr = state.targetRect;
    var hits = 0;
    var total = 0;
    for (var gx = 0; gx < 16; gx++) {
      for (var gy = 0; gy < 10; gy++) {
        var sx = tr.x + ((gx + 0.5) / 16) * tr.w;
        var sy = tr.y + ((gy + 0.5) / 10) * tr.h;
        total++;
        if (pointInPoly(sx, sy, poly)) hits++;
      }
    }

    state.coverage = Math.round((hits / total) * 100);
    if (state.coverage >= 85) {
      state.score += 100 * state.level;
      state.level += 1;
      state.p1Anchors = [];
      state.p2Anchors = [];
      generateTarget(state.level);
      state.coverage = 0;
    }
    updateHud();
  }

  function updateHud() {
    scoreEl.textContent = String(state.score);
    levelEl.textContent = String(state.level);
    shadeEl.textContent = state.coverage + '%';
  }

  function toggleAnchor(list, cursor) {
    if (state.paused) return;
    var idx = list.findIndex(function (a) { return a.c === cursor.c && a.r === cursor.r; });
    if (idx >= 0) {
      list.splice(idx, 1);
    } else {
      if (list.length >= 2) list.shift();
      list.push({ c: cursor.c, r: cursor.r });
    }
    evaluateShade();
    draw();
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Target sunlit shape
    var tr = state.targetRect;
    ctx.fillStyle = 'rgba(250, 204, 21, 0.2)';
    ctx.fillRect(tr.x, tr.y, tr.w, tr.h);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.strokeRect(tr.x, tr.y, tr.w, tr.h);

    // Shade sail polygon
    var all = state.p1Anchors.concat(state.p2Anchors).map(function (a) {
      return gridToPx(a.c, a.r);
    });
    if (all.length >= 3) {
      var poly = sortPolygonCCW(all);
      ctx.beginPath();
      poly.forEach(function (p, i) {
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    // Anchor grid posts
    for (var c = 0; c < COLS; c++) {
      for (var r = 0; r < ROWS; r++) {
        var pt = gridToPx(c, r);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#475569';
        ctx.fill();
      }
    }

    // P1 & P2 anchors
    state.p1Anchors.forEach(function (a) {
      var pt = gridToPx(a.c, a.r);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 8, 0, Math.PI * 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
    });
    state.p2Anchors.forEach(function (a) {
      var pt = gridToPx(a.c, a.r);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 8, 0, Math.PI * 2);
      ctx.fillStyle = '#f472b6';
      ctx.fill();
    });

    // Cursors
    var c1 = gridToPx(state.p1Cursor.c, state.p1Cursor.r);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.strokeRect(c1.x - 12, c1.y - 12, 24, 24);

    var c2 = gridToPx(state.p2Cursor.c, state.p2Cursor.r);
    ctx.strokeStyle = '#f472b6';
    ctx.lineWidth = 2;
    ctx.strokeRect(c2.x - 12, c2.y - 12, 24, 24);

    if (state.paused) {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', canvas.width / 2, canvas.height / 2);
    }
  }

  window.addEventListener('keydown', function (e) {
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    if (state.paused) return;

    if (e.code === 'KeyW') state.p1Cursor.r = Math.max(0, state.p1Cursor.r - 1);
    else if (e.code === 'KeyS') state.p1Cursor.r = Math.min(ROWS - 1, state.p1Cursor.r + 1);
    else if (e.code === 'KeyA') state.p1Cursor.c = Math.max(0, state.p1Cursor.c - 1);
    else if (e.code === 'KeyD') state.p1Cursor.c = Math.min(COLS - 1, state.p1Cursor.c + 1);
    else if (e.code === 'Space') toggleAnchor(state.p1Anchors, state.p1Cursor);

    if (e.code === 'ArrowUp') state.p2Cursor.r = Math.max(0, state.p2Cursor.r - 1);
    else if (e.code === 'ArrowDown') state.p2Cursor.r = Math.min(ROWS - 1, state.p2Cursor.r + 1);
    else if (e.code === 'ArrowLeft') state.p2Cursor.c = Math.max(0, state.p2Cursor.c - 1);
    else if (e.code === 'ArrowRight') state.p2Cursor.c = Math.min(COLS - 1, state.p2Cursor.c + 1);
    else if (e.code === 'Enter') toggleAnchor(state.p2Anchors, state.p2Cursor);

    draw();
  });

  clearP1Btn.addEventListener('click', function () {
    state.p1Anchors = [];
    evaluateShade();
    draw();
  });
  clearP2Btn.addEventListener('click', function () {
    state.p2Anchors = [];
    evaluateShade();
    draw();
  });

  pauseBtn.addEventListener('click', function () {
    state.paused = !state.paused;
    pauseBtn.textContent = state.paused ? 'Resume' : 'Pause';
    draw();
  });

  restartBtn.addEventListener('click', resetGame);
  helpBtn.addEventListener('click', function () {
    state.paused = true;
    modalEl.hidden = false;
    draw();
  });
  closeHelpBtn.addEventListener('click', function () {
    modalEl.hidden = true;
    state.paused = false;
    pauseBtn.textContent = 'Pause';
    draw();
  });

  resetGame();
})();
