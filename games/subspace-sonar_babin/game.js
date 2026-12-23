/**
 * Subspace Sonar - Submarine Thermocline Stealth & Wire-Guided Torpedo Hunter
 * Ocean Thermocline Acoustic Refraction, Active Ping Sweeps & Wire-Guided Trajectories
 * ArcadeVerse - Pure Vanilla JavaScript (Zero external libraries)
 */

(function (global) {
  'use strict';

  // --- AUDIO SYNTHESIZER ---
  class SonarAudio {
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

    playActivePing() {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(1200, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1180, this.ctx.currentTime + 0.35);

      gain.gain.setValueAtTime(0.15, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.5);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.5);
    }

    playTorpedoLaunch() {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160, this.ctx.currentTime);
      osc.frequency.linearRampToValueAtTime(280, this.ctx.currentTime + 0.2);

      gain.gain.setValueAtTime(0.12, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.3);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.3);
    }

    playExplosion() {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(80, this.ctx.currentTime);
      osc.frequency.linearRampToValueAtTime(30, this.ctx.currentTime + 0.4);

      gain.gain.setValueAtTime(0.2, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.45);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.45);
    }
  }

  // --- 5 NAVAL PATROL MISSIONS ---
  const MISSIONS = [
    {
      id: 1,
      name: 'Patrol 1: Coastal Infiltration',
      thermoclineDepth: 120, // meters
      playerStart: { x: 100, y: 270, depth: 80, angle: 0 },
      enemies: [
        { id: 'E1', type: 'CORVETTE', x: 600, y: 200, depth: 40, hp: 100, patrolRadius: 80 },
        { id: 'E2', type: 'CORVETTE', x: 600, y: 340, depth: 40, hp: 100, patrolRadius: 80 }
      ]
    },
    {
      id: 2,
      name: 'Patrol 2: Trench Stalker',
      thermoclineDepth: 140,
      playerStart: { x: 90, y: 270, depth: 160, angle: 0 },
      enemies: [
        { id: 'E1', type: 'CORVETTE', x: 500, y: 180, depth: 40, hp: 100, patrolRadius: 100 },
        { id: 'E2', type: 'SUB', x: 650, y: 270, depth: 160, hp: 150, patrolRadius: 90 }
      ]
    },
    {
      id: 3,
      name: 'Patrol 3: Mine Barrier Escort',
      thermoclineDepth: 130,
      playerStart: { x: 80, y: 270, depth: 90, angle: 0 },
      enemies: [
        { id: 'E1', type: 'CORVETTE', x: 450, y: 150, depth: 40, hp: 100, patrolRadius: 70 },
        { id: 'E2', type: 'CORVETTE', x: 450, y: 390, depth: 40, hp: 100, patrolRadius: 70 },
        { id: 'E3', type: 'DESTROYER', x: 680, y: 270, depth: 50, hp: 200, patrolRadius: 110 }
      ]
    },
    {
      id: 4,
      name: 'Patrol 4: Thermal Blindspot',
      thermoclineDepth: 110,
      playerStart: { x: 80, y: 180, depth: 140, angle: 0 },
      enemies: [
        { id: 'E1', type: 'SUB', x: 400, y: 180, depth: 140, hp: 150, patrolRadius: 90 },
        { id: 'E2', type: 'DESTROYER', x: 600, y: 360, depth: 40, hp: 200, patrolRadius: 120 },
        { id: 'E3', type: 'CORVETTE', x: 680, y: 160, depth: 40, hp: 100, patrolRadius: 80 }
      ]
    },
    {
      id: 5,
      name: 'Patrol 5: The Dreadnought Convoy',
      thermoclineDepth: 130,
      playerStart: { x: 70, y: 270, depth: 150, angle: 0 },
      enemies: [
        { id: 'E1', type: 'DESTROYER', x: 400, y: 160, depth: 40, hp: 200, patrolRadius: 90 },
        { id: 'E2', type: 'DESTROYER', x: 400, y: 380, depth: 40, hp: 200, patrolRadius: 90 },
        { id: 'E3', type: 'SUB', x: 580, y: 270, depth: 160, hp: 180, patrolRadius: 100 },
        { id: 'E4', type: 'DREADNOUGHT', x: 700, y: 270, depth: 40, hp: 350, patrolRadius: 60 }
      ]
    }
  ];

  // --- GAME ENGINE ---
  class SubspaceSonarGame {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas ? canvas.getContext('2d') : null;
      this.audio = new SonarAudio();

      this.currentMissionIdx = 0;
      this.gameState = 'START'; // 'START', 'PLAYING', 'VICTORY', 'GAMEOVER'

      this.player = {
        x: 100,
        y: 270,
        depth: 80, // meters (surface < 120m, deep >= 120m)
        angle: 0,
        speed: 0,
        maxSpeed: 50,
        hull: 100,
        torpedoes: 4,
        acousticSignature: 20 // increases with speed / pinging
      };

      this.activePingRadius = 0;
      this.isPinging = false;
      this.activeTorpedo = null; // wire-guided torpedo in flight

      this.enemies = [];
      this.decoys = [];
    }

    loadMission(idx) {
      this.currentMissionIdx = idx % MISSIONS.length;
      const m = MISSIONS[this.currentMissionIdx];

      this.player.x = m.playerStart.x;
      this.player.y = m.playerStart.y;
      this.player.depth = m.playerStart.depth;
      this.player.angle = m.playerStart.angle;
      this.player.speed = 0;
      this.player.hull = 100;
      this.player.torpedoes = 4;
      this.player.acousticSignature = 20;

      this.activePingRadius = 0;
      this.isPinging = false;
      this.activeTorpedo = null;

      this.enemies = m.enemies.map(e => ({
        ...e,
        origX: e.x,
        origY: e.y,
        currentHp: e.hp,
        detectedTime: 0,
        alertLevel: 0 // 0 to 100
      }));

      this.decoys = [];
      this.gameState = 'PLAYING';
    }

    // Thermocline acoustic attenuation rule:
    // Diving below thermocline damps acoustic propagation between layers by 65% (factor 0.35)
    computeAcousticDetection(listenerDepth, sourceDepth, sourceNoise, thermoclineDepth) {
      const listenerBelow = listenerDepth >= thermoclineDepth;
      const sourceBelow = sourceDepth >= thermoclineDepth;
      const crossesLayer = listenerBelow !== sourceBelow;

      const attenuation = crossesLayer ? 0.35 : 1.0;
      return sourceNoise * attenuation;
    }

    triggerActivePing() {
      if (this.isPinging) return;
      this.isPinging = true;
      this.activePingRadius = 10;
      this.player.acousticSignature = 90; // High detection risk on ping!
      this.audio.playActivePing();
    }

    launchTorpedo() {
      if (this.player.torpedoes <= 0 || this.activeTorpedo) return;

      this.player.torpedoes--;
      this.activeTorpedo = {
        x: this.player.x,
        y: this.player.y,
        depth: this.player.depth,
        angle: this.player.angle,
        speed: 130,
        wireAttached: true,
        maxRange: 420,
        distanceTraveled: 0
      };
      this.audio.playTorpedoLaunch();
    }

    update(dt = 1 / 60) {
      if (this.gameState !== 'PLAYING') return;

      const m = MISSIONS[this.currentMissionIdx];

      // 1. Move Player Sub
      this.player.x += Math.cos(this.player.angle) * this.player.speed * dt;
      this.player.y += Math.sin(this.player.angle) * this.player.speed * dt;
      this.player.acousticSignature = Math.max(20, this.player.speed * 0.8);

      // Clamping bounds
      this.player.x = Math.max(30, Math.min(770, this.player.x));
      this.player.y = Math.max(30, Math.min(510, this.player.y));

      // 2. Active Sonar Wave Expansion
      if (this.isPinging) {
        this.activePingRadius += 300 * dt;
        for (const e of this.enemies) {
          const d = Math.hypot(e.x - this.player.x, e.y - this.player.y);
          if (Math.abs(d - this.activePingRadius) < 30) {
            e.detectedTime = 4.0; // Revealed for 4 seconds
          }
        }
        if (this.activePingRadius >= 500) {
          this.isPinging = false;
        }
      }

      // Decay enemy detection timer
      for (const e of this.enemies) {
        if (e.detectedTime > 0) e.detectedTime -= dt;
      }

      // 3. Update Wire-Guided Torpedo
      if (this.activeTorpedo) {
        const torp = this.activeTorpedo;
        torp.x += Math.cos(torp.angle) * torp.speed * dt;
        torp.y += Math.sin(torp.angle) * torp.speed * dt;
        torp.distanceTraveled += torp.speed * dt;

        // Wire break check if player evades too far from launch path
        if (torp.distanceTraveled > torp.maxRange) {
          torp.wireAttached = false;
        }

        // Torpedo Collision with Enemies
        for (let i = this.enemies.length - 1; i >= 0; i--) {
          const e = this.enemies[i];
          const d = Math.hypot(e.x - torp.x, e.y - torp.y);
          if (d <= 24) {
            e.currentHp -= 120;
            this.audio.playExplosion();
            this.activeTorpedo = null;

            if (e.currentHp <= 0) {
              this.enemies.splice(i, 1);
            }
            break;
          }
        }

        if (this.activeTorpedo && (torp.x < 10 || torp.x > 790 || torp.y < 10 || torp.y > 530)) {
          this.activeTorpedo = null; // Missed
        }
      }

      // 4. Enemy AI & Depth Charges
      for (const e of this.enemies) {
        const detectedNoise = this.computeAcousticDetection(
          e.depth,
          this.player.depth,
          this.player.acousticSignature,
          m.thermoclineDepth
        );

        if (detectedNoise > 40) {
          e.alertLevel = Math.min(100, e.alertLevel + 25 * dt);
        } else {
          e.alertLevel = Math.max(0, e.alertLevel - 10 * dt);
        }

        // Attack if alert
        if (e.alertLevel >= 75) {
          const d = Math.hypot(e.x - this.player.x, e.y - this.player.y);
          if (d < 100) {
            this.player.hull -= 15 * dt;
            this.audio.playExplosion();
          }
        }
      }

      // Check Mission Completion
      if (this.enemies.length === 0) {
        this.gameState = 'VICTORY';
      }
      if (this.player.hull <= 0) {
        this.gameState = 'GAMEOVER';
      }
    }

    render() {
      if (!this.ctx) return;
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;
      const m = MISSIONS[this.currentMissionIdx];

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#011414';
      ctx.fillRect(0, 0, w, h);

      // CRT Radar sweep concentric rings
      ctx.strokeStyle = '#042f2e';
      ctx.lineWidth = 1;
      for (let r = 80; r < 500; r += 80) {
        ctx.beginPath();
        ctx.arc(this.player.x, this.player.y, r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Active Sonar Ping wavefront
      if (this.isPinging) {
        ctx.strokeStyle = '#2dd4bf';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(this.player.x, this.player.y, this.activePingRadius, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Draw Wire-Guided Torpedo
      if (this.activeTorpedo) {
        const torp = this.activeTorpedo;
        if (torp.wireAttached) {
          ctx.strokeStyle = '#14b8a6';
          ctx.lineWidth = 1;
          ctx.setLineDash([2, 2]);
          ctx.beginPath();
          ctx.moveTo(this.player.x, this.player.y);
          ctx.lineTo(torp.x, torp.y);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(torp.x, torp.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw Enemies (Echoes fade unless recently swept)
      for (const e of this.enemies) {
        const isVisible = e.detectedTime > 0;
        if (!isVisible) continue;

        ctx.fillStyle = e.alertLevel > 60 ? '#ef4444' : '#f59e0b';
        ctx.beginPath();
        ctx.arc(e.x, e.y, 10, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#f8fafc';
        ctx.font = '9px monospace';
        ctx.fillText(e.type, e.x - 14, e.y - 14);
      }

      // Draw Player Submarine
      ctx.save();
      ctx.translate(this.player.x, this.player.y);
      ctx.rotate(this.player.angle);

      ctx.fillStyle = '#2dd4bf';
      ctx.beginPath();
      ctx.ellipse(0, 0, 16, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      // Heading indicator
      ctx.strokeStyle = '#5eead4';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(24, 0);
      ctx.stroke();
      ctx.restore();
    }
  }

  // --- BROWSER DOM INITIALIZATION ---
  if (typeof window !== 'undefined') {
    window.addEventListener('DOMContentLoaded', () => {
      const canvas = document.getElementById('game-canvas');
      if (!canvas) return;

      const game = new SubspaceSonarGame(canvas);
      window.subspaceSonarInstance = game;

      const overlay = document.getElementById('overlay-screen');
      const startBtn = document.getElementById('start-btn');
      const title = document.getElementById('overlay-title');
      const msg = document.getElementById('overlay-msg');

      const hullBar = document.getElementById('hull-bar');
      const depthVal = document.getElementById('depth-val');
      const layerVal = document.getElementById('layer-val');
      const noiseVal = document.getElementById('noise-val');
      const torpVal = document.getElementById('torp-val');
      const patrolVal = document.getElementById('patrol-val');

      const btnDive = document.getElementById('btn-dive');
      const btnSurface = document.getElementById('btn-surface');
      const btnPing = document.getElementById('btn-ping');
      const btnFire = document.getElementById('btn-fire');

      startBtn.addEventListener('click', () => {
        game.audio.init();
        if (game.gameState === 'VICTORY') {
          game.loadMission(game.currentMissionIdx + 1);
        } else {
          game.loadMission(game.currentMissionIdx);
        }
        overlay.classList.add('hidden');
      });

      if (btnDive) btnDive.addEventListener('click', () => { game.player.depth = Math.min(220, game.player.depth + 30); });
      if (btnSurface) btnSurface.addEventListener('click', () => { game.player.depth = Math.max(30, game.player.depth - 30); });
      if (btnPing) btnPing.addEventListener('click', () => { game.triggerActivePing(); });
      if (btnFire) btnFire.addEventListener('click', () => { game.launchTorpedo(); });

      // Keyboard
      window.addEventListener('keydown', (e) => {
        if (e.code === 'KeyW') game.player.speed = Math.min(game.player.maxSpeed, game.player.speed + 15);
        if (e.code === 'KeyS') game.player.speed = Math.max(0, game.player.speed - 15);
        if (e.code === 'KeyA') game.player.angle -= 0.15;
        if (e.code === 'KeyD') game.player.angle += 0.15;
        if (e.code === 'KeyQ') game.player.depth = Math.max(30, game.player.depth - 30);
        if (e.code === 'KeyE') game.player.depth = Math.min(220, game.player.depth + 30);
        if (e.code === 'Space') game.triggerActivePing();
        if (e.code === 'KeyF') game.launchTorpedo();

        // Wire-guided torpedo manual steering
        if (game.activeTorpedo && game.activeTorpedo.wireAttached) {
          if (e.code === 'ArrowLeft') game.activeTorpedo.angle -= 0.12;
          if (e.code === 'ArrowRight') game.activeTorpedo.angle += 0.12;
        }
      });

      let lastTime = performance.now();
      function loop(now) {
        const dt = Math.min(0.1, (now - lastTime) / 1000);
        lastTime = now;

        game.update(dt);
        game.render();

        const m = MISSIONS[game.currentMissionIdx];
        if (hullBar) hullBar.style.width = `${Math.max(0, game.player.hull)}%`;
        if (depthVal) depthVal.textContent = `${Math.round(game.player.depth)}m`;
        if (layerVal) layerVal.textContent = game.player.depth >= m.thermoclineDepth ? 'DEEP COLD' : 'SURFACE WARM';
        if (noiseVal) noiseVal.textContent = game.player.acousticSignature > 50 ? 'CAVITATING' : 'SILENT';
        if (torpVal) torpVal.textContent = `${game.player.torpedoes}`;
        if (patrolVal) patrolVal.textContent = `${game.currentMissionIdx + 1} / ${MISSIONS.length}`;

        if (game.gameState === 'VICTORY') {
          title.textContent = 'PATROL SECURED';
          msg.textContent = `All enemy surface and sub-surface contacts neutralized.`;
          startBtn.textContent = 'NEXT PATROL';
          overlay.classList.remove('hidden');
        } else if (game.gameState === 'GAMEOVER') {
          title.textContent = 'VESSEL LOST';
          msg.textContent = 'Submarine hull breached by enemy depth charges.';
          startBtn.textContent = 'RETRY PATROL';
          overlay.classList.remove('hidden');
        }

        requestAnimationFrame(loop);
      }
      requestAnimationFrame(loop);
    });
  }

  const API = {
    MISSIONS,
    SubspaceSonarGame
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof window !== 'undefined') {
    window.SubspaceSonar = API;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);


/* Centralized AudioContext Registry & ARCADEVERSE_TEARDOWN Cleanup (#4728: Subspace Sonar) */
(function initAudioLifecycle_4728() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const STORAGE_KEY = "av_muted_4728";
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
    if (document.getElementById("av-mute-btn-4728")) return;
    muteBtn = document.createElement("button");
    muteBtn.id = "av-mute-btn-4728";
    muteBtn.type = "button";
    muteBtn.setAttribute("aria-label", "Toggle audio mute for Subspace Sonar");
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
  window.__avAudioLifecycle_4728 = { createSafeContext, registerContext, trackTimer, suspendAll, resumeAll, closeAll, toggleMute, teardown };
})();
