(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeWelzlMinDisc = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function circleFrom2(a, b) {
    var cx = 0.5 * (a.x + b.x);
    var cy = 0.5 * (a.y + b.y);
    var r = 0.5 * Math.hypot(a.x - b.x, a.y - b.y);
    return { x: cx, y: cy, r: r, boundary: [a, b] };
  }

  function circleFrom3(a, b, c) {
    var d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
    if (Math.abs(d) < 1e-12) {
      var c1 = circleFrom2(a, b);
      var c2 = circleFrom2(b, c);
      var c3 = circleFrom2(a, c);
      var best = c1.r >= c2.r ? c1 : c2;
      return c3.r >= best.r ? c3 : best;
    }
    var a2 = a.x * a.x + a.y * a.y;
    var b2 = b.x * b.x + b.y * b.y;
    var c2_ = c.x * c.x + c.y * c.y;
    var ux = (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2_ * (a.y - b.y)) / d;
    var uy = (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2_ * (b.x - a.x)) / d;
    var r = Math.hypot(ux - a.x, uy - a.y);
    return { x: ux, y: uy, r: r, boundary: [a, b, c] };
  }

  function isInside(circle, p) {
    return Math.hypot(p.x - circle.x, p.y - circle.y) <= circle.r + 1e-9;
  }

  function trivialCircle(R) {
    if (R.length === 0) return { x: 0, y: 0, r: 0, boundary: [] };
    if (R.length === 1) return { x: R[0].x, y: R[0].y, r: 0, boundary: [R[0]] };
    if (R.length === 2) return circleFrom2(R[0], R[1]);
    return circleFrom3(R[0], R[1], R[2]);
  }

  function fisherYatesShuffle(arr, seed) {
    var out = arr.slice();
    var s = seed || 1337;
    function nextRand() {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 0x100000000;
    }
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(nextRand() * (i + 1));
      var tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function welzlMinDisc(points, seed) {
    if (!Array.isArray(points) || points.length === 0) {
      return { x: 0, y: 0, r: 0, boundary: [] };
    }
    var pts = fisherYatesShuffle(points, seed);

    function recurse(n, R) {
      if (n === 0 || R.length === 3) {
        return trivialCircle(R);
      }
      var p = pts[n - 1];
      var d = recurse(n - 1, R);
      if (isInside(d, p)) {
        return d;
      }
      return recurse(n - 1, R.concat([p]));
    }

    return recurse(pts.length, []);
  }

  var modalEl = null;

  function drawDisc(canvas, points, disc) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    ctx.fillStyle = '#090e1a';
    ctx.fillRect(0, 0, w, h);

    if (disc.r > 0) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(disc.x, disc.y, disc.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    points.forEach(function (pt) {
      var isB = disc.boundary.indexOf(pt) !== -1;
      ctx.fillStyle = isB ? '#f59e0b' : '#22c55e';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, isB ? 6 : 4, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function openModal() {
    if (typeof document === 'undefined') return;
    if (modalEl) {
      modalEl.classList.add('is-open');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.className = 'wmd-modal is-open';
    modalEl.innerHTML =
      '<div class="wmd-dialog" role="dialog" aria-modal="true" aria-label="Welzl Minimal Enclosing Disc">' +
      '  <div class="wmd-header">' +
      '    <h2>Welzl Expected O(n) Minimal Enclosing Disc</h2>' +
      '    <button type="button" class="wmd-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="wmd-toolbar">' +
      '    <span id="wmd-info">Click canvas to add points</span>' +
      '    <button type="button" id="wmd-reset">Reset Points</button>' +
      '  </div>' +
      '  <canvas id="wmd-canvas" width="560" height="300"></canvas>' +
      '</div>';

    document.body.appendChild(modalEl);

    var canvas = modalEl.querySelector('#wmd-canvas');
    var infoEl = modalEl.querySelector('#wmd-info');
    var points = [
      { x: 180, y: 120 },
      { x: 320, y: 90 },
      { x: 360, y: 210 },
      { x: 220, y: 230 },
      { x: 270, y: 155 }
    ];

    function update() {
      var disc = welzlMinDisc(points, 42);
      infoEl.textContent = 'Points: ' + points.length + ' | Radius: ' + disc.r.toFixed(1) + ' | Boundary |R|: ' + disc.boundary.length;
      drawDisc(canvas, points, disc);
    }

    canvas.addEventListener('click', function (evt) {
      var rect = canvas.getBoundingClientRect();
      points.push({
        x: ((evt.clientX - rect.left) / rect.width) * canvas.width,
        y: ((evt.clientY - rect.top) / rect.height) * canvas.height
      });
      update();
    });

    modalEl.querySelector('#wmd-reset').addEventListener('click', function () {
      points = [
        { x: 180, y: 120 },
        { x: 320, y: 90 },
        { x: 360, y: 210 },
        { x: 220, y: 230 },
        { x: 270, y: 155 }
      ];
      update();
    });

    modalEl.querySelector('.wmd-close').addEventListener('click', closeModal);
    update();
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    circleFrom2: circleFrom2,
    circleFrom3: circleFrom3,
    isInside: isInside,
    welzlMinDisc: welzlMinDisc,
    openModal: openModal,
    closeModal: closeModal
  };
});
