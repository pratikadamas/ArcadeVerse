/* ============================================================================
 * ArcadeVerse — Form-Finding Force-Density Tensegrity Equilibrium Solver
 * Pure Vanilla JS/2D Canvas/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TensegrityForceDensity = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  /**
   * Solve Schek force-density equilibrium L_q * x = p for free nodes
   * using iterative Gauss-Seidel relaxation.
   * nodes: [{ x, y, fixed, fx, fy }]
   * members: [{ i, j, q, type: 'cable'|'strut' }]
   */
  function solveForceDensity(nodes, members, iterations = 120) {
    const n = nodes.length;
    const adj = Array.from({ length: n }, () => []);
    for (const m of members) {
      adj[m.i].push({ other: m.j, q: m.q });
      adj[m.j].push({ other: m.i, q: m.q });
    }

    for (let iter = 0; iter < iterations; iter++) {
      for (let i = 0; i < n; i++) {
        if (nodes[i].fixed) continue;
        let sumQ = 0;
        let sumQX = nodes[i].fx || 0;
        let sumQY = nodes[i].fy || 0;
        for (const e of adj[i]) {
          sumQ += e.q;
          sumQX += e.q * nodes[e.other].x;
          sumQY += e.q * nodes[e.other].y;
        }
        if (Math.abs(sumQ) > 1e-9) {
          nodes[i].x = sumQX / sumQ;
          nodes[i].y = sumQY / sumQ;
        }
      }
    }
    return nodes;
  }

  function computeEquilibriumResidual(nodes, members) {
    const fx = new Float64Array(nodes.length);
    const fy = new Float64Array(nodes.length);
    for (let i = 0; i < nodes.length; i++) {
      fx[i] = nodes[i].fx || 0;
      fy[i] = nodes[i].fy || 0;
    }
    for (const m of members) {
      const dx = nodes[m.j].x - nodes[m.i].x;
      const dy = nodes[m.j].y - nodes[m.i].y;
      fx[m.i] += m.q * dx;
      fy[m.i] += m.q * dy;
      fx[m.j] -= m.q * dx;
      fy[m.j] -= m.q * dy;
    }
    let normSq = 0;
    for (let i = 0; i < nodes.length; i++) {
      if (nodes[i].fixed) continue;
      normSq += fx[i] * fx[i] + fy[i] * fy[i];
    }
    return Math.sqrt(normSq);
  }

  function createSnelsonXModule(cx = 360, cy = 220, size = 110, qCable = 1.2) {
    const nodes = [
      { x: cx - size, y: cy + size, fixed: true, fx: 0, fy: 0 },
      { x: cx + size, y: cy + size, fixed: true, fx: 0, fy: 0 },
      { x: cx - size * 0.7, y: cy - size * 0.8, fixed: false, fx: 0, fy: 0 },
      { x: cx + size * 0.7, y: cy - size * 0.8, fixed: false, fx: 0, fy: 0 }
    ];
    const members = [
      { i: 0, j: 2, q: qCable, type: 'cable' },
      { i: 1, j: 3, q: qCable, type: 'cable' },
      { i: 2, j: 3, q: qCable * 1.4, type: 'cable' },
      { i: 0, j: 3, q: -0.35, type: 'strut' },
      { i: 1, j: 2, q: -0.35, type: 'strut' }
    ];
    return { nodes, members };
  }

  function mount(container, options = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('TensegrityForceDensity: container not found');

    el.classList.add('av-tensegrity-lab');
    el.innerHTML = `
      <div class="av-tensegrity-toolbar">
        <label class="av-tensegrity-label">Cable Force-Density q:
          <input type="range" min="0.6" max="3.0" step="0.1" value="1.2" class="av-tensegrity-slider" />
        </label>
        <button type="button" data-action="poke" class="av-tensegrity-btn">Poke Load</button>
        <button type="button" data-action="reset" class="av-tensegrity-btn">Reset</button>
        <span class="av-tensegrity-status">Residual: 0.000</span>
      </div>
      <canvas class="av-tensegrity-canvas" width="${options.width || 720}" height="${options.height || 420}"></canvas>
    `;

    const canvas = el.querySelector('.av-tensegrity-canvas');
    const ctx = canvas.getContext('2d');
    const slider = el.querySelector('.av-tensegrity-slider');
    const statusEl = el.querySelector('.av-tensegrity-status');

    let model = createSnelsonXModule(canvas.width / 2, canvas.height / 2, 110, 1.2);

    function render() {
      solveForceDensity(model.nodes, model.members, 120);
      const res = computeEquilibriumResidual(model.nodes, model.members);
      statusEl.textContent = `Residual ||F_net||: ${res.toFixed(5)}`;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const m of model.members) {
        const a = model.nodes[m.i];
        const b = model.nodes[m.j];
        ctx.strokeStyle = m.type === 'strut' ? '#f59e0b' : '#38bdf8';
        ctx.lineWidth = m.type === 'strut' ? 6 : 2;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      for (const n of model.nodes) {
        ctx.fillStyle = n.fixed ? '#94a3b8' : '#f8fafc';
        ctx.beginPath();
        ctx.arc(n.x, n.y, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    slider.addEventListener('input', () => {
      const q = parseFloat(slider.value);
      for (const m of model.members) {
        if (m.type === 'cable') m.q = q;
      }
      render();
    });

    el.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      if (btn.dataset.action === 'poke') {
        model.nodes[2].fy += 18;
      } else if (btn.dataset.action === 'reset') {
        model = createSnelsonXModule(canvas.width / 2, canvas.height / 2, 110, parseFloat(slider.value));
      }
      render();
    });

    render();
    return { model, render };
  }

  return { solveForceDensity, computeEquilibriumResidual, createSnelsonXModule, mount };
});
