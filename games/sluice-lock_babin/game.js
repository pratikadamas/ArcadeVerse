/**
 * Sluice Lock - Multi-Reservoir Canal Gate Balancing & Hydraulic Routing Puzzle
 * Torricelli Hydrostatic Equalization, Mass Conservation & Safe Lock Transits
 * ArcadeVerse - Pure Vanilla JavaScript (Zero external libraries)
 */

(function (global) {
  'use strict';

  // --- AUDIO SYNTHESIZER ---
  class HydraulicAudio {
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

    playRush() {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(180, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(70, this.ctx.currentTime + 0.35);

      gain.gain.setValueAtTime(0.12, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.4);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.4);
    }

    playClank() {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, this.ctx.currentTime);
      osc.frequency.linearRampToValueAtTime(90, this.ctx.currentTime + 0.12);

      gain.gain.setValueAtTime(0.15, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.15);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.15);
    }

    playVictory() {
      if (!this.ctx) return;
      const notes = [392.00, 523.25, 659.25, 783.99];
      notes.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime + idx * 0.08);
        gain.gain.setValueAtTime(0.1, this.ctx.currentTime + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + idx * 0.08 + 0.22);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(this.ctx.currentTime + idx * 0.08);
        osc.stop(this.ctx.currentTime + idx * 0.08 + 0.22);
      });
    }
  }

  // --- 10 CANAL LOCK PUZZLE LEVELS ---
  const LEVELS = [
    {
      id: 1,
      name: 'Canal 1: Single Lock Step',
      parWater: 80,
      chambers: [
        { id: 'C0', name: 'High Reservoir', width: 100, waterLevel: 100, maxLevel: 100, isTidalFeed: true },
        { id: 'C1', name: 'Lock Chamber',   width: 100, waterLevel: 20,  maxLevel: 100 },
        { id: 'C2', name: 'Lower Reach',    width: 100, waterLevel: 20,  maxLevel: 100, isDrain: true }
      ],
      gates: [
        { id: 'G0', from: 'C0', to: 'C1', x: 260 },
        { id: 'G1', from: 'C1', to: 'C2', x: 520 }
      ],
      valves: [
        { id: 'V0', from: 'C0', to: 'C1', x: 260, y: 460 },
        { id: 'V1', from: 'C1', to: 'C2', x: 520, y: 460 }
      ],
      bargeStartChamber: 'C0',
      bargeGoalChamber: 'C2'
    },
    {
      id: 2,
      name: 'Canal 2: Tiered Staircase',
      parWater: 140,
      chambers: [
        { id: 'C0', name: 'Summit Lake',  width: 90, waterLevel: 100, maxLevel: 100, isTidalFeed: true },
        { id: 'C1', name: 'Tier 1 Lock',  width: 90, waterLevel: 50,  maxLevel: 100 },
        { id: 'C2', name: 'Tier 2 Lock',  width: 90, waterLevel: 10,  maxLevel: 100 },
        { id: 'C3', name: 'Sea Level',    width: 90, waterLevel: 10,  maxLevel: 100, isDrain: true }
      ],
      gates: [
        { id: 'G0', from: 'C0', to: 'C1', x: 220 },
        { id: 'G1', from: 'C1', to: 'C2', x: 410 },
        { id: 'G2', from: 'C2', to: 'C3', x: 600 }
      ],
      valves: [
        { id: 'V0', from: 'C0', to: 'C1', x: 220, y: 460 },
        { id: 'V1', from: 'C1', to: 'C2', x: 410, y: 460 },
        { id: 'V2', from: 'C2', to: 'C3', x: 600, y: 460 }
      ],
      bargeStartChamber: 'C0',
      bargeGoalChamber: 'C3'
    },
    {
      id: 3,
      name: 'Canal 3: Asymmetric Basins',
      parWater: 120,
      chambers: [
        { id: 'C0', name: 'Feed River',    width: 140, waterLevel: 90, maxLevel: 100, isTidalFeed: true },
        { id: 'C1', name: 'Narrow Lock',   width: 60,  waterLevel: 30, maxLevel: 100 },
        { id: 'C2', name: 'Deep Harbor',   width: 140, waterLevel: 30, maxLevel: 100, isDrain: true }
      ],
      gates: [
        { id: 'G0', from: 'C0', to: 'C1', x: 300 },
        { id: 'G1', from: 'C1', to: 'C2', x: 480 }
      ],
      valves: [
        { id: 'V0', from: 'C0', to: 'C1', x: 300, y: 460 },
        { id: 'V1', from: 'C1', to: 'C2', x: 480, y: 460 }
      ],
      bargeStartChamber: 'C0',
      bargeGoalChamber: 'C2'
    },
    {
      id: 4,
      name: 'Canal 4: Reverse Elevation Climb',
      parWater: 150,
      chambers: [
        { id: 'C0', name: 'Lower Bay',    width: 90, waterLevel: 20, maxLevel: 100 },
        { id: 'C1', name: 'Lock Basin',   width: 90, waterLevel: 20, maxLevel: 100 },
        { id: 'C2', name: 'High Canal',   width: 90, waterLevel: 80, maxLevel: 100, isTidalFeed: true }
      ],
      gates: [
        { id: 'G0', from: 'C0', to: 'C1', x: 300 },
        { id: 'G1', from: 'C1', to: 'C2', x: 500 }
      ],
      valves: [
        { id: 'V0', from: 'C0', to: 'C1', x: 300, y: 460 },
        { id: 'V1', from: 'C1', to: 'C2', x: 500, y: 460 }
      ],
      bargeStartChamber: 'C0',
      bargeGoalChamber: 'C2'
    },
    {
      id: 5,
      name: 'Canal 5: Central Equalizer Reservoir',
      parWater: 160,
      chambers: [
        { id: 'C0', name: 'North Dock',   width: 80, waterLevel: 90, maxLevel: 100, isTidalFeed: true },
        { id: 'C1', name: 'Equalizer',    width: 80, waterLevel: 50, maxLevel: 100 },
        { id: 'C2', name: 'South Reach',  width: 80, waterLevel: 20, maxLevel: 100, isDrain: true }
      ],
      gates: [
        { id: 'G0', from: 'C0', to: 'C1', x: 280 },
        { id: 'G1', from: 'C1', to: 'C2', x: 500 }
      ],
      valves: [
        { id: 'V0', from: 'C0', to: 'C1', x: 280, y: 460 },
        { id: 'V1', from: 'C1', to: 'C2', x: 500, y: 460 }
      ],
      bargeStartChamber: 'C0',
      bargeGoalChamber: 'C2'
    },
    {
      id: 6,
      name: 'Canal 6: 4-Lock Cascade',
      parWater: 200,
      chambers: [
        { id: 'C0', name: 'Upper Fall',   width: 70, waterLevel: 100, maxLevel: 100, isTidalFeed: true },
        { id: 'C1', name: 'Lock-A',       width: 70, waterLevel: 70,  maxLevel: 100 },
        { id: 'C2', name: 'Lock-B',       width: 70, waterLevel: 40,  maxLevel: 100 },
        { id: 'C3', name: 'Lock-C',       width: 70, waterLevel: 10,  maxLevel: 100 },
        { id: 'C4', name: 'Tidal Outlet', width: 70, waterLevel: 10,  maxLevel: 100, isDrain: true }
      ],
      gates: [
        { id: 'G0', from: 'C0', to: 'C1', x: 190 },
        { id: 'G1', from: 'C1', to: 'C2', x: 340 },
        { id: 'G2', from: 'C2', to: 'C3', x: 490 },
        { id: 'G3', from: 'C3', to: 'C4', x: 640 }
      ],
      valves: [
        { id: 'V0', from: 'C0', to: 'C1', x: 190, y: 460 },
        { id: 'V1', from: 'C1', to: 'C2', x: 340, y: 460 },
        { id: 'V2', from: 'C2', to: 'C3', x: 490, y: 460 },
        { id: 'V3', from: 'C3', to: 'C4', x: 640, y: 460 }
      ],
      bargeStartChamber: 'C0',
      bargeGoalChamber: 'C4'
    },
    {
      id: 7,
      name: 'Canal 7: Bypass Spillway',
      parWater: 180,
      chambers: [
        { id: 'C0', name: 'High Reservoir', width: 90, waterLevel: 95, maxLevel: 100, isTidalFeed: true },
        { id: 'C1', name: 'Main Lock',      width: 90, waterLevel: 30, maxLevel: 100 },
        { id: 'C2', name: 'Spill Drain',    width: 90, waterLevel: 30, maxLevel: 100, isDrain: true }
      ],
      gates: [
        { id: 'G0', from: 'C0', to: 'C1', x: 300 },
        { id: 'G1', from: 'C1', to: 'C2', x: 500 }
      ],
      valves: [
        { id: 'V0', from: 'C0', to: 'C1', x: 300, y: 460 },
        { id: 'V1', from: 'C1', to: 'C2', x: 500, y: 460 }
      ],
      bargeStartChamber: 'C0',
      bargeGoalChamber: 'C2'
    },
    {
      id: 8,
      name: 'Canal 8: Twin Canal Crossroads',
      parWater: 190,
      chambers: [
        { id: 'C0', name: 'West Harbor',   width: 85, waterLevel: 80, maxLevel: 100, isTidalFeed: true },
        { id: 'C1', name: 'Cross Lock',    width: 85, waterLevel: 40, maxLevel: 100 },
        { id: 'C2', name: 'East Estuary',  width: 85, waterLevel: 15, maxLevel: 100, isDrain: true }
      ],
      gates: [
        { id: 'G0', from: 'C0', to: 'C1', x: 290 },
        { id: 'G1', from: 'C1', to: 'C2', x: 510 }
      ],
      valves: [
        { id: 'V0', from: 'C0', to: 'C1', x: 290, y: 460 },
        { id: 'V1', from: 'C1', to: 'C2', x: 510, y: 460 }
      ],
      bargeStartChamber: 'C0',
      bargeGoalChamber: 'C2'
    },
    {
      id: 9,
      name: 'Canal 9: Mountain Aqueduct',
      parWater: 220,
      chambers: [
        { id: 'C0', name: 'Alpine Basin',  width: 75, waterLevel: 100, maxLevel: 100, isTidalFeed: true },
        { id: 'C1', name: 'Aqueduct-1',    width: 75, waterLevel: 65,  maxLevel: 100 },
        { id: 'C2', name: 'Aqueduct-2',    width: 75, waterLevel: 35,  maxLevel: 100 },
        { id: 'C3', name: 'Valley Canal',  width: 75, waterLevel: 10,  maxLevel: 100, isDrain: true }
      ],
      gates: [
        { id: 'G0', from: 'C0', to: 'C1', x: 220 },
        { id: 'G1', from: 'C1', to: 'C2', x: 400 },
        { id: 'G2', from: 'C2', to: 'C3', x: 580 }
      ],
      valves: [
        { id: 'V0', from: 'C0', to: 'C1', x: 220, y: 460 },
        { id: 'V1', from: 'C1', to: 'C2', x: 400, y: 460 },
        { id: 'V2', from: 'C2', to: 'C3', x: 580, y: 460 }
      ],
      bargeStartChamber: 'C0',
      bargeGoalChamber: 'C3'
    },
    {
      id: 10,
      name: 'Canal 10: The Grand Panama Sluice',
      parWater: 260,
      chambers: [
        { id: 'C0', name: 'Pacific Ocean', width: 70, waterLevel: 90, maxLevel: 100, isTidalFeed: true },
        { id: 'C1', name: 'Miraflores',    width: 70, waterLevel: 60, maxLevel: 100 },
        { id: 'C2', name: 'Pedro Miguel',  width: 70, waterLevel: 40, maxLevel: 100 },
        { id: 'C3', name: 'Gatun Lake',    width: 70, waterLevel: 20, maxLevel: 100 },
        { id: 'C4', name: 'Atlantic Ocean',width: 70, waterLevel: 10, maxLevel: 100, isDrain: true }
      ],
      gates: [
        { id: 'G0', from: 'C0', to: 'C1', x: 190 },
        { id: 'G1', from: 'C1', to: 'C2', x: 330 },
        { id: 'G2', from: 'C2', to: 'C3', x: 470 },
        { id: 'G3', from: 'C3', to: 'C4', x: 610 }
      ],
      valves: [
        { id: 'V0', from: 'C0', to: 'C1', x: 190, y: 460 },
        { id: 'V1', from: 'C1', to: 'C2', x: 330, y: 460 },
        { id: 'V2', from: 'C2', to: 'C3', x: 470, y: 460 },
        { id: 'V3', from: 'C3', to: 'C4', x: 610, y: 460 }
      ],
      bargeStartChamber: 'C0',
      bargeGoalChamber: 'C4'
    }
  ];

  // --- GAME ENGINE ---
  class SluiceLockGame {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas ? canvas.getContext('2d') : null;
      this.audio = new HydraulicAudio();

      this.currentLevelIdx = 0;
      this.gameState = 'START'; // 'START', 'PLAYING', 'VICTORY', 'GAMEOVER'

      this.chambers = new Map();
      this.gates = [];
      this.valves = [];
      this.barge = {
        currentChamberId: 'C0',
        hull: 100
      };

      this.waterUsed = 0;
      this.undoStack = [];
    }

    loadLevel(idx) {
      this.currentLevelIdx = idx % LEVELS.length;
      const lvl = LEVELS[this.currentLevelIdx];

      this.chambers.clear();
      for (const c of lvl.chambers) {
        this.chambers.set(c.id, { ...c });
      }

      this.gates = lvl.gates.map(g => ({ ...g, isOpen: false }));
      this.valves = lvl.valves.map(v => ({ ...v, isOpen: false }));

      this.barge.currentChamberId = lvl.bargeStartChamber;
      this.barge.hull = 100;
      this.waterUsed = 0;
      this.undoStack = [];
      this.gameState = 'PLAYING';
    }

    // Hydrostatic Equalization between two chambers proportional to cross-section area:
    // finalLevel = (hA * wA + hB * wB) / (wA + wB)
    equalizeHydrostaticLevels(chamberA, chamberB) {
      const volumeA = chamberA.waterLevel * chamberA.width;
      const volumeB = chamberB.waterLevel * chamberB.width;
      const totalVolume = volumeA + volumeB;
      const totalWidth = chamberA.width + chamberB.width;

      const equalizedLevel = totalVolume / totalWidth;

      const waterDelta = Math.abs(chamberA.waterLevel - equalizedLevel) * chamberA.width;

      chamberA.waterLevel = equalizedLevel;
      chamberB.waterLevel = equalizedLevel;
      return waterDelta;
    }

    // Toggle Sluice Valve to equalize water
    toggleValve(valveId) {
      if (this.gameState !== 'PLAYING') return false;
      const valve = this.valves.find(v => v.id === valveId);
      if (!valve) return false;

      const cA = this.chambers.get(valve.from);
      const cB = this.chambers.get(valve.to);
      if (!cA || !cB) return false;

      // Save undo snapshot
      this.saveUndoState();

      const delta = this.equalizeHydrostaticLevels(cA, cB);
      this.waterUsed += Math.round(delta / 10);
      this.audio.playRush();
      return true;
    }

    // Attempt to pass barge through lock gate
    transitGate(gateId) {
      if (this.gameState !== 'PLAYING') return false;
      const gate = this.gates.find(g => g.id === gateId);
      if (!gate) return false;

      const cA = this.chambers.get(gate.from);
      const cB = this.chambers.get(gate.to);
      if (!cA || !cB) return false;

      // Check if barge is in adjacent chamber
      const canTransit = (this.barge.currentChamberId === cA.id) || (this.barge.currentChamberId === cB.id);
      if (!canTransit) return false;

      this.saveUndoState();

      // Safe lock transit condition: |hA - hB| <= 5% tolerance
      const heightDiff = Math.abs(cA.waterLevel - cB.waterLevel);
      if (heightDiff <= 5) {
        // Safe passage!
        gate.isOpen = true;
        this.barge.currentChamberId = (this.barge.currentChamberId === cA.id) ? cB.id : cA.id;
        this.audio.playClank();

        // Check Victory
        const lvl = LEVELS[this.currentLevelIdx];
        if (this.barge.currentChamberId === lvl.bargeGoalChamber) {
          this.gameState = 'VICTORY';
          this.audio.playVictory();
        }
        return true;
      } else {
        // Mismatched gate flood! Barge hull damaged
        this.barge.hull -= 35;
        this.audio.playRush();
        if (this.barge.hull <= 0) {
          this.gameState = 'GAMEOVER';
        }
        return false;
      }
    }

    saveUndoState() {
      const snap = {
        waterUsed: this.waterUsed,
        barge: { ...this.barge },
        chambers: new Map()
      };
      for (const [k, v] of this.chambers) {
        snap.chambers.set(k, { ...v });
      }
      this.undoStack.push(snap);
    }

    undo() {
      if (this.undoStack.length === 0) return;
      const prev = this.undoStack.pop();
      this.waterUsed = prev.waterUsed;
      this.barge = prev.barge;
      this.chambers = prev.chambers;
      this.gameState = 'PLAYING';
    }

    render() {
      if (!this.ctx) return;
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#031e30';
      ctx.fillRect(0, 0, w, h);

      const chambersList = Array.from(this.chambers.values());
      const chamberSpacing = (w - 120) / chambersList.length;

      // Render Canal Basins & Water Levels
      chambersList.forEach((c, idx) => {
        const cx = 60 + idx * chamberSpacing;
        const cy = 200;
        const basinWidth = chamberSpacing - 20;
        const basinHeight = 220;

        // Basin Wall Outline
        ctx.fillStyle = '#0c4a6e';
        ctx.fillRect(cx, cy, basinWidth, basinHeight);
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 2;
        ctx.strokeRect(cx, cy, basinWidth, basinHeight);

        // Water Volume inside basin
        const waterPx = (c.waterLevel / 100) * (basinHeight - 20);
        ctx.fillStyle = c.isTidalFeed ? '#0284c7' : '#0369a1';
        ctx.fillRect(cx + 4, cy + basinHeight - 10 - waterPx, basinWidth - 8, waterPx);

        // Barge icon if inside this chamber
        if (this.barge.currentChamberId === c.id) {
          const bargeY = cy + basinHeight - 10 - waterPx - 16;
          ctx.fillStyle = '#f59e0b';
          ctx.beginPath();
          ctx.roundRect ? ctx.roundRect(cx + basinWidth / 2 - 24, bargeY, 48, 16, 4) : ctx.rect(cx + basinWidth / 2 - 24, bargeY, 48, 16);
          ctx.fill();

          ctx.fillStyle = '#ffffff';
          ctx.font = '9px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('BARGE', cx + basinWidth / 2, bargeY + 11);
        }

        // Chamber Label & Height %
        ctx.fillStyle = '#e0f2fe';
        ctx.font = '10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(c.name, cx + basinWidth / 2, cy - 14);
        ctx.fillStyle = '#38bdf8';
        ctx.fillText(`${Math.round(c.waterLevel)}%`, cx + basinWidth / 2, cy + basinHeight + 18);
      });

      // Render Lock Gates & Sluice Valves
      for (const g of this.gates) {
        ctx.fillStyle = g.isOpen ? '#10b981' : '#ef4444';
        ctx.fillRect(g.x - 8, 200, 16, 220);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(g.x - 8, 200, 16, 220);
      }

      for (const v of this.valves) {
        ctx.fillStyle = '#0284c7';
        ctx.beginPath();
        ctx.arc(v.x, v.y, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = '9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('VALVE', v.x, v.y + 3);
      }
    }
  }

  // --- BROWSER DOM INITIALIZATION ---
  if (typeof window !== 'undefined') {
    window.addEventListener('DOMContentLoaded', () => {
      const canvas = document.getElementById('game-canvas');
      if (!canvas) return;

      const game = new SluiceLockGame(canvas);
      window.sluiceLockInstance = game;

      const overlay = document.getElementById('overlay-screen');
      const startBtn = document.getElementById('start-btn');
      const title = document.getElementById('overlay-title');
      const msg = document.getElementById('overlay-msg');

      const levelVal = document.getElementById('level-val');
      const waterVal = document.getElementById('water-val');
      const parVal = document.getElementById('par-val');
      const hullVal = document.getElementById('hull-val');

      const undoBtn = document.getElementById('btn-undo');
      const resetBtn = document.getElementById('btn-reset');

      startBtn.addEventListener('click', () => {
        game.audio.init();
        if (game.gameState === 'VICTORY') {
          game.loadLevel(game.currentLevelIdx + 1);
        } else {
          game.loadLevel(game.currentLevelIdx);
        }
        overlay.classList.add('hidden');
      });

      if (undoBtn) undoBtn.addEventListener('click', () => { game.undo(); updateHud(); game.render(); });
      if (resetBtn) resetBtn.addEventListener('click', () => { game.loadLevel(game.currentLevelIdx); updateHud(); game.render(); });

      // Click handling on Gates & Sluice Valves
      canvas.addEventListener('click', (e) => {
        const rect = canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;

        // Check Valves
        for (const v of game.valves) {
          if (Math.hypot(v.x - mx, v.y - my) <= 18) {
            game.toggleValve(v.id);
            updateHud();
            game.render();
            return;
          }
        }

        // Check Gates
        for (const g of game.gates) {
          if (mx >= g.x - 14 && mx <= g.x + 14 && my >= 200 && my <= 420) {
            game.transitGate(g.id);
            updateHud();
            game.render();
            return;
          }
        }
      });

      // Keyboard
      window.addEventListener('keydown', (e) => {
        if (e.code === 'KeyZ') { game.undo(); updateHud(); game.render(); }
        if (e.code === 'KeyR') { game.loadLevel(game.currentLevelIdx); updateHud(); game.render(); }
      });

      function updateHud() {
        const lvl = LEVELS[game.currentLevelIdx];
        if (levelVal) levelVal.textContent = `${game.currentLevelIdx + 1} / ${LEVELS.length}`;
        if (waterVal) waterVal.textContent = `${game.waterUsed} gal`;
        if (parVal) parVal.textContent = `${lvl.parWater} gal`;
        if (hullVal) hullVal.textContent = `${Math.max(0, game.barge.hull)}%`;

        if (game.gameState === 'VICTORY') {
          title.textContent = 'CANAL TRAVERSED';
          msg.textContent = `Cargo barge sailed into target basin with ${game.waterUsed} gal water used (Par: ${lvl.parWater} gal)!`;
          startBtn.textContent = 'NEXT CANAL';
          overlay.classList.remove('hidden');
        } else if (game.gameState === 'GAMEOVER') {
          title.textContent = 'BARGE STRANDED';
          msg.textContent = 'Mismatched lock gate flooded and breached the barge hull.';
          startBtn.textContent = 'RETRY CANAL';
          overlay.classList.remove('hidden');
        }
      }

      game.loadLevel(0);
      updateHud();
      game.render();
    });
  }

  const API = {
    LEVELS,
    SluiceLockGame
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof window !== 'undefined') {
    window.SluiceLock = API;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);


/* Centralized AudioContext Registry & ARCADEVERSE_TEARDOWN Cleanup (#4727: Sluice Lock) */
(function initAudioLifecycle_4727() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const STORAGE_KEY = "av_muted_4727";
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
    if (document.getElementById("av-mute-btn-4727")) return;
    muteBtn = document.createElement("button");
    muteBtn.id = "av-mute-btn-4727";
    muteBtn.type = "button";
    muteBtn.setAttribute("aria-label", "Toggle audio mute for Sluice Lock");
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
  window.__avAudioLifecycle_4727 = { createSafeContext, registerContext, trackTimer, suspendAll, resumeAll, closeAll, toggleMute, teardown };
})();
