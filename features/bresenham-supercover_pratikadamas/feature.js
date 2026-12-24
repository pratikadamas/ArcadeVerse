(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeBresenhamSupercover = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function validateIntCoord(val, name) {
    if (typeof val !== 'number' || !Number.isInteger(val) || !Number.isFinite(val)) {
      throw new Error(name + ' must be a finite integer.');
    }
  }

  function validateEndpoints(x0, y0, x1, y1) {
    validateIntCoord(x0, 'x0');
    validateIntCoord(y0, 'y0');
    validateIntCoord(x1, 'x1');
    validateIntCoord(y1, 'y1');
  }

  /**
   * Classical 8-connected Bresenham integer line algorithm.
   */
  function bresenham8(x0, y0, x1, y1) {
    validateEndpoints(x0, y0, x1, y1);
    var cells = [];
    var dx = Math.abs(x1 - x0);
    var dy = Math.abs(y1 - y0);
    var sx = x0 < x1 ? 1 : -1;
    var sy = y0 < y1 ? 1 : -1;
    var err = dx - dy;

    var x = x0;
    var y = y0;
    while (true) {
      cells.push({ x: x, y: y });
      if (x === x1 && y === y1) break;
      var e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        x += sx;
      }
      if (e2 < dx) {
        err += dx;
        y += sy;
      }
    }
    return cells;
  }

  /**
   * 4-connected grid line traversal (cardinal steps only).
   */
  function step4Connected(x0, y0, x1, y1) {
    validateEndpoints(x0, y0, x1, y1);
    var cells = [{ x: x0, y: y0 }];
    var dx = Math.abs(x1 - x0);
    var dy = Math.abs(y1 - y0);
    var sx = x0 < x1 ? 1 : -1;
    var sy = y0 < y1 ? 1 : -1;

    var x = x0;
    var y = y0;
    var ix = 0;
    var iy = 0;

    while (ix < dx || iy < dy) {
      var decision = (1 + 2 * ix) * dy - (1 + 2 * iy) * dx;
      if (decision <= 0) {
        x += sx;
        ix++;
      } else {
        y += sy;
        iy++;
      }
      cells.push({ x: x, y: y });
    }
    return cells;
  }

  /**
   * Amanatides-Woo / Supercover conservative grid traversal.
   * Visits every grid cell touched by the line segment between cell centers.
   */
  function supercoverLine(x0, y0, x1, y1) {
    validateEndpoints(x0, y0, x1, y1);
    var cells = [{ x: x0, y: y0 }];
    var dx = Math.abs(x1 - x0);
    var dy = Math.abs(y1 - y0);
    var sx = x0 < x1 ? 1 : -1;
    var sy = y0 < y1 ? 1 : -1;

    var x = x0;
    var y = y0;
    var ix = 0;
    var iy = 0;

    while (ix < dx || iy < dy) {
      var decision = (1 + 2 * ix) * dy - (1 + 2 * iy) * dx;
      if (decision === 0) {
        // Exact corner crossing: include both cardinal neighbors before diagonal step
        cells.push({ x: x + sx, y: y });
        cells.push({ x: x, y: y + sy });
        x += sx;
        y += sy;
        ix++;
        iy++;
      } else if (decision < 0) {
        x += sx;
        ix++;
      } else {
        y += sy;
        iy++;
      }
      cells.push({ x: x, y: y });
    }
    return cells;
  }

  /**
   * Verifies that every cell touched by dense sampling along the segment is included.
   */
  function verifySupercoverInclusion(x0, y0, x1, y1, cells) {
    var set = new Set(cells.map(function (c) { return c.x + ',' + c.y; }));
    var steps = Math.max(200, (Math.abs(x1 - x0) + Math.abs(y1 - y0)) * 20);
    var missing = [];
    for (var i = 0; i <= steps; i++) {
      var t = i / steps;
      var fx = x0 + 0.5 + (x1 - x0) * t;
      var fy = y0 + 0.5 + (y1 - y0) * t;
      var cx = Math.floor(fx);
      var cy = Math.floor(fy);
      var key = cx + ',' + cy;
      if (!set.has(key)) {
        missing.push({ x: cx, y: cy });
      }
    }
    return {
      valid: missing.length === 0,
      missing: missing
    };
  }

  function mount(container, options) {
    if (typeof document === 'undefined' || !container) {
      return null;
    }

    var opts = options || {};
    var gridCols = opts.cols || 22;
    var gridRows = opts.rows || 16;
    var cellSize = 24;
    var start = { x: 2, y: 12 };
    var end = { x: 18, y: 3 };
    var mode = 'supercover';
    var dragging = null;

    container.innerHTML = '';
    var rootEl = document.createElement('div');
    rootEl.className = 'bsl-root';
    rootEl.innerHTML =
      '<div class="bsl-header">' +
      '  <div class="bsl-title">Bresenham vs. Supercover Grid Traversal</div>' +
      '  <label class="bsl-label">Algorithm ' +
      '    <select class="bsl-select" data-role="mode">' +
      '      <option value="supercover">Supercover (Conservative)</option>' +
      '      <option value="bresenham8">Bresenham (8-Connected)</option>' +
      '      <option value="step4">4-Connected Step</option>' +
      '    </select>' +
      '  </label>' +
      '</div>' +
      '<canvas class="bsl-canvas"></canvas>' +
      '<div class="bsl-stats"></div>';

    container.appendChild(rootEl);

    var canvas = rootEl.querySelector('.bsl-canvas');
    canvas.width = gridCols * cellSize;
    canvas.height = gridRows * cellSize;
    var ctx = canvas.getContext('2d');
    var modeSelect = rootEl.querySelector('[data-role="mode"]');
    var statsEl = rootEl.querySelector('.bsl-stats');

    function render() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      var cells = mode === 'bresenham8'
        ? bresenham8(start.x, start.y, end.x, end.y)
        : mode === 'step4'
          ? step4Connected(start.x, start.y, end.x, end.y)
          : supercoverLine(start.x, start.y, end.x, end.y);

      for (var i = 0; i < cells.length; i++) {
        var c = cells[i];
        ctx.fillStyle = mode === 'supercover'
          ? 'rgba(59, 130, 246, 0.45)'
          : mode === 'bresenham8'
            ? 'rgba(16, 185, 129, 0.45)'
            : 'rgba(245, 158, 11, 0.45)';
        ctx.fillRect(c.x * cellSize + 1, c.y * cellSize + 1, cellSize - 2, cellSize - 2);
      }

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 1;
      for (var x = 0; x <= gridCols; x++) {
        ctx.beginPath();
        ctx.moveTo(x * cellSize, 0);
        ctx.lineTo(x * cellSize, canvas.height);
        ctx.stroke();
      }
      for (var y = 0; y <= gridRows; y++) {
        ctx.beginPath();
        ctx.moveTo(0, y * cellSize);
        ctx.lineTo(canvas.width, y * cellSize);
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.moveTo((start.x + 0.5) * cellSize, (start.y + 0.5) * cellSize);
      ctx.lineTo((end.x + 0.5) * cellSize, (end.y + 0.5) * cellSize);
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc((start.x + 0.5) * cellSize, (start.y + 0.5) * cellSize, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc((end.x + 0.5) * cellSize, (end.y + 0.5) * cellSize, 6, 0, Math.PI * 2);
      ctx.fill();

      statsEl.textContent =
        'Start: (' + start.x + ', ' + start.y + ') | End: (' + end.x + ', ' + end.y + ') | Cells: ' + cells.length;
    }

    function getCell(evt) {
      var rect = canvas.getBoundingClientRect();
      var cx = Math.floor(((evt.clientX - rect.left) * (canvas.width / rect.width)) / cellSize);
      var cy = Math.floor(((evt.clientY - rect.top) * (canvas.height / rect.height)) / cellSize);
      return {
        x: Math.max(0, Math.min(gridCols - 1, cx)),
        y: Math.max(0, Math.min(gridRows - 1, cy))
      };
    }

    canvas.addEventListener('pointerdown', function (evt) {
      var cell = getCell(evt);
      if (cell.x === start.x && cell.y === start.y) {
        dragging = 'start';
      } else if (cell.x === end.x && cell.y === end.y) {
        dragging = 'end';
      } else {
        end = cell;
        dragging = 'end';
        render();
      }
    });

    canvas.addEventListener('pointermove', function (evt) {
      if (!dragging) return;
      var cell = getCell(evt);
      if (dragging === 'start') start = cell;
      else end = cell;
      render();
    });

    window.addEventListener('pointerup', function () {
      dragging = null;
    });

    modeSelect.addEventListener('change', function () {
      mode = modeSelect.value;
      render();
    });

    render();

    return {
      render: render,
      destroy: function () {
        container.innerHTML = '';
      }
    };
  }

  return {
    bresenham8: bresenham8,
    step4Connected: step4Connected,
    supercoverLine: supercoverLine,
    verifySupercoverInclusion: verifySupercoverInclusion,
    mount: mount
  };
}));
