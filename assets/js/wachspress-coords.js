(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeWachspressCoords = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var EPS = 1e-10;

  function isValidPoint(p) {
    return p && typeof p.x === 'number' && typeof p.y === 'number' &&
      Number.isFinite(p.x) && Number.isFinite(p.y);
  }

  function validatePolygon(polygon) {
    if (!Array.isArray(polygon) || polygon.length < 3) {
      throw new Error('Polygon must be an array of at least 3 vertices.');
    }
    for (var i = 0; i < polygon.length; i++) {
      if (!isValidPoint(polygon[i])) {
        throw new Error('Invalid polygon vertex at index ' + i + '.');
      }
    }
  }

  function cross(ax, ay, bx, by) {
    return ax * by - ay * bx;
  }

  function dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function signedArea2(a, b, c) {
    return cross(b.x - a.x, b.y - a.y, c.x - a.x, c.y - a.y);
  }

  function checkBoundary(polygon, point) {
    var n = polygon.length;
    for (var i = 0; i < n; i++) {
      if (dist(polygon[i], point) <= EPS) {
        var w = new Array(n).fill(0);
        w[i] = 1;
        return w;
      }
    }
    for (var i = 0; i < n; i++) {
      var a = polygon[i];
      var b = polygon[(i + 1) % n];
      var abx = b.x - a.x;
      var aby = b.y - a.y;
      var len2 = abx * abx + aby * aby;
      if (len2 <= EPS * EPS) continue;
      var apx = point.x - a.x;
      var apy = point.y - a.y;
      var c = Math.abs(cross(abx, aby, apx, apy));
      if (c <= EPS * Math.sqrt(len2)) {
        var t = (apx * abx + apy * aby) / len2;
        if (t >= -EPS && t <= 1 + EPS) {
          var tc = Math.max(0, Math.min(1, t));
          var wEdge = new Array(n).fill(0);
          wEdge[i] = 1 - tc;
          wEdge[(i + 1) % n] = tc;
          return wEdge;
        }
      }
    }
    return null;
  }

  function normalizeWeights(raw) {
    var sum = 0;
    for (var i = 0; i < raw.length; i++) {
      sum += raw[i];
    }
    if (!Number.isFinite(sum) || Math.abs(sum) <= EPS) {
      throw new Error('Degenerate weight sum; point may be outside or polygon is degenerate.');
    }
    var out = new Array(raw.length);
    for (var i = 0; i < raw.length; i++) {
      out[i] = raw[i] / sum;
    }
    return out;
  }

  /**
   * Computes generalized Wachspress barycentric coordinates for a convex polygon.
   * @param {Array<{x:number,y:number}>} polygon
   * @param {{x:number,y:number}} point
   * @returns {number[]}
   */
  function computeWachspress(polygon, point) {
    validatePolygon(polygon);
    if (!isValidPoint(point)) {
      throw new Error('Invalid evaluation point.');
    }

    var boundary = checkBoundary(polygon, point);
    if (boundary) return boundary;

    var n = polygon.length;
    var A = new Array(n);
    for (var i = 0; i < n; i++) {
      A[i] = signedArea2(point, polygon[i], polygon[(i + 1) % n]);
      if (Math.abs(A[i]) <= EPS) {
        throw new Error('Point lies on collinear edge extension.');
      }
    }

    var raw = new Array(n);
    for (var i = 0; i < n; i++) {
      var prev = (i - 1 + n) % n;
      var next = (i + 1) % n;
      var B = signedArea2(polygon[prev], polygon[i], polygon[next]);
      raw[i] = B / (A[prev] * A[i]);
    }

    return normalizeWeights(raw);
  }

  /**
   * Computes Floater Mean-Value Coordinates for arbitrary simple polygons (convex or star/concave).
   * @param {Array<{x:number,y:number}>} polygon
   * @param {{x:number,y:number}} point
   * @returns {number[]}
   */
  function computeMeanValue(polygon, point) {
    validatePolygon(polygon);
    if (!isValidPoint(point)) {
      throw new Error('Invalid evaluation point.');
    }

    var boundary = checkBoundary(polygon, point);
    if (boundary) return boundary;

    var n = polygon.length;
    var s = new Array(n);
    var r = new Array(n);
    for (var i = 0; i < n; i++) {
      var dx = polygon[i].x - point.x;
      var dy = polygon[i].y - point.y;
      s[i] = { x: dx, y: dy };
      r[i] = Math.hypot(dx, dy);
    }

    var tanHalf = new Array(n);
    for (var i = 0; i < n; i++) {
      var j = (i + 1) % n;
      var det = cross(s[i].x, s[i].y, s[j].x, s[j].y);
      var dot = s[i].x * s[j].x + s[i].y * s[j].y;
      var denom = r[i] * r[j] + dot;
      if (Math.abs(denom) <= EPS) {
        throw new Error('Degenerate angle denominator in Mean-Value Coordinates.');
      }
      tanHalf[i] = det / denom;
    }

    var raw = new Array(n);
    for (var i = 0; i < n; i++) {
      var prev = (i - 1 + n) % n;
      raw[i] = (tanHalf[prev] + tanHalf[i]) / r[i];
    }

    return normalizeWeights(raw);
  }

  /**
   * Interpolates scalar or vector attributes using barycentric weights.
   * @param {number[]} weights
   * @param {Array<number|number[]>} attributes
   * @returns {number|number[]}
   */
  function interpolateAttributes(weights, attributes) {
    if (!Array.isArray(weights) || !Array.isArray(attributes) || weights.length !== attributes.length) {
      throw new Error('Weights and attributes must have equal length.');
    }
    if (weights.length === 0) return 0;

    if (typeof attributes[0] === 'number') {
      var scalar = 0;
      for (var i = 0; i < weights.length; i++) {
        scalar += weights[i] * attributes[i];
      }
      return scalar;
    }

    var dim = attributes[0].length;
    var vec = new Array(dim).fill(0);
    for (var i = 0; i < weights.length; i++) {
      for (var d = 0; d < dim; d++) {
        vec[d] += weights[i] * attributes[i][d];
      }
    }
    return vec;
  }

  /**
   * Verifies partition of unity and linear precision invariants.
   */
  function verifyInvariants(polygon, point, weights) {
    var sum = 0;
    var rx = 0;
    var ry = 0;
    for (var i = 0; i < polygon.length; i++) {
      sum += weights[i];
      rx += weights[i] * polygon[i].x;
      ry += weights[i] * polygon[i].y;
    }
    var unityError = Math.abs(sum - 1);
    var linearError = Math.hypot(rx - point.x, ry - point.y);
    return {
      sumWeights: sum,
      unityError: unityError,
      reconstructed: { x: rx, y: ry },
      linearError: linearError,
      valid: unityError < 1e-8 && linearError < 1e-8
    };
  }

  var PRESETS = {
    pentagon: [
      { x: 220, y: 50 },
      { x: 375, y: 155 },
      { x: 315, y: 330 },
      { x: 125, y: 330 },
      { x: 65, y: 155 }
    ],
    star: [
      { x: 220, y: 40 },
      { x: 265, y: 150 },
      { x: 385, y: 155 },
      { x: 290, y: 225 },
      { x: 325, y: 340 },
      { x: 220, y: 270 },
      { x: 115, y: 340 },
      { x: 150, y: 225 },
      { x: 55, y: 155 },
      { x: 175, y: 150 }
    ],
    hexagon: [
      { x: 140, y: 65 },
      { x: 300, y: 65 },
      { x: 375, y: 195 },
      { x: 300, y: 325 },
      { x: 140, y: 325 },
      { x: 65, y: 195 }
    ]
  };

  var VERTEX_COLORS = [
    [239, 68, 68],
    [245, 158, 11],
    [16, 185, 129],
    [59, 130, 246],
    [139, 92, 246],
    [236, 72, 153],
    [20, 184, 166],
    [249, 115, 22],
    [99, 102, 241],
    [34, 197, 94]
  ];

  function mount(container, options) {
    if (typeof document === 'undefined' || !container) {
      return null;
    }

    var opts = options || {};
    var mode = opts.mode === 'wachspress' ? 'wachspress' : 'mvc';
    var presetKey = opts.preset && PRESETS[opts.preset] ? opts.preset : 'pentagon';
    var polygon = PRESETS[presetKey].map(function (p) { return { x: p.x, y: p.y }; });
    var samplePoint = { x: 220, y: 195 };
    var dragging = null;

    container.innerHTML = '';
    var rootEl = document.createElement('div');
    rootEl.className = 'wpc-root';

    var header = document.createElement('div');
    header.className = 'wpc-header';
    header.innerHTML =
      '<div class="wpc-title">Generalized Barycentric Coordinates</div>' +
      '<div class="wpc-controls">' +
      '  <label class="wpc-label">Method ' +
      '    <select class="wpc-select" data-role="mode">' +
      '      <option value="mvc">Mean-Value (MVC)</option>' +
      '      <option value="wachspress">Wachspress (Convex)</option>' +
      '    </select>' +
      '  </label>' +
      '  <label class="wpc-label">Polygon ' +
      '    <select class="wpc-select" data-role="preset">' +
      '      <option value="pentagon">Convex Pentagon</option>' +
      '      <option value="hexagon">Convex Hexagon</option>' +
      '      <option value="star">Star Polygon (MVC)</option>' +
      '    </select>' +
      '  </label>' +
      '</div>';

    var body = document.createElement('div');
    body.className = 'wpc-body';

    var canvas = document.createElement('canvas');
    canvas.className = 'wpc-canvas';
    canvas.width = 440;
    canvas.height = 380;

    var sidebar = document.createElement('div');
    sidebar.className = 'wpc-sidebar';

    var statsEl = document.createElement('div');
    statsEl.className = 'wpc-stats';

    var weightsEl = document.createElement('div');
    weightsEl.className = 'wpc-weights';

    sidebar.appendChild(statsEl);
    sidebar.appendChild(weightsEl);
    body.appendChild(canvas);
    body.appendChild(sidebar);
    rootEl.appendChild(header);
    rootEl.appendChild(body);
    container.appendChild(rootEl);

    var modeSelect = header.querySelector('[data-role="mode"]');
    var presetSelect = header.querySelector('[data-role="preset"]');
    modeSelect.value = mode;
    presetSelect.value = presetKey;

    var ctx = canvas.getContext('2d');

    function render() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      ctx.beginPath();
      ctx.moveTo(polygon[0].x, polygon[0].y);
      for (var i = 1; i < polygon.length; i++) {
        ctx.lineTo(polygon[i].x, polygon[i].y);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(59, 130, 246, 0.12)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#3b82f6';
      ctx.stroke();

      var weights = null;
      var errMsg = '';
      try {
        weights = mode === 'wachspress'
          ? computeWachspress(polygon, samplePoint)
          : computeMeanValue(polygon, samplePoint);
      } catch (e) {
        errMsg = e.message;
      }

      if (weights) {
        for (var i = 0; i < polygon.length; i++) {
          ctx.beginPath();
          ctx.moveTo(samplePoint.x, samplePoint.y);
          ctx.lineTo(polygon[i].x, polygon[i].y);
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }

      for (var i = 0; i < polygon.length; i++) {
        var col = VERTEX_COLORS[i % VERTEX_COLORS.length];
        ctx.beginPath();
        ctx.arc(polygon[i].x, polygon[i].y, 7, 0, Math.PI * 2);
        ctx.fillStyle = 'rgb(' + col[0] + ',' + col[1] + ',' + col[2] + ')';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#0f172a';
        ctx.stroke();
      }

      var sampleColor = '#f8fafc';
      if (weights) {
        var attrs = polygon.map(function (_, idx) {
          return VERTEX_COLORS[idx % VERTEX_COLORS.length];
        });
        var rgb = interpolateAttributes(weights, attrs);
        sampleColor = 'rgb(' + Math.round(rgb[0]) + ',' + Math.round(rgb[1]) + ',' + Math.round(rgb[2]) + ')';
      }

      ctx.beginPath();
      ctx.arc(samplePoint.x, samplePoint.y, 9, 0, Math.PI * 2);
      ctx.fillStyle = sampleColor;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      if (weights) {
        var inv = verifyInvariants(polygon, samplePoint, weights);
        statsEl.innerHTML =
          '<div><strong>Sum(w_i):</strong> ' + inv.sumWeights.toFixed(8) + '</div>' +
          '<div><strong>Linear Error:</strong> ' + inv.linearError.toExponential(2) + '</div>' +
          '<div><strong>Point:</strong> (' + samplePoint.x.toFixed(1) + ', ' + samplePoint.y.toFixed(1) + ')</div>';

        weightsEl.innerHTML = weights.map(function (w, idx) {
          var pct = Math.max(0, Math.min(100, w * 100));
          var col = VERTEX_COLORS[idx % VERTEX_COLORS.length];
          return '<div class="wpc-weight-row">' +
            '<span class="wpc-w-label">v' + idx + '</span>' +
            '<div class="wpc-w-track"><div class="wpc-w-fill" style="width:' + pct.toFixed(1) +
            '%;background:rgb(' + col[0] + ',' + col[1] + ',' + col[2] + ')"></div></div>' +
            '<span class="wpc-w-val">' + w.toFixed(3) + '</span>' +
            '</div>';
        }).join('');
      } else {
        statsEl.innerHTML = '<div class="wpc-error">' + errMsg + '</div>';
        weightsEl.innerHTML = '';
      }
    }

    function getPointerPos(evt) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: (evt.clientX - rect.left) * (canvas.width / rect.width),
        y: (evt.clientY - rect.top) * (canvas.height / rect.height)
      };
    }

    canvas.addEventListener('pointerdown', function (evt) {
      var pos = getPointerPos(evt);
      if (dist(pos, samplePoint) <= 14) {
        dragging = { type: 'sample' };
        return;
      }
      for (var i = 0; i < polygon.length; i++) {
        if (dist(pos, polygon[i]) <= 12) {
          dragging = { type: 'vertex', index: i };
          return;
        }
      }
      samplePoint = pos;
      render();
    });

    canvas.addEventListener('pointermove', function (evt) {
      if (!dragging) return;
      var pos = getPointerPos(evt);
      pos.x = Math.max(12, Math.min(canvas.width - 12, pos.x));
      pos.y = Math.max(12, Math.min(canvas.height - 12, pos.y));
      if (dragging.type === 'sample') {
        samplePoint = pos;
      } else {
        polygon[dragging.index] = pos;
      }
      render();
    });

    window.addEventListener('pointerup', function () {
      dragging = null;
    });

    modeSelect.addEventListener('change', function () {
      mode = modeSelect.value;
      render();
    });

    presetSelect.addEventListener('change', function () {
      presetKey = presetSelect.value;
      polygon = PRESETS[presetKey].map(function (p) { return { x: p.x, y: p.y }; });
      samplePoint = { x: 220, y: 195 };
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
    computeWachspress: computeWachspress,
    computeMeanValue: computeMeanValue,
    interpolateAttributes: interpolateAttributes,
    verifyInvariants: verifyInvariants,
    mount: mount
  };
}));
