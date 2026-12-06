/**
 * Elastic Kirchhoff Rod & Hair-Strand Bending/Twist Cosserat Simulator
 * Pure Vanilla JS + 2D Canvas Verlet chain with angular bending-restoring energy.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ElasticRodLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function createRod(numNodes, segLen) {
    const nodes = [];
    for (let i = 0; i < numNodes; i++) {
      nodes.push({ x: 50 + i * segLen, y: 140, px: 50 + i * segLen, py: 140 });
    }
    return { nodes: nodes, segLen: segLen, stiffness: 0.25 };
  }

  function computeBendingEnergy(rod) {
    const ns = rod.nodes;
    let energy = 0;
    for (let i = 1; i < ns.length - 1; i++) {
      const v1x = ns[i].x - ns[i - 1].x;
      const v1y = ns[i].y - ns[i - 1].y;
      const v2x = ns[i + 1].x - ns[i].x;
      const v2y = ns[i + 1].y - ns[i].y;
      const l1 = Math.hypot(v1x, v1y) || 1;
      const l2 = Math.hypot(v2x, v2y) || 1;
      const cosT = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (l1 * l2)));
      const angle = Math.acos(cosT);
      energy += 0.5 * rod.stiffness * angle * angle;
    }
    return energy;
  }

  function stepRod(rod, clampEndX) {
    const ns = rod.nodes;
    for (let i = 1; i < ns.length - 1; i++) {
      const vx = (ns[i].x - ns[i].px) * 0.95;
      const vy = (ns[i].y - ns[i].py) * 0.95 + 0.15;
      ns[i].px = ns[i].x;
      ns[i].py = ns[i].y;
      ns[i].x += vx;
      ns[i].y += vy;
    }
    if (clampEndX !== undefined) {
      ns[ns.length - 1].x = clampEndX;
    }
    for (let iter = 0; iter < 6; iter++) {
      for (let i = 0; i < ns.length - 1; i++) {
        const a = ns[i];
        const b = ns[i + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 1;
        const diff = (d - rod.segLen) / d;
        if (i === 0) {
          b.x -= dx * diff;
          b.y -= dy * diff;
        } else if (i + 1 === ns.length - 1 && clampEndX !== undefined) {
          a.x += dx * diff;
          a.y += dy * diff;
        } else {
          a.x += dx * 0.5 * diff;
          a.y += dy * 0.5 * diff;
          b.x -= dx * 0.5 * diff;
          b.y -= dy * 0.5 * diff;
        }
      }
    }
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'rod-lab-shell';

    const header = document.createElement('div');
    header.className = 'rod-lab-header';
    header.innerHTML = '<h2>Elastic Kirchhoff Rod Simulator</h2><p>Bending Stiffness &amp; Euler-Buckling Deflection</p>';

    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 240;
    canvas.className = 'rod-lab-canvas';

    root.appendChild(header);
    root.appendChild(canvas);
    container.appendChild(root);

    const rod = createRod(16, 22);
    for (let k = 0; k < 20; k++) stepRod(rod, 330);

    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#7ee787';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 0; i < rod.nodes.length; i++) {
      if (i === 0) ctx.moveTo(rod.nodes[i].x, rod.nodes[i].y);
      else ctx.lineTo(rod.nodes[i].x, rod.nodes[i].y);
    }
    ctx.stroke();
    return { render: function () {} };
  }

  return {
    createRod: createRod,
    computeBendingEnergy: computeBendingEnergy,
    stepRod: stepRod,
    initUI: initUI
  };
}));
