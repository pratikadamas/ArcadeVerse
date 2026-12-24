/**
 * Laser Loom - Beat-Quantized Rotating Prism Deflector Rhythm Survival Arena
 * Web Audio Lookahead Beat Clock Scheduler & Harmonic Synthesizer
 * ArcadeVerse - Pure Vanilla JavaScript (Zero external libraries)
 */

(function (global) {
  'use strict';

  // --- SAMPLE-ACCURATE WEB AUDIO BEAT SCHEDULER ---
  class RhythmAudioEngine {
    constructor() {
      this.ctx = null;
      this.bpm = 100;
      this.isPlaying = false;
      this.nextNoteTime = 0;
      this.current16thNote = 0;
      this.scheduleAheadTime = 0.1; // seconds
      this.lookahead = 25.0; // milliseconds interval
      this.timerID = null;
      this.onBeatCallback = null;
    }

    init() {
      if (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) {
        if (!this.ctx) {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          this.ctx = new AudioCtx();
        }
      }
    }

    start(bpm = 100, onBeat) {
      this.init();
      if (!this.ctx) return;

      this.bpm = bpm;
      this.onBeatCallback = onBeat;
      this.isPlaying = true;
      this.current16thNote = 0;
      this.nextNoteTime = this.ctx.currentTime + 0.05;

      this.timerID = setInterval(() => this.scheduler(), this.lookahead);
    }

    stop() {
      this.isPlaying = false;
      if (this.timerID) {
        clearInterval(this.timerID);
        this.timerID = null;
      }
    }

    scheduler() {
      while (this.nextNoteTime < this.ctx.currentTime + this.scheduleAheadTime) {
        this.scheduleNote(this.current16thNote, this.nextNoteTime);
        this.nextStep();
      }
    }

    nextStep() {
      const secondsPerBeat = 60.0 / this.bpm;
      this.nextNoteTime += 0.25 * secondsPerBeat; // 16th notes
      this.current16thNote = (this.current16thNote + 1) % 16;
    }

    scheduleNote(beatNumber, time) {
      if (!this.ctx) return;

      // Kick drum on quarter notes (0, 4, 8, 12)
      if (beatNumber % 4 === 0) {
        this.playKick(time);
        if (this.onBeatCallback) {
          this.onBeatCallback(beatNumber, time);
        }
      }

      // Snare on beats 4 and 12
      if (beatNumber === 4 || beatNumber === 12) {
        this.playSnare(time);
      }

      // Hi-hat on every 8th note
      if (beatNumber % 2 === 0) {
        this.playHiHat(time);
      }
    }

    playKick(time) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(150, time);
      osc.frequency.exponentialRampToValueAtTime(0.01, time + 0.15);
      gain.gain.setValueAtTime(0.3, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.15);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(time);
      osc.stop(time + 0.15);
    }

    playSnare(time) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, time);
      gain.gain.setValueAtTime(0.18, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.12);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(time);
      osc.stop(time + 0.12);
    }

    playHiHat(time) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(8000, time);
      gain.gain.setValueAtTime(0.04, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.04);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(time);
      osc.stop(time + 0.04);
    }

    playDeflect() {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1760, this.ctx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.12, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.12);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.12);
    }

    playMiss() {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(110, this.ctx.currentTime);
      gain.gain.setValueAtTime(0.15, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.15);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.15);
    }
  }

  // --- 3 SYNTH TRACKS ---
  const TRACKS = [
    {
      id: 1,
      name: 'Neon Pulse 100 BPM',
      bpm: 100,
      durationBeats: 64,
      // 4 radial track lanes: 0 = Top, 1 = Right, 2 = Bottom, 3 = Left
      beamSequence: [
        { beat: 4, lane: 0 }, { beat: 8, lane: 1 }, { beat: 12, lane: 2 }, { beat: 16, lane: 3 },
        { beat: 20, lane: 0 }, { beat: 22, lane: 2 }, { beat: 24, lane: 1 }, { beat: 28, lane: 3 },
        { beat: 32, lane: 0 }, { beat: 36, lane: 1 }, { beat: 40, lane: 2 }, { beat: 44, lane: 3 },
        { beat: 48, lane: 0 }, { beat: 52, lane: 2 }, { beat: 56, lane: 1 }, { beat: 60, lane: 3 }
      ]
    },
    {
      id: 2,
      name: 'Crystal Lattice 124 BPM',
      bpm: 124,
      durationBeats: 80,
      beamSequence: [
        { beat: 4, lane: 1 }, { beat: 8, lane: 3 }, { beat: 12, lane: 0 }, { beat: 16, lane: 2 },
        { beat: 20, lane: 1 }, { beat: 24, lane: 0 }, { beat: 28, lane: 2 }, { beat: 32, lane: 3 },
        { beat: 36, lane: 0 }, { beat: 40, lane: 1 }, { beat: 44, lane: 3 }, { beat: 48, lane: 2 },
        { beat: 52, lane: 0 }, { beat: 56, lane: 2 }, { beat: 60, lane: 1 }, { beat: 64, lane: 3 },
        { beat: 68, lane: 0 }, { beat: 72, lane: 1 }, { beat: 76, lane: 2 }
      ]
    },
    {
      id: 3,
      name: 'Overdrive Loom 140 BPM',
      bpm: 140,
      durationBeats: 96,
      beamSequence: [
        { beat: 4, lane: 0 }, { beat: 6, lane: 1 }, { beat: 8, lane: 2 }, { beat: 10, lane: 3 },
        { beat: 16, lane: 0 }, { beat: 18, lane: 2 }, { beat: 20, lane: 1 }, { beat: 24, lane: 3 },
        { beat: 28, lane: 0 }, { beat: 32, lane: 2 }, { beat: 36, lane: 1 }, { beat: 40, lane: 3 },
        { beat: 44, lane: 0 }, { beat: 48, lane: 1 }, { beat: 52, lane: 2 }, { beat: 56, lane: 3 },
        { beat: 60, lane: 0 }, { beat: 64, lane: 2 }, { beat: 68, lane: 1 }, { beat: 72, lane: 3 },
        { beat: 76, lane: 0 }, { beat: 80, lane: 2 }, { beat: 84, lane: 1 }, { beat: 88, lane: 3 }
      ]
    }
  ];

  // --- GAME ENGINE ---
  class LaserLoomGame {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas ? canvas.getContext('2d') : null;
      this.audio = new RhythmAudioEngine();

      this.currentTrackIdx = 0;
      this.gameState = 'START'; // 'START', 'PLAYING', 'VICTORY', 'GAMEOVER'

      this.score = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.health = 100;
      this.totalNotes = 0;
      this.hitNotes = 0;

      // Central Rotating Triangular Prism
      // prismAngle: 0 = Top, 1 = Right, 2 = Bottom, 3 = Left
      this.prismAngleIndex = 0;
      this.prismRotationRad = 0;

      this.activeBeams = [];
      this.currentBeat = 0;
      this.userCalibrationMs = 0;

      this.judgmentBanner = '';
      this.judgmentTimer = 0;
    }

    loadTrack(idx) {
      this.currentTrackIdx = idx % TRACKS.length;
      const t = TRACKS[this.currentTrackIdx];

      this.score = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.health = 100;
      this.totalNotes = 0;
      this.hitNotes = 0;
      this.prismAngleIndex = 0;
      this.prismRotationRad = 0;
      this.activeBeams = [];
      this.currentBeat = 0;

      this.gameState = 'PLAYING';
      this.audio.start(t.bpm, (beatNum, time) => {
        this.onQuantizedBeat(beatNum, time);
      });
    }

    onQuantizedBeat(beatNum, time) {
      this.currentBeat++;
      const t = TRACKS[this.currentTrackIdx];

      // Spawn beams scheduled for this beat
      const upcoming = t.beamSequence.filter(b => b.beat === this.currentBeat);
      for (const b of upcoming) {
        this.spawnBeam(b.lane);
      }

      if (this.currentBeat >= t.durationBeats) {
        this.gameState = 'VICTORY';
        this.audio.stop();
      }
    }

    spawnBeam(lane) {
      this.totalNotes++;
      // Spawn incoming radial laser beam from perimeter towards core
      // travelTime: 2.0 seconds from perimeter to center
      this.activeBeams.push({
        lane,
        distance: 280, // pixels from center
        speed: 140, // px per second
        hit: false
      });
    }

    rotatePrism(delta) {
      this.prismAngleIndex = (this.prismAngleIndex + delta + 4) % 4;
    }

    triggerJudgment(accuracy) {
      this.judgmentBanner = accuracy;
      this.judgmentTimer = 0.5;
    }

    update(dt = 1 / 60) {
      if (this.gameState !== 'PLAYING') return;

      // Smoothly interpolate visual prism rotation
      const targetRad = this.prismAngleIndex * (Math.PI / 2);
      this.prismRotationRad += (targetRad - this.prismRotationRad) * 0.25;

      if (this.judgmentTimer > 0) {
        this.judgmentTimer -= dt;
      }

      // Update incoming radial beams
      for (let i = this.activeBeams.length - 1; i >= 0; i--) {
        const beam = this.activeBeams[i];
        beam.distance -= beam.speed * dt;

        // Hit Detection window at center core (radius ~32px)
        if (beam.distance <= 36 && !beam.hit) {
          beam.hit = true;
          // Check if prism faces the incoming beam lane
          // Beam lane 0 = Top, Prism angle 0 = Top
          const laneMatches = (this.prismAngleIndex === beam.lane);

          if (laneMatches) {
            // Deflected! Check timing accuracy
            const deltaPx = Math.abs(beam.distance - 24);
            let rating = 'PERFECT';
            let pts = 300;

            if (deltaPx > 8) {
              rating = 'GREAT';
              pts = 150;
            }

            this.combo++;
            this.maxCombo = Math.max(this.maxCombo, this.combo);
            this.score += pts * Math.min(4, Math.floor(this.combo / 4) + 1);
            this.hitNotes++;
            this.triggerJudgment(rating);
            this.audio.playDeflect();
          } else {
            // Struck Core! Miss!
            this.combo = 0;
            this.health = Math.max(0, this.health - 18);
            this.triggerJudgment('MISS');
            this.audio.playMiss();

            if (this.health <= 0) {
              this.gameState = 'GAMEOVER';
              this.audio.stop();
            }
          }
        }

        if (beam.distance <= 0) {
          this.activeBeams.splice(i, 1);
        }
      }
    }

    render() {
      if (!this.ctx) return;
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;
      const cx = w / 2;
      const cy = h / 2;

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#08030c';
      ctx.fillRect(0, 0, w, h);

      // Radial Track Lines (0=Top, 1=Right, 2=Bottom, 3=Left)
      ctx.strokeStyle = '#270d35';
      ctx.lineWidth = 1.5;
      const laneAngles = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];

      laneAngles.forEach(ang => {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(ang) * 320, cy + Math.sin(ang) * 320);
        ctx.stroke();
      });

      // Beat Pulse Target Ring
      ctx.strokeStyle = '#be185d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 32, 0, Math.PI * 2);
      ctx.stroke();

      // Draw Incoming Radial Beams
      for (const beam of this.activeBeams) {
        const ang = laneAngles[beam.lane];
        const bx = cx + Math.cos(ang) * beam.distance;
        const by = cy + Math.sin(ang) * beam.distance;

        ctx.fillStyle = '#ec4899';
        ctx.beginPath();
        ctx.arc(bx, by, 7, 0, Math.PI * 2);
        ctx.fill();

        // Trail
        ctx.strokeStyle = '#f472b6';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(ang) * 20, by + Math.sin(ang) * 20);
        ctx.stroke();
      }

      // Draw Rotating Triangular Prism Core
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(this.prismRotationRad);

      ctx.fillStyle = '#f472b6';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;

      // Pointy Prism facet pointing towards active target
      ctx.beginPath();
      ctx.moveTo(0, -26); // active facet
      ctx.lineTo(20, 16);
      ctx.lineTo(-20, 16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }
  }

  // --- BROWSER DOM INITIALIZATION ---
  if (typeof window !== 'undefined') {
    window.addEventListener('DOMContentLoaded', () => {
      const canvas = document.getElementById('game-canvas');
      if (!canvas) return;

      const game = new LaserLoomGame(canvas);
      window.laserLoomInstance = game;

      const overlay = document.getElementById('overlay-screen');
      const startBtn = document.getElementById('start-btn');
      const title = document.getElementById('overlay-title');
      const msg = document.getElementById('overlay-msg');
      const banner = document.getElementById('judgment-banner');

      const trackVal = document.getElementById('track-val');
      const scoreVal = document.getElementById('score-val');
      const comboVal = document.getElementById('combo-val');
      const accVal = document.getElementById('acc-val');
      const healthBar = document.getElementById('health-bar');

      const btnRotL = document.getElementById('btn-rot-left');
      const btnRotR = document.getElementById('btn-rot-right');
      const btnPulse = document.getElementById('btn-pulse');

      startBtn.addEventListener('click', () => {
        game.audio.init();
        game.loadTrack(game.currentTrackIdx);
        overlay.classList.add('hidden');
      });

      if (btnRotL) btnRotL.addEventListener('click', () => { game.rotatePrism(-1); });
      if (btnRotR) btnRotR.addEventListener('click', () => { game.rotatePrism(1); });
      if (btnPulse) btnPulse.addEventListener('click', () => { game.rotatePrism(2); });

      // Track switcher pills
      const tBtns = [
        document.getElementById('btn-track-1'),
        document.getElementById('btn-track-2'),
        document.getElementById('btn-track-3')
      ];
      tBtns.forEach((btn, idx) => {
        if (btn) {
          btn.addEventListener('click', () => {
            tBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            game.currentTrackIdx = idx;
            game.loadTrack(idx);
          });
        }
      });

      // Keyboard
      window.addEventListener('keydown', (e) => {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') game.rotatePrism(-1);
        if (e.code === 'ArrowRight' || e.code === 'KeyD') game.rotatePrism(1);
        if (e.code === 'ArrowUp' || e.code === 'KeyW') game.rotatePrism(2);
        if (e.code === 'Space') game.rotatePrism(2);
      });

      let lastTime = performance.now();
      function loop(now) {
        const dt = Math.min(0.1, (now - lastTime) / 1000);
        lastTime = now;

        game.update(dt);
        game.render();

        const t = TRACKS[game.currentTrackIdx];
        if (trackVal) trackVal.textContent = t.name;
        if (scoreVal) scoreVal.textContent = `${game.score}`;
        if (comboVal) comboVal.textContent = `x${game.combo}`;
        const acc = game.totalNotes > 0 ? Math.round((game.hitNotes / game.totalNotes) * 100) : 100;
        if (accVal) accVal.textContent = `${acc}%`;
        if (healthBar) healthBar.style.width = `${Math.max(0, game.health)}%`;

        if (banner) {
          if (game.judgmentTimer > 0) {
            banner.textContent = game.judgmentBanner;
            banner.className = `judgment-banner show ${game.judgmentBanner.toLowerCase()}`;
          } else {
            banner.className = 'judgment-banner';
          }
        }

        if (game.gameState === 'VICTORY') {
          title.textContent = 'STAGE CONQUERED';
          msg.textContent = `Score: ${game.score} | Max Combo: ${game.maxCombo} | Accuracy: ${acc}%`;
          startBtn.textContent = 'PLAY NEXT TRACK';
          overlay.classList.remove('hidden');
        } else if (game.gameState === 'GAMEOVER') {
          title.textContent = 'RESONATOR SHATTERED';
          msg.textContent = 'Core health depleted by rhythm desynchronization.';
          startBtn.textContent = 'RETRY TRACK';
          overlay.classList.remove('hidden');
        }

        requestAnimationFrame(loop);
      }
      requestAnimationFrame(loop);
    });
  }

  const API = {
    TRACKS,
    LaserLoomGame
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof window !== 'undefined') {
    window.LaserLoom = API;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);


/* Centralized AudioContext Registry & ARCADEVERSE_TEARDOWN Cleanup (#4718: Laser Loom) */
(function initAudioLifecycle_4718() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const STORAGE_KEY = "av_muted_4718";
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
    if (document.getElementById("av-mute-btn-4718")) return;
    muteBtn = document.createElement("button");
    muteBtn.id = "av-mute-btn-4718";
    muteBtn.type = "button";
    muteBtn.setAttribute("aria-label", "Toggle audio mute for Laser Loom");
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
  window.__avAudioLifecycle_4718 = { createSafeContext, registerContext, trackTimer, suspendAll, resumeAll, closeAll, toggleMute, teardown };
})();
