(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeCoonsPatchTessellator = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function cubicBezier(p0, p1, p2, p3, t) {
    var u = 1 - t;
    var tt = t * t;
    var uu = u * u;
    var uuu = uu * u;
    var ttt = tt * t;
    return {
      x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
      y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
      z: uuu * p0.z + 3 * uu * t * p1.z + 3 * u * tt * p2.z + ttt * p3.z
    };
  }

  function createDefaultCurves(archHeight) {
    var h = archHeight !== undefined ? archHeight : 0.75;
    var p00 = { x: -1, y: -1, z: 0 };
    var p10 = { x: 1, y: -1, z: 0.2 };
    var p01 = { x: -1, y: 1, z: -0.2 };
    var p11 = { x: 1, y: 1, z: 0.3 };

    return {
      c0: function (u) {
        return cubicBezier(p00, { x: -0.33, y: -1, z: h }, { x: 0.33, y: -1, z: -h * 0.4 }, p10, u);
      },
      c1: function (u) {
        return cubicBezier(p01, { x: -0.33, y: 1, z: -h * 0.5 }, { x: 0.33, y: 1, z: h }, p11, u);
      },
      d0: function (v) {
        return cubicBezier(p00, { x: -1, y: -0.33, z: h * 0.6 }, { x: -1, y: 0.33, z: -h * 0.3 }, p01, v);
      },
      d1: function (v) {
        return cubicBezier(p10, { x: 1, y: -0.33, z: -h * 0.4 }, { x: 1, y: 0.33, z: h * 0.8 }, p11, v);
      }
    };
  }

  function evaluateCoonsPatch(u, v, curves) {
    var c0u = curves.c0(u);
    var c1u = curves.c1(u);
    var d0v = curves.d0(v);
    var d1v = curves.d1(v);

    var p00 = curves.c0(0);
    var p10 = curves.c0(1);
    var p01 = curves.c1(0);
    var p11 = curves.c1(1);

    function interp(axis) {
      var lu = (1 - v) * c0u[axis] + v * c1u[axis];
      var lv = (1 - u) * d0v[axis] + u * d1v[axis];
      var b =
        (1 - u) * (1 - v) * p00[axis] +
        u * (1 - v) * p10[axis] +
        (1 - u) * v * p01[axis] +
        u * v * p11[axis];
      return lu + lv - b;
    }

    return {
      x: interp('x'),
      y: interp('y'),
      z: interp('z')
    };
  }

  function tessellateCoonsPatch(curves, segU, segV) {
    var nu = Math.max(2, segU || 12);
    var nv = Math.max(2, segV || 12);
    var vertices = [];
    var quads = [];

    for (var iv = 0; iv <= nv; iv++) {
      var v = iv / nv;
      for (var iu = 0; iu <= nu; iu++) {
        var u = iu / nu;
        vertices.push(evaluateCoonsPatch(u, v, curves));
      }
    }

    for (var j = 0; j < nv; j++) {
      for (var i = 0; i < nu; i++) {
        var i00 = j * (nu + 1) + i;
        var i10 = i00 + 1;
        var i01 = i00 + (nu + 1);
        var i11 = i01 + 1;
        quads.push([i00, i10, i11, i01]);
      }
    }

    return { vertices: vertices, quads: quads };
  }

  function projectIso(pt, w, h, scale) {
    var px = w * 0.5 + (pt.x - pt.y) * scale * 0.85;
    var py = h * 0.55 + (pt.x + pt.y) * scale * 0.42 - pt.z * scale * 0.9;
    return { x: px, y: py };
  }

  var modalEl = null;

  function drawPatch(canvas, archHeight, gridN) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    ctx.fillStyle = '#090e1a';
    ctx.fillRect(0, 0, w, h);

    var curves = createDefaultCurves(archHeight);
    var mesh = tessellateCoonsPatch(curves, gridN, gridN);
    var proj = mesh.vertices.map(function (v) { return projectIso(v, w, h, 105); });

    mesh.quads.forEach(function (q) {
      var zAvg = (mesh.vertices[q[0]].z + mesh.vertices[q[2]].z) * 0.5;
      var hue = Math.max(180, Math.min(340, 220 + zAvg * 90));
      ctx.fillStyle = 'hsla(' + hue.toFixed(0) + ', 75%, 48%, 0.35)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(proj[q[0]].x, proj[q[0]].y);
      ctx.lineTo(proj[q[1]].x, proj[q[1]].y);
      ctx.lineTo(proj[q[2]].x, proj[q[2]].y);
      ctx.lineTo(proj[q[3]].x, proj[q[3]].y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });
  }

  function openModal() {
    if (typeof document === 'undefined') return;
    if (modalEl) {
      modalEl.classList.add('is-open');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.className = 'cpt-modal is-open';
    modalEl.innerHTML =
      '<div class="cpt-dialog" role="dialog" aria-modal="true" aria-label="Coons Patch Surface Tessellator">' +
      '  <div class="cpt-header">' +
      '    <h2>Transfinite Coons Patch Surface Blending Grid</h2>' +
      '    <button type="button" class="cpt-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="cpt-controls">' +
      '    <label>Boundary Arch: <input type="range" id="cpt-arch" min="-1.2" max="1.2" step="0.05" value="0.75"></label>' +
      '    <label>UV Grid Density: <input type="range" id="cpt-grid" min="4" max="20" step="2" value="12"></label>' +
      '  </div>' +
      '  <canvas id="cpt-canvas" width="560" height="300"></canvas>' +
      '</div>';

    document.body.appendChild(modalEl);

    var canvas = modalEl.querySelector('#cpt-canvas');
    var archEl = modalEl.querySelector('#cpt-arch');
    var gridEl = modalEl.querySelector('#cpt-grid');

    function update() {
      drawPatch(canvas, parseFloat(archEl.value), parseInt(gridEl.value, 10));
    }

    archEl.addEventListener('input', update);
    gridEl.addEventListener('input', update);
    modalEl.querySelector('.cpt-close').addEventListener('click', closeModal);
    update();
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    cubicBezier: cubicBezier,
    createDefaultCurves: createDefaultCurves,
    evaluateCoonsPatch: evaluateCoonsPatch,
    tessellateCoonsPatch: tessellateCoonsPatch,
    openModal: openModal,
    closeModal: closeModal
  };
});
