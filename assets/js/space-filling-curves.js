/**
 * assets/js/space-filling-curves.js
 * Space-Filling Fractal Curves Generator (Hilbert, Peano, Moore, Gosper)
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SpaceFillingCurves = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // 1. Hilbert Curve: Exact integer d2xy bit algorithm
  function generateHilbert(order) {
    const n = Math.max(1, Math.min(6, order));
    const totalPoints = 1 << (2 * n); // 4^n
    const points = [];
    const side = 1 << n;

    for (let d = 0; d < totalPoints; d++) {
      let t = d;
      let x = 0;
      let y = 0;
      for (let s = 1; s < side; s <<= 1) {
        const rx = 1 & (t / 2);
        const ry = 1 & (t ^ rx);
        // rotate
        if (ry === 0) {
          if (rx === 1) {
            x = s - 1 - x;
            y = s - 1 - y;
          }
          // Swap x and y
          const temp = x;
          x = y;
          y = temp;
        }
        x += s * rx;
        y += s * ry;
        t = Math.floor(t / 4);
      }
      points.push({ x, y });
    }
    return points;
  }

  // 2. Peano Curve: 3x3 base tile recursive generator (9^n points)
  function generatePeano(order) {
    const n = Math.max(1, Math.min(4, order)); // safe cap 4 (9^4 = 6561)
    let points = [{ x: 0, y: 0 }];

    function peanoRec(x, y, size, dirX, dirY, level) {
      if (level === 0) {
        return [{ x, y }];
      }
      const s = size / 3;
      const res = [];
      const steps = [
        [0, 0], [0, 1], [0, 2],
        [1, 2], [1, 1], [1, 0],
        [2, 0], [2, 1], [2, 2]
      ];

      for (let i = 0; i < steps.length; i++) {
        const sx = dirX > 0 ? steps[i][0] : 2 - steps[i][0];
        const sy = (dirY > 0 ? steps[i][1] : 2 - steps[i][1]);
        const subPts = peanoRec(
          x + sx * s,
          y + sy * s,
          s,
          (i === 3 || i === 4 || i === 5) ? -dirX : dirX,
          (i % 2 === 1) ? -dirY : dirY,
          level - 1
        );
        for (let j = 0; j < subPts.length; j++) {
          res.push(subPts[j]);
        }
      }
      return res;
    }

    // Direct iteration index generator for clean unit-grid points
    const total = Math.pow(9, n);
    const result = [];
    const base = Math.pow(3, n);

    for (let i = 0; i < total; i++) {
      let t = i;
      let x = 0;
      let y = 0;
      let scale = 1;
      for (let s = 0; s < n; s++) {
        const d = t % 9;
        t = Math.floor(t / 9);
        const col = Math.floor(d / 3);
        let row = d % 3;
        if (col % 2 === 1) {
          row = 2 - row;
        }
        x += col * scale;
        y += row * scale;
        scale *= 3;
      }
      result.push({ x, y });
    }
    return result;
  }

  // 3. Moore Curve: Closed loop space-filling variant of Hilbert
  function generateMoore(order) {
    const n = Math.max(1, Math.min(5, order));
    // Combine 4 rotated Hilbert curves
    const subH = generateHilbert(n);
    const side = 1 << n;
    const points = [];

    // Quadrant 0: Bottom-left
    for (let i = 0; i < subH.length; i++) {
      points.push({ x: subH[i].y, y: subH[i].x });
    }
    // Quadrant 1: Top-left
    for (let i = 0; i < subH.length; i++) {
      points.push({ x: subH[i].x, y: side + subH[i].y });
    }
    // Quadrant 2: Top-right
    for (let i = 0; i < subH.length; i++) {
      points.push({ x: side + subH[i].x, y: side + subH[i].y });
    }
    // Quadrant 3: Bottom-right
    for (let i = 0; i < subH.length; i++) {
      points.push({ x: 2 * side - 1 - subH[i].y, y: subH[i].x });
    }
    return points;
  }

  // 4. Gosper Curve (Flowsnake): Hexagonal space-filling curve via L-System
  function generateGosper(order) {
    const n = Math.max(1, Math.min(4, order)); // safe cap
    // L-system rules:
    // A -> A-B--B+A++AA+B-
    // B -> +A-BB--B-A++A+B
    let str = 'A';
    for (let iter = 0; iter < n; iter++) {
      let next = '';
      for (let i = 0; i < str.length; i++) {
        const c = str[i];
        if (c === 'A') next += 'A-B--B+A++AA+B-';
        else if (c === 'B') next += '+A-BB--B-A++A+B';
        else next += c;
      }
      str = next;
    }

    // Turtle graphics translation (60 degree angles)
    let curX = 0;
    let curY = 0;
    let angle = 0;
    const step = 10;
    const points = [{ x: curX, y: curY }];

    for (let i = 0; i < str.length; i++) {
      const c = str[i];
      if (c === 'A' || c === 'B') {
        curX += step * Math.cos(angle);
        curY += step * Math.sin(angle);
        points.push({ x: curX, y: curY });
      } else if (c === '+') {
        angle += Math.PI / 3; // +60 deg
      } else if (c === '-') {
        angle -= Math.PI / 3; // -60 deg
      }
    }
    return points;
  }

  // Normalize points to fit inside bounding box [padding, size - padding]
  function normalizePoints(points, targetWidth, targetHeight, padding = 40) {
    if (!points || points.length === 0) return [];
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;

    for (let i = 0; i < points.length; i++) {
      if (points[i].x < minX) minX = points[i].x;
      if (points[i].x > maxX) maxX = points[i].x;
      if (points[i].y < minY) minY = points[i].y;
      if (points[i].y > maxY) maxY = points[i].y;
    }

    const rangeX = maxX - minX || 1;
    const rangeY = maxY - minY || 1;
    const availW = targetWidth - padding * 2;
    const availH = targetHeight - padding * 2;
    const scale = Math.min(availW / rangeX, availH / rangeY);

    const offsetX = padding + (availW - rangeX * scale) / 2;
    const offsetY = padding + (availH - rangeY * scale) / 2;

    return points.map(p => ({
      x: offsetX + (p.x - minX) * scale,
      y: offsetY + (p.y - minY) * scale
    }));
  }

  function initWorkbench(containerId) {
    if (typeof document === 'undefined') return null;
    const container = document.getElementById(containerId);
    if (!container) return null;

    container.innerHTML = `
      <div class="sfc-viewport-container">
        <div class="sfc-header">
          <div class="sfc-title">Space-Filling Fractal Curves Animator</div>
        </div>
        <div class="sfc-canvas-box">
          <canvas id="sfc-canvas" width="600" height="600" class="sfc-canvas"></canvas>
          <div class="sfc-stats-badge" id="sfc-stats">Vertices: 0 | Progress: 0%</div>
        </div>
        <div class="sfc-controls">
          <div class="sfc-group">
            <label>Curve Family</label>
            <select id="sfc-curve-family">
              <option value="hilbert">Hilbert Curve</option>
              <option value="peano">Peano Curve</option>
              <option value="moore">Moore Curve</option>
              <option value="gosper">Gosper Flowsnake</option>
            </select>
          </div>
          <div class="sfc-group">
            <label>Recursion Order <span id="sfc-order-val">3</span></label>
            <input type="range" id="sfc-order-range" min="1" max="5" value="3" step="1">
          </div>
          <div class="sfc-group">
            <label>Color Mode</label>
            <select id="sfc-color-mode">
              <option value="rainbow">Rainbow Gradient</option>
              <option value="cyan">Neon Cyan</option>
              <option value="phosphor">Phosphor Green</option>
            </select>
          </div>
          <div class="sfc-group">
            <label>Speed <span id="sfc-speed-val">100%</span></label>
            <input type="range" id="sfc-speed-range" min="1" max="10" value="5" step="1">
          </div>
        </div>
        <div class="sfc-btn-bar">
          <button class="sfc-btn sfc-btn-primary" id="sfc-btn-play">Play / Pause</button>
          <button class="sfc-btn" id="sfc-btn-replay">Restart Animation</button>
        </div>
      </div>
    `;

    const canvas = container.querySelector('#sfc-canvas');
    const ctx = canvas.getContext('2d');
    const familySel = container.querySelector('#sfc-curve-family');
    const orderRange = container.querySelector('#sfc-order-range');
    const orderVal = container.querySelector('#sfc-order-val');
    const colorSel = container.querySelector('#sfc-color-mode');
    const speedRange = container.querySelector('#sfc-speed-range');
    const speedVal = container.querySelector('#sfc-speed-val');
    const statsEl = container.querySelector('#sfc-stats');
    const playBtn = container.querySelector('#sfc-btn-play');
    const replayBtn = container.querySelector('#sfc-btn-replay');

    let points = [];
    let currentIdx = 0;
    let isPlaying = true;
    let animId = null;

    function generate() {
      const family = familySel.value;
      const order = parseInt(orderRange.value, 10);
      let rawPoints = [];

      if (family === 'hilbert') rawPoints = generateHilbert(order);
      else if (family === 'peano') rawPoints = generatePeano(Math.min(3, order));
      else if (family === 'moore') rawPoints = generateMoore(Math.min(4, order));
      else if (family === 'gosper') rawPoints = generateGosper(Math.min(3, order));

      points = normalizePoints(rawPoints, canvas.width, canvas.height, 35);
      currentIdx = 0;
    }

    function draw() {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      if (points.length < 2) return;

      const colorMode = colorSel.value;
      const renderCount = Math.min(points.length, Math.floor(currentIdx) + 1);

      ctx.lineWidth = points.length > 1000 ? 1 : 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (let i = 0; i < renderCount - 1; i++) {
        const p1 = points[i];
        const p2 = points[i + 1];
        const t = i / (points.length - 1);

        if (colorMode === 'rainbow') {
          ctx.strokeStyle = `hsl(${t * 300}, 95%, 60%)`;
        } else if (colorMode === 'cyan') {
          ctx.strokeStyle = `rgba(56, 189, 248, ${0.4 + t * 0.6})`;
        } else {
          ctx.strokeStyle = `rgba(34, 197, 94, ${0.4 + t * 0.6})`;
        }

        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }

      // Draw active head dot
      if (renderCount > 0 && renderCount < points.length) {
        const head = points[renderCount - 1];
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(head.x, head.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }

      const progress = ((renderCount / points.length) * 100).toFixed(1);
      statsEl.textContent = `Vertices: ${renderCount} / ${points.length} | Progress: ${progress}%`;
    }

    function loop() {
      if (isPlaying && currentIdx < points.length) {
        const speed = parseInt(speedRange.value, 10);
        const step = Math.max(1, Math.floor(points.length / (400 / speed)));
        currentIdx = Math.min(points.length, currentIdx + step);
        draw();
      }
      animId = requestAnimationFrame(loop);
    }

    familySel.addEventListener('change', () => {
      // safe cap based on family
      if (familySel.value === 'peano') orderRange.max = '3';
      else if (familySel.value === 'gosper') orderRange.max = '3';
      else orderRange.max = '5';
      generate();
      draw();
    });

    orderRange.addEventListener('input', (e) => {
      orderVal.textContent = e.target.value;
      generate();
      draw();
    });

    speedRange.addEventListener('input', (e) => {
      speedVal.textContent = `${e.target.value * 20}%`;
    });

    colorSel.addEventListener('change', draw);

    playBtn.addEventListener('click', () => {
      isPlaying = !isPlaying;
    });

    replayBtn.addEventListener('click', () => {
      currentIdx = 0;
      isPlaying = true;
    });

    generate();
    draw();
    animId = requestAnimationFrame(loop);

    return {
      generate,
      destroy: () => {
        if (animId) cancelAnimationFrame(animId);
      }
    };
  }

  return {
    generateHilbert,
    generatePeano,
    generateMoore,
    generateGosper,
    normalizePoints,
    initWorkbench
  };
});
