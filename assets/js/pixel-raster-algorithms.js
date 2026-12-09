/**
 * Pixel Raster Algorithms Lab
 * Integer Bresenham line, integer midpoint circle and Xiaolin Wu fractional
 * coverage line, drawn on a zoomed pixel grid with a step-by-step log of the
 * decision variable D.
 * Pure Vanilla JS, 2D Canvas, no dependencies.
 */
(function(root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PixelRasterAlgorithms = factory();
  }
}(typeof self !== 'undefined' ? self : this, function() {
  'use strict';

  const GRID_COLS = 41;
  const GRID_ROWS = 25;
  const MAX_RADIUS = 11;

  function requireIntegers(name, values) {
    for (const value of values) {
      if (!Number.isInteger(value)) throw new TypeError(name + ': coordinates must be integers');
    }
  }

  /**
   * Bresenham line using integer arithmetic only. Every octant is folded into
   * the first one (major axis x, both deltas positive) so reflections of a line
   * always give reflections of the pixel set. A tie (D === 0) keeps the minor
   * coordinate, which is what makes that reflection exact.
   * Returns { pixels, steps } where each step records the decision variable D
   * that was tested before the pixel was chosen.
   */
  function bresenhamLine(x0, y0, x1, y1) {
    requireIntegers('bresenhamLine', [x0, y0, x1, y1]);
    const stepX = x1 < x0 ? -1 : 1;
    const stepY = y1 < y0 ? -1 : 1;
    let major = Math.abs(x1 - x0);
    let minor = Math.abs(y1 - y0);
    const steep = minor > major;
    if (steep) { const swap = major; major = minor; minor = swap; }

    const pixels = [];
    const steps = [];
    let D = 2 * minor - major;
    let along = 0;
    let across = 0;
    for (let i = 0; i <= major; i += 1) {
      const x = steep ? x0 + across * stepX : x0 + along * stepX;
      const y = steep ? y0 + along * stepY : y0 + across * stepY;
      const moveMinor = i < major && D > 0;
      pixels.push({ x, y });
      steps.push({ index: i, x, y, D, move: i === major ? 'end' : (moveMinor ? 'diagonal' : 'straight') });
      if (moveMinor) { across += 1; D -= 2 * major; }
      D += 2 * minor;
      along += 1;
    }
    return { pixels, steps };
  }

  /**
   * Midpoint circle with the integer decision variable D = 1 - r. One octant is
   * walked and each point is mirrored into the other seven.
   */
  function midpointCircle(cx, cy, r) {
    requireIntegers('midpointCircle', [cx, cy, r]);
    if (r < 0) throw new RangeError('midpointCircle: radius must not be negative');
    const seen = new Set();
    const pixels = [];
    const steps = [];
    const plot = (x, y) => {
      const key = x + ',' + y;
      if (!seen.has(key)) { seen.add(key); pixels.push({ x, y }); }
    };
    let x = 0;
    let y = r;
    let D = 1 - r;
    while (x <= y) {
      for (const [dx, dy] of [[x, y], [y, x], [-x, y], [-y, x], [x, -y], [y, -x], [-x, -y], [-y, -x]]) {
        plot(cx + dx, cy + dy);
      }
      const dropY = D >= 0;
      steps.push({ index: steps.length, x: cx + x, y: cy + y, D, move: dropY ? 'diagonal' : 'straight' });
      if (dropY) { D += 2 * (x - y) + 5; y -= 1; } else { D += 2 * x + 3; }
      x += 1;
    }
    return { pixels, steps };
  }

  /**
   * Xiaolin Wu line. For each step along the major axis the exact line height is
   * split between the two pixels it straddles. The fractional part comes from an
   * integer numerator over the major delta, so coverage is exact and the two
   * pixels in a column always sum to 1.
   * Returns { pixels, steps } with pixels carrying { x, y, c } coverage in 0..1.
   */
  function wuLine(x0, y0, x1, y1) {
    requireIntegers('wuLine', [x0, y0, x1, y1]);
    const steep = Math.abs(y1 - y0) > Math.abs(x1 - x0);
    let ax = steep ? y0 : x0;
    let ay = steep ? x0 : y0;
    let bx = steep ? y1 : x1;
    let by = steep ? x1 : y1;
    if (ax > bx) { [ax, bx] = [bx, ax]; [ay, by] = [by, ay]; }

    const run = bx - ax;
    const rise = by - ay;
    const pixels = [];
    const steps = [];
    const put = (major, minor, c) => {
      if (c <= 0) return;
      pixels.push(steep ? { x: minor, y: major, c } : { x: major, y: minor, c });
    };
    for (let i = 0; i <= run; i += 1) {
      const numerator = run === 0 ? 0 : rise * i;
      const whole = run === 0 ? 0 : Math.floor(numerator / run);
      const fraction = run === 0 ? 0 : (numerator - whole * run) / run;
      const major = ax + i;
      const lower = ay + whole;
      put(major, lower, 1 - fraction);
      put(major, lower + 1, fraction);
      steps.push({
        index: i,
        x: steep ? lower : major,
        y: steep ? major : lower,
        D: fraction,
        coverage: [1 - fraction, fraction],
        move: fraction === 0 ? 'on grid' : 'split'
      });
    }
    return { pixels, steps };
  }

  /** Clamp a user supplied number into [min, max] and round it to an integer. */
  function clampInt(value, min, max) {
    const number = Math.round(Number(value));
    if (!Number.isFinite(number)) return min;
    return Math.max(min, Math.min(max, number));
  }

  function computeRaster(mode, p) {
    const a = { x: clampInt(p.x0, -20, 20), y: clampInt(p.y0, -12, 12) };
    const b = { x: clampInt(p.x1, -20, 20), y: clampInt(p.y1, -12, 12) };
    if (mode === 'circle') {
      const r = clampInt(p.r, 0, MAX_RADIUS);
      return { mode, circle: midpointCircle(a.x, a.y, r), a, b, r };
    }
    if (mode === 'wu') return { mode, wu: wuLine(a.x, a.y, b.x, b.y), a, b };
    const line = bresenhamLine(a.x, a.y, b.x, b.y);
    if (mode === 'compare') return { mode, line, wu: wuLine(a.x, a.y, b.x, b.y), a, b };
    return { mode: 'bresenham', line, a, b };
  }

  function logFor(raster) {
    if (raster.mode === 'circle') return raster.circle.steps;
    if (raster.mode === 'wu') return raster.wu.steps;
    return raster.line.steps;
  }

  function drawGrid(canvas, raster, upto) {
    const cell = Math.max(8, Math.floor(canvas.width / GRID_COLS));
    const ctx = canvas.getContext('2d');
    const originX = Math.floor(GRID_COLS / 2);
    const originY = Math.floor(GRID_ROWS / 2);
    const px = (x) => (x + originX) * cell;
    const py = (y) => (originY - y) * cell;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#080c14';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    for (let c = 0; c <= GRID_COLS; c += 1) { ctx.beginPath(); ctx.moveTo(c * cell + 0.5, 0); ctx.lineTo(c * cell + 0.5, GRID_ROWS * cell); ctx.stroke(); }
    for (let r = 0; r <= GRID_ROWS; r += 1) { ctx.beginPath(); ctx.moveTo(0, r * cell + 0.5); ctx.lineTo(GRID_COLS * cell, r * cell + 0.5); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.5)';
    ctx.beginPath(); ctx.moveTo(px(0) + 0.5, 0); ctx.lineTo(px(0) + 0.5, GRID_ROWS * cell); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, py(0) + 0.5); ctx.lineTo(GRID_COLS * cell, py(0) + 0.5); ctx.stroke();

    const fill = (x, y, color, alpha) => {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.fillRect(px(x) + 1, py(y) + 1, cell - 1, cell - 1);
      ctx.globalAlpha = 1;
    };
    if (raster.mode === 'circle') {
      raster.circle.pixels.forEach((p) => fill(p.x, p.y, '#3b82f6', 0.85));
    } else if (raster.mode === 'wu' || raster.mode === 'compare') {
      raster.wu.pixels.forEach((p) => fill(p.x, p.y, '#f59e0b', p.c));
    }
    if (raster.line) {
      raster.line.pixels.forEach((p) => {
        if (raster.mode === 'compare') {
          ctx.strokeStyle = '#3b82f6';
          ctx.lineWidth = 2;
          ctx.strokeRect(px(p.x) + 2, py(p.y) + 2, cell - 3, cell - 3);
        } else {
          fill(p.x, p.y, '#3b82f6', 0.85);
        }
      });
    }
    // Highlight the pixel of the current decision step.
    const current = logFor(raster)[upto];
    if (current) {
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 3;
      ctx.strokeRect(px(current.x) + 1, py(current.y) + 1, cell - 1, cell - 1);
    }
    if (raster.mode !== 'circle') {
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.7)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(px(raster.a.x) + cell / 2, py(raster.a.y) + cell / 2);
      ctx.lineTo(px(raster.b.x) + cell / 2, py(raster.b.y) + cell / 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function formatD(step) {
    return Number.isInteger(step.D) ? String(step.D) : step.D.toFixed(3);
  }

  function createLab(container) {
    const host = typeof container === 'string' ? document.querySelector(container) : container;
    if (!host) throw new Error('PixelRasterAlgorithms: container not found');
    host.innerHTML = [
      '<section class="pra-lab">',
      '<h2 class="pra-title">Pixel Raster Lab</h2>',
      '<div class="pra-controls">',
      '<label class="pra-field">Algorithm<select class="pra-mode">',
      '<option value="bresenham">Bresenham line</option>',
      '<option value="circle">Midpoint circle</option>',
      '<option value="wu">Xiaolin Wu line</option>',
      '<option value="compare">Compare Bresenham and Wu</option></select></label>',
      '<label class="pra-field">x0<input class="pra-x0" type="number" min="-20" max="20" value="-14"></label>',
      '<label class="pra-field">y0<input class="pra-y0" type="number" min="-12" max="12" value="-6"></label>',
      '<label class="pra-field pra-end">x1<input class="pra-x1" type="number" min="-20" max="20" value="15"></label>',
      '<label class="pra-field pra-end">y1<input class="pra-y1" type="number" min="-12" max="12" value="8"></label>',
      '<label class="pra-field pra-radius">Radius<input class="pra-r" type="number" min="0" max="' + MAX_RADIUS + '" value="9"></label>',
      '</div>',
      '<div class="pra-toolbar">',
      '<button type="button" data-act="reset">Reset</button>',
      '<button type="button" data-act="step">Step</button>',
      '<button type="button" data-act="play">Play</button>',
      '<button type="button" data-act="finish">Run to end</button>',
      '</div>',
      '<p class="pra-telemetry" role="status"></p>',
      '<canvas class="pra-canvas" width="984" height="600" role="img" aria-label="Zoomed pixel grid"></canvas>',
      '<table class="pra-log"><thead><tr><th>Step</th><th>x</th><th>y</th><th>D</th><th>Move</th></tr></thead><tbody></tbody></table>',
      '</section>'
    ].join('');

    const pick = (selector) => host.querySelector(selector);
    let raster;
    let position = 0;
    let timer = null;

    const stop = () => {
      if (timer !== null) clearInterval(timer);
      timer = null;
      pick('[data-act="play"]').textContent = 'Play';
    };

    function render() {
      const log = logFor(raster);
      drawGrid(pick('.pra-canvas'), raster, position);
      const body = pick('.pra-log tbody');
      body.innerHTML = '';
      log.slice(0, position + 1).forEach((step) => {
        const row = body.insertRow();
        for (const value of [step.index, step.x, step.y, formatD(step), step.move]) {
          row.insertCell().textContent = value;
        }
      });
      const step = log[position];
      pick('.pra-telemetry').textContent = step
        ? 'Step ' + (position + 1) + ' of ' + log.length + ': pixel (' + step.x + ', ' + step.y + '), D = ' + formatD(step) + ', ' + step.move + '.'
        : 'Nothing to draw.';
    }

    function rebuild() {
      stop();
      const mode = pick('.pra-mode').value;
      const value = (name) => pick('.pra-' + name).value;
      raster = computeRaster(mode, { x0: value('x0'), y0: value('y0'), x1: value('x1'), y1: value('y1'), r: value('r') });
      host.classList.toggle('pra-circle-mode', mode === 'circle');
      position = 0;
      render();
    }

    const last = () => logFor(raster).length - 1;
    const actions = {
      reset: rebuild,
      step: () => { stop(); position = Math.min(last(), position + 1); render(); },
      finish: () => { stop(); position = last(); render(); },
      play: () => {
        if (timer !== null) { stop(); return; }
        if (position >= last()) position = 0;
        pick('[data-act="play"]').textContent = 'Pause';
        timer = setInterval(() => {
          if (position >= last()) { stop(); return; }
          position += 1;
          render();
        }, 250);
      }
    };
    const onClick = (event) => {
      const button = event.target.closest('[data-act]');
      if (button) actions[button.dataset.act]();
    };
    host.addEventListener('click', onClick);
    host.addEventListener('change', rebuild);
    rebuild();

    return {
      destroy() {
        stop();
        host.removeEventListener('click', onClick);
        host.removeEventListener('change', rebuild);
        host.innerHTML = '';
      }
    };
  }

  return { bresenhamLine, midpointCircle, wuLine, computeRaster, clampInt, createLab };
}));
