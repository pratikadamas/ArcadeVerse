/**
 * Pendulum Swing - Momentum Grapple-Hook Cavern Vaulting
 * Continuous-Time Angular Pendulum Constraint Physics
 * ArcadeVerse - Pure Vanilla JavaScript (Zero external libraries)
 */

(function (global) {
  'use strict';

  // --- AUDIO SYNTHESIZER ---
  class CavernAudio {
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

    playLatch() {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(800, this.ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.12, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.1);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.1);
    }

    playRelease() {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(220, this.ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.1, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.12);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.12);
    }

    playGoal() {
      if (!this.ctx) return;
      const notes = [440, 554.37, 659.25, 880];
      notes.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime + idx * 0.08);
        gain.gain.setValueAtTime(0.08, this.ctx.currentTime + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + idx * 0.08 + 0.2);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(this.ctx.currentTime + idx * 0.08);
        osc.stop(this.ctx.currentTime + idx * 0.08 + 0.2);
      });
    }

    playDeath() {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, this.ctx.currentTime);
      osc.frequency.linearRampToValueAtTime(40, this.ctx.currentTime + 0.2);
      gain.gain.setValueAtTime(0.15, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.25);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.25);
    }
  }

  // --- 8 HANDCRAFTED SUBTERRANEAN COURSES ---
  const COURSES = [
    {
      id: 1,
      name: 'Cavern 1: First Swings',
      start: { x: 80, y: 350 },
      goal: { x: 720, y: 320, radius: 28 },
      anchors: [
        { id: 'A1', x: 260, y: 120 },
        { id: 'A2', x: 500, y: 120 }
      ],
      hazards: [
        { type: 'LAVA', y: 480, height: 60 }
      ]
    },
    {
      id: 2,
      name: 'Cavern 2: Crumbling Stalactites',
      start: { x: 60, y: 380 },
      goal: { x: 740, y: 250, radius: 28 },
      anchors: [
        { id: 'A1', x: 220, y: 130, crumbling: true, duration: 1.5 },
        { id: 'A2', x: 420, y: 100 },
        { id: 'A3', x: 600, y: 130, crumbling: true, duration: 1.5 }
      ],
      hazards: [
        { type: 'LAVA', y: 480, height: 60 }
      ]
    },
    {
      id: 3,
      name: 'Cavern 3: Laser Shaft',
      start: { x: 70, y: 360 },
      goal: { x: 730, y: 340, radius: 28 },
      anchors: [
        { id: 'A1', x: 250, y: 110 },
        { id: 'A2', x: 400, y: 90 },
        { id: 'A3', x: 580, y: 110 }
      ],
      hazards: [
        { type: 'LAVA', y: 480, height: 60 },
        { type: 'LASER_GATE', x: 400, y: 220, height: 160, speed: 1.5 }
      ]
    },
    {
      id: 4,
      name: 'Cavern 4: Bouncy Chasm',
      start: { x: 60, y: 350 },
      goal: { x: 740, y: 180, radius: 28 },
      anchors: [
        { id: 'A1', x: 200, y: 100 },
        { id: 'A2', x: 540, y: 80 }
      ],
      bouncePads: [
        { x: 370, y: 440, width: 80, height: 14, boostY: -550 }
      ],
      hazards: [
        { type: 'LAVA', y: 490, height: 50 }
      ]
    },
    {
      id: 5,
      name: 'Cavern 5: Deep Reel Pit',
      start: { x: 80, y: 200 },
      goal: { x: 730, y: 400, radius: 28 },
      anchors: [
        { id: 'A1', x: 240, y: 60 },
        { id: 'A2', x: 440, y: 60, crumbling: true, duration: 1.8 },
        { id: 'A3', x: 620, y: 60 }
      ],
      hazards: [
        { type: 'LAVA', y: 490, height: 50 },
        { type: 'LASER_GATE', x: 520, y: 180, height: 180, speed: 2.0 }
      ]
    },
    {
      id: 6,
      name: 'Cavern 6: Kinetic Pendulum',
      start: { x: 70, y: 380 },
      goal: { x: 740, y: 280, radius: 28 },
      anchors: [
        { id: 'A1', x: 180, y: 90 },
        { id: 'A2', x: 340, y: 120, moving: true, vx: 60 },
        { id: 'A3', x: 540, y: 90, moving: true, vx: -60 }
      ],
      hazards: [
        { type: 'LAVA', y: 480, height: 60 }
      ]
    },
    {
      id: 7,
      name: 'Cavern 7: Molten Chamber',
      start: { x: 60, y: 400 },
      goal: { x: 740, y: 160, radius: 26 },
      anchors: [
        { id: 'A1', x: 180, y: 100, crumbling: true, duration: 1.2 },
        { id: 'A2', x: 330, y: 80 },
        { id: 'A3', x: 480, y: 110, crumbling: true, duration: 1.2 },
        { id: 'A4', x: 640, y: 70 }
      ],
      hazards: [
        { type: 'LAVA', y: 470, height: 70 },
        { type: 'LASER_GATE', x: 260, y: 180, height: 140, speed: 2.2 },
        { type: 'LASER_GATE', x: 560, y: 180, height: 140, speed: 2.2 }
      ]
    },
    {
      id: 8,
      name: 'Cavern 8: The Grand Fling',
      start: { x: 60, y: 420 },
      goal: { x: 740, y: 120, radius: 24 },
      anchors: [
        { id: 'A1', x: 160, y: 90, crumbling: true, duration: 1.0 },
        { id: 'A2', x: 300, y: 60, moving: true, vx: 80 },
        { id: 'A3', x: 480, y: 80, crumbling: true, duration: 1.2 },
        { id: 'A4', x: 620, y: 50, moving: true, vx: -80 }
      ],
      bouncePads: [
        { x: 390, y: 440, width: 70, height: 14, boostY: -600 }
      ],
      hazards: [
        { type: 'LAVA', y: 470, height: 70 },
        { type: 'LASER_GATE', x: 380, y: 150, height: 160, speed: 2.8 }
      ]
    }
  ];

  // --- GAME ENGINE ---
  class PendulumSwingGame {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas ? canvas.getContext('2d') : null;
      this.audio = new CavernAudio();

      this.currentCourseIdx = 0;
      this.gameState = 'START'; // 'START', 'PLAYING', 'VICTORY', 'DEAD'

      this.player = {
        x: 80,
        y: 350,
        vx: 0,
        vy: 0,
        radius: 12,
        isGrappled: false,
        anchor: null,
        ropeLen: 0,
        pumpDir: 0,
        reelDir: 0
      };

      this.grappleMaxRange = 260;
      this.gravity = 650;
      this.runTimer = 0;
      this.deaths = 0;

      this.keys = {
        left: false,
        right: false,
        up: false,
        down: false,
        hook: false
      };

      this.anchors = [];
      this.hazards = [];
      this.bouncePads = [];
    }

    loadCourse(idx) {
      this.currentCourseIdx = idx % COURSES.length;
      const c = COURSES[this.currentCourseIdx];

      this.player.x = c.start.x;
      this.player.y = c.start.y;
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.isGrappled = false;
      this.player.anchor = null;
      this.player.ropeLen = 0;

      this.anchors = c.anchors.map(a => ({
        ...a,
        origX: a.x,
        active: true,
        crumbleTime: 0
      }));

      this.hazards = (c.hazards || []).map(h => ({
        ...h,
        gateY: h.y || 0,
        gateDir: 1
      }));

      this.bouncePads = c.bouncePads ? [...c.bouncePads] : [];
      this.runTimer = 0;
      this.gameState = 'PLAYING';
    }

    findNearestAnchor() {
      let nearest = null;
      let minDist = this.grappleMaxRange;

      for (const a of this.anchors) {
        if (!a.active) continue;
        const d = Math.hypot(this.player.x - a.x, this.player.y - a.y);
        if (d <= minDist) {
          minDist = d;
          nearest = a;
        }
      }
      return nearest;
    }

    attachGrapple() {
      const anchor = this.findNearestAnchor();
      if (!anchor) return false;

      this.player.isGrappled = true;
      this.player.anchor = anchor;
      this.player.ropeLen = Math.hypot(this.player.x - anchor.x, this.player.y - anchor.y);

      // Project current velocity onto circle tangent to conserve angular momentum
      const dx = this.player.x - anchor.x;
      const dy = this.player.y - anchor.y;
      const dist = Math.hypot(dx, dy) || 1;
      const rx = dx / dist; // radial outward
      const ry = dy / dist;
      const tx = -ry; // tangent
      const ty = rx;

      const vTangential = this.player.vx * tx + this.player.vy * ty;
      this.player.vx = tx * vTangential;
      this.player.vy = ty * vTangential;

      this.audio.playLatch();
      return true;
    }

    releaseGrapple() {
      if (!this.player.isGrappled) return;
      this.player.isGrappled = false;
      this.player.anchor = null;
      this.audio.playRelease();
    }

    update(dt = 1 / 60) {
      if (this.gameState !== 'PLAYING') return;
      this.runTimer += dt;
      const c = COURSES[this.currentCourseIdx];

      // Update Moving / Crumbling Anchors
      for (const a of this.anchors) {
        if (a.moving) {
          a.x += a.vx * dt;
          if (a.x < a.origX - 60 || a.x > a.origX + 60) a.vx *= -1;
        }
        if (a.crumbling && this.player.isGrappled && this.player.anchor === a) {
          a.crumbleTime += dt;
          if (a.crumbleTime >= a.duration) {
            a.active = false;
            this.releaseGrapple();
          }
        }
      }

      // Update Laser Gates
      for (const h of this.hazards) {
        if (h.type === 'LASER_GATE') {
          h.gateY += (h.speed || 1.5) * 60 * dt * h.gateDir;
          if (h.gateY < h.y - 40 || h.gateY > h.y + 40) h.gateDir *= -1;
        }
      }

      // Input Steer / Reel
      const pumpX = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
      const reelY = (this.keys.up ? 1 : 0) - (this.keys.down ? 1 : 0);

      if (this.player.isGrappled && this.player.anchor) {
        const anchor = this.player.anchor;

        // Reel cable in / out
        if (reelY !== 0) {
          this.player.ropeLen = Math.max(30, Math.min(this.grappleMaxRange, this.player.ropeLen - reelY * 160 * dt));
        }

        // Apply Gravity
        this.player.vy += this.gravity * dt;

        // Pump swing acceleration along tangent
        const dx = this.player.x - anchor.x;
        const dy = this.player.y - anchor.y;
        const dist = Math.hypot(dx, dy) || 1;
        const rx = dx / dist;
        const ry = dy / dist;
        const tx = -ry;
        const ty = rx;

        if (pumpX !== 0) {
          const pumpForce = pumpX * 280;
          this.player.vx += tx * pumpForce * dt;
          this.player.vy += ty * pumpForce * dt;
        }

        // Integrate Position
        this.player.x += this.player.vx * dt;
        this.player.y += this.player.vy * dt;

        // Enforce Radial Inelastic String Constraint (|p - anchor| <= ropeLen)
        const curDx = this.player.x - anchor.x;
        const curDy = this.player.y - anchor.y;
        const curDist = Math.hypot(curDx, curDy) || 1;

        if (curDist > this.player.ropeLen) {
          const nX = curDx / curDist;
          const nY = curDy / curDist;

          // Clamp position onto circle perimeter
          this.player.x = anchor.x + nX * this.player.ropeLen;
          this.player.y = anchor.y + nY * this.player.ropeLen;

          // Remove outward radial velocity component
          const vRadial = this.player.vx * nX + this.player.vy * nY;
          if (vRadial > 0) {
            this.player.vx -= nX * vRadial;
            this.player.vy -= nY * vRadial;
          }
        }
      } else {
        // Free Flight (Ballistic Parabolic Arc)
        this.player.vy += this.gravity * dt;
        if (pumpX !== 0) {
          this.player.vx += pumpX * 180 * dt; // small air steering
        }
        this.player.vx *= 0.999;

        this.player.x += this.player.vx * dt;
        this.player.y += this.player.vy * dt;
      }

      // Bounce Pads
      for (const pad of this.bouncePads) {
        if (this.player.x >= pad.x && this.player.x <= pad.x + pad.width &&
            this.player.y + this.player.radius >= pad.y && this.player.y <= pad.y + pad.height) {
          this.player.vy = pad.boostY;
          this.releaseGrapple();
        }
      }

      // Check Hazard Collisions
      for (const h of this.hazards) {
        if (h.type === 'LAVA') {
          if (this.player.y + this.player.radius >= h.y) {
            this.triggerDeath();
            return;
          }
        } else if (h.type === 'LASER_GATE') {
          if (Math.abs(this.player.x - h.x) < 8 &&
              this.player.y >= h.gateY && this.player.y <= h.gateY + h.height) {
            this.triggerDeath();
            return;
          }
        }
      }

      // Check Goal Collision
      const goal = c.goal;
      const dGoal = Math.hypot(this.player.x - goal.x, this.player.y - goal.y);
      if (dGoal <= this.player.radius + goal.radius) {
        this.gameState = 'VICTORY';
        this.audio.playGoal();
      }

      // Screen edge clamping
      if (this.player.x < 12) { this.player.x = 12; this.player.vx = 0; }
      if (this.player.x > 788) { this.player.x = 788; this.player.vx = 0; }
    }

    triggerDeath() {
      this.deaths++;
      this.audio.playDeath();
      this.loadCourse(this.currentCourseIdx);
    }

    render() {
      if (!this.ctx) return;
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;
      const c = COURSES[this.currentCourseIdx];

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#020617';
      ctx.fillRect(0, 0, w, h);

      // Draw Cavern Stalactites background
      ctx.fillStyle = '#0f172a';
      for (let i = 0; i < 16; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 55, 0);
        ctx.lineTo(i * 55 + 25, 45 + (i % 3) * 20);
        ctx.lineTo(i * 55 + 50, 0);
        ctx.fill();
      }

      // Draw Hazards (Lava & Lasers)
      for (const haz of this.hazards) {
        if (haz.type === 'LAVA') {
          ctx.fillStyle = '#dc2626';
          ctx.fillRect(0, haz.y, w, haz.height);
          ctx.fillStyle = '#f97316';
          ctx.fillRect(0, haz.y, w, 6);
        } else if (haz.type === 'LASER_GATE') {
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(haz.x, haz.gateY);
          ctx.lineTo(haz.x, haz.gateY + haz.height);
          ctx.stroke();
        }
      }

      // Draw Bounce Pads
      for (const pad of this.bouncePads) {
        ctx.fillStyle = '#10b981';
        ctx.fillRect(pad.x, pad.y, pad.width, pad.height);
      }

      // Draw Goal Ring
      const goal = c.goal;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(goal.x, goal.y, goal.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
      ctx.fill();

      // Draw Anchors
      const nearest = this.findNearestAnchor();
      for (const a of this.anchors) {
        if (!a.active) continue;
        const isTargeted = nearest === a;
        ctx.fillStyle = a.crumbling ? '#f59e0b' : '#94a3b8';
        ctx.beginPath();
        ctx.arc(a.x, a.y, 8, 0, Math.PI * 2);
        ctx.fill();

        if (isTargeted && !this.player.isGrappled) {
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(a.x, a.y, 14, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Draw Tether Rope
      if (this.player.isGrappled && this.player.anchor) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(this.player.anchor.x, this.player.anchor.y);
        ctx.lineTo(this.player.x, this.player.y);
        ctx.stroke();
      }

      // Draw Player Orb
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(this.player.x, this.player.y, this.player.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // --- BROWSER DOM INITIALIZATION ---
  if (typeof window !== 'undefined') {
    window.addEventListener('DOMContentLoaded', () => {
      const canvas = document.getElementById('game-canvas');
      if (!canvas) return;

      const game = new PendulumSwingGame(canvas);
      window.pendulumSwingInstance = game;

      const overlay = document.getElementById('overlay-screen');
      const startBtn = document.getElementById('start-btn');
      const title = document.getElementById('overlay-title');
      const msg = document.getElementById('overlay-msg');

      const courseDisp = document.getElementById('course-display');
      const speedDisp = document.getElementById('speed-display');
      const deathsDisp = document.getElementById('deaths-display');
      const timerDisp = document.getElementById('timer-display');
      const restartBtn = document.getElementById('btn-restart');

      startBtn.addEventListener('click', () => {
        game.audio.init();
        if (game.gameState === 'VICTORY') {
          game.loadCourse(game.currentCourseIdx + 1);
        } else {
          game.loadCourse(game.currentCourseIdx);
        }
        overlay.classList.add('hidden');
      });

      if (restartBtn) {
        restartBtn.addEventListener('click', () => {
          game.triggerDeath();
        });
      }

      // Keyboard
      window.addEventListener('keydown', (e) => {
        if (e.code === 'KeyA' || e.code === 'ArrowLeft') game.keys.left = true;
        if (e.code === 'KeyD' || e.code === 'ArrowRight') game.keys.right = true;
        if (e.code === 'KeyW' || e.code === 'ArrowUp') game.keys.up = true;
        if (e.code === 'KeyS' || e.code === 'ArrowDown') game.keys.down = true;
        if (e.code === 'Space') {
          if (game.player.isGrappled) game.releaseGrapple();
          else game.attachGrapple();
        }
        if (e.code === 'KeyR') game.triggerDeath();
      });

      window.addEventListener('keyup', (e) => {
        if (e.code === 'KeyA' || e.code === 'ArrowLeft') game.keys.left = false;
        if (e.code === 'KeyD' || e.code === 'ArrowRight') game.keys.right = false;
        if (e.code === 'KeyW' || e.code === 'ArrowUp') game.keys.up = false;
        if (e.code === 'KeyS' || e.code === 'ArrowDown') game.keys.down = false;
      });

      // Touch Buttons
      const tLeft = document.getElementById('touch-left');
      const tRight = document.getElementById('touch-right');
      const tHook = document.getElementById('touch-hook');
      const tReelIn = document.getElementById('touch-reel-in');
      const tReelOut = document.getElementById('touch-reel-out');

      if (tLeft) {
        tLeft.addEventListener('pointerdown', () => { game.keys.left = true; });
        tLeft.addEventListener('pointerup', () => { game.keys.left = false; });
      }
      if (tRight) {
        tRight.addEventListener('pointerdown', () => { game.keys.right = true; });
        tRight.addEventListener('pointerup', () => { game.keys.right = false; });
      }
      if (tReelIn) {
        tReelIn.addEventListener('pointerdown', () => { game.keys.up = true; });
        tReelIn.addEventListener('pointerup', () => { game.keys.up = false; });
      }
      if (tReelOut) {
        tReelOut.addEventListener('pointerdown', () => { game.keys.down = true; });
        tReelOut.addEventListener('pointerup', () => { game.keys.down = false; });
      }
      if (tHook) {
        tHook.addEventListener('click', () => {
          if (game.player.isGrappled) game.releaseGrapple();
          else game.attachGrapple();
        });
      }

      let lastTime = performance.now();
      function loop(now) {
        const dt = Math.min(0.1, (now - lastTime) / 1000);
        lastTime = now;

        game.update(dt);
        game.render();

        const speed = Math.round(Math.hypot(game.player.vx, game.player.vy));
        if (courseDisp) courseDisp.textContent = `${game.currentCourseIdx + 1} / ${COURSES.length}`;
        if (speedDisp) speedDisp.textContent = `${speed} px/s`;
        if (deathsDisp) deathsDisp.textContent = `${game.deaths}`;
        if (timerDisp) timerDisp.textContent = `${game.runTimer.toFixed(2)}s`;

        if (game.gameState === 'VICTORY') {
          title.textContent = 'CAVERN CLEARED';
          msg.textContent = `Completed Course ${game.currentCourseIdx + 1} in ${game.runTimer.toFixed(2)}s with ${game.deaths} deaths!`;
          startBtn.textContent = 'NEXT CAVERN';
          overlay.classList.remove('hidden');
        }

        requestAnimationFrame(loop);
      }
      requestAnimationFrame(loop);
    });
  }

  const API = {
    COURSES,
    PendulumSwingGame
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof window !== 'undefined') {
    window.PendulumSwing = API;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);


/* Centralized AudioContext Registry & ARCADEVERSE_TEARDOWN Cleanup (#4724: Pendulum Swing) */
(function initAudioLifecycle_4724() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const STORAGE_KEY = "av_muted_4724";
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
    if (document.getElementById("av-mute-btn-4724")) return;
    muteBtn = document.createElement("button");
    muteBtn.id = "av-mute-btn-4724";
    muteBtn.type = "button";
    muteBtn.setAttribute("aria-label", "Toggle audio mute for Pendulum Swing");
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
  window.__avAudioLifecycle_4724 = { createSafeContext, registerContext, trackTimer, suspendAll, resumeAll, closeAll, toggleMute, teardown };
})();
