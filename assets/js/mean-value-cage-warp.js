(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeMeanValueCageWarp = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function computeMeanValueWeights(px, py, cage) {
    var n = cage ? cage.length : 0;
    if (n < 3) return [];
    var weights = new Float64Array(n);
    var eps = 1e-9;

    var dx = new Float64Array(n);
    var dy = new Float64Array(n);
    var r = new Float64Array(n);

    for (var i = 0; i < n; i++) {
      dx[i] = cage[i].x - px;
      dy[i] = cage[i].y - py;
      r[i] = Math.hypot(dx[i], dy[i]);
      if (r[i] < eps) {
        weights[i] = 1;
        return Array.from(weights);
      }
    }

    // Check boundary edge collinearity
    for (var e = 0; e < n; e++) {
      var next = (e + 1) % n;
      var dot = dx[e] * dx[next] + dy[e] * dy[next];
      var cross = dx[e] * dy[next] - dy[e] * dx[next];
      if (Math.abs(cross) < eps * r[e] * r[next] && dot < 0) {
        var total = r[e] + r[next];
        weights[e] = r[next] / total;
        weights[next] = r[e] / total;
        return Array.from(weights);
      }
    }

    var tanHalf = new Float64Array(n);
    for (var j = 0; j < n; j++) {
      var jNext = (j + 1) % n;
      var dDot = dx[j] * dx[jNext] + dy[j] * dy[jNext];
      var dCross = dx[j] * dy[jNext] - dy[j] * dx[jNext];
      var denom = r[j] * r[jNext] + dDot;
      if (Math.abs(denom) < 1e-14) {
        tanHalf[j] = 0;
      } else {
        tanHalf[j] = dCross / denom;
      }
    }

    var wSum = 0;
    for (var k = 0; k < n; k++) {
      var prev = (k - 1 + n) % n;
      var w = (tanHalf[prev] + tanHalf[k]) / r[k];
      weights[k] = w;
      wSum += w;
    }

    if (Math.abs(wSum) < 1e-14) {
      var fallback = 1 / n;
      for (var f = 0; f < n; f++) weights[f] = fallback;
      return Array.from(weights);
    }

    for (var m = 0; m < n; m++) {
      weights[m] /= wSum;
    }

    return Array.from(weights);
  }

  function deformPoint(weights, deformedCage) {
    var x = 0;
    var y = 0;
    for (var i = 0; i < weights.length; i++) {
      x += weights[i] * deformedCage[i].x;
      y += weights[i] * deformedCage[i].y;
    }
    return { x: x, y: y };
  }

  function createDefaultCage() {
    return [
      { x: 140, y: 70 },
      { x: 320, y: 120 },
      { x: 500, y: 70 },
      { x: 540, y: 210 },
      { x: 480, y: 350 },
      { x: 320, y: 300 },
      { x: 160, y: 350 },
      { x: 100, y: 210 }
    ];
  }

  function createMeshGrid(restCage, cols, rows) {
    var c = cols || 14;
    var r = rows || 10;
    var pts = [];
    for (var iy = 0; iy <= r; iy++) {
      for (var ix = 0; ix <= c; ix++) {
        var px = 160 + (ix / c) * 320;
        var py = 125 + (iy / r) * 170;
        pts.push({
          ix: ix,
          iy: iy,
          weights: computeMeanValueWeights(px, py, restCage)
        });
      }
    }
    return { cols: c, rows: r, points: pts };
  }

  var modalEl = null;

  function drawScene(canvas, grid, cage, activeIdx) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    ctx.fillStyle = '#0b1120';
    ctx.fillRect(0, 0, w, h);

    var cols = grid.cols;
    var rows = grid.rows;
    var deformed = grid.points.map(function (pt) {
      return deformPoint(pt.weights, cage);
    });

    // Draw checkered quad mesh
    for (var iy = 0; iy < rows; iy++) {
      for (var ix = 0; ix < cols; ix++) {
        var i00 = iy * (cols + 1) + ix;
        var i10 = i00 + 1;
        var i01 = i00 + (cols + 1);
        var i11 = i01 + 1;

        var p00 = deformed[i00];
        var p10 = deformed[i10];
        var p01 = deformed[i01];
        var p11 = deformed[i11];

        var even = (ix + iy) % 2 === 0;
        ctx.fillStyle = even ? 'rgba(56, 189, 248, 0.42)' : 'rgba(14, 165, 233, 0.16)';
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.45)';
        ctx.lineWidth = 1;

        ctx.beginPath();
        ctx.moveTo(p00.x, p00.y);
        ctx.lineTo(p10.x, p10.y);
        ctx.lineTo(p11.x, p11.y);
        ctx.lineTo(p01.x, p01.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // Draw control cage polygon
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (var k = 0; k < cage.length; k++) {
      if (k === 0) ctx.moveTo(cage[k].x, cage[k].y);
      else ctx.lineTo(cage[k].x, cage[k].y);
    }
    ctx.closePath();
    ctx.stroke();

    // Draw handles
    for (var m = 0; m < cage.length; m++) {
      ctx.fillStyle = m === activeIdx ? '#fef08a' : '#f59e0b';
      ctx.beginPath();
      ctx.arc(cage[m].x, cage[m].y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  function openModal() {
    if (typeof document === 'undefined') return;
    if (modalEl) {
      modalEl.classList.add('is-open');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.className = 'mvc-modal is-open';
    modalEl.innerHTML =
      '<div class="mvc-dialog" role="dialog" aria-modal="true" aria-label="Mean-Value Coordinates Cage Warper">' +
      '  <div class="mvc-header">' +
      '    <h2>Mean-Value Coordinates (MVC) 2D Cage Warper</h2>' +
      '    <button type="button" class="mvc-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="mvc-toolbar">' +
      '    <span>Drag amber cage handles to warp the interior quad mesh</span>' +
      '    <button type="button" id="mvc-reset">Reset Cage</button>' +
      '  </div>' +
      '  <canvas id="mvc-canvas" width="640" height="420"></canvas>' +
      '</div>';

    document.body.appendChild(modalEl);

    var canvas = modalEl.querySelector('#mvc-canvas');
    var restCage = createDefaultCage();
    var cage = createDefaultCage();
    var grid = createMeshGrid(restCage, 14, 10);
    var activeIdx = -1;

    function getPointerPos(evt) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: ((evt.clientX - rect.left) / rect.width) * canvas.width,
        y: ((evt.clientY - rect.top) / rect.height) * canvas.height
      };
    }

    canvas.addEventListener('pointerdown', function (evt) {
      var pos = getPointerPos(evt);
      for (var i = 0; i < cage.length; i++) {
        if (Math.hypot(cage[i].x - pos.x, cage[i].y - pos.y) <= 14) {
          activeIdx = i;
          canvas.setPointerCapture(evt.pointerId);
          drawScene(canvas, grid, cage, activeIdx);
          break;
        }
      }
    });

    canvas.addEventListener('pointermove', function (evt) {
      if (activeIdx < 0) return;
      var pos = getPointerPos(evt);
      cage[activeIdx].x = Math.max(16, Math.min(canvas.width - 16, pos.x));
      cage[activeIdx].y = Math.max(16, Math.min(canvas.height - 16, pos.y));
      drawScene(canvas, grid, cage, activeIdx);
    });

    canvas.addEventListener('pointerup', function () {
      activeIdx = -1;
      drawScene(canvas, grid, cage, activeIdx);
    });

    modalEl.querySelector('#mvc-reset').addEventListener('click', function () {
      cage = createDefaultCage();
      drawScene(canvas, grid, cage, -1);
    });

    modalEl.querySelector('.mvc-close').addEventListener('click', closeModal);
    drawScene(canvas, grid, cage, -1);
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    computeMeanValueWeights: computeMeanValueWeights,
    deformPoint: deformPoint,
    createDefaultCage: createDefaultCage,
    createMeshGrid: createMeshGrid,
    openModal: openModal,
    closeModal: closeModal
  };
});
