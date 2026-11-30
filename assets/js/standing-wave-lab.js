/**
 * Interactive 2D Coupled Oscillator & Standing Wave Harmonics Resonance Lab
 * Solves N coupled masses with symplectic Verlet integration and Fourier modal DST decomposition.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.StandingWaveLab = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function createStringSystem(N, tension, mass, damping, boundary) {
    N = N || 100;
    tension = (tension !== undefined) ? tension : 400;
    mass = mass || 1.0;
    damping = (damping !== undefined) ? damping : 0.002;
    boundary = boundary || 'fixed-fixed'; // 'fixed-fixed' or 'fixed-free'

    var nodes = [];
    for (var i = 0; i < N; i++) {
      nodes.push({
        y: 0,
        vy: 0,
        ay: 0
      });
    }

    return {
      N: N,
      tension: tension,
      mass: mass,
      damping: damping,
      boundary: boundary,
      nodes: nodes,
      driverMode: false,
      driverHarmonic: 1,
      driverAmp: 30,
      time: 0
    };
  }

  function pluckString(sys, pluckPosFrac, pluckAmp) {
    var N = sys.N;
    var peakIdx = Math.round(pluckPosFrac * (N - 1));
    peakIdx = Math.max(1, Math.min(N - 2, peakIdx));

    for (var i = 0; i < N; i++) {
      sys.nodes[i].vy = 0;
      if (i <= peakIdx) {
        sys.nodes[i].y = (i / peakIdx) * pluckAmp;
      } else {
        sys.nodes[i].y = ((N - 1 - i) / (N - 1 - peakIdx)) * pluckAmp;
      }
    }
  }

  function stepStringVerlet(sys, dt) {
    dt = dt || 0.016;
    var nodes = sys.nodes;
    var N = sys.N;
    var k = sys.tension;
    var m = sys.mass;
    var damp = sys.damping;

    sys.time += dt;

    // Driver on first node if harmonic driver enabled
    if (sys.driverMode) {
      var driverFreq = sys.driverHarmonic * 1.5;
      nodes[0].y = sys.driverAmp * Math.sin(driverFreq * sys.time);
      nodes[0].vy = 0;
    } else {
      nodes[0].y = 0;
      nodes[0].vy = 0;
    }

    // Fixed right boundary or free right boundary
    if (sys.boundary === 'fixed-fixed') {
      nodes[N - 1].y = 0;
      nodes[N - 1].vy = 0;
    }

    // Half step velocity & full step position
    for (var i = 1; i < N - 1; i++) {
      nodes[i].vy += 0.5 * nodes[i].ay * dt;
      nodes[i].y += nodes[i].vy * dt;
    }

    if (sys.boundary === 'fixed-free') {
      // Free boundary condition: dy/dx = 0 at end (ghost node mirrors N-2)
      nodes[N - 1].vy += 0.5 * nodes[N - 1].ay * dt;
      nodes[N - 1].y += nodes[N - 1].vy * dt;
    }

    // Compute forces / accelerations
    for (var j = 1; j < N - 1; j++) {
      var force = k * (nodes[j - 1].y - 2 * nodes[j].y + nodes[j + 1].y);
      var dampingForce = -damp * nodes[j].vy * 100;
      nodes[j].ay = (force + dampingForce) / m;
    }

    if (sys.boundary === 'fixed-free') {
      var freeForce = k * (nodes[N - 2].y - nodes[N - 1].y);
      var freeDamping = -damp * nodes[N - 1].vy * 100;
      nodes[N - 1].ay = (freeForce + freeDamping) / m;
    }

    // Complete velocity step
    for (var kIdx = 1; kIdx < N - 1; kIdx++) {
      nodes[kIdx].vy += 0.5 * nodes[kIdx].ay * dt;
    }

    if (sys.boundary === 'fixed-free') {
      nodes[N - 1].vy += 0.5 * nodes[N - 1].ay * dt;
    }
  }

  function computeTotalEnergy(sys) {
    var nodes = sys.nodes;
    var N = sys.N;
    var k = sys.tension;
    var m = sys.mass;

    var kinetic = 0;
    var potential = 0;

    for (var i = 0; i < N; i++) {
      kinetic += 0.5 * m * nodes[i].vy * nodes[i].vy;
      if (i < N - 1) {
        var dy = nodes[i + 1].y - nodes[i].y;
        potential += 0.5 * k * dy * dy;
      }
    }

    return {
      kinetic: kinetic,
      potential: potential,
      total: kinetic + potential
    };
  }

  function computeHarmonicAmplitudes(sys, numModes) {
    numModes = numModes || 8;
    var nodes = sys.nodes;
    var N = sys.N;
    var amplitudes = [];

    // Discrete Sine Transform (DST-I for fixed-fixed)
    for (var n = 1; n <= numModes; n++) {
      var sum = 0;
      for (var i = 1; i < N - 1; i++) {
        var xNorm = i / (N - 1);
        var basis = Math.sin(n * Math.PI * xNorm);
        sum += nodes[i].y * basis;
      }
      var modeAmp = Math.abs((2 / (N - 1)) * sum);
      amplitudes.push({
        harmonic: n,
        amplitude: modeAmp
      });
    }

    return amplitudes;
  }

  function StandingWaveLab(options) {
    this.options = Object.assign({
      N: 100,
      tension: 400,
      mass: 1.0,
      damping: 0.002,
      boundary: 'fixed-fixed',
      container: null
    }, options);

    this.sys = createStringSystem(
      this.options.N,
      this.options.tension,
      this.options.mass,
      this.options.damping,
      this.options.boundary
    );

    this.isRunning = false;
    this.animationId = null;

    if (this.options.container && typeof document !== 'undefined') {
      this.initDom();
    }
  }

  StandingWaveLab.prototype.step = function (dt) {
    stepStringVerlet(this.sys, dt || 0.016);
  };

  StandingWaveLab.prototype.draw = function () {
    if (!this.ctx || !this.canvas) return;

    var ctx = this.ctx;
    var w = this.canvas.width;
    var h = this.canvas.height;
    var cy = h / 2;

    ctx.fillStyle = '#070a0f';
    ctx.fillRect(0, 0, w, h);

    // Center equilibrium reference line
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(0, cy);
    ctx.lineTo(w, cy);
    ctx.stroke();
    ctx.setLineDash([]);

    // String curve
    var nodes = this.sys.nodes;
    var N = this.sys.N;
    var dx = w / (N - 1);

    ctx.strokeStyle = '#a78bfa';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(0, cy - nodes[0].y);

    for (var i = 1; i < N; i++) {
      ctx.lineTo(i * dx, cy - nodes[i].y);
    }
    ctx.stroke();

    // End pins
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(0, cy - nodes[0].y, 4.5, 0, Math.PI * 2);
    ctx.fill();

    if (this.sys.boundary === 'fixed-fixed') {
      ctx.beginPath();
      ctx.arc(w, cy - nodes[N - 1].y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(w, cy - nodes[N - 1].y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Spectrum bars
    if (this.spectrumCtx && this.spectrumCanvas) {
      var sCtx = this.spectrumCtx;
      var sw = this.spectrumCanvas.width;
      var sh = this.spectrumCanvas.height;

      sCtx.fillStyle = '#070a0f';
      sCtx.fillRect(0, 0, sw, sh);

      var modes = computeHarmonicAmplitudes(this.sys, 8);
      var barW = (sw / 8) - 4;

      for (var m = 0; m < modes.length; m++) {
        var amp = modes[m].amplitude;
        var barH = Math.min(sh - 10, amp * 1.5);
        var bx = m * (barW + 4) + 2;
        var by = sh - barH;

        sCtx.fillStyle = '#a78bfa';
        sCtx.fillRect(bx, by, barW, barH);

        sCtx.fillStyle = '#64748b';
        sCtx.font = '10px monospace';
        sCtx.fillText('n' + (m + 1), bx + 2, sh - 2);
      }
    }
  };

  StandingWaveLab.prototype.start = function () {
    if (this.isRunning) return;
    this.isRunning = true;
    var self = this;

    function loop() {
      if (!self.isRunning) return;
      self.step();
      self.draw();
      self.animationId = requestAnimationFrame(loop);
    }

    this.animationId = requestAnimationFrame(loop);
  };

  StandingWaveLab.prototype.stop = function () {
    this.isRunning = false;
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }
  };

  StandingWaveLab.prototype.initDom = function () {
    var c = this.options.container;
    c.innerHTML = [
      '<div class="wave-lab-container">',
      '  <div class="wave-lab-header">',
      '    <h2>Coupled Oscillator & Standing Wave Resonance Lab</h2>',
      '    <span class="wave-lab-badge">Fourier Mode Engine</span>',
      '  </div>',
      '  <div class="wave-lab-layout">',
      '    <div class="wave-lab-viewport">',
      '      <div class="wave-lab-canvas-wrapper">',
      '        <canvas class="wave-lab-canvas" width="800" height="400"></canvas>',
      '      </div>',
      '      <div class="wave-lab-spectrum-wrapper">',
      '        <div class="wave-lab-spectrum-title">Harmonic Fourier Spectrum (Modes n=1..8)</div>',
      '        <canvas class="wave-lab-spectrum-canvas" width="800" height="80"></canvas>',
      '      </div>',
      '    </div>',
      '    <div class="wave-lab-controls-panel">',
      '      <div class="wave-lab-control-group">',
      '        <label>Excitation Mode</label>',
      '        <div class="wave-lab-tab-grid">',
      '          <button class="wave-lab-tab-btn active" data-mode="pluck">Pluck String</button>',
      '          <button class="wave-lab-tab-btn" data-mode="driver">Harmonic Driver</button>',
      '        </div>',
      '      </div>',
      '      <div class="wave-lab-control-group">',
      '        <label>Boundary</label>',
      '        <div class="wave-lab-tab-grid">',
      '          <button class="wave-lab-tab-btn active" data-bound="fixed-fixed">Fixed-Fixed</button>',
      '          <button class="wave-lab-tab-btn" data-bound="fixed-free">Fixed-Free</button>',
      '        </div>',
      '      </div>',
      '      <div class="wave-lab-control-group">',
      '        <label>Driver Harmonic (n): <span class="val" id="wave-val-n">1</span></label>',
      '        <input type="range" class="wave-lab-range" id="wave-input-n" min="1" max="8" value="1">',
      '      </div>',
      '      <div class="wave-lab-control-group">',
      '        <label>Damping: <span class="val" id="wave-val-damp">0.002</span></label>',
      '        <input type="range" class="wave-lab-range" id="wave-input-damp" min="0" max="0.01" step="0.001" value="0.002">',
      '      </div>',
      '      <div class="wave-lab-actions">',
      '        <button class="wave-lab-btn wave-lab-btn-primary" id="wave-btn-play">Pause</button>',
      '        <button class="wave-lab-btn wave-lab-btn-secondary" id="wave-btn-pluck">Pluck (Middle)</button>',
      '      </div>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join('\n');

    this.canvas = c.querySelector('.wave-lab-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.spectrumCanvas = c.querySelector('.wave-lab-spectrum-canvas');
    this.spectrumCtx = this.spectrumCanvas.getContext('2d');

    var self = this;
    var btnPlay = c.querySelector('#wave-btn-play');
    var btnPluck = c.querySelector('#wave-btn-pluck');
    var inputN = c.querySelector('#wave-input-n');
    var valN = c.querySelector('#wave-val-n');
    var inputDamp = c.querySelector('#wave-input-damp');
    var valDamp = c.querySelector('#wave-val-damp');

    btnPlay.addEventListener('click', function () {
      if (self.isRunning) {
        self.stop();
        btnPlay.textContent = 'Play';
      } else {
        self.start();
        btnPlay.textContent = 'Pause';
      }
    });

    btnPluck.addEventListener('click', function () {
      pluckString(self.sys, 0.5, 45);
      self.draw();
    });

    inputN.addEventListener('input', function () {
      self.sys.driverHarmonic = parseInt(inputN.value, 10);
      valN.textContent = inputN.value;
    });

    inputDamp.addEventListener('input', function () {
      self.sys.damping = parseFloat(inputDamp.value);
      valDamp.textContent = inputDamp.value;
    });

    pluckString(this.sys, 0.35, 40);
    this.start();
  };

  return {
    createStringSystem: createStringSystem,
    pluckString: pluckString,
    stepStringVerlet: stepStringVerlet,
    computeTotalEnergy: computeTotalEnergy,
    computeHarmonicAmplitudes: computeHarmonicAmplitudes,
    StandingWaveLab: StandingWaveLab
  };
});
