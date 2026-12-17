/**
 * Mycelium Web - Nutrient-Network Bio-Expansion & Territory Strategy
 * Graph-flow nutrient transport, branching hyphal filaments, toxic barriers,
 * competing rival AI spore colony, and 8 procedural forest soil maps.
 */

class MyceliumGraphFlow {
  /**
   * Computes passive moisture and nutrient transport from captured nodes to spore base
   */
  static calculateFlowRate(nodes, edges, colony = 'PLAYER') {
    let totalFlow = 0;
    for (const node of nodes) {
      if (node.owner === colony) {
        if (node.type === 'MOISTURE') totalFlow += 1.5;
        if (node.type === 'HUMUS') totalFlow += 3.0;
        if (node.type === 'SPORE_BASE') totalFlow += 0.5;
      }
    }
    return totalFlow;
  }

  /**
   * AI Spore Colony expansion decision
   */
  static evaluateRivalGrowth(nodes, edges, rivalBiomass) {
    if (rivalBiomass < 25) return null;

    // Find rival-owned nodes
    const rivalNodes = nodes.filter(n => n.owner === 'RIVAL');

    // Find candidate unowned or player adjacent nodes
    for (const rn of rivalNodes) {
      for (const e of edges) {
        let neighbor = null;
        if (e.n1 === rn.id) neighbor = nodes.find(n => n.id === e.n2);
        if (e.n2 === rn.id) neighbor = nodes.find(n => n.id === e.n1);

        if (neighbor && neighbor.owner !== 'RIVAL' && !neighbor.isToxic) {
          return { from: rn.id, to: neighbor.id, edgeId: e.id };
        }
      }
    }
    return null;
  }
}

const SOIL_MAPS = [
  { id: 1, name: 'Lichen Glade', nodeCount: 14, rivalAggression: 1.0, toxicCount: 1 },
  { id: 2, name: 'Mossy Hollow', nodeCount: 16, rivalAggression: 1.2, toxicCount: 2 },
  { id: 3, name: 'Pine Needle Floor', nodeCount: 18, rivalAggression: 1.4, toxicCount: 2 },
  { id: 4, name: 'Birch Grove Humus', nodeCount: 20, rivalAggression: 1.5, toxicCount: 3 },
  { id: 5, name: 'Rotting Log Bastion', nodeCount: 22, rivalAggression: 1.6, toxicCount: 3 },
  { id: 6, name: 'Sulfur Seep Bog', nodeCount: 24, rivalAggression: 1.8, toxicCount: 4 },
  { id: 7, name: 'Acidic Heathland', nodeCount: 26, rivalAggression: 2.0, toxicCount: 4 },
  { id: 8, name: 'Ancient Fungal Heartwood', nodeCount: 28, rivalAggression: 2.2, toxicCount: 5 }
];

class MyceliumWebGame {
  constructor(canvasWidth = 800, canvasHeight = 540) {
    this.width = canvasWidth;
    this.height = canvasHeight;
    this.mapIndex = 0;

    this.nodes = [];
    this.edges = [];
    this.playerBiomass = 80;
    this.rivalBiomass = 50;
    this.maxBiomass = 250;
    this.selectedNodeId = null;

    this.isVictory = false;
    this.isDefeat = false;

    this.initMap(0);
  }

  initMap(idx) {
    this.mapIndex = idx;
    const map = SOIL_MAPS[idx];
    this.nodes = [];
    this.edges = [];
    this.playerBiomass = 80;
    this.rivalBiomass = 50;
    this.isVictory = false;
    this.isDefeat = false;

    // Player base on left, Rival base on right
    this.nodes.push({ id: 0, x: 100, y: 270, type: 'SPORE_BASE', owner: 'PLAYER', isToxic: false });
    this.nodes.push({ id: 1, x: 700, y: 270, type: 'SPORE_BASE', owner: 'RIVAL', isToxic: false });

    // Procedural intermediate soil nodes
    for (let i = 2; i < map.nodeCount; i++) {
      const x = 180 + Math.random() * 440;
      const y = 80 + Math.random() * 380;
      const isToxic = i < 2 + map.toxicCount;
      const type = isToxic ? 'TOXIC' : (Math.random() < 0.4 ? 'HUMUS' : 'MOISTURE');

      this.nodes.push({
        id: i,
        x,
        y,
        type,
        owner: 'NEUTRAL',
        isToxic
      });
    }

    // Connect proximity graph edges
    let edgeId = 0;
    for (let i = 0; i < this.nodes.length; i++) {
      for (let j = i + 1; j < this.nodes.length; j++) {
        const n1 = this.nodes[i];
        const n2 = this.nodes[j];
        const dist = Math.hypot(n1.x - n2.x, n1.y - n2.y);

        if (dist < 180 && !(n1.isToxic && n2.isToxic)) {
          this.edges.push({
            id: edgeId++,
            n1: n1.id,
            n2: n2.id,
            dist,
            hyphaeOwner: null // 'PLAYER' or 'RIVAL'
          });
        }
      }
    }

    // Ensure starting bases (0 and 1) are never isolated without a valid non-toxic link
    for (const baseId of [0, 1]) {
      const base = this.nodes[baseId];
      const hasValid = this.edges.some((e) => {
        if (e.n1 !== baseId && e.n2 !== baseId) return false;
        const otherId = e.n1 === baseId ? e.n2 : e.n1;
        return this.nodes[otherId] && !this.nodes[otherId].isToxic;
      });
      if (!hasValid) {
        let bestNode = null;
        let bestDist = Infinity;
        for (const cand of this.nodes) {
          if (cand.id === baseId || cand.isToxic) continue;
          const d = Math.hypot(base.x - cand.x, base.y - cand.y);
          if (d < bestDist) {
            bestDist = d;
            bestNode = cand;
          }
        }
        if (bestNode) {
          this.edges.push({
            id: edgeId++,
            n1: baseId,
            n2: bestNode.id,
            dist: bestDist,
            hyphaeOwner: null
          });
        }
      }
    }
  }

  growBranch(fromNodeId, toNodeId) {
    const fromNode = this.nodes.find(n => n.id === fromNodeId);
    const toNode = this.nodes.find(n => n.id === toNodeId);
    if (!fromNode || !toNode || toNode.isToxic) return false;
    if (fromNode.owner !== 'PLAYER') return false;

    const edge = this.edges.find(e => (e.n1 === fromNodeId && e.n2 === toNodeId) || (e.n1 === toNodeId && e.n2 === fromNodeId));
    if (!edge) return false;

    const cost = 25;
    if (this.playerBiomass < cost) return false;

    this.playerBiomass -= cost;
    edge.hyphaeOwner = 'PLAYER';
    toNode.owner = 'PLAYER';
    return true;
  }

  sporeSurge() {
    if (this.playerBiomass >= 50) {
      this.playerBiomass -= 50;
      // Convert all adjacent neutral nodes connected to player filaments
      for (const e of this.edges) {
        if (e.hyphaeOwner === 'PLAYER') {
          const n1 = this.nodes.find(n => n.id === e.n1);
          const n2 = this.nodes.find(n => n.id === e.n2);
          if (n1 && n1.owner === 'NEUTRAL' && !n1.isToxic) n1.owner = 'PLAYER';
          if (n2 && n2.owner === 'NEUTRAL' && !n2.isToxic) n2.owner = 'PLAYER';
        }
      }
      return true;
    }
    return false;
  }

  update(dt = 0.02) {
    if (this.isVictory || this.isDefeat) return;

    // Passive moisture flows
    const playerFlow = MyceliumGraphFlow.calculateFlowRate(this.nodes, this.edges, 'PLAYER');
    const rivalFlow = MyceliumGraphFlow.calculateFlowRate(this.nodes, this.edges, 'RIVAL');

    this.playerBiomass = Math.min(this.maxBiomass, this.playerBiomass + playerFlow * dt);
    this.rivalBiomass = Math.min(this.maxBiomass, this.rivalBiomass + rivalFlow * dt);

    // AI Rival Move
    if (Math.random() < 0.03) {
      const decision = MyceliumGraphFlow.evaluateRivalGrowth(this.nodes, this.edges, this.rivalBiomass);
      if (decision) {
        this.rivalBiomass -= 25;
        const targetNode = this.nodes.find(n => n.id === decision.to);
        const edge = this.edges.find(e => e.id === decision.edgeId);
        if (targetNode) targetNode.owner = 'RIVAL';
        if (edge) edge.hyphaeOwner = 'RIVAL';
      }
    }

    // Check Win/Loss Condition
    const playerNodeCount = this.nodes.filter(n => n.owner === 'PLAYER').length;
    const rivalNodeCount = this.nodes.filter(n => n.owner === 'RIVAL').length;

    if (playerNodeCount >= Math.floor(this.nodes.length * 0.65)) {
      this.isVictory = true;
    } else if (rivalNodeCount >= Math.floor(this.nodes.length * 0.65)) {
      this.isDefeat = true;
    }
  }
}

// Browser GUI & Canvas Rendering
if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('soil-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const game = new MyceliumWebGame(canvas.width, canvas.height);

    const mapBadge = document.getElementById('map-badge');
    const biomassVal = document.getElementById('biomass-val');
    const rivalVal = document.getElementById('rival-val');
    const moistureVal = document.getElementById('moisture-val');

    const btnSpore = document.getElementById('btn-spore-surge');
    const btnRestart = document.getElementById('btn-restart');
    const btnHelp = document.getElementById('btn-help');
    const btnCloseModal = document.getElementById('btn-close-modal');
    const helpModal = document.getElementById('help-modal');

    const overlayScreen = document.getElementById('overlay-screen');
    const overlayTitle = document.getElementById('overlay-title');
    const overlayMsg = document.getElementById('overlay-msg');
    const btnNextMap = document.getElementById('btn-next-map');
    const btnRetry = document.getElementById('btn-retry');

    function updateHud() {
      const map = SOIL_MAPS[game.mapIndex];
      if (mapBadge) mapBadge.textContent = `SOIL MAP ${map.id} / ${SOIL_MAPS.length} (${map.name})`;
      if (biomassVal) biomassVal.textContent = `${Math.floor(game.playerBiomass)} / ${game.maxBiomass}`;
      if (rivalVal) rivalVal.textContent = `${Math.floor(game.rivalBiomass)} / ${game.maxBiomass}`;

      const flow = MyceliumGraphFlow.calculateFlowRate(game.nodes, game.edges, 'PLAYER');
      if (moistureVal) moistureVal.textContent = `+${flow.toFixed(1)} /s`;

      if (game.isVictory) {
        overlayScreen.style.display = 'flex';
        overlayTitle.textContent = `${map.name} COLONIZED`;
        overlayMsg.textContent = 'Mycelial dominance established over all fertile soil.';
        btnNextMap.style.display = 'block';
      } else if (game.isDefeat) {
        overlayScreen.style.display = 'flex';
        overlayTitle.textContent = 'COLONY OVERRUN';
        overlayMsg.textContent = 'Rival crimson spores choked your hyphal networks.';
        btnNextMap.style.display = 'none';
      }
    }

    btnSpore?.addEventListener('click', () => {
      game.sporeSurge();
      updateHud();
    });

    btnRestart?.addEventListener('click', () => {
      game.initMap(game.mapIndex);
      overlayScreen.style.display = 'none';
      updateHud();
    });

    btnNextMap?.addEventListener('click', () => {
      overlayScreen.style.display = 'none';
      if (game.mapIndex < SOIL_MAPS.length - 1) {
        game.initMap(game.mapIndex + 1);
      } else {
        game.initMap(0);
      }
      updateHud();
    });

    btnRetry?.addEventListener('click', () => {
      btnRestart.click();
    });

    btnHelp?.addEventListener('click', () => {
      if (helpModal) helpModal.style.display = 'flex';
    });
    btnCloseModal?.addEventListener('click', () => {
      if (helpModal) helpModal.style.display = 'none';
    });

    // Node selection & Branch Growth
    canvas.addEventListener('click', (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) * (canvas.width / rect.width);
      const y = (e.clientY - rect.top) * (canvas.height / rect.height);

      let clickedNode = null;
      for (const n of game.nodes) {
        if (Math.hypot(n.x - x, n.y - y) < 18) {
          clickedNode = n;
          break;
        }
      }

      if (clickedNode) {
        if (game.selectedNodeId === null) {
          if (clickedNode.owner === 'PLAYER') {
            game.selectedNodeId = clickedNode.id;
          }
        } else {
          // Attempt branch growth
          game.growBranch(game.selectedNodeId, clickedNode.id);
          game.selectedNodeId = null;
          updateHud();
        }
      } else {
        game.selectedNodeId = null;
      }
    });

    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Draw Edges / Hyphal Filaments
      for (const e of game.edges) {
        const n1 = game.nodes.find(n => n.id === e.n1);
        const n2 = game.nodes.find(n => n.id === e.n2);

        let strokeColor = '#1e293b';
        let lineW = 1.5;

        if (e.hyphaeOwner === 'PLAYER') {
          strokeColor = '#86efac';
          lineW = 3.5;
        } else if (e.hyphaeOwner === 'RIVAL') {
          strokeColor = '#f43f5e';
          lineW = 3.5;
        }

        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = lineW;
        ctx.beginPath();
        ctx.moveTo(n1.x, n1.y);
        ctx.lineTo(n2.x, n2.y);
        ctx.stroke();
      }

      // Draw Soil Nodes
      for (const n of game.nodes) {
        let nodeColor = '#38bdf8'; // Moisture Blue
        if (n.type === 'HUMUS') nodeColor = '#facc15'; // Humus Yellow
        if (n.type === 'TOXIC') nodeColor = '#475569'; // Toxic Slate
        if (n.type === 'SPORE_BASE') nodeColor = n.owner === 'PLAYER' ? '#22c55e' : '#e11d48';

        ctx.fillStyle = nodeColor;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.type === 'SPORE_BASE' ? 16 : 10, 0, Math.PI * 2);
        ctx.fill();

        // Territory outline
        if (n.owner === 'PLAYER') {
          ctx.strokeStyle = '#86efac';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(n.x, n.y, 14, 0, Math.PI * 2);
          ctx.stroke();
        } else if (n.owner === 'RIVAL') {
          ctx.strokeStyle = '#f43f5e';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(n.x, n.y, 14, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Selected halo
        if (n.id === game.selectedNodeId) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(n.x, n.y, 20, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    function loop() {
      game.update(0.02);
      draw();
      updateHud();
      requestAnimationFrame(loop);
    }

    requestAnimationFrame(loop);
  });
}

// Export for Node testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { MyceliumGraphFlow, MyceliumWebGame, SOIL_MAPS };
}
