(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeBsplineDeboorStudio = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function buildClampedKnots(numCtrlPts, degree) {
    var m = numCtrlPts + degree + 1;
    var knots = new Array(m);
    var interior = numCtrlPts - degree - 1;
    for (var i = 0; i < m; i++) {
      if (i <= degree) {
        knots[i] = 0;
      } else if (i >= numCtrlPts) {
        knots[i] = 1;
      } else {
        knots[i] = (i - degree) / (interior + 1);
      }
    }
    return knots;
  }

  function coxDeBoorBasis(i, p, u, knots) {
    if (p === 0) {
      var uMax = knots[knots.length - 1];
      if (u === uMax && knots[i] < knots[i + 1] && knots[i + 1] === uMax) return 1;
      return u >= knots[i] && u < knots[i + 1] ? 1 : 0;
    }

    var left = 0;
    var d1 = knots[i + p] - knots[i];
    if (d1 > 1e-12) {
      left = ((u - knots[i]) / d1) * coxDeBoorBasis(i, p - 1, u, knots);
    }

    var right = 0;
    var d2 = knots[i + p + 1] - knots[i + 1];
    if (d2 > 1e-12) {
      right = ((knots[i + p + 1] - u) / d2) * coxDeBoorBasis(i + 1, p - 1, u, knots);
    }

    return left + right;
  }

  function evaluateBSpline(u, ctrlPts, knots, degree) {
    var x = 0;
    var y = 0;
    for (var i = 0; i < ctrlPts.length; i++) {
      var b = coxDeBoorBasis(i, degree, u, knots);
      x += b * ctrlPts[i].x;
      y += b * ctrlPts[i].y;
    }
    return { x: x, y: y };
  }

  function insertKnotBoehm(u, ctrlPts, knots, degree) {
    var n = ctrlPts.length - 1;
    var k = degree;
    while (k <= n && !(u >= knots[k] && u < knots[k + 1])) {
      k++;
    }
    if (k > n) k = n;

    var newPts = [];
    for (var i = 0; i <= n + 1; i++) {
      if (i <= k - degree) {
        newPts.push({ x: ctrlPts[i].x, y: ctrlPts[i].y });
      } else if (i >= k + 1) {
        newPts.push({ x: ctrlPts[i - 1].x, y: ctrlPts[i - 1].y });
      } else {
        var denom = knots[i + degree] - knots[i];
        var alpha = denom > 1e-12 ? (u - knots[i]) / denom : 0;
        newPts.push({
          x: (1 - alpha) * ctrlPts[i - 1].x + alpha * ctrlPts[i].x,
          y: (1 - alpha) * ctrlPts[i - 1].y + alpha * ctrlPts[i].y
        });
      }
    }

    var newKnots = knots.slice(0, k + 1).concat([u], knots.slice(k + 1));
    return { ctrlPts: newPts, knots: newKnots };
  }

  var modalEl = null;

  function drawBSplineCanvas(canvas, ctrlPts, knots, degree, activeIdx) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    ctx.fillStyle = '#090e1a';
    ctx.fillRect(0, 0, w, h);

    // Control polygon
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    for (var i = 0; i < ctrlPts.length; i++) {
      if (i === 0) ctx.moveTo(ctrlPts[i].x, ctrlPts[i].y);
      else ctx.lineTo(ctrlPts[i].x, ctrlPts[i].y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // B-Spline curve
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    var steps = 120;
    for (var s = 0; s <= steps; s++) {
      var u = s / steps;
      var pt = evaluateBSpline(u, ctrlPts, knots, degree);
      if (s === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();

    // Control points
    for (var j = 0; j < ctrlPts.length; j++) {
      ctx.fillStyle = j === activeIdx ? '#fde047' : '#f59e0b';
      ctx.beginPath();
      ctx.arc(ctrlPts[j].x, ctrlPts[j].y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function openModal() {
    if (typeof document === 'undefined') return;
    if (modalEl) {
      modalEl.classList.add('is-open');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.className = 'bds-modal is-open';
    modalEl.innerHTML =
      '<div class="bds-dialog" role="dialog" aria-modal="true" aria-label="Cox-de Boor B-Spline Studio">' +
      '  <div class="bds-header">' +
      '    <h2>Non-Uniform B-Spline Cox-de Boor &amp; Knot Insertion Studio</h2>' +
      '    <button type="button" class="bds-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="bds-controls">' +
      '    <label>Degree p: <select id="bds-deg"><option value="1">1</option><option value="2">2</option><option value="3" selected>3</option><option value="4">4</option></select></label>' +
      '    <button type="button" id="bds-insert">Insert Knot (u=0.5)</button>' +
      '    <button type="button" id="bds-reset">Reset</button>' +
      '  </div>' +
      '  <canvas id="bds-canvas" width="580" height="300"></canvas>' +
      '</div>';

    document.body.appendChild(modalEl);

    var canvas = modalEl.querySelector('#bds-canvas');
    var degEl = modalEl.querySelector('#bds-deg');
    var ctrlPts = [
      { x: 60, y: 240 },
      { x: 140, y: 60 },
      { x: 290, y: 250 },
      { x: 430, y: 60 },
      { x: 520, y: 230 }
    ];
    var degree = 3;
    var knots = buildClampedKnots(ctrlPts.length, degree);
    var activeIdx = -1;

    function redraw() {
      drawBSplineCanvas(canvas, ctrlPts, knots, degree, activeIdx);
    }

    degEl.addEventListener('change', function () {
      degree = Math.min(ctrlPts.length - 1, parseInt(degEl.value, 10));
      knots = buildClampedKnots(ctrlPts.length, degree);
      redraw();
    });

    modalEl.querySelector('#bds-insert').addEventListener('click', function () {
      var res = insertKnotBoehm(0.5, ctrlPts, knots, degree);
      ctrlPts = res.ctrlPts;
      knots = res.knots;
      redraw();
    });

    modalEl.querySelector('#bds-reset').addEventListener('click', function () {
      ctrlPts = [
        { x: 60, y: 240 },
        { x: 140, y: 60 },
        { x: 290, y: 250 },
        { x: 430, y: 60 },
        { x: 520, y: 230 }
      ];
      knots = buildClampedKnots(ctrlPts.length, degree);
      redraw();
    });

    canvas.addEventListener('pointerdown', function (evt) {
      var rect = canvas.getBoundingClientRect();
      var px = ((evt.clientX - rect.left) / rect.width) * canvas.width;
      var py = ((evt.clientY - rect.top) / rect.height) * canvas.height;
      for (var i = 0; i < ctrlPts.length; i++) {
        if (Math.hypot(ctrlPts[i].x - px, ctrlPts[i].y - py) <= 12) {
          activeIdx = i;
          canvas.setPointerCapture(evt.pointerId);
          redraw();
          break;
        }
      }
    });

    canvas.addEventListener('pointermove', function (evt) {
      if (activeIdx < 0) return;
      var rect = canvas.getBoundingClientRect();
      ctrlPts[activeIdx].x = Math.max(15, Math.min(canvas.width - 15, ((evt.clientX - rect.left) / rect.width) * canvas.width));
      ctrlPts[activeIdx].y = Math.max(15, Math.min(canvas.height - 15, ((evt.clientY - rect.top) / rect.height) * canvas.height));
      redraw();
    });

    canvas.addEventListener('pointerup', function () {
      activeIdx = -1;
      redraw();
    });

    modalEl.querySelector('.bds-close').addEventListener('click', closeModal);
    redraw();
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    buildClampedKnots: buildClampedKnots,
    coxDeBoorBasis: coxDeBoorBasis,
    evaluateBSpline: evaluateBSpline,
    insertKnotBoehm: insertKnotBoehm,
    openModal: openModal,
    closeModal: closeModal
  };
});
