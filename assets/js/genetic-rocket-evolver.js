/**
 * assets/js/genetic-rocket-evolver.js
 * Genetic Algorithm Rocket Fleet Evolver with Obstacle Course Engine
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GeneticRocketEvolver = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Rocket Chromosome DNA: Array of 2D thrust vectors
  class RocketDna {
    constructor(lifespan = 200, genes = null) {
      this.lifespan = lifespan;
      if (genes) {
        this.genes = genes;
      } else {
        this.genes = [];
        for (let i = 0; i < lifespan; i++) {
          const angle = Math.random() * Math.PI * 2;
          const mag = 0.4;
          this.genes.push({
            x: Math.cos(angle) * mag,
            y: Math.sin(angle) * mag
          });
        }
      }
    }

    crossover(partner) {
      const newGenes = [];
      const mid = Math.floor(Math.random() * this.lifespan);
      for (let i = 0; i < this.lifespan; i++) {
        newGenes.push(i < mid ? { ...this.genes[i] } : { ...partner.genes[i] });
      }
      return new RocketDna(this.lifespan, newGenes);
    }

    mutate(mutationRate = 0.02) {
      for (let i = 0; i < this.lifespan; i++) {
        if (Math.random() < mutationRate) {
          const angle = Math.random() * Math.PI * 2;
          const mag = 0.4;
          this.genes[i] = {
            x: Math.cos(angle) * mag,
            y: Math.sin(angle) * mag
          };
        }
      }
    }
  }

  // Individual Rocket
  class Rocket {
    constructor(dna, startX = 300, startY = 380) {
      this.dna = dna;
      this.x = startX;
      this.y = startY;
      this.vx = 0;
      this.vy = 0;
      this.fitness = 0;
      this.completed = false;
      this.crashed = false;
      this.completedTime = 0;
    }

    applyForce(f) {
      this.vx += f.x;
      this.vy += f.y;
    }

    update(tick, target, obstacles, width, height) {
      if (this.completed || this.crashed) return;

      // Check target reach (distance < 16)
      const d = Math.hypot(this.x - target.x, this.y - target.y);
      if (d < 16) {
        this.completed = true;
        this.completedTime = tick;
        this.x = target.x;
        this.y = target.y;
        return;
      }

      // Check boundary collisions
      if (this.x < 0 || this.x > width || this.y < 0 || this.y > height) {
        this.crashed = true;
        return;
      }

      // Check obstacle collisions
      for (const obs of obstacles) {
        if (
          this.x >= obs.x &&
          this.x <= obs.x + obs.w &&
          this.y >= obs.y &&
          this.y <= obs.y + obs.h
        ) {
          this.crashed = true;
          return;
        }
      }

      // Apply DNA thrust for current tick
      if (tick < this.dna.genes.length) {
        this.applyForce(this.dna.genes[tick]);
      }

      this.x += this.vx;
      this.y += this.vy;
    }

    calcFitness(target, lifespan) {
      const d = Math.hypot(this.x - target.x, this.y - target.y);
      // Normalized distance fitness
      let f = 1 / (d + 1);

      if (this.completed) {
        f *= 10.0;
        // Faster arrival gets higher bonus
        f += (lifespan - this.completedTime) / lifespan;
      }
      if (this.crashed) {
        f *= 0.1; // heavy collision penalty
      }

      this.fitness = f;
      return f;
    }
  }

  // Rocket Population Evolution Engine
  class RocketPopulation {
    constructor(popSize = 60, lifespan = 200, mutationRate = 0.02) {
      this.popSize = popSize;
      this.lifespan = lifespan;
      this.mutationRate = mutationRate;
      this.generation = 1;
      this.tick = 0;

      this.rockets = [];
      this.startX = 300;
      this.startY = 380;
      this.target = { x: 300, y: 50 };
      this.obstacles = [
        { x: 150, y: 200, w: 300, h: 20 }
      ];

      this.bestFitnessHistory = [];
      this.avgFitnessHistory = [];

      this.initPopulation();
    }

    initPopulation() {
      this.rockets = [];
      for (let i = 0; i < this.popSize; i++) {
        this.rockets.push(new Rocket(new RocketDna(this.lifespan), this.startX, this.startY));
      }
      this.tick = 0;
    }

    step(width = 600, height = 440) {
      if (this.tick < this.lifespan) {
        for (const r of this.rockets) {
          r.update(this.tick, this.target, this.obstacles, width, height);
        }
        this.tick++;
      } else {
        this.evaluateAndEvolve();
      }
    }

    evaluateAndEvolve() {
      let maxFit = 0;
      let sumFit = 0;
      let bestRocket = this.rockets[0];

      for (const r of this.rockets) {
        const f = r.calcFitness(this.target, this.lifespan);
        sumFit += f;
        if (f > maxFit) {
          maxFit = f;
          bestRocket = r;
        }
      }

      this.bestFitnessHistory.push(maxFit);
      this.avgFitnessHistory.push(sumFit / this.popSize);

      // Elitism: Preserve best rocket DNA
      const newRockets = [];
      newRockets.push(new Rocket(new RocketDna(this.lifespan, bestRocket.dna.genes.map(g => ({ ...g }))), this.startX, this.startY));

      // Tournament Selection & Crossover
      while (newRockets.length < this.popSize) {
        const parentA = this.tournamentSelect(4);
        const parentB = this.tournamentSelect(4);
        const childDna = parentA.dna.crossover(parentB.dna);
        childDna.mutate(this.mutationRate);
        newRockets.push(new Rocket(childDna, this.startX, this.startY));
      }

      this.rockets = newRockets;
      this.generation++;
      this.tick = 0;
    }

    tournamentSelect(k = 4) {
      let best = null;
      for (let i = 0; i < k; i++) {
        const candidate = this.rockets[Math.floor(Math.random() * this.rockets.length)];
        if (!best || candidate.fitness > best.fitness) {
          best = candidate;
        }
      }
      return best;
    }
  }

  function initWorkbench(containerId) {
    if (typeof document === 'undefined') return null;
    const container = document.getElementById(containerId);
    if (!container) return null;

    container.innerHTML = `
      <div class="gre-workbench">
        <div class="gre-header">
          <div class="gre-title">Genetic Algorithm Rocket Fleet Evolver</div>
        </div>
        <div class="gre-grid">
          <div class="gre-canvas-box">
            <canvas id="gre-canvas" width="600" height="420" class="gre-canvas"></canvas>
            <div style="font-size:0.75rem; color:#64748b; font-family:monospace; padding:0.4rem 0;">
              Click and drag on canvas to place custom barrier obstacles
            </div>
          </div>
          <div class="gre-controls">
            <div class="gre-card">
              <div class="gre-card-title">Evolution Controls</div>
              <div class="gre-btn-row">
                <button class="gre-btn gre-btn-primary" id="gre-btn-play">Pause / Run</button>
                <button class="gre-btn" id="gre-btn-fast">Speed: 1x</button>
                <button class="gre-btn" id="gre-btn-reset">Reset Population</button>
                <button class="gre-btn" id="gre-btn-clear-obs">Clear Barriers</button>
              </div>
            </div>
            <div class="gre-card">
              <div class="gre-card-title">Hyperparameters</div>
              <div class="gre-group">
                <label>Mutation Rate <span id="gre-mut-val">2.0%</span></label>
                <input type="range" id="gre-mut-range" min="0.005" max="0.10" value="0.02" step="0.005">
              </div>
            </div>
            <div class="gre-card">
              <div class="gre-card-title">Fitness History (Generations)</div>
              <canvas id="gre-chart" width="300" height="70" class="gre-chart-canvas"></canvas>
              <div style="font-size:0.75rem; color:#cbd5e1; font-family:monospace;" id="gre-stats">
                Gen: 1 | Tick: 0 / 200
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    const canvas = container.querySelector('#gre-canvas');
    const ctx = canvas.getContext('2d');
    const chartCanvas = container.querySelector('#gre-chart');
    const chartCtx = chartCanvas.getContext('2d');
    const playBtn = container.querySelector('#gre-btn-play');
    const fastBtn = container.querySelector('#gre-btn-fast');
    const resetBtn = container.querySelector('#gre-btn-reset');
    const clearObsBtn = container.querySelector('#gre-btn-clear-obs');
    const mutRange = container.querySelector('#gre-mut-range');
    const mutVal = container.querySelector('#gre-mut-val');
    const statsEl = container.querySelector('#gre-stats');

    const pop = new RocketPopulation(60, 200, 0.02);
    pop.startX = canvas.width / 2;
    pop.startY = canvas.height - 40;
    pop.target = { x: canvas.width / 2, y: 50 };
    pop.initPopulation();

    let isRunning = true;
    let speed = 1;
    let animId = null;

    function render() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Draw Target (Green circle)
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(pop.target.x, pop.target.y, 14, 0, Math.PI * 2);
      ctx.fill();

      // Draw Obstacles
      ctx.fillStyle = '#ef4444';
      for (const obs of pop.obstacles) {
        ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
      }

      // Draw Rockets
      for (const r of pop.rockets) {
        ctx.fillStyle = r.completed ? '#22c55e' : (r.crashed ? '#64748b' : '#38bdf8');
        ctx.save();
        ctx.translate(r.x, r.y);
        const heading = Math.atan2(r.vy, r.vx);
        ctx.rotate(heading);

        // Rocket triangle
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(-6, -4);
        ctx.lineTo(-4, 0);
        ctx.lineTo(-6, 4);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
      }

      statsEl.textContent = `Gen: ${pop.generation} | Tick: ${pop.tick} / ${pop.lifespan} | Best: ${(pop.bestFitnessHistory[pop.bestFitnessHistory.length - 1] || 0).toFixed(4)}`;
      renderChart();
    }

    function renderChart() {
      chartCtx.clearRect(0, 0, chartCanvas.width, chartCanvas.height);
      if (pop.bestFitnessHistory.length < 2) return;

      const maxVal = Math.max(0.1, ...pop.bestFitnessHistory);

      // Best fitness (green)
      chartCtx.strokeStyle = '#22c55e';
      chartCtx.lineWidth = 1.5;
      chartCtx.beginPath();
      for (let i = 0; i < pop.bestFitnessHistory.length; i++) {
        const x = (i / (pop.bestFitnessHistory.length - 1)) * chartCanvas.width;
        const y = chartCanvas.height - (pop.bestFitnessHistory[i] / maxVal) * (chartCanvas.height - 10) - 5;
        if (i === 0) chartCtx.moveTo(x, y);
        else chartCtx.lineTo(x, y);
      }
      chartCtx.stroke();
    }

    function loop() {
      if (isRunning) {
        for (let s = 0; s < speed; s++) {
          pop.step(canvas.width, canvas.height);
        }
        render();
      }
      animId = requestAnimationFrame(loop);
    }

    playBtn.addEventListener('click', () => {
      isRunning = !isRunning;
      playBtn.textContent = isRunning ? 'Pause' : 'Resume';
    });

    fastBtn.addEventListener('click', () => {
      if (speed === 1) { speed = 5; fastBtn.textContent = 'Speed: 5x'; }
      else if (speed === 5) { speed = 15; fastBtn.textContent = 'Speed: Max'; }
      else { speed = 1; fastBtn.textContent = 'Speed: 1x'; }
    });

    resetBtn.addEventListener('click', () => {
      pop.initPopulation();
      pop.generation = 1;
      pop.bestFitnessHistory = [];
      pop.avgFitnessHistory = [];
      render();
    });

    clearObsBtn.addEventListener('click', () => {
      pop.obstacles = [];
      render();
    });

    mutRange.addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      mutVal.textContent = `${(v * 100).toFixed(1)}%`;
      pop.mutationRate = v;
    });

    // Barrier drawing
    let dragStart = null;
    canvas.addEventListener('mousedown', (e) => {
      const rect = canvas.getBoundingClientRect();
      dragStart = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    });

    canvas.addEventListener('mouseup', (e) => {
      if (!dragStart) return;
      const rect = canvas.getBoundingClientRect();
      const endX = e.clientX - rect.left;
      const endY = e.clientY - rect.top;
      const x = Math.min(dragStart.x, endX);
      const y = Math.min(dragStart.y, endY);
      const w = Math.max(15, Math.abs(endX - dragStart.x));
      const h = Math.max(10, Math.abs(endY - dragStart.y));
      pop.obstacles.push({ x, y, w, h });
      dragStart = null;
      render();
    });

    render();
    animId = requestAnimationFrame(loop);

    return {
      pop,
      destroy: () => {
        if (animId) cancelAnimationFrame(animId);
      }
    };
  }

  return {
    RocketDna,
    Rocket,
    RocketPopulation,
    initWorkbench
  };
});
