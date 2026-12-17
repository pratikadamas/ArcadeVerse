(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeQemQuadricMesh = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function planeQuadric(a, b, c, d) {
    return [
      a * a, a * b, a * c, a * d,
      a * b, b * b, b * c, b * d,
      a * c, b * c, c * c, c * d,
      a * d, b * d, c * d, d * d
    ];
  }

  function addQuadrics(q1, q2) {
    var out = new Array(16);
    for (var i = 0; i < 16; i += 1) out[i] = q1[i] + q2[i];
    return out;
  }

  function evalQuadric(Q, v) {
    var x = v[0]; var y = v[1]; var z = v[2];
    return (
      Q[0] * x * x + 2 * Q[1] * x * y + 2 * Q[2] * x * z + 2 * Q[3] * x +
      Q[5] * y * y + 2 * Q[6] * y * z + 2 * Q[7] * y +
      Q[10] * z * z + 2 * Q[11] * z +
      Q[15]
    );
  }

  function collapseEdge(v1, v2, q1, q2) {
    var qSum = addQuadrics(q1, q2);
    var mid = [(v1[0] + v2[0]) * 0.5, (v1[1] + v2[1]) * 0.5, (v1[2] + v2[2]) * 0.5];
    var e1 = evalQuadric(qSum, v1);
    var e2 = evalQuadric(qSum, v2);
    var eMid = evalQuadric(qSum, mid);

    if (eMid <= e1 && eMid <= e2) return { vertex: mid, error: Math.max(0, eMid), quadric: qSum };
    if (e1 <= e2) return { vertex: v1.slice(), error: Math.max(0, e1), quadric: qSum };
    return { vertex: v2.slice(), error: Math.max(0, e2), quadric: qSum };
  }

  function simplifyMesh(vertices, faces, targetFaceCount) {
    var activeVerts = vertices.map(function (v) { return v.slice(); });
    var activeFaces = faces.map(function (f) { return f.slice(); });
    var quadrics = activeVerts.map(function () { return new Array(16).fill(0); });

    activeFaces.forEach(function (f) {
      var p0 = activeVerts[f[0]];
      var p1 = activeVerts[f[1]];
      var p2 = activeVerts[f[2]];
      var ux = p1[0] - p0[0]; var uy = p1[1] - p0[1]; var uz = p1[2] - p0[2];
      var vx = p2[0] - p0[0]; var vy = p2[1] - p0[1]; var vz = p2[2] - p0[2];
      var nx = uy * vz - uz * vy;
      var ny = uz * vx - ux * vz;
      var nz = ux * vy - uy * vx;
      var len = Math.hypot(nx, ny, nz) || 1;
      var a = nx / len; var b = ny / len; var c = nz / len;
      var d = -(a * p0[0] + b * p0[1] + c * p0[2]);
      var q = planeQuadric(a, b, c, d);
      f.forEach(function (vi) { quadrics[vi] = addQuadrics(quadrics[vi], q); });
    });

    while (activeFaces.length > targetFaceCount && activeFaces.length > 0) {
      var f0 = activeFaces[0];
      var i1 = f0[0];
      var i2 = f0[1];
      var res = collapseEdge(activeVerts[i1], activeVerts[i2], quadrics[i1], quadrics[i2]);
      activeVerts[i1] = res.vertex;
      quadrics[i1] = res.quadric;
      activeFaces = activeFaces
        .map(function (f) { return f.map(function (vi) { return vi === i2 ? i1 : vi; }); })
        .filter(function (f) { return f[0] !== f[1] && f[1] !== f[2] && f[0] !== f[2]; });
    }

    return { vertices: activeVerts, faces: activeFaces };
  }

  function mountQemLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'av-qem-shell';
    var canvas = document.createElement('canvas');
    canvas.className = 'av-qem-canvas';
    canvas.width = 600;
    canvas.height = 320;
    wrap.appendChild(canvas);
    container.appendChild(wrap);
    return { canvas: canvas };
  }

  return {
    planeQuadric: planeQuadric,
    evalQuadric: evalQuadric,
    collapseEdge: collapseEdge,
    simplifyMesh: simplifyMesh,
    mountQemLab: mountQemLab
  };
}));
