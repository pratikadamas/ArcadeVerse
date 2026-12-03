/**
 * games/magma-forge/game.js
 * Magma Forge — Turn-Based Conveyor & Thermodynamic Ore Smelting Puzzle Game
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MagmaForge = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Tile Entity Types
  const TILE = {
    EMPTY: 0,
    SPAWNER: 1,      // Spawns cold ore (20C)
    ANVIL: 2,        // Target forge: requires exact [minTemp, maxTemp]
    CONVEYOR_E: 3,
    CONVEYOR_S: 4,
    CONVEYOR_W: 5,
    CONVEYOR_N: 6,
    FURNACE: 7,      // +50C thermal transfer
    COOLER: 8,       // -40C cryo vent
    WALL: 9
  };

  // 8 Handcrafted Puzzle Levels
  const LEVELS = [
    {
      id: 1,
      title: 'First Heat',
      size: 6,
      spawners: [{ x: 1, y: 1, interval: 2, startTemp: 20 }],
      anvils: [{ x: 4, y: 1, minTemp: 50, maxTemp: 90 }], // Needs 1 furnace (20 + 50 = 70C)
      fixedTiles: {}
    },
    {
      id: 2,
      title: 'Thermal Balance',
      size: 6,
      spawners: [{ x: 0, y: 1, interval: 2, startTemp: 20 }],
      anvils: [{ x: 5, y: 4, minTemp: 60, maxTemp: 100 }], // 2 furnaces (120C) - 1 cooler (-40C) = 80C
      fixedTiles: {}
    },
    {
      id: 3,
      title: 'Corner Routing',
      size: 6,
      spawners: [{ x: 1, y: 0, interval: 3, startTemp: 20 }],
      anvils: [{ x: 1, y: 5, minTemp: 110, maxTemp: 130 }], // 20 + 50 + 50 = 120C
      fixedTiles: {
        '3,2': TILE.WALL,
        '3,3': TILE.WALL
      }
    },
    {
      id: 4,
      title: 'High Melting Point',
      size: 6,
      spawners: [{ x: 0, y: 2, interval: 4, startTemp: 20 }],
      anvils: [{ x: 5, y: 2, minTemp: 160, maxTemp: 180 }], // 20 + 3*50 = 170C
      fixedTiles: {}
    },
    {
      id: 5,
      title: 'Cryo Precision',
      size: 6,
      spawners: [{ x: 2, y: 0, interval: 3, startTemp: 100 }],
      anvils: [{ x: 2, y: 5, minTemp: 50, maxTemp: 70 }], // 100 - 40 = 60C
      fixedTiles: {}
    },
    {
      id: 6,
      title: 'Dual Converge',
      size: 6,
      spawners: [
        { x: 0, y: 1, interval: 3, startTemp: 20 },
        { x: 0, y: 4, interval: 3, startTemp: 20 }
      ],
      anvils: [
        { x: 5, y: 1, minTemp: 70, maxTemp: 80 },
        { x: 5, y: 4, minTemp: 70, maxTemp: 80 }
      ],
      fixedTiles: {}
    },
    {
      id: 7,
      title: 'Zig-Zag Thermodynamics',
      size: 6,
      spawners: [{ x: 0, y: 0, interval: 2, startTemp: 20 }],
      anvils: [{ x: 5, y: 5, minTemp: 110, maxTemp: 130 }],
      fixedTiles: {
        '2,2': TILE.WALL,
        '3,2': TILE.WALL,
        '2,3': TILE.WALL
      }
    },
    {
      id: 8,
      title: 'Grand Master Smelter',
      size: 6,
      spawners: [{ x: 0, y: 3, interval: 2, startTemp: 20 }],
      anvils: [{ x: 5, y: 0, minTemp: 150, maxTemp: 180 }],
      fixedTiles: {
        '2,1': TILE.WALL,
        '3,4': TILE.WALL
      }
    }
  ];

  // Ore Ingot representation
  class Ore {
    constructor(id, x, y, temp = 20) {
      this.id = id;
      this.x = x;
      this.y = y;
      this.temp = temp; // in Celsius
      this.smelted = false;
      this.meltedDown = false; // ruined if > 300C
    }
  }

  // Forge Factory Simulation Engine
  class MagmaForgeEngine {
    constructor(levelIndex = 0) {
      this.levelIndex = levelIndex;
      this.level = LEVELS[levelIndex];
      this.size = this.level.size;
      this.grid = new Uint8Array(this.size * this.size);
      this.ores = [];
      this.turn = 0;
      this.smeltedCount = 0;
      this.oreIdCounter = 0;
      this.isSolved = false;

      this.initLevel();
    }

    initLevel() {
      this.level = LEVELS[this.levelIndex];
      this.size = this.level.size;
      this.grid = new Uint8Array(this.size * this.size);
      this.ores = [];
      this.turn = 0;
      this.smeltedCount = 0;
      this.oreIdCounter = 0;
      this.isSolved = false;

      // Populate spawners and anvils
      for (const sp of this.level.spawners) {
        this.grid[sp.y * this.size + sp.x] = TILE.SPAWNER;
      }
      for (const an of this.level.anvils) {
        this.grid[an.y * this.size + an.x] = TILE.ANVIL;
      }
      // Fixed obstacles
      for (const [key, type] of Object.entries(this.level.fixedTiles)) {
        const [x, y] = key.split(',').map(Number);
        this.grid[y * this.size + x] = type;
      }
    }

    setTile(x, y, tileType) {
      if (x < 0 || x >= this.size || y < 0 || y >= this.size) return false;
      const idx = y * this.size + x;
      // Cannot overwrite spawners, anvils, or walls
      if (this.grid[idx] === TILE.SPAWNER || this.grid[idx] === TILE.ANVIL || this.grid[idx] === TILE.WALL) {
        return false;
      }
      this.grid[idx] = tileType;
      return true;
    }

    step() {
      this.turn++;

      // 1. Spawn new ores from spawners according to intervals
      for (const sp of this.level.spawners) {
        if (this.turn % sp.interval === 0) {
          // Check if spawner tile is clear
          const occupied = this.ores.some(o => o.x === sp.x && o.y === sp.y);
          if (!occupied) {
            this.ores.push(new Ore(++this.oreIdCounter, sp.x, sp.y, sp.startTemp));
          }
        }
      }

      // 2. Move ores on conveyors, spawners, furnaces, and coolers
      const nextPositions = [];
      for (const ore of this.ores) {
        const tile = this.grid[ore.y * this.size + ore.x];
        let nextX = ore.x;
        let nextY = ore.y;

        if (tile === TILE.CONVEYOR_E || tile === TILE.SPAWNER || tile === TILE.FURNACE || tile === TILE.COOLER) {
          nextX++; // conveyors and processing blocks convey right by default
        } else if (tile === TILE.CONVEYOR_S) {
          nextY++;
        } else if (tile === TILE.CONVEYOR_W) {
          nextX--;
        } else if (tile === TILE.CONVEYOR_N) {
          nextY--;
        }

        // Bounds check
        if (nextX >= 0 && nextX < this.size && nextY >= 0 && nextY < this.size) {
          const nextTile = this.grid[nextY * this.size + nextX];
          if (nextTile !== TILE.WALL) {
            nextPositions.push({ ore, nextX, nextY });
            continue;
          }
        }
        nextPositions.push({ ore, nextX: ore.x, nextY: ore.y });
      }

      // 3. Resolve collisions (two ores moving to same cell)
      const posMap = new Map();
      for (const item of nextPositions) {
        const key = `${item.nextX},${item.nextY}`;
        if (!posMap.has(key)) posMap.set(key, []);
        posMap.get(key).push(item.ore);
      }

      for (const item of nextPositions) {
        const key = `${item.nextX},${item.nextY}`;
        if (posMap.get(key).length === 1) {
          item.ore.x = item.nextX;
          item.ore.y = item.nextY;
        } else {
          // Collision: blocked, stay in place
        }
      }

      // 4. Thermodynamic heat transfer on Furnaces and Coolers
      for (const ore of this.ores) {
        const tile = this.grid[ore.y * this.size + ore.x];
        if (tile === TILE.FURNACE) {
          ore.temp += 50;
        } else if (tile === TILE.COOLER) {
          ore.temp = Math.max(0, ore.temp - 40);
        }

        if (ore.temp > 300) {
          ore.meltedDown = true;
        }
      }

      // 5. Check Anvil goal delivery
      const activeOres = [];
      for (const ore of this.ores) {
        let reachedAnvil = false;
        for (const an of this.level.anvils) {
          if (ore.x === an.x && ore.y === an.y) {
            reachedAnvil = true;
            if (ore.temp >= an.minTemp && ore.temp <= an.maxTemp) {
              ore.smelted = true;
              this.smeltedCount++;
            }
            break;
          }
        }
        if (!reachedAnvil && !ore.meltedDown) {
          activeOres.push(ore);
        }
      }
      this.ores = activeOres;

      if (this.smeltedCount >= this.level.anvils.length) {
        this.isSolved = true;
      }
    }
  }

  // Standalone DOM binder
  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', () => {
      const canvas = document.getElementById('mf-canvas');
      if (!canvas) return;

      const ctx = canvas.getContext('2d');
      const engine = new MagmaForgeEngine(0);

      const levelNumEl = document.getElementById('mf-level-num');
      const turnNumEl = document.getElementById('mf-turn-num');
      const smeltedStatEl = document.getElementById('mf-smelted-stat');
      const runBtn = document.getElementById('mf-btn-run');
      const resetBtn = document.getElementById('mf-btn-reset');
      const prevBtn = document.getElementById('mf-btn-prev');
      const nextBtn = document.getElementById('mf-btn-next');

      let currentTool = TILE.CONVEYOR_E;
      let isRunning = false;
      let loopInterval = null;

      const size = engine.size;
      const cellW = canvas.width / size;
      const cellH = canvas.height / size;

      function render() {
        ctx.fillStyle = '#090a0f';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Draw grid tiles
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const tile = engine.grid[y * size + x];
            const px = x * cellW;
            const py = y * cellH;

            ctx.strokeStyle = '#1e2130';
            ctx.strokeRect(px, py, cellW, cellH);

            if (tile === TILE.WALL) {
              ctx.fillStyle = '#1e293b';
              ctx.fillRect(px + 2, py + 2, cellW - 4, cellH - 4);
            } else if (tile === TILE.SPAWNER) {
              ctx.fillStyle = '#0284c7';
              ctx.fillRect(px + 4, py + 4, cellW - 8, cellH - 8);
              ctx.fillStyle = '#fff';
              ctx.font = '10px monospace';
              ctx.fillText('SPAWN', px + 10, py + cellH / 2);
            } else if (tile === TILE.ANVIL) {
              ctx.fillStyle = '#ca8a04';
              ctx.fillRect(px + 4, py + 4, cellW - 8, cellH - 8);
              ctx.fillStyle = '#000';
              ctx.font = '10px monospace';
              ctx.fillText('ANVIL', px + 12, py + cellH / 2);
            } else if (tile === TILE.FURNACE) {
              ctx.fillStyle = 'rgba(239, 68, 68, 0.3)';
              ctx.fillRect(px + 2, py + 2, cellW - 4, cellH - 4);
              ctx.fillStyle = '#ef4444';
              ctx.font = '11px monospace';
              ctx.fillText('+50C', px + 15, py + cellH / 2 + 4);
            } else if (tile === TILE.COOLER) {
              ctx.fillStyle = 'rgba(56, 189, 248, 0.3)';
              ctx.fillRect(px + 2, py + 2, cellW - 4, cellH - 4);
              ctx.fillStyle = '#38bdf8';
              ctx.font = '11px monospace';
              ctx.fillText('-40C', px + 15, py + cellH / 2 + 4);
            } else if (tile >= TILE.CONVEYOR_E && tile <= TILE.CONVEYOR_N) {
              ctx.fillStyle = '#1e293b';
              ctx.fillRect(px + 2, py + 2, cellW - 4, cellH - 4);
              ctx.strokeStyle = '#94a3b8';
              ctx.lineWidth = 2;
              // Direction arrow
              ctx.beginPath();
              const cx = px + cellW / 2;
              const cy = py + cellH / 2;
              if (tile === TILE.CONVEYOR_E) {
                ctx.moveTo(cx - 10, cy); ctx.lineTo(cx + 10, cy);
                ctx.lineTo(cx + 4, cy - 6);
              } else if (tile === TILE.CONVEYOR_S) {
                ctx.moveTo(cx, cy - 10); ctx.lineTo(cx, cy + 10);
                ctx.lineTo(cx - 6, cy + 4);
              } else if (tile === TILE.CONVEYOR_W) {
                ctx.moveTo(cx + 10, cy); ctx.lineTo(cx - 10, cy);
                ctx.lineTo(cx - 4, cy - 6);
              } else if (tile === TILE.CONVEYOR_N) {
                ctx.moveTo(cx, cy + 10); ctx.lineTo(cx, cy - 10);
                ctx.lineTo(cx - 6, cy - 4);
              }
              ctx.stroke();
            }
          }
        }

        // Draw Ores
        for (const ore of engine.ores) {
          const ox = ore.x * cellW + cellW / 2;
          const oy = ore.y * cellH + cellH / 2;

          // Color based on temperature
          let oreColor = '#94a3b8'; // Cold
          if (ore.temp >= 150) oreColor = '#ef4444'; // Red hot
          else if (ore.temp >= 70) oreColor = '#f97316'; // Orange
          else if (ore.temp >= 40) oreColor = '#eab308'; // Yellow

          ctx.fillStyle = oreColor;
          ctx.beginPath();
          ctx.arc(ox, oy, 14, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#000';
          ctx.font = 'bold 9px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`${ore.temp}C`, ox, oy + 3);
        }

        levelNumEl.textContent = engine.levelIndex + 1;
        turnNumEl.textContent = engine.turn;
        smeltedStatEl.textContent = `${engine.smeltedCount} / ${engine.level.anvils.length}`;
      }

      canvas.addEventListener('click', (e) => {
        const rect = canvas.getBoundingClientRect();
        const x = Math.floor((e.clientX - rect.left) / cellW);
        const y = Math.floor((e.clientY - rect.top) / cellH);
        if (engine.setTile(x, y, currentTool)) {
          render();
        }
      });

      document.querySelectorAll('[data-tool]').forEach(btn => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('[data-tool]').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          const tName = btn.getAttribute('data-tool');
          if (tName === 'conveyor_E') currentTool = TILE.CONVEYOR_E;
          else if (tName === 'conveyor_S') currentTool = TILE.CONVEYOR_S;
          else if (tName === 'conveyor_W') currentTool = TILE.CONVEYOR_W;
          else if (tName === 'conveyor_N') currentTool = TILE.CONVEYOR_N;
          else if (tName === 'furnace') currentTool = TILE.FURNACE;
          else if (tName === 'cooler') currentTool = TILE.COOLER;
        });
      });

      runBtn.addEventListener('click', () => {
        if (!isRunning) {
          isRunning = true;
          runBtn.textContent = 'Pause';
          loopInterval = setInterval(() => {
            engine.step();
            render();
            if (engine.isSolved) {
              clearInterval(loopInterval);
              isRunning = false;
              runBtn.textContent = 'Solved!';
            }
          }, 400);
        } else {
          isRunning = false;
          clearInterval(loopInterval);
          runBtn.textContent = 'Run / Step';
        }
      });

      resetBtn.addEventListener('click', () => {
        if (loopInterval) clearInterval(loopInterval);
        isRunning = false;
        runBtn.textContent = 'Run / Step';
        engine.initLevel();
        render();
      });

      prevBtn.addEventListener('click', () => {
        if (engine.levelIndex > 0) {
          engine.levelIndex--;
          engine.initLevel();
          render();
        }
      });

      nextBtn.addEventListener('click', () => {
        if (engine.levelIndex < LEVELS.length - 1) {
          engine.levelIndex++;
          engine.initLevel();
          render();
        }
      });

      render();
    });
  }

  return {
    TILE,
    LEVELS,
    Ore,
    MagmaForgeEngine
  };
});
