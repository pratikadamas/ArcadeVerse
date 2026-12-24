/**
 * Hexa Alchemist - Turn-Based Directional Elemental Transmutation Hex Strategy
 * Axial (q, r, s) Hex Engine, Elemental Cascades, Puzzle Campaign & Heuristic AI
 * ArcadeVerse - Pure Vanilla JavaScript (Zero external libraries)
 */

(function (global) {
  'use strict';

  // --- AUDIO SYNTHESIZER ---
  class AlchemistAudio {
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

    playPlace() {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(380, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(520, this.ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.09, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.1);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.1);
    }

    playTransmute() {
      if (!this.ctx) return;
      const chords = [523.25, 659.25, 783.99, 1046.50];
      chords.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime + idx * 0.06);
        gain.gain.setValueAtTime(0.08, this.ctx.currentTime + idx * 0.06);
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + idx * 0.06 + 0.25);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(this.ctx.currentTime + idx * 0.06);
        osc.stop(this.ctx.currentTime + idx * 0.06 + 0.25);
      });
    }
  }

  // --- AXIAL / CUBE HEX MATH ---
  // Hex orientation: Pointy-topped
  const HexDirections = [
    { q: 1, r: -1, s: 0, name: 'NE' },
    { q: 1, r: 0,  s: -1, name: 'E'  },
    { q: 0, r: 1,  s: -1, name: 'SE' },
    { q: -1, r: 1, s: 0, name: 'SW' },
    { q: -1, r: 0, s: 1, name: 'W'  },
    { q: 0, r: -1, s: 1, name: 'NW' }
  ];

  class HexCoord {
    constructor(q, r) {
      this.q = q;
      this.r = r;
      this.s = -q - r;
    }

    static key(q, r) {
      return `${q},${r}`;
    }

    static pixelToHex(x, y, radius = 32, originX = 400, originY = 270) {
      const px = x - originX;
      const py = y - originY;
      const q = ((Math.sqrt(3) / 3) * px - (1 / 3) * py) / radius;
      const r = ((2 / 3) * py) / radius;
      return HexCoord.round(q, r);
    }

    static hexToPixel(q, r, radius = 32, originX = 400, originY = 270) {
      const x = radius * (Math.sqrt(3) * q + (Math.sqrt(3) / 2) * r) + originX;
      const y = radius * ((3 / 2) * r) + originY;
      return { x, y };
    }

    static round(fracQ, fracR) {
      const fracS = -fracQ - fracR;
      let q = Math.round(fracQ) || 0;
      let r = Math.round(fracR) || 0;
      let s = Math.round(fracS) || 0;

      const qDiff = Math.abs(q - fracQ);
      const rDiff = Math.abs(r - fracR);
      const sDiff = Math.abs(s - fracS);

      if (qDiff > rDiff && qDiff > sDiff) {
        q = (-r - s) || 0;
      } else if (rDiff > sDiff) {
        r = (-q - s) || 0;
      } else {
        s = (-q - r) || 0;
      }
      return new HexCoord(q, r);
    }

    static neighbor(q, r, dirIndex) {
      const dir = HexDirections[(dirIndex % 6 + 6) % 6];
      return new HexCoord(q + dir.q, r + dir.r);
    }
  }

  // --- ELEMENTAL SYSTEM ---
  const Element = {
    EMPTY: 'EMPTY',
    BLIGHT: 'BLIGHT',
    PURIFIED: 'PURIFIED',
    FIRE: 'FIRE',
    WATER: 'WATER',
    EARTH: 'EARTH',
    AETHER: 'AETHER'
  };

  // Elemental Reaction Table (cascading fusion)
  const Reactions = {
    fuse(elemA, elemB) {
      if ((elemA === Element.FIRE && elemB === Element.WATER) || (elemA === Element.WATER && elemB === Element.FIRE)) {
        return Element.PURIFIED; // Steam Vent purifies!
      }
      if ((elemA === Element.EARTH && elemB === Element.FIRE) || (elemA === Element.FIRE && elemB === Element.EARTH)) {
        return Element.PURIFIED; // Magma purifies!
      }
      if ((elemA === Element.AETHER && elemB !== Element.EMPTY) || (elemB === Element.AETHER && elemA !== Element.EMPTY)) {
        return Element.PURIFIED; // Aether Crystal Surge purifies!
      }
      return null;
    }
  };

  // --- 10 PROGRESSIVE CAMPAIGN PUZZLE BOARDS ---
  const CAMPAIGN = [
    {
      id: 1,
      name: 'Stage 1: Steam Purification',
      radius: 2, maxTurns: 4,
      blightHexes: [{ q: 0, r: 0 }, { q: 1, r: -1 }],
      conduitsAvailable: [Element.FIRE, Element.WATER]
    },
    {
      id: 2,
      name: 'Stage 2: Magma Forge',
      radius: 2, maxTurns: 5,
      blightHexes: [{ q: -1, r: 0 }, { q: 0, r: 0 }, { q: 1, r: 0 }],
      conduitsAvailable: [Element.EARTH, Element.FIRE]
    },
    {
      id: 3,
      name: 'Stage 3: Aether Surge',
      radius: 2, maxTurns: 6,
      blightHexes: [{ q: 0, r: -1 }, { q: 0, r: 1 }, { q: 1, r: -1 }],
      conduitsAvailable: [Element.WATER, Element.AETHER]
    },
    {
      id: 4,
      name: 'Stage 4: Cross Conduits',
      radius: 3, maxTurns: 7,
      blightHexes: [{ q: 0, r: 0 }, { q: -1, r: 1 }, { q: 1, r: -1 }, { q: 0, r: 2 }],
      conduitsAvailable: [Element.FIRE, Element.WATER, Element.EARTH]
    },
    {
      id: 5,
      name: 'Stage 5: Dual Catalysis',
      radius: 3, maxTurns: 8,
      blightHexes: [{ q: -1, r: -1 }, { q: 0, r: 0 }, { q: 1, r: 1 }, { q: 2, r: -1 }],
      conduitsAvailable: [Element.FIRE, Element.WATER, Element.AETHER]
    },
    {
      id: 6,
      name: 'Stage 6: Radial Bloom',
      radius: 3, maxTurns: 8,
      blightHexes: [{ q: 0, r: -2 }, { q: 1, r: -2 }, { q: -1, r: 1 }, { q: 0, r: 2 }],
      conduitsAvailable: [Element.EARTH, Element.FIRE, Element.WATER]
    },
    {
      id: 7,
      name: 'Stage 7: Blight Trench',
      radius: 3, maxTurns: 8,
      blightHexes: [{ q: -2, r: 1 }, { q: -1, r: 1 }, { q: 0, r: 1 }, { q: 1, r: 1 }],
      conduitsAvailable: [Element.FIRE, Element.WATER, Element.EARTH, Element.AETHER]
    },
    {
      id: 8,
      name: 'Stage 8: Concentric Blight',
      radius: 3, maxTurns: 9,
      blightHexes: [{ q: 0, r: 0 }, { q: 1, r: 0 }, { q: 0, r: 1 }, { q: -1, r: 1 }, { q: -1, r: 0 }],
      conduitsAvailable: [Element.FIRE, Element.WATER, Element.AETHER]
    },
    {
      id: 9,
      name: 'Stage 9: Hex Lattice',
      radius: 3, maxTurns: 9,
      blightHexes: [{ q: -1, r: -1 }, { q: 1, r: -1 }, { q: -1, r: 2 }, { q: 1, r: 1 }],
      conduitsAvailable: [Element.EARTH, Element.FIRE, Element.WATER, Element.AETHER]
    },
    {
      id: 10,
      name: 'Stage 10: The Grand Crucible',
      radius: 3, maxTurns: 10,
      blightHexes: [{ q: 0, r: 0 }, { q: -1, r: 0 }, { q: 1, r: 0 }, { q: 0, r: -1 }, { q: 0, r: 1 }, { q: 1, r: -1 }],
      conduitsAvailable: [Element.FIRE, Element.WATER, Element.EARTH, Element.AETHER]
    }
  ];

  // --- GAME ENGINE ---
  class HexaAlchemistGame {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas ? canvas.getContext('2d') : null;
      this.audio = new AlchemistAudio();

      this.currentStageIdx = 0;
      this.gameState = 'START'; // 'START', 'PLAYING', 'VICTORY', 'GAMEOVER'
      this.mode = 'CAMPAIGN'; // 'CAMPAIGN' | 'SKIRMISH'

      this.selectedElement = Element.FIRE;
      this.selectedDirection = 1; // 0 to 5 (Index into HexDirections)
      this.turnsUsed = 0;
      this.undoStack = [];

      this.board = new Map(); // key -> { q, r, element, direction, isBlight, isPurified }
      this.hexRadius = 34;
    }

    loadCampaignStage(idx) {
      this.currentStageIdx = idx % CAMPAIGN.length;
      const stage = CAMPAIGN[this.currentStageIdx];
      this.board.clear();
      this.turnsUsed = 0;
      this.undoStack = [];

      // Build grid within radius
      for (let q = -stage.radius; q <= stage.radius; q++) {
        const r1 = Math.max(-stage.radius, -q - stage.radius);
        const r2 = Math.min(stage.radius, -q + stage.radius);
        for (let r = r1; r <= r2; r++) {
          this.board.set(HexCoord.key(q, r), {
            q, r,
            element: Element.EMPTY,
            direction: -1,
            isBlight: false,
            isPurified: false
          });
        }
      }

      // Mark blight hexes
      for (const b of stage.blightHexes) {
        const cell = this.board.get(HexCoord.key(b.q, b.r));
        if (cell) {
          cell.isBlight = true;
          cell.element = Element.BLIGHT;
        }
      }

      this.gameState = 'PLAYING';
    }

    placeConduit(q, r) {
      if (this.gameState !== 'PLAYING') return false;
      const key = HexCoord.key(q, r);
      const cell = this.board.get(key);
      if (!cell || cell.isBlight) return false;

      // Save undo snapshot
      this.saveUndoState();

      cell.element = this.selectedElement;
      cell.direction = this.selectedDirection;
      this.turnsUsed++;
      this.audio.playPlace();

      // Propagate elemental beam
      this.propagateBeam(q, r, this.selectedElement, this.selectedDirection);

      this.checkVictoryCondition();
      return true;
    }

    propagateBeam(startQ, startR, elem, dirIndex) {
      let cur = HexCoord.neighbor(startQ, startR, dirIndex);
      let cell = this.board.get(HexCoord.key(cur.q, cur.r));

      while (cell) {
        if (cell.isBlight) {
          // Check reaction with existing or adjacent conduits
          cell.isBlight = false;
          cell.isPurified = true;
          cell.element = Element.PURIFIED;
          this.audio.playTransmute();
          break;
        }

        if (cell.element !== Element.EMPTY) {
          // Fusion reaction!
          const reactionResult = Reactions.fuse(elem, cell.element);
          if (reactionResult) {
            cell.element = reactionResult;
            cell.isPurified = true;
            this.audio.playTransmute();
            // Transmute adjacent blight
            for (let d = 0; d < 6; d++) {
              const adjCoord = HexCoord.neighbor(cell.q, cell.r, d);
              const adjCell = this.board.get(HexCoord.key(adjCoord.q, adjCoord.r));
              if (adjCell && adjCell.isBlight) {
                adjCell.isBlight = false;
                adjCell.isPurified = true;
                adjCell.element = Element.PURIFIED;
              }
            }
          }
          break;
        }

        cur = HexCoord.neighbor(cur.q, cur.r, dirIndex);
        cell = this.board.get(HexCoord.key(cur.q, cur.r));
      }
    }

    checkVictoryCondition() {
      const stage = CAMPAIGN[this.currentStageIdx];
      const remainingBlight = Array.from(this.board.values()).filter(c => c.isBlight).length;

      if (remainingBlight === 0) {
        this.gameState = 'VICTORY';
      } else if (this.turnsUsed >= stage.maxTurns) {
        this.gameState = 'GAMEOVER';
      }
    }

    saveUndoState() {
      const snap = {
        turnsUsed: this.turnsUsed,
        board: new Map()
      };
      for (const [k, v] of this.board) {
        snap.board.set(k, { ...v });
      }
      this.undoStack.push(snap);
    }

    undo() {
      if (this.undoStack.length === 0) return;
      const prev = this.undoStack.pop();
      this.turnsUsed = prev.turnsUsed;
      this.board = prev.board;
      this.gameState = 'PLAYING';
    }

    rotateConduit() {
      this.selectedDirection = (this.selectedDirection + 1) % 6;
    }

    render() {
      if (!this.ctx) return;
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#090714';
      ctx.fillRect(0, 0, w, h);

      // Render Hex Grid
      for (const cell of this.board.values()) {
        const { x, y } = HexCoord.hexToPixel(cell.q, cell.r, this.hexRadius, w / 2, h / 2);
        this.drawHex(x, y, this.hexRadius - 2, cell);
      }
    }

    drawHex(x, y, radius, cell) {
      const ctx = this.ctx;
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const angle = (Math.PI / 3) * i - (Math.PI / 6);
        const hx = x + radius * Math.cos(angle);
        const hy = y + radius * Math.sin(angle);
        if (i === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();

      // Cell Fill
      if (cell.isBlight) {
        ctx.fillStyle = '#4c0519';
        ctx.strokeStyle = '#e11d48';
      } else if (cell.isPurified) {
        ctx.fillStyle = '#1e1b4b';
        ctx.strokeStyle = '#a78bfa';
      } else if (cell.element !== Element.EMPTY) {
        ctx.fillStyle = '#2e1065';
        ctx.strokeStyle = '#8b5cf6';
      } else {
        ctx.fillStyle = '#110e1b';
        ctx.strokeStyle = '#3b0764';
      }

      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();

      // Conduit Direction Arrow
      if (cell.direction !== -1) {
        const dir = HexDirections[cell.direction];
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + dir.q * 16, y + dir.r * 16);
        ctx.stroke();
      }

      // Element Label
      if (cell.element !== Element.EMPTY) {
        ctx.fillStyle = '#f8fafc';
        ctx.font = '9px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(cell.element[0], x, y);
      }

      ctx.restore();
    }
  }

  // --- BROWSER DOM INITIALIZATION ---
  if (typeof window !== 'undefined') {
    window.addEventListener('DOMContentLoaded', () => {
      const canvas = document.getElementById('game-canvas');
      if (!canvas) return;

      const game = new HexaAlchemistGame(canvas);
      window.hexaAlchemistInstance = game;

      const overlay = document.getElementById('overlay-screen');
      const startBtn = document.getElementById('start-btn');
      const title = document.getElementById('overlay-title');
      const msg = document.getElementById('overlay-msg');

      const stageVal = document.getElementById('stage-val');
      const turnsVal = document.getElementById('turns-val');
      const purifiedVal = document.getElementById('purified-val');

      const undoBtn = document.getElementById('btn-undo');
      const resetBtn = document.getElementById('btn-reset');
      const rotateBtn = document.getElementById('btn-rotate');

      startBtn.addEventListener('click', () => {
        game.audio.init();
        if (game.gameState === 'VICTORY') {
          game.loadCampaignStage(game.currentStageIdx + 1);
        } else {
          game.loadCampaignStage(game.currentStageIdx);
        }
        overlay.classList.add('hidden');
      });

      if (undoBtn) undoBtn.addEventListener('click', () => { game.undo(); updateHud(); game.render(); });
      if (resetBtn) resetBtn.addEventListener('click', () => { game.loadCampaignStage(game.currentStageIdx); updateHud(); game.render(); });
      if (rotateBtn) rotateBtn.addEventListener('click', () => { game.rotateConduit(); });

      // Element selector pills
      const elemBtns = document.querySelectorAll('.elem-btn');
      elemBtns.forEach(btn => {
        btn.addEventListener('click', () => {
          elemBtns.forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          game.selectedElement = btn.dataset.elem;
        });
      });

      // Canvas Hex click
      canvas.addEventListener('click', (e) => {
        const rect = canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;

        const hex = HexCoord.pixelToHex(mx, my, game.hexRadius, canvas.width / 2, canvas.height / 2);
        game.placeConduit(hex.q, hex.r);
        updateHud();
        game.render();
      });

      // Keyboard
      window.addEventListener('keydown', (e) => {
        if (e.code === 'KeyR') { game.rotateConduit(); }
        if (e.code === 'KeyZ') { game.undo(); updateHud(); game.render(); }
        if (e.code === 'Digit1') { game.selectedElement = Element.FIRE; }
        if (e.code === 'Digit2') { game.selectedElement = Element.WATER; }
        if (e.code === 'Digit3') { game.selectedElement = Element.EARTH; }
        if (e.code === 'Digit4') { game.selectedElement = Element.AETHER; }
      });

      function updateHud() {
        const stage = CAMPAIGN[game.currentStageIdx];
        const totalBlight = stage.blightHexes.length;
        const remainingBlight = Array.from(game.board.values()).filter(c => c.isBlight).length;
        const pct = Math.round(((totalBlight - remainingBlight) / totalBlight) * 100);

        if (stageVal) stageVal.textContent = `${game.currentStageIdx + 1} / ${CAMPAIGN.length}`;
        if (turnsVal) turnsVal.textContent = `${game.turnsUsed} / ${stage.maxTurns}`;
        if (purifiedVal) purifiedVal.textContent = `${pct}%`;

        if (game.gameState === 'VICTORY') {
          title.textContent = 'TRANSMUTATION COMPLETE';
          msg.textContent = `All corruption purged in ${game.turnsUsed} turns!`;
          startBtn.textContent = 'NEXT STAGE';
          overlay.classList.remove('hidden');
        } else if (game.gameState === 'GAMEOVER') {
          title.textContent = 'ALCHEMICAL FAILURE';
          msg.textContent = 'Turn limit reached before purifying the crucible.';
          startBtn.textContent = 'RETRY STAGE';
          overlay.classList.remove('hidden');
        }
      }

      game.loadCampaignStage(0);
      updateHud();
      game.render();
    });
  }

  const API = {
    HexDirections,
    HexCoord,
    Element,
    Reactions,
    CAMPAIGN,
    HexaAlchemistGame
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof window !== 'undefined') {
    window.HexaAlchemist = API;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);


/* Centralized AudioContext Registry & ARCADEVERSE_TEARDOWN Cleanup (#4717: Hexa Alchemist) */
(function initAudioLifecycle_4717() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const STORAGE_KEY = "av_muted_4717";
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

  function registerContext(ctx) {
    if (ctx) contexts.add(ctx);
    return ctx;
  }

  function trackTimer(timerId) {
    if (timerId != null) timers.add(timerId);
    return timerId;
  }

  function clearAllTimers() {
    timers.forEach(function (id) {
      try { clearTimeout(id); } catch (_) {}
      try { clearInterval(id); } catch (_) {}
    });
    timers.clear();
  }

  function suspendAll() {
    contexts.forEach(function (ctx) {
      if (ctx && ctx.state === "running" && typeof ctx.suspend === "function") {
        try { ctx.suspend(); } catch (_) {}
      }
    });
  }

  function resumeAll() {
    if (muted || tornDown) return;
    contexts.forEach(function (ctx) {
      if (ctx && ctx.state === "suspended" && typeof ctx.resume === "function") {
        try { ctx.resume(); } catch (_) {}
      }
    });
  }

  function closeAll() {
    clearAllTimers();
    contexts.forEach(function (ctx) {
      if (ctx && ctx.state !== "closed" && typeof ctx.close === "function") {
        try { ctx.close(); } catch (_) {}
      }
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
    if (muted) suspendAll();
    else resumeAll();
    syncMuteUi();
  }

  function buildMuteControl() {
    if (document.getElementById("av-mute-btn-4717")) return;
    muteBtn = document.createElement("button");
    muteBtn.id = "av-mute-btn-4717";
    muteBtn.type = "button";
    muteBtn.setAttribute("aria-label", "Toggle audio mute for Hexa Alchemist");
    muteBtn.style.cssText = "position:fixed;bottom:calc(env(safe-area-inset-bottom,0px)+0.6rem);left:calc(env(safe-area-inset-left,0px)+0.6rem);padding:0.3rem 0.65rem;border-radius:999px;border:1px solid rgba(148,163,184,0.35);background:rgba(15,23,42,0.82);color:#f8fafc;font:600 0.75rem system-ui,-apple-system,sans-serif;cursor:pointer;z-index:940;";
    muteBtn.addEventListener("click", toggleMute);
    document.body.appendChild(muteBtn);
    syncMuteUi();
  }

  function onUnlockGesture() { resumeAll(); }
  function onVisibility() { if (document.hidden) suspendAll(); else resumeAll(); }
  function onMessage(event) {
    if (event && event.data && event.data.type === "ARCADEVERSE_TEARDOWN") teardown();
  }

  function teardown() {
    if (tornDown) return;
    tornDown = true;
    closeAll();
    document.removeEventListener("pointerdown", onUnlockGesture);
    document.removeEventListener("keydown", onUnlockGesture);
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("pagehide", teardown);
    window.removeEventListener("message", onMessage);
    if (muteBtn && muteBtn.parentNode) muteBtn.parentNode.removeChild(muteBtn);
  }

  function init() {
    if (tornDown) return;
    buildMuteControl();
    document.addEventListener("pointerdown", onUnlockGesture, { passive: true });
    document.addEventListener("keydown", onUnlockGesture, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", teardown, { once: true });
    window.addEventListener("message", onMessage);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }

  window.__avAudioLifecycle_4717 = {
    createSafeContext,
    registerContext,
    trackTimer,
    suspendAll,
    resumeAll,
    closeAll,
    toggleMute,
    teardown,
  };
})();
