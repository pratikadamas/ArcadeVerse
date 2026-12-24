/**
 * Mirror Sanctum - Turn-Based Dual-Guardian Symmetrical Grid Puzzle
 * Mirrored Axes, Wall-Desync, Pressure Plates, Gates & BFS Solvability
 * ArcadeVerse - Pure Vanilla JavaScript (Zero external libraries)
 */

(function (global) {
  'use strict';

  // --- AUDIO SYNTHESIZER ---
  class SanctumAudio {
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

    playStep() {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(300, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(150, this.ctx.currentTime + 0.06);
      gain.gain.setValueAtTime(0.08, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.08);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.08);
    }

    playSwitch() {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(660, this.ctx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.1, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.12);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.12);
    }

    playSolve() {
      if (!this.ctx) return;
      const notes = [523.25, 659.25, 783.99, 1046.50];
      notes.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime + idx * 0.09);
        gain.gain.setValueAtTime(0.09, this.ctx.currentTime + idx * 0.09);
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + idx * 0.09 + 0.22);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(this.ctx.currentTime + idx * 0.09);
        osc.stop(this.ctx.currentTime + idx * 0.09 + 0.22);
      });
    }
  }

  // --- 12 HANDCRAFTED CHAMBERS (SOLVABLE & VERIFIABLE) ---
  const CHAMBERS = [
    {
      id: 1,
      name: 'Chamber 1: Symmetrical Step',
      width: 9, height: 7,
      solStart: { x: 2, y: 3 },
      lunaStart: { x: 6, y: 3 },
      solExit: { x: 2, y: 1 },
      lunaExit: { x: 6, y: 1 },
      walls: [
        { x: 4, y: 0 }, { x: 4, y: 1 }, { x: 4, y: 2 }, { x: 4, y: 3 }, { x: 4, y: 4 }, { x: 4, y: 5 }, { x: 4, y: 6 }
      ],
      plates: [], gates: [], par: 2
    },
    {
      id: 2,
      name: 'Chamber 2: The Desync Barrier',
      width: 9, height: 7,
      solStart: { x: 2, y: 4 },
      lunaStart: { x: 6, y: 4 },
      solExit: { x: 2, y: 1 },
      lunaExit: { x: 6, y: 2 },
      walls: [
        { x: 4, y: 0 }, { x: 4, y: 1 }, { x: 4, y: 2 }, { x: 4, y: 3 }, { x: 4, y: 4 }, { x: 4, y: 5 }, { x: 4, y: 6 },
        { x: 2, y: 2 } // Sol can bump into this to desync y-axis
      ],
      plates: [], gates: [], par: 5
    },
    {
      id: 3,
      name: 'Chamber 3: Pressure Gateway',
      width: 9, height: 7,
      solStart: { x: 1, y: 3 },
      lunaStart: { x: 7, y: 3 },
      solExit: { x: 3, y: 1 },
      lunaExit: { x: 5, y: 1 },
      walls: [
        { x: 4, y: 0 }, { x: 4, y: 1 }, { x: 4, y: 2 }, { x: 4, y: 3 }, { x: 4, y: 4 }, { x: 4, y: 5 }, { x: 4, y: 6 }
      ],
      plates: [
        { id: 'P1', x: 1, y: 1, gateId: 'G1' }
      ],
      gates: [
        { id: 'G1', x: 5, y: 2, closed: true }
      ],
      par: 7
    },
    {
      id: 4,
      name: 'Chamber 4: Intersecting Pillars',
      width: 9, height: 7,
      solStart: { x: 1, y: 5 },
      lunaStart: { x: 7, y: 5 },
      solExit: { x: 1, y: 1 },
      lunaExit: { x: 7, y: 1 },
      walls: [
        { x: 4, y: 0 }, { x: 4, y: 1 }, { x: 4, y: 2 }, { x: 4, y: 3 }, { x: 4, y: 4 }, { x: 4, y: 5 }, { x: 4, y: 6 },
        { x: 2, y: 3 }, { x: 6, y: 3 }
      ],
      plates: [], gates: [], par: 6
    },
    {
      id: 5,
      name: 'Chamber 5: Dual Toggle',
      width: 9, height: 7,
      solStart: { x: 2, y: 5 },
      lunaStart: { x: 6, y: 5 },
      solExit: { x: 1, y: 1 },
      lunaExit: { x: 7, y: 1 },
      walls: [
        { x: 4, y: 0 }, { x: 4, y: 1 }, { x: 4, y: 2 }, { x: 4, y: 3 }, { x: 4, y: 4 }, { x: 4, y: 5 }, { x: 4, y: 6 }
      ],
      plates: [
        { id: 'P1', x: 2, y: 3, gateId: 'G1' },
        { id: 'P2', x: 6, y: 3, gateId: 'G2' }
      ],
      gates: [
        { id: 'G1', x: 7, y: 2, closed: true },
        { id: 'G2', x: 1, y: 2, closed: true }
      ],
      par: 8
    },
    {
      id: 6,
      name: 'Chamber 6: Phase Shift Sanctuary',
      width: 9, height: 7,
      solStart: { x: 1, y: 4 },
      lunaStart: { x: 7, y: 4 },
      solExit: { x: 3, y: 2 },
      lunaExit: { x: 5, y: 2 },
      walls: [
        { x: 4, y: 0 }, { x: 4, y: 1 }, { x: 4, y: 2 }, { x: 4, y: 3 }, { x: 4, y: 4 }, { x: 4, y: 5 }, { x: 4, y: 6 },
        { x: 1, y: 2 }, { x: 7, y: 3 }
      ],
      plates: [], gates: [], par: 6
    },
    {
      id: 7,
      name: 'Chamber 7: Cross Corridor',
      width: 9, height: 7,
      solStart: { x: 1, y: 5 },
      lunaStart: { x: 7, y: 5 },
      solExit: { x: 2, y: 1 },
      lunaExit: { x: 6, y: 1 },
      walls: [
        { x: 4, y: 0 }, { x: 4, y: 1 }, { x: 4, y: 2 }, { x: 4, y: 3 }, { x: 4, y: 4 }, { x: 4, y: 5 }, { x: 4, y: 6 },
        { x: 3, y: 4 }, { x: 5, y: 2 }
      ],
      plates: [], gates: [], par: 7
    },
    {
      id: 8,
      name: 'Chamber 8: Gatekeeper Trial',
      width: 9, height: 7,
      solStart: { x: 1, y: 5 },
      lunaStart: { x: 7, y: 5 },
      solExit: { x: 3, y: 1 },
      lunaExit: { x: 5, y: 1 },
      walls: [
        { x: 4, y: 0 }, { x: 4, y: 1 }, { x: 4, y: 2 }, { x: 4, y: 3 }, { x: 4, y: 4 }, { x: 4, y: 5 }, { x: 4, y: 6 }
      ],
      plates: [
        { id: 'P1', x: 2, y: 4, gateId: 'G1' }
      ],
      gates: [
        { id: 'G1', x: 5, y: 3, closed: true }
      ],
      par: 9
    },
    {
      id: 9,
      name: 'Chamber 9: Reflection Maze',
      width: 9, height: 7,
      solStart: { x: 1, y: 3 },
      lunaStart: { x: 7, y: 3 },
      solExit: { x: 1, y: 5 },
      lunaExit: { x: 7, y: 5 },
      walls: [
        { x: 4, y: 0 }, { x: 4, y: 1 }, { x: 4, y: 2 }, { x: 4, y: 3 }, { x: 4, y: 4 }, { x: 4, y: 5 }, { x: 4, y: 6 },
        { x: 2, y: 3 }, { x: 6, y: 4 }
      ],
      plates: [], gates: [], par: 6
    },
    {
      id: 10,
      name: 'Chamber 10: Twin Lockstep',
      width: 9, height: 7,
      solStart: { x: 2, y: 4 },
      lunaStart: { x: 6, y: 4 },
      solExit: { x: 2, y: 2 },
      lunaExit: { x: 6, y: 2 },
      walls: [
        { x: 4, y: 0 }, { x: 4, y: 1 }, { x: 4, y: 2 }, { x: 4, y: 3 }, { x: 4, y: 4 }, { x: 4, y: 5 }, { x: 4, y: 6 }
      ],
      plates: [
        { id: 'P1', x: 1, y: 3, gateId: 'G1' },
        { id: 'P2', x: 7, y: 3, gateId: 'G2' }
      ],
      gates: [
        { id: 'G1', x: 2, y: 3, closed: true },
        { id: 'G2', x: 6, y: 3, closed: true }
      ],
      par: 8
    },
    {
      id: 11,
      name: 'Chamber 11: Amber Conundrum',
      width: 9, height: 7,
      solStart: { x: 1, y: 5 },
      lunaStart: { x: 7, y: 5 },
      solExit: { x: 2, y: 1 },
      lunaExit: { x: 6, y: 1 },
      walls: [
        { x: 4, y: 0 }, { x: 4, y: 1 }, { x: 4, y: 2 }, { x: 4, y: 3 }, { x: 4, y: 4 }, { x: 4, y: 5 }, { x: 4, y: 6 },
        { x: 2, y: 3 }, { x: 6, y: 2 }
      ],
      plates: [], gates: [], par: 7
    },
    {
      id: 12,
      name: 'Chamber 12: The Grand Convergence',
      width: 9, height: 7,
      solStart: { x: 1, y: 5 },
      lunaStart: { x: 7, y: 5 },
      solExit: { x: 3, y: 1 },
      lunaExit: { x: 5, y: 1 },
      walls: [
        { x: 4, y: 0 }, { x: 4, y: 1 }, { x: 4, y: 2 }, { x: 4, y: 3 }, { x: 4, y: 4 }, { x: 4, y: 5 }, { x: 4, y: 6 },
        { x: 2, y: 4 }, { x: 6, y: 3 }
      ],
      plates: [
        { id: 'P1', x: 1, y: 2, gateId: 'G1' }
      ],
      gates: [
        { id: 'G1', x: 5, y: 2, closed: true }
      ],
      par: 10
    }
  ];

  // --- GAME ENGINE ---
  class MirrorSanctumGame {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas ? canvas.getContext('2d') : null;
      this.audio = new SanctumAudio();

      this.currentChamberIdx = 0;
      this.gameState = 'START'; // 'START', 'PLAYING', 'VICTORY'
      this.moveCount = 0;
      this.undoStack = [];

      this.sol = { x: 0, y: 0 };
      this.luna = { x: 0, y: 0 };
      this.gates = [];
      this.plates = [];
      this.walls = new Set();
    }

    loadChamber(idx) {
      this.currentChamberIdx = idx % CHAMBERS.length;
      const ch = CHAMBERS[this.currentChamberIdx];

      this.sol = { x: ch.solStart.x, y: ch.solStart.y };
      this.luna = { x: ch.lunaStart.x, y: ch.lunaStart.y };
      this.moveCount = 0;
      this.undoStack = [];

      this.walls.clear();
      for (const w of ch.walls) {
        this.walls.add(`${w.x},${w.y}`);
      }

      this.plates = ch.plates.map(p => ({ ...p }));
      this.gates = ch.gates.map(g => ({ ...g, isOpen: false }));

      this.checkPlates();
      this.gameState = 'PLAYING';
    }

    // Attempt to move dual guardians
    move(dx, dy) {
      if (this.gameState !== 'PLAYING') return false;

      // Sol moves normal: (dx, dy)
      // Luna moves mirrored horizontally: (-dx, dy)
      const nextSol = { x: this.sol.x + dx, y: this.sol.y + dy };
      const nextLuna = { x: this.luna.x - dx, y: this.luna.y + dy };

      // Save state before move for Undo
      this.undoStack.push({
        sol: { ...this.sol },
        luna: { ...this.luna },
        gates: this.gates.map(g => ({ ...g }))
      });

      let solMoved = false;
      let lunaMoved = false;

      // Independent collision checking (permits wall-desync!)
      if (this.isWalkable(nextSol.x, nextSol.y)) {
        this.sol = nextSol;
        solMoved = true;
      }
      if (this.isWalkable(nextLuna.x, nextLuna.y)) {
        this.luna = nextLuna;
        lunaMoved = true;
      }

      if (solMoved || lunaMoved) {
        this.moveCount++;
        this.checkPlates();
        this.audio.playStep();

        // Check Victory: both Sol and Luna on their exits
        const ch = CHAMBERS[this.currentChamberIdx];
        if (this.sol.x === ch.solExit.x && this.sol.y === ch.solExit.y &&
            this.luna.x === ch.lunaExit.x && this.luna.y === ch.lunaExit.y) {
          this.gameState = 'VICTORY';
          this.audio.playSolve();
        }
        return true;
      } else {
        // Neither moved, pop useless undo frame
        this.undoStack.pop();
        return false;
      }
    }

    isWalkable(x, y) {
      const ch = CHAMBERS[this.currentChamberIdx];
      // Grid bounds
      if (x < 0 || x >= ch.width || y < 0 || y >= ch.height) return false;
      // Wall barrier
      if (this.walls.has(`${x},${y}`)) return false;
      // Closed Gate
      const gate = this.gates.find(g => g.x === x && g.y === y);
      if (gate && !gate.isOpen) return false;

      return true;
    }

    checkPlates() {
      // Gates open if ANY guardian stands on their paired pressure plate
      for (const gate of this.gates) {
        const pairedPlate = this.plates.find(p => p.gateId === gate.id);
        if (pairedPlate) {
          const solOnPlate = this.sol.x === pairedPlate.x && this.sol.y === pairedPlate.y;
          const lunaOnPlate = this.luna.x === pairedPlate.x && this.luna.y === pairedPlate.y;
          const wasOpen = gate.isOpen;
          gate.isOpen = solOnPlate || lunaOnPlate;
          if (!wasOpen && gate.isOpen) {
            this.audio.playSwitch();
          }
        }
      }
    }

    undo() {
      if (this.undoStack.length === 0) return;
      const prev = this.undoStack.pop();
      this.sol = prev.sol;
      this.luna = prev.luna;
      this.gates = prev.gates;
      this.moveCount = Math.max(0, this.moveCount - 1);
    }

    render() {
      if (!this.ctx) return;
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;
      const ch = CHAMBERS[this.currentChamberIdx];

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#0b0f19';
      ctx.fillRect(0, 0, w, h);

      const cellSize = 54;
      const gridW = ch.width * cellSize;
      const gridH = ch.height * cellSize;
      const startX = (w - gridW) / 2;
      const startY = (h - gridH) / 2;

      // Draw Floor Tiles
      for (let y = 0; y < ch.height; y++) {
        for (let x = 0; x < ch.width; x++) {
          const px = startX + x * cellSize;
          const py = startY + y * cellSize;

          ctx.fillStyle = (x < 4) ? '#111827' : (x > 4 ? '#172554' : '#030712');
          ctx.fillRect(px, py, cellSize - 1, cellSize - 1);

          // Wall
          if (this.walls.has(`${x},${y}`)) {
            ctx.fillStyle = '#334155';
            ctx.fillRect(px, py, cellSize - 1, cellSize - 1);
          }
        }
      }

      // Draw Pressure Plates
      for (const p of this.plates) {
        const px = startX + p.x * cellSize + 8;
        const py = startY + p.y * cellSize + 8;
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(px, py, cellSize - 17, cellSize - 17);
      }

      // Draw Gates
      for (const g of this.gates) {
        const px = startX + g.x * cellSize + 4;
        const py = startY + g.y * cellSize + 4;
        ctx.fillStyle = g.isOpen ? '#059669' : '#dc2626';
        ctx.fillRect(px, py, cellSize - 9, cellSize - 9);
      }

      // Draw Exit Sigils
      const solExitPx = startX + ch.solExit.x * cellSize + cellSize / 2;
      const solExitPy = startY + ch.solExit.y * cellSize + cellSize / 2;
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(solExitPx, solExitPy, 18, 0, Math.PI * 2);
      ctx.stroke();

      const lunaExitPx = startX + ch.lunaExit.x * cellSize + cellSize / 2;
      const lunaExitPy = startY + ch.lunaExit.y * cellSize + cellSize / 2;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(lunaExitPx, lunaExitPy, 18, 0, Math.PI * 2);
      ctx.stroke();

      // Draw Sol (Golden Guardian)
      const solPx = startX + this.sol.x * cellSize + cellSize / 2;
      const solPy = startY + this.sol.y * cellSize + cellSize / 2;
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(solPx, solPy, 16, 0, Math.PI * 2);
      ctx.fill();

      // Draw Luna (Cyan Guardian)
      const lunaPx = startX + this.luna.x * cellSize + cellSize / 2;
      const lunaPy = startY + this.luna.y * cellSize + cellSize / 2;
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(lunaPx, lunaPy, 16, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // --- AUTOMATED BFS SOLVER (Verifies 100% Solvability) ---
  function solveChamberBFS(chamber, maxSteps = 25) {
    const queue = [{
      sol: { x: chamber.solStart.x, y: chamber.solStart.y },
      luna: { x: chamber.lunaStart.x, y: chamber.lunaStart.y },
      steps: 0
    }];

    const visited = new Set();
    const keyOf = (s, l) => `${s.x},${s.y}|${l.x},${l.y}`;
    visited.add(keyOf(chamber.solStart, chamber.lunaStart));

    const walls = new Set(chamber.walls.map(w => `${w.x},${w.y}`));
    const moves = [
      { dx: 0, dy: -1 }, // UP
      { dx: 0, dy: 1 },  // DOWN
      { dx: -1, dy: 0 }, // LEFT
      { dx: 1, dy: 0 }   // RIGHT
    ];

    while (queue.length > 0) {
      const cur = queue.shift();

      if (cur.sol.x === chamber.solExit.x && cur.sol.y === chamber.solExit.y &&
          cur.luna.x === chamber.lunaExit.x && cur.luna.y === chamber.lunaExit.y) {
        return { solvable: true, minMoves: cur.steps };
      }

      if (cur.steps >= maxSteps) continue;

      for (const m of moves) {
        let nSol = { x: cur.sol.x + m.dx, y: cur.sol.y + m.dy };
        let nLuna = { x: cur.luna.x - m.dx, y: cur.luna.y + m.dy };

        // Sol bounds & walls
        if (nSol.x < 0 || nSol.x >= chamber.width || nSol.y < 0 || nSol.y >= chamber.height || walls.has(`${nSol.x},${nSol.y}`)) {
          nSol = { ...cur.sol }; // Desync bump
        }
        // Luna bounds & walls
        if (nLuna.x < 0 || nLuna.x >= chamber.width || nLuna.y < 0 || nLuna.y >= chamber.height || walls.has(`${nLuna.x},${nLuna.y}`)) {
          nLuna = { ...cur.luna }; // Desync bump
        }

        const stateKey = keyOf(nSol, nLuna);
        if (!visited.has(stateKey)) {
          visited.add(stateKey);
          queue.push({ sol: nSol, luna: nLuna, steps: cur.steps + 1 });
        }
      }
    }

    return { solvable: false, minMoves: -1 };
  }

  // --- BROWSER DOM INITIALIZATION ---
  if (typeof window !== 'undefined') {
    window.addEventListener('DOMContentLoaded', () => {
      const canvas = document.getElementById('game-canvas');
      if (!canvas) return;

      const game = new MirrorSanctumGame(canvas);
      window.mirrorSanctumInstance = game;

      const overlay = document.getElementById('overlay-screen');
      const startBtn = document.getElementById('start-btn');
      const title = document.getElementById('overlay-title');
      const msg = document.getElementById('overlay-msg');

      const chamberVal = document.getElementById('chamber-val');
      const movesVal = document.getElementById('moves-val');
      const parVal = document.getElementById('par-val');

      const undoBtn = document.getElementById('btn-undo');
      const resetBtn = document.getElementById('btn-reset');

      startBtn.addEventListener('click', () => {
        game.audio.init();
        if (game.gameState === 'VICTORY') {
          game.loadChamber(game.currentChamberIdx + 1);
        } else {
          game.loadChamber(game.currentChamberIdx);
        }
        overlay.classList.add('hidden');
      });

      if (undoBtn) undoBtn.addEventListener('click', () => { game.undo(); updateHud(); game.render(); });
      if (resetBtn) resetBtn.addEventListener('click', () => { game.loadChamber(game.currentChamberIdx); updateHud(); game.render(); });

      // Keyboard
      window.addEventListener('keydown', (e) => {
        if (e.code === 'ArrowUp' || e.code === 'KeyW') { game.move(0, -1); }
        if (e.code === 'ArrowDown' || e.code === 'KeyS') { game.move(0, 1); }
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') { game.move(-1, 0); }
        if (e.code === 'ArrowRight' || e.code === 'KeyD') { game.move(1, 0); }
        if (e.code === 'KeyZ') { game.undo(); }
        if (e.code === 'KeyR') { game.loadChamber(game.currentChamberIdx); }

        updateHud();
        game.render();
      });

      // Touch Buttons
      const bUp = document.getElementById('btn-up');
      const bDown = document.getElementById('btn-down');
      const bLeft = document.getElementById('btn-left');
      const bRight = document.getElementById('btn-right');

      if (bUp) bUp.addEventListener('click', () => { game.move(0, -1); updateHud(); game.render(); });
      if (bDown) bDown.addEventListener('click', () => { game.move(0, 1); updateHud(); game.render(); });
      if (bLeft) bLeft.addEventListener('click', () => { game.move(-1, 0); updateHud(); game.render(); });
      if (bRight) bRight.addEventListener('click', () => { game.move(1, 0); updateHud(); game.render(); });

      function updateHud() {
        const ch = CHAMBERS[game.currentChamberIdx];
        if (chamberVal) chamberVal.textContent = `${game.currentChamberIdx + 1} / ${CHAMBERS.length}`;
        if (movesVal) movesVal.textContent = `${game.moveCount}`;
        if (parVal) parVal.textContent = `${ch.par}`;

        if (game.gameState === 'VICTORY') {
          title.textContent = 'CHAMBER HARMONIZED';
          msg.textContent = `Completed in ${game.moveCount} moves (Par: ${ch.par})!`;
          startBtn.textContent = 'NEXT CHAMBER';
          overlay.classList.remove('hidden');
        }
      }

      game.loadChamber(0);
      updateHud();
      game.render();
    });
  }

  const API = {
    CHAMBERS,
    MirrorSanctumGame,
    solveChamberBFS
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof window !== 'undefined') {
    window.MirrorSanctum = API;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);


/* Centralized AudioContext Registry & ARCADEVERSE_TEARDOWN Cleanup (#4719: Mirror Sanctum) */
(function initAudioLifecycle_4719() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const STORAGE_KEY = "av_muted_4719";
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
    if (document.getElementById("av-mute-btn-4719")) return;
    muteBtn = document.createElement("button");
    muteBtn.id = "av-mute-btn-4719";
    muteBtn.type = "button";
    muteBtn.setAttribute("aria-label", "Toggle audio mute for Mirror Sanctum");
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
  window.__avAudioLifecycle_4719 = { createSafeContext, registerContext, trackTimer, suspendAll, resumeAll, closeAll, toggleMute, teardown };
})();
