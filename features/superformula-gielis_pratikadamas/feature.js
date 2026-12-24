(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeSuperformulaGielis = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var PRESETS = {
    circle: { m: 4, n1: 2, n2: 2, n3: 2, a: 1, b: 1 },
    starfish: { m: 5, n1: 0.3, n2: 1.7, n3: 1.7, a: 1, b: 1 },
    botanical: { m: 8, n1: 1, n2: 1, n3: 1, a: 1, b: 1 },
    squircle: { m: 4, n1: 6, n2: 6, n3: 6, a: 1, b: 1 }
  };

  function validateParams(params) {
    if (!params || typeof params !== 'object') {
      throw new Error('Parameters must be an object.');
    }
    var keys = ['m', 'n1', 'n2', 'n3', 'a', 'b'];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (typeof params[k] !== 'number' || !Number.isFinite(params[k])) {
        throw new Error('Parameter "' + k + '" must be a finite number.');
      }
    }
    if (params.a <= 0 || params.b <= 0) {
      throw new Error('Parameters "a" and "b" must be strictly positive.');
    }
    if (Math.abs(params.n1) < 1e-12) {
      throw new Error('Parameter "n1" cannot be zero.');
    }
  }

  /**
   * Evaluates Gielis 2D Superformula radius r(phi).
   */
  function evaluateRadius(phi, params) {
    if (typeof phi !== 'number' || !Number.isFinite(phi)) {
      throw new Error('Angle phi must be a finite number.');
    }
    validateParams(params);

    var angle = (params.m * phi) / 4;
    var t1 = Math.pow(Math.abs(Math.cos(angle) / params.a), params.n2);
    var t2 = Math.pow(Math.abs(Math.sin(angle) / params.b), params.n3);
    var sum = t1 + t2;

    if (!Number.isFinite(sum) || sum <= 1e-15) {
      return 0;
    }
    var r = Math.pow(sum, -1 / params.n1);
    return Number.isFinite(r) ? r : 0;
  }

  /**
   * Samples the closed 2D superformula curve over [0, 2*PI).
   */
  function sampleCurve(params, steps) {
    validateParams(params);
    var count = typeof steps === 'number' && steps >= 8 ? Math.floor(steps) : 360;
    var points = new Array(count);
    var radii = new Array(count);
    var twoPi = Math.PI * 2;

    for (var i = 0; i < count; i++) {
      var phi = (i / count) * twoPi;
      var r = evaluateRadius(phi, params);
      radii[i] = r;
      points[i] = {
        x: r * Math.cos(phi),
        y: r * Math.sin(phi)
      };
    }

    return { points: points, radii: radii };
  }

  /**
   * Computes discrete shoelace area, arc perimeter, and signed curvature extrema.
   */
  function computeMetrics(points) {
    if (!Array.isArray(points) || points.length < 3) {
      throw new Error('At least 3 points are required to compute metrics.');
    }

    var n = points.length;
    var area2 = 0;
    var perimeter = 0;
    var minCurvature = Infinity;
    var maxCurvature = -Infinity;

    for (var i = 0; i < n; i++) {
      var pPrev = points[(i - 1 + n) % n];
      var pCurr = points[i];
      var pNext = points[(i + 1) % n];

      area2 += pCurr.x * pNext.y - pNext.x * pCurr.y;
      var segLen = Math.hypot(pNext.x - pCurr.x, pNext.y - pCurr.y);
      perimeter += segLen;

      var ax = pCurr.x - pPrev.x;
      var ay = pCurr.y - pPrev.y;
      var bx = pNext.x - pCurr.x;
      var by = pNext.y - pCurr.y;
      var cx = pNext.x - pPrev.x;
      var cy = pNext.y - pPrev.y;

      var lenA = Math.hypot(ax, ay);
      var lenB = Math.hypot(bx, by);
      var lenC = Math.hypot(cx, cy);
      var denom = lenA * lenB * lenC;
      if (denom > 1e-12) {
        var crossVal = ax * by - ay * bx;
        var kappa = (2 * crossVal) / denom;
        if (kappa < minCurvature) minCurvature = kappa;
        if (kappa > maxCurvature) maxCurvature = kappa;
      }
    }

    if (!Number.isFinite(minCurvature)) minCurvature = 0;
    if (!Number.isFinite(maxCurvature)) maxCurvature = 0;

    return {
      area: Math.abs(area2) * 0.5,
      perimeter: perimeter,
      minCurvature: minCurvature,
      maxCurvature: maxCurvature
    };
  }

  function mount(container, options) {
    if (typeof document === 'undefined' || !container) {
      return null;
    }

    var opts = options || {};
    var presetKey = opts.preset && PRESETS[opts.preset] ? opts.preset : 'starfish';
    var params = Object.assign({}, PRESETS[presetKey]);

    container.innerHTML = '';
    var rootEl = document.createElement('div');
    rootEl.className = 'sfg-root';
    rootEl.innerHTML =
      '<div class="sfg-header">' +
      '  <div class="sfg-title">Gielis 2D Superformula Evaluator</div>' +
      '  <label class="sfg-label">Preset ' +
      '    <select class="sfg-select" data-role="preset">' +
      '      <option value="starfish">Starfish (m=5)</option>' +
      '      <option value="botanical">Botanical (m=8)</option>' +
      '      <option value="squircle">Squircle (m=4)</option>' +
      '      <option value="circle">Unit Circle</option>' +
      '    </select>' +
      '  </label>' +
      '</div>' +
      '<div class="sfg-body">' +
      '  <canvas class="sfg-canvas" width="340" height="340"></canvas>' +
      '  <div class="sfg-sidebar">' +
      '    <div class="sfg-sliders"></div>' +
      '    <div class="sfg-metrics"></div>' +
      '  </div>' +
      '</div>';

    container.appendChild(rootEl);

    var canvas = rootEl.querySelector('.sfg-canvas');
    var ctx = canvas.getContext('2d');
    var presetSelect = rootEl.querySelector('[data-role="preset"]');
    var slidersEl = rootEl.querySelector('.sfg-sliders');
    var metricsEl = rootEl.querySelector('.sfg-metrics');
    presetSelect.value = presetKey;

    var sliderDefs = [
      { key: 'm', min: 1, max: 16, step: 1 },
      { key: 'n1', min: 0.2, max: 10, step: 0.1 },
      { key: 'n2', min: 0.2, max: 10, step: 0.1 },
      { key: 'n3', min: 0.2, max: 10, step: 0.1 }
    ];

    slidersEl.innerHTML = sliderDefs.map(function (d) {
      return '<label class="sfg-slider-row">' +
        '<span class="sfg-s-key">' + d.key + '</span>' +
        '<input type="range" data-key="' + d.key + '" min="' + d.min + '" max="' + d.max + '" step="' + d.step + '" value="' + params[d.key] + '">' +
        '<span class="sfg-s-val" data-val="' + d.key + '">' + params[d.key] + '</span>' +
        '</label>';
    }).join('');

    function render() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      var sampled = sampleCurve(params, 360);
      var pts = sampled.points;
      var metrics = computeMetrics(pts);

      var maxR = 1;
      for (var i = 0; i < sampled.radii.length; i++) {
        if (sampled.radii[i] > maxR) maxR = sampled.radii[i];
      }
      var scale = (canvas.width * 0.4) / maxR;
      var cx = canvas.width / 2;
      var cy = canvas.height / 2;

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, cy);
      ctx.lineTo(canvas.width, cy);
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, canvas.height);
      ctx.stroke();

      ctx.beginPath();
      for (var j = 0; j < pts.length; j++) {
        var px = cx + pts[j].x * scale;
        var py = cy - pts[j].y * scale;
        if (j === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#10b981';
      ctx.stroke();

      metricsEl.innerHTML =
        '<div><strong>Area:</strong> ' + metrics.area.toFixed(4) + '</div>' +
        '<div><strong>Perimeter:</strong> ' + metrics.perimeter.toFixed(4) + '</div>' +
        '<div><strong>Min Curvature:</strong> ' + metrics.minCurvature.toFixed(3) + '</div>' +
        '<div><strong>Max Curvature:</strong> ' + metrics.maxCurvature.toFixed(3) + '</div>';
    }

    slidersEl.addEventListener('input', function (evt) {
      var key = evt.target.getAttribute('data-key');
      if (!key) return;
      params[key] = parseFloat(evt.target.value);
      slidersEl.querySelector('[data-val="' + key + '"]').textContent = params[key];
      render();
    });

    presetSelect.addEventListener('change', function () {
      params = Object.assign({}, PRESETS[presetSelect.value]);
      sliderDefs.forEach(function (d) {
        slidersEl.querySelector('[data-key="' + d.key + '"]').value = params[d.key];
        slidersEl.querySelector('[data-val="' + d.key + '"]').textContent = params[d.key];
      });
      render();
    });

    render();

    return {
      render: render,
      destroy: function () {
        container.innerHTML = '';
      }
    };
  }

  return {
    PRESETS: PRESETS,
    evaluateRadius: evaluateRadius,
    sampleCurve: sampleCurve,
    computeMetrics: computeMetrics,
    mount: mount
  };
}));
