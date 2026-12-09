(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CatmullClarkSubdiv = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function createCube() {
    const vertices = [
      [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
      [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]
    ];
    const faces = [
      [0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4],
      [2, 3, 7, 6], [0, 3, 7, 4], [1, 2, 6, 5]
    ];
    return { vertices, faces };
  }

  function subdivide(mesh) {
    const newVerts = mesh.vertices.map((v) => [...v]);
    const facePoints = mesh.faces.map((f) => {
      const sum = [0, 0, 0];
      f.forEach((vi) => {
        sum[0] += mesh.vertices[vi][0];
        sum[1] += mesh.vertices[vi][1];
        sum[2] += mesh.vertices[vi][2];
      });
      const fpIdx = newVerts.length;
      newVerts.push([sum[0] / f.length, sum[1] / f.length, sum[2] / f.length]);
      return fpIdx;
    });

    const edgeMap = new Map();
    function getEdgePoint(a, b) {
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      if (edgeMap.has(key)) return edgeMap.get(key);
      const va = mesh.vertices[a], vb = mesh.vertices[b];
      const idx = newVerts.length;
      newVerts.push([(va[0] + vb[0]) / 2, (va[1] + vb[1]) / 2, (va[2] + vb[2]) / 2]);
      edgeMap.set(key, idx);
      return idx;
    }

    const newFaces = [];
    mesh.faces.forEach((f, fi) => {
      const fp = facePoints[fi];
      for (let i = 0; i < f.length; i++) {
        const v = f[i];
        const vNext = f[(i + 1) % f.length];
        const vPrev = f[(i + f.length - 1) % f.length];
        const e1 = getEdgePoint(vPrev, v);
        const e2 = getEdgePoint(v, vNext);
        newFaces.push([v, e2, fp, e1]);
      }
    });

    return { vertices: newVerts, faces: newFaces };
  }

  function mount(container) {
    if (!container) return;
    container.innerHTML = '<div class="cc-subdiv-lab"><h3>Catmull-Clark Subdivision Lab</h3><canvas width="640" height="320"></canvas></div>';
  }

  return { createCube, subdivide, mount };
}));
