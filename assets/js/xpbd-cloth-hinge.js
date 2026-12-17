(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeXpbdClothHinge = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function createClothMesh(cols, rows, spacing) {
    var particles = [];
    var constraints = [];
    for (var r = 0; r < rows; r += 1) {
      for (var c = 0; c < cols; c += 1) {
        var pinned = r === 0 && (c === 0 || c === cols - 1 || c === Math.floor(cols / 2));
        particles.push({
          x: c * spacing,
          y: r * spacing,
          px: c * spacing,
          py: r * spacing,
          vx: 0,
          vy: 0,
          invMass: pinned ? 0 : 1
        });
      }
    }
    for (var y = 0; y < rows; y += 1) {
      for (var x = 0; x < cols; x += 1) {
        var idx = y * cols + x;
        if (x + 1 < cols) constraints.push({ i: idx, j: idx + 1, rest: spacing });
        if (y + 1 < rows) constraints.push({ i: idx, j: idx + cols, rest: spacing });
      }
    }
    return { particles: particles, constraints: constraints, cols: cols, rows: rows };
  }

  function stepXpbd(mesh, dt, substeps, compliance) {
    var steps = Math.max(1, substeps || 6);
    var h = dt / steps;
    var alphaTilde = (compliance || 0) / (h * h);
    var particles = mesh.particles;
    var constraints = mesh.constraints;

    for (var s = 0; s < steps; s += 1) {
      for (var p = 0; p < particles.length; p += 1) {
        var pt = particles[p];
        if (pt.invMass === 0) continue;
        pt.vy += 9.81 * h;
        pt.px = pt.x;
        pt.py = pt.y;
        pt.x += pt.vx * h;
        pt.y += pt.vy * h;
      }

      for (var c = 0; c < constraints.length; c += 1) {
        var con = constraints[c];
        var a = particles[con.i];
        var b = particles[con.j];
        var wSum = a.invMass + b.invMass;
        if (wSum === 0) continue;
        var dx = a.x - b.x;
        var dy = a.y - b.y;
        var dist = Math.hypot(dx, dy);
        if (dist < 1e-6) continue;
        var C = dist - con.rest;
        var dLambda = -C / (wSum + alphaTilde);
        var nx = dx / dist;
        var ny = dy / dist;
        a.x += a.invMass * dLambda * nx;
        a.y += a.invMass * dLambda * ny;
        b.x -= b.invMass * dLambda * nx;
        b.y -= b.invMass * dLambda * ny;
      }

      for (var k = 0; k < particles.length; k += 1) {
        var pk = particles[k];
        if (pk.invMass === 0) continue;
        pk.vx = (pk.x - pk.px) / h;
        pk.vy = (pk.y - pk.py) / h;
      }
    }
    return mesh;
  }

  function maxStretchError(mesh) {
    var maxErr = 0;
    mesh.constraints.forEach(function (con) {
      var a = mesh.particles[con.i];
      var b = mesh.particles[con.j];
      var err = Math.abs(Math.hypot(a.x - b.x, a.y - b.y) - con.rest);
      if (err > maxErr) maxErr = err;
    });
    return maxErr;
  }

  function mountXpbdLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'av-xpbd-shell';
    var canvas = document.createElement('canvas');
    canvas.className = 'av-xpbd-canvas';
    canvas.width = 760;
    canvas.height = 360;
    wrap.appendChild(canvas);
    container.appendChild(wrap);

    var mesh = createClothMesh(12, 8, 28);
    function frame() {
      stepXpbd(mesh, 1 / 60, 8, 0.0001);
      var ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      mesh.constraints.forEach(function (con) {
        var a = mesh.particles[con.i];
        var b = mesh.particles[con.j];
        ctx.moveTo(210 + a.x, 40 + a.y);
        ctx.lineTo(210 + b.x, 40 + b.y);
      });
      ctx.stroke();
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    return { mesh: mesh };
  }

  return {
    createClothMesh: createClothMesh,
    stepXpbd: stepXpbd,
    maxStretchError: maxStretchError,
    mountXpbdLab: mountXpbdLab
  };
}));
