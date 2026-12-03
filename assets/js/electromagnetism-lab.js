/**
 * Interactive 2D Electric Field Lines & Lorentz Charged Particle Sandbox
 * Physics engine with RK4 field streamlines and Lorentz force charged particle integrator.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ElectromagnetismLab = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DEFAULT_K = 10000;
  var DEFAULT_EPSILON = 15; // Softening radius to prevent singularities

  function computeElectricField(x, y, charges, k, epsilon) {
    k = (k !== undefined) ? k : DEFAULT_K;
    epsilon = (epsilon !== undefined) ? epsilon : DEFAULT_EPSILON;

    var Ex = 0;
    var Ey = 0;
    var potential = 0;

    for (var i = 0; i < charges.length; i++) {
      var q = charges[i];
      var dx = x - q.x;
      var dy = y - q.y;
      var distSq = dx * dx + dy * dy;
      var softenedDistSq = distSq + epsilon * epsilon;
      var softenedDist = Math.sqrt(softenedDistSq);

      // E = k * q / r^2 in direction of r_hat
      var fieldMag = (k * q.q) / softenedDistSq;
      Ex += fieldMag * (dx / softenedDist);
      Ey += fieldMag * (dy / softenedDist);

      potential += (k * q.q) / softenedDist;
    }

    var magnitude = Math.sqrt(Ex * Ex + Ey * Ey);
    return {
      x: Ex,
      y: Ey,
      magnitude: magnitude,
      potential: potential
    };
  }

  function computeLorentzForce(q, m, vx, vy, Ex, Ey, Bz) {
    // In 2D with Bz along z-axis:
    // v x B = (vy * Bz, -vx * Bz, 0)
    // F = q * (E + v x B)
    var Fx = q * (Ex + vy * Bz);
    var Fy = q * (Ey - vx * Bz);
    var ax = Fx / m;
    var ay = Fy / m;
    return { Fx: Fx, Fy: Fy, ax: ax, ay: ay };
  }

  function traceStreamline(startX, startY, charges, stepSize, maxSteps, forward, k, epsilon) {
    var line = [{ x: startX, y: startY }];
    var x = startX;
    var y = startY;
    var dir = forward ? 1 : -1;
    stepSize = stepSize || 3;
    maxSteps = maxSteps || 300;

    for (var s = 0; s < maxSteps; s++) {
      // RK2 / Midpoint step
      var e1 = computeElectricField(x, y, charges, k, epsilon);
      if (e1.magnitude < 1e-4) break;

      var ux = (e1.x / e1.magnitude) * dir;
      var uy = (e1.y / e1.magnitude) * dir;

      var midX = x + 0.5 * stepSize * ux;
      var midY = y + 0.5 * stepSize * uy;

      var e2 = computeElectricField(midX, midY, charges, k, epsilon);
      if (e2.magnitude < 1e-4) break;

      var ux2 = (e2.x / e2.magnitude) * dir;
      var uy2 = (e2.y / e2.magnitude) * dir;

      x += stepSize * ux2;
      y += stepSize * uy2;

      line.push({ x: x, y: y });

      // Stop if hitting very close to a negative charge (sink)
      var closeToCharge = false;
      for (var c = 0; c < charges.length; c++) {
        var dx = x - charges[c].x;
        var dy = y - charges[c].y;
        if (dx * dx + dy * dy < 16) {
          closeToCharge = true;
          break;
        }
      }
      if (closeToCharge) break;
    }

    return line;
  }

  function stepParticleVerlet(p, charges, Bz, dt, k, epsilon) {
    // Velocity Verlet / Euler-Cromer for charged particle under Lorentz force
    var ef = computeElectricField(p.x, p.y, charges, k, epsilon);
    var lf = computeLorentzForce(p.q, p.m, p.vx, p.vy, ef.x, ef.y, Bz);

    p.vx += lf.ax * dt;
    p.vy += lf.ay * dt;

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Record trail
    if (!p.trail) p.trail = [];
    p.trail.push({ x: p.x, y: p.y });
    if (p.trail.length > 120) {
      p.trail.shift();
    }

    var speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
    var kineticEnergy = 0.5 * p.m * speed * speed;
    return { speed: speed, kineticEnergy: kineticEnergy };
  }

  function ElectromagnetismLab(options) {
    this.options = Object.assign({
      k: DEFAULT_K,
      epsilon: DEFAULT_EPSILON,
      Bz: 0.0,
      showGrid: true,
      showVectors: true,
      showStreamlines: true,
      showEquipotentials: false,
      container: null
    }, options);

    this.charges = [
      { id: 1, x: 250, y: 300, q: 1 },
      { id: 2, x: 550, y: 300, q: -1 }
    ];
    this.particles = [];
    this.activeTool = 'move'; // move, pos, neg, test-pos, test-neg
    this.draggedCharge = null;
    this.animationId = null;
    this.isRunning = false;

    if (this.options.container && typeof document !== 'undefined') {
      this.initDom();
    }
  }

  ElectromagnetismLab.prototype.addCharge = function (x, y, q) {
    var id = Date.now() + Math.random();
    this.charges.push({ id: id, x: x, y: y, q: q });
  };

  ElectromagnetismLab.prototype.addParticle = function (x, y, vx, vy, q, m) {
    this.particles.push({
      x: x,
      y: y,
      vx: vx || 0,
      vy: vy || 0,
      q: q || 1,
      m: m || 1,
      trail: []
    });
  };

  ElectromagnetismLab.prototype.clear = function () {
    this.charges = [];
    this.particles = [];
  };

  ElectromagnetismLab.prototype.step = function (dt) {
    dt = dt || 0.016;
    for (var i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i];
      stepParticleVerlet(p, this.charges, this.options.Bz, dt, this.options.k, this.options.epsilon);

      // Cull particles out of generous bounds
      if (p.x < -200 || p.x > 1400 || p.y < -200 || p.y > 1000) {
        this.particles.splice(i, 1);
      }
    }
  };

  ElectromagnetismLab.prototype.draw = function () {
    if (!this.ctx || !this.canvas) return;

    var ctx = this.ctx;
    var w = this.canvas.width;
    var h = this.canvas.height;

    ctx.fillStyle = '#030712';
    ctx.fillRect(0, 0, w, h);

    // Grid vectors / field indicators
    if (this.options.showVectors) {
      var step = 45;
      for (var gx = step / 2; gx < w; gx += step) {
        for (var gy = step / 2; gy < h; gy += step) {
          var ef = computeElectricField(gx, gy, this.charges, this.options.k, this.options.epsilon);
          if (ef.magnitude > 0.01) {
            var arrowLen = Math.min(step * 0.45, Math.log(1 + ef.magnitude) * 3);
            var ux = ef.x / ef.magnitude;
            var uy = ef.y / ef.magnitude;

            var alpha = Math.min(0.6, ef.magnitude / 50 + 0.15);
            ctx.strokeStyle = 'rgba(88, 166, 255, ' + alpha + ')';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(gx - ux * arrowLen * 0.5, gy - uy * arrowLen * 0.5);
            ctx.lineTo(gx + ux * arrowLen * 0.5, gy + uy * arrowLen * 0.5);
            ctx.stroke();
          }
        }
      }
    }

    // Streamlines
    if (this.options.showStreamlines) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
      ctx.lineWidth = 1.2;

      for (var c = 0; c < this.charges.length; c++) {
        var ch = this.charges[c];
        if (ch.q > 0) {
          var numRays = 16;
          for (var r = 0; r < numRays; r++) {
            var angle = (r / numRays) * Math.PI * 2;
            var sx = ch.x + Math.cos(angle) * 12;
            var sy = ch.y + Math.sin(angle) * 12;
            var line = traceStreamline(sx, sy, this.charges, 4, 180, true, this.options.k, this.options.epsilon);

            if (line.length > 1) {
              ctx.beginPath();
              ctx.moveTo(line[0].x, line[0].y);
              for (var l = 1; l < line.length; l++) {
                ctx.lineTo(line[l].x, line[l].y);
              }
              ctx.stroke();
            }
          }
        }
      }
    }

    // Charges
    for (var i = 0; i < this.charges.length; i++) {
      var charge = this.charges[i];
      var isPos = charge.q > 0;

      ctx.beginPath();
      ctx.arc(charge.x, charge.y, 14, 0, Math.PI * 2);
      ctx.fillStyle = isPos ? '#ef4444' : '#3b82f6';
      ctx.shadowColor = isPos ? 'rgba(239, 68, 68, 0.6)' : 'rgba(59, 130, 246, 0.6)';
      ctx.shadowBlur = 10;
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isPos ? '+' : '-', charge.x, charge.y);
    }

    // Test particles & trails
    for (var pIdx = 0; pIdx < this.particles.length; pIdx++) {
      var p = this.particles[pIdx];

      // Trail
      if (p.trail && p.trail.length > 1) {
        ctx.strokeStyle = p.q > 0 ? 'rgba(248, 113, 113, 0.5)' : 'rgba(96, 165, 250, 0.5)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(p.trail[0].x, p.trail[0].y);
        for (var t = 1; t < p.trail.length; t++) {
          ctx.lineTo(p.trail[t].x, p.trail[t].y);
        }
        ctx.stroke();
      }

      // Dot
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = p.q > 0 ? '#f87171' : '#60a5fa';
      ctx.fill();
    }
  };

  ElectromagnetismLab.prototype.start = function () {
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

  ElectromagnetismLab.prototype.stop = function () {
    this.isRunning = false;
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }
  };

  ElectromagnetismLab.prototype.initDom = function () {
    var c = this.options.container;
    c.innerHTML = [
      '<div class="em-lab-container">',
      '  <div class="em-lab-header">',
      '    <h2>Electromagnetism & Lorentz Particle Lab</h2>',
      '    <span class="em-lab-badge">2D Vector Physics</span>',
      '  </div>',
      '  <div class="em-lab-layout">',
      '    <div class="em-lab-canvas-wrapper">',
      '      <canvas class="em-lab-canvas" width="800" height="550"></canvas>',
      '      <div class="em-lab-overlay-info">Click & drag charges or fire particles</div>',
      '    </div>',
      '    <div class="em-lab-controls-panel">',
      '      <div class="em-lab-control-group">',
      '        <label>Tool Mode</label>',
      '        <div class="em-lab-tools-grid">',
      '          <button class="em-lab-tool-btn active" data-tool="move">Move Charge</button>',
      '          <button class="em-lab-tool-btn" data-tool="add-pos">+q Charge</button>',
      '          <button class="em-lab-tool-btn" data-tool="add-neg">-q Charge</button>',
      '          <button class="em-lab-tool-btn" data-tool="fire-particle">Fire Particle</button>',
      '        </div>',
      '      </div>',
      '      <div class="em-lab-control-group">',
      '        <label>Magnetic Field Bz: <span class="val" id="em-val-bz">0.00</span></label>',
      '        <input type="range" class="em-lab-range" id="em-input-bz" min="-2.0" max="2.0" step="0.1" value="0">',
      '      </div>',
      '      <div class="em-lab-control-group">',
      '        <label class="em-lab-toggle-row">',
      '          <input type="checkbox" id="em-check-streamlines" checked>',
      '          Show Field Streamlines',
      '        </label>',
      '        <label class="em-lab-toggle-row">',
      '          <input type="checkbox" id="em-check-vectors" checked>',
      '          Show Vector Arrows',
      '        </label>',
      '      </div>',
      '      <div class="em-lab-actions">',
      '        <button class="em-lab-btn em-lab-btn-primary" id="em-btn-run">Pause</button>',
      '        <button class="em-lab-btn em-lab-btn-secondary" id="em-btn-clear">Clear</button>',
      '      </div>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join('\n');

    this.canvas = c.querySelector('.em-lab-canvas');
    this.ctx = this.canvas.getContext('2d');

    var self = this;
    var btnRun = c.querySelector('#em-btn-run');
    var btnClear = c.querySelector('#em-btn-clear');
    var inputBz = c.querySelector('#em-input-bz');
    var valBz = c.querySelector('#em-val-bz');
    var checkStreamlines = c.querySelector('#em-check-streamlines');
    var checkVectors = c.querySelector('#em-check-vectors');
    var toolBtns = c.querySelectorAll('.em-lab-tool-btn');

    btnRun.addEventListener('click', function () {
      if (self.isRunning) {
        self.stop();
        btnRun.textContent = 'Run';
      } else {
        self.start();
        btnRun.textContent = 'Pause';
      }
    });

    btnClear.addEventListener('click', function () {
      self.clear();
      self.draw();
    });

    inputBz.addEventListener('input', function () {
      self.options.Bz = parseFloat(inputBz.value);
      valBz.textContent = self.options.Bz.toFixed(2);
    });

    checkStreamlines.addEventListener('change', function () {
      self.options.showStreamlines = checkStreamlines.checked;
      self.draw();
    });

    checkVectors.addEventListener('change', function () {
      self.options.showVectors = checkVectors.checked;
      self.draw();
    });

    toolBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        toolBtns.forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        self.activeTool = btn.dataset.tool;
      });
    });

    // Canvas interactions
    this.canvas.addEventListener('mousedown', function (e) {
      var rect = self.canvas.getBoundingClientRect();
      var x = (e.clientX - rect.left) * (self.canvas.width / rect.width);
      var y = (e.clientY - rect.top) * (self.canvas.height / rect.height);

      if (self.activeTool === 'move') {
        for (var i = 0; i < self.charges.length; i++) {
          var ch = self.charges[i];
          var dx = x - ch.x;
          var dy = y - ch.y;
          if (dx * dx + dy * dy < 400) {
            self.draggedCharge = ch;
            break;
          }
        }
      } else if (self.activeTool === 'add-pos') {
        self.addCharge(x, y, 1);
        self.draw();
      } else if (self.activeTool === 'add-neg') {
        self.addCharge(x, y, -1);
        self.draw();
      } else if (self.activeTool === 'fire-particle') {
        self.addParticle(x, y, 40, -20, 1, 1);
        self.draw();
      }
    });

    window.addEventListener('mousemove', function (e) {
      if (self.draggedCharge && self.canvas) {
        var rect = self.canvas.getBoundingClientRect();
        var x = (e.clientX - rect.left) * (self.canvas.width / rect.width);
        var y = (e.clientY - rect.top) * (self.canvas.height / rect.height);
        self.draggedCharge.x = x;
        self.draggedCharge.y = y;
        self.draw();
      }
    });

    window.addEventListener('mouseup', function () {
      self.draggedCharge = null;
    });

    this.start();
  };

  return {
    computeElectricField: computeElectricField,
    computeLorentzForce: computeLorentzForce,
    traceStreamline: traceStreamline,
    stepParticleVerlet: stepParticleVerlet,
    ElectromagnetismLab: ElectromagnetismLab
  };
});
