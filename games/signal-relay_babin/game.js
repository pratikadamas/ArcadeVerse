/**
 * games/signal-relay/game.js
 * Signal Relay — Optical Fiber Wavelength Splitter & Prism Routing Puzzle Game
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SignalRelay = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // RGB Additive Bitmasks
  const COLOR_MASK = {
    NONE: 0,
    RED: 1,      // 0b001
    GREEN: 2,    // 0b010
    YELLOW: 3,   // 0b011 (R+G)
    BLUE: 4,     // 0b100
    MAGENTA: 5,  // 0b101 (R+B)
    CYAN: 6,     // 0b110 (G+B)
    WHITE: 7     // 0b111 (R+G+B)
  };

  const COLOR_HEX = {
    0: 'rgba(255, 255, 255, 0.05)',
    1: '#ef4444', // Red
    2: '#22c55e', // Green
    3: '#eab308', // Yellow
    4: '#3b82f6', // Blue
    5: '#ec4899', // Magenta
    6: '#06b6d4', // Cyan
    7: '#ffffff'  // White
  };

  // Component Types
  const TYPE = {
    EMPTY: 'empty',
    EMITTER: 'emitter',
    RECEIVER: 'receiver',
    MIRROR: 'mirror',       // 45 degree rotatable
    SPLITTER: 'splitter',   // Splits beam straight + 90 deg
    FILTER: 'filter',       // Blocks wavelengths not matching mask
    WALL: 'wall'
  };

  // 10 Progressively Challenging Handcrafted Puzzle Levels (6x6 grid)
  const LEVELS = [
    {
      id: 1,
      title: 'First Reflection',
      gridSize: 6,
      emitters: [{ x: 0, y: 1, dir: 'E', mask: COLOR_MASK.RED }],
      receivers: [{ x: 3, y: 5, targetMask: COLOR_MASK.RED }],
      components: [
        { x: 3, y: 1, type: TYPE.MIRROR, rot: 1, fixed: false } // rot 0: /, rot 1: \
      ]
    },
    {
      id: 2,
      title: 'Double Bounce',
      gridSize: 6,
      emitters: [{ x: 1, y: 0, dir: 'S', mask: COLOR_MASK.GREEN }],
      receivers: [{ x: 5, y: 3, targetMask: COLOR_MASK.GREEN }],
      components: [
        { x: 1, y: 3, type: TYPE.MIRROR, rot: 0, fixed: false },
        { x: 3, y: 3, type: TYPE.MIRROR, rot: 1, fixed: false },
        { x: 3, y: 5, type: TYPE.MIRROR, rot: 0, fixed: false },
        { x: 5, y: 5, type: TYPE.MIRROR, rot: 1, fixed: false }
      ]
    },
    {
      id: 3,
      title: 'Beam Splitting',
      gridSize: 6,
      emitters: [{ x: 0, y: 2, dir: 'E', mask: COLOR_MASK.BLUE }],
      receivers: [
        { x: 5, y: 2, targetMask: COLOR_MASK.BLUE },
        { x: 2, y: 5, targetMask: COLOR_MASK.BLUE }
      ],
      components: [
        { x: 2, y: 2, type: TYPE.SPLITTER, rot: 0, fixed: false }
      ]
    },
    {
      id: 4,
      title: 'Yellow Synthesis',
      gridSize: 6,
      emitters: [
        { x: 0, y: 2, dir: 'E', mask: COLOR_MASK.RED },
        { x: 2, y: 0, dir: 'S', mask: COLOR_MASK.GREEN }
      ],
      receivers: [
        { x: 2, y: 5, targetMask: COLOR_MASK.YELLOW }
      ],
      components: [
        { x: 2, y: 2, type: TYPE.SPLITTER, rot: 1, fixed: false }
      ]
    },
    {
      id: 5,
      title: 'Cyan Channeling',
      gridSize: 6,
      emitters: [
        { x: 0, y: 1, dir: 'E', mask: COLOR_MASK.GREEN },
        { x: 5, y: 4, dir: 'W', mask: COLOR_MASK.BLUE }
      ],
      receivers: [
        { x: 3, y: 0, targetMask: COLOR_MASK.CYAN }
      ],
      components: [
        { x: 3, y: 1, type: TYPE.MIRROR, rot: 0, fixed: false },
        { x: 3, y: 4, type: TYPE.MIRROR, rot: 1, fixed: false }
      ]
    },
    {
      id: 6,
      title: 'Magenta Convergence',
      gridSize: 6,
      emitters: [
        { x: 0, y: 3, dir: 'E', mask: COLOR_MASK.RED },
        { x: 3, y: 0, dir: 'S', mask: COLOR_MASK.BLUE }
      ],
      receivers: [
        { x: 5, y: 3, targetMask: COLOR_MASK.MAGENTA }
      ],
      components: [
        { x: 3, y: 3, type: TYPE.SPLITTER, rot: 0, fixed: false }
      ]
    },
    {
      id: 7,
      title: 'Tricolor Spectrum (White)',
      gridSize: 6,
      emitters: [
        { x: 0, y: 2, dir: 'E', mask: COLOR_MASK.RED },
        { x: 2, y: 0, dir: 'S', mask: COLOR_MASK.GREEN },
        { x: 4, y: 5, dir: 'N', mask: COLOR_MASK.BLUE }
      ],
      receivers: [
        { x: 4, y: 2, targetMask: COLOR_MASK.WHITE }
      ],
      components: [
        { x: 2, y: 2, type: TYPE.SPLITTER, rot: 0, fixed: false },
        { x: 4, y: 2, type: TYPE.SPLITTER, rot: 1, fixed: false }
      ]
    },
    {
      id: 8,
      title: 'Wavelength Filtering',
      gridSize: 6,
      emitters: [{ x: 0, y: 2, dir: 'E', mask: COLOR_MASK.YELLOW }], // R+G
      receivers: [
        { x: 5, y: 2, targetMask: COLOR_MASK.RED }
      ],
      components: [
        { x: 3, y: 2, type: TYPE.FILTER, filterMask: COLOR_MASK.RED, fixed: true }
      ]
    },
    {
      id: 9,
      title: 'Double Splitter Mesh',
      gridSize: 6,
      emitters: [{ x: 0, y: 1, dir: 'E', mask: COLOR_MASK.GREEN }],
      receivers: [
        { x: 5, y: 1, targetMask: COLOR_MASK.GREEN },
        { x: 2, y: 5, targetMask: COLOR_MASK.GREEN },
        { x: 4, y: 5, targetMask: COLOR_MASK.GREEN }
      ],
      components: [
        { x: 2, y: 1, type: TYPE.SPLITTER, rot: 0, fixed: false },
        { x: 4, y: 1, type: TYPE.SPLITTER, rot: 0, fixed: false }
      ]
    },
    {
      id: 10,
      title: 'Master Prism Matrix',
      gridSize: 6,
      emitters: [
        { x: 0, y: 1, dir: 'E', mask: COLOR_MASK.RED },
        { x: 0, y: 4, dir: 'E', mask: COLOR_MASK.BLUE }
      ],
      receivers: [
        { x: 5, y: 1, targetMask: COLOR_MASK.MAGENTA },
        { x: 5, y: 4, targetMask: COLOR_MASK.MAGENTA }
      ],
      components: [
        { x: 2, y: 1, type: TYPE.SPLITTER, rot: 0, fixed: false },
        { x: 2, y: 4, type: TYPE.SPLITTER, rot: 1, fixed: false },
        { x: 4, y: 1, type: TYPE.MIRROR, rot: 0, fixed: false },
        { x: 4, y: 4, type: TYPE.MIRROR, rot: 1, fixed: false }
      ]
    }
  ];

  // Optical Raytracer Engine
  class Raytracer {
    constructor(gridSize = 6) {
      this.gridSize = gridSize;
      this.beams = []; // [ { x1, y1, x2, y2, mask } ]
      this.receiverEnergies = []; // map receiver index -> accumulated mask
    }

    trace(level) {
      this.beams = [];
      const size = level.gridSize;
      const receivers = level.receivers;
      const receiverAcc = new Array(receivers.length).fill(0);

      // Grid of components for quick lookup
      const compMap = new Map();
      for (const comp of level.components) {
        compMap.set(`${comp.x},${comp.y}`, comp);
      }

      // Track visits to avoid infinite loops: Set of "x,y,dirX,dirY,mask"
      const visitedRays = new Set();
      const rayQueue = [];

      // Enqueue starting rays from emitters
      for (const em of level.emitters) {
        let dx = 0, dy = 0;
        if (em.dir === 'E') dx = 1;
        else if (em.dir === 'W') dx = -1;
        else if (em.dir === 'S') dy = 1;
        else if (em.dir === 'N') dy = -1;

        rayQueue.push({
          x: em.x,
          y: em.y,
          dx,
          dy,
          mask: em.mask
        });
      }

      let stepBudget = 250; // max steps preventing memory runaway
      while (rayQueue.length > 0 && stepBudget > 0) {
        stepBudget--;
        const ray = rayQueue.shift();
        const startX = ray.x;
        const startY = ray.y;
        let curX = startX;
        let curY = startY;

        while (true) {
          const nextX = curX + ray.dx;
          const nextY = curY + ray.dy;

          if (nextX < 0 || nextX >= size || nextY < 0 || nextY >= size) {
            // Out of bounds beam segment
            this.beams.push({ x1: curX, y1: curY, x2: nextX, y2: nextY, mask: ray.mask });
            break;
          }

          curX = nextX;
          curY = nextY;
          this.beams.push({ x1: curX - ray.dx, y1: curY - ray.dy, x2: curX, y2: curY, mask: ray.mask });

          // Check if receiver reached
          for (let rIdx = 0; rIdx < receivers.length; rIdx++) {
            const rec = receivers[rIdx];
            if (rec.x === curX && rec.y === curY) {
              receiverAcc[rIdx] |= ray.mask;
            }
          }

          // Check if optical component at cell
          const comp = compMap.get(`${curX},${curY}`);
          if (comp) {
            const rayKey = `${curX},${curY},${ray.dx},${ray.dy},${ray.mask}`;
            if (visitedRays.has(rayKey)) {
              break; // cycle loop terminated
            }
            visitedRays.add(rayKey);

            if (comp.type === TYPE.MIRROR) {
              // rot 0: / (diagonal), rot 1: \ (diagonal)
              let newDx = 0, newDy = 0;
              if (comp.rot % 2 === 0) {
                // '/' mirror: swaps and negates (dx, dy) -> (-dy, -dx)
                newDx = -ray.dy;
                newDy = -ray.dx;
              } else {
                // '\' mirror: swaps (dx, dy) -> (dy, dx)
                newDx = ray.dy;
                newDy = ray.dx;
              }
              rayQueue.push({ x: curX, y: curY, dx: newDx, dy: newDy, mask: ray.mask });
              break;
            } else if (comp.type === TYPE.SPLITTER) {
              // Continues straight AND reflects 90 degrees
              rayQueue.push({ x: curX, y: curY, dx: ray.dx, dy: ray.dy, mask: ray.mask });
              let reflectDx = comp.rot % 2 === 0 ? -ray.dy : ray.dy;
              let reflectDy = comp.rot % 2 === 0 ? -ray.dx : ray.dx;
              rayQueue.push({ x: curX, y: curY, dx: reflectDx, dy: reflectDy, mask: ray.mask });
              break;
            } else if (comp.type === TYPE.FILTER) {
              const passedMask = ray.mask & comp.filterMask;
              if (passedMask !== 0) {
                rayQueue.push({ x: curX, y: curY, dx: ray.dx, dy: ray.dy, mask: passedMask });
              }
              break;
            } else if (comp.type === TYPE.WALL) {
              break; // beam absorbed
            }
          }
        }
      }

      this.receiverEnergies = receiverAcc;
      return {
        beams: this.beams,
        receiverEnergies: this.receiverEnergies,
        isSolved: receivers.every((rec, idx) => (receiverAcc[idx] & rec.targetMask) === rec.targetMask)
      };
    }
  }

  class SignalRelayGame {
    constructor() {
      this.currentLevelIndex = 0;
      this.currentLevel = null;
      this.raytracer = new Raytracer(6);
      this.moves = 0;
      this.traceResult = null;

      this.init();
    }

    init() {
      if (typeof localStorage !== 'undefined') {
        const saved = localStorage.getItem('signal_relay_level');
        if (saved !== null) {
          const lvl = parseInt(saved, 10);
          if (lvl >= 0 && lvl < LEVELS.length) this.currentLevelIndex = lvl;
        }
      }
      this.loadLevel(this.currentLevelIndex);
    }

    loadLevel(index) {
      this.currentLevelIndex = Math.max(0, Math.min(LEVELS.length - 1, index));
      // Deep copy level components so player can rotate
      const src = LEVELS[this.currentLevelIndex];
      this.currentLevel = {
        id: src.id,
        title: src.title,
        gridSize: src.gridSize,
        emitters: [...src.emitters],
        receivers: [...src.receivers],
        components: src.components.map(c => ({ ...c }))
      };
      this.moves = 0;
      this.retrace();
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('signal_relay_level', this.currentLevelIndex);
      }
    }

    rotateComponent(x, y) {
      if (!this.currentLevel) return false;
      const comp = this.currentLevel.components.find(c => c.x === x && c.y === y);
      if (comp && !comp.fixed) {
        comp.rot = (comp.rot + 1) % 4;
        this.moves++;
        this.retrace();
        return true;
      }
      return false;
    }

    retrace() {
      this.traceResult = this.raytracer.trace(this.currentLevel);
      return this.traceResult;
    }
  }

  // Standalone DOM binder
  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', () => {
      const canvas = document.getElementById('sr-canvas');
      if (!canvas) return;

      const ctx = canvas.getContext('2d');
      const game = new SignalRelayGame();

      const levelNumEl = document.getElementById('sr-level-num');
      const movesEl = document.getElementById('sr-moves');
      const receiversEl = document.getElementById('sr-receivers-solved');
      const prevBtn = document.getElementById('sr-btn-prev');
      const nextBtn = document.getElementById('sr-btn-next');
      const resetBtn = document.getElementById('sr-btn-reset');

      const size = game.currentLevel.gridSize;
      const cellW = canvas.width / size;
      const cellH = canvas.height / size;

      function render() {
        ctx.fillStyle = '#05070a';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Draw grid lines
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1;
        for (let i = 0; i <= size; i++) {
          ctx.beginPath();
          ctx.moveTo(i * cellW, 0);
          ctx.lineTo(i * cellW, canvas.height);
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(0, i * cellH);
          ctx.lineTo(canvas.width, i * cellH);
          ctx.stroke();
        }

        // Draw light beams
        if (game.traceResult && game.traceResult.beams) {
          for (const b of game.traceResult.beams) {
            ctx.strokeStyle = COLOR_HEX[b.mask] || '#ffffff';
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.moveTo(b.x1 * cellW + cellW / 2, b.y1 * cellH + cellH / 2);
            ctx.lineTo(b.x2 * cellW + cellW / 2, b.y2 * cellH + cellH / 2);
            ctx.stroke();
          }
        }

        // Draw components
        for (const comp of game.currentLevel.components) {
          const cx = comp.x * cellW + cellW / 2;
          const cy = comp.y * cellH + cellH / 2;

          ctx.save();
          ctx.translate(cx, cy);

          if (comp.type === TYPE.MIRROR) {
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 4;
            ctx.beginPath();
            if (comp.rot % 2 === 0) {
              ctx.moveTo(-cellW * 0.35, cellH * 0.35);
              ctx.lineTo(cellW * 0.35, -cellH * 0.35);
            } else {
              ctx.moveTo(-cellW * 0.35, -cellH * 0.35);
              ctx.lineTo(cellW * 0.35, cellH * 0.35);
            }
            ctx.stroke();
          } else if (comp.type === TYPE.SPLITTER) {
            ctx.fillStyle = 'rgba(56, 189, 248, 0.4)';
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 2;
            ctx.fillRect(-cellW * 0.25, -cellH * 0.25, cellW * 0.5, cellH * 0.5);
            ctx.strokeRect(-cellW * 0.25, -cellH * 0.25, cellW * 0.5, cellH * 0.5);
          } else if (comp.type === TYPE.FILTER) {
            ctx.fillStyle = COLOR_HEX[comp.filterMask] || '#ffffff';
            ctx.fillRect(-cellW * 0.3, -4, cellW * 0.6, 8);
          }

          ctx.restore();
        }

        // Draw Emitters
        for (const em of game.currentLevel.emitters) {
          const cx = em.x * cellW + cellW / 2;
          const cy = em.y * cellH + cellH / 2;
          ctx.fillStyle = COLOR_HEX[em.mask];
          ctx.beginPath();
          ctx.arc(cx, cy, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        // Draw Receivers
        for (let i = 0; i < game.currentLevel.receivers.length; i++) {
          const rec = game.currentLevel.receivers[i];
          const cx = rec.x * cellW + cellW / 2;
          const cy = rec.y * cellH + cellH / 2;
          const isPowered = (game.traceResult.receiverEnergies[i] & rec.targetMask) === rec.targetMask;

          ctx.fillStyle = isPowered ? COLOR_HEX[rec.targetMask] : 'rgba(0, 0, 0, 0.6)';
          ctx.strokeStyle = COLOR_HEX[rec.targetMask];
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(cx, cy, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // Update UI info
        levelNumEl.textContent = game.currentLevelIndex + 1;
        movesEl.textContent = game.moves;
        const totalRec = game.currentLevel.receivers.length;
        const solvedRec = game.currentLevel.receivers.filter((r, idx) => (game.traceResult.receiverEnergies[idx] & r.targetMask) === r.targetMask).length;
        receiversEl.textContent = `${solvedRec}/${totalRec}`;
      }

      canvas.addEventListener('click', (e) => {
        const rect = canvas.getBoundingClientRect();
        const x = Math.floor((e.clientX - rect.left) / cellW);
        const y = Math.floor((e.clientY - rect.top) / cellH);
        if (game.rotateComponent(x, y)) {
          render();
        }
      });

      prevBtn.addEventListener('click', () => {
        game.loadLevel(game.currentLevelIndex - 1);
        render();
      });

      nextBtn.addEventListener('click', () => {
        game.loadLevel(game.currentLevelIndex + 1);
        render();
      });

      resetBtn.addEventListener('click', () => {
        game.loadLevel(game.currentLevelIndex);
        render();
      });

      render();
    });
  }

  return {
    COLOR_MASK,
    COLOR_HEX,
    TYPE,
    LEVELS,
    Raytracer,
    SignalRelayGame
  };
});
