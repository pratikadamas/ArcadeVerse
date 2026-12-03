/**
 * Bio Hazard - Real-Time Macrophage Patrol & Antibody Immune Defense
 * Pure Vanilla JS simulation of vascular flow, macrophage patrols,
 * B-cell antibody factories, and mutating viral antigens.
 */

class BioHazardSim {
  constructor(canvasWidth = 800, canvasHeight = 540) {
    this.width = canvasWidth;
    this.height = canvasHeight;
    this.infection = 0;
    this.maxInfection = 100;
    this.atp = 120;
    this.stage = 1;
    this.maxStages = 6;
    this.activeAntibody = 'SPIKE'; // SPIKE, CAPSID, LIPID
    this.feverActive = false;
    this.feverTimer = 0;
    this.feverCooldown = 0;

    // Macro Hero
    this.macrophage = {
      x: canvasWidth / 2,
      y: canvasHeight / 2,
      vx: 0,
      vy: 0,
      radius: 22,
      speed: 3.5,
      engulfCount: 0
    };

    // Organs to protect
    this.organs = [
      { id: 'heart', name: 'Cardiac Apex', x: 700, y: 150, radius: 45, health: 100 },
      { id: 'lung', name: 'Pulmonary Lobe', x: 700, y: 390, radius: 45, health: 100 }
    ];

    // Bloodstream flow field vectors (20x14 grid)
    this.cols = 20;
    this.rows = 14;
    this.cellW = this.width / this.cols;
    this.cellH = this.height / this.rows;
    this.flowField = [];
    this.initFlowField();

    // Game entities
    this.pathogens = [];
    this.antibodies = [];
    this.defenders = []; // Dendritic cells and B-Cells
    this.nutrients = [];
    this.spawnTimer = 0;
    this.pathogensDefeatedInStage = 0;
    this.targetDefeats = 15;
    this.isGameOver = false;
    this.isVictory = false;

    this.initStage(this.stage);
  }

  initFlowField() {
    this.flowField = [];
    for (let r = 0; r < this.rows; r++) {
      const row = [];
      for (let c = 0; c < this.cols; c++) {
        // Stream flows mostly west-to-east with slight vascular meandering
        const angle = Math.sin(r * 0.5) * 0.35 + (c / this.cols) * 0.1;
        const mag = 0.8 + Math.cos(c * 0.4) * 0.3;
        row.push({
          vx: Math.cos(angle) * mag,
          vy: Math.sin(angle) * mag
        });
      }
      this.flowField.push(row);
    }
  }

  getFlowAt(x, y) {
    const c = Math.max(0, Math.min(this.cols - 1, Math.floor(x / this.cellW)));
    const r = Math.max(0, Math.min(this.rows - 1, Math.floor(y / this.cellH)));
    return this.flowField[r][c];
  }

  initStage(stageNum) {
    this.stage = stageNum;
    this.pathogens = [];
    this.antibodies = [];
    this.nutrients = [];
    this.pathogensDefeatedInStage = 0;
    this.targetDefeats = 12 + stageNum * 6;
    this.spawnTimer = 0;

    // Reset organ health slightly
    for (const organ of this.organs) {
      organ.health = Math.min(100, organ.health + 20);
    }

    // Seed initial nutrients
    for (let i = 0; i < 8; i++) {
      this.spawnNutrient();
    }
  }

  setAntibody(type) {
    if (['SPIKE', 'CAPSID', 'LIPID'].includes(type)) {
      this.activeAntibody = type;
      return true;
    }
    return false;
  }

  spawnNutrient() {
    this.nutrients.push({
      x: Math.random() * (this.width * 0.6),
      y: 40 + Math.random() * (this.height - 80),
      radius: 6,
      energy: 15,
      life: 600
    });
  }

  spawnDefender(type, x, y) {
    const cost = type === 'BCELL' ? 60 : 40;
    if (this.atp < cost) return false;
    this.atp -= cost;

    this.defenders.push({
      type, // 'BCELL' or 'DENDRITIC'
      x,
      y,
      radius: type === 'BCELL' ? 18 : 14,
      targetType: this.activeAntibody,
      cooldown: 0,
      range: type === 'DENDRITIC' ? 180 : 130
    });
    return true;
  }

  triggerFever() {
    if (this.feverCooldown <= 0 && this.atp >= 30) {
      this.atp -= 30;
      this.feverActive = true;
      this.feverTimer = 240; // 4 seconds at 60fps
      this.feverCooldown = 600;
      return true;
    }
    return false;
  }

  spawnPathogen() {
    const types = ['SPIKE', 'CAPSID', 'LIPID'];
    // Higher stages feature more diverse antigens and faster pathogens
    const chosenType = types[Math.floor(Math.random() * (Math.min(3, 1 + this.stage)))];
    const speed = 1.0 + this.stage * 0.25;

    this.pathogens.push({
      x: 10,
      y: 40 + Math.random() * (this.height - 80),
      radius: 12,
      type: chosenType, // 'SPIKE' | 'CAPSID' | 'LIPID'
      speed: speed,
      hp: 1,
      boundAntibody: null, // neutralizer
      slowed: false
    });
  }

  update(dt = 1) {
    if (this.isGameOver || this.isVictory) return;

    // Fever state
    if (this.feverActive) {
      this.feverTimer -= dt;
      if (this.feverTimer <= 0) {
        this.feverActive = false;
      }
    }
    if (this.feverCooldown > 0) {
      this.feverCooldown -= dt;
    }

    // Passive ATP income
    this.atp = Math.min(300, this.atp + 0.05 * dt);

    // Spawner timers
    this.spawnTimer += dt;
    const interval = Math.max(35, 110 - this.stage * 12);
    if (this.spawnTimer >= interval) {
      this.spawnTimer = 0;
      this.spawnPathogen();
      if (Math.random() < 0.4) this.spawnNutrient();
    }

    // Update Macrophage position
    const speedMult = this.feverActive ? 1.6 : 1.0;
    this.macrophage.x += this.macrophage.vx * this.macrophage.speed * speedMult * dt;
    this.macrophage.y += this.macrophage.vy * this.macrophage.speed * speedMult * dt;

    // Boundary clamp for hero
    this.macrophage.x = Math.max(this.macrophage.radius, Math.min(this.width - this.macrophage.radius, this.macrophage.x));
    this.macrophage.y = Math.max(this.macrophage.radius, Math.min(this.height - this.macrophage.radius, this.macrophage.y));

    // Defenders (B-cells shoot antibodies, Dendritic slow & tag pathogens)
    for (const def of this.defenders) {
      def.cooldown -= dt;
      if (def.type === 'BCELL' && def.cooldown <= 0) {
        // Find nearest untagged or matching pathogen
        let nearest = null;
        let minDist = def.range;
        for (const p of this.pathogens) {
          const d = Math.hypot(p.x - def.x, p.y - def.y);
          if (d < minDist && (!p.boundAntibody || p.type === def.targetType)) {
            minDist = d;
            nearest = p;
          }
        }
        if (nearest) {
          const angle = Math.atan2(nearest.y - def.y, nearest.x - def.x);
          this.antibodies.push({
            x: def.x,
            y: def.y,
            vx: Math.cos(angle) * 5.0,
            vy: Math.sin(angle) * 5.0,
            type: def.targetType,
            life: 90
          });
          def.cooldown = this.feverActive ? 25 : 55;
        }
      } else if (def.type === 'DENDRITIC') {
        // Pulse chemotaxis aura that reveals & slows pathogens in range
        for (const p of this.pathogens) {
          const d = Math.hypot(p.x - def.x, p.y - def.y);
          if (d < def.range) {
            p.slowed = true;
          }
        }
      }
    }

    // Update Antibodies
    for (let i = this.antibodies.length - 1; i >= 0; i--) {
      const ab = this.antibodies[i];
      ab.x += ab.vx * dt;
      ab.y += ab.vy * dt;
      ab.life -= dt;

      // Check collision with matching pathogen
      let hit = false;
      for (const p of this.pathogens) {
        if (!p.boundAntibody && p.type === ab.type) {
          const dist = Math.hypot(p.x - ab.x, p.y - ab.y);
          if (dist < p.radius + 6) {
            p.boundAntibody = ab.type; // Tagged for engulfment!
            hit = true;
            break;
          }
        }
      }

      if (hit || ab.life <= 0 || ab.x < 0 || ab.x > this.width || ab.y < 0 || ab.y > this.height) {
        this.antibodies.splice(i, 1);
      }
    }

    // Update Nutrients
    for (let i = this.nutrients.length - 1; i >= 0; i--) {
      const n = this.nutrients[i];
      n.life -= dt;
      // Macro collects nutrients
      const d = Math.hypot(this.macrophage.x - n.x, this.macrophage.y - n.y);
      if (d < this.macrophage.radius + n.radius) {
        this.atp = Math.min(300, this.atp + n.energy);
        this.nutrients.splice(i, 1);
        continue;
      }
      if (n.life <= 0) {
        this.nutrients.splice(i, 1);
      }
    }

    // Update Pathogens with vascular flow
    for (let i = this.pathogens.length - 1; i >= 0; i--) {
      const p = this.pathogens[i];
      const flow = this.getFlowAt(p.x, p.y);
      const slowFactor = p.slowed ? 0.45 : (p.boundAntibody ? 0.65 : 1.0);
      const fv = this.feverActive ? 0.8 : 1.0;

      p.x += (flow.vx * 1.8 + p.speed) * slowFactor * fv * dt;
      p.y += flow.vy * slowFactor * fv * dt;
      p.slowed = false; // resets each frame unless maintained by dendritic

      // Check macrophage phagocytosis (engulfment)
      const dMacro = Math.hypot(this.macrophage.x - p.x, this.macrophage.y - p.y);
      if (dMacro < this.macrophage.radius + p.radius) {
        // Engulfed if tagged by matching antibody OR fever active OR correct manual tuner active!
        if (p.boundAntibody || this.feverActive || p.type === this.activeAntibody) {
          this.pathogens.splice(i, 1);
          this.macrophage.engulfCount++;
          this.pathogensDefeatedInStage++;
          this.atp = Math.min(300, this.atp + 15);

          if (this.pathogensDefeatedInStage >= this.targetDefeats) {
            if (this.stage >= this.maxStages) {
              this.isVictory = true;
            } else {
              this.initStage(this.stage + 1);
            }
          }
          continue;
        } else {
          // Untagged pathogen bounces off macrophage and harms systemic health
          this.infection = Math.min(this.maxInfection, this.infection + 2.0);
        }
      }

      // Check organ collision
      let organHit = false;
      for (const organ of this.organs) {
        const dOrgan = Math.hypot(organ.x - p.x, organ.y - p.y);
        if (dOrgan < organ.radius + p.radius) {
          organ.health = Math.max(0, organ.health - 12);
          this.infection = Math.min(this.maxInfection, this.infection + 8);
          organHit = true;
          break;
        }
      }

      if (organHit || p.x > this.width + 20) {
        this.pathogens.splice(i, 1);
        if (!organHit) {
          // Slipped into systemic bloodstream
          this.infection = Math.min(this.maxInfection, this.infection + 4);
        }
      }
    }

    // Check game over
    if (this.infection >= this.maxInfection) {
      this.isGameOver = true;
    }
    const organsDead = this.organs.every(o => o.health <= 0);
    if (organsDead) {
      this.isGameOver = true;
    }
  }
}

// Browser GUI & Canvas Rendering
if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('game-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const infectionBar = document.getElementById('infection-bar');
    const atpVal = document.getElementById('atp-val');
    const antibodyVal = document.getElementById('antibody-val');
    const stageVal = document.getElementById('stage-val');
    const btnFever = document.getElementById('btn-fever');
    const overlayScreen = document.getElementById('overlay-screen');
    const overlayTitle = document.getElementById('overlay-title');
    const overlayMsg = document.getElementById('overlay-msg');
    const startBtn = document.getElementById('start-btn');

    const btnAntiSpike = document.getElementById('btn-anti-spike');
    const btnAntiCapsid = document.getElementById('btn-anti-capsid');
    const btnAntiLipid = document.getElementById('btn-anti-lipid');
    const btnSpawnDendritic = document.getElementById('btn-spawn-dendritic');
    const btnSpawnBcell = document.getElementById('btn-spawn-bcell');

    const sim = new BioHazardSim(canvas.width, canvas.height);
    let selectedDeployType = null;
    let isRunning = false;

    function updateHud() {
      if (infectionBar) {
        infectionBar.style.width = `${Math.min(100, sim.infection)}%`;
      }
      if (atpVal) atpVal.textContent = `${Math.floor(sim.atp)} ATP`;
      if (antibodyVal) antibodyVal.textContent = `${sim.activeAntibody}`;
      if (stageVal) stageVal.textContent = `${sim.stage} / ${sim.maxStages}`;

      if (btnFever) {
        btnFever.disabled = sim.feverCooldown > 0 || sim.atp < 30;
        if (sim.feverActive) {
          btnFever.textContent = `FEVER ACTIVE (${Math.ceil(sim.feverTimer / 60)}s)`;
        } else if (sim.feverCooldown > 0) {
          btnFever.textContent = `COOLDOWN (${Math.ceil(sim.feverCooldown / 60)}s)`;
        } else {
          btnFever.textContent = `FEVER BURST (F)`;
        }
      }
    }

    function setActiveAntibody(type) {
      sim.setAntibody(type);
      [btnAntiSpike, btnAntiCapsid, btnAntiLipid].forEach(btn => {
        if (!btn) return;
        if (btn.dataset.type === type) {
          btn.classList.add('active');
        } else {
          btn.classList.remove('active');
        }
      });
      updateHud();
    }

    btnAntiSpike?.addEventListener('click', () => setActiveAntibody('SPIKE'));
    btnAntiCapsid?.addEventListener('click', () => setActiveAntibody('CAPSID'));
    btnAntiLipid?.addEventListener('click', () => setActiveAntibody('LIPID'));

    btnSpawnDendritic?.addEventListener('click', () => {
      selectedDeployType = selectedDeployType === 'DENDRITIC' ? null : 'DENDRITIC';
      btnSpawnDendritic.classList.toggle('selected', selectedDeployType === 'DENDRITIC');
      btnSpawnBcell?.classList.remove('selected');
    });

    btnSpawnBcell?.addEventListener('click', () => {
      selectedDeployType = selectedDeployType === 'BCELL' ? null : 'BCELL';
      btnSpawnBcell.classList.toggle('selected', selectedDeployType === 'BCELL');
      btnSpawnDendritic?.classList.remove('selected');
    });

    btnFever?.addEventListener('click', () => {
      sim.triggerFever();
      updateHud();
    });

    // Keyboard controls
    const keys = {};
    window.addEventListener('keydown', (e) => {
      keys[e.key.toLowerCase()] = true;
      if (e.key === '1') setActiveAntibody('SPIKE');
      if (e.key === '2') setActiveAntibody('CAPSID');
      if (e.key === '3') setActiveAntibody('LIPID');
      if (e.key.toLowerCase() === 'f') sim.triggerFever();
    });
    window.addEventListener('keyup', (e) => {
      keys[e.key.toLowerCase()] = false;
    });

    // Deploy defender by clicking canvas
    canvas.addEventListener('click', (e) => {
      if (!selectedDeployType) return;
      const rect = canvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) * (canvas.width / rect.width);
      const y = (e.clientY - rect.top) * (canvas.height / rect.height);
      const success = sim.spawnDefender(selectedDeployType, x, y);
      if (success) {
        selectedDeployType = null;
        btnSpawnDendritic?.classList.remove('selected');
        btnSpawnBcell?.classList.remove('selected');
        updateHud();
      }
    });

    startBtn?.addEventListener('click', () => {
      if (sim.isGameOver || sim.isVictory) {
        // Reset game
        sim.stage = 1;
        sim.infection = 0;
        sim.atp = 120;
        sim.isGameOver = false;
        sim.isVictory = false;
        sim.defenders = [];
        sim.organs.forEach(o => o.health = 100);
        sim.initStage(1);
      }
      overlayScreen.style.display = 'none';
      isRunning = true;
    });

    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Vascular Dark-Field Background Grid
      ctx.strokeStyle = '#00251a';
      ctx.lineWidth = 1;
      for (let x = 0; x < canvas.width; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
      }
      for (let y = 0; y < canvas.height; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
      }

      // Organ Clusters
      for (const organ of sim.organs) {
        ctx.fillStyle = organ.health > 40 ? '#00e67622' : '#ff174422';
        ctx.strokeStyle = organ.health > 40 ? '#00e676' : '#ff1744';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(organ.x, organ.y, organ.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = '11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(organ.name, organ.x, organ.y - organ.radius - 8);
        ctx.fillText(`${Math.round(organ.health)}% HP`, organ.x, organ.y + 4);
      }

      // Nutrients (ATP globules)
      for (const n of sim.nutrients) {
        ctx.fillStyle = '#ffea00';
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Defenders
      for (const def of sim.defenders) {
        if (def.type === 'BCELL') {
          ctx.fillStyle = '#00b0ff';
          ctx.beginPath();
          ctx.arc(def.x, def.y, def.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = '10px monospace';
          ctx.fillText('B', def.x, def.y + 3);
        } else {
          // Dendritic
          ctx.fillStyle = '#aa00ff';
          ctx.beginPath();
          ctx.arc(def.x, def.y, def.radius, 0, Math.PI * 2);
          ctx.fill();
          // Chemotaxis radar circle
          ctx.strokeStyle = '#aa00ff44';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(def.x, def.y, def.range, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Antibodies (Y-shapes)
      for (const ab of sim.antibodies) {
        ctx.strokeStyle = ab.type === 'SPIKE' ? '#00e5ff' : (ab.type === 'CAPSID' ? '#ff4081' : '#ffd740');
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ab.x, ab.y);
        ctx.lineTo(ab.x - ab.vx, ab.y - ab.vy);
        ctx.stroke();
      }

      // Pathogens
      for (const p of sim.pathogens) {
        let color = '#00e5ff';
        if (p.type === 'CAPSID') color = '#ff4081';
        if (p.type === 'LIPID') color = '#ffd740';

        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();

        // Draw spikes / antigen indicators
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 3) {
          const sx = p.x + Math.cos(a) * (p.radius + 4);
          const sy = p.y + Math.sin(a) * (p.radius + 4);
          ctx.beginPath();
          ctx.moveTo(p.x + Math.cos(a) * p.radius, p.y + Math.sin(a) * p.radius);
          ctx.lineTo(sx, sy);
          ctx.stroke();
        }

        if (p.boundAntibody) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.strokeRect(p.x - p.radius - 2, p.y - p.radius - 2, (p.radius + 2) * 2, (p.radius + 2) * 2);
        }
      }

      // Macrophage Hero
      ctx.fillStyle = sim.feverActive ? '#ff3d00' : '#00e676';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sim.macrophage.x, sim.macrophage.y, sim.macrophage.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Pseudopods
      const t = Date.now() * 0.005;
      for (let i = 0; i < 4; i++) {
        const angle = (i * Math.PI) / 2 + Math.sin(t + i) * 0.4;
        const px = sim.macrophage.x + Math.cos(angle) * (sim.macrophage.radius + 8);
        const py = sim.macrophage.y + Math.sin(angle) * (sim.macrophage.radius + 8);
        ctx.fillStyle = sim.feverActive ? '#ff3d00' : '#00e676';
        ctx.beginPath();
        ctx.arc(px, py, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function gameLoop() {
      if (isRunning) {
        // Read movement
        let vx = 0;
        let vy = 0;
        if (keys['w'] || keys['arrowup']) vy -= 1;
        if (keys['s'] || keys['arrowdown']) vy += 1;
        if (keys['a'] || keys['arrowleft']) vx -= 1;
        if (keys['d'] || keys['arrowright']) vx += 1;
        const len = Math.hypot(vx, vy);
        if (len > 0) {
          sim.macrophage.vx = vx / len;
          sim.macrophage.vy = vy / len;
        } else {
          sim.macrophage.vx = 0;
          sim.macrophage.vy = 0;
        }

        sim.update(1);
        updateHud();

        if (sim.isGameOver) {
          isRunning = false;
          overlayTitle.textContent = 'SYSTEMIC SEPSIS OVERRUN';
          overlayMsg.textContent = `The host organs succumbed to viral mutation. Stages defended: ${sim.stage - 1}. Engulfed: ${sim.macrophage.engulfCount}.`;
          startBtn.textContent = 'RETRY IMMUNE DEFENSE';
          overlayScreen.style.display = 'flex';
        } else if (sim.isVictory) {
          isRunning = false;
          overlayTitle.textContent = 'VICTORY - INFECTION ERADICATED';
          overlayMsg.textContent = `All viral strains neutralized across 6 vascular sectors! Total engulfed: ${sim.macrophage.engulfCount}.`;
          startBtn.textContent = 'DEFEND AGAIN';
          overlayScreen.style.display = 'flex';
        }
      }

      draw();
      requestAnimationFrame(gameLoop);
    }

    requestAnimationFrame(gameLoop);
  });
}

// Export for Node tests
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { BioHazardSim };
}
