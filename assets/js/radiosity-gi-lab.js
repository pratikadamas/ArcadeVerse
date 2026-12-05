/**
 * Radiosity Global Illumination & Form-Factor Lab
 * Pure Vanilla JS + Canvas 2D solver for 2D/Cornell-box patch radiosity.
 * Implements analytical/quadrature form factors, reciprocity, Gauss-Seidel
 * and progressive refinement bounces, and interactive patch albedo/emission.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.RadiosityGILab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function createPatch(id, x1, y1, x2, y2, options) {
    const opts = options || {};
    const dx = x2 - x1;
    const dy = y2 - y1;
    const length = Math.hypot(dx, dy);
    const nx = length > 1e-9 ? -dy / length : 0;
    const ny = length > 1e-9 ? dx / length : 1;
    return {
      id: id,
      x1: x1,
      y1: y1,
      x2: x2,
      y2: y2,
      cx: (x1 + x2) * 0.5,
      cy: (y1 + y2) * 0.5,
      nx: opts.nx !== undefined ? opts.nx : nx,
      ny: opts.ny !== undefined ? opts.ny : ny,
      area: length,
      reflectance: opts.reflectance ? opts.reflectance.slice() : [0.75, 0.75, 0.75],
      emission: opts.emission ? opts.emission.slice() : [0, 0, 0],
      radiosity: opts.emission ? opts.emission.slice() : [0, 0, 0],
      unshot: opts.emission ? opts.emission.slice() : [0, 0, 0],
      label: opts.label || ('Patch ' + id)
    };
  }

  function createCornellBoxPatches(subdivisions) {
    const n = Math.max(2, subdivisions || 6);
    const patches = [];
    let id = 0;

    function addSegment(x1, y1, x2, y2, nx, ny, reflectance, emission, label) {
      for (let i = 0; i < n; i++) {
        const t0 = i / n;
        const t1 = (i + 1) / n;
        const px1 = x1 + (x2 - x1) * t0;
        const py1 = y1 + (y2 - y1) * t0;
        const px2 = x1 + (x2 - x1) * t1;
        const py2 = y1 + (y2 - y1) * t1;
        const isLight = label === 'ceiling' && i >= Math.floor(n * 0.3) && i < Math.ceil(n * 0.7);
        patches.push(createPatch(id++, px1, py1, px2, py2, {
          nx: nx,
          ny: ny,
          reflectance: isLight ? [0.1, 0.1, 0.1] : reflectance,
          emission: isLight ? [12.0, 10.8, 8.5] : (emission || [0, 0, 0]),
          label: isLight ? 'light' : label
        }));
      }
    }

    // Floor (y = 1, normal up (0, -1))
    addSegment(0, 1, 1, 1, 0, -1, [0.78, 0.76, 0.72], null, 'floor');
    // Ceiling (y = 0, normal down (0, 1))
    addSegment(0, 0, 1, 0, 0, 1, [0.78, 0.76, 0.72], null, 'ceiling');
    // Left wall (x = 0, normal right (1, 0)) - Red
    addSegment(0, 0, 0, 1, 1, 0, [0.82, 0.18, 0.16], null, 'left-wall');
    // Right wall (x = 1, normal left (-1, 0)) - Green/Teal
    addSegment(1, 0, 1, 1, -1, 0, [0.16, 0.72, 0.36], null, 'right-wall');

    return patches;
  }

  function segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
    const rdx = bx - ax;
    const rdy = by - ay;
    const sdx = dx - cx;
    const sdy = dy - cy;
    const denom = rdx * sdy - rdy * sdx;
    if (Math.abs(denom) < 1e-10) return false;
    const t = ((cx - ax) * sdy - (cy - ay) * sdx) / denom;
    const u = ((cx - ax) * rdy - (cy - ay) * rdx) / denom;
    return t > 1e-4 && t < 1 - 1e-4 && u > 1e-4 && u < 1 - 1e-4;
  }

  function isVisible(pA, pB, allPatches) {
    for (let k = 0; k < allPatches.length; k++) {
      const occ = allPatches[k];
      if (occ.id === pA.id || occ.id === pB.id) continue;
      if (segmentsIntersect(pA.cx, pA.cy, pB.cx, pB.cy, occ.x1, occ.y1, occ.x2, occ.y2)) {
        return false;
      }
    }
    return true;
  }

  /**
   * Computes 2D Hottel/quadrature form factor F_ij from patch i to patch j.
   * Ensures non-negativity and energy conservation.
   */
  function computeFormFactor(pI, pJ, allPatches, samples) {
    if (pI.id === pJ.id) return 0;
    const nSamples = samples || 6;
    let sum = 0;

    for (let a = 0; a < nSamples; a++) {
      const ta = (a + 0.5) / nSamples;
      const ax = pI.x1 + (pI.x2 - pI.x1) * ta;
      const ay = pI.y1 + (pI.y2 - pI.y1) * ta;

      for (let b = 0; b < nSamples; b++) {
        const tb = (b + 0.5) / nSamples;
        const bx = pJ.x1 + (pJ.x2 - pJ.x1) * tb;
        const by = pJ.y1 + (pJ.y2 - pJ.y1) * tb;

        const rx = bx - ax;
        const ry = by - ay;
        const distSq = rx * rx + ry * ry;
        if (distSq < 1e-9) continue;
        const dist = Math.sqrt(distSq);
        const ux = rx / dist;
        const uy = ry / dist;

        const cosI = pI.nx * ux + pI.ny * uy;
        const cosJ = -(pJ.nx * ux + pJ.ny * uy);
        if (cosI <= 0 || cosJ <= 0) continue;

        let blocked = false;
        if (allPatches && allPatches.length > 0) {
          for (let k = 0; k < allPatches.length; k++) {
            const occ = allPatches[k];
            if (occ.id === pI.id || occ.id === pJ.id) continue;
            if (segmentsIntersect(ax, ay, bx, by, occ.x1, occ.y1, occ.x2, occ.y2)) {
              blocked = true;
              break;
            }
          }
        }
        if (blocked) continue;

        // 2D differential form factor kernel: (cosI * cosJ) / (2 * dist)
        sum += (cosI * cosJ) / (2 * dist);
      }
    }

    const avg = sum / (nSamples * nSamples);
    return Math.max(0, avg * pJ.area);
  }

  function buildFormFactorMatrix(patches, samples) {
    const n = patches.length;
    const matrix = Array.from({ length: n }, () => new Float64Array(n));
    for (let i = 0; i < n; i++) {
      let rowSum = 0;
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const fij = computeFormFactor(patches[i], patches[j], patches, samples);
        matrix[i][j] = fij;
        rowSum += fij;
      }
      if (rowSum > 1.0) {
        const inv = 1.0 / rowSum;
        for (let j = 0; j < n; j++) {
          matrix[i][j] *= inv;
        }
      }
    }
    return matrix;
  }

  function stepGaussSeidel(patches, formFactors) {
    const n = patches.length;
    let maxDelta = 0;
    for (let i = 0; i < n; i++) {
      const p = patches[i];
      for (let c = 0; c < 3; c++) {
        let incoming = 0;
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          incoming += formFactors[i][j] * patches[j].radiosity[c];
        }
        const nextVal = p.emission[c] + p.reflectance[c] * incoming;
        const diff = Math.abs(nextVal - p.radiosity[c]);
        if (diff > maxDelta) maxDelta = diff;
        p.radiosity[c] = nextVal;
      }
    }
    return maxDelta;
  }

  function stepProgressiveRefinement(patches, formFactors) {
    const n = patches.length;
    let bestIdx = 0;
    let bestEnergy = -1;
    for (let i = 0; i < n; i++) {
      const u = patches[i].unshot;
      const e = (u[0] + u[1] + u[2]) * patches[i].area;
      if (e > bestEnergy) {
        bestEnergy = e;
        bestIdx = i;
      }
    }
    const shooter = patches[bestIdx];
    const shootVec = shooter.unshot.slice();
    shooter.unshot = [0, 0, 0];

    for (let j = 0; j < n; j++) {
      if (j === bestIdx) continue;
      const receiver = patches[j];
      // Reciprocity: F_ji = F_ij * A_i / A_j
      const fji = receiver.area > 1e-9
        ? (formFactors[bestIdx][j] * shooter.area) / receiver.area
        : 0;
      for (let c = 0; c < 3; c++) {
        const delta = receiver.reflectance[c] * shootVec[c] * fji;
        receiver.radiosity[c] += delta;
        receiver.unshot[c] += delta;
      }
    }
    return bestEnergy;
  }

  function toneMapColor(rgb, exposure) {
    const exp = exposure || 1.0;
    return rgb.map(function (v) {
      const mapped = 1 - Math.exp(-v * exp);
      return Math.max(0, Math.min(255, Math.round(Math.pow(mapped, 1 / 2.2) * 255)));
    });
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'radiosity-lab-shell';

    const header = document.createElement('div');
    header.className = 'radiosity-lab-header';
    header.innerHTML = '<h2>Radiosity Global Illumination Lab</h2><p>2D Cornell Box Form-Factor &amp; Bounce Solver</p>';

    const controls = document.createElement('div');
    controls.className = 'radiosity-lab-controls';
    controls.innerHTML =
      '<button type="button" data-action="step">Step Bounce</button>' +
      '<button type="button" data-action="solve">Solve 16 Bounces</button>' +
      '<button type="button" data-action="reset">Reset</button>' +
      '<label>Mode <select data-role="mode"><option value="gs">Gauss-Seidel</option><option value="prog">Progressive</option></select></label>' +
      '<span class="radiosity-status" data-role="status">Bounce: 0</span>';

    const canvas = document.createElement('canvas');
    canvas.width = 520;
    canvas.height = 420;
    canvas.className = 'radiosity-lab-canvas';

    root.appendChild(header);
    root.appendChild(controls);
    root.appendChild(canvas);
    container.appendChild(root);

    let patches = createCornellBoxPatches(8);
    let ff = buildFormFactorMatrix(patches, 6);
    let bounce = 0;
    const statusEl = controls.querySelector('[data-role="status"]');
    const modeEl = controls.querySelector('[data-role="mode"]');

    function render() {
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0d1117';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const pad = 40;
      const size = Math.min(canvas.width, canvas.height) - pad * 2;
      const ox = (canvas.width - size) * 0.5;
      const oy = (canvas.height - size) * 0.5;

      for (let i = 0; i < patches.length; i++) {
        const p = patches[i];
        const rgb = toneMapColor(p.radiosity, 0.45);
        ctx.strokeStyle = 'rgb(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ')';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(ox + p.x1 * size, oy + p.y1 * size);
        ctx.lineTo(ox + p.x2 * size, oy + p.y2 * size);
        ctx.stroke();
      }
      statusEl.textContent = 'Bounce: ' + bounce;
    }

    controls.addEventListener('click', function (e) {
      const action = e.target && e.target.getAttribute('data-action');
      if (!action) return;
      if (action === 'reset') {
        patches = createCornellBoxPatches(8);
        ff = buildFormFactorMatrix(patches, 6);
        bounce = 0;
      } else if (action === 'step') {
        if (modeEl.value === 'prog') {
          stepProgressiveRefinement(patches, ff);
        } else {
          stepGaussSeidel(patches, ff);
        }
        bounce += 1;
      } else if (action === 'solve') {
        for (let k = 0; k < 16; k++) {
          if (modeEl.value === 'prog') {
            stepProgressiveRefinement(patches, ff);
          } else {
            stepGaussSeidel(patches, ff);
          }
          bounce += 1;
        }
      }
      render();
    });

    render();
    return { render: render, getPatches: function () { return patches; } };
  }

  return {
    createPatch: createPatch,
    createCornellBoxPatches: createCornellBoxPatches,
    isVisible: isVisible,
    computeFormFactor: computeFormFactor,
    buildFormFactorMatrix: buildFormFactorMatrix,
    stepGaussSeidel: stepGaussSeidel,
    stepProgressiveRefinement: stepProgressiveRefinement,
    toneMapColor: toneMapColor,
    initUI: initUI
  };
}));
