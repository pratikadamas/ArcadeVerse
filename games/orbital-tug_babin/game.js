/**
 * Orbital Tug - Zero-G Newtonian Salvage Physics Game
 * Multi-Segment Verlet Spring Cable, Thrusters & Hazard Navigation
 * ArcadeVerse - Pure Vanilla JavaScript (Zero external libraries)
 */

(function (global) {
  'use strict';

  // --- AUDIO SYNTHESIZER ---
  class SoundFX {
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

    playThruster() {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      filter.type = 'lowpass';
      filter.frequency.value = 180;

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(60, this.ctx.currentTime);

      gain.gain.setValueAtTime(0.08, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.15);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.15);
    }

    playGrapple() {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, this.ctx.currentTime + 0.1);

      gain.gain.setValueAtTime(0.12, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.2);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.2);
    }

    playAlarm() {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'square';
      osc.frequency.setValueAtTime(320, this.ctx.currentTime);

      gain.gain.setValueAtTime(0.1, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.25);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.25);
    }
  }

  // --- VERLET CABLE PHYSICS ---
  class VerletNode {
    constructor(x, y) {
      this.x = x;
      this.y = y;
      this.oldX = x;
      this.oldY = y;
    }

    update(drag = 0.995) {
      const vx = (this.x - this.oldX) * drag;
      const vy = (this.y - this.oldY) * drag;
      this.oldX = this.x;
      this.oldY = this.y;
      this.x += vx;
      this.y += vy;
    }
  }

  class VerletCable {
    constructor(segmentCount = 5, segmentLength = 14) {
      this.nodes = [];
      this.segmentLength = segmentLength;
      for (let i = 0; i < segmentCount; i++) {
        this.nodes.push(new VerletNode(0, 0));
      }
      this.isAttached = false;
      this.tension = 0;
    }

    reset(startX, startY) {
      for (const node of this.nodes) {
        node.x = startX;
        node.y = startY;
        node.oldX = startX;
        node.oldY = startY;
      }
      this.tension = 0;
    }

    relaxConstraints(shipPos, cargoPos, iterations = 4) {
      if (this.nodes.length < 2) return;

      // Pin first node to ship
      this.nodes[0].x = shipPos.x;
      this.nodes[0].y = shipPos.y;

      if (this.isAttached && cargoPos) {
        // Pin last node to cargo
        const last = this.nodes[this.nodes.length - 1];
        last.x = cargoPos.x;
        last.y = cargoPos.y;
      }

      // Relaxation passes
      for (let iter = 0; iter < iterations; iter++) {
        for (let i = 0; i < this.nodes.length - 1; i++) {
          const n1 = this.nodes[i];
          const n2 = this.nodes[i + 1];

          const dx = n2.x - n1.x;
          const dy = n2.y - n1.y;
          const dist = Math.hypot(dx, dy) || 0.001;
          const diff = (dist - this.segmentLength) / dist;

          const factor1 = (i === 0) ? 0 : 0.5;
          const factor2 = (i + 1 === this.nodes.length - 1 && this.isAttached) ? 0 : 0.5;

          n1.x += dx * diff * factor1;
          n1.y += dy * diff * factor1;
          n2.x -= dx * diff * factor2;
          n2.y -= dy * diff * factor2;
        }
      }

      // Compute total cable tension
      const totalLen = (this.nodes.length - 1) * this.segmentLength;
      const actualDist = Math.hypot(
        this.nodes[this.nodes.length - 1].x - this.nodes[0].x,
        this.nodes[this.nodes.length - 1].y - this.nodes[0].y
      );
      this.tension = Math.max(0, (actualDist - totalLen) / totalLen);
    }
  }

  // --- SECTORS / MISSIONS ---
  const SECTORS = [
    {
      id: 1,
      name: 'Sector 1: Orbital Junk Alley',
      shipStart: { x: 100, y: 300 },
      cargoStart: { x: 220, y: 300 },
      dropZone: { x: 700, y: 300, radius: 60 },
      hazards: [
        { x: 450, y: 220, radius: 24, vx: 0, vy: 0.4 },
        { x: 450, y: 380, radius: 24, vx: 0, vy: -0.4 }
      ]
    },
    {
      id: 2,
      name: 'Sector 2: Asteroid Drift',
      shipStart: { x: 80, y: 150 },
      cargoStart: { x: 180, y: 150 },
      dropZone: { x: 720, y: 480, radius: 60 },
      hazards: [
        { x: 300, y: 250, radius: 30, vx: 0.2, vy: 0.2 },
        { x: 500, y: 350, radius: 36, vx: -0.2, vy: -0.2 }
      ]
    },
    {
      id: 3,
      name: 'Sector 3: Pulsing Minefield',
      shipStart: { x: 80, y: 300 },
      cargoStart: { x: 180, y: 300 },
      dropZone: { x: 700, y: 300, radius: 55 },
      hazards: [
        { x: 320, y: 200, radius: 20, vx: 0, vy: 0.6 },
        { x: 440, y: 400, radius: 20, vx: 0, vy: -0.6 },
        { x: 560, y: 250, radius: 20, vx: 0, vy: 0.8 }
      ]
    },
    {
      id: 4,
      name: 'Sector 4: Gravity Singularity',
      shipStart: { x: 100, y: 500 },
      cargoStart: { x: 100, y: 380 },
      dropZone: { x: 700, y: 120, radius: 55 },
      gravityWell: { x: 400, y: 300, strength: 180 },
      hazards: [
        { x: 280, y: 300, radius: 26, vx: 0, vy: 0.5 },
        { x: 520, y: 300, radius: 26, vx: 0, vy: -0.5 }
      ]
    },
    {
      id: 5,
      name: 'Sector 5: Debris Slalom',
      shipStart: { x: 80, y: 300 },
      cargoStart: { x: 180, y: 300 },
      dropZone: { x: 720, y: 300, radius: 50 },
      hazards: [
        { x: 300, y: 150, radius: 25, vx: 0.3, vy: 0.3 },
        { x: 300, y: 450, radius: 25, vx: -0.3, vy: -0.3 },
        { x: 500, y: 200, radius: 25, vx: 0.2, vy: 0.5 },
        { x: 500, y: 400, radius: 25, vx: -0.2, vy: -0.5 }
      ]
    },
    {
      id: 6,
      name: 'Sector 6: Deep Space Gauntlet',
      shipStart: { x: 60, y: 520 },
      cargoStart: { x: 140, y: 520 },
      dropZone: { x: 740, y: 80, radius: 50 },
      gravityWell: { x: 400, y: 280, strength: 220 },
      hazards: [
        { x: 250, y: 380, radius: 28, vx: 0.4, vy: -0.2 },
        { x: 550, y: 180, radius: 28, vx: -0.4, vy: 0.2 },
        { x: 400, y: 480, radius: 22, vx: 0.5, vy: 0 },
        { x: 400, y: 120, radius: 22, vx: -0.5, vy: 0 }
      ]
    }
  ];

  // --- CORE GAME ENGINE ---
  class OrbitalTugGame {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas ? canvas.getContext('2d') : null;
      this.sound = new SoundFX();

      this.currentSectorIdx = 0;
      this.gameState = 'START'; // 'START', 'PLAYING', 'VICTORY', 'GAMEOVER'

      // Player Tug
      this.ship = {
        x: 100,
        y: 300,
        vx: 0,
        vy: 0,
        angle: 0,
        angularVelocity: 0,
        radius: 16,
        hull: 100,
        fuel: 100
      };

      // Cargo Pod
      this.cargo = {
        x: 220,
        y: 300,
        vx: 0,
        vy: 0,
        radius: 18,
        mass: 2.0
      };

      // Tow Cable
      this.cable = new VerletCable(6, 14);

      // Input keys
      this.keys = {
        thrust: false,
        brake: false,
        rotLeft: false,
        rotRight: false,
        grapple: false
      };

      this.missionTimer = 0;
      this.hazards = [];
    }

    loadSector(idx) {
      this.currentSectorIdx = idx % SECTORS.length;
      const sec = SECTORS[this.currentSectorIdx];

      this.ship.x = sec.shipStart.x;
      this.ship.y = sec.shipStart.y;
      this.ship.vx = 0;
      this.ship.vy = 0;
      this.ship.angle = 0;
      this.ship.angularVelocity = 0;
      this.ship.hull = 100;
      this.ship.fuel = 100;

      this.cargo.x = sec.cargoStart.x;
      this.cargo.y = sec.cargoStart.y;
      this.cargo.vx = 0;
      this.cargo.vy = 0;

      this.cable.reset(this.ship.x, this.ship.y);
      this.cable.isAttached = true;

      this.hazards = sec.hazards.map(h => ({ ...h, origX: h.x, origY: h.y }));
      this.missionTimer = 0;
      this.gameState = 'PLAYING';
    }

    update(dt = 1 / 60) {
      if (this.gameState !== 'PLAYING') return;

      this.missionTimer += dt;
      const sec = SECTORS[this.currentSectorIdx];

      // 1. Ship Controls & Thrust
      if (this.keys.rotLeft) {
        this.ship.angularVelocity -= 3.5 * dt;
        this.consumeFuel(1.5 * dt);
      }
      if (this.keys.rotRight) {
        this.ship.angularVelocity += 3.5 * dt;
        this.consumeFuel(1.5 * dt);
      }

      // Angular drag
      this.ship.angularVelocity *= 0.94;
      this.ship.angle += this.ship.angularVelocity * dt;

      if (this.keys.thrust && this.ship.fuel > 0) {
        const force = 120;
        this.ship.vx += Math.cos(this.ship.angle) * force * dt;
        this.ship.vy += Math.sin(this.ship.angle) * force * dt;
        this.consumeFuel(10 * dt);
        this.sound.playThruster();
      }

      if (this.keys.brake && this.ship.fuel > 0) {
        this.ship.vx *= 0.96;
        this.ship.vy *= 0.96;
        this.consumeFuel(5 * dt);
      }

      // Linear Drag
      this.ship.vx *= 0.998;
      this.ship.vy *= 0.998;
      this.cargo.vx *= 0.998;
      this.cargo.vy *= 0.998;

      // Gravity Well pull
      if (sec.gravityWell) {
        this.applyGravity(this.ship, sec.gravityWell, dt);
        this.applyGravity(this.cargo, sec.gravityWell, dt);
      }

      // Move Ship and Cargo
      this.ship.x += this.ship.vx * dt;
      this.ship.y += this.ship.vy * dt;
      this.cargo.x += this.cargo.vx * dt;
      this.cargo.y += this.cargo.vy * dt;

      // Bounds collision
      this.handleBounds(this.ship);
      this.handleBounds(this.cargo);

      // 2. Verlet Cable & Elastic Spring Tension
      for (const node of this.cable.nodes) {
        node.update();
      }
      this.cable.relaxConstraints(this.ship, this.cargo);

      if (this.cable.isAttached && this.cable.tension > 0) {
        // Taut cable pulls ship and cargo together
        const dx = this.cargo.x - this.ship.x;
        const dy = this.cargo.y - this.ship.y;
        const dist = Math.hypot(dx, dy) || 1;
        const nx = dx / dist;
        const ny = dy / dist;

        const springForce = this.cable.tension * 80;
        // Newton's third law: equal and opposite forces scaled by mass
        this.ship.vx += nx * springForce * dt;
        this.ship.vy += ny * springForce * dt;

        this.cargo.vx -= nx * (springForce / this.cargo.mass) * dt;
        this.cargo.vy -= ny * (springForce / this.cargo.mass) * dt;
      }

      // 3. Update Hazards
      for (const h of this.hazards) {
        h.x += (h.vx || 0) * 60 * dt;
        h.y += (h.vy || 0) * 60 * dt;
        if (h.x < 50 || h.x > 750) h.vx *= -1;
        if (h.y < 50 || h.y > 550) h.vy *= -1;

        // Collision with ship
        if (Math.hypot(this.ship.x - h.x, this.ship.y - h.y) < this.ship.radius + h.radius) {
          this.ship.hull -= 20 * dt;
          this.sound.playAlarm();
        }

        // Collision with cargo
        if (Math.hypot(this.cargo.x - h.x, this.cargo.y - h.y) < this.cargo.radius + h.radius) {
          this.cargo.vx += (this.cargo.x - h.x) * 0.5;
          this.cargo.vy += (this.cargo.y - h.y) * 0.5;
        }
      }

      // 4. Check Drop Zone Victory
      const drop = sec.dropZone;
      const cargoDist = Math.hypot(this.cargo.x - drop.x, this.cargo.y - drop.y);
      const cargoSpeed = Math.hypot(this.cargo.vx, this.cargo.vy);

      if (cargoDist < drop.radius && cargoSpeed < 25) {
        this.gameState = 'VICTORY';
      }

      if (this.ship.hull <= 0) {
        this.gameState = 'GAMEOVER';
      }
    }

    applyGravity(body, well, dt) {
      const dx = well.x - body.x;
      const dy = well.y - body.y;
      const distSq = dx * dx + dy * dy + 400;
      const dist = Math.sqrt(distSq);
      const force = (well.strength * 1000) / distSq;
      body.vx += (dx / dist) * force * dt;
      body.vy += (dy / dist) * force * dt;
    }

    handleBounds(body) {
      const margin = body.radius;
      if (body.x < margin) { body.x = margin; body.vx *= -0.5; }
      if (body.x > 800 - margin) { body.x = 800 - margin; body.vx *= -0.5; }
      if (body.y < margin) { body.y = margin; body.vy *= -0.5; }
      if (body.y > 600 - margin) { body.y = 600 - margin; body.vy *= -0.5; }
    }

    consumeFuel(amount) {
      this.ship.fuel = Math.max(0, this.ship.fuel - amount);
    }

    toggleGrapple() {
      if (this.cable.isAttached) {
        this.cable.isAttached = false;
        this.sound.playGrapple();
      } else {
        const dist = Math.hypot(this.ship.x - this.cargo.x, this.ship.y - this.cargo.y);
        if (dist < 140) {
          this.cable.isAttached = true;
          this.sound.playGrapple();
        }
      }
    }

    render() {
      if (!this.ctx) return;
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;
      const sec = SECTORS[this.currentSectorIdx];

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#020617';
      ctx.fillRect(0, 0, w, h);

      // Starfield background
      ctx.fillStyle = '#334155';
      for (let i = 0; i < 40; i++) {
        const sx = ((i * 123) % w);
        const sy = ((i * 321) % h);
        ctx.fillRect(sx, sy, 1.5, 1.5);
      }

      // Draw Gravity Singularity
      if (sec.gravityWell) {
        ctx.strokeStyle = 'rgba(168, 85, 247, 0.4)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sec.gravityWell.x, sec.gravityWell.y, 40, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#581c87';
        ctx.beginPath();
        ctx.arc(sec.gravityWell.x, sec.gravityWell.y, 14, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw Drop Zone
      const drop = sec.dropZone;
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(drop.x, drop.y, drop.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.15)';
      ctx.fill();

      // Draw Hazards
      for (const haz of this.hazards) {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(haz.x, haz.y, haz.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#f87171';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Draw Tow Cable
      if (this.cable.nodes.length > 1) {
        ctx.strokeStyle = this.cable.isAttached ? (this.cable.tension > 0.4 ? '#f59e0b' : '#38bdf8') : '#64748b';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(this.cable.nodes[0].x, this.cable.nodes[0].y);
        for (let i = 1; i < this.cable.nodes.length; i++) {
          ctx.lineTo(this.cable.nodes[i].x, this.cable.nodes[i].y);
        }
        ctx.stroke();
      }

      // Draw Cargo Pod
      ctx.save();
      ctx.translate(this.cargo.x, this.cargo.y);
      ctx.fillStyle = '#0284c7';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.rect(-this.cargo.radius, -this.cargo.radius, this.cargo.radius * 2, this.cargo.radius * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Draw Tug Ship
      ctx.save();
      ctx.translate(this.ship.x, this.ship.y);
      ctx.rotate(this.ship.angle);

      // Ship body
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(-12, -10);
      ctx.lineTo(-6, 0);
      ctx.lineTo(-12, 10);
      ctx.closePath();
      ctx.fill();

      // Thruster flame
      if (this.keys.thrust && this.ship.fuel > 0) {
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(-10, -5);
        ctx.lineTo(-20 - Math.random() * 8, 0);
        ctx.lineTo(-10, 5);
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    }
  }

  // --- BROWSER DOM INITIALIZATION ---
  if (typeof window !== 'undefined') {
    window.addEventListener('DOMContentLoaded', () => {
      const canvas = document.getElementById('game-canvas');
      if (!canvas) return;

      const game = new OrbitalTugGame(canvas);
      window.orbitalTugInstance = game;

      const overlay = document.getElementById('overlay-screen');
      const startBtn = document.getElementById('start-btn');
      const title = document.getElementById('overlay-title');
      const msg = document.getElementById('overlay-msg');

      const hullBar = document.getElementById('hull-bar');
      const fuelBar = document.getElementById('fuel-bar');
      const sectorDisp = document.getElementById('sector-display');
      const cargoStatus = document.getElementById('cargo-status');
      const timerDisp = document.getElementById('mission-timer');

      startBtn.addEventListener('click', () => {
        game.sound.init();
        if (game.gameState === 'VICTORY') {
          game.loadSector(game.currentSectorIdx + 1);
        } else {
          game.loadSector(game.currentSectorIdx);
        }
        overlay.classList.add('hidden');
      });

      // Keyboard
      window.addEventListener('keydown', (e) => {
        if (e.code === 'KeyW' || e.code === 'ArrowUp') game.keys.thrust = true;
        if (e.code === 'KeyS' || e.code === 'ArrowDown') game.keys.brake = true;
        if (e.code === 'KeyA' || e.code === 'ArrowLeft') game.keys.rotLeft = true;
        if (e.code === 'KeyD' || e.code === 'ArrowRight') game.keys.rotRight = true;
        if (e.code === 'Space') game.toggleGrapple();
      });

      window.addEventListener('keyup', (e) => {
        if (e.code === 'KeyW' || e.code === 'ArrowUp') game.keys.thrust = false;
        if (e.code === 'KeyS' || e.code === 'ArrowDown') game.keys.brake = false;
        if (e.code === 'KeyA' || e.code === 'ArrowLeft') game.keys.rotLeft = false;
        if (e.code === 'KeyD' || e.code === 'ArrowRight') game.keys.rotRight = false;
      });

      // Touch Buttons
      const btnL = document.getElementById('btn-left');
      const btnR = document.getElementById('btn-right');
      const btnT = document.getElementById('btn-thrust');
      const btnG = document.getElementById('btn-grapple');

      if (btnL) {
        btnL.addEventListener('pointerdown', () => { game.keys.rotLeft = true; });
        btnL.addEventListener('pointerup', () => { game.keys.rotLeft = false; });
      }
      if (btnR) {
        btnR.addEventListener('pointerdown', () => { game.keys.rotRight = true; });
        btnR.addEventListener('pointerup', () => { game.keys.rotRight = false; });
      }
      if (btnT) {
        btnT.addEventListener('pointerdown', () => { game.keys.thrust = true; });
        btnT.addEventListener('pointerup', () => { game.keys.thrust = false; });
      }
      if (btnG) {
        btnG.addEventListener('click', () => { game.toggleGrapple(); });
      }

      // Loop
      let lastTime = performance.now();
      function loop(now) {
        const dt = Math.min(0.1, (now - lastTime) / 1000);
        lastTime = now;

        game.update(dt);
        game.render();

        // Update HUD
        if (hullBar) hullBar.style.width = `${Math.max(0, game.ship.hull)}%`;
        if (fuelBar) fuelBar.style.width = `${Math.max(0, game.ship.fuel)}%`;
        if (sectorDisp) sectorDisp.textContent = `${game.currentSectorIdx + 1} / ${SECTORS.length}`;
        if (cargoStatus) cargoStatus.textContent = game.cable.isAttached ? 'ATTACHED' : 'SLACK';
        if (timerDisp) {
          const mins = Math.floor(game.missionTimer / 60);
          const secs = Math.floor(game.missionTimer % 60);
          timerDisp.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
        }

        if (game.gameState === 'VICTORY') {
          title.textContent = 'SECTOR CLEAR';
          msg.textContent = `Salvage pod successfully recovered in ${Math.floor(game.missionTimer)}s!`;
          startBtn.textContent = 'NEXT SECTOR';
          overlay.classList.remove('hidden');
        } else if (game.gameState === 'GAMEOVER') {
          title.textContent = 'MISSION FAILED';
          msg.textContent = 'Tugboat destroyed by space hazards.';
          startBtn.textContent = 'RETRY SECTOR';
          overlay.classList.remove('hidden');
        }

        requestAnimationFrame(loop);
      }
      requestAnimationFrame(loop);
    });
  }

  const API = {
    VerletNode,
    VerletCable,
    SECTORS,
    OrbitalTugGame
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);


/* Centralized AudioContext Registry & ARCADEVERSE_TEARDOWN Cleanup (#4722: Orbital Tug) */
(function initAudioLifecycle_4722() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const STORAGE_KEY = "av_muted_4722";
  const contexts = new Set();
  const timers = new Set();
  let muted = false;
  let tornDown = false;
  let muteBtn = null;

  try { muted = window.localStorage.getItem(STORAGE_KEY) === "true"; } catch (_) {}

  function createSafeContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      const ctx = new AudioCtx();
      contexts.add(ctx);
      return ctx;
    } catch (_) {
      return null;
    }
  }
  function registerContext(ctx) { if (ctx) contexts.add(ctx); return ctx; }
  function trackTimer(id) { if (id != null) timers.add(id); return id; }
  function clearAllTimers() {
    timers.forEach(function (id) { try { clearTimeout(id); } catch (_) {} try { clearInterval(id); } catch (_) {} });
    timers.clear();
  }
  function suspendAll() {
    contexts.forEach(function (ctx) {
      if (ctx && ctx.state === "running" && typeof ctx.suspend === "function") { try { ctx.suspend(); } catch (_) {} }
    });
  }
  function resumeAll() {
    if (muted || tornDown) return;
    contexts.forEach(function (ctx) {
      if (ctx && ctx.state === "suspended" && typeof ctx.resume === "function") { try { ctx.resume(); } catch (_) {} }
    });
  }
  function closeAll() {
    clearAllTimers();
    contexts.forEach(function (ctx) {
      if (ctx && ctx.state !== "closed" && typeof ctx.close === "function") { try { ctx.close(); } catch (_) {} }
    });
    contexts.clear();
  }
  function syncMuteUi() {
    if (!muteBtn) return;
    muteBtn.setAttribute("aria-pressed", muted ? "true" : "false");
    muteBtn.textContent = muted ? "Audio: Off" : "Audio: On";
  }
  function toggleMute() {
    muted = !muted;
    try { window.localStorage.setItem(STORAGE_KEY, muted ? "true" : "false"); } catch (_) {}
    if (muted) suspendAll(); else resumeAll();
    syncMuteUi();
  }
  function buildMuteControl() {
    if (document.getElementById("av-mute-btn-4722")) return;
    muteBtn = document.createElement("button");
    muteBtn.id = "av-mute-btn-4722";
    muteBtn.type = "button";
    muteBtn.setAttribute("aria-label", "Toggle audio mute for Orbital Tug");
    muteBtn.style.cssText = "position:fixed;bottom:calc(env(safe-area-inset-bottom,0px)+0.6rem);left:calc(env(safe-area-inset-left,0px)+0.6rem);padding:0.3rem 0.65rem;border-radius:999px;border:1px solid rgba(148,163,184,0.35);background:rgba(15,23,42,0.82);color:#f8fafc;font:600 0.75rem system-ui,-apple-system,sans-serif;cursor:pointer;z-index:940;";
    muteBtn.addEventListener("click", toggleMute);
    document.body.appendChild(muteBtn);
    syncMuteUi();
  }
  function onUnlock() { resumeAll(); }
  function onVis() { if (document.hidden) suspendAll(); else resumeAll(); }
  function onMsg(e) { if (e && e.data && e.data.type === "ARCADEVERSE_TEARDOWN") teardown(); }
  function teardown() {
    if (tornDown) return;
    tornDown = true;
    closeAll();
    document.removeEventListener("pointerdown", onUnlock);
    document.removeEventListener("keydown", onUnlock);
    document.removeEventListener("visibilitychange", onVis);
    window.removeEventListener("pagehide", teardown);
    window.removeEventListener("message", onMsg);
    if (muteBtn && muteBtn.parentNode) muteBtn.parentNode.removeChild(muteBtn);
  }
  function init() {
    if (tornDown) return;
    buildMuteControl();
    document.addEventListener("pointerdown", onUnlock, { passive: true });
    document.addEventListener("keydown", onUnlock, { passive: true });
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", teardown, { once: true });
    window.addEventListener("message", onMsg);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
  window.__avAudioLifecycle_4722 = { createSafeContext, registerContext, trackTimer, suspendAll, resumeAll, closeAll, toggleMute, teardown };
})();
