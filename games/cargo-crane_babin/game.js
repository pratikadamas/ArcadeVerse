/**
 * Cargo Crane - Gantry Counterweight Stacking & Wave-Sway Balance Simulator
 * Coupled Trolley Acceleration, Pendulum Anti-Sway & Buoyant Barge Mechanics
 * ArcadeVerse - Pure Vanilla JavaScript (Zero external libraries)
 */

(function (global) {
  'use strict';

  // --- AUDIO SYNTHESIZER ---
  class CraneAudio {
    constructor() {
      this.ctx = null;
    }

    init() {
      if (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) {
        if (!this.ctx) {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          this.ctx = new AudioCtx();
        }
      }
    }

    playClang() {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(260, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(110, this.ctx.currentTime + 0.15);

      gain.gain.setValueAtTime(0.18, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.2);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.2);
    }

    playMotor() {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(90, this.ctx.currentTime);

      gain.gain.setValueAtTime(0.04, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.08);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.08);
    }

    playSplash() {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, this.ctx.currentTime);
      osc.frequency.linearRampToValueAtTime(40, this.ctx.currentTime + 0.3);

      gain.gain.setValueAtTime(0.15, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.35);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.35);
    }
  }

  // --- CARGO MANIFEST TYPES ---
  const CargoType = {
    LIGHT:   { name: 'LIGHT (5T)',   mass: 5,  color: '#38bdf8', width: 44, height: 26 },
    MEDIUM:  { name: 'MEDIUM (10T)', mass: 10, color: '#f59e0b', width: 52, height: 28 },
    HEAVY:   { name: 'HEAVY (20T)',  mass: 20, color: '#ef4444', width: 60, height: 32 },
    HAZMAT:  { name: 'HAZMAT (12T)', mass: 12, color: '#10b981', width: 48, height: 28, fragile: true }
  };

  // --- 6 PROGRESSIVE HARBOR SHIFTS ---
  const SHIFTS = [
    {
      id: 1,
      name: 'Shift 1: Calm Waters',
      bargeWidth: 320,
      waveSwell: 0.015,
      windGust: 0,
      targetQuota: 5,
      manifest: [CargoType.LIGHT, CargoType.MEDIUM, CargoType.LIGHT, CargoType.MEDIUM, CargoType.LIGHT]
    },
    {
      id: 2,
      name: 'Shift 2: Harbor Swell',
      bargeWidth: 300,
      waveSwell: 0.035,
      windGust: 12,
      targetQuota: 5,
      manifest: [CargoType.MEDIUM, CargoType.HEAVY, CargoType.LIGHT, CargoType.MEDIUM, CargoType.HEAVY]
    },
    {
      id: 3,
      name: 'Shift 3: Fragile Hazmat Delivery',
      bargeWidth: 290,
      waveSwell: 0.04,
      windGust: 18,
      targetQuota: 6,
      manifest: [CargoType.LIGHT, CargoType.HAZMAT, CargoType.MEDIUM, CargoType.HAZMAT, CargoType.HEAVY, CargoType.LIGHT]
    },
    {
      id: 4,
      name: 'Shift 4: Crosswind Gale',
      bargeWidth: 280,
      waveSwell: 0.06,
      windGust: 32,
      targetQuota: 6,
      manifest: [CargoType.HEAVY, CargoType.MEDIUM, CargoType.HEAVY, CargoType.HAZMAT, CargoType.LIGHT, CargoType.HEAVY]
    },
    {
      id: 5,
      name: 'Shift 5: Narrow Pontoon',
      bargeWidth: 250,
      waveSwell: 0.07,
      windGust: 24,
      targetQuota: 6,
      manifest: [CargoType.MEDIUM, CargoType.HAZMAT, CargoType.HEAVY, CargoType.HAZMAT, CargoType.MEDIUM, CargoType.LIGHT]
    },
    {
      id: 6,
      name: 'Shift 6: Storm Surge Stacking',
      bargeWidth: 240,
      waveSwell: 0.09,
      windGust: 45,
      targetQuota: 7,
      manifest: [CargoType.HEAVY, CargoType.HAZMAT, CargoType.HEAVY, CargoType.MEDIUM, CargoType.HEAVY, CargoType.HAZMAT, CargoType.LIGHT]
    }
  ];

  // --- GAME ENGINE ---
  class CargoCraneGame {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas ? canvas.getContext('2d') : null;
      this.audio = new CraneAudio();

      this.currentShiftIdx = 0;
      this.gameState = 'START'; // 'START', 'PLAYING', 'VICTORY', 'GAMEOVER'

      // Gantry Trolley
      this.trolley = {
        x: 400,
        vx: 0,
        maxSpeed: 180,
        accel: 280
      };

      // Winch & Cable Pendulum
      this.cable = {
        length: 140,
        theta: 0, // radians
        omega: 0  // angular velocity
      };

      // Active Cargo hanging on spreader
      this.activeCrate = null;
      this.manifestIndex = 0;

      // Floating Barge
      this.barge = {
        x: 400,
        y: 450,
        width: 300,
        height: 24,
        tilt: 0, // radians
        tiltVelocity: 0,
        stackedCrates: [] // { relX, y, cargoType }
      };

      this.waveTime = 0;
      this.windForce = 0;
      this.keys = { left: false, right: false, up: false, down: false };
    }

    loadShift(idx) {
      this.currentShiftIdx = idx % SHIFTS.length;
      const shift = SHIFTS[this.currentShiftIdx];

      this.trolley.x = 400;
      this.trolley.vx = 0;
      this.cable.length = 140;
      this.cable.theta = 0;
      this.cable.omega = 0;

      this.barge.width = shift.bargeWidth;
      this.barge.tilt = 0;
      this.barge.tiltVelocity = 0;
      this.barge.stackedCrates = [];

      this.manifestIndex = 0;
      this.activeCrate = shift.manifest[0];
      this.waveTime = 0;
      this.windForce = shift.windGust;
      this.gameState = 'PLAYING';
    }

    // Pendulum Angular Acceleration coupled with Trolley Acceleration:
    // alpha = -(g / L) * sin(theta) - (a_trolley / L) * cos(theta) - damping * omega
    computePendulumAlpha(theta, omega, cableLen, trolleyAccel, g = 500) {
      const gravityTorque = -(g / cableLen) * Math.sin(theta);
      const trolleyCoupling = -(trolleyAccel / cableLen) * Math.cos(theta);
      const damping = -0.6 * omega;
      return gravityTorque + trolleyCoupling + damping;
    }

    // Compute Composite Center of Mass and Resulting Tilt Torque of Barge
    computeBargeTiltTorque(stackedCrates, bargeWidth, waveTorque) {
      let comTorque = 0;
      let totalMass = 80; // Barge hull tare mass

      for (const crate of stackedCrates) {
        comTorque += crate.relX * crate.cargoType.mass;
        totalMass += crate.cargoType.mass;
      }

      // Restoring buoyancy spring torque
      const buoyancyRestoring = -240;
      return {
        tiltAccel: (comTorque * 9.8 + waveTorque) / (totalMass * 40) + buoyancyRestoring * 0.005,
        centerOfMassX: comTorque / totalMass
      };
    }

    releaseContainer() {
      if (!this.activeCrate || this.gameState !== 'PLAYING') return;

      const shift = SHIFTS[this.currentShiftIdx];
      const crate = this.activeCrate;

      // Calculate suspended container position in world coordinates
      const crateX = this.trolley.x + Math.sin(this.cable.theta) * this.cable.length;
      const crateY = 60 + Math.cos(this.cable.theta) * this.cable.length;

      // Check if container lands within barge bounds
      const bargeLeft = this.barge.x - this.barge.width / 2;
      const bargeRight = this.barge.x + this.barge.width / 2;

      if (crateX >= bargeLeft && crateX <= bargeRight && crateY >= 380) {
        // Safe drop onto barge!
        const relX = crateX - this.barge.x;
        this.barge.stackedCrates.push({
          relX,
          y: crateY,
          cargoType: crate
        });

        this.audio.playClang();
        this.manifestIndex++;

        if (this.manifestIndex >= shift.manifest.length) {
          this.activeCrate = null;
          this.gameState = 'VICTORY';
        } else {
          this.activeCrate = shift.manifest[this.manifestIndex];
          this.cable.length = 130;
          this.cable.theta = 0;
        }
      } else {
        // Splash into harbor! Mission Over
        this.audio.playSplash();
        this.gameState = 'GAMEOVER';
      }
    }

    update(dt = 1 / 60) {
      if (this.gameState !== 'PLAYING') return;
      const shift = SHIFTS[this.currentShiftIdx];

      this.waveTime += dt;

      // 1. Move Gantry Trolley
      let trolleyInput = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
      const prevVx = this.trolley.vx;

      if (trolleyInput !== 0) {
        this.trolley.vx += trolleyInput * this.trolley.accel * dt;
        this.trolley.vx = Math.max(-this.trolley.maxSpeed, Math.min(this.trolley.maxSpeed, this.trolley.vx));
        this.audio.playMotor();
      } else {
        this.trolley.vx *= 0.92; // braking friction
      }

      const trolleyAccel = (this.trolley.vx - prevVx) / dt;
      this.trolley.x += this.trolley.vx * dt;
      this.trolley.x = Math.max(120, Math.min(680, this.trolley.x));

      // Winch cable
      if (this.keys.up) this.cable.length = Math.max(80, this.cable.length - 120 * dt);
      if (this.keys.down) this.cable.length = Math.min(380, this.cable.length + 120 * dt);

      // 2. Continuous-Time Coupled Pendulum Physics
      const alpha = this.computePendulumAlpha(this.cable.theta, this.cable.omega, this.cable.length, trolleyAccel);
      this.cable.omega += alpha * dt;
      this.cable.theta += this.cable.omega * dt;

      // 3. Floating Barge Buoyancy & Tilt
      const waveTorque = Math.sin(this.waveTime * 2.2) * (shift.waveSwell * 6000);
      const { tiltAccel } = this.computeBargeTiltTorque(this.barge.stackedCrates, this.barge.width, waveTorque);

      this.barge.tiltVelocity += tiltAccel * dt;
      this.barge.tiltVelocity *= 0.94; // hydro damping
      this.barge.tilt += this.barge.tiltVelocity * dt;

      // Critical Capsize threshold (|tilt| > 22 degrees ~= 0.38 rad)
      if (Math.abs(this.barge.tilt) > 0.38) {
        this.gameState = 'GAMEOVER';
        this.audio.playSplash();
      }
    }

    render() {
      if (!this.ctx) return;
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#06121e';
      ctx.fillRect(0, 0, w, h);

      // Overhead Gantry Rail (y = 50)
      ctx.fillStyle = '#334155';
      ctx.fillRect(40, 44, w - 80, 14);

      // Draw Trolley
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(this.trolley.x - 24, 40, 48, 22);

      // Draw Hanging Cable
      const crateX = this.trolley.x + Math.sin(this.cable.theta) * this.cable.length;
      const crateY = 60 + Math.cos(this.cable.theta) * this.cable.length;

      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(this.trolley.x, 60);
      ctx.lineTo(crateX, crateY);
      ctx.stroke();

      // Draw Suspended Container
      if (this.activeCrate) {
        ctx.save();
        ctx.translate(crateX, crateY);
        ctx.rotate(this.cable.theta);

        ctx.fillStyle = this.activeCrate.color;
        ctx.fillRect(-this.activeCrate.width / 2, 0, this.activeCrate.width, this.activeCrate.height);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-this.activeCrate.width / 2, 0, this.activeCrate.width, this.activeCrate.height);
        ctx.restore();
      }

      // Draw Waterline & Harbor Waves
      ctx.fillStyle = '#0369a1';
      ctx.fillRect(0, 440, w, h - 440);

      // Draw Buoyant Barge Hull
      ctx.save();
      ctx.translate(this.barge.x, this.barge.y);
      ctx.rotate(this.barge.tilt);

      // Barge deck
      ctx.fillStyle = '#475569';
      ctx.fillRect(-this.barge.width / 2, -this.barge.height / 2, this.barge.width, this.barge.height);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2;
      ctx.strokeRect(-this.barge.width / 2, -this.barge.height / 2, this.barge.width, this.barge.height);

      // Draw Stacked Crates on Barge
      for (const crate of this.barge.stackedCrates) {
        ctx.fillStyle = crate.cargoType.color;
        ctx.fillRect(crate.relX - crate.cargoType.width / 2, -this.barge.height / 2 - crate.cargoType.height, crate.cargoType.width, crate.cargoType.height);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.strokeRect(crate.relX - crate.cargoType.width / 2, -this.barge.height / 2 - crate.cargoType.height, crate.cargoType.width, crate.cargoType.height);
      }

      ctx.restore();
    }
  }

  // --- BROWSER DOM INITIALIZATION ---
  if (typeof window !== 'undefined') {
    window.addEventListener('DOMContentLoaded', () => {
      const canvas = document.getElementById('game-canvas');
      if (!canvas) return;

      const game = new CargoCraneGame(canvas);
      window.cargoCraneInstance = game;

      const overlay = document.getElementById('overlay-screen');
      const startBtn = document.getElementById('start-btn');
      const title = document.getElementById('overlay-title');
      const msg = document.getElementById('overlay-msg');

      const shiftVal = document.getElementById('shift-val');
      const stackedVal = document.getElementById('stacked-val');
      const tiltVal = document.getElementById('tilt-val');
      const windVal = document.getElementById('wind-val');
      const cargoVal = document.getElementById('cargo-val');

      const btnL = document.getElementById('btn-left');
      const btnR = document.getElementById('btn-right');
      const btnU = document.getElementById('btn-up');
      const btnD = document.getElementById('btn-down');
      const btnDrop = document.getElementById('btn-drop');

      startBtn.addEventListener('click', () => {
        game.audio.init();
        if (game.gameState === 'VICTORY') {
          game.loadShift(game.currentShiftIdx + 1);
        } else {
          game.loadShift(game.currentShiftIdx);
        }
        overlay.classList.add('hidden');
      });

      if (btnL) {
        btnL.addEventListener('pointerdown', () => { game.keys.left = true; });
        btnL.addEventListener('pointerup', () => { game.keys.left = false; });
      }
      if (btnR) {
        btnR.addEventListener('pointerdown', () => { game.keys.right = true; });
        btnR.addEventListener('pointerup', () => { game.keys.right = false; });
      }
      if (btnU) {
        btnU.addEventListener('pointerdown', () => { game.keys.up = true; });
        btnU.addEventListener('pointerup', () => { game.keys.up = false; });
      }
      if (btnD) {
        btnD.addEventListener('pointerdown', () => { game.keys.down = true; });
        btnD.addEventListener('pointerup', () => { game.keys.down = false; });
      }
      if (btnDrop) {
        btnDrop.addEventListener('click', () => { game.releaseContainer(); });
      }

      // Keyboard
      window.addEventListener('keydown', (e) => {
        if (e.code === 'KeyA' || e.code === 'ArrowLeft') game.keys.left = true;
        if (e.code === 'KeyD' || e.code === 'ArrowRight') game.keys.right = true;
        if (e.code === 'KeyW' || e.code === 'ArrowUp') game.keys.up = true;
        if (e.code === 'KeyS' || e.code === 'ArrowDown') game.keys.down = true;
        if (e.code === 'Space') game.releaseContainer();
        if (e.code === 'KeyR') game.loadShift(game.currentShiftIdx);
      });

      window.addEventListener('keyup', (e) => {
        if (e.code === 'KeyA' || e.code === 'ArrowLeft') game.keys.left = false;
        if (e.code === 'KeyD' || e.code === 'ArrowRight') game.keys.right = false;
        if (e.code === 'KeyW' || e.code === 'ArrowUp') game.keys.up = false;
        if (e.code === 'KeyS' || e.code === 'ArrowDown') game.keys.down = false;
      });

      let lastTime = performance.now();
      function loop(now) {
        const dt = Math.min(0.1, (now - lastTime) / 1000);
        lastTime = now;

        game.update(dt);
        game.render();

        const s = SHIFTS[game.currentShiftIdx];
        if (shiftVal) shiftVal.textContent = `${game.currentShiftIdx + 1} / ${SHIFTS.length}`;
        if (stackedVal) stackedVal.textContent = `${game.barge.stackedCrates.length} / ${s.manifest.length}`;
        const deg = (game.barge.tilt * 180 / Math.PI).toFixed(1);
        if (tiltVal) tiltVal.textContent = `${deg} deg`;
        if (windVal) windVal.textContent = `${s.windGust} kts`;
        if (cargoVal) cargoVal.textContent = game.activeCrate ? game.activeCrate.name : 'ALL STACKED';

        if (game.gameState === 'VICTORY') {
          title.textContent = 'SHIFT COMPLETE';
          msg.textContent = `All ${s.manifest.length} cargo units stacked securely without capsizing!`;
          startBtn.textContent = 'NEXT SHIFT';
          overlay.classList.remove('hidden');
        } else if (game.gameState === 'GAMEOVER') {
          title.textContent = 'CARGO LOST';
          msg.textContent = 'Container fell into the harbor or the barge capsized!';
          startBtn.textContent = 'RETRY SHIFT';
          overlay.classList.remove('hidden');
        }

        requestAnimationFrame(loop);
      }
      requestAnimationFrame(loop);
    });
  }

  const API = {
    CargoType,
    SHIFTS,
    CargoCraneGame
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof window !== 'undefined') {
    window.CargoCrane = API;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
