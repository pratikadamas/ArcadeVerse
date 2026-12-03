/**
 * Timber Truss - Load-Bearing Bridge Stress & Buckling Physics Builder
 * Verlet/impulse truss solver computing per-beam axial stress, material yield failure,
 * moving vehicle axle loads, and 10 canyon crossing levels.
 */

class TrussPhysicsSolver {
  /**
   * Solves pin-jointed spring network via relaxation iterations
   */
  static relaxTruss(nodes, beams, iterations = 10, gravity = 0.15) {
    // Apply gravity to free nodes
    for (const node of nodes) {
      if (!node.isFixed) {
        node.vy += gravity;
        node.x += node.vx;
        node.y += node.vy;
        node.vx *= 0.98;
        node.vy *= 0.98;
      }
    }

    // Constraint distance relaxation iterations
    for (let iter = 0; iter < iterations; iter++) {
      for (const beam of beams) {
        if (beam.isBroken) continue;

        const n1 = nodes[beam.node1];
        const n2 = nodes[beam.node2];

        const dx = n2.x - n1.x;
        const dy = n2.y - n1.y;
        const currentLen = Math.hypot(dx, dy);
        if (currentLen === 0) continue;

        // Strain e = (L - L0) / L0
        const delta = currentLen - beam.restLength;
        const strain = delta / beam.restLength;
        beam.currentStress = Math.abs(strain) / beam.yieldLimit; // 0.0 to 1.0+
        beam.isCompression = delta < 0;

        // Snap beam if stress exceeds 100%
        if (beam.currentStress > 1.0) {
          beam.isBroken = true;
          continue;
        }

        // Impulse displacement
        const nx = dx / currentLen;
        const ny = dy / currentLen;

        const w1 = n1.isFixed ? 0 : 0.5;
        const w2 = n2.isFixed ? 0 : 0.5;
        const totalW = w1 + w2;
        if (totalW === 0) continue;

        if (!n1.isFixed) {
          n1.x += nx * delta * (w1 / totalW);
          n1.y += ny * delta * (w1 / totalW);
        }
        if (!n2.isFixed) {
          n2.x -= nx * delta * (w2 / totalW);
          n2.y -= ny * delta * (w2 / totalW);
        }
      }
    }
  }
}

const TRUSS_CANYONS = [
  { id: 1, name: 'Gorge of Initiation', span: 260, budget: 1200, truckMass: 15 },
  { id: 2, name: 'Boulder Creek Gap', span: 290, budget: 1400, truckMass: 18 },
  { id: 3, name: 'Pine River Ravine', span: 320, budget: 1600, truckMass: 20 },
  { id: 4, name: 'Granite Chasm', span: 350, budget: 1800, truckMass: 22 },
  { id: 5, name: 'Misty Falls Canyon', span: 380, budget: 2000, truckMass: 25 },
  { id: 6, name: 'Thunder Valley', span: 400, budget: 2200, truckMass: 28 },
  { id: 7, name: 'Echo Gorge Pass', span: 420, budget: 2500, truckMass: 30 },
  { id: 8, name: 'Basalt Faultline', span: 440, budget: 2800, truckMass: 32 },
  { id: 9, name: 'Glacier Crevasse', span: 460, budget: 3100, truckMass: 35 },
  { id: 10, name: 'Grand Abyss Crossing', span: 480, budget: 3500, truckMass: 40 }
];

class TimberTrussGame {
  constructor(canvasWidth = 760, canvasHeight = 480) {
    this.width = canvasWidth;
    this.height = canvasHeight;
    this.canyonIndex = 0;

    this.nodes = [];
    this.beams = [];
    this.selectedMaterial = 'ROAD';
    this.budget = 1200;
    this.maxStressObserved = 0;

    this.isTesting = false;
    this.truck = { x: 0, y: 0, vx: 1.5, mass: 15, isCrossed: false, isFallen: false };

    this.initCanyon(0);
  }

  initCanyon(idx) {
    this.canyonIndex = idx;
    const canyon = TRUSS_CANYONS[idx];
    this.budget = canyon.budget;
    this.nodes = [];
    this.beams = [];
    this.maxStressObserved = 0;
    this.isTesting = false;

    // Anchor points on canyon cliffs
    const midX = this.width / 2;
    const halfSpan = canyon.span / 2;
    const deckY = 220;

    // Left cliff anchors
    this.addNode(midX - halfSpan, deckY, true);
    this.addNode(midX - halfSpan - 50, deckY + 80, true);

    // Right cliff anchors
    this.addNode(midX + halfSpan, deckY, true);
    this.addNode(midX + halfSpan + 50, deckY + 80, true);

    this.truck = {
      x: midX - halfSpan - 40,
      y: deckY - 14,
      vx: 1.5,
      mass: canyon.truckMass,
      isCrossed: false,
      isFallen: false
    };
  }

  addNode(x, y, isFixed = false) {
    const node = { id: this.nodes.length, x, y, vx: 0, vy: 0, isFixed };
    this.nodes.push(node);
    return node;
  }

  addBeam(node1Idx, node2Idx, material = 'ROAD') {
    const costs = { 'ROAD': 40, 'TIMBER': 20, 'STEEL': 50 };
    const limits = { 'ROAD': 0.18, 'TIMBER': 0.14, 'STEEL': 0.28 }; // yield strain limits
    const cost = costs[material] || 20;

    if (this.budget < cost) return null;
    if (node1Idx === node2Idx) return null;

    // Prevent duplicate beams
    const exists = this.beams.some(b => (b.node1 === node1Idx && b.node2 === node2Idx) || (b.node1 === node2Idx && b.node2 === node1Idx));
    if (exists) return null;

    const n1 = this.nodes[node1Idx];
    const n2 = this.nodes[node2Idx];
    const len = Math.hypot(n2.x - n1.x, n2.y - n1.y);

    this.budget -= cost;
    const beam = {
      id: this.beams.length,
      node1: node1Idx,
      node2: node2Idx,
      material,
      restLength: len,
      yieldLimit: limits[material] || 0.15,
      currentStress: 0,
      isCompression: false,
      isBroken: false
    };
    this.beams.push(beam);
    return beam;
  }

  step() {
    if (this.isTesting) {
      // Advance vehicle across bridge deck
      this.truck.x += this.truck.vx;

      // Find closest road beam under truck wheels
      let supported = false;
      for (const b of this.beams) {
        if (b.isBroken || b.material !== 'ROAD') continue;
        const n1 = this.nodes[b.node1];
        const n2 = this.nodes[b.node2];
        const minX = Math.min(n1.x, n2.x);
        const maxX = Math.max(n1.x, n2.x);

        if (this.truck.x >= minX && this.truck.x <= maxX) {
          const t = (this.truck.x - n1.x) / (n2.x - n1.x);
          this.truck.y = n1.y + t * (n2.y - n1.y) - 14;
          // Apply wheel axle load to endpoints
          if (!n1.isFixed) n1.vy += (1 - t) * (this.truck.mass * 0.08);
          if (!n2.isFixed) n2.vy += t * (this.truck.mass * 0.08);
          supported = true;
          break;
        }
      }

      // Check if truck reached opposite canyon bank
      const canyon = TRUSS_CANYONS[this.canyonIndex];
      const rightCliffX = this.width / 2 + canyon.span / 2;
      if (this.truck.x >= rightCliffX) {
        this.truck.isCrossed = true;
      } else if (!supported && this.truck.x > (this.width / 2 - canyon.span / 2)) {
        this.truck.y += 4;
        if (this.truck.y > this.height) {
          this.truck.isFallen = true;
        }
      }
    }

    // Relax truss physics
    TrussPhysicsSolver.relaxTruss(this.nodes, this.beams, 8, 0.12);

    // Track max stress
    for (const b of this.beams) {
      if (!b.isBroken && b.currentStress > this.maxStressObserved) {
        this.maxStressObserved = b.currentStress;
      }
    }
  }
}

// Browser GUI & Canvas Rendering
if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('bridge-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const game = new TimberTrussGame(canvas.width, canvas.height);

    const canyonBadge = document.getElementById('canyon-badge');
    const stressVal = document.getElementById('stress-val');
    const budgetVal = document.getElementById('budget-val');
    const crossingVal = document.getElementById('crossing-val');
    const btnTest = document.getElementById('btn-test');
    const btnClear = document.getElementById('btn-clear');
    const btnHelp = document.getElementById('btn-help');
    const btnCloseModal = document.getElementById('btn-close-modal');
    const helpModal = document.getElementById('help-modal');

    const btnPrev = document.getElementById('btn-prev-canyon');
    const btnNext = document.getElementById('btn-next-canyon');
    const matCards = document.querySelectorAll('.mat-card');

    let dragStartNode = null;

    function updateHud() {
      const canyon = TRUSS_CANYONS[game.canyonIndex];
      if (canyonBadge) canyonBadge.textContent = `CANYON ${canyon.id} / ${TRUSS_CANYONS.length} (${canyon.name})`;
      if (budgetVal) budgetVal.textContent = `$${game.budget}`;

      const pct = Math.round(game.maxStressObserved * 100);
      if (stressVal) {
        stressVal.textContent = `${pct}%`;
        stressVal.className = `metric-val ${pct < 60 ? 'safe' : (pct < 90 ? 'warn' : 'danger')}`;
      }

      if (crossingVal) {
        if (game.truck.isCrossed) {
          crossingVal.className = 'metric-val safe';
          crossingVal.textContent = 'SUCCESSFUL CROSSING';
        } else if (game.truck.isFallen) {
          crossingVal.className = 'metric-val danger';
          crossingVal.textContent = 'BRIDGE COLLAPSED';
        } else if (game.isTesting) {
          crossingVal.className = 'metric-val warn';
          crossingVal.textContent = 'IN TRANSIT...';
        } else {
          crossingVal.className = 'metric-val safe';
          crossingVal.textContent = 'READY FOR TEST';
        }
      }
    }

    matCards.forEach(card => {
      card.addEventListener('click', () => {
        matCards.forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        game.selectedMaterial = card.dataset.type;
      });
    });

    btnTest?.addEventListener('click', () => {
      game.isTesting = !game.isTesting;
      btnTest.textContent = game.isTesting ? 'RESET POSITION' : 'RUN TEST (SPACE)';
      if (!game.isTesting) {
        game.initCanyon(game.canyonIndex);
      }
      updateHud();
    });

    btnClear?.addEventListener('click', () => {
      game.initCanyon(game.canyonIndex);
      updateHud();
    });

    btnPrev?.addEventListener('click', () => {
      if (game.canyonIndex > 0) {
        game.initCanyon(game.canyonIndex - 1);
        updateHud();
      }
    });

    btnNext?.addEventListener('click', () => {
      if (game.canyonIndex < TRUSS_CANYONS.length - 1) {
        game.initCanyon(game.canyonIndex + 1);
        updateHud();
      }
    });

    btnHelp?.addEventListener('click', () => {
      if (helpModal) helpModal.style.display = 'flex';
    });
    btnCloseModal?.addEventListener('click', () => {
      if (helpModal) helpModal.style.display = 'none';
    });

    // Truss Beam Drawing via Canvas Clicks
    canvas.addEventListener('mousedown', (e) => {
      if (game.isTesting) return;
      const rect = canvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) * (canvas.width / rect.width);
      const y = (e.clientY - rect.top) * (canvas.height / rect.height);

      // Find node under click or create a new node
      const nearest = findNearestNode(x, y, 22);
      if (nearest !== null) {
        dragStartNode = nearest;
      } else {
        const snapX = Math.round(x / 30) * 30;
        const snapY = Math.round(y / 30) * 30;
        const newNode = game.addNode(snapX, snapY, false);
        dragStartNode = newNode.id;
      }
    });

    canvas.addEventListener('mouseup', (e) => {
      if (dragStartNode === null || game.isTesting) return;
      const rect = canvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) * (canvas.width / rect.width);
      const y = (e.clientY - rect.top) * (canvas.height / rect.height);

      let targetNode = findNearestNode(x, y, 22);
      if (targetNode === null) {
        const snapX = Math.round(x / 30) * 30;
        const snapY = Math.round(y / 30) * 30;
        const newNode = game.addNode(snapX, snapY, false);
        targetNode = newNode.id;
      }

      if (targetNode !== dragStartNode) {
        game.addBeam(dragStartNode, targetNode, game.selectedMaterial);
        updateHud();
      }
      dragStartNode = null;
    });

    function findNearestNode(x, y, maxDist = 20) {
      let closest = null;
      let minDist = maxDist;
      game.nodes.forEach((n, idx) => {
        const d = Math.hypot(n.x - x, n.y - y);
        if (d < minDist) {
          minDist = d;
          closest = idx;
        }
      });
      return closest;
    }

    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const canyon = TRUSS_CANYONS[game.canyonIndex];
      const midX = canvas.width / 2;
      const halfSpan = canyon.span / 2;

      // Draw Canyon Cliffs
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 220, midX - halfSpan, canvas.height - 220);
      ctx.fillRect(midX + halfSpan, 220, canvas.width - (midX + halfSpan), canvas.height - 220);

      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.strokeRect(0, 220, midX - halfSpan, canvas.height - 220);
      ctx.strokeRect(midX + halfSpan, 220, canvas.width - (midX + halfSpan), canvas.height - 220);

      // Draw Beams with Stress Heatmap
      for (const b of game.beams) {
        if (b.isBroken) continue;
        const n1 = game.nodes[b.node1];
        const n2 = game.nodes[b.node2];

        // Stress Color: Green (0%) -> Orange (60%) -> Red (100%)
        let strokeColor = '#22c55e';
        if (b.currentStress > 0.6) strokeColor = '#f59e0b';
        if (b.currentStress > 0.85) strokeColor = '#ef4444';

        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = b.material === 'ROAD' ? 5 : (b.material === 'STEEL' ? 2.5 : 4);
        ctx.beginPath();
        ctx.moveTo(n1.x, n1.y);
        ctx.lineTo(n2.x, n2.y);
        ctx.stroke();
      }

      // Draw Nodes (Joints)
      for (const n of game.nodes) {
        ctx.fillStyle = n.isFixed ? '#ef4444' : '#e2e8f0';
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.isFixed ? 6 : 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw Vehicle Truck
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(game.truck.x - 12, game.truck.y - 12, 24, 12);
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(game.truck.x - 8, game.truck.y + 2, 4, 0, Math.PI * 2);
      ctx.arc(game.truck.x + 8, game.truck.y + 2, 4, 0, Math.PI * 2);
      ctx.fill();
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
  module.exports = { TrussPhysicsSolver, TimberTrussGame, TRUSS_CANYONS };
}
