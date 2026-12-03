/**
 * Tide Sculptor - Coastal Wave-Breaker & Erosion Defense Sandbox
 * Implements a 2D shallow-water wave equation heightfield solver with
 * reflection off angled barriers, energy dissipation over reefs,
 * harbor infrastructure defense, and 10 storm scenarios.
 */

class WaveHeightfieldSolver {
  constructor(cols = 72, rows = 48, c = 0.45, damping = 0.985) {
    this.cols = cols;
    this.rows = rows;
    this.c = c; // Wave propagation speed coefficient
    this.damping = damping;

    // Dual height buffers for wave equation: h_next = 2*h - h_prev + c^2 * laplacian(h)
    this.h = new Float32Array(cols * rows);
    this.hPrev = new Float32Array(cols * rows);
    this.dampingMap = new Float32Array(cols * rows); // Per-cell dissipation (reefs, sand)
    this.solidMap = new Uint8Array(cols * rows);     // 1 for solid walls, 2 for land/harbor

    this.initMaps();
  }

  initMaps() {
    this.h.fill(0);
    this.hPrev.fill(0);
    this.dampingMap.fill(this.damping);
    this.solidMap.fill(0);
  }

  idx(c, r) {
    return r * this.cols + c;
  }

  addImpulse(col, row, amplitude) {
    if (col >= 0 && col < this.cols && row >= 0 && row < this.rows) {
      this.h[this.idx(col, row)] += amplitude;
    }
  }

  setBarrier(col, row, type) {
    if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) return;
    const i = this.idx(col, row);
    if (type === 'SEAWALL') {
      this.solidMap[i] = 1;
      this.dampingMap[i] = 0.99; // Perfect reflective bounce
    } else if (type === 'REEF') {
      this.solidMap[i] = 0;
      this.dampingMap[i] = 0.70; // High friction energy dissipation
    } else if (type === 'GATE') {
      this.solidMap[i] = 1;
      this.dampingMap[i] = 0.95;
    } else if (type === 'NONE') {
      this.solidMap[i] = 0;
      this.dampingMap[i] = this.damping;
    }
  }

  step() {
    const cSq = this.c * this.c;
    const cols = this.cols;
    const rows = this.rows;

    for (let r = 1; r < rows - 1; r++) {
      for (let c = 1; c < cols - 1; c++) {
        const i = r * cols + c;

        // Skip calculations inside solid walls
        if (this.solidMap[i] === 1) {
          this.h[i] = 0;
          this.hPrev[i] = 0;
          continue;
        }

        // Discrete Laplacian with boundary reflection
        const left = this.solidMap[i - 1] === 1 ? this.h[i] : this.h[i - 1];
        const right = this.solidMap[i + 1] === 1 ? this.h[i] : this.h[i + 1];
        const up = this.solidMap[i - cols] === 1 ? this.h[i] : this.h[i - cols];
        const down = this.solidMap[i + cols] === 1 ? this.h[i] : this.h[i + cols];

        const laplacian = left + right + up + down - 4 * this.h[i];
        const d = this.dampingMap[i];

        // Wave step
        const hNext = (2 * this.h[i] - this.hPrev[i] + cSq * laplacian) * d;
        this.hPrev[i] = this.h[i];
        this.h[i] = hNext;
      }
    }
  }

  computeHarborEnergy(harborCols, harborRows) {
    let energy = 0;
    for (const r of harborRows) {
      for (const c of harborCols) {
        const val = this.h[this.idx(c, r)];
        energy += val * val;
      }
    }
    return energy;
  }
}

const TIDE_SCENARIOS = [
  { id: 1, name: 'Bay of Shoals', budget: 1500, waveAmp: 2.5, period: 35 },
  { id: 2, name: 'Crescent Harbor', budget: 1800, waveAmp: 3.0, period: 30 },
  { id: 3, name: 'Twin Spit Estuary', budget: 2000, waveAmp: 3.5, period: 28 },
  { id: 4, name: 'Pelican Reef Sound', budget: 2200, waveAmp: 4.0, period: 25 },
  { id: 5, name: 'Outer Barrier Inlet', budget: 2500, waveAmp: 4.5, period: 22 },
  { id: 6, name: 'Storm Surge Anchorage', budget: 2800, waveAmp: 5.0, period: 20 },
  { id: 7, name: 'Typhoon narrows', budget: 3000, waveAmp: 5.5, period: 18 },
  { id: 8, name: 'Cyclone Marina', budget: 3200, waveAmp: 6.0, period: 16 },
  { id: 9, name: 'Gale-Force Headland', budget: 3500, waveAmp: 6.5, period: 15 },
  { id: 10, name: 'Superstorm Bastion', budget: 4000, waveAmp: 7.0, period: 14 }
];

class TideSculptorGame {
  constructor(canvasWidth = 720, canvasHeight = 480) {
    this.width = canvasWidth;
    this.height = canvasHeight;
    this.cols = 72;
    this.rows = 48;
    this.cellW = canvasWidth / this.cols;
    this.cellH = canvasHeight / this.rows;

    this.solver = new WaveHeightfieldSolver(this.cols, this.rows);
    this.scenarioIndex = 0;
    this.selectedTool = 'SEAWALL';
    this.budget = 1500;
    this.harborIntegrity = 100;
    this.isSurgeActive = false;
    this.surgeTimer = 0;

    // Harbor area coordinates (bottom right quadrant)
    this.harborCols = [];
    this.harborRows = [];
    for (let c = 52; c < 70; c++) this.harborCols.push(c);
    for (let r = 28; r < 46; r++) this.harborRows.push(r);

    // Structure list for rendering
    this.structures = [];

    this.initScenario(0);
  }

  initScenario(idx) {
    this.scenarioIndex = idx;
    const scen = TIDE_SCENARIOS[idx];
    this.budget = scen.budget;
    this.harborIntegrity = 100;
    this.isSurgeActive = false;
    this.surgeTimer = 0;
    this.structures = [];
    this.solver.initMaps();

    // Mark land tiles on far right and bottom
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (c >= 68 || r >= 44) {
          this.solver.solidMap[this.solver.idx(c, r)] = 2; // Land
        }
      }
    }
  }

  placeStructure(col, row, type) {
    const costs = { 'SEAWALL': 120, 'REEF': 80, 'GATE': 250 };
    const cost = costs[type] || 0;
    if (this.budget < cost) return false;

    // Check bounds
    if (col < 2 || col >= this.cols - 4 || row < 2 || row >= this.rows - 4) return false;

    this.budget -= cost;
    this.solver.setBarrier(col, row, type);
    this.structures.push({ col, row, type });
    return true;
  }

  step() {
    const scen = TIDE_SCENARIOS[this.scenarioIndex];

    if (this.isSurgeActive) {
      this.surgeTimer++;
      // Spawn incoming storm wave fronts on left edge
      if (this.surgeTimer % scen.period === 0) {
        for (let r = 4; r < this.rows - 4; r++) {
          this.solver.addImpulse(2, r, scen.waveAmp);
        }
      }

      this.solver.step();

      // Check wave impact on harbor
      const energy = this.solver.computeHarborEnergy(this.harborCols, this.harborRows);
      if (energy > 2.0) {
        this.harborIntegrity = Math.max(0, this.harborIntegrity - energy * 0.05);
      }
    } else {
      this.solver.step();
    }
  }
}

// Browser GUI & Canvas Rendering
if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('tide-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const game = new TideSculptorGame(canvas.width, canvas.height);

    const scenarioBadge = document.getElementById('scenario-badge');
    const integrityVal = document.getElementById('integrity-val');
    const energyVal = document.getElementById('energy-val');
    const budgetVal = document.getElementById('budget-val');
    const btnSurge = document.getElementById('btn-surge');
    const btnReset = document.getElementById('btn-reset');
    const btnHelp = document.getElementById('btn-help');
    const btnCloseModal = document.getElementById('btn-close-modal');
    const helpModal = document.getElementById('help-modal');

    const btnPrev = document.getElementById('btn-prev-scenario');
    const btnNext = document.getElementById('btn-next-scenario');
    const toolCards = document.querySelectorAll('.tool-card');

    function updateHud() {
      const scen = TIDE_SCENARIOS[game.scenarioIndex];
      if (scenarioBadge) scenarioBadge.textContent = `SCENARIO ${scen.id} / ${TIDE_SCENARIOS.length} (${scen.name})`;
      if (integrityVal) integrityVal.textContent = `${Math.round(game.harborIntegrity)}%`;
      if (budgetVal) budgetVal.textContent = `$${game.budget}`;
      if (energyVal) {
        const e = game.solver.computeHarborEnergy(game.harborCols, game.harborRows);
        energyVal.textContent = `${e.toFixed(1)} kJ`;
      }

      if (btnSurge) {
        btnSurge.textContent = game.isSurgeActive ? 'PAUSE SURGE' : 'TRIGGER SURGE';
      }
    }

    toolCards.forEach(card => {
      card.addEventListener('click', () => {
        toolCards.forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        game.selectedTool = card.dataset.type;
      });
    });

    btnSurge?.addEventListener('click', () => {
      game.isSurgeActive = !game.isSurgeActive;
      updateHud();
    });

    btnReset?.addEventListener('click', () => {
      game.initScenario(game.scenarioIndex);
      updateHud();
    });

    btnPrev?.addEventListener('click', () => {
      if (game.scenarioIndex > 0) {
        game.initScenario(game.scenarioIndex - 1);
        updateHud();
      }
    });

    btnNext?.addEventListener('click', () => {
      if (game.scenarioIndex < TIDE_SCENARIOS.length - 1) {
        game.initScenario(game.scenarioIndex + 1);
        updateHud();
      }
    });

    btnHelp?.addEventListener('click', () => {
      if (helpModal) helpModal.style.display = 'flex';
    });
    btnCloseModal?.addEventListener('click', () => {
      if (helpModal) helpModal.style.display = 'none';
    });

    // Placement via canvas click & drag
    let isMouseDown = false;
    canvas.addEventListener('mousedown', (e) => {
      isMouseDown = true;
      handlePlacement(e);
    });
    canvas.addEventListener('mousemove', (e) => {
      if (isMouseDown) handlePlacement(e);
    });
    window.addEventListener('mouseup', () => {
      isMouseDown = false;
    });

    function handlePlacement(e) {
      const rect = canvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) * (canvas.width / rect.width);
      const y = (e.clientY - rect.top) * (canvas.height / rect.height);
      const col = Math.floor(x / game.cellW);
      const row = Math.floor(y / game.cellH);
      game.placeStructure(col, row, game.selectedTool);
      updateHud();
    }

    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Render shallow water heightfield
      const cols = game.cols;
      const rows = game.rows;
      const hData = game.solver.h;
      const solidData = game.solver.solidMap;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c;
          const x = c * game.cellW;
          const y = r * game.cellH;

          if (solidData[i] === 2) {
            // Land / Shoreline
            ctx.fillStyle = '#b45309';
            ctx.fillRect(x, y, game.cellW + 0.5, game.cellH + 0.5);
          } else {
            // Water depth & wave height
            const wave = Math.max(-1, Math.min(1, hData[i] * 0.35));
            const blue = Math.floor(120 + wave * 90);
            const green = Math.floor(180 + wave * 60);
            ctx.fillStyle = `rgb(10, ${green}, ${blue})`;
            ctx.fillRect(x, y, game.cellW + 0.5, game.cellH + 0.5);
          }
        }
      }

      // Draw Harbor Zone outline
      const hx = 52 * game.cellW;
      const hy = 28 * game.cellH;
      const hw = 18 * game.cellW;
      const hh = 16 * game.cellH;
      ctx.strokeStyle = game.harborIntegrity > 50 ? '#64ffda' : '#ef4444';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(hx, hy, hw, hh);
      ctx.setLineDash([]);

      ctx.fillStyle = '#ffffff';
      ctx.font = '10px monospace';
      ctx.fillText('PORT HARBOR BASIN', hx + 8, hy + 18);

      // Render Defense Structures
      for (const st of game.structures) {
        const sx = st.col * game.cellW;
        const sy = st.row * game.cellH;

        if (st.type === 'SEAWALL') {
          ctx.fillStyle = '#cbd5e1';
          ctx.fillRect(sx, sy, game.cellW, game.cellH);
        } else if (st.type === 'REEF') {
          ctx.fillStyle = '#14b8a6';
          ctx.beginPath();
          ctx.arc(sx + game.cellW / 2, sy + game.cellH / 2, game.cellW / 2, 0, Math.PI * 2);
          ctx.fill();
        } else if (st.type === 'GATE') {
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(sx, sy, game.cellW, game.cellH);
        }
      }
    }

    function loop() {
      game.step();
      draw();
      updateHud();
      requestAnimationFrame(loop);
    }

    requestAnimationFrame(loop);
  });
}

// Export for Node testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { WaveHeightfieldSolver, TideSculptorGame, TIDE_SCENARIOS };
}
