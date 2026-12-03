/**
 * Glyph Weaver - Turn-Based Runic Spell-Grid & Combo Chain Tactics
 * 7x7 tactical board with directional conduit runes, amplifier nodes,
 * deterministic BFS wave tracing, enemy construct AI, and undo history.
 */

class RunicGridSolver {
  /**
   * Traces mana flow from source node across 7x7 directional conduit tiles
   * Returns list of activated coordinates and damage multiplier
   */
  static traceFlow(grid, startC = 3, startR = 6) {
    const rows = grid.length;
    const cols = grid[0].length;
    const visited = new Set();
    const activePath = [];
    let multiplier = 1.0;

    // Queue for BFS
    const queue = [{ c: startC, r: startR, dir: 'UP' }];
    visited.add(`${startC},${startR}`);
    activePath.push({ c: startC, r: startR });

    // Direction offsets
    const DIRS = {
      'UP': { dc: 0, dr: -1 },
      'RIGHT': { dc: 1, dr: 0 },
      'DOWN': { dc: 0, dr: 1 },
      'LEFT': { dc: -1, dr: 0 }
    };

    while (queue.length > 0) {
      const cur = queue.shift();
      const tile = grid[cur.r][cur.c];

      if (tile.isAmplifier) {
        multiplier *= 2.0;
      }

      // Check tile outgoing exits based on tile rotation and type
      const exits = RunicGridSolver.getTileExits(tile);
      for (const outDir of exits) {
        const offset = DIRS[outDir];
        const nc = cur.c + offset.dc;
        const nr = cur.r + offset.dr;

        if (nc >= 0 && nc < cols && nr >= 0 && nr < rows) {
          const key = `${nc},${nr}`;
          if (!visited.has(key)) {
            // Check if destination tile accepts flow from opposite direction
            const oppDir = RunicGridSolver.getOppositeDir(outDir);
            const nextTile = grid[nr][nc];
            const nextEntrances = RunicGridSolver.getTileExits(nextTile); // conduits are bidirectional

            if (nextEntrances.includes(oppDir)) {
              visited.add(key);
              activePath.push({ c: nc, r: nr });
              queue.push({ c: nc, r: nr, dir: outDir });
            }
          }
        }
      }
    }

    return { path: activePath, multiplier, pathLength: activePath.length };
  }

  static getOppositeDir(dir) {
    switch (dir) {
      case 'UP': return 'DOWN';
      case 'DOWN': return 'UP';
      case 'LEFT': return 'RIGHT';
      case 'RIGHT': return 'LEFT';
    }
  }

  static getTileExits(tile) {
    // Base exits for straight, bend, or cross
    let base = [];
    if (tile.type === 'STRAIGHT') {
      base = ['UP', 'DOWN'];
    } else if (tile.type === 'BEND') {
      base = ['UP', 'RIGHT'];
    } else if (tile.type === 'TEE') {
      base = ['UP', 'RIGHT', 'LEFT'];
    } else if (tile.type === 'CROSS') {
      base = ['UP', 'RIGHT', 'DOWN', 'LEFT'];
    }

    // Rotate exits by tile.rotation (0, 90, 180, 270)
    const DIR_ORDER = ['UP', 'RIGHT', 'DOWN', 'LEFT'];
    const rotSteps = Math.floor(tile.rotation / 90) % 4;

    return base.map(dir => {
      const idx = DIR_ORDER.indexOf(dir);
      return DIR_ORDER[(idx + rotSteps) % 4];
    });
  }
}

class GlyphWeaverGame {
  constructor(cols = 7, rows = 7) {
    this.cols = cols;
    this.rows = rows;
    this.grid = [];
    this.wave = 1;
    this.maxWaves = 10;
    this.sanctumHp = 100;
    this.mana = 40;
    this.score = 0;
    this.actionPoints = 3;
    this.maxActionPoints = 3;

    this.enemies = []; // { c, r, hp, element }
    this.undoHistory = [];
    this.activeSpellArcs = [];

    this.initBoard();
    this.spawnWave(1);
  }

  initBoard() {
    this.grid = [];
    const types = ['STRAIGHT', 'BEND', 'TEE', 'CROSS'];
    const elements = ['FIRE', 'FROST', 'THUNDER'];

    for (let r = 0; r < this.rows; r++) {
      const row = [];
      for (let c = 0; c < this.cols; c++) {
        const type = types[(c * 3 + r * 5) % types.length];
        const element = elements[(c + r) % elements.length];
        const isAmplifier = (c === 1 && r === 3) || (c === 5 && r === 3);

        row.push({
          type,
          rotation: ((c + r) % 4) * 90,
          element,
          isAmplifier
        });
      }
      this.grid.push(row);
    }
  }

  saveSnapshot() {
    // Clone grid and state for Undo
    const gridClone = this.grid.map(row => row.map(tile => ({ ...tile })));
    const enemiesClone = this.enemies.map(e => ({ ...e }));
    this.undoHistory.push({
      grid: gridClone,
      enemies: enemiesClone,
      actionPoints: this.actionPoints,
      mana: this.mana,
      score: this.score,
      sanctumHp: this.sanctumHp
    });
    if (this.undoHistory.length > 10) this.undoHistory.shift();
  }

  undo() {
    if (this.undoHistory.length === 0) return false;
    const snap = this.undoHistory.pop();
    this.grid = snap.grid;
    this.enemies = snap.enemies;
    this.actionPoints = snap.actionPoints;
    this.mana = snap.mana;
    this.score = snap.score;
    this.sanctumHp = snap.sanctumHp;
    this.activeSpellArcs = [];
    return true;
  }

  rotateTile(c, r) {
    if (this.actionPoints <= 0) return false;
    if (c < 0 || c >= this.cols || r < 0 || r >= this.rows) return false;

    this.saveSnapshot();
    this.actionPoints--;
    this.grid[r][c].rotation = (this.grid[r][c].rotation + 90) % 360;
    return true;
  }

  spawnWave(waveNum) {
    this.wave = waveNum;
    this.enemies = [];
    const count = 3 + waveNum;
    const elements = ['FIRE', 'FROST', 'THUNDER'];

    for (let i = 0; i < count; i++) {
      this.enemies.push({
        id: i + 1,
        c: (i * 2) % this.cols,
        r: Math.floor(i / this.cols),
        hp: 20 + waveNum * 10,
        element: elements[i % elements.length],
        frozen: false
      });
    }
  }

  weaveMana() {
    if (this.mana < 10) return { success: false, damageDealt: 0 };
    this.saveSnapshot();
    this.mana -= 10;

    // Trace from sanctum center source (c=3, r=6)
    const trace = RunicGridSolver.traceFlow(this.grid, 3, 6);
    this.activeSpellArcs = trace.path;

    let damageDealt = 0;
    const baseDamage = 25 * trace.multiplier;

    // Hit all enemies occupying active path tiles
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const hit = trace.path.some(pt => pt.c === e.c && pt.r === e.r);
      if (hit) {
        e.hp -= baseDamage;
        damageDealt += baseDamage;
        if (e.hp <= 0) {
          this.enemies.splice(i, 1);
          this.score += 150 * this.wave;
        }
      }
    }

    // Check wave clear
    if (this.enemies.length === 0) {
      if (this.wave < this.maxWaves) {
        this.spawnWave(this.wave + 1);
        this.actionPoints = this.maxActionPoints;
        this.mana += 20;
      }
    }

    return { success: true, damageDealt, pathLength: trace.pathLength };
  }

  endTurn() {
    this.saveSnapshot();
    // Advance remaining enemies downward
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.frozen) {
        e.frozen = false;
        continue;
      }

      e.r += 1;
      // Reached bottom sanctum
      if (e.r >= this.rows) {
        this.sanctumHp = Math.max(0, this.sanctumHp - 20);
        this.enemies.splice(i, 1);
      }
    }

    this.actionPoints = this.maxActionPoints;
    this.mana = Math.min(100, this.mana + 15);
  }
}

// Browser GUI & Canvas Rendering
if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('glyph-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const game = new GlyphWeaverGame(7, 7);
    const tileSize = canvas.width / 7;

    const waveBadge = document.getElementById('wave-badge');
    const sanctumHpVal = document.getElementById('sanctum-hp');
    const manaVal = document.getElementById('mana-val');
    const scoreVal = document.getElementById('score-val');
    const apVal = document.getElementById('ap-val');

    const btnFire = document.getElementById('btn-fire-chain');
    const btnUndo = document.getElementById('btn-undo');
    const btnEndTurn = document.getElementById('btn-end-turn');
    const btnHelp = document.getElementById('btn-help');
    const btnCloseModal = document.getElementById('btn-close-modal');
    const helpModal = document.getElementById('help-modal');

    function updateHud() {
      if (waveBadge) waveBadge.textContent = `WAVE ${game.wave} / ${game.maxWaves}`;
      if (sanctumHpVal) sanctumHpVal.textContent = `${game.sanctumHp}`;
      if (manaVal) manaVal.textContent = `${game.mana} MP`;
      if (scoreVal) scoreVal.textContent = `${game.score}`;
      if (apVal) apVal.textContent = `${game.actionPoints} / ${game.maxActionPoints}`;
    }

    canvas.addEventListener('click', (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) * (canvas.width / rect.width);
      const y = (e.clientY - rect.top) * (canvas.height / rect.height);
      const c = Math.floor(x / tileSize);
      const r = Math.floor(y / tileSize);

      game.rotateTile(c, r);
      updateHud();
      draw();
    });

    btnFire?.addEventListener('click', () => {
      game.weaveMana();
      updateHud();
      draw();
    });

    btnUndo?.addEventListener('click', () => {
      game.undo();
      updateHud();
      draw();
    });

    btnEndTurn?.addEventListener('click', () => {
      game.endTurn();
      updateHud();
      draw();
    });

    btnHelp?.addEventListener('click', () => {
      if (helpModal) helpModal.style.display = 'flex';
    });
    btnCloseModal?.addEventListener('click', () => {
      if (helpModal) helpModal.style.display = 'none';
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space') {
        game.weaveMana();
        updateHud();
        draw();
      } else if (e.key.toLowerCase() === 'u') {
        game.undo();
        updateHud();
        draw();
      }
    });

    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Draw Grid Tiles
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const tile = game.grid[r][c];
          const x = c * tileSize;
          const y = r * tileSize;

          // Tile Background
          ctx.fillStyle = tile.isAmplifier ? '#2e1065' : '#111422';
          ctx.strokeStyle = '#232840';
          ctx.lineWidth = 1.5;
          ctx.fillRect(x, y, tileSize, tileSize);
          ctx.strokeRect(x, y, tileSize, tileSize);

          // Draw Conduit Pathways
          const exits = RunicGridSolver.getTileExits(tile);
          const cx = x + tileSize / 2;
          const cy = y + tileSize / 2;

          ctx.strokeStyle = tile.element === 'FIRE' ? '#f97316' : (tile.element === 'FROST' ? '#38bdf8' : '#eab308');
          ctx.lineWidth = 4;
          ctx.lineCap = 'round';

          for (const exit of exits) {
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            if (exit === 'UP') ctx.lineTo(cx, y);
            if (exit === 'DOWN') ctx.lineTo(cx, y + tileSize);
            if (exit === 'LEFT') ctx.lineTo(x, cy);
            if (exit === 'RIGHT') ctx.lineTo(x + tileSize, cy);
            ctx.stroke();
          }

          // Center knot
          ctx.fillStyle = ctx.strokeStyle;
          ctx.beginPath();
          ctx.arc(cx, cy, 5, 0, Math.PI * 2);
          ctx.fill();

          // Amplifier diamond
          if (tile.isAmplifier) {
            ctx.strokeStyle = '#c084fc';
            ctx.lineWidth = 2;
            ctx.strokeRect(cx - 10, cy - 10, 20, 20);
          }
        }
      }

      // Draw Active Spell Beam Overlays
      if (game.activeSpellArcs.length > 0) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.lineWidth = 8;
        for (const pt of game.activeSpellArcs) {
          const x = pt.c * tileSize;
          const y = pt.r * tileSize;
          ctx.strokeRect(x + 4, y + 4, tileSize - 8, tileSize - 8);
        }
      }

      // Draw Enemies
      for (const e of game.enemies) {
        const ex = e.c * tileSize + tileSize / 2;
        const ey = e.r * tileSize + tileSize / 2;

        ctx.fillStyle = '#ef4444';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ex, ey, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${Math.round(e.hp)}`, ex, ey + 4);
      }

      // Draw Sanctum Source Core (bottom row c=3)
      const srcX = 3 * tileSize + tileSize / 2;
      const srcY = 6 * tileSize + tileSize / 2;
      ctx.fillStyle = '#a855f7';
      ctx.beginPath();
      ctx.arc(srcX, srcY, 18, 0, Math.PI * 2);
      ctx.fill();
    }

    updateHud();
    draw();
  });
}

// Export for Node testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { RunicGridSolver, GlyphWeaverGame };
}
