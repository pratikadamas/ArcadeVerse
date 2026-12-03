/**
 * assets/js/newtons-cradle.js
 * Newton's Cradle & Elastic Multi-Pendulum Collision Physics Engine
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NewtonsCradle = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  class NewtonsCradleEngine {
    constructor(options = {}) {
      this.ballCount = options.ballCount || 5;
      this.restitution = options.restitution !== undefined ? options.restitution : 0.99;
      this.gravity = options.gravity !== undefined ? options.gravity : 9.81;
      this.length = options.length || 240; // string length in px
      this.radius = options.radius || 24; // ball radius in px
      this.damping = options.damping !== undefined ? options.damping : 0.9995;
      this.spacing = this.radius * 2;
      this.originX = options.originX || 400;
      this.originY = options.originY || 80;
      this.massPreset = options.massPreset || 'equal';

      this.balls = [];
      this.draggedBallIndex = -1;
      this.totalKineticEnergy = 0;
      this.totalLinearMomentum = 0;

      this.initBalls();
    }

    initBalls() {
      this.balls = [];
      const totalWidth = (this.ballCount - 1) * this.spacing;
      const startX = this.originX - totalWidth / 2;

      for (let i = 0; i < this.ballCount; i++) {
        let mass = 1.0;
        if (this.massPreset === 'heavy-center' && i === Math.floor(this.ballCount / 2)) {
          mass = 2.5;
        } else if (this.massPreset === 'graduated') {
          mass = 0.5 + (i * 0.5);
        }

        this.balls.push({
          index: i,
          anchorX: startX + i * this.spacing,
          anchorY: this.originY,
          theta: 0,       // angle in radians
          omega: 0,       // angular velocity (rad/s)
          alpha: 0,       // angular acceleration
          mass: mass,
          x: startX + i * this.spacing,
          y: this.originY + this.length
        });
      }
      this.updatePositions();
    }

    setBallCount(count) {
      this.ballCount = Math.max(3, Math.min(9, count));
      this.initBalls();
    }

    setRestitution(e) {
      this.restitution = Math.max(0.2, Math.min(1.0, e));
    }

    setGravity(g) {
      this.gravity = Math.max(0, g);
    }

    setMassPreset(preset) {
      this.massPreset = preset;
      this.initBalls();
    }

    updatePositions() {
      for (let i = 0; i < this.balls.length; i++) {
        const b = this.balls[i];
        b.x = b.anchorX + this.length * Math.sin(b.theta);
        b.y = b.anchorY + this.length * Math.cos(b.theta);
      }
    }

    // Step physics with sub-stepping for energy stability
    step(dt) {
      const subSteps = 8;
      const subDt = dt / subSteps;

      for (let step = 0; step < subSteps; step++) {
        // 1. Angular dynamics for unpinned / non-dragged balls
        for (let i = 0; i < this.balls.length; i++) {
          if (i === this.draggedBallIndex) continue;
          const b = this.balls[i];
          // Restoring torque from gravity: alpha = - (g / L) * sin(theta)
          b.alpha = - (this.gravity / (this.length / 50)) * Math.sin(b.theta);
          b.omega += b.alpha * subDt;
          b.omega *= Math.pow(this.damping, subDt);
          b.theta += b.omega * subDt;
        }

        this.updatePositions();

        // 2. Pairwise collision impulse resolution along the chain
        this.resolveCollisions();
      }

      // Calculate total kinetic energy and momentum
      this.calculateMetrics();
    }

    resolveCollisions() {
      // 1D sequential collision check for adjacent pendulum bobs
      for (let i = 0; i < this.balls.length - 1; i++) {
        const b1 = this.balls[i];
        const b2 = this.balls[i + 1];

        // Linear approximation along arc: arc velocity v = omega * L
        const v1 = b1.omega * this.length;
        const v2 = b2.omega * this.length;

        // Tangential displacement check along x-axis
        const dist = b2.x - b1.x;
        const minDist = this.radius * 2;

        if (dist < minDist && (v1 - v2) > 0) {
          // Collision occurs
          const m1 = b1.mass;
          const m2 = b2.mass;
          const e = this.restitution;

          // 1D elastic/inelastic collision formula
          const newV1 = ((m1 - e * m2) * v1 + (1 + e) * m2 * v2) / (m1 + m2);
          const newV2 = ((1 + e) * m1 * v1 + (m2 - e * m1) * v2) / (m1 + m2);

          b1.omega = newV1 / this.length;
          b2.omega = newV2 / this.length;

          // Prevent spatial overlap
          const overlap = minDist - dist;
          const correction = overlap / 2;
          b1.theta -= correction / this.length;
          b2.theta += correction / this.length;
          this.updatePositions();
        }
      }
    }

    calculateMetrics() {
      let ke = 0;
      let p = 0;
      for (let i = 0; i < this.balls.length; i++) {
        const b = this.balls[i];
        const v = b.omega * this.length;
        ke += 0.5 * b.mass * v * v;
        p += b.mass * v;
      }
      this.totalKineticEnergy = ke;
      this.totalLinearMomentum = p;
    }

    pullBack(ballCount, angle = -Math.PI / 4) {
      this.initBalls();
      for (let i = 0; i < ballCount && i < this.balls.length; i++) {
        this.balls[i].theta = angle;
        this.balls[i].omega = 0;
      }
      this.updatePositions();
    }
  }

  function initLab(containerId) {
    if (typeof document === 'undefined') return null;
    const container = document.getElementById(containerId);
    if (!container) return null;

    container.innerHTML = `
      <div class="newtons-cradle-lab">
        <div class="nc-header">
          <div class="nc-title">Newton's Cradle & Momentum Transfer Lab</div>
        </div>
        <div class="nc-canvas-wrapper">
          <canvas id="nc-canvas" width="800" height="460" class="nc-canvas"></canvas>
          <div class="nc-stats-overlay">
            <div>Kinetic Energy: <span id="nc-stat-ke">0.00</span> J</div>
            <div>Linear Momentum: <span id="nc-stat-p">0.00</span> kg·px/s</div>
          </div>
        </div>
        <div class="nc-controls-grid">
          <div class="nc-control-group">
            <label>Pendulum Count <span id="nc-val-count">5</span></label>
            <input type="range" id="nc-input-count" min="3" max="7" value="5" step="1">
          </div>
          <div class="nc-control-group">
            <label>Restitution (e) <span id="nc-val-rest">0.99</span></label>
            <input type="range" id="nc-input-rest" min="0.5" max="1.0" value="0.99" step="0.01">
          </div>
          <div class="nc-control-group">
            <label>Gravity (g) <span id="nc-val-grav">9.8</span></label>
            <input type="range" id="nc-input-grav" min="2" max="25" value="9.8" step="0.2">
          </div>
          <div class="nc-control-group">
            <label>Mass Distribution</label>
            <select id="nc-select-mass">
              <option value="equal">Equal Mass (1.0x)</option>
              <option value="heavy-center">Heavy Center (2.5x)</option>
              <option value="graduated">Graduated (0.5x to 3.0x)</option>
            </select>
          </div>
        </div>
        <div class="nc-button-row">
          <button class="nc-btn nc-btn-accent" id="nc-btn-pull-1">Pull 1 Ball</button>
          <button class="nc-btn nc-btn-accent" id="nc-btn-pull-2">Pull 2 Balls</button>
          <button class="nc-btn nc-btn-accent" id="nc-btn-pull-3">Pull 3 Balls</button>
          <button class="nc-btn" id="nc-btn-reset">Reset Rest Position</button>
        </div>
      </div>
    `;

    const canvas = container.querySelector('#nc-canvas');
    const ctx = canvas.getContext('2d');
    const engine = new NewtonsCradleEngine({
      originX: canvas.width / 2,
      originY: 70,
      length: 250,
      radius: 22
    });

    let isDragging = false;
    let draggedIndex = -1;

    function render() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Draw top support bar
      ctx.strokeStyle = '#30363d';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(canvas.width / 2 - 200, engine.originY);
      ctx.lineTo(canvas.width / 2 + 200, engine.originY);
      ctx.stroke();

      // Draw support stand legs
      ctx.strokeStyle = '#21262d';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(canvas.width / 2 - 200, engine.originY);
      ctx.lineTo(canvas.width / 2 - 230, engine.originY + 340);
      ctx.moveTo(canvas.width / 2 + 200, engine.originY);
      ctx.lineTo(canvas.width / 2 + 230, engine.originY + 340);
      ctx.stroke();

      // Draw wires and balls
      for (let i = 0; i < engine.balls.length; i++) {
        const b = engine.balls[i];

        // Dual suspension wire (V-shape)
        ctx.strokeStyle = '#8b949e';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(b.anchorX - 12, b.anchorY);
        ctx.lineTo(b.x, b.y);
        ctx.moveTo(b.anchorX + 12, b.anchorY);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        // Bob shadow on base
        ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
        ctx.beginPath();
        ctx.ellipse(b.x, engine.originY + 340, engine.radius * 0.8, 6, 0, 0, Math.PI * 2);
        ctx.fill();

        // Metallic Bob
        const grad = ctx.createRadialGradient(
          b.x - engine.radius * 0.35,
          b.y - engine.radius * 0.35,
          2,
          b.x,
          b.y,
          engine.radius
        );
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.3, '#d0d7de');
        grad.addColorStop(0.7, '#6e7681');
        grad.addColorStop(1, '#24292f');

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(b.x, b.y, engine.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#1f2428';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Mass indicator if non-equal
        if (b.mass !== 1.0) {
          ctx.fillStyle = '#f0f6fc';
          ctx.font = '10px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`${b.mass.toFixed(1)}x`, b.x, b.y + 3);
        }
      }

      // Update overlay metrics
      const keEl = container.querySelector('#nc-stat-ke');
      const pEl = container.querySelector('#nc-stat-p');
      if (keEl) keEl.textContent = Math.abs(engine.totalKineticEnergy).toFixed(2);
      if (pEl) pEl.textContent = Math.abs(engine.totalLinearMomentum).toFixed(2);
    }

    let lastTime = performance.now();
    let animId = null;

    function loop(time) {
      const dt = Math.min(0.033, (time - lastTime) / 1000);
      lastTime = time;

      engine.step(dt);
      render();

      animId = requestAnimationFrame(loop);
    }
    animId = requestAnimationFrame(loop);

    // Mouse / Touch interaction
    function getPointerPos(e) {
      const rect = canvas.getBoundingClientRect();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      return {
        x: clientX - rect.left,
        y: clientY - rect.top
      };
    }

    canvas.addEventListener('mousedown', (e) => {
      const pos = getPointerPos(e);
      for (let i = 0; i < engine.balls.length; i++) {
        const b = engine.balls[i];
        const dist = Math.hypot(pos.x - b.x, pos.y - b.y);
        if (dist <= engine.radius + 6) {
          isDragging = true;
          draggedIndex = i;
          engine.draggedBallIndex = i;
          break;
        }
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (!isDragging || draggedIndex === -1) return;
      const pos = getPointerPos(e);
      const b = engine.balls[draggedIndex];
      const dx = pos.x - b.anchorX;
      const dy = pos.y - b.anchorY;
      b.theta = Math.atan2(dx, Math.max(10, dy));
      b.omega = 0;
      engine.updatePositions();
    });

    window.addEventListener('mouseup', () => {
      if (isDragging) {
        isDragging = false;
        engine.draggedBallIndex = -1;
        draggedIndex = -1;
      }
    });

    // Control bindings
    container.querySelector('#nc-input-count').addEventListener('input', (e) => {
      const val = parseInt(e.target.value, 10);
      container.querySelector('#nc-val-count').textContent = val;
      engine.setBallCount(val);
    });

    container.querySelector('#nc-input-rest').addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      container.querySelector('#nc-val-rest').textContent = val.toFixed(2);
      engine.setRestitution(val);
    });

    container.querySelector('#nc-input-grav').addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      container.querySelector('#nc-val-grav').textContent = val.toFixed(1);
      engine.setGravity(val);
    });

    container.querySelector('#nc-select-mass').addEventListener('change', (e) => {
      engine.setMassPreset(e.target.value);
    });

    container.querySelector('#nc-btn-pull-1').addEventListener('click', () => {
      engine.pullBack(1, -Math.PI / 4);
    });

    container.querySelector('#nc-btn-pull-2').addEventListener('click', () => {
      engine.pullBack(2, -Math.PI / 4);
    });

    container.querySelector('#nc-btn-pull-3').addEventListener('click', () => {
      engine.pullBack(3, -Math.PI / 4);
    });

    container.querySelector('#nc-btn-reset').addEventListener('click', () => {
      engine.initBalls();
    });

    return {
      engine,
      destroy: () => {
        if (animId) cancelAnimationFrame(animId);
      }
    };
  }

  return {
    NewtonsCradleEngine,
    initLab
  };
});
