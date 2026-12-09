/**
 * Interactive 2D/3D Bezier Patch (Bicubic Tensor-Product) Surface & Normal Lab (#2688)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BicubicBezierPatch = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function deCasteljau(pts, t) {
    let cur = pts.map((p) => ({ x: p.x, y: p.y, z: p.z }));
    while (cur.length > 1) {
      const next = [];
      for (let i = 0; i < cur.length - 1; i++) {
        next.push({
          x: cur[i].x * (1 - t) + cur[i + 1].x * t,
          y: cur[i].y * (1 - t) + cur[i + 1].y * t,
          z: cur[i].z * (1 - t) + cur[i + 1].z * t,
        });
      }
      cur = next;
    }
    return cur[0];
  }

  function evaluatePatch(grid4x4, u, v) {
    const rowPts = grid4x4.map((row) => deCasteljau(row, u));
    return deCasteljau(rowPts, v);
  }

  function evaluateNormal(grid4x4, u, v) {
    const eps = 1e-4;
    const p0 = evaluatePatch(grid4x4, u, v);
    const pu = evaluatePatch(grid4x4, Math.min(1, u + eps), v);
    const pv = evaluatePatch(grid4x4, u, Math.min(1, v + eps));
    const du = { x: pu.x - p0.x, y: pu.y - p0.y, z: pu.z - p0.z };
    const dv = { x: pv.x - p0.x, y: pv.y - p0.y, z: pv.z - p0.z };
    const nx = du.y * dv.z - du.z * dv.y;
    const ny = du.z * dv.x - du.x * dv.z;
    const nz = du.x * dv.y - du.y * dv.x;
    const len = Math.hypot(nx, ny, nz) || 1;
    return { x: nx / len, y: ny / len, z: nz / len };
  }

  function createDefaultPatch() {
    const grid = [];
    for (let r = 0; r < 4; r++) {
      const row = [];
      for (let c = 0; c < 4; c++) {
        const bump = (r === 1 || r === 2) && (c === 1 || c === 2) ? 1.2 : 0;
        row.push({ x: c - 1.5, y: r - 1.5, z: bump });
      }
      grid.push(row);
    }
    return grid;
  }

  function mountBicubicBezierLab(container) {
    if (typeof document === 'undefined' || !container) return null;
    const grid = createDefaultPatch();
    const center = evaluatePatch(grid, 0.5, 0.5);
    container.innerHTML = `<div class="bbp-lab"><h2>Bicubic Bezier Patch Lab</h2><p>Center S(0.5, 0.5) = (${center.x.toFixed(2)}, ${center.y.toFixed(2)}, ${center.z.toFixed(2)})</p></div>`;
    return { grid, center };
  }

  return { deCasteljau, evaluatePatch, evaluateNormal, createDefaultPatch, mountBicubicBezierLab };
}));
