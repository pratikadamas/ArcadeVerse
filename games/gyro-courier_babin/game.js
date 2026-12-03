/**
 * Gyro Courier - Two-Wheeled Self-Balancing Cargo Delivery Platformer
 * Inverted-pendulum balance physics, PID stabilizer assist, stacked cargo inertia,
 * terrain slope normal alignment, and 8 urban obstacle courses.
 */

class GyroPendulumPhysics {
  /**
   * Computes angular acceleration and wheel translation for inverted pendulum
   * theta: tilt angle in radians (0 = vertical, positive = lean forward)
   */
  static evaluateStep(courier, inputs, slopeAngle = 0, dt = 0.016) {
    const g = 9.81;
    const l = 1.2; // Pendulum center of mass height (m)
    const m = 65;  // Total mass (courier + frame + parcels)

    // Manual torque input + PID stabilizing assist
    let controlTorque = 0;
    if (inputs.tiltLeft) controlTorque -= 35;
    if (inputs.tiltRight) controlTorque += 35;

    // PID balancing control to restore verticality: tau = -Kp*theta - Kd*omega
    const kp = 1200.0;
    const kd = 120.0;
    const autoStabilizer = -kp * (courier.theta - slopeAngle) - kd * courier.omega;
    controlTorque += autoStabilizer;

    // Angular acceleration alpha = (g/l)*sin(theta) + controlTorque / (m*l^2)
    const gravityTorque = (g / l) * Math.sin(courier.theta);
    const alpha = gravityTorque + controlTorque / (m * l * l);

    courier.omega += alpha * dt;
    courier.theta += courier.omega * dt;

    // Linear wheel acceleration proportional to lean angle
    const forwardAcc = g * Math.sin(courier.theta) * 1.8;
    courier.vx += forwardAcc * dt;
    courier.vx *= 0.985; // Rolling resistance

    courier.x += courier.vx * dt * 40;

    // Check tumble condition (> 48 degrees)
    const isTumbled = Math.abs(courier.theta) > 0.85;

    return { alpha, forwardAcc, isTumbled };
  }
}

const GYRO_COURSES = [
  { id: 1, name: 'Downtown Asphalt Strip', length: 700, parcels: 4, ramps: 2 },
  { id: 2, name: 'Curbstone Plaza', length: 850, parcels: 4, ramps: 3 },
  { id: 3, name: 'Seesaw Subway Promenade', length: 1000, parcels: 5, ramps: 4 },
  { id: 4, name: 'Cobblestone Old Town', length: 1100, parcels: 5, ramps: 4 },
  { id: 5, name: 'Skyway Ramp Boulevard', length: 1250, parcels: 6, ramps: 5 },
  { id: 6, name: 'Industrial Dockyards', length: 1400, parcels: 6, ramps: 6 },
  { id: 7, name: 'Steep Hillside Switchbacks', length: 1550, parcels: 6, ramps: 7 },
  { id: 8, name: 'Metropolitan Grand Delivery', length: 1800, parcels: 7, ramps: 8 }
];

class GyroCourierGame {
  constructor(canvasWidth = 800, canvasHeight = 540) {
    this.width = canvasWidth;
    this.height = canvasHeight;
    this.courseIndex = 0;

    this.courier = {
      x: 100,
      y: 420,
      vx: 0,
      vy: 0,
      theta: 0, // Radians lean angle
      omega: 0, // Angular velocity
      isGrounded: true
    };

    this.parcels = [];
    this.terrain = [];
    this.isDelivered = false;
    this.isCrashed = false;

    this.initCourse(0);
  }

  initCourse(idx) {
    this.courseIndex = idx;
    const course = GYRO_COURSES[idx];
    this.isDelivered = false;
    this.isCrashed = false;

    this.courier.x = 100;
    this.courier.y = 420;
    this.courier.vx = 0;
    this.courier.vy = 0;
    this.courier.theta = 0;
    this.courier.omega = 0;

    // Stack parcels
    this.parcels = [];
    for (let i = 0; i < course.parcels; i++) {
      this.parcels.push({
        id: i,
        yOffset: 25 + i * 14,
        isDropped: false
      });
    }

    // Generate terrain profile
    this.terrain = [];
    for (let x = 0; x <= course.length + 300; x += 40) {
      let groundY = 440;
      // Add ramps
      if (x > 250 && x < 400) groundY -= Math.sin(((x - 250) / 150) * Math.PI) * 45;
      if (x > 600 && x < 850) groundY -= Math.sin(((x - 600) / 250) * Math.PI) * 60;
      if (x > 1100 && x < 1350) groundY -= Math.sin(((x - 1100) / 250) * Math.PI) * 70;

      this.terrain.push({ x, y: groundY });
    }
  }

  getGroundHeightAt(x) {
    const idx = Math.floor(x / 40);
    if (idx >= 0 && idx < this.terrain.length) {
      return this.terrain[idx].y;
    }
    return 440;
  }

  getSlopeAt(x) {
    const y1 = this.getGroundHeightAt(x - 20);
    const y2 = this.getGroundHeightAt(x + 20);
    return Math.atan2(y2 - y1, 40);
  }

  update(inputs = { tiltLeft: false, tiltRight: false }, dt = 0.016) {
    if (this.isDelivered || this.isCrashed) return;

    const slope = this.getSlopeAt(this.courier.x);
    const res = GyroPendulumPhysics.evaluateStep(this.courier, inputs, slope, dt);

    if (res.isTumbled) {
      this.isCrashed = true;
      // Scatter all parcels
      this.parcels.forEach(p => p.isDropped = true);
    }

    // Align vertical height to terrain
    const groundY = this.getGroundHeightAt(this.courier.x);
    this.courier.y = groundY - 24;

    // Check parcel inertia drop if tilt is excessive
    if (Math.abs(this.courier.theta) > 0.45) {
      const topIntact = this.parcels.slice().reverse().find(p => !p.isDropped);
      if (topIntact && Math.random() < 0.08) {
        topIntact.isDropped = true;
      }
    }

    // Check delivery zone
    const course = GYRO_COURSES[this.courseIndex];
    if (this.courier.x >= course.length) {
      this.isDelivered = true;
    }
  }
}

// Browser GUI & Canvas Rendering
if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('gyro-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const game = new GyroCourierGame(canvas.width, canvas.height);

    const courseBadge = document.getElementById('course-badge');
    const tiltVal = document.getElementById('tilt-val');
    const parcelVal = document.getElementById('parcel-val');
    const speedVal = document.getElementById('speed-val');
    const distanceVal = document.getElementById('distance-val');

    const btnRestart = document.getElementById('btn-restart');
    const btnHelp = document.getElementById('btn-help');
    const btnCloseModal = document.getElementById('btn-close-modal');
    const helpModal = document.getElementById('help-modal');

    const overlayScreen = document.getElementById('overlay-screen');
    const overlayTitle = document.getElementById('overlay-title');
    const overlayMsg = document.getElementById('overlay-msg');
    const btnNextCourse = document.getElementById('btn-next-course');
    const btnRetry = document.getElementById('btn-retry');

    function updateHud() {
      const course = GYRO_COURSES[game.courseIndex];
      if (courseBadge) courseBadge.textContent = `COURSE ${course.id} / ${GYRO_COURSES.length} (${course.name})`;

      const deg = (game.courier.theta * 180 / Math.PI);
      if (tiltVal) {
        tiltVal.textContent = `${deg.toFixed(1)} DEG`;
        const absDeg = Math.abs(deg);
        tiltVal.className = `telemetry-val ${absDeg < 15 ? 'safe' : (absDeg < 30 ? 'warn' : 'danger')}`;
      }

      const intactCount = game.parcels.filter(p => !p.isDropped).length;
      if (parcelVal) parcelVal.textContent = `${intactCount} / ${game.parcels.length} INTACT`;

      if (speedVal) speedVal.textContent = `${Math.abs(Math.round(game.courier.vx * 3.6))} km/h`;

      const distRemaining = Math.max(0, course.length - game.courier.x);
      if (distanceVal) distanceVal.textContent = `${Math.round(distRemaining)} m`;

      if (game.isCrashed) {
        overlayScreen.style.display = 'flex';
        overlayTitle.textContent = 'TRANSPORTER TUMBLED';
        overlayMsg.textContent = 'Lean angle exceeded gyroscopic torque threshold!';
        btnNextCourse.style.display = 'none';
      } else if (game.isDelivered) {
        overlayScreen.style.display = 'flex';
        overlayTitle.textContent = 'DELIVERY SUCCESSFUL';
        overlayMsg.textContent = `Arrived with ${intactCount} intact parcels!`;
        btnNextCourse.style.display = 'block';
      }
    }

    const keys = {};
    window.addEventListener('keydown', (e) => {
      keys[e.key.toLowerCase()] = true;
    });
    window.addEventListener('keyup', (e) => {
      keys[e.key.toLowerCase()] = false;
    });

    btnRestart?.addEventListener('click', () => {
      game.initCourse(game.courseIndex);
      overlayScreen.style.display = 'none';
      updateHud();
    });

    btnNextCourse?.addEventListener('click', () => {
      overlayScreen.style.display = 'none';
      if (game.courseIndex < GYRO_COURSES.length - 1) {
        game.initCourse(game.courseIndex + 1);
      } else {
        game.initCourse(0);
      }
      updateHud();
    });

    btnRetry?.addEventListener('click', () => {
      btnRestart.click();
    });

    btnHelp?.addEventListener('click', () => {
      if (helpModal) helpModal.style.display = 'flex';
    });
    btnCloseModal?.addEventListener('click', () => {
      if (helpModal) helpModal.style.display = 'none';
    });

    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Camera smoothly tracks courier horizontally
      const camX = game.courier.x - 200;

      ctx.save();
      ctx.translate(-camX, 0);

      // Draw Terrain / Ramps
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(0, canvas.height);
      for (const pt of game.terrain) {
        ctx.lineTo(pt.x, pt.y);
      }
      ctx.lineTo(game.terrain[game.terrain.length - 1].x, canvas.height);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#06b6d4';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < game.terrain.length; i++) {
        const pt = game.terrain[i];
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();

      // Draw Delivery Zone Goal Marker
      const course = GYRO_COURSES[game.courseIndex];
      ctx.fillStyle = 'rgba(16, 185, 129, 0.3)';
      ctx.fillRect(course.length, 0, 80, canvas.height);
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2;
      ctx.strokeRect(course.length, 0, 80, canvas.height);

      ctx.fillStyle = '#10b981';
      ctx.font = 'bold 12px monospace';
      ctx.fillText('DELIVERY ZONE', course.length + 8, 320);

      // Draw Self-Balancing Transporter
      ctx.save();
      ctx.translate(game.courier.x, game.courier.y);
      ctx.rotate(game.courier.theta);

      // Wheel base
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#06b6d4';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Vertical Segway Stem & Handlebar
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -50);
      ctx.lineTo(6, -52);
      ctx.stroke();

      // Draw Stacked Cargo Parcels
      game.parcels.forEach((p, idx) => {
        if (!p.isDropped) {
          ctx.fillStyle = idx % 2 === 0 ? '#f59e0b' : '#d97706';
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1;
          ctx.fillRect(-12, -p.yOffset, 24, 10);
          ctx.strokeRect(-12, -p.yOffset, 24, 10);
        }
      });

      ctx.restore();

      ctx.restore();
    }

    function loop() {
      const inputs = {
        tiltLeft: keys['a'] || keys['arrowleft'],
        tiltRight: keys['d'] || keys['arrowright']
      };

      game.update(inputs, 0.016);
      draw();
      updateHud();
      requestAnimationFrame(loop);
    }

    requestAnimationFrame(loop);
  });
}

// Export for Node testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { GyroPendulumPhysics, GyroCourierGame, GYRO_COURSES };
}
