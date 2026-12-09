/**
 * Interactive 2D/3D Marching-Tetrahedra & Metaball Polygonizer Studio (#2692)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MarchingTetrahedra3D = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const TETRAS = [
    [0, 5, 1, 6], [0, 1, 2, 6], [0, 2, 3, 6],
    [0, 3, 7, 6], [0, 7, 4, 6], [0, 4, 5, 6],
  ];

  function interp(p1, p2, v1, v2, iso) {
    const t = Math.abs(v2 - v1) < 1e-9 ? 0.5 : (iso - v1) / (v2 - v1);
    return {
      x: p1.x + t * (p2.x - p1.x),
      y: p1.y + t * (p2.y - p1.y),
      z: p1.z + t * (p2.z - p1.z),
    };
  }

  function polygonizeTetra(pts, vals, iso, tris) {
    const inside = [];
    const outside = [];
    for (let i = 0; i < 4; i++) {
      if (vals[i] >= iso) inside.push(i);
      else outside.push(i);
    }
    if (inside.length === 0 || inside.length === 4) return;
    if (inside.length === 1 || inside.length === 3) {
      const single = inside.length === 1 ? inside[0] : outside[0];
      const others = inside.length === 1 ? outside : inside;
      const p0 = interp(pts[single], pts[others[0]], vals[single], vals[others[0]], iso);
      const p1 = interp(pts[single], pts[others[1]], vals[single], vals[others[1]], iso);
      const p2 = interp(pts[single], pts[others[2]], vals[single], vals[others[2]], iso);
      tris.push([p0, p1, p2]);
    } else {
      const a = inside[0], b = inside[1], c = outside[0], d = outside[1];
      const p0 = interp(pts[a], pts[c], vals[a], vals[c], iso);
      const p1 = interp(pts[a], pts[d], vals[a], vals[d], iso);
      const p2 = interp(pts[b], pts[c], vals[b], vals[c], iso);
      const p3 = interp(pts[b], pts[d], vals[b], vals[d], iso);
      tris.push([p0, p1, p2]);
      tris.push([p1, p3, p2]);
    }
  }

  function extractIsosurface(fieldFn, gridN = 8, min = -1.5, max = 1.5, iso = 1.0) {
    const tris = [];
    const step = (max - min) / gridN;
    for (let iz = 0; iz < gridN; iz++) {
      for (let iy = 0; iy < gridN; iy++) {
        for (let ix = 0; ix < gridN; ix++) {
          const x = min + ix * step, y = min + iy * step, z = min + iz * step;
          const cubePts = [
            { x, y, z }, { x: x + step, y, z },
            { x: x + step, y: y + step, z }, { x, y: y + step, z },
            { x, y, z: z + step }, { x: x + step, y, z: z + step },
            { x: x + step, y: y + step, z: z + step }, { x, y: y + step, z: z + step },
          ];
          const cubeVals = cubePts.map((p) => fieldFn(p.x, p.y, p.z));
          for (const tet of TETRAS) {
            polygonizeTetra(
              tet.map((i) => cubePts[i]),
              tet.map((i) => cubeVals[i]),
              iso,
              tris
            );
          }
        }
      }
    }
    return tris;
  }

  function mountMarchingTetrahedra(container) {
    if (typeof document === 'undefined' || !container) return null;
    const tris = extractIsosurface((x, y, z) => 1 / (x * x + y * y + z * z + 0.05), 8, -1.5, 1.5, 1.0);
    container.innerHTML = `<div class="mt3d-lab"><h2>Marching Tetrahedra 3D</h2><p>Extracted ${tris.length} triangles.</p></div>`;
    return { tris };
  }

  return { extractIsosurface, mountMarchingTetrahedra };
}));
