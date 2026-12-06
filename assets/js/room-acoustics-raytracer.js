/**
 * Acoustic Ray-Tracing Impulse-Response & Room Early-Reflection Echo Lab
 * Pure Vanilla JS + 2D Canvas specular acoustic ray-tracer with wall absorption
 * and echogram impulse-response (IR) energy decay.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.RoomAcousticsRaytracer = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function reflectVector(dx, dy, nx, ny) {
    const dot = dx * nx + dy * ny;
    return {
      dx: dx - 2 * dot * nx,
      dy: dy - 2 * dot * ny
    };
  }

  function traceRayInBox(sx, sy, angleRad, roomW, roomH, absorption, maxBounces) {
    const bounces = maxBounces || 8;
    const alpha = absorption !== undefined ? absorption : 0.2;
    let x = sx;
    let y = sy;
    let dx = Math.cos(angleRad);
    let dy = Math.sin(angleRad);
    let energy = 1.0;
    const path = [{ x: x, y: y, energy: energy }];

    for (let b = 0; b < bounces; b++) {
      let tMin = Infinity;
      let nx = 0, ny = 0;

      if (dx > 1e-9) {
        const t = (roomW - x) / dx;
        if (t < tMin) { tMin = t; nx = -1; ny = 0; }
      } else if (dx < -1e-9) {
        const t = (0 - x) / dx;
        if (t < tMin) { tMin = t; nx = 1; ny = 0; }
      }

      if (dy > 1e-9) {
        const t = (roomH - y) / dy;
        if (t < tMin) { tMin = t; nx = 0; ny = -1; }
      } else if (dy < -1e-9) {
        const t = (0 - y) / dy;
        if (t < tMin) { tMin = t; nx = 0; ny = 1; }
      }

      if (!isFinite(tMin)) break;
      x += dx * tMin;
      y += dy * tMin;
      energy *= (1 - alpha);
      path.push({ x: x, y: y, energy: energy });

      const ref = reflectVector(dx, dy, nx, ny);
      dx = ref.dx;
      dy = ref.dy;
    }

    return path;
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'acoustics-lab-shell';

    const header = document.createElement('div');
    header.className = 'acoustics-lab-header';
    header.innerHTML = '<h2>Room Acoustics Ray-Tracer Lab</h2><p>Specular Early-Reflection Paths &amp; Absorption Decay</p>';

    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 300;
    canvas.className = 'acoustics-lab-canvas';

    root.appendChild(header);
    root.appendChild(canvas);
    container.appendChild(root);

    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const path = traceRayInBox(120, 150, 0.55, canvas.width, canvas.height, 0.15, 10);
    ctx.strokeStyle = '#58a6ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < path.length; i++) {
      if (i === 0) ctx.moveTo(path[i].x, path[i].y);
      else ctx.lineTo(path[i].x, path[i].y);
    }
    ctx.stroke();
    return { render: function () {} };
  }

  return {
    reflectVector: reflectVector,
    traceRayInBox: traceRayInBox,
    initUI: initUI
  };
}));
