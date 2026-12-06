/**
 * MICRO-SCULPTOR — Precision Laser Etching & Tolerance-Corridor Arcade
 * 100% Pure Vanilla ES6+ JavaScript • HTML5 Canvas • Zero External Dependencies
 * Author: Harsh Jeswani (@hrshjswniii)
 */

(function (root) {
  "use strict";

  const LOGICAL_W = 900;
  const LOGICAL_H = 560;
  const STORAGE_KEY_BEST = "best_score";
  const STORAGE_KEY_STATS = "telemetry_stats";
  const TOUCH_OFFSET_Y = 28;
  const MAX_LEAP_PX = 52;
  const RECONNECT_RADIUS = 28;

  // ========================================================
  // 1. DISTANCE-FIELD GEOMETRY HELPERS
  // ========================================================
  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function hypot(dx, dy) {
    return Math.sqrt(dx * dx + dy * dy);
  }

  /**
   * Computes exact shortest distance from point (px, py) to segment (ax, ay)-(bx, by).
   * @returns {{ dist: number, t: number, cx: number, cy: number }}
   */
  function pointToSegmentDistance(px, py, ax, ay, bx, by) {
    const abx = bx - ax;
    const aby = by - ay;
    const lenSq = abx * abx + aby * aby;
    if (lenSq <= 1e-6) {
      return { dist: hypot(px - ax, py - ay), t: 0, cx: ax, cy: ay };
    }
    const t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
    const cx = ax + t * abx;
    const cy = ay + t * aby;
    return { dist: hypot(px - cx, py - cy), t, cx, cy };
  }

  /**
   * Evaluates a point against all segments of a corridor polyline.
   */
  function evaluateCorridor(px, py, points, halfWidth, apertures = []) {
    let bestDist = Infinity;
    let bestSegIdx = 0;
    let bestT = 0;
    let bestCx = points[0].x;
    let bestCy = points[0].y;

    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const res = pointToSegmentDistance(px, py, a.x, a.y, b.x, b.y);
      if (res.dist < bestDist) {
        bestDist = res.dist;
        bestSegIdx = i;
        bestT = res.t;
        bestCx = res.cx;
        bestCy = res.cy;
      }
    }

    let effectiveHalfWidth = halfWidth;
    let effectiveDist = bestDist;
    if (Array.isArray(apertures)) {
      for (let k = 0; k < apertures.length; k++) {
        const ap = apertures[k];
        const hubRadius = ap.ringRadius + 10;
        const dCenter = hypot(px - ap.cx, py - ap.cy);
        if (dCenter < hubRadius) {
          const chamberClearance = hubRadius - dCenter;
          const baseClearance = effectiveHalfWidth - effectiveDist;
          if (chamberClearance > baseClearance) {
            effectiveHalfWidth = hubRadius;
            effectiveDist = dCenter;
          }
        }
      }
    }

    const ratio = effectiveHalfWidth > 0 ? effectiveDist / effectiveHalfWidth : 1;
    const clearancePx = Math.max(0, effectiveHalfWidth - effectiveDist);
    return {
      dist: bestDist,
      ratio,
      clearancePx,
      segIdx: bestSegIdx,
      t: bestT,
      cx: bestCx,
      cy: bestCy,
      isCenterline: ratio <= 0.25,
      isGrazing: clearancePx <= 4.5 && ratio < 1.0,
      isBreached: ratio >= 1.0
    };
  }

  /**
   * Checks whether a laser focal point (bx, by) intersects an active full-width Plasma Shutter bar.
   */
  function isShutterBlocked(bx, by, shutter, halfWidth) {
    if (!shutter || !shutter.isClosed) return false;
    const perpX = -Math.sin(shutter.ang);
    const perpY = Math.cos(shutter.ang);
    const span = Math.max(10, halfWidth);
    const ax = shutter.x - perpX * span;
    const ay = shutter.y - perpY * span;
    const tx = shutter.x + perpX * span;
    const ty = shutter.y + perpY * span;
    const res = pointToSegmentDistance(bx, by, ax, ay, tx, ty);
    return res.dist <= 6.5;
  }

  /**
   * Normalizes angle into [0, 2 * PI)
   */
  function normAngle(rad) {
    const twoPi = Math.PI * 2;
    let a = rad % twoPi;
    if (a < 0) a += twoPi;
    return a;
  }

  function angleDiff(a, b) {
    const twoPi = Math.PI * 2;
    let d = normAngle(a - b);
    if (d > Math.PI) d -= twoPi;
    return Math.abs(d);
  }

  // ========================================================
  // 2. WAFER SECTORS (6 HANDCRAFTED + PROCEDURAL ENDLESS)
  // ========================================================
  const CAMPAIGN_SECTORS = [
    {
      name: "INPUT BUS TRACE",
      halfWidth: 34,
      points: [
        { x: 95, y: 280 },
        { x: 255, y: 280 },
        { x: 325, y: 155 },
        { x: 545, y: 155 },
        { x: 615, y: 395 },
        { x: 805, y: 395 }
      ],
      shutters: [],
      mirrors: [],
      apertures: []
    },
    {
      name: "SILICON CORNERSTONE",
      halfWidth: 28,
      points: [
        { x: 95, y: 420 },
        { x: 95, y: 135 },
        { x: 300, y: 135 },
        { x: 300, y: 395 },
        { x: 515, y: 395 },
        { x: 515, y: 135 },
        { x: 790, y: 135 },
        { x: 790, y: 420 }
      ],
      shutters: [],
      mirrors: [],
      apertures: []
    },
    {
      name: "PLASMA SHUTTER ARRAY",
      halfWidth: 26,
      points: [
        { x: 90, y: 150 },
        { x: 370, y: 150 },
        { x: 450, y: 280 },
        { x: 800, y: 280 },
        { x: 720, y: 425 },
        { x: 165, y: 425 }
      ],
      shutters: [
        { segIdx: 1, t: 0.5, openDur: 1.85, closedDur: 1.15, phase: 0.0 },
        { segIdx: 3, t: 0.55, openDur: 1.75, closedDur: 1.15, phase: 1.4 }
      ],
      mirrors: [],
      apertures: []
    },
    {
      name: "CAPACITOR CHOKE",
      halfWidth: 23,
      points: [
        { x: 95, y: 280 },
        { x: 230, y: 120 },
        { x: 390, y: 430 },
        { x: 550, y: 120 },
        { x: 700, y: 430 },
        { x: 810, y: 265 }
      ],
      shutters: [
        { segIdx: 2, t: 0.5, openDur: 1.7, closedDur: 1.1, phase: 0.5 },
        { segIdx: 3, t: 0.5, openDur: 1.7, closedDur: 1.1, phase: 1.9 }
      ],
      mirrors: [],
      apertures: []
    },
    {
      name: "HARMONIC MIRROR LATTICE",
      halfWidth: 27,
      points: [
        { x: 90, y: 390 },
        { x: 260, y: 390 },
        { x: 360, y: 150 },
        { x: 560, y: 150 },
        { x: 660, y: 390 },
        { x: 815, y: 390 }
      ],
      shutters: [
        { segIdx: 3, t: 0.5, openDur: 1.65, closedDur: 1.15, phase: 0.3 }
      ],
      mirrors: [
        { segIdx: 0, t: 0.55, amp: 14, speed: 2.3, radius: 7, phase: 0 },
        { segIdx: 2, t: 0.5, amp: 15, speed: 2.6, radius: 7, phase: 1.7 },
        { segIdx: 4, t: 0.5, amp: 14, speed: 2.8, radius: 7, phase: 3.1 }
      ],
      apertures: []
    },
    {
      name: "SUB-MICRON CORE FINALE",
      halfWidth: 22,
      points: [
        { x: 90, y: 145 },
        { x: 245, y: 145 },
        { x: 325, y: 280 },
        { x: 455, y: 280 },
        { x: 565, y: 145 },
        { x: 785, y: 145 },
        { x: 785, y: 425 },
        { x: 525, y: 425 }
      ],
      shutters: [
        { segIdx: 4, t: 0.5, openDur: 1.6, closedDur: 1.1, phase: 0.2 },
        { segIdx: 6, t: 0.5, openDur: 1.6, closedDur: 1.1, phase: 1.5 }
      ],
      mirrors: [
        { segIdx: 2, t: 0.5, amp: 12, speed: 2.7, radius: 6.5, phase: 0.6 }
      ],
      apertures: [
        { cx: 455, cy: 280, ringRadius: 42, gapHalfArc: 1.15, rotSpeed: 1.35, thickness: 6, phase: 0 }
      ]
    }
  ];

  /**
   * Builds a procedural wafer sector for Endless Silicon Mode.
   */
  function generateProceduralSector(stageNum) {
    const columns = clamp(5 + Math.floor(stageNum / 2), 5, 8);
    const halfWidth = clamp(27 - stageNum * 0.8, 17, 27);
    const points = [];
    const startX = 92;
    const endX = 808;
    const stepX = (endX - startX) / (columns - 1);

    let prevY = 280;
    for (let i = 0; i < columns; i++) {
      const x = Math.round(startX + i * stepX);
      let y;
      if (i === 0) {
        y = 140 + Math.floor(Math.random() * 280);
      } else {
        const goHigh = prevY > 280;
        y = goHigh ? 120 + Math.floor(Math.random() * 110) : 330 + Math.floor(Math.random() * 110);
      }
      prevY = y;
      points.push({ x, y });
    }

    const shutters = [];
    const mirrors = [];
    const apertures = [];

    for (let s = 1; s < points.length - 1; s++) {
      const roll = (s + stageNum) % 3;
      if (roll === 0) {
        shutters.push({
          segIdx: s,
          t: 0.5,
          openDur: Math.max(1.35, 1.85 - stageNum * 0.04),
          closedDur: 1.1,
          phase: s * 0.9
        });
      } else if (roll === 1 && stageNum >= 2) {
        mirrors.push({
          segIdx: s,
          t: 0.5,
          amp: halfWidth * 0.52,
          speed: 2.2 + Math.min(2.0, stageNum * 0.15),
          radius: 6.5,
          phase: s * 1.3
        });
      }
    }

    if (stageNum >= 3 && points.length >= 4) {
      const node = points[Math.floor(points.length / 2)];
      apertures.push({
        cx: node.x,
        cy: node.y,
        ringRadius: halfWidth + 18,
        gapHalfArc: 1.1,
        rotSpeed: 1.2 + Math.min(1.5, stageNum * 0.1),
        thickness: 6,
        phase: stageNum * 0.7
      });
    }

    return {
      name: `PROCEDURAL WAFER #${stageNum}`,
      halfWidth,
      points,
      shutters,
      mirrors,
      apertures
    };
  }

  // ========================================================
  // 3. PROCEDURAL WEB AUDIO SYNTHESIZER (PROXIMITY HUM + SFX)
  // ========================================================
  class MicroSculptorAudio {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.humOsc = null;
      this.humGain = null;
      this.muted = false;
      this.volume = 0.28;
      this.humTargetGain = 0;
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === "suspended") {
          this.ctx.resume().catch(() => {});
        }
        return;
      }

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      try {
        this.ctx = new AudioCtx();
        if (window.ArcadeVerse && typeof window.ArcadeVerse.trackAudioContext === "function") {
          window.ArcadeVerse.trackAudioContext(this.ctx);
        }

        if (window.ArcadeVerse && typeof window.ArcadeVerse.createMasterGain === "function") {
          this.masterGain = window.ArcadeVerse.createMasterGain(this.ctx);
        } else {
          this.masterGain = this.ctx.createGain();
          this.masterGain.connect(this.ctx.destination);
        }
        this.applyVolume();

        // Continuous subtle laser proximity hum oscillator
        this.humOsc = this.ctx.createOscillator();
        this.humGain = this.ctx.createGain();
        this.humOsc.type = "triangle";
        this.humOsc.frequency.setValueAtTime(110, this.ctx.currentTime);
        this.humGain.gain.setValueAtTime(0, this.ctx.currentTime);
        this.humOsc.connect(this.humGain);
        this.humGain.connect(this.masterGain);
        this.humOsc.start();
      } catch (_) {
        this.ctx = null;
      }
    }

    applyVolume() {
      if (!this.masterGain || !this.ctx) return;
      const g = this.muted ? 0 : this.volume;
      try {
        this.masterGain.gain.setValueAtTime(g, this.ctx.currentTime);
      } catch (_) {}
    }

    setAudioConfig(muted, volume) {
      if (typeof muted === "boolean") this.muted = muted;
      if (typeof volume === "number" && !Number.isNaN(volume)) {
        this.volume = clamp(volume, 0, 1);
      }
      this.applyVolume();
      if (this.muted) {
        this.updateProximityHum(false, 0, false);
      }
    }

    updateProximityHum(isLit, edgeRatio, cryoActive) {
      if (!this.ctx || !this.humOsc || !this.humGain) return;
      const now = this.ctx.currentTime;
      if (!isLit || this.muted) {
        this.humGain.gain.setTargetAtTime(0, now, 0.04);
        return;
      }
      // Pitch rises smoothly as beam approaches copper barrier (edgeRatio -> 1)
      const clampedRatio = clamp(edgeRatio, 0, 1);
      const baseFreq = cryoActive ? 92 : 128;
      const freq = baseFreq + clampedRatio * clampedRatio * 340;
      const gain = 0.03 + clampedRatio * 0.09;
      this.humOsc.frequency.setTargetAtTime(freq, now, 0.04);
      this.humGain.gain.setTargetAtTime(gain, now, 0.04);
    }

    playTone(freq, endFreq, duration, type = "sine", vol = 0.16) {
      if (!this.ctx || !this.masterGain || this.muted) return;
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      try {
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(Math.max(30, freq), now);
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);
        gain.gain.setValueAtTime(vol, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + duration + 0.01);
      } catch (_) {}
    }

    playIgnite() {
      this.playTone(220, 680, 0.16, "sawtooth", 0.12);
    }

    playCryo(active) {
      if (active) {
        this.playTone(540, 210, 0.14, "sine", 0.1);
      } else {
        this.playTone(240, 480, 0.1, "sine", 0.08);
      }
    }

    playGrazeSpark() {
      this.playTone(880, 240, 0.07, "square", 0.08);
    }

    playBreach() {
      this.playTone(190, 55, 0.28, "sawtooth", 0.22);
    }

    playSectorClear() {
      this.playTone(523.25, 659.25, 0.14, "triangle", 0.15);
      setTimeout(() => this.playTone(659.25, 783.99, 0.16, "triangle", 0.16), 90);
      setTimeout(() => this.playTone(783.99, 1046.5, 0.25, "triangle", 0.18), 180);
    }

    teardown() {
      this.updateProximityHum(false, 0, false);
      if (this.ctx && typeof this.ctx.close === "function" && this.ctx.state !== "closed") {
        this.ctx.close().catch(() => {});
      }
      this.ctx = null;
    }
  }

  // ========================================================
  // 4. NAMESPACED STORAGE HELPER
  // ========================================================
  const Storage = {
    getItem(key, fallback) {
      try {
        if (window.ArcadeVerse && window.ArcadeVerse.storage) {
          const val = window.ArcadeVerse.storage.getItem(key);
          return val !== null ? val : fallback;
        }
        const val = localStorage.getItem("av_micro_sculptor_" + key);
        return val !== null ? val : fallback;
      } catch (_) {
        return fallback;
      }
    },
    setItem(key, value) {
      try {
        if (window.ArcadeVerse && window.ArcadeVerse.storage) {
          window.ArcadeVerse.storage.setItem(key, String(value));
          return;
        }
        localStorage.setItem("av_micro_sculptor_" + key, String(value));
      } catch (_) {}
    }
  };

  // ========================================================
  // 5. MAIN GAME ENGINE
  // ========================================================
  class MicroSculptorGame {
    constructor() {
      this.canvas = document.getElementById("game-canvas");
      this.ctx = this.canvas ? this.canvas.getContext("2d") : null;
      this.stage = document.getElementById("canvas-stage");

      this.ui = {
        modeTag: document.getElementById("hud-mode-tag"),
        sector: document.getElementById("hud-sector"),
        score: document.getElementById("hud-score"),
        accuracy: document.getElementById("hud-accuracy"),
        heatBar: document.getElementById("hud-heat-bar"),
        shieldBar: document.getElementById("hud-shield-bar"),
        statusChip: document.getElementById("status-chip"),
        statusText: document.getElementById("status-chip-text"),
        btnCryo: document.getElementById("btn-cryo"),
        btnSound: document.getElementById("btn-sound"),
        iconSoundOn: document.getElementById("icon-sound-on"),
        iconSoundOff: document.getElementById("icon-sound-off"),
        btnPause: document.getElementById("btn-pause"),
        btnRetry: document.getElementById("btn-retry"),
        startOverlay: document.getElementById("overlay-start"),
        pauseOverlay: document.getElementById("overlay-pause"),
        sectorOverlay: document.getElementById("overlay-sector"),
        overOverlay: document.getElementById("overlay-gameover"),
        startBest: document.getElementById("start-best-score"),
        clearTime: document.getElementById("clear-time"),
        clearAcc: document.getElementById("clear-acc"),
        clearBonus: document.getElementById("clear-bonus"),
        clearTotal: document.getElementById("clear-total"),
        overBadge: document.getElementById("gameover-badge"),
        overTitle: document.getElementById("gameover-title"),
        overReason: document.getElementById("gameover-reason"),
        overScore: document.getElementById("over-score"),
        overBest: document.getElementById("over-best"),
        overSectors: document.getElementById("over-sectors"),
        overAcc: document.getElementById("over-acc")
      };

      this.audio = new MicroSculptorAudio();
      this.bestScore = parseInt(Storage.getItem(STORAGE_KEY_BEST, "0"), 10) || 0;
      this.speedMultiplier = 1.0;
      this.rafId = null;
      this.lastTime = 0;

      // Simulation State
      this.mode = "MENU"; // MENU, PLAYING, PAUSED, SECTOR_CLEAR, GAME_OVER
      this.gameType = "CAMPAIGN"; // CAMPAIGN, ENDLESS
      this.sectorIndex = 0;
      this.sectorsCleared = 0;
      this.sector = CAMPAIGN_SECTORS[0];
      this.hazardClock = 0;
      this.sectorTimer = 0;
      this.score = 0;
      this.heat = 0;
      this.shield = 100;
      this.overheatLockout = 0;
      this.breachCooldown = 0;
      this.grazeSfxCooldown = 0;

      // Accuracy & Combo Tracking
      this.centerSamples = 0;
      this.totalSamples = 0;
      this.comboMult = 1.0;
      this.cleanSectorStreak = 0;
      this.sectorHadBreach = false;
      this.sectorAccuracySum = 0;
      this.sectorAccuracyCount = 0;

      // Beam & Input Tracking
      this.beamActive = false;
      this.beamLocked = false;
      this.pointerInside = false;
      this.isTouchInput = false;
      this.isPointerDown = false;
      this.cryoKey = false;
      this.cryoToggle = false;
      this.keys = { up: false, down: false, left: false, right: false };

      this.cursorPos = { x: 95, y: 280 };
      this.beamPos = { x: 95, y: 280 };
      this.trail = [];
      this.sparks = [];
      this.currentEval = null;

      if (this.canvas && this.ctx) {
        this.resizeCanvas();
        this.bindEvents();
        this.bindSdk();
        this.updateBestUI();
        this.updateHud();
        this.startLoop();
      }
    }

    resizeCanvas() {
      if (!this.canvas || !this.stage) return;
      const rect = this.stage.getBoundingClientRect();
      const availW = Math.max(320, rect.width - 20);
      const availH = Math.max(220, rect.height - 20);
      const aspect = LOGICAL_W / LOGICAL_H;

      let cssW = availW;
      let cssH = cssW / aspect;
      if (cssH > availH) {
        cssH = availH;
        cssW = cssH * aspect;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(LOGICAL_W * dpr);
      this.canvas.height = Math.round(LOGICAL_H * dpr);
      this.canvas.style.width = `${Math.floor(cssW)}px`;
      this.canvas.style.height = `${Math.floor(cssH)}px`;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    screenToLogical(clientX, clientY, isTouch) {
      const rect = this.canvas.getBoundingClientRect();
      const scaleX = LOGICAL_W / Math.max(1, rect.width);
      const scaleY = LOGICAL_H / Math.max(1, rect.height);
      let lx = (clientX - rect.left) * scaleX;
      let ly = (clientY - rect.top) * scaleY;
      if (isTouch) {
        ly -= TOUCH_OFFSET_Y;
      }
      return {
        x: clamp(lx, 0, LOGICAL_W),
        y: clamp(ly, 0, LOGICAL_H)
      };
    }

    bindEvents() {
      let resizeTimer = null;
      window.addEventListener("resize", () => {
        if (resizeTimer) clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => this.resizeCanvas(), 60);
      });

      window.addEventListener("contextmenu", (e) => {
        if (e.target === this.canvas) e.preventDefault();
      });

      // Pointer Events (Mouse + Pen + Touch Unified)
      this.canvas.addEventListener("pointerdown", (e) => {
        this.audio.init();
        if (this.mode !== "PLAYING") return;

        if (e.button === 2) {
          this.cryoKey = true;
          this.audio.playCryo(true);
          this.syncCryoUI();
          return;
        }

        this.isTouchInput = e.pointerType === "touch";
        this.isPointerDown = true;
        this.pointerInside = true;
        const pos = this.screenToLogical(e.clientX, e.clientY, this.isTouchInput);
        this.cursorPos = pos;

        const startPt = this.sector.points[0];
        if (!this.beamActive) {
          if (hypot(pos.x - startPt.x, pos.y - startPt.y) <= Math.max(30, this.sector.halfWidth * 1.15)) {
            this.igniteBeam();
          } else {
            this.setStatus("MOVE CURSOR TO CYAN START PAD TO IGNITE BEAM", false);
          }
        } else if (this.beamLocked) {
          if (hypot(pos.x - this.beamPos.x, pos.y - this.beamPos.y) <= RECONNECT_RADIUS + 8) {
            this.beamLocked = false;
            this.setStatus("BEAM RECONNECTED — STEADY TRACE", false);
          }
        } else if (!this.isTouchInput) {
          // Clicking mid-run toggles cooling pause/resume when needed
          this.beamLocked = true;
          this.setStatus("COOLING PAUSE — RECONNECT CURSOR TO BEAM HEAD TO RESUME", false);
        }
      });

      window.addEventListener("pointerup", (e) => {
        if (e.button === 2) {
          this.cryoKey = false;
          this.audio.playCryo(false);
          this.syncCryoUI();
          return;
        }
        if (this.isTouchInput && this.isPointerDown && this.mode === "PLAYING" && this.beamActive) {
          this.beamLocked = true;
          this.setStatus("TOUCH LIFTED — PLACE FINGER AT BEAM HEAD TO CONTINUE", false);
        }
        this.isPointerDown = false;
      });

      this.canvas.addEventListener("pointermove", (e) => {
        if (this.mode !== "PLAYING") return;
        this.isTouchInput = e.pointerType === "touch";
        this.pointerInside = true;
        const pos = this.screenToLogical(e.clientX, e.clientY, this.isTouchInput);
        this.cursorPos = pos;

        // Touch drag auto-ignites on Start Pad
        if (this.isTouchInput && this.isPointerDown && !this.beamActive) {
          const startPt = this.sector.points[0];
          if (hypot(pos.x - startPt.x, pos.y - startPt.y) <= Math.max(34, this.sector.halfWidth * 1.2)) {
            this.igniteBeam();
          }
        }
      });

      this.canvas.addEventListener("pointerleave", () => {
        this.pointerInside = false;
        if (this.mode === "PLAYING" && this.beamActive && !this.beamLocked) {
          this.beamLocked = true;
          this.setStatus("CURSOR EXITED WAFER — RECONNECT TO BEAM HEAD", true);
        }
      });

      // Keyboard Controls (Assist Steering + Hotkeys)
      window.addEventListener("keydown", (e) => {
        if (e.key === "Shift") {
          if (!this.cryoKey) {
            this.cryoKey = true;
            this.audio.playCryo(true);
            this.syncCryoUI();
          }
        }

        const k = (e.key || "").toLowerCase();
        if (k === "arrowup" || k === "w") { this.keys.up = true; e.preventDefault(); }
        if (k === "arrowdown" || k === "s") { this.keys.down = true; e.preventDefault(); }
        if (k === "arrowleft" || k === "a") { this.keys.left = true; e.preventDefault(); }
        if (k === "arrowright" || k === "d") { this.keys.right = true; e.preventDefault(); }

        if (e.key === " ") {
          if (this.mode === "MENU") {
            this.startGame("CAMPAIGN");
          } else if (this.mode === "SECTOR_CLEAR") {
            this.advanceSector();
          } else if (this.mode === "PLAYING" && !this.beamActive) {
            this.audio.init();
            this.igniteBeam();
          }
          e.preventDefault();
        }

        if (k === "p") {
          this.togglePause();
        }
        if (k === "r" && (this.mode === "PLAYING" || this.mode === "PAUSED")) {
          this.loadSector(this.sectorIndex);
        }
        if (k === "m") {
          this.toggleSound();
        }
      });

      window.addEventListener("keyup", (e) => {
        if (e.key === "Shift") {
          this.cryoKey = false;
          this.audio.playCryo(false);
          this.syncCryoUI();
        }
        const k = (e.key || "").toLowerCase();
        if (k === "arrowup" || k === "w") this.keys.up = false;
        if (k === "arrowdown" || k === "s") this.keys.down = false;
        if (k === "arrowleft" || k === "a") this.keys.left = false;
        if (k === "arrowright" || k === "d") this.keys.right = false;
      });

      window.addEventListener("blur", () => {
        this.keys.up = this.keys.down = this.keys.left = this.keys.right = false;
        this.cryoKey = false;
        this.isPointerDown = false;
      });

      document.addEventListener("visibilitychange", () => {
        if (document.hidden && this.mode === "PLAYING") {
          this.pauseGame();
        } else {
          this.lastTime = performance.now();
        }
      });

      // UI Buttons
      document.getElementById("btn-start-campaign")?.addEventListener("click", () => {
        this.audio.init();
        this.startGame("CAMPAIGN");
      });
      document.getElementById("btn-start-endless")?.addEventListener("click", () => {
        this.audio.init();
        this.startGame("ENDLESS");
      });
      document.getElementById("btn-resume")?.addEventListener("click", () => this.resumeGame());
      document.getElementById("btn-pause-restart")?.addEventListener("click", () => {
        this.ui.pauseOverlay.classList.add("hidden");
        this.loadSector(this.sectorIndex);
        this.mode = "PLAYING";
      });
      document.getElementById("btn-next-sector")?.addEventListener("click", () => this.advanceSector());
      document.getElementById("btn-play-again")?.addEventListener("click", () => {
        this.startGame(this.gameType);
      });
      document.getElementById("btn-back-menu")?.addEventListener("click", () => {
        this.showMenu();
      });

      this.ui.btnPause?.addEventListener("click", () => this.togglePause());
      this.ui.btnRetry?.addEventListener("click", () => {
        if (this.mode === "PLAYING" || this.mode === "PAUSED") {
          this.ui.pauseOverlay.classList.add("hidden");
          this.loadSector(this.sectorIndex);
          this.mode = "PLAYING";
        }
      });
      this.ui.btnSound?.addEventListener("click", () => this.toggleSound());
      this.ui.btnCryo?.addEventListener("click", () => {
        this.cryoToggle = !this.cryoToggle;
        this.audio.playCryo(this.cryoToggle);
        this.syncCryoUI();
      });
    }

    bindSdk() {
      const sdk = window.ArcadeVerse;
      if (sdk) {
        if (typeof sdk.getGameSpeed === "function") {
          this.speedMultiplier = sdk.getGameSpeed();
        }
        if (typeof sdk.onPause === "function") {
          sdk.onPause(() => this.pauseGame());
        }
        if (typeof sdk.onResume === "function") {
          sdk.onResume(() => {
            this.lastTime = performance.now();
          });
        }
        if (typeof sdk.onTeardown === "function") {
          sdk.onTeardown(() => {
            this.stopLoop();
            this.audio.teardown();
          });
        }
        if (typeof sdk.onAudioConfig === "function") {
          sdk.onAudioConfig((cfg) => {
            if (cfg) {
              this.audio.setAudioConfig(cfg.muted, cfg.volume);
              this.syncSoundUI();
            }
          });
        }
        if (typeof sdk.onSpeedChange === "function") {
          sdk.onSpeedChange((data) => {
            if (data && typeof data.speedMultiplier === "number") {
              this.speedMultiplier = clamp(data.speedMultiplier, 0.25, 3.0);
            }
          });
        }
      }

      window.addEventListener("message", (e) => {
        if (!e.data || typeof e.data !== "object") return;
        const type = e.data.type;
        if (type === "AV_RESIZE") {
          this.resizeCanvas();
        } else if (type === "AV_SET_GAME_SPEED" || type === "ARCADEVERSE_SET_SPEED") {
          const spd = typeof e.data.speedMultiplier === "number" ? e.data.speedMultiplier : e.data.speed;
          if (typeof spd === "number") {
            this.speedMultiplier = clamp(spd, 0.25, 3.0);
          }
        } else if (type === "ARCADEVERSE_AUDIO_CONFIG") {
          this.audio.setAudioConfig(e.data.muted, e.data.volume);
          this.syncSoundUI();
        } else if (type === "ARCADEVERSE_PAUSE") {
          this.pauseGame();
        } else if (type === "ARCADEVERSE_TEARDOWN") {
          this.stopLoop();
          this.audio.teardown();
        }
      });
    }

    syncCryoUI() {
      const active = this.cryoKey || this.cryoToggle;
      if (this.ui.btnCryo) {
        this.ui.btnCryo.setAttribute("aria-pressed", active ? "true" : "false");
      }
    }

    syncSoundUI() {
      const isMuted = this.audio.muted;
      if (this.ui.btnSound) {
        this.ui.btnSound.setAttribute("aria-pressed", isMuted ? "false" : "true");
      }
      if (this.ui.iconSoundOn && this.ui.iconSoundOff) {
        this.ui.iconSoundOn.classList.toggle("hidden", isMuted);
        this.ui.iconSoundOff.classList.toggle("hidden", !isMuted);
      }
    }

    toggleSound() {
      this.audio.init();
      this.audio.setAudioConfig(!this.audio.muted, this.audio.volume);
      this.syncSoundUI();
    }

    setStatus(msg, isWarning) {
      if (this.ui.statusText) this.ui.statusText.textContent = msg;
      if (this.ui.statusChip) this.ui.statusChip.classList.toggle("warn", Boolean(isWarning));
    }

    showMenu() {
      this.mode = "MENU";
      this.beamActive = false;
      this.audio.updateProximityHum(false, 0, false);
      this.ui.overOverlay.classList.add("hidden");
      this.ui.sectorOverlay.classList.add("hidden");
      this.ui.pauseOverlay.classList.add("hidden");
      this.ui.startOverlay.classList.remove("hidden");
      this.updateBestUI();
    }

    startGame(gameType) {
      this.gameType = gameType === "ENDLESS" ? "ENDLESS" : "CAMPAIGN";
      this.score = 0;
      this.shield = 100;
      this.sectorsCleared = 0;
      this.cleanSectorStreak = 0;
      this.sectorAccuracySum = 0;
      this.sectorAccuracyCount = 0;
      this.ui.startOverlay.classList.add("hidden");
      this.ui.overOverlay.classList.add("hidden");
      this.ui.sectorOverlay.classList.add("hidden");
      this.ui.pauseOverlay.classList.add("hidden");
      if (this.ui.modeTag) {
        this.ui.modeTag.textContent = this.gameType === "ENDLESS" ? "ENDLESS SILICON" : "WAFER CAMPAIGN";
      }
      this.loadSector(0);
      this.mode = "PLAYING";
      this.lastTime = performance.now();
    }

    loadSector(idx) {
      this.sectorIndex = idx;
      if (this.gameType === "CAMPAIGN" && idx < CAMPAIGN_SECTORS.length) {
        this.sector = CAMPAIGN_SECTORS[idx];
      } else {
        const procNum = this.gameType === "ENDLESS" ? idx + 1 : idx - CAMPAIGN_SECTORS.length + 1;
        this.sector = generateProceduralSector(procNum);
      }

      const startPt = this.sector.points[0];
      this.beamPos = { x: startPt.x, y: startPt.y };
      this.cursorPos = { x: startPt.x, y: startPt.y };
      this.trail = [{ x: startPt.x, y: startPt.y }];
      this.sparks = [];
      this.heat = 0;
      this.overheatLockout = 0;
      this.breachCooldown = 0;
      this.sectorTimer = 0;
      this.hazardClock = 0;
      this.centerSamples = 0;
      this.totalSamples = 0;
      this.comboMult = 1.0;
      this.sectorHadBreach = false;
      this.beamActive = false;
      this.beamLocked = false;
      this.currentEval = evaluateCorridor(startPt.x, startPt.y, this.sector.points, this.sector.halfWidth, this.sector.apertures);

      this.audio.updateProximityHum(false, 0, false);
      this.setStatus("ALIGN WITH CYAN START PAD & CLICK OR PRESS SPACE TO IGNITE", false);
      this.updateHud();
    }

    igniteBeam() {
      const startPt = this.sector.points[0];
      this.beamPos = { x: startPt.x, y: startPt.y };
      this.trail = [{ x: startPt.x, y: startPt.y }];
      this.beamActive = true;
      this.beamLocked = false;
      this.audio.playIgnite();
      this.setStatus("LASER LIT — TRACE TO TERMINATION NODE", false);
    }

    pauseGame() {
      if (this.mode !== "PLAYING") return;
      this.mode = "PAUSED";
      this.audio.updateProximityHum(false, 0, false);
      this.ui.pauseOverlay.classList.remove("hidden");
    }

    resumeGame() {
      if (this.mode !== "PAUSED") return;
      this.ui.pauseOverlay.classList.add("hidden");
      this.mode = "PLAYING";
      this.lastTime = performance.now();
    }

    togglePause() {
      if (this.mode === "PLAYING") this.pauseGame();
      else if (this.mode === "PAUSED") this.resumeGame();
    }

    advanceSector() {
      this.ui.sectorOverlay.classList.add("hidden");
      this.loadSector(this.sectorIndex + 1);
      this.mode = "PLAYING";
      this.lastTime = performance.now();
    }

    emitSparks(x, y, count, color) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 45 + Math.random() * 140;
        this.sparks.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 0.25 + Math.random() * 0.25,
          maxLife: 0.5,
          color
        });
      }
      if (this.sparks.length > 90) {
        this.sparks.splice(0, this.sparks.length - 90);
      }
    }

    getHazardPositions() {
      const t = this.hazardClock;
      const pts = this.sector.points;

      const shutters = this.sector.shutters.map((sh) => {
        const a = pts[sh.segIdx];
        const b = pts[sh.segIdx + 1];
        const x = a.x + (b.x - a.x) * sh.t;
        const y = a.y + (b.y - a.y) * sh.t;
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        const cycle = sh.openDur + sh.closedDur;
        const mod = (t + sh.phase) % cycle;
        const isClosed = mod >= sh.openDur;
        const isWarn = !isClosed && mod >= sh.openDur - 0.45;
        return { x, y, ang, isClosed, isWarn };
      });

      const mirrors = this.sector.mirrors.map((m) => {
        const a = pts[m.segIdx];
        const b = pts[m.segIdx + 1];
        const baseX = a.x + (b.x - a.x) * m.t;
        const baseY = a.y + (b.y - a.y) * m.t;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.max(1, hypot(dx, dy));
        const nx = -dy / len;
        const ny = dx / len;
        const offset = Math.sin(t * m.speed + m.phase) * m.amp;
        return {
          x: baseX + nx * offset,
          y: baseY + ny * offset,
          radius: m.radius
        };
      });

      const apertures = this.sector.apertures.map((ap) => {
        const gapAngle = normAngle(ap.phase + t * ap.rotSpeed);
        return {
          cx: ap.cx,
          cy: ap.cy,
          ringRadius: ap.ringRadius,
          gapHalfArc: ap.gapHalfArc,
          gapAngle,
          thickness: ap.thickness
        };
      });

      return { shutters, mirrors, apertures };
    }

    update(dt) {
      // Scale simulation hazards smoothly with accessibility speed regulator
      const scaledDt = dt * this.speedMultiplier;
      this.hazardClock += scaledDt;

      // Update sparks regardless of beam lock
      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const s = this.sparks[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.life -= dt;
        if (s.life <= 0) this.sparks.splice(i, 1);
      }

      if (this.breachCooldown > 0) this.breachCooldown = Math.max(0, this.breachCooldown - dt);
      if (this.grazeSfxCooldown > 0) this.grazeSfxCooldown = Math.max(0, this.grazeSfxCooldown - dt);
      if (this.overheatLockout > 0) {
        this.overheatLockout = Math.max(0, this.overheatLockout - dt);
        this.heat = Math.max(0, this.heat - 42 * dt);
        this.audio.updateProximityHum(false, 0, false);
        this.updateHud();
        return;
      }

      if (!this.beamActive) {
        this.heat = Math.max(0, this.heat - 35 * dt);
        this.updateHud();
        return;
      }

      this.sectorTimer += dt;
      const cryoActive = this.cryoKey || this.cryoToggle;

      // Handle keyboard steering override
      const keyMoveX = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
      const keyMoveY = (this.keys.down ? 1 : 0) - (this.keys.up ? 1 : 0);
      if (keyMoveX !== 0 || keyMoveY !== 0) {
        this.beamLocked = false;
        const mag = hypot(keyMoveX, keyMoveY);
        const kbSpeed = (cryoActive ? 98 : 195) * scaledDt;
        this.beamPos.x = clamp(this.beamPos.x + (keyMoveX / mag) * kbSpeed, 0, LOGICAL_W);
        this.beamPos.y = clamp(this.beamPos.y + (keyMoveY / mag) * kbSpeed, 0, LOGICAL_H);
        this.cursorPos = { x: this.beamPos.x, y: this.beamPos.y };
      } else if (this.beamLocked) {
        // Reconnect check
        if (this.pointerInside && hypot(this.cursorPos.x - this.beamPos.x, this.cursorPos.y - this.beamPos.y) <= RECONNECT_RADIUS) {
          this.beamLocked = false;
          this.setStatus("BEAM RECONNECTED — CONTINUE TRACE", false);
        } else {
          this.heat = Math.max(0, this.heat - 26 * dt);
          this.audio.updateProximityHum(false, 0, false);
          this.updateHud();
          return;
        }
      } else if (this.pointerInside) {
        // Pointer tracking with Anti-Cheat Continuity Guard + Cryo Slew Smoothing
        const dx = this.cursorPos.x - this.beamPos.x;
        const dy = this.cursorPos.y - this.beamPos.y;
        const dist = hypot(dx, dy);

        if (dist > MAX_LEAP_PX && !cryoActive) {
          this.beamLocked = true;
          this.setStatus("TELEPORT BLOCKED — RECONNECT CURSOR TO BEAM HEAD", true);
          this.audio.updateProximityHum(false, 0, false);
          this.updateHud();
          return;
        }

        const followRate = cryoActive ? clamp(dt * 9.5, 0.08, 0.45) : clamp(dt * 26, 0.25, 1.0);
        const stepX = dx * followRate;
        const stepY = dy * followRate;
        const movedDist = hypot(stepX, stepY);

        this.beamPos.x = clamp(this.beamPos.x + stepX, 0, LOGICAL_W);
        this.beamPos.y = clamp(this.beamPos.y + stepY, 0, LOGICAL_H);

        // Thermal build-up when actively sweeping
        if (movedDist > 0.35) {
          const heatGain = cryoActive ? 4.5 : 15.5;
          this.heat = Math.min(100, this.heat + heatGain * dt);
          if (cryoActive) {
            this.heat = Math.max(0, this.heat - 7 * dt);
          }
        } else {
          this.heat = Math.max(0, this.heat - (cryoActive ? 28 : 16) * dt);
        }
      }

      if (this.heat >= 100) {
        this.overheatLockout = 1.6;
        this.shield = Math.max(0, this.shield - 18);
        this.sectorHadBreach = true;
        this.audio.playBreach();
        this.emitSparks(this.beamPos.x, this.beamPos.y, 16, "#ff3366");
        this.setStatus("THERMAL OVERHEAT — FORCED EMITTER COOLING!", true);
        if (this.shield <= 0) {
          this.triggerGameOver("THERMAL MELTDOWN", "Emitter core exceeded critical thermal limits.");
          return;
        }
      }

      // Append trail point
      const lastTrail = this.trail[this.trail.length - 1];
      if (!lastTrail || hypot(this.beamPos.x - lastTrail.x, this.beamPos.y - lastTrail.y) >= 4) {
        this.trail.push({ x: this.beamPos.x, y: this.beamPos.y });
        if (this.trail.length > 350) this.trail.shift();
      }

      // Distance-field corridor check
      const ev = evaluateCorridor(this.beamPos.x, this.beamPos.y, this.sector.points, this.sector.halfWidth, this.sector.apertures);
      this.currentEval = ev;
      this.totalSamples++;
      if (ev.isCenterline) this.centerSamples++;

      // Dynamic Combo Multiplier
      if (ev.isCenterline) {
        this.comboMult = clamp(this.comboMult + 0.45 * dt, 1.0, 3.0);
      } else if (ev.isGrazing) {
        this.comboMult = Math.max(1.0, this.comboMult - 1.2 * dt);
      }

      // Continuous Proximity Hum
      this.audio.updateProximityHum(true, ev.ratio, cryoActive);

      // Grazing sparks
      if (ev.isGrazing) {
        this.shield = Math.max(0, this.shield - 8 * dt);
        if (this.grazeSfxCooldown <= 0) {
          this.audio.playGrazeSpark();
          this.emitSparks(this.beamPos.x, this.beamPos.y, 4, "#fbbf24");
          this.grazeSfxCooldown = 0.16;
        }
        this.setStatus("PROXIMITY WARNING — NEAR COPPER BARRIER!", true);
      } else if (!this.beamLocked) {
        this.setStatus(
          ev.isCenterline
            ? `CENTERLINE LOCK (${this.comboMult.toFixed(1)}x MULTIPLIER)`
            : "ETCHING WAFER TRACE...",
          false
        );
      }

      // Check Wall Breach or Dynamic Hazards
      let hitHazard = ev.isBreached;
      let hazardReason = "Laser beam breached energized copper trace wall.";

      const hazards = this.getHazardPositions();

      if (!hitHazard) {
        for (const sh of hazards.shutters) {
          if (isShutterBlocked(this.beamPos.x, this.beamPos.y, sh, this.sector.halfWidth)) {
            hitHazard = true;
            hazardReason = "Beam severed by active Plasma Shutter Gate.";
            break;
          }
        }
      }

      if (!hitHazard) {
        for (const m of hazards.mirrors) {
          if (hypot(this.beamPos.x - m.x, this.beamPos.y - m.y) <= m.radius + 5) {
            hitHazard = true;
            hazardReason = "Collided with oscillating harmonic copper baffle.";
            break;
          }
        }
      }

      if (!hitHazard) {
        for (const ap of hazards.apertures) {
          const d = hypot(this.beamPos.x - ap.cx, this.beamPos.y - ap.cy);
          if (Math.abs(d - ap.ringRadius) <= ap.thickness + 3) {
            const beamAng = normAngle(Math.atan2(this.beamPos.y - ap.cy, this.beamPos.x - ap.cx));
            const diff1 = angleDiff(beamAng, ap.gapAngle);
            const diff2 = angleDiff(beamAng, ap.gapAngle + Math.PI);
            if (diff1 > ap.gapHalfArc && diff2 > ap.gapHalfArc) {
              hitHazard = true;
              hazardReason = "Intercepted by rotating Silicon Aperture Ring.";
              break;
            }
          }
        }
      }

      if (hitHazard && this.breachCooldown <= 0) {
        this.handleBreach(ev, hazardReason);
        return;
      }

      // Check Target Termination Node Arrival
      const endPt = this.sector.points[this.sector.points.length - 1];
      if (hypot(this.beamPos.x - endPt.x, this.beamPos.y - endPt.y) <= 18) {
        this.completeSector();
        return;
      }

      this.updateHud();
    }

    handleBreach(ev, reason) {
      this.breachCooldown = 0.65;
      this.shield = Math.max(0, this.shield - 34);
      this.comboMult = 1.0;
      this.sectorHadBreach = true;
      this.audio.playBreach();
      this.emitSparks(this.beamPos.x, this.beamPos.y, 18, "#ff3366");

      if (this.shield <= 0) {
        this.triggerGameOver("BARRIER BREACH", reason);
        return;
      }

      // Push emitter safely back to nearest corridor centerline and pause until cursor reconnects
      this.beamPos = { x: ev.cx, y: ev.cy };
      this.beamLocked = true;
      this.setStatus("SHIELD IMPACT (-34%) — RECONNECT CURSOR TO BEAM HEAD", true);
      this.updateHud();
    }

    completeSector() {
      this.mode = "SECTOR_CLEAR";
      this.beamActive = false;
      this.audio.updateProximityHum(false, 0, false);
      this.audio.playSectorClear();
      this.sectorsCleared++;

      const accPct = this.totalSamples > 0 ? Math.round((this.centerSamples / this.totalSamples) * 100) : 100;
      this.sectorAccuracySum += accPct;
      this.sectorAccuracyCount++;

      if (!this.sectorHadBreach) {
        this.cleanSectorStreak++;
      } else {
        this.cleanSectorStreak = 0;
      }

      const speedBonus = Math.max(80, Math.round(650 - this.sectorTimer * 28));
      const accBonus = Math.round(accPct * 6);
      const shieldBonus = Math.round(this.shield * 3);
      const streakMult = 1 + this.cleanSectorStreak * 0.25;
      const sectorTotal = Math.round((speedBonus + accBonus + shieldBonus) * streakMult);
      this.score += sectorTotal;

      // Small shield repair between sectors
      this.shield = Math.min(100, this.shield + 15);
      this.persistHighScore();
      this.postScoreTelemetry();

      // Campaign completion after Sector 6 switches seamlessly to Endless Bonus Prompt
      if (this.gameType === "CAMPAIGN" && this.sectorIndex === CAMPAIGN_SECTORS.length - 1) {
        const nextBtn = document.getElementById("btn-next-sector");
        if (nextBtn) nextBtn.textContent = "ENTER ENDLESS SILICON";
      } else {
        const nextBtn = document.getElementById("btn-next-sector");
        if (nextBtn) nextBtn.textContent = "NEXT WAFER SECTOR";
      }

      if (this.ui.clearTime) this.ui.clearTime.textContent = `${this.sectorTimer.toFixed(1)}s`;
      if (this.ui.clearAcc) this.ui.clearAcc.textContent = `${accPct}%`;
      if (this.ui.clearBonus) this.ui.clearBonus.textContent = `+${sectorTotal}`;
      if (this.ui.clearTotal) this.ui.clearTotal.textContent = `${this.score}`;

      this.updateHud();
      this.ui.sectorOverlay.classList.remove("hidden");
    }

    triggerGameOver(badgeText, reason) {
      this.mode = "GAME_OVER";
      this.beamActive = false;
      this.audio.updateProximityHum(false, 0, false);
      this.persistHighScore();
      this.postGameOverTelemetry();

      const avgAcc = this.sectorAccuracyCount > 0
        ? Math.round(this.sectorAccuracySum / this.sectorAccuracyCount)
        : (this.totalSamples > 0 ? Math.round((this.centerSamples / this.totalSamples) * 100) : 0);

      if (this.ui.overBadge) this.ui.overBadge.textContent = badgeText;
      if (this.ui.overReason) this.ui.overReason.textContent = reason;
      if (this.ui.overScore) this.ui.overScore.textContent = `${this.score}`;
      if (this.ui.overBest) this.ui.overBest.textContent = `${this.bestScore}`;
      if (this.ui.overSectors) this.ui.overSectors.textContent = `${this.sectorsCleared}`;
      if (this.ui.overAcc) this.ui.overAcc.textContent = `${avgAcc}%`;

      this.updateHud();
      this.ui.overOverlay.classList.remove("hidden");
    }

    persistHighScore() {
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        Storage.setItem(STORAGE_KEY_BEST, String(this.bestScore));
        this.updateBestUI();
      }
      const prev = Storage.getItem(STORAGE_KEY_STATS, "{}");
      try {
        const parsed = JSON.parse(prev);
        parsed.lastScore = this.score;
        parsed.bestSectors = Math.max(parsed.bestSectors || 0, this.sectorsCleared);
        Storage.setItem(STORAGE_KEY_STATS, JSON.stringify(parsed));
      } catch (_) {}
    }

    postScoreTelemetry() {
      try {
        if (window.ArcadeVerse && typeof window.ArcadeVerse.postScore === "function") {
          window.ArcadeVerse.postScore(this.score);
        }
      } catch (_) {}
    }

    postGameOverTelemetry() {
      try {
        if (window.ArcadeVerse && typeof window.ArcadeVerse.postGameOver === "function") {
          window.ArcadeVerse.postGameOver({ score: this.score, sectorsCleared: this.sectorsCleared });
        }
      } catch (_) {}
    }

    updateBestUI() {
      if (this.ui.startBest) this.ui.startBest.textContent = `${this.bestScore}`;
    }

    updateHud() {
      if (this.ui.sector) {
        if (this.gameType === "CAMPAIGN" && this.sectorIndex < CAMPAIGN_SECTORS.length) {
          this.ui.sector.textContent = `${String(this.sectorIndex + 1).padStart(2, "0")} / 06`;
        } else {
          this.ui.sector.textContent = `E-${String(this.sectorIndex + 1).padStart(2, "0")}`;
        }
      }
      if (this.ui.score) this.ui.score.textContent = `${this.score}`;
      if (this.ui.accuracy) {
        const acc = this.totalSamples > 0 ? Math.round((this.centerSamples / this.totalSamples) * 100) : 100;
        this.ui.accuracy.textContent = `${acc}%`;
      }
      if (this.ui.heatBar) {
        this.ui.heatBar.style.width = `${Math.round(clamp(this.heat, 0, 100))}%`;
      }
      if (this.ui.shieldBar) {
        this.ui.shieldBar.style.width = `${Math.round(clamp(this.shield, 0, 100))}%`;
      }
    }

    // ========================================================
    // 6. HIGH-DPI CANVAS RENDERER
    // ========================================================
    render() {
      const ctx = this.ctx;
      if (!ctx) return;

      // 1. Silicon Wafer Substrate & PCB Grid
      ctx.fillStyle = "#060913";
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      ctx.strokeStyle = "rgba(0, 240, 255, 0.045)";
      ctx.lineWidth = 1;
      for (let x = 0; x <= LOGICAL_W; x += 30) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, LOGICAL_H);
        ctx.stroke();
      }
      for (let y = 0; y <= LOGICAL_H; y += 30) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(LOGICAL_W, y);
        ctx.stroke();
      }

      // Sector Title Watermark
      ctx.fillStyle = "rgba(148, 163, 184, 0.28)";
      ctx.font = "700 12px ui-monospace, monospace";
      ctx.textAlign = "left";
      ctx.fillText(`TRACE // ${this.sector.name} | TOLERANCE: +/-${this.sector.halfWidth}um`, 22, 28);

      const pts = this.sector.points;
      const hw = this.sector.halfWidth;

      // 2. Energized Outer Copper Walls (+ circular aperture junction hubs)
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      ctx.strokeStyle = "rgba(255, 51, 102, 0.55)";
      ctx.lineWidth = hw * 2 + 8;
      ctx.beginPath();
      pts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
      ctx.stroke();

      for (const ap of this.sector.apertures) {
        ctx.beginPath();
        ctx.arc(ap.cx, ap.cy, ap.ringRadius + 14, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255, 51, 102, 0.55)";
        ctx.fill();
      }

      // 3. Carved Corridor Interior Channel
      ctx.strokeStyle = "#0b1224";
      ctx.lineWidth = hw * 2;
      ctx.beginPath();
      pts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
      ctx.stroke();

      for (const ap of this.sector.apertures) {
        ctx.beginPath();
        ctx.arc(ap.cx, ap.cy, ap.ringRadius + 10, 0, Math.PI * 2);
        ctx.fillStyle = "#0b1224";
        ctx.fill();
      }

      // 4. Centerline Perfection Spine Guide
      ctx.save();
      ctx.setLineDash([6, 8]);
      ctx.strokeStyle = "rgba(0, 240, 255, 0.25)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      pts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
      ctx.stroke();
      ctx.restore();

      // 5. Etched Laser Trail
      if (this.trail.length > 1) {
        ctx.strokeStyle = "rgba(0, 240, 255, 0.72)";
        ctx.lineWidth = 3.5;
        ctx.shadowColor = "#00f0ff";
        ctx.shadowBlur = 10;
        ctx.beginPath();
        this.trail.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
        ctx.stroke();
        ctx.shadowBlur = 0;
      }

      // 6. Start Pad & Termination Node
      const startPt = pts[0];
      const endPt = pts[pts.length - 1];

      // Start Pad
      ctx.beginPath();
      ctx.arc(startPt.x, startPt.y, 17, 0, Math.PI * 2);
      ctx.fillStyle = this.beamActive ? "rgba(0, 240, 255, 0.25)" : "rgba(0, 240, 255, 0.18)";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#00f0ff";
      ctx.stroke();
      ctx.fillStyle = "#00f0ff";
      ctx.font = "700 9px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.fillText("IN", startPt.x, startPt.y + 3);

      // End Termination Node
      const pulse = 1 + Math.sin(this.hazardClock * 5) * 0.14;
      ctx.beginPath();
      ctx.arc(endPt.x, endPt.y, 18 * pulse, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(16, 185, 129, 0.2)";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#10b981";
      ctx.stroke();
      ctx.fillStyle = "#10b981";
      ctx.fillText("OUT", endPt.x, endPt.y + 3);

      // 7. Dynamic Hazards
      const hazards = this.getHazardPositions();

      // Plasma Shutters
      for (const sh of hazards.shutters) {
        ctx.save();
        ctx.translate(sh.x, sh.y);
        ctx.rotate(sh.ang);
        ctx.lineWidth = sh.isClosed ? 8 : 3;
        ctx.strokeStyle = sh.isClosed ? "#ff3366" : (sh.isWarn ? "#fbbf24" : "rgba(16, 185, 129, 0.5)");
        ctx.beginPath();
        ctx.moveTo(0, -hw);
        ctx.lineTo(0, hw);
        ctx.stroke();
        ctx.restore();
      }

      // Oscillating Mirrors
      for (const m of hazards.mirrors) {
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
        ctx.fillStyle = "#ff3366";
        ctx.shadowColor = "#ff3366";
        ctx.shadowBlur = 10;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "#ffe4e6";
        ctx.stroke();
      }

      // Rotating Aperture Rings
      for (const ap of hazards.apertures) {
        ctx.save();
        ctx.lineWidth = ap.thickness;
        ctx.strokeStyle = "#ff3366";
        // Draw two solid blocking arcs between the two opposite doorways
        const startA1 = ap.gapAngle + ap.gapHalfArc;
        const endA1 = ap.gapAngle + Math.PI - ap.gapHalfArc;
        const startA2 = ap.gapAngle + Math.PI + ap.gapHalfArc;
        const endA2 = ap.gapAngle + Math.PI * 2 - ap.gapHalfArc;
        ctx.beginPath();
        ctx.arc(ap.cx, ap.cy, ap.ringRadius, startA1, endA1);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(ap.cx, ap.cy, ap.ringRadius, startA2, endA2);
        ctx.stroke();
        ctx.restore();
      }

      // 8. Spark Particles
      for (const s of this.sparks) {
        ctx.globalAlpha = clamp(s.life / s.maxLife, 0, 1);
        ctx.fillStyle = s.color;
        ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
      }
      ctx.globalAlpha = 1;

      // 9. Anti-Cheat Tether When Locked
      if (this.beamActive && this.beamLocked) {
        ctx.save();
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = "#fbbf24";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(this.beamPos.x, this.beamPos.y);
        ctx.lineTo(this.cursorPos.x, this.cursorPos.y);
        ctx.stroke();
        ctx.restore();

        // Draw cursor guide ring
        ctx.beginPath();
        ctx.arc(this.beamPos.x, this.beamPos.y, RECONNECT_RADIUS, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(251, 191, 36, 0.7)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // 10. Touch 28px Offset Fingertip Indicator
      if (this.isTouchInput && this.isPointerDown) {
        const fingerY = clamp(this.cursorPos.y + TOUCH_OFFSET_Y, 0, LOGICAL_H);
        ctx.strokeStyle = "rgba(0, 240, 255, 0.35)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(this.cursorPos.x, fingerY);
        ctx.lineTo(this.cursorPos.x, this.cursorPos.y);
        ctx.stroke();
      }

      // 11. Optical Magnification Lens & Nozzle Reticle at Beam Head
      const bx = this.beamPos.x;
      const by = this.beamPos.y;
      const ev = this.currentEval || { clearancePx: hw, ratio: 0 };
      const ringColor = this.beamLocked ? "#fbbf24" : (ev.isGrazing ? "#ff3366" : "#00f0ff");

      // Lens outer ring
      ctx.beginPath();
      ctx.arc(bx, by, 18, 0, Math.PI * 2);
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Thermal arc indicator around reticle
      if (this.heat > 2) {
        ctx.beginPath();
        ctx.arc(bx, by, 22, -Math.PI / 2, -Math.PI / 2 + (this.heat / 100) * Math.PI * 2);
        ctx.strokeStyle = this.heat > 75 ? "#ff3366" : "#fbbf24";
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }

      // Laser emitter core dot
      ctx.beginPath();
      ctx.arc(bx, by, this.beamActive ? 4.5 : 3.5, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = ringColor;
      ctx.shadowBlur = this.beamActive ? 14 : 6;
      ctx.fill();
      ctx.shadowBlur = 0;

      // Live Diegetic Clearance Readout
      if (this.beamActive) {
        const umClearance = (ev.clearancePx * 0.015).toFixed(2);
        ctx.fillStyle = ringColor;
        ctx.font = "700 10px ui-monospace, monospace";
        ctx.textAlign = "left";
        ctx.fillText(`+/-${umClearance}mm`, bx + 24, by - 10);
      }
    }

    startLoop() {
      this.stopLoop();
      this.lastTime = performance.now();
      const tick = (now) => {
        const dt = Math.min((now - this.lastTime) / 1000, 0.05);
        this.lastTime = now;

        if (this.mode === "PLAYING") {
          this.update(dt);
        } else {
          // Gently animate pulse on menus without advancing gameplay hazards
          this.hazardClock += dt * 0.4;
        }
        this.render();
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }

    stopLoop() {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }
  }

  // Export pure geometry helpers for automated tests + boot on DOMContentLoaded
  const exported = {
    pointToSegmentDistance,
    evaluateCorridor,
    isShutterBlocked,
    generateProceduralSector,
    normAngle,
    angleDiff,
    CAMPAIGN_SECTORS,
    MicroSculptorGame
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }

  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", () => {
      root.MicroSculptorInstance = new MicroSculptorGame();
    });
  }
})(typeof window !== "undefined" ? window : globalThis);
