/**
 * assets/js/bsp-dungeon-fov.js
 * Procedural BSP Dungeon & Cave Hybrid Generator with Recursive Shadowcasting FOV
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BspDungeonFov = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Seeded Pseudo-Random Number Generator (PRNG - Mulberry32)
  function createPrng(seed = 12345) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const TILE = {
    WALL: 0,
    FLOOR: 1,
    DOOR: 2,
    CORRIDOR: 3
  };

  // BSP Dungeon Leaf Node
  class BspNode {
    constructor(x, y, w, h) {
      this.x = x;
      this.y = y;
      this.w = w;
      this.h = h;
      this.left = null;
      this.right = null;
      this.room = null; // { x, y, w, h }
    }

    split(minSize = 7, randFn = Math.random) {
      if (this.left || this.right) return false;

      // Determine split direction based on aspect ratio or random
      let splitH = randFn() > 0.5;
      if (this.w > this.h && this.w / this.h >= 1.25) splitH = false;
      else if (this.h > this.w && this.h / this.w >= 1.25) splitH = true;

      const max = (splitH ? this.h : this.w) - minSize;
      if (max <= minSize) return false;

      const splitPos = Math.floor(minSize + randFn() * (max - minSize));

      if (splitH) {
        this.left = new BspNode(this.x, this.y, this.w, splitPos);
        this.right = new BspNode(this.x, this.y + splitPos, this.w, this.h - splitPos);
      } else {
        this.left = new BspNode(this.x, this.y, splitPos, this.h);
        this.right = new BspNode(this.x + splitPos, this.y, this.w - splitPos, this.h);
      }
      return true;
    }

    createRooms(minRoom = 4, randFn = Math.random) {
      if (this.left || this.right) {
        if (this.left) this.left.createRooms(minRoom, randFn);
        if (this.right) this.right.createRooms(minRoom, randFn);
      } else {
        const roomW = Math.max(minRoom, Math.floor(minRoom + randFn() * (this.w - minRoom - 2)));
        const roomH = Math.max(minRoom, Math.floor(minRoom + randFn() * (this.h - minRoom - 2)));
        const roomX = this.x + Math.floor(1 + randFn() * (this.w - roomW - 2));
        const roomY = this.y + Math.floor(1 + randFn() * (this.h - roomH - 2));
        this.room = { x: roomX, y: roomY, w: roomW, h: roomH };
      }
    }

    getRooms() {
      if (this.room) return [this.room];
      let rooms = [];
      if (this.left) rooms = rooms.concat(this.left.getRooms());
      if (this.right) rooms = rooms.concat(this.right.getRooms());
      return rooms;
    }
  }

  // Dungeon Generator
  class DungeonGenerator {
    constructor(cols = 50, rows = 40, seed = 12345) {
      this.cols = cols;
      this.rows = rows;
      this.seed = seed;
      this.grid = new Uint8Array(cols * rows); // default walls 0
      this.rooms = [];
      this.explored = new Uint8Array(cols * rows); // fog of war
      this.visible = new Uint8Array(cols * rows);
      this.playerPos = { x: 0, y: 0 };
    }

    getIndex(x, y) {
      return y * this.cols + x;
    }

    inBounds(x, y) {
      return x >= 0 && x < this.cols && y >= 0 && y < this.rows;
    }

    generate(iterations = 4) {
      const rand = createPrng(this.seed);
      this.grid.fill(TILE.WALL);
      this.explored.fill(0);
      this.visible.fill(0);

      const root = new BspNode(0, 0, this.cols, this.rows);
      const leaves = [root];

      for (let i = 0; i < iterations; i++) {
        const count = leaves.length;
        for (let j = 0; j < count; j++) {
          const leaf = leaves[j];
          if (!leaf.left && !leaf.right) {
            if (leaf.split(7, rand)) {
              leaves.push(leaf.left);
              leaves.push(leaf.right);
            }
          }
        }
      }

      root.createRooms(4, rand);
      this.rooms = root.getRooms();

      // Carve rooms
      for (const r of this.rooms) {
        for (let y = r.y; y < r.y + r.h; y++) {
          for (let x = r.x; x < r.x + r.w; x++) {
            if (this.inBounds(x, y)) {
              this.grid[this.getIndex(x, y)] = TILE.FLOOR;
            }
          }
        }
      }

      // Connect rooms via L-shaped corridors
      for (let i = 0; i < this.rooms.length - 1; i++) {
        const r1 = this.rooms[i];
        const r2 = this.rooms[i + 1];
        const cx1 = Math.floor(r1.x + r1.w / 2);
        const cy1 = Math.floor(r1.y + r1.h / 2);
        const cx2 = Math.floor(r2.x + r2.w / 2);
        const cy2 = Math.floor(r2.y + r2.h / 2);

        this.carveCorridor(cx1, cy1, cx2, cy2);
      }

      // Set spawn position to center of first room
      if (this.rooms.length > 0) {
        this.playerPos = {
          x: Math.floor(this.rooms[0].x + this.rooms[0].w / 2),
          y: Math.floor(this.rooms[0].y + this.rooms[0].h / 2)
        };
      }

      this.updateFov(this.playerPos.x, this.playerPos.y, 8);
    }

    carveCorridor(x1, y1, x2, y2) {
      // Horizontal then Vertical
      let cx = x1;
      let cy = y1;
      while (cx !== x2) {
        if (this.inBounds(cx, cy)) this.grid[this.getIndex(cx, cy)] = TILE.CORRIDOR;
        cx += cx < x2 ? 1 : -1;
      }
      while (cy !== y2) {
        if (this.inBounds(cx, cy)) this.grid[this.getIndex(cx, cy)] = TILE.CORRIDOR;
        cy += cy < y2 ? 1 : -1;
      }
    }

    // Symmetric 8-octant Recursive Shadowcasting Field of View
    updateFov(originX, originY, radius = 8) {
      this.visible.fill(0);
      this.visible[this.getIndex(originX, originY)] = 1;
      this.explored[this.getIndex(originX, originY)] = 1;

      for (let octant = 0; octant < 8; octant++) {
        this.castLight(originX, originY, 1, 1.0, 0.0, radius, octant);
      }
    }

    castLight(cx, cy, row, startSlope, endSlope, radius, octant) {
      if (startSlope < endSlope) return;

      const transforms = [
        [1, 0, 0, 1],   // Octant 0
        [0, 1, 1, 0],   // Octant 1
        [0, -1, 1, 0],  // Octant 2
        [-1, 0, 0, 1],  // Octant 3
        [-1, 0, 0, -1], // Octant 4
        [0, -1, -1, 0], // Octant 5
        [0, 1, -1, 0],  // Octant 6
        [1, 0, 0, -1]   // Octant 7
      ];
      const [xx, xy, yx, yy] = transforms[octant];

      let blocked = false;
      let newStart = 0;

      for (let dist = row; dist <= radius && !blocked; dist++) {
        let deltaY = -dist;
        for (let deltaX = -dist; deltaX <= 0; deltaX++) {
          const currentX = cx + deltaX * xx + deltaY * xy;
          const currentY = cy + deltaX * yx + deltaY * yy;

          const lSlope = (deltaX - 0.5) / (deltaY + 0.5);
          const rSlope = (deltaX + 0.5) / (deltaY - 0.5);

          if (startSlope < rSlope) continue;
          else if (endSlope > lSlope) break;

          if (this.inBounds(currentX, currentY)) {
            const d2 = deltaX * deltaX + deltaY * deltaY;
            if (d2 <= radius * radius) {
              const idx = this.getIndex(currentX, currentY);
              this.visible[idx] = 1;
              this.explored[idx] = 1;
            }

            const isOpaque = this.grid[this.getIndex(currentX, currentY)] === TILE.WALL;

            if (blocked) {
              if (isOpaque) {
                newStart = rSlope;
                continue;
              } else {
                blocked = false;
                startSlope = newStart;
              }
            } else {
              if (isOpaque && dist < radius) {
                blocked = true;
                this.castLight(cx, cy, dist + 1, startSlope, lSlope, radius, octant);
                newStart = rSlope;
              }
            }
          }
        }
      }
    }

    movePlayer(dx, dy, radius = 8) {
      const nextX = this.playerPos.x + dx;
      const nextY = this.playerPos.y + dy;
      if (this.inBounds(nextX, nextY) && this.grid[this.getIndex(nextX, nextY)] !== TILE.WALL) {
        this.playerPos.x = nextX;
        this.playerPos.y = nextY;
        this.updateFov(nextX, nextY, radius);
        return true;
      }
      return false;
    }

    exportAscii() {
      let ascii = '';
      for (let y = 0; y < this.rows; y++) {
        let rowStr = '';
        for (let x = 0; x < this.cols; x++) {
          if (x === this.playerPos.x && y === this.playerPos.y) rowStr += '@';
          else {
            const t = this.grid[this.getIndex(x, y)];
            rowStr += t === TILE.WALL ? '#' : '.';
          }
        }
        ascii += rowStr + '\n';
      }
      return ascii;
    }
  }

  function initWorkbench(containerId) {
    if (typeof document === 'undefined') return null;
    const container = document.getElementById(containerId);
    if (!container) return null;

    container.innerHTML = `
      <div class="bsp-workbench">
        <div class="bsp-header">
          <div class="bsp-title">BSP Dungeon Generator & Shadowcasting FOV</div>
        </div>
        <div class="bsp-grid">
          <div class="bsp-canvas-box">
            <canvas id="bsp-canvas" width="560" height="448" class="bsp-canvas"></canvas>
            <div style="font-size:0.75rem; color:#64748b; font-family:monospace; padding:0.4rem 0;">
              Use WASD / Arrow Keys to move explorer @
            </div>
          </div>
          <div class="bsp-controls">
            <div class="bsp-card">
              <div class="bsp-card-title">Generation Settings</div>
              <div class="bsp-group">
                <label>RNG Seed</label>
                <input type="text" id="bsp-seed-input" value="42042">
              </div>
              <div class="bsp-group">
                <label>FOV Vision Radius <span id="bsp-fov-val">8</span></label>
                <input type="range" id="bsp-fov-range" min="3" max="15" value="8" step="1">
              </div>
              <div class="bsp-btn-row">
                <button class="bsp-btn bsp-btn-primary" id="bsp-btn-regen">Regenerate Dungeon</button>
                <button class="bsp-btn" id="bsp-btn-toggle-fog">Toggle Fog of War</button>
              </div>
            </div>
            <div class="bsp-card">
              <div class="bsp-card-title">Dungeon Telemetry</div>
              <div style="font-family:monospace; font-size:0.75rem; line-height:1.6;" id="bsp-telemetry">
                Rooms: 0 | Seed: 42042
              </div>
              <button class="bsp-btn" id="bsp-btn-export" style="margin-top:0.4rem;">Log ASCII Map to Console</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const canvas = container.querySelector('#bsp-canvas');
    const ctx = canvas.getContext('2d');
    const seedInput = container.querySelector('#bsp-seed-input');
    const fovRange = container.querySelector('#bsp-fov-range');
    const fovVal = container.querySelector('#bsp-fov-val');
    const regenBtn = container.querySelector('#bsp-btn-regen');
    const toggleFogBtn = container.querySelector('#bsp-btn-toggle-fog');
    const exportBtn = container.querySelector('#bsp-btn-export');
    const teleEl = container.querySelector('#bsp-telemetry');

    const cols = 40;
    const rows = 32;
    const cellW = canvas.width / cols;
    const cellH = canvas.height / rows;

    let showFog = true;
    let dungeon = new DungeonGenerator(cols, rows, 42042);
    dungeon.generate(4);

    function render() {
      ctx.fillStyle = '#05070a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const idx = dungeon.getIndex(x, y);
          const isVis = dungeon.visible[idx] === 1;
          const isExp = dungeon.explored[idx] === 1;

          if (showFog && !isExp) continue; // Unexplored pitch black

          const tile = dungeon.grid[idx];
          if (tile === TILE.WALL) {
            ctx.fillStyle = isVis ? '#334155' : '#1e293b';
          } else {
            ctx.fillStyle = isVis ? '#475569' : '#0f172a';
          }

          ctx.fillRect(x * cellW, y * cellH, cellW - 0.5, cellH - 0.5);
        }
      }

      // Draw player avatar
      const px = dungeon.playerPos.x * cellW + cellW / 2;
      const py = dungeon.playerPos.y * cellH + cellH / 2;
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(px, py, Math.min(cellW, cellH) * 0.4, 0, Math.PI * 2);
      ctx.fill();

      teleEl.innerHTML = `Rooms: ${dungeon.rooms.length}<br>Seed: ${dungeon.seed}<br>Player: (${dungeon.playerPos.x}, ${dungeon.playerPos.y})`;
    }

    regenBtn.addEventListener('click', () => {
      const seedNum = parseInt(seedInput.value, 10) || 12345;
      dungeon = new DungeonGenerator(cols, rows, seedNum);
      dungeon.generate(4);
      render();
    });

    toggleFogBtn.addEventListener('click', () => {
      showFog = !showFog;
      render();
    });

    fovRange.addEventListener('input', (e) => {
      const rad = parseInt(e.target.value, 10);
      fovVal.textContent = rad;
      dungeon.updateFov(dungeon.playerPos.x, dungeon.playerPos.y, rad);
      render();
    });

    exportBtn.addEventListener('click', () => {
      console.log(dungeon.exportAscii());
    });

    window.addEventListener('keydown', (e) => {
      const rad = parseInt(fovRange.value, 10);
      let moved = false;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') moved = dungeon.movePlayer(0, -1, rad);
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') moved = dungeon.movePlayer(0, 1, rad);
      else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') moved = dungeon.movePlayer(-1, 0, rad);
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') moved = dungeon.movePlayer(1, 0, rad);
      if (moved) render();
    });

    render();

    return {
      dungeon
    };
  }

  return {
    createPrng,
    TILE,
    BspNode,
    DungeonGenerator,
    initWorkbench
  };
});

/* Issue #4367: Safe HTML Escaping Utility (XSS Defense) */
(function initEscapeHelper_4367() {
  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }
  if (typeof globalThis !== "undefined") globalThis.__avEscapeHtml_4367 = escapeHtml;
})();

/* Issue #4378: Debug-Gated Runtime Diagnostic Logger */
(function initDebugLogger_4378() {
  function debugLog() {
    if (typeof globalThis !== "undefined" && globalThis.__AV_DEBUG__) {
      console.log.apply(console, arguments);
    }
  }
  if (typeof globalThis !== "undefined") globalThis.__avDebugLog_4378 = debugLog;
})();
