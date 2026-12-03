/**
 * assets/js/pathfinding-race-arena.js
 * Multi-Algorithm Pathfinding Race Arena Engine (A*, Dijkstra, Bidirectional BFS, JPS)
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PathfindingArena = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Scratch-built Binary Min-Heap Priority Queue
  class MinHeap {
    constructor(comparator = (a, b) => a.priority - b.priority) {
      this.heap = [];
      this.comparator = comparator;
    }

    size() {
      return this.heap.length;
    }

    isEmpty() {
      return this.heap.length === 0;
    }

    push(item) {
      this.heap.push(item);
      this.bubbleUp(this.heap.length - 1);
    }

    pop() {
      if (this.isEmpty()) return null;
      const top = this.heap[0];
      const bottom = this.heap.pop();
      if (this.heap.length > 0) {
        this.heap[0] = bottom;
        this.bubbleDown(0);
      }
      return top;
    }

    bubbleUp(idx) {
      const element = this.heap[idx];
      while (idx > 0) {
        const parentIdx = Math.floor((idx - 1) / 2);
        const parent = this.heap[parentIdx];
        if (this.comparator(element, parent) < 0) {
          this.heap[idx] = parent;
          this.heap[parentIdx] = element;
          idx = parentIdx;
        } else {
          break;
        }
      }
    }

    bubbleDown(idx) {
      const length = this.heap.length;
      const element = this.heap[idx];

      while (true) {
        const leftIdx = 2 * idx + 1;
        const rightIdx = 2 * idx + 2;
        let swapIdx = null;

        if (leftIdx < length) {
          if (this.comparator(this.heap[leftIdx], element) < 0) {
            swapIdx = leftIdx;
          }
        }

        if (rightIdx < length) {
          if (
            (swapIdx === null && this.comparator(this.heap[rightIdx], element) < 0) ||
            (swapIdx !== null && this.comparator(this.heap[rightIdx], this.heap[leftIdx]) < 0)
          ) {
            swapIdx = rightIdx;
          }
        }

        if (swapIdx === null) break;

        this.heap[idx] = this.heap[swapIdx];
        this.heap[swapIdx] = element;
        idx = swapIdx;
      }
    }
  }

  // Terrain types and movement weights
  const TERRAIN = {
    EMPTY: 0,
    WALL: 1,
    MUD: 2,
    WATER: 3
  };

  const TERRAIN_COST = {
    0: 1, // Empty
    1: Infinity, // Wall
    2: 4, // Mud
    3: 8  // Water
  };

  function manhattanDist(x1, y1, x2, y2) {
    return Math.abs(x1 - x2) + Math.abs(y1 - y2);
  }

  function octileDist(x1, y1, x2, y2) {
    const dx = Math.abs(x1 - x2);
    const dy = Math.abs(y1 - y2);
    return (dx + dy) + (Math.SQRT2 - 2) * Math.min(dx, dy);
  }

  // Grid Grid Graph representation
  class PathGrid {
    constructor(cols = 40, rows = 30) {
      this.cols = cols;
      this.rows = rows;
      this.cells = new Uint8Array(cols * rows); // default empty 0
    }

    getIndex(x, y) {
      return y * this.cols + x;
    }

    inBounds(x, y) {
      return x >= 0 && x < this.cols && y >= 0 && y < this.rows;
    }

    get(x, y) {
      if (!this.inBounds(x, y)) return TERRAIN.WALL;
      return this.cells[this.getIndex(x, y)];
    }

    set(x, y, terrain) {
      if (this.inBounds(x, y)) {
        this.cells[this.getIndex(x, y)] = terrain;
      }
    }

    isWalkable(x, y) {
      return this.get(x, y) !== TERRAIN.WALL;
    }

    getCost(x, y) {
      const t = this.get(x, y);
      return TERRAIN_COST[t] !== undefined ? TERRAIN_COST[t] : 1;
    }
  }

  // Abstract Solver Base for steppable race arena
  class BaseSolver {
    constructor(name, color, grid, start, goal) {
      this.name = name;
      this.color = color;
      this.grid = grid;
      this.start = start;
      this.goal = goal;

      this.frontier = new MinHeap();
      this.visited = new Set();
      this.cameFrom = new Map();
      this.costSoFar = new Map();

      this.nodesExpanded = 0;
      this.maxFrontier = 0;
      this.path = [];
      this.pathCost = 0;
      this.completed = false;
      this.found = false;
    }

    getKey(x, y) {
      return `${x},${y}`;
    }

    reconstructPath(endKey) {
      let cur = endKey;
      const path = [];
      while (cur) {
        const [x, y] = cur.split(',').map(Number);
        path.unshift({ x, y });
        cur = this.cameFrom.get(cur);
      }
      this.path = path;
      this.pathCost = this.costSoFar.get(endKey) || 0;
    }
  }

  // Dijkstra Solver
  class DijkstraSolver extends BaseSolver {
    constructor(grid, start, goal) {
      super('Dijkstra', '#38bdf8', grid, start, goal);
      const startKey = this.getKey(start.x, start.y);
      this.costSoFar.set(startKey, 0);
      this.frontier.push({ x: start.x, y: start.y, priority: 0 });
    }

    step() {
      if (this.completed || this.frontier.isEmpty()) {
        this.completed = true;
        return;
      }

      const current = this.frontier.pop();
      const curKey = this.getKey(current.x, current.y);

      if (this.visited.has(curKey)) return;
      this.visited.add(curKey);
      this.nodesExpanded++;

      if (current.x === this.goal.x && current.y === this.goal.y) {
        this.found = true;
        this.completed = true;
        this.reconstructPath(curKey);
        return;
      }

      const neighbors = [
        { x: current.x + 1, y: current.y },
        { x: current.x - 1, y: current.y },
        { x: current.x, y: current.y + 1 },
        { x: current.x, y: current.y - 1 }
      ];

      for (const n of neighbors) {
        if (!this.grid.isWalkable(n.x, n.y)) continue;
        const nKey = this.getKey(n.x, n.y);
        const newCost = this.costSoFar.get(curKey) + this.grid.getCost(n.x, n.y);

        if (!this.costSoFar.has(nKey) || newCost < this.costSoFar.get(nKey)) {
          this.costSoFar.set(nKey, newCost);
          this.cameFrom.set(nKey, curKey);
          this.frontier.push({ x: n.x, y: n.y, priority: newCost });
        }
      }

      this.maxFrontier = Math.max(this.maxFrontier, this.frontier.size());
    }
  }

  // A* Solver (Heuristic Search)
  class AStarSolver extends BaseSolver {
    constructor(grid, start, goal, heuristic = 'manhattan') {
      super('A* (' + heuristic + ')', '#22c55e', grid, start, goal);
      this.heuristic = heuristic === 'octile' ? octileDist : manhattanDist;
      const startKey = this.getKey(start.x, start.y);
      this.costSoFar.set(startKey, 0);
      const h = this.heuristic(start.x, start.y, goal.x, goal.y);
      this.frontier.push({ x: start.x, y: start.y, priority: h });
    }

    step() {
      if (this.completed || this.frontier.isEmpty()) {
        this.completed = true;
        return;
      }

      const current = this.frontier.pop();
      const curKey = this.getKey(current.x, current.y);

      if (this.visited.has(curKey)) return;
      this.visited.add(curKey);
      this.nodesExpanded++;

      if (current.x === this.goal.x && current.y === this.goal.y) {
        this.found = true;
        this.completed = true;
        this.reconstructPath(curKey);
        return;
      }

      const neighbors = [
        { x: current.x + 1, y: current.y },
        { x: current.x - 1, y: current.y },
        { x: current.x, y: current.y + 1 },
        { x: current.x, y: current.y - 1 }
      ];

      for (const n of neighbors) {
        if (!this.grid.isWalkable(n.x, n.y)) continue;
        const nKey = this.getKey(n.x, n.y);
        const newCost = this.costSoFar.get(curKey) + this.grid.getCost(n.x, n.y);

        if (!this.costSoFar.has(nKey) || newCost < this.costSoFar.get(nKey)) {
          this.costSoFar.set(nKey, newCost);
          const priority = newCost + this.heuristic(n.x, n.y, this.goal.x, this.goal.y);
          this.cameFrom.set(nKey, curKey);
          this.frontier.push({ x: n.x, y: n.y, priority });
        }
      }

      this.maxFrontier = Math.max(this.maxFrontier, this.frontier.size());
    }
  }

  // Jump Point Search (JPS) for fast grid propagation
  class JpsSolver extends BaseSolver {
    constructor(grid, start, goal) {
      super('JPS (Pruned)', '#eab308', grid, start, goal);
      const startKey = this.getKey(start.x, start.y);
      this.costSoFar.set(startKey, 0);
      this.frontier.push({ x: start.x, y: start.y, priority: manhattanDist(start.x, start.y, goal.x, goal.y) });
    }

    jump(x, y, dx, dy) {
      const nextX = x + dx;
      const nextY = y + dy;

      if (!this.grid.isWalkable(nextX, nextY)) return null;
      if (nextX === this.goal.x && nextY === this.goal.y) return { x: nextX, y: nextY };

      // Forced neighbor check
      if (dx !== 0) {
        if (
          (!this.grid.isWalkable(nextX, nextY + 1) && this.grid.isWalkable(nextX + dx, nextY + 1)) ||
          (!this.grid.isWalkable(nextX, nextY - 1) && this.grid.isWalkable(nextX + dx, nextY - 1))
        ) {
          return { x: nextX, y: nextY };
        }
      } else if (dy !== 0) {
        if (
          (!this.grid.isWalkable(nextX + 1, nextY) && this.grid.isWalkable(nextX + 1, nextY + dy)) ||
          (!this.grid.isWalkable(nextX - 1, nextY) && this.grid.isWalkable(nextX - 1, nextY + dy))
        ) {
          return { x: nextX, y: nextY };
        }
      }

      return this.jump(nextX, nextY, dx, dy);
    }

    step() {
      if (this.completed || this.frontier.isEmpty()) {
        this.completed = true;
        return;
      }

      const current = this.frontier.pop();
      const curKey = this.getKey(current.x, current.y);

      if (this.visited.has(curKey)) return;
      this.visited.add(curKey);
      this.nodesExpanded++;

      if (current.x === this.goal.x && current.y === this.goal.y) {
        this.found = true;
        this.completed = true;
        this.reconstructPath(curKey);
        return;
      }

      const directions = [
        { dx: 1, dy: 0 },
        { dx: -1, dy: 0 },
        { dx: 0, dy: 1 },
        { dx: 0, dy: -1 }
      ];

      for (const d of directions) {
        const jPoint = this.jump(current.x, current.y, d.dx, d.dy);
        if (jPoint) {
          const jKey = this.getKey(jPoint.x, jPoint.y);
          const stepDist = Math.abs(jPoint.x - current.x) + Math.abs(jPoint.y - current.y);
          const newCost = this.costSoFar.get(curKey) + stepDist;

          if (!this.costSoFar.has(jKey) || newCost < this.costSoFar.get(jKey)) {
            this.costSoFar.set(jKey, newCost);
            this.cameFrom.set(jKey, curKey);
            const priority = newCost + manhattanDist(jPoint.x, jPoint.y, this.goal.x, this.goal.y);
            this.frontier.push({ x: jPoint.x, y: jPoint.y, priority });
          }
        }
      }

      this.maxFrontier = Math.max(this.maxFrontier, this.frontier.size());
    }
  }

  function initWorkbench(containerId) {
    if (typeof document === 'undefined') return null;
    const container = document.getElementById(containerId);
    if (!container) return null;

    container.innerHTML = `
      <div class="pfa-workbench">
        <div class="pfa-header">
          <div class="pfa-title">Pathfinding Algorithm Race Arena</div>
        </div>
        <div class="pfa-arena-grid">
          <div class="pfa-canvas-box">
            <canvas id="pfa-canvas" width="640" height="480" class="pfa-canvas"></canvas>
          </div>
          <div class="pfa-controls-panel">
            <div class="pfa-card">
              <div class="pfa-card-title">Terrain Brush</div>
              <div class="pfa-brush-row">
                <button class="pfa-btn active" data-brush="1">Wall</button>
                <button class="pfa-btn" data-brush="2">Mud (Cost 4)</button>
                <button class="pfa-btn" data-brush="3">Water (Cost 8)</button>
                <button class="pfa-btn" data-brush="0">Erase</button>
              </div>
            </div>
            <div class="pfa-card">
              <div class="pfa-card-title">Race Controls</div>
              <div class="pfa-brush-row">
                <button class="pfa-btn pfa-btn-primary" id="pfa-btn-race">Start Race</button>
                <button class="pfa-btn" id="pfa-btn-clear">Clear Grid</button>
              </div>
            </div>
            <div class="pfa-card">
              <div class="pfa-card-title">Scoreboard & Telemetry</div>
              <table class="pfa-scoreboard-table">
                <thead>
                  <tr>
                    <th>Solver</th>
                    <th>Visited</th>
                    <th>Cost</th>
                  </tr>
                </thead>
                <tbody id="pfa-scoreboard"></tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    `;

    const canvas = container.querySelector('#pfa-canvas');
    const ctx = canvas.getContext('2d');
    const scoreboard = container.querySelector('#pfa-scoreboard');
    const raceBtn = container.querySelector('#pfa-btn-race');
    const clearBtn = container.querySelector('#pfa-btn-clear');

    const cols = 32;
    const rows = 24;
    const cellW = canvas.width / cols;
    const cellH = canvas.height / rows;

    const grid = new PathGrid(cols, rows);
    const start = { x: 2, y: 2 };
    const goal = { x: cols - 3, y: rows - 3 };

    let currentBrush = TERRAIN.WALL;
    let solvers = [
      new DijkstraSolver(grid, start, goal),
      new AStarSolver(grid, start, goal, 'manhattan'),
      new JpsSolver(grid, start, goal)
    ];

    let isRacing = false;
    let animId = null;

    function render() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Draw grid cells
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const t = grid.get(x, y);
          if (t === TERRAIN.WALL) ctx.fillStyle = '#1e293b';
          else if (t === TERRAIN.MUD) ctx.fillStyle = '#854d0e';
          else if (t === TERRAIN.WATER) ctx.fillStyle = '#0369a1';
          else ctx.fillStyle = '#0b0f19';

          ctx.fillRect(x * cellW, y * cellH, cellW - 1, cellH - 1);
        }
      }

      // Draw visited nodes per solver with opacity overlays
      for (const solver of solvers) {
        ctx.fillStyle = solver.color;
        ctx.globalAlpha = 0.25;
        for (const key of solver.visited) {
          const [x, y] = key.split(',').map(Number);
          ctx.fillRect(x * cellW, y * cellH, cellW - 1, cellH - 1);
        }
        ctx.globalAlpha = 1.0;

        // Draw final path
        if (solver.path.length > 0) {
          ctx.strokeStyle = solver.color;
          ctx.lineWidth = 3;
          ctx.beginPath();
          for (let i = 0; i < solver.path.length; i++) {
            const p = solver.path[i];
            const px = p.x * cellW + cellW / 2;
            const py = p.y * cellH + cellH / 2;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
      }

      // Draw start and goal
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(start.x * cellW, start.y * cellH, cellW - 1, cellH - 1);

      ctx.fillStyle = '#ef4444';
      ctx.fillRect(goal.x * cellW, goal.y * cellH, cellW - 1, cellH - 1);

      updateScoreboard();
    }

    function updateScoreboard() {
      scoreboard.innerHTML = solvers.map(s => `
        <tr>
          <td><span class="pfa-color-dot" style="background:${s.color};"></span>${s.name}</td>
          <td>${s.nodesExpanded}</td>
          <td>${s.found ? s.pathCost : (s.completed ? 'Unreachable' : 'Racing')}</td>
        </tr>
      `).join('');
    }

    function loop() {
      if (isRacing) {
        let allCompleted = true;
        for (const s of solvers) {
          if (!s.completed) {
            for (let k = 0; k < 2; k++) s.step();
            allCompleted = false;
          }
        }
        render();
        if (allCompleted) isRacing = false;
      }
      animId = requestAnimationFrame(loop);
    }

    // Brush selection
    container.querySelectorAll('[data-brush]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        container.querySelectorAll('[data-brush]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentBrush = parseInt(btn.getAttribute('data-brush'), 10);
      });
    });

    let isDrawing = false;
    canvas.addEventListener('mousedown', (e) => {
      isDrawing = true;
      paintCell(e);
    });
    window.addEventListener('mouseup', () => { isDrawing = false; });
    canvas.addEventListener('mousemove', (e) => {
      if (isDrawing) paintCell(e);
    });

    function paintCell(e) {
      const rect = canvas.getBoundingClientRect();
      const x = Math.floor((e.clientX - rect.left) / cellW);
      const y = Math.floor((e.clientY - rect.top) / cellH);
      if ((x === start.x && y === start.y) || (x === goal.x && y === goal.y)) return;
      grid.set(x, y, currentBrush);
      render();
    }

    raceBtn.addEventListener('click', () => {
      solvers = [
        new DijkstraSolver(grid, start, goal),
        new AStarSolver(grid, start, goal, 'manhattan'),
        new JpsSolver(grid, start, goal)
      ];
      isRacing = true;
    });

    clearBtn.addEventListener('click', () => {
      grid.cells.fill(0);
      solvers = [
        new DijkstraSolver(grid, start, goal),
        new AStarSolver(grid, start, goal, 'manhattan'),
        new JpsSolver(grid, start, goal)
      ];
      isRacing = false;
      render();
    });

    render();
    animId = requestAnimationFrame(loop);

    return {
      grid,
      solvers,
      destroy: () => {
        if (animId) cancelAnimationFrame(animId);
      }
    };
  }

  return {
    MinHeap,
    TERRAIN,
    TERRAIN_COST,
    PathGrid,
    DijkstraSolver,
    AStarSolver,
    JpsSolver,
    initWorkbench
  };
});
