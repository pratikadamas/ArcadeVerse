/**
 * Interactive CSS Cubic-Bezier Easing Curve & Keyframe Animation Lab
 * Newton-Raphson / binary subdivision cubic Bezier evaluation, x clamping [0, 1], and timing previews.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CubicBezierLab = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var PRESETS = {
    'ease-out-back': { p1: { x: 0.34, y: 1.56 }, p2: { x: 0.64, y: 1.0 } },
    'snap-arcade':   { p1: { x: 0.05, y: 0.9 },  p2: { x: 0.1,  y: 1.05 } },
    'smooth-elastic':{ p1: { x: 0.68, y: -0.55 },p2: { x: 0.265,y: 1.55 } },
    'ease-in-out':   { p1: { x: 0.42, y: 0.0 },  p2: { x: 0.58, y: 1.0 } },
    'linear':        { p1: { x: 0.0,  y: 0.0 },  p2: { x: 1.0,  y: 1.0 } }
  };

  function sampleCurveX(p1x, p2x, t) {
    // B(t) = 3(1-t)^2 * t * p1x + 3(1-t) * t^2 * p2x + t^3
    return 3 * (1 - t) * (1 - t) * t * p1x + 3 * (1 - t) * t * t * p2x + t * t * t;
  }

  function sampleCurveY(p1y, p2y, t) {
    return 3 * (1 - t) * (1 - t) * t * p1y + 3 * (1 - t) * t * t * p2y + t * t * t;
  }

  function sampleCurveDerivativeX(p1x, p2x, t) {
    return 3 * (1 - t) * (1 - t) * p1x + 6 * (1 - t) * t * (p2x - p1x) + 3 * t * t * (1 - p2x);
  }

  function solveCurveT(p1x, p2x, x) {
    // Clamping x strictly to [0, 1] per CSS Transitions specification
    x = Math.max(0, Math.min(1, x));

    // Newton-Raphson iteration
    var t = x;
    for (var i = 0; i < 8; i++) {
      var currentX = sampleCurveX(p1x, p2x, t) - x;
      if (Math.abs(currentX) < 1e-5) return t;
      var dX = sampleCurveDerivativeX(p1x, p2x, t);
      if (Math.abs(dX) < 1e-5) break;
      t = t - currentX / dX;
    }

    // Binary subdivision fallback if Newton-Raphson diverges
    var t0 = 0.0, t1 = 1.0;
    t = x;
    while (t0 < t1) {
      var currentX2 = sampleCurveX(p1x, p2x, t);
      if (Math.abs(currentX2 - x) < 1e-4) return t;
      if (x > currentX2) t0 = t;
      else t1 = t;
      t = (t1 + t0) * 0.5;
    }

    return t;
  }

  function evaluateCubicBezier(p1x, p2x, p1y, p2y, x) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;

    // Strict CSS clamp on control points X
    p1x = Math.max(0, Math.min(1, p1x));
    p2x = Math.max(0, Math.min(1, p2x));

    var t = solveCurveT(p1x, p2x, x);
    return sampleCurveY(p1y, p2y, t);
  }

  function formatCssBezier(p1x, p2x, p1y, p2y) {
    var x1 = Math.max(0, Math.min(1, p1x)).toFixed(2);
    var y1 = p1y.toFixed(2);
    var x2 = Math.max(0, Math.min(1, p2x)).toFixed(2);
    var y2 = p2y.toFixed(2);
    return 'cubic-bezier(' + x1 + ', ' + y1 + ', ' + x2 + ', ' + y2 + ')';
  }

  function CubicBezierLab(options) {
    this.options = Object.assign({
      p1: { x: 0.34, y: 1.56 },
      p2: { x: 0.64, y: 1.0 },
      duration: 1.0,
      container: null
    }, options);

    this.selectedHandle = null; // 'p1' or 'p2'
    this.raceProgress = 0;
    this.isRacing = false;
    this.animationId = null;

    if (this.options.container && typeof document !== 'undefined') {
      this.initDom();
    }
  }

  CubicBezierLab.prototype.setPoints = function (p1x, p1y, p2x, p2y) {
    this.options.p1.x = Math.max(0, Math.min(1, p1x));
    this.options.p1.y = Math.max(-0.5, Math.min(1.5, p1y));
    this.options.p2.x = Math.max(0, Math.min(1, p2x));
    this.options.p2.y = Math.max(-0.5, Math.min(1.5, p2y));
    this.render();
  };

  CubicBezierLab.prototype.render = function () {
    var p1 = this.options.p1;
    var p2 = this.options.p2;

    if (this.codeBoxEl) {
      this.codeBoxEl.textContent = 'transition-timing-function: ' + formatCssBezier(p1.x, p2.x, p1.y, p2.y) + ';';
    }

    if (this.ctx && this.canvas) {
      this.drawCanvas();
    }
  };

  CubicBezierLab.prototype.drawCanvas = function () {
    var ctx = this.ctx;
    var w = this.canvas.width;
    var h = this.canvas.height;
    var pad = 40;
    var boxSize = w - pad * 2;

    ctx.fillStyle = '#040508';
    ctx.fillRect(0, 0, w, h);

    // Reference unit box [0, 1] x [0, 1]
    var originX = pad;
    var originY = pad + boxSize;

    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    ctx.strokeRect(originX, pad, boxSize, boxSize);

    // Linear diagonal reference line
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(originX, originY);
    ctx.lineTo(originX + boxSize, originY - boxSize);
    ctx.stroke();
    ctx.setLineDash([]);

    // Map norm coords (x in [0,1], y in [-0.5, 1.5]) to canvas pixels
    function toCanvas(pt) {
      return {
        x: originX + pt.x * boxSize,
        y: originY - pt.y * boxSize
      };
    }

    var start = toCanvas({ x: 0, y: 0 });
    var end = toCanvas({ x: 1, y: 1 });
    var c1 = toCanvas(this.options.p1);
    var c2 = toCanvas(this.options.p2);

    // Handle lines
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(c1.x, c1.y);
    ctx.moveTo(end.x, end.y);
    ctx.lineTo(c2.x, c2.y);
    ctx.stroke();

    // Cubic Bezier curve
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, end.x, end.y);
    ctx.stroke();

    // Draggable Handle Dots
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(c1.x, c1.y, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(c2.x, c2.y, 7, 0, Math.PI * 2);
    ctx.fill();
  };

  CubicBezierLab.prototype.replayRace = function () {
    var self = this;
    var startTime = null;
    var dur = this.options.duration * 1000;

    function stepRace(time) {
      if (!startTime) startTime = time;
      var elapsed = time - startTime;
      var t = Math.min(1.0, elapsed / dur);

      var customY = evaluateCubicBezier(self.options.p1.x, self.options.p2.x, self.options.p1.y, self.options.p2.y, t);
      var linearY = t;

      if (self.runnerCustomEl) {
        self.runnerCustomEl.style.left = (Math.max(0, Math.min(1, customY)) * 92) + '%';
      }
      if (self.runnerLinearEl) {
        self.runnerLinearEl.style.left = (linearY * 92) + '%';
      }

      if (t < 1.0) {
        self.animationId = requestAnimationFrame(stepRace);
      }
    }

    if (this.animationId) cancelAnimationFrame(this.animationId);
    this.animationId = requestAnimationFrame(stepRace);
  };

  CubicBezierLab.prototype.initDom = function () {
    var c = this.options.container;
    c.innerHTML = [
      '<div class="cubic-lab-container">',
      '  <div class="lab-header">',
      '    <h2>CSS Cubic-Bezier Easing Curve Lab</h2>',
      '    <span class="lab-badge">Timing Engine</span>',
      '  </div>',
      '  <div class="lab-layout">',
      '    <div class="curve-editor-wrapper">',
      '      <canvas id="bezier-canvas" width="400" height="400"></canvas>',
      '      <div class="race-track-wrapper">',
      '        <div class="race-lane">',
      '          <div class="lane-title"><span>Custom Curve</span></div>',
      '          <div class="lane-track"><div class="lane-runner" id="runner-custom"></div></div>',
      '        </div>',
      '        <div class="race-lane">',
      '          <div class="lane-title"><span>Linear</span></div>',
      '          <div class="lane-track"><div class="lane-runner linear" id="runner-linear"></div></div>',
      '        </div>',
      '      </div>',
      '    </div>',
      '    <div class="lab-sidebar">',
      '      <div class="control-group">',
      '        <label>Presets</label>',
      '        <div class="preset-pills">',
      '          <button class="preset-pill active" data-preset="ease-out-back">Ease-Out Back</button>',
      '          <button class="preset-pill" data-preset="snap-arcade">Snap Arcade</button>',
      '          <button class="preset-pill" data-preset="smooth-elastic">Smooth Elastic</button>',
      '          <button class="preset-pill" data-preset="ease-in-out">Ease-In-Out</button>',
      '          <button class="preset-pill" data-preset="linear">Linear</button>',
      '        </div>',
      '      </div>',
      '      <div class="control-group">',
      '        <label>Generated CSS</label>',
      '        <div class="code-box" id="css-code-output"></div>',
      '      </div>',
      '      <div class="lab-actions">',
      '        <button class="lab-btn lab-btn-primary" id="btn-replay-race">Replay Race</button>',
      '        <button class="lab-btn lab-btn-secondary" id="btn-copy-css">Copy CSS</button>',
      '      </div>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join('\n');

    this.canvas = c.querySelector('#bezier-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.codeBoxEl = c.querySelector('#css-code-output');
    this.runnerCustomEl = c.querySelector('#runner-custom');
    this.runnerLinearEl = c.querySelector('#runner-linear');

    var self = this;
    var btnReplay = c.querySelector('#btn-replay-race');
    var btnCopy = c.querySelector('#btn-copy-css');
    var presetPills = c.querySelectorAll('.preset-pill');

    btnReplay.addEventListener('click', function () {
      self.replayRace();
    });

    btnCopy.addEventListener('click', function () {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        navigator.clipboard.writeText(self.codeBoxEl.textContent);
        btnCopy.textContent = 'Copied!';
        setTimeout(function () { btnCopy.textContent = 'Copy CSS'; }, 1500);
      }
    });

    presetPills.forEach(function (pill) {
      pill.addEventListener('click', function () {
        presetPills.forEach(function (p) { p.classList.remove('active'); });
        pill.classList.add('active');
        var pr = PRESETS[pill.dataset.preset];
        if (pr) {
          self.setPoints(pr.p1.x, pr.p1.y, pr.p2.x, pr.p2.y);
          self.replayRace();
        }
      });
    });

    // Canvas handle dragging
    this.canvas.addEventListener('mousedown', function (e) {
      var rect = self.canvas.getBoundingClientRect();
      var x = ((e.clientX - rect.left) / rect.width) * self.canvas.width;
      var y = ((e.clientY - rect.top) / rect.height) * self.canvas.height;
      var pad = 40;
      var boxSize = self.canvas.width - pad * 2;
      var originX = pad;
      var originY = pad + boxSize;

      var c1x = originX + self.options.p1.x * boxSize;
      var c1y = originY - self.options.p1.y * boxSize;
      var c2x = originX + self.options.p2.x * boxSize;
      var c2y = originY - self.options.p2.y * boxSize;

      if (Math.hypot(x - c1x, y - c1y) < 20) {
        self.selectedHandle = 'p1';
      } else if (Math.hypot(x - c2x, y - c2y) < 20) {
        self.selectedHandle = 'p2';
      }
    });

    window.addEventListener('mousemove', function (e) {
      if (self.selectedHandle && self.canvas) {
        var rect = self.canvas.getBoundingClientRect();
        var x = ((e.clientX - rect.left) / rect.width) * self.canvas.width;
        var y = ((e.clientY - rect.top) / rect.height) * self.canvas.height;
        var pad = 40;
        var boxSize = self.canvas.width - pad * 2;
        var originX = pad;
        var originY = pad + boxSize;

        var normX = Math.max(0, Math.min(1, (x - originX) / boxSize));
        var normY = Math.max(-0.5, Math.min(1.5, (originY - y) / boxSize));

        if (self.selectedHandle === 'p1') {
          self.options.p1.x = normX;
          self.options.p1.y = normY;
        } else if (self.selectedHandle === 'p2') {
          self.options.p2.x = normX;
          self.options.p2.y = normY;
        }

        self.render();
      }
    });

    window.addEventListener('mouseup', function () {
      if (self.selectedHandle) {
        self.selectedHandle = null;
        self.replayRace();
      }
    });

    this.render();
    this.replayRace();
  };

  return {
    PRESETS: PRESETS,
    evaluateCubicBezier: evaluateCubicBezier,
    formatCssBezier: formatCssBezier,
    CubicBezierLab: CubicBezierLab
  };
});
