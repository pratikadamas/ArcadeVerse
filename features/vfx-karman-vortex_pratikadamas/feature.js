(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeVfxKarmanVortex = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function shouldAnimate(win, doc) {
    var w = win !== undefined ? win : (typeof window !== 'undefined' ? window : null);
    var d = doc !== undefined ? doc : (typeof document !== 'undefined' ? document : null);
    if (d && d.hidden) return false;
    if (d && d.documentElement && d.documentElement.classList && d.documentElement.classList.contains('a11y-reduced-motion')) {
      return false;
    }
    if (d && d.body && d.body.classList && d.body.classList.contains('arcade-reduced-motion')) {
      return false;
    }
    if (w && typeof w.matchMedia === 'function' && w.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return false;
    }
    return true;
  }

  function lambOseenVelocity(px, py, vx, vy, gamma, coreRadius) {
    var dx = px - vx;
    var dy = py - vy;
    var r2 = dx * dx + dy * dy;
    if (r2 < 1e-12) return { u: 0, v: 0 };
    var rc = Math.max(1e-3, coreRadius || 12);
    var factor = (gamma / (2 * Math.PI * r2)) * (1 - Math.exp(-r2 / (rc * rc)));
    return {
      u: (-factor * dy) || 0,
      v: (factor * dx) || 0
    };
  }

  function createKarmanWake(opts) {
    var options = opts || {};
    var maxVortices = Math.max(4, Math.min(32, options.maxVortices || 16));
    var maxParticles = Math.max(20, Math.min(200, options.maxParticles || 100));
    var uInf = options.uInf !== undefined ? options.uInf : 42;
    var maxSpeed = options.maxSpeed !== undefined ? options.maxSpeed : 120;

    var vx = new Float32Array(maxVortices);
    var vy = new Float32Array(maxVortices);
    var vGamma = new Float32Array(maxVortices);
    var vCount = 0;
    var vCursor = 0;
    var sign = 1;

    var px = new Float32Array(maxParticles);
    var py = new Float32Array(maxParticles);
    for (var i = 0; i < maxParticles; i++) {
      px[i] = (i / maxParticles) * 300;
      py[i] = 100 + ((i % 5) - 2) * 14;
    }

    function shedVortex() {
      vx[vCursor] = 65;
      vy[vCursor] = 100 + sign * 12;
      vGamma[vCursor] = sign * 900;
      sign = -sign;
      vCursor = (vCursor + 1) % maxVortices;
      if (vCount < maxVortices) vCount++;
    }

    function velocityAt(x, y) {
      var u = uInf;
      var v = 0;
      for (var i = 0; i < vCount; i++) {
        var ind = lambOseenVelocity(x, y, vx[i], vy[i], vGamma[i], 14);
        u += ind.u;
        v += ind.v;
      }
      var spd = Math.hypot(u, v);
      if (spd > maxSpeed) {
        u = (u / spd) * maxSpeed;
        v = (v / spd) * maxSpeed;
      }
      return { u: u, v: v };
    }

    var tick = 0;
    function step(dt) {
      var stepDt = Math.max(0.001, Math.min(0.1, dt || 0.03));
      if (tick % 12 === 0) shedVortex();
      tick++;

      for (var i = 0; i < vCount; i++) {
        vx[i] += uInf * 0.75 * stepDt;
      }

      for (var p = 0; p < maxParticles; p++) {
        var vel = velocityAt(px[p], py[p]);
        px[p] += vel.u * stepDt;
        py[p] += vel.v * stepDt;
        if (px[p] > 320 || px[p] < 0 || py[p] < 0 || py[p] > 200) {
          px[p] = 10;
          py[p] = 100 + ((p % 5) - 2) * 14;
        }
      }
    }

    return {
      maxVortices: maxVortices,
      maxParticles: maxParticles,
      px: px,
      py: py,
      vGamma: vGamma,
      getVortexCount: function () { return vCount; },
      velocityAt: velocityAt,
      step: step
    };
  }

  function mount(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '<canvas class="vkv-canvas" width="320" height="200" aria-label="Karman Vortex Street Canvas"></canvas>';
    var canvas = container.querySelector('.vkv-canvas');
    var ctx = canvas.getContext('2d');
    var wake = createKarmanWake();
    var rafId = null;

    function drawFrame() {
      if (shouldAnimate()) wake.step(0.03);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Bluff cylinder
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.arc(50, 100, 14, 0, Math.PI * 2);
      ctx.fill();

      // Ink-ribbon particles
      ctx.fillStyle = '#38bdf8';
      for (var i = 0; i < wake.maxParticles; i++) {
        ctx.fillRect(wake.px[i], wake.py[i], 2.5, 2.5);
      }

      if (shouldAnimate()) {
        rafId = requestAnimationFrame(drawFrame);
      }
    }

    drawFrame();

    return {
      wake: wake,
      destroy: function () {
        if (rafId) cancelAnimationFrame(rafId);
      }
    };
  }

  return {
    shouldAnimate: shouldAnimate,
    lambOseenVelocity: lambOseenVelocity,
    createKarmanWake: createKarmanWake,
    mount: mount
  };
});
