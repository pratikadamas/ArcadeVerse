/**
 * Spirograph Epitrochoid & Hypotrochoid Gear Geometry Studio
 * Pure Vanilla JS parametric roulette curve generator with GCD periodicity and SVG exporter.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SpirographStudio = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function gcd(a, b) {
    a = Math.abs(Math.round(a));
    b = Math.abs(Math.round(b));
    while (b) {
      var t = b;
      b = a % b;
      a = t;
    }
    return a || 1;
  }

  function calculatePeriod(R, r) {
    var intR = Math.round(R);
    var intR_inner = Math.round(r);
    var d = gcd(intR, intR_inner);
    var rotations = intR_inner / d;
    return rotations * 2 * Math.PI;
  }

  function getHypotrochoidPoint(R, r, d, theta) {
    var diff = R - r;
    var ratio = diff / r;
    var x = diff * Math.cos(theta) + d * Math.cos(ratio * theta);
    var y = diff * Math.sin(theta) - d * Math.sin(ratio * theta);
    return { x: x, y: y };
  }

  function getEpitrochoidPoint(R, r, d, theta) {
    var sum = R + r;
    var ratio = sum / r;
    var x = sum * Math.cos(theta) - d * Math.cos(ratio * theta);
    var y = sum * Math.sin(theta) - d * Math.sin(ratio * theta);
    return { x: x, y: y };
  }

  function getPoint(mode, R, r, d, theta) {
    if (mode === 'epitrochoid') {
      return getEpitrochoidPoint(R, r, d, theta);
    }
    return getHypotrochoidPoint(R, r, d, theta);
  }

  function calculateBounds(mode, R, r, d, steps) {
    steps = steps || 360;
    var maxTheta = calculatePeriod(R, r);
    var minX = Infinity, maxX = -Infinity;
    var minY = Infinity, maxY = -Infinity;
    var stepSize = maxTheta / steps;

    for (var i = 0; i <= steps; i++) {
      var pt = getPoint(mode, R, r, d, i * stepSize);
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }

    return {
      minX: minX,
      maxX: maxX,
      minY: minY,
      maxY: maxY,
      width: maxX - minX,
      height: maxY - minY
    };
  }

  function generateSvgPath(mode, R, r, d, totalSteps) {
    totalSteps = totalSteps || 1000;
    var maxTheta = calculatePeriod(R, r);
    var dTheta = maxTheta / totalSteps;
    var pathData = [];

    for (var i = 0; i <= totalSteps; i++) {
      var theta = i * dTheta;
      var pt = getPoint(mode, R, r, d, theta);
      var cmd = (i === 0) ? 'M' : 'L';
      pathData.push(cmd + ' ' + pt.x.toFixed(2) + ' ' + pt.y.toFixed(2));
    }

    pathData.push('Z');
    return pathData.join(' ');
  }

  function exportStandaloneSvg(mode, R, r, d, strokeColor, strokeWidth) {
    strokeColor = strokeColor || '#38bdf8';
    strokeWidth = strokeWidth || 1.5;

    var bounds = calculateBounds(mode, R, r, d, 500);
    var pad = Math.max(10, bounds.width * 0.05);
    var viewBox = [
      (bounds.minX - pad).toFixed(2),
      (bounds.minY - pad).toFixed(2),
      (bounds.width + pad * 2).toFixed(2),
      (bounds.height + pad * 2).toFixed(2)
    ].join(' ');

    var dAttr = generateSvgPath(mode, R, r, d, 1200);

    return [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + viewBox + '" width="600" height="600">',
      '  <rect x="' + (bounds.minX - pad).toFixed(2) + '" y="' + (bounds.minY - pad).toFixed(2) + '" width="' + (bounds.width + pad * 2).toFixed(2) + '" height="' + (bounds.height + pad * 2).toFixed(2) + '" fill="#05070a"/>',
      '  <path d="' + dAttr + '" fill="none" stroke="' + strokeColor + '" stroke-width="' + strokeWidth + '" stroke-linejoin="round" stroke-linecap="round"/>',
      '</svg>'
    ].join('\n');
  }

  function SpirographStudio(options) {
    this.options = Object.assign({
      mode: 'hypotrochoid',
      R: 120,
      r: 80,
      d: 50,
      speed: 0.05,
      showGears: true,
      color: '#38bdf8',
      container: null
    }, options);

    this.currentTheta = 0;
    this.maxTheta = calculatePeriod(this.options.R, this.options.r);
    this.isRunning = false;
    this.points = [];
    this.animationId = null;

    if (this.options.container && typeof document !== 'undefined') {
      this.initDom();
    }
  }

  SpirographStudio.prototype.setParams = function (R, r, d, mode) {
    if (R !== undefined) this.options.R = Number(R);
    if (r !== undefined) this.options.r = Number(r);
    if (d !== undefined) this.options.d = Number(d);
    if (mode !== undefined) this.options.mode = mode;

    this.maxTheta = calculatePeriod(this.options.R, this.options.r);
    this.reset();
  };

  SpirographStudio.prototype.reset = function () {
    this.currentTheta = 0;
    this.points = [];
    if (this.ctx) {
      this.drawFrame();
    }
  };

  SpirographStudio.prototype.step = function (deltaTheta) {
    var dt = deltaTheta || this.options.speed;
    var targetTheta = this.currentTheta + dt;
    var finished = false;

    if (targetTheta >= this.maxTheta) {
      targetTheta = this.maxTheta;
      finished = true;
    }

    var subSteps = 5;
    var stepSize = (targetTheta - this.currentTheta) / subSteps;
    for (var i = 1; i <= subSteps; i++) {
      var t = this.currentTheta + i * stepSize;
      var pt = getPoint(this.options.mode, this.options.R, this.options.r, this.options.d, t);
      this.points.push(pt);
    }

    this.currentTheta = targetTheta;
    return finished;
  };

  SpirographStudio.prototype.drawFrame = function () {
    if (!this.ctx || !this.canvas) return;

    var ctx = this.ctx;
    var width = this.canvas.width;
    var height = this.canvas.height;
    var cx = width / 2;
    var cy = height / 2;

    ctx.fillStyle = '#05070a';
    ctx.fillRect(0, 0, width, height);

    // Coordinate grid subtle lines
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, height);
    ctx.moveTo(0, cy);
    ctx.lineTo(width, cy);
    ctx.stroke();

    var R = this.options.R;
    var r = this.options.r;
    var d = this.options.d;
    var mode = this.options.mode;

    // Optional gears overlay
    if (this.options.showGears) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.lineWidth = 1.5;

      // Fixed gear
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.stroke();

      // Rolling gear center
      var centerDist = (mode === 'epitrochoid') ? (R + r) : (R - r);
      var gearCenterX = cx + centerDist * Math.cos(this.currentTheta);
      var gearCenterY = cy + centerDist * Math.sin(this.currentTheta);

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.3)';
      ctx.beginPath();
      ctx.arc(gearCenterX, gearCenterY, r, 0, Math.PI * 2);
      ctx.stroke();

      // Arm line to pen
      var currentPt = getPoint(mode, R, r, d, this.currentTheta);
      var penX = cx + currentPt.x;
      var penY = cy + currentPt.y;

      ctx.strokeStyle = 'rgba(244, 63, 94, 0.5)';
      ctx.beginPath();
      ctx.moveTo(gearCenterX, gearCenterY);
      ctx.lineTo(penX, penY);
      ctx.stroke();

      // Pen dot
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(penX, penY, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Render path
    if (this.points.length > 1) {
      ctx.strokeStyle = this.options.color;
      ctx.lineWidth = 1.5;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + this.points[0].x, cy + this.points[0].y);

      for (var p = 1; p < this.points.length; p++) {
        ctx.lineTo(cx + this.points[p].x, cy + this.points[p].y);
      }
      ctx.stroke();
    }
  };

  SpirographStudio.prototype.start = function () {
    if (this.isRunning) return;
    this.isRunning = true;
    var self = this;

    function loop() {
      if (!self.isRunning) return;
      var finished = self.step();
      self.drawFrame();

      if (finished) {
        self.isRunning = false;
        if (self.statusEl) {
          self.statusEl.textContent = 'Curve Completed (Closed Period Reached)';
        }
      } else {
        self.animationId = requestAnimationFrame(loop);
      }
    }

    this.animationId = requestAnimationFrame(loop);
  };

  SpirographStudio.prototype.stop = function () {
    this.isRunning = false;
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }
  };

  SpirographStudio.prototype.initDom = function () {
    var c = this.options.container;
    c.innerHTML = [
      '<div class="spirograph-studio-container">',
      '  <div class="spirograph-header">',
      '    <h2>Spirograph Geometry Studio</h2>',
      '    <span class="spirograph-badge">Parametric Engine</span>',
      '  </div>',
      '  <div class="spirograph-layout">',
      '    <div class="spirograph-canvas-wrapper">',
      '      <canvas class="spirograph-canvas" width="600" height="600"></canvas>',
      '      <div class="spirograph-status-bar">',
      '        <span class="spiro-status-txt">Ready</span>',
      '        <span class="spiro-period-txt">Period: --</span>',
      '      </div>',
      '    </div>',
      '    <div class="spirograph-controls-panel">',
      '      <div class="spirograph-control-group">',
      '        <label>Mode</label>',
      '        <div class="spirograph-mode-tabs">',
      '          <button class="spirograph-mode-btn active" data-mode="hypotrochoid">Hypotrochoid</button>',
      '          <button class="spirograph-mode-btn" data-mode="epitrochoid">Epitrochoid</button>',
      '        </div>',
      '      </div>',
      '      <div class="spirograph-control-group">',
      '        <label>Fixed Ring (R): <span class="val" id="spiro-val-R">120</span></label>',
      '        <input type="range" class="spirograph-range" id="spiro-input-R" min="40" max="220" value="120">',
      '      </div>',
      '      <div class="spirograph-control-group">',
      '        <label>Rolling Gear (r): <span class="val" id="spiro-val-r">80</span></label>',
      '        <input type="range" class="spirograph-range" id="spiro-input-r" min="10" max="180" value="80">',
      '      </div>',
      '      <div class="spirograph-control-group">',
      '        <label>Pen Hole (d): <span class="val" id="spiro-val-d">50</span></label>',
      '        <input type="range" class="spirograph-range" id="spiro-input-d" min="5" max="150" value="50">',
      '      </div>',
      '      <div class="spirograph-control-group">',
      '        <label class="spirograph-checkbox-label">',
      '          <input type="checkbox" id="spiro-check-gears" checked>',
      '          Show Gear & Pen Overlay',
      '        </label>',
      '      </div>',
      '      <div class="spirograph-actions">',
      '        <button class="spirograph-btn spirograph-btn-primary" id="spiro-btn-play">Play</button>',
      '        <button class="spirograph-btn spirograph-btn-secondary" id="spiro-btn-reset">Reset</button>',
      '        <button class="spirograph-btn spirograph-btn-download" id="spiro-btn-download">Download SVG</button>',
      '      </div>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join('\n');

    this.canvas = c.querySelector('.spirograph-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.statusEl = c.querySelector('.spiro-status-txt');
    this.periodEl = c.querySelector('.spiro-period-txt');

    var self = this;
    var btnPlay = c.querySelector('#spiro-btn-play');
    var btnReset = c.querySelector('#spiro-btn-reset');
    var btnDownload = c.querySelector('#spiro-btn-download');
    var inputR = c.querySelector('#spiro-input-R');
    var inputr = c.querySelector('#spiro-input-r');
    var inputd = c.querySelector('#spiro-input-d');
    var checkGears = c.querySelector('#spiro-check-gears');
    var modeBtns = c.querySelectorAll('.spirograph-mode-btn');

    btnPlay.addEventListener('click', function () {
      if (self.isRunning) {
        self.stop();
        btnPlay.textContent = 'Play';
      } else {
        self.start();
        btnPlay.textContent = 'Pause';
      }
    });

    btnReset.addEventListener('click', function () {
      self.stop();
      btnPlay.textContent = 'Play';
      self.reset();
      if (self.statusEl) self.statusEl.textContent = 'Reset';
    });

    btnDownload.addEventListener('click', function () {
      var svgStr = exportStandaloneSvg(self.options.mode, self.options.R, self.options.r, self.options.d);
      var blob = new Blob([svgStr], { type: 'image/svg+xml' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'spirograph-' + self.options.mode + '.svg';
      a.click();
      URL.revokeObjectURL(url);
    });

    function updateParams() {
      self.setParams(inputR.value, inputr.value, inputd.value, self.options.mode);
      c.querySelector('#spiro-val-R').textContent = inputR.value;
      c.querySelector('#spiro-val-r').textContent = inputr.value;
      c.querySelector('#spiro-val-d').textContent = inputd.value;
      if (self.periodEl) {
        self.periodEl.textContent = 'Period: ' + (self.maxTheta / Math.PI).toFixed(2) + 'pi';
      }
    }

    inputR.addEventListener('input', updateParams);
    inputr.addEventListener('input', updateParams);
    inputd.addEventListener('input', updateParams);

    checkGears.addEventListener('change', function () {
      self.options.showGears = checkGears.checked;
      self.drawFrame();
    });

    modeBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        modeBtns.forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        self.options.mode = btn.dataset.mode;
        updateParams();
      });
    });

    updateParams();
    this.drawFrame();
  };

  return {
    gcd: gcd,
    calculatePeriod: calculatePeriod,
    getHypotrochoidPoint: getHypotrochoidPoint,
    getEpitrochoidPoint: getEpitrochoidPoint,
    getPoint: getPoint,
    calculateBounds: calculateBounds,
    generateSvgPath: generateSvgPath,
    exportStandaloneSvg: exportStandaloneSvg,
    SpirographStudio: SpirographStudio
  };
});
