(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadePollardRhoMillerLab = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DETERMINISTIC_BASES_64 = [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n];

  function gcdBigInt(a, b) {
    var x = a < 0n ? -a : a;
    var y = b < 0n ? -b : b;
    while (y !== 0n) {
      var t = x % y;
      x = y;
      y = t;
    }
    return x;
  }

  function modPow(base, exp, mod) {
    var res = 1n;
    var b = ((base % mod) + mod) % mod;
    var e = exp;
    while (e > 0n) {
      if (e & 1n) res = (res * b) % mod;
      b = (b * b) % mod;
      e >>= 1n;
    }
    return res;
  }

  function millerRabinTrace(inputN) {
    var n = BigInt(inputN);
    if (n < 2n) return { isPrime: false, witness: null, traces: [] };
    if (n === 2n || n === 3n) return { isPrime: true, witness: null, traces: [] };
    if ((n & 1n) === 0n) return { isPrime: false, witness: 2n, traces: [{ base: 2n, result: 'even' }] };

    var d = n - 1n;
    var s = 0;
    while ((d & 1n) === 0n) {
      d >>= 1n;
      s++;
    }

    var traces = [];
    for (var i = 0; i < DETERMINISTIC_BASES_64.length; i++) {
      var a = DETERMINISTIC_BASES_64[i];
      if (a >= n) continue;

      var x = modPow(a, d, n);
      var chain = [x];
      if (x === 1n || x === n - 1n) {
        traces.push({ base: a, chain: chain, passed: true });
        continue;
      }

      var composite = true;
      for (var r = 1; r < s; r++) {
        x = (x * x) % n;
        chain.push(x);
        if (x === n - 1n) {
          composite = false;
          break;
        }
      }

      traces.push({ base: a, chain: chain, passed: !composite });
      if (composite) {
        return { isPrime: false, witness: a, traces: traces };
      }
    }

    return { isPrime: true, witness: null, traces: traces };
  }

  function pollardRhoBrent(inputN) {
    var n = BigInt(inputN);
    if ((n & 1n) === 0n) return { factor: 2n, steps: [] };
    if (n % 3n === 0n) return { factor: 3n, steps: [] };

    for (var c = 1n; c < 64n; c++) {
      var y = 2n;
      var m = 128n;
      var g = 1n;
      var r = 1n;
      var q = 1n;
      var x = y;
      var ys = y;
      var steps = [];

      while (g === 1n) {
        x = y;
        for (var i = 0n; i < r; i++) {
          y = (y * y + c) % n;
        }
        var k = 0n;
        while (k < r && g === 1n) {
          ys = y;
          var lim = m < (r - k) ? m : (r - k);
          for (var j = 0n; j < lim; j++) {
            y = (y * y + c) % n;
            var diff = x > y ? x - y : y - x;
            q = (q * diff) % n;
            if (steps.length < 48) steps.push({ x: x, y: y });
          }
          g = gcdBigInt(q, n);
          k += m;
        }
        r <<= 1n;
      }

      if (g === n) {
        do {
          ys = (ys * ys + c) % n;
          var d = x > ys ? x - ys : ys - x;
          g = gcdBigInt(d, n);
        } while (g === 1n);
      }

      if (g !== n && g > 1n) {
        return { factor: g, steps: steps };
      }
    }
    return { factor: n, steps: [] };
  }

  function factorize(inputN) {
    var n = BigInt(inputN);
    var factors = [];

    function rec(val) {
      if (val <= 1n) return;
      if (millerRabinTrace(val).isPrime) {
        factors.push(val);
        return;
      }
      var res = pollardRhoBrent(val);
      rec(res.factor);
      rec(val / res.factor);
    }

    rec(n);
    factors.sort(function (a, b) { return a < b ? -1 : (a > b ? 1 : 0); });
    return factors;
  }

  var modalEl = null;

  function drawCycleGraph(canvas, steps) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    ctx.fillStyle = '#090e1a';
    ctx.fillRect(0, 0, w, h);

    if (!steps || steps.length === 0) return;
    var cx = w / 2;
    var cy = h / 2;
    var rad = Math.min(w, h) * 0.36;

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.4;
    for (var i = 0; i < steps.length; i++) {
      var a1 = (i / steps.length) * Math.PI * 2;
      var a2 = (((i * 2) % steps.length) / steps.length) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a1) * rad, cy + Math.sin(a1) * rad);
      ctx.lineTo(cx + Math.cos(a2) * rad, cy + Math.sin(a2) * rad);
      ctx.stroke();
    }
  }

  function openModal() {
    if (typeof document === 'undefined') return;
    if (modalEl) {
      modalEl.classList.add('is-open');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.className = 'prm-modal is-open';
    modalEl.innerHTML =
      '<div class="prm-dialog" role="dialog" aria-modal="true" aria-label="Miller-Rabin and Pollard Rho Lab">' +
      '  <div class="prm-header">' +
      '    <h2>Miller-Rabin Witness &amp; Pollard Rho Brent Factorizer</h2>' +
      '    <button type="button" class="prm-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="prm-controls">' +
      '    <input type="text" id="prm-num" value="561" aria-label="Integer to factorize">' +
      '    <button type="button" id="prm-run">Analyze &amp; Factorize</button>' +
      '  </div>' +
      '  <pre id="prm-out"></pre>' +
      '  <canvas id="prm-canvas" width="480" height="200"></canvas>' +
      '</div>';

    document.body.appendChild(modalEl);

    var numEl = modalEl.querySelector('#prm-num');
    var outEl = modalEl.querySelector('#prm-out');
    var canvas = modalEl.querySelector('#prm-canvas');

    function run() {
      try {
        var n = BigInt(numEl.value.trim());
        var mr = millerRabinTrace(n);
        var rho = mr.isPrime ? { factor: n, steps: [] } : pollardRhoBrent(n);
        var facs = factorize(n);
        outEl.textContent =
          'Input: ' + n.toString() + '\n' +
          'Primality: ' + (mr.isPrime ? 'PRIME' : 'COMPOSITE (witness a=' + mr.witness + ')') + '\n' +
          'Prime Factors: ' + facs.map(function (f) { return f.toString(); }).join(' * ');
        drawCycleGraph(canvas, rho.steps);
      } catch (err) {
        outEl.textContent = 'Invalid BigInt: ' + err.message;
      }
    }

    modalEl.querySelector('#prm-run').addEventListener('click', run);
    modalEl.querySelector('.prm-close').addEventListener('click', closeModal);
    run();
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    modPow: modPow,
    millerRabinTrace: millerRabinTrace,
    pollardRhoBrent: pollardRhoBrent,
    factorize: factorize,
    openModal: openModal,
    closeModal: closeModal
  };
});
