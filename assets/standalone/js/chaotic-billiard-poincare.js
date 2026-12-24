(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeChaoticBilliardPoincare = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function reflectVelocity(vx, vy, nx, ny) {
    var dot = vx * nx + vy * ny;
    return {
      vx: vx - 2 * dot * nx,
      vy: vy - 2 * dot * ny
    };
  }

  function intersectRayCircle(ox, oy, dx, dy, cx, cy, R) {
    var fx = ox - cx;
    var fy = oy - cy;
    var b = 2 * (fx * dx + fy * dy);
    var c = fx * fx + fy * fy - R * R;
    var disc = b * b - 4 * c;
    if (disc < 0) return null;
    var sq = Math.sqrt(disc);
    var t1 = (-b - sq) * 0.5;
    var t2 = (-b + sq) * 0.5;
    if (t2 > 1e-7) return t1 > 1e-7 ? t1 : t2;
    return null;
  }

  function stepStadiumBilliard(state, opts) {
    var options = opts || {};
    var R = options.radius || 1.0;
    var L = options.straightHalf !== undefined ? options.straightHalf : 0.8;
    var x = state.x;
    var y = state.y;
    var vx = state.vx;
    var vy = state.vy;
    var speed = Math.hypot(vx, vy) || 1;
    var dx = vx / speed;
    var dy = vy / speed;

    var bestT = Infinity;
    var hitType = '';
    var nx = 0;
    var ny = 0;

    // Top horizontal wall y = +R
    if (dy > 1e-9) {
      var tTop = (R - y) / dy;
      var xTop = x + tTop * dx;
      if (tTop > 1e-7 && Math.abs(xTop) <= L && tTop < bestT) {
        bestT = tTop;
        hitType = 'top';
        nx = 0;
        ny = -1;
      }
    }

    // Bottom horizontal wall y = -R
    if (dy < -1e-9) {
      var tBot = (-R - y) / dy;
      var xBot = x + tBot * dx;
      if (tBot > 1e-7 && Math.abs(xBot) <= L && tBot < bestT) {
        bestT = tBot;
        hitType = 'bottom';
        nx = 0;
        ny = 1;
      }
    }

    // Right semicircle center (L, 0)
    var tRight = intersectRayCircle(x, y, dx, dy, L, 0, R);
    if (tRight !== null && tRight < bestT) {
      var xr = x + tRight * dx;
      if (xr >= L - 1e-7) {
        bestT = tRight;
        hitType = 'right';
        var yr = y + tRight * dy;
        nx = -(xr - L) / R;
        ny = -yr / R;
      }
    }

    // Left semicircle center (-L, 0)
    var tLeft = intersectRayCircle(x, y, dx, dy, -L, 0, R);
    if (tLeft !== null && tLeft < bestT) {
      var xl = x + tLeft * dx;
      if (xl <= -L + 1e-7) {
        bestT = tLeft;
        hitType = 'left';
        var yl = y + tLeft * dy;
        nx = -(xl + L) / R;
        ny = -yl / R;
      }
    }

    var hx = x + bestT * dx;
    var hy = y + bestT * dy;

    // Perimeter arc-length parameterization sNorm in [0, 1)
    var perim = 4 * L + 2 * Math.PI * R;
    var sArc = 0;
    if (hitType === 'bottom') {
      sArc = hx + L;
    } else if (hitType === 'right') {
      var angR = Math.atan2(hy, hx - L);
      sArc = 2 * L + (angR + Math.PI * 0.5) * R;
    } else if (hitType === 'top') {
      sArc = 2 * L + Math.PI * R + (L - hx);
    } else {
      var angL = Math.atan2(hy, hx + L);
      if (angL < 0) angL += Math.PI * 2;
      sArc = 4 * L + Math.PI * R + (angL - Math.PI * 0.5) * R;
    }
    var sNorm = ((sArc / perim) % 1 + 1) % 1;
    if (sNorm >= 1) sNorm = 0;

    // Tangential component sin(alpha) = v_dot_tangent / |v|
    var tx = -ny;
    var ty = nx;
    var sinAlpha = Math.max(-1, Math.min(1, dx * tx + dy * ty));

    var ref = reflectVelocity(vx, vy, nx, ny);
    return {
      x: hx,
      y: hy,
      vx: ref.vx,
      vy: ref.vy,
      sNorm: sNorm,
      sinAlpha: sinAlpha
    };
  }

  function simulateBilliard(bounces, opts) {
    var options = opts || {};
    var state = {
      x: options.x0 !== undefined ? options.x0 : 0.1,
      y: options.y0 !== undefined ? options.y0 : 0.2,
      vx: options.vx0 !== undefined ? options.vx0 : 0.8,
      vy: options.vy0 !== undefined ? options.vy0 : 0.6
    };
    var trail = [{ x: state.x, y: state.y }];
    var poincare = [];

    for (var i = 0; i < bounces; i++) {
      state = stepStadiumBilliard(state, options);
      trail.push({ x: state.x, y: state.y });
      poincare.push({ s: state.sNorm, sinAlpha: state.sinAlpha });
    }
    return { trail: trail, poincare: poincare, finalState: state };
  }

  var modalEl = null;

  function drawBilliard(canvas, straightHalf) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    ctx.fillStyle = '#090e1a';
    ctx.fillRect(0, 0, w, h);

    var sim = simulateBilliard(220, { straightHalf: straightHalf, radius: 1.0 });

    // Left pane: billiard trajectory
    var cx = w * 0.28;
    var cy = h * 0.5;
    var scale = 65;

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    sim.trail.forEach(function (pt, i) {
      var px = cx + pt.x * scale;
      var py = cy - pt.y * scale;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    // Right pane: Birkhoff Poincare section (s, sin(alpha))
    var rx = w * 0.56;
    var rw = w * 0.40;
    var ry = 24;
    var rh = h - 48;
    ctx.strokeStyle = '#334155';
    ctx.strokeRect(rx, ry, rw, rh);

    ctx.fillStyle = '#f59e0b';
    sim.poincare.forEach(function (p) {
      var px = rx + p.s * rw;
      var py = ry + (1 - (p.sinAlpha + 1) * 0.5) * rh;
      ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
    });
  }

  function openModal() {
    if (typeof document === 'undefined') return;
    if (modalEl) {
      modalEl.classList.add('is-open');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.className = 'cbp-modal is-open';
    modalEl.innerHTML =
      '<div class="cbp-dialog" role="dialog" aria-modal="true" aria-label="Chaotic Billiard Poincare Explorer">' +
      '  <div class="cbp-header">' +
      '    <h2>Bunimovich Stadium &amp; Birkhoff Poincare Section Explorer</h2>' +
      '    <button type="button" class="cbp-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="cbp-controls">' +
      '    <label>Stadium Straight Half-Length: <input type="range" id="cbp-len" min="0" max="1.4" step="0.1" value="0.8"></label>' +
      '  </div>' +
      '  <canvas id="cbp-canvas" width="600" height="260"></canvas>' +
      '</div>';

    document.body.appendChild(modalEl);

    var canvas = modalEl.querySelector('#cbp-canvas');
    var lenEl = modalEl.querySelector('#cbp-len');

    function update() {
      drawBilliard(canvas, parseFloat(lenEl.value));
    }

    lenEl.addEventListener('input', update);
    modalEl.querySelector('.cbp-close').addEventListener('click', closeModal);
    update();
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    reflectVelocity: reflectVelocity,
    stepStadiumBilliard: stepStadiumBilliard,
    simulateBilliard: simulateBilliard,
    openModal: openModal,
    closeModal: closeModal
  };
});
