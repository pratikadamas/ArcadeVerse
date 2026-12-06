/**
 * Procedural L-System Stochastic Branching & Phyllotaxis Golden-Angle Botanical Lab
 * Pure Vanilla JS + 2D Canvas Vogel sunflower spiral & deterministic L-System.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PhyllotaxisBotanyLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const GOLDEN_ANGLE_DEG = 137.50776405;

  function generatePhyllotaxis(count, angleDeg, scale) {
    const deg = angleDeg !== undefined ? angleDeg : GOLDEN_ANGLE_DEG;
    const radStep = (deg * Math.PI) / 180;
    const c = scale || 4.0;
    const pts = [];
    for (let n = 0; n < count; n++) {
      const r = c * Math.sqrt(n);
      const theta = n * radStep;
      pts.push({ x: r * Math.cos(theta), y: r * Math.sin(theta), n: n });
    }
    return pts;
  }

  function expandLSystem(axiom, rules, iterations) {
    let curr = axiom;
    for (let it = 0; it < iterations; it++) {
      let next = '';
      for (let i = 0; i < curr.length; i++) {
        const ch = curr[i];
        next += Object.prototype.hasOwnProperty.call(rules, ch) ? rules[ch] : ch;
      }
      curr = next;
    }
    return curr;
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'phyllo-lab-shell';
    root.innerHTML = '<h2>Phyllotaxis &amp; L-System Botanical Lab</h2><p>Vogel Golden-Angle Spiral Packing</p>';
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 320;
    canvas.className = 'phyllo-lab-canvas';
    root.appendChild(canvas);
    container.appendChild(root);

    const pts = generatePhyllotaxis(250, GOLDEN_ANGLE_DEG, 7);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#7ee787';
    for (let i = 0; i < pts.length; i++) {
      ctx.beginPath();
      ctx.arc(160 + pts[i].x, 160 + pts[i].y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    return { render: function () {} };
  }

  return {
    GOLDEN_ANGLE_DEG: GOLDEN_ANGLE_DEG,
    generatePhyllotaxis: generatePhyllotaxis,
    expandLSystem: expandLSystem,
    initUI: initUI
  };
}));
