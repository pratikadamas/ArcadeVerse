/**
 * Physarum Slime Mold Chemotaxis Transport Network
 * Flat Float32Array agent simulation, 3x3 diffusion, exponential trail decay, 3-sensor chemotaxis.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PhysarumSlime = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var PRESETS = {
    web: {
      sensorAngle: 0.45,
      sensorDist: 9.0,
      turnSpeed: 0.4,
      decay: 0.92,
      agentSpeed: 1.5
    },
    rings: {
      sensorAngle: 0.85,
      sensorDist: 14.0,
      turnSpeed: 0.6,
      decay: 0.94,
      agentSpeed: 2.0
    },
    tendrils: {
      sensorAngle: 0.25,
      sensorDist: 6.0,
      turnSpeed: 0.3,
      decay: 0.88,
      agentSpeed: 1.2
    }
  };

  function createPhysarumSimulation(width, height, numAgents, config) {
    width = width || 300;
    height = height || 300;
    numAgents = numAgents || 3000;
    config = Object.assign({}, PRESETS.web, config);

    // Agent memory layout: x, y, angle (Float32Array)
    var agentX = new Float32Array(numAgents);
    var agentY = new Float32Array(numAgents);
    var agentAngle = new Float32Array(numAgents);

    // Spawn agents in circle
    var cx = width / 2;
    var cy = height / 2;
    var spawnRadius = Math.min(width, height) * 0.35;

    for (var i = 0; i < numAgents; i++) {
      var a = Math.random() * Math.PI * 2;
      var r = Math.sqrt(Math.random()) * spawnRadius;
      agentX[i] = cx + Math.cos(a) * r;
      agentY[i] = cy + Math.sin(a) * r;
      agentAngle[i] = a + Math.PI; // Heading inward
    }

    var trail = new Float32Array(width * height);
    var nextTrail = new Float32Array(width * height);

    return {
      width: width,
      height: height,
      numAgents: numAgents,
      agentX: agentX,
      agentY: agentY,
      agentAngle: agentAngle,
      trail: trail,
      nextTrail: nextTrail,
      config: config
    };
  }

  function sampleTrail(trail, width, height, x, y) {
    // Periodic boundary wrapping
    var px = Math.floor((x % width + width) % width);
    var py = Math.floor((y % height + height) % height);
    return trail[py * width + px];
  }

  function decideSteeringAngle(currentAngle, sCenter, sLeft, sRight, turnSpeed) {
    if (sCenter > sLeft && sCenter > sRight) {
      // Keep straight
      return currentAngle;
    } else if (sLeft > sRight) {
      return currentAngle - turnSpeed;
    } else if (sRight > sLeft) {
      return currentAngle + turnSpeed;
    } else {
      // Random wiggle if equal
      return currentAngle + (Math.random() - 0.5) * turnSpeed;
    }
  }

  function stepPhysarum(sim) {
    var w = sim.width;
    var h = sim.height;
    var n = sim.numAgents;
    var ax = sim.agentX;
    var ay = sim.agentY;
    var ang = sim.agentAngle;
    var tr = sim.trail;
    var ntr = sim.nextTrail;
    var cfg = sim.config;

    var sDist = cfg.sensorDist;
    var sAng = cfg.sensorAngle;
    var tSpeed = cfg.turnSpeed;
    var aSpeed = cfg.agentSpeed;
    var decay = cfg.decay;

    // 1. Agent Sense & Move
    for (var i = 0; i < n; i++) {
      var x = ax[i];
      var y = ay[i];
      var a = ang[i];

      // 3 Sensors
      var scX = x + Math.cos(a) * sDist;
      var scY = y + Math.sin(a) * sDist;
      var slX = x + Math.cos(a - sAng) * sDist;
      var slY = y + Math.sin(a - sAng) * sDist;
      var srX = x + Math.cos(a + sAng) * sDist;
      var srY = y + Math.sin(a + sAng) * sDist;

      var sCenter = sampleTrail(tr, w, h, scX, scY);
      var sLeft = sampleTrail(tr, w, h, slX, slY);
      var sRight = sampleTrail(tr, w, h, srX, srY);

      ang[i] = decideSteeringAngle(a, sCenter, sLeft, sRight, tSpeed);

      // Move forward
      var newX = x + Math.cos(ang[i]) * aSpeed;
      var newY = y + Math.sin(ang[i]) * aSpeed;

      // Periodic wrapping
      ax[i] = (newX % w + w) % w;
      ay[i] = (newY % h + h) % h;

      // Deposit pheromone
      var ix = Math.floor(ax[i]);
      var iy = Math.floor(ay[i]);
      tr[iy * w + ix] = Math.min(5.0, tr[iy * w + ix] + 1.0);
    }

    // 2. 3x3 Box Blur Diffusion & Exponential Decay
    for (var py = 0; py < h; py++) {
      var ym = (py - 1 + h) % h;
      var yp = (py + 1) % h;

      for (var px = 0; px < w; px++) {
        var xm = (px - 1 + w) % w;
        var xp = (px + 1) % w;

        var sum =
          tr[ym * w + xm] + tr[ym * w + px] + tr[ym * w + xp] +
          tr[py * w + xm] + tr[py * w + px] + tr[py * w + xp] +
          tr[yp * w + xm] + tr[yp * w + px] + tr[yp * w + xp];

        ntr[py * w + px] = (sum / 9.0) * decay;
      }
    }

    // Swap buffers
    sim.trail = ntr;
    sim.nextTrail = tr;
  }

  function PhysarumApp(options) {
    this.options = Object.assign({
      width: 400,
      height: 400,
      agents: 3500,
      preset: 'web',
      container: null
    }, options);

    this.sim = createPhysarumSimulation(
      this.options.width,
      this.options.height,
      this.options.agents,
      PRESETS[this.options.preset]
    );

    this.isRunning = true;
    this.animationId = null;

    if (this.options.container && typeof document !== 'undefined') {
      this.initDom();
    }
  }

  PhysarumApp.prototype.renderFrame = function () {
    if (!this.ctx || !this.imgData) return;

    var tr = this.sim.trail;
    var data = this.imgData.data;
    var len = tr.length;

    // Bioluminescent palette mapping: cyan/teal glow
    for (var i = 0; i < len; i++) {
      var val = tr[i];
      var idx = i * 4;

      if (val < 0.05) {
        data[idx] = 2;
        data[idx + 1] = 4;
        data[idx + 2] = 8;
        data[idx + 3] = 255;
      } else {
        var intensity = Math.min(255, val * 120);
        data[idx] = Math.floor(intensity * 0.15); // R
        data[idx + 1] = Math.floor(intensity * 0.85); // G (cyan)
        data[idx + 2] = Math.floor(intensity * 0.95); // B (bright teal)
        data[idx + 3] = 255;
      }
    }

    this.ctx.putImageData(this.imgData, 0, 0);
  };

  PhysarumApp.prototype.start = function () {
    this.isRunning = true;
    var self = this;
    function loop() {
      if (self.isRunning) {
        stepPhysarum(self.sim);
        self.renderFrame();
      }
      self.animationId = requestAnimationFrame(loop);
    }
    this.animationId = requestAnimationFrame(loop);
  };

  PhysarumApp.prototype.stop = function () {
    this.isRunning = false;
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }
  };

  PhysarumApp.prototype.initDom = function () {
    var c = this.options.container;
    c.innerHTML = [
      '<div class="physarum-container">',
      '  <div class="physarum-header">',
      '    <h2>Physarum Slime Mold Chemotaxis Transport Network</h2>',
      '    <span class="physarum-badge">Vascular Simulation</span>',
      '  </div>',
      '  <div class="physarum-layout">',
      '    <div class="physarum-canvas-wrapper">',
      '      <canvas class="physarum-canvas" width="' + this.options.width + '" height="' + this.options.height + '"></canvas>',
      '    </div>',
      '    <div class="physarum-controls">',
      '      <div class="physarum-group">',
      '        <label>Morphology Preset</label>',
      '        <div class="preset-grid">',
      '          <button class="preset-btn active" data-preset="web">Vascular Web</button>',
      '          <button class="preset-btn" data-preset="rings">Cellular Rings</button>',
      '          <button class="preset-btn" data-preset="tendrils">Filament Tendrils</button>',
      '        </div>',
      '      </div>',
      '      <div class="physarum-group">',
      '        <label>Sensor Angle: <span class="val" id="val-s-ang">0.45 rad</span></label>',
      '        <input type="range" class="physarum-range" id="input-s-ang" min="0.1" max="1.5" step="0.05" value="0.45">',
      '      </div>',
      '      <div class="physarum-group">',
      '        <label>Sensor Distance: <span class="val" id="val-s-dist">9 px</span></label>',
      '        <input type="range" class="physarum-range" id="input-s-dist" min="3" max="25" step="1" value="9">',
      '      </div>',
      '      <div class="physarum-actions">',
      '        <button class="physarum-btn physarum-btn-primary" id="btn-toggle">Pause</button>',
      '        <button class="physarum-btn physarum-btn-secondary" id="btn-reset">Reset</button>',
      '      </div>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join('\n');

    this.canvas = c.querySelector('.physarum-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.imgData = this.ctx.createImageData(this.options.width, this.options.height);

    var self = this;
    var btnToggle = c.querySelector('#btn-toggle');
    var btnReset = c.querySelector('#btn-reset');
    var inputSAng = c.querySelector('#input-s-ang');
    var valSAng = c.querySelector('#val-s-ang');
    var inputSDist = c.querySelector('#input-s-dist');
    var valSDist = c.querySelector('#val-s-dist');
    var presetBtns = c.querySelectorAll('.preset-btn');

    btnToggle.addEventListener('click', function () {
      self.isRunning = !self.isRunning;
      btnToggle.textContent = self.isRunning ? 'Pause' : 'Play';
    });

    btnReset.addEventListener('click', function () {
      self.sim = createPhysarumSimulation(self.options.width, self.options.height, self.options.agents, self.sim.config);
    });

    inputSAng.addEventListener('input', function () {
      self.sim.config.sensorAngle = parseFloat(inputSAng.value);
      valSAng.textContent = self.sim.config.sensorAngle.toFixed(2) + ' rad';
    });

    inputSDist.addEventListener('input', function () {
      self.sim.config.sensorDist = parseFloat(inputSDist.value);
      valSDist.textContent = self.sim.config.sensorDist + ' px';
    });

    presetBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        presetBtns.forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        var p = PRESETS[btn.dataset.preset];
        if (p) {
          Object.assign(self.sim.config, p);
          inputSAng.value = p.sensorAngle;
          valSAng.textContent = p.sensorAngle.toFixed(2) + ' rad';
          inputSDist.value = p.sensorDist;
          valSDist.textContent = p.sensorDist + ' px';
        }
      });
    });

    this.start();
  };

  return {
    PRESETS: PRESETS,
    createPhysarumSimulation: createPhysarumSimulation,
    sampleTrail: sampleTrail,
    decideSteeringAngle: decideSteeringAngle,
    stepPhysarum: stepPhysarum,
    PhysarumApp: PhysarumApp
  };
});
