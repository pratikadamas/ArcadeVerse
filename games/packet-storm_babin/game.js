/**
 * Packet Storm - Real-Time Firewall Node Routing & Bandwidth Strategy
 * Directed Network Topology, Bandwidth Clamping, Packet Scrubbing & DDoS Defense
 * ArcadeVerse - Pure Vanilla JavaScript (Zero external libraries)
 */

(function (global) {
  'use strict';

  // --- AUDIO SYNTHESIZER ---
  class CyberAudio {
    constructor() {
      this.ctx = null;
    }

    init() {
      if (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) {
        if (!this.ctx) {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          this.ctx = new AudioCtx();
        }
      }
    }

    playDeliver() {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, this.ctx.currentTime); // D5
      osc.frequency.exponentialRampToValueAtTime(880, this.ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.08, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.1);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.1);
    }

    playScrub() {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(160, this.ctx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.1, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.12);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.12);
    }

    playDamage() {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(120, this.ctx.currentTime);
      osc.frequency.linearRampToValueAtTime(60, this.ctx.currentTime + 0.2);
      gain.gain.setValueAtTime(0.15, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.25);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.25);
    }
  }

  // --- NETWORK DATA STRUCTURES ---
  const NodeType = {
    INGRESS: 'INGRESS',
    SWITCH: 'SWITCH',
    FIREWALL: 'FIREWALL',
    SCRUBBER: 'SCRUBBER',
    HONEYPOT: 'HONEYPOT',
    CORE: 'CORE'
  };

  const PacketType = {
    LEGIT_HTTP: 'LEGIT_HTTP',
    LEGIT_DNS: 'LEGIT_DNS',
    WORM: 'WORM',
    VOLUMETRIC_FLOOD: 'VOLUMETRIC_FLOOD',
    MALFORMED: 'MALFORMED'
  };

  class NetworkNode {
    constructor({ id, type, x, y, label, level = 1 }) {
      this.id = id;
      this.type = type;
      this.x = x;
      this.y = y;
      this.label = label || id;
      this.level = level;
      this.activeSwitchIndex = 0; // for SWITCH nodes: which outgoing edge is active
      this.capacity = 10;
      this.load = 0;
    }
  }

  class NetworkLink {
    constructor({ id, from, to, bandwidth = 5, latency = 1.0 }) {
      this.id = id;
      this.from = from;
      this.to = to;
      this.bandwidth = bandwidth; // max simultaneous packets allowed
      this.latency = latency;
      this.inFlight = []; // array of Packet
      this.overheated = false;
      this.droppedCount = 0;
    }
  }

  class Packet {
    constructor({ id, type, size = 1, value = 10 }) {
      this.id = id;
      this.type = type;
      this.size = size;
      this.value = value;
      this.progress = 0; // 0.0 to 1.0 along current link
      this.currentNodeId = null;
      this.currentLinkId = null;
    }

    isMalicious() {
      return this.type === PacketType.WORM ||
             this.type === PacketType.VOLUMETRIC_FLOOD ||
             this.type === PacketType.MALFORMED;
    }
  }

  // --- 5 PROGRESSIVE NETWORK TOPOLOGIES ---
  const STAGES = [
    {
      id: 1,
      name: 'Stage 1: Perimeter Gateway',
      nodes: [
        { id: 'ING1', type: NodeType.INGRESS, x: 100, y: 270, label: 'Gateway' },
        { id: 'SW1', type: NodeType.SWITCH, x: 280, y: 270, label: 'Switch-1' },
        { id: 'FW1', type: NodeType.FIREWALL, x: 480, y: 180, label: 'Filter-A' },
        { id: 'SCR1', type: NodeType.SCRUBBER, x: 480, y: 360, label: 'Filter-B' },
        { id: 'CORE', type: NodeType.CORE, x: 700, y: 270, label: 'Datacenter' }
      ],
      links: [
        { id: 'L1', from: 'ING1', to: 'SW1', bandwidth: 8 },
        { id: 'L2', from: 'SW1', to: 'FW1', bandwidth: 5 },
        { id: 'L3', from: 'SW1', to: 'SCR1', bandwidth: 5 },
        { id: 'L4', from: 'FW1', to: 'CORE', bandwidth: 6 },
        { id: 'L5', from: 'SCR1', to: 'CORE', bandwidth: 6 }
      ],
      spawnRate: 1.2,
      duration: 35
    },
    {
      id: 2,
      name: 'Stage 2: Redundant Backbone',
      nodes: [
        { id: 'ING1', type: NodeType.INGRESS, x: 90, y: 160, label: 'Edge-1' },
        { id: 'ING2', type: NodeType.INGRESS, x: 90, y: 380, label: 'Edge-2' },
        { id: 'SW1', type: NodeType.SWITCH, x: 260, y: 270, label: 'Core-SW' },
        { id: 'FW1', type: NodeType.FIREWALL, x: 450, y: 160, label: 'Firewall' },
        { id: 'HONEY1', type: NodeType.HONEYPOT, x: 450, y: 380, label: 'Honeypot' },
        { id: 'CORE', type: NodeType.CORE, x: 710, y: 270, label: 'Datacenter' }
      ],
      links: [
        { id: 'L1', from: 'ING1', to: 'SW1', bandwidth: 6 },
        { id: 'L2', from: 'ING2', to: 'SW1', bandwidth: 6 },
        { id: 'L3', from: 'SW1', to: 'FW1', bandwidth: 7 },
        { id: 'L4', from: 'SW1', to: 'HONEY1', bandwidth: 5 },
        { id: 'L5', from: 'FW1', to: 'CORE', bandwidth: 7 },
        { id: 'L6', from: 'HONEY1', to: 'CORE', bandwidth: 2 }
      ],
      spawnRate: 1.6,
      duration: 40
    },
    {
      id: 3,
      name: 'Stage 3: Multi-Tier DMZ',
      nodes: [
        { id: 'ING1', type: NodeType.INGRESS, x: 80, y: 270, label: 'Ingress' },
        { id: 'SW1', type: NodeType.SWITCH, x: 220, y: 180, label: 'SW-North' },
        { id: 'SW2', type: NodeType.SWITCH, x: 220, y: 360, label: 'SW-South' },
        { id: 'SCR1', type: NodeType.SCRUBBER, x: 420, y: 140, label: 'DDoS Scrub' },
        { id: 'FW1', type: NodeType.FIREWALL, x: 420, y: 270, label: 'Stateful-FW' },
        { id: 'HONEY1', type: NodeType.HONEYPOT, x: 420, y: 400, label: 'Sinkhole' },
        { id: 'CORE', type: NodeType.CORE, x: 710, y: 270, label: 'Datacenter' }
      ],
      links: [
        { id: 'L1', from: 'ING1', to: 'SW1', bandwidth: 7 },
        { id: 'L2', from: 'ING1', to: 'SW2', bandwidth: 7 },
        { id: 'L3', from: 'SW1', to: 'SCR1', bandwidth: 5 },
        { id: 'L4', from: 'SW1', to: 'FW1', bandwidth: 5 },
        { id: 'L5', from: 'SW2', to: 'FW1', bandwidth: 5 },
        { id: 'L6', from: 'SW2', to: 'HONEY1', bandwidth: 5 },
        { id: 'L7', from: 'SCR1', to: 'CORE', bandwidth: 6 },
        { id: 'L8', from: 'FW1', to: 'CORE', bandwidth: 8 },
        { id: 'L9', from: 'HONEY1', to: 'CORE', bandwidth: 3 }
      ],
      spawnRate: 2.0,
      duration: 45
    },
    {
      id: 4,
      name: 'Stage 4: Cloud Cross-Connect',
      nodes: [
        { id: 'ING1', type: NodeType.INGRESS, x: 80, y: 140, label: 'Region-A' },
        { id: 'ING2', type: NodeType.INGRESS, x: 80, y: 400, label: 'Region-B' },
        { id: 'SW1', type: NodeType.SWITCH, x: 240, y: 140, label: 'SW-A' },
        { id: 'SW2', type: NodeType.SWITCH, x: 240, y: 400, label: 'SW-B' },
        { id: 'FW1', type: NodeType.FIREWALL, x: 440, y: 140, label: 'WAF-A' },
        { id: 'SCR1', type: NodeType.SCRUBBER, x: 440, y: 270, label: 'BGP-Scrub' },
        { id: 'FW2', type: NodeType.FIREWALL, x: 440, y: 400, label: 'WAF-B' },
        { id: 'CORE', type: NodeType.CORE, x: 710, y: 270, label: 'Datacenter' }
      ],
      links: [
        { id: 'L1', from: 'ING1', to: 'SW1', bandwidth: 8 },
        { id: 'L2', from: 'ING2', to: 'SW2', bandwidth: 8 },
        { id: 'L3', from: 'SW1', to: 'FW1', bandwidth: 6 },
        { id: 'L4', from: 'SW1', to: 'SCR1', bandwidth: 6 },
        { id: 'L5', from: 'SW2', to: 'SCR1', bandwidth: 6 },
        { id: 'L6', from: 'SW2', to: 'FW2', bandwidth: 6 },
        { id: 'L7', from: 'FW1', to: 'CORE', bandwidth: 7 },
        { id: 'L8', from: 'SCR1', to: 'CORE', bandwidth: 8 },
        { id: 'L9', from: 'FW2', to: 'CORE', bandwidth: 7 }
      ],
      spawnRate: 2.4,
      duration: 50
    },
    {
      id: 5,
      name: 'Stage 5: Global Mesh Defense',
      nodes: [
        { id: 'ING1', type: NodeType.INGRESS, x: 70, y: 120, label: 'Tokyo' },
        { id: 'ING2', type: NodeType.INGRESS, x: 70, y: 270, label: 'London' },
        { id: 'ING3', type: NodeType.INGRESS, x: 70, y: 420, label: 'Frankfurt' },
        { id: 'SW1', type: NodeType.SWITCH, x: 230, y: 200, label: 'Core-Route1' },
        { id: 'SW2', type: NodeType.SWITCH, x: 230, y: 340, label: 'Core-Route2' },
        { id: 'SCR1', type: NodeType.SCRUBBER, x: 450, y: 120, label: 'Anycast-1' },
        { id: 'FW1', type: NodeType.FIREWALL, x: 450, y: 270, label: 'IPS-Cluster' },
        { id: 'HONEY1', type: NodeType.HONEYPOT, x: 450, y: 420, label: 'Decoy-Net' },
        { id: 'CORE', type: NodeType.CORE, x: 710, y: 270, label: 'Master Core' }
      ],
      links: [
        { id: 'L1', from: 'ING1', to: 'SW1', bandwidth: 8 },
        { id: 'L2', from: 'ING2', to: 'SW1', bandwidth: 7 },
        { id: 'L3', from: 'ING2', to: 'SW2', bandwidth: 7 },
        { id: 'L4', from: 'ING3', to: 'SW2', bandwidth: 8 },
        { id: 'L5', from: 'SW1', to: 'SCR1', bandwidth: 6 },
        { id: 'L6', from: 'SW1', to: 'FW1', bandwidth: 7 },
        { id: 'L7', from: 'SW2', to: 'FW1', bandwidth: 7 },
        { id: 'L8', from: 'SW2', to: 'HONEY1', bandwidth: 6 },
        { id: 'L9', from: 'SCR1', to: 'CORE', bandwidth: 8 },
        { id: 'L10', from: 'FW1', to: 'CORE', bandwidth: 9 },
        { id: 'L11', from: 'HONEY1', to: 'CORE', bandwidth: 4 }
      ],
      spawnRate: 3.0,
      duration: 60
    }
  ];

  // --- GAME ENGINE ---
  class PacketStormGame {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas ? canvas.getContext('2d') : null;
      this.audio = new CyberAudio();

      this.currentStageIdx = 0;
      this.gameState = 'START'; // 'START', 'PLAYING', 'VICTORY', 'GAMEOVER'
      this.speedMultiplier = 1.0;
      this.isPaused = false;

      this.credits = 150;
      this.coreUptime = 100;
      this.throughputMbps = 0;
      this.stageTimer = 0;
      this.spawnTimer = 0;
      this.packetIdCounter = 1;

      this.nodes = new Map();
      this.links = new Map();
      this.selectedNodeId = null;
    }

    loadStage(idx) {
      this.currentStageIdx = idx % STAGES.length;
      const stage = STAGES[this.currentStageIdx];

      this.nodes.clear();
      for (const n of stage.nodes) {
        this.nodes.set(n.id, new NetworkNode(n));
      }

      this.links.clear();
      for (const l of stage.links) {
        this.links.set(l.id, new NetworkLink(l));
      }

      this.credits = 150;
      this.coreUptime = 100;
      this.throughputMbps = 0;
      this.stageTimer = 0;
      this.spawnTimer = 0;
      this.selectedNodeId = null;
      this.gameState = 'PLAYING';
    }

    // Toggle switch target link
    toggleSwitch(nodeId) {
      const node = this.nodes.get(nodeId);
      if (!node || node.type !== NodeType.SWITCH) return;

      const outgoing = this.getOutgoingLinks(nodeId);
      if (outgoing.length <= 1) return;

      node.activeSwitchIndex = (node.activeSwitchIndex + 1) % outgoing.length;
    }

    getOutgoingLinks(nodeId) {
      const list = [];
      for (const l of this.links.values()) {
        if (l.from === nodeId) list.push(l);
      }
      return list;
    }

    upgradeNode(nodeId, newType, cost) {
      const node = this.nodes.get(nodeId);
      if (!node || this.credits < cost) return false;

      node.type = newType;
      node.level++;
      this.credits -= cost;
      return true;
    }

    spawnPacket() {
      const ingressNodes = Array.from(this.nodes.values()).filter(n => n.type === NodeType.INGRESS);
      if (ingressNodes.length === 0) return;

      const ing = ingressNodes[Math.floor(Math.random() * ingressNodes.length)];
      const outgoing = this.getOutgoingLinks(ing.id);
      if (outgoing.length === 0) return;

      const link = outgoing[0]; // ingress always connects to its first link
      if (link.inFlight.length >= link.bandwidth) {
        // Link saturated, dropped at ingress
        link.droppedCount++;
        return;
      }

      // Random packet distribution (60% benign, 40% threat)
      const roll = Math.random();
      let type;
      if (roll < 0.35) type = PacketType.LEGIT_HTTP;
      else if (roll < 0.60) type = PacketType.LEGIT_DNS;
      else if (roll < 0.75) type = PacketType.WORM;
      else if (roll < 0.90) type = PacketType.VOLUMETRIC_FLOOD;
      else type = PacketType.MALFORMED;

      const pkt = new Packet({
        id: `P_${this.packetIdCounter++}`,
        type,
        value: type.startsWith('LEGIT') ? 15 : 0
      });
      pkt.currentLinkId = link.id;
      pkt.currentNodeId = ing.id;
      link.inFlight.push(pkt);
    }

    update(dt) {
      if (this.gameState !== 'PLAYING' || this.isPaused) return;

      const effectiveDt = dt * this.speedMultiplier;
      this.stageTimer += effectiveDt;
      this.spawnTimer += effectiveDt;

      const stage = STAGES[this.currentStageIdx];
      const spawnInterval = 1 / stage.spawnRate;

      // Spawn packets
      if (this.spawnTimer >= spawnInterval) {
        this.spawnPacket();
        this.spawnTimer -= spawnInterval;
      }

      let deliveredBits = 0;

      // Process in-flight packets along all links
      for (const link of this.links.values()) {
        for (let i = link.inFlight.length - 1; i >= 0; i--) {
          const pkt = link.inFlight[i];
          pkt.progress += effectiveDt * (0.8 / link.latency);

          if (pkt.progress >= 1.0) {
            // Reached destination node of this link
            link.inFlight.splice(i, 1);
            this.handleNodeArrival(pkt, link.to);
            deliveredBits += pkt.size * 8;
          }
        }
      }

      this.throughputMbps = Math.round(deliveredBits * 10);

      // Check Victory or Game Over
      if (this.stageTimer >= stage.duration && this.coreUptime > 0) {
        this.gameState = 'VICTORY';
      }
      if (this.coreUptime <= 0) {
        this.gameState = 'GAMEOVER';
      }
    }

    handleNodeArrival(pkt, targetNodeId) {
      const node = this.nodes.get(targetNodeId);
      if (!node) return;

      // 1. Process Core arrival
      if (node.type === NodeType.CORE) {
        if (pkt.isMalicious()) {
          this.coreUptime = Math.max(0, this.coreUptime - (pkt.type === PacketType.VOLUMETRIC_FLOOD ? 8 : 4));
          this.audio.playDamage();
        } else {
          this.credits += pkt.value;
          this.audio.playDeliver();
        }
        return;
      }

      // 2. Process Security Filtering Nodes
      if (node.type === NodeType.FIREWALL) {
        // Firewall blocks Worms & Malformed traffic
        if (pkt.type === PacketType.WORM || pkt.type === PacketType.MALFORMED) {
          this.audio.playScrub();
          return; // Scrubbed!
        }
      } else if (node.type === NodeType.SCRUBBER) {
        // Scrubber cleans Volumetric Floods & Malformed traffic
        if (pkt.type === PacketType.VOLUMETRIC_FLOOD || pkt.type === PacketType.MALFORMED) {
          this.audio.playScrub();
          return; // Scrubbed!
        }
      } else if (node.type === NodeType.HONEYPOT) {
        // Honeypot traps all malicious traffic
        if (pkt.isMalicious()) {
          this.credits += 5; // Bounty!
          this.audio.playScrub();
          return; // Trapped!
        }
      }

      // 3. Route to Next Link
      const outgoing = this.getOutgoingLinks(node.id);
      if (outgoing.length === 0) return;

      let nextLink;
      if (node.type === NodeType.SWITCH) {
        const idx = node.activeSwitchIndex % outgoing.length;
        nextLink = outgoing[idx];
      } else {
        nextLink = outgoing[0];
      }

      // Check link capacity clamping
      if (nextLink.inFlight.length >= nextLink.bandwidth) {
        nextLink.droppedCount++;
        return; // Saturated, dropped!
      }

      pkt.progress = 0;
      pkt.currentLinkId = nextLink.id;
      pkt.currentNodeId = node.id;
      nextLink.inFlight.push(pkt);
    }

    render() {
      if (!this.ctx) return;
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#020617';
      ctx.fillRect(0, 0, w, h);

      // Grid backdrop
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Draw Links
      for (const link of this.links.values()) {
        const fromNode = this.nodes.get(link.from);
        const toNode = this.nodes.get(link.to);
        if (!fromNode || !toNode) continue;

        const isSwitchActive = (fromNode.type !== NodeType.SWITCH) ||
          (this.getOutgoingLinks(fromNode.id)[fromNode.activeSwitchIndex % this.getOutgoingLinks(fromNode.id).length] === link);

        ctx.strokeStyle = isSwitchActive ? (link.inFlight.length >= link.bandwidth ? '#ef4444' : '#0284c7') : '#1e293b';
        ctx.lineWidth = isSwitchActive ? 3 : 1.5;
        ctx.beginPath();
        ctx.moveTo(fromNode.x, fromNode.y);
        ctx.lineTo(toNode.x, toNode.y);
        ctx.stroke();

        // Render In-flight packets
        for (const pkt of link.inFlight) {
          const px = fromNode.x + (toNode.x - fromNode.x) * pkt.progress;
          const py = fromNode.y + (toNode.y - fromNode.y) * pkt.progress;

          ctx.fillStyle = pkt.isMalicious() ? '#ef4444' : '#10b981';
          ctx.beginPath();
          ctx.arc(px, py, pkt.type === PacketType.VOLUMETRIC_FLOOD ? 6 : 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Draw Nodes
      for (const node of this.nodes.values()) {
        const isSelected = this.selectedNodeId === node.id;
        ctx.save();
        ctx.translate(node.x, node.y);

        let color = '#38bdf8';
        if (node.type === NodeType.CORE) color = '#10b981';
        if (node.type === NodeType.FIREWALL) color = '#f59e0b';
        if (node.type === NodeType.SCRUBBER) color = '#8b5cf6';
        if (node.type === NodeType.HONEYPOT) color = '#ec4899';
        if (node.type === NodeType.INGRESS) color = '#06b6d4';

        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = isSelected ? '#ffffff' : color;
        ctx.lineWidth = isSelected ? 3 : 2;
        ctx.beginPath();
        ctx.arc(0, 0, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Node label
        ctx.fillStyle = '#f8fafc';
        ctx.font = '10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(node.label, 0, 28);
        ctx.restore();
      }
    }
  }

  // --- BROWSER DOM INITIALIZATION ---
  if (typeof window !== 'undefined') {
    window.addEventListener('DOMContentLoaded', () => {
      const canvas = document.getElementById('game-canvas');
      if (!canvas) return;

      const game = new PacketStormGame(canvas);
      window.packetStormInstance = game;

      const overlay = document.getElementById('overlay-screen');
      const startBtn = document.getElementById('start-btn');
      const title = document.getElementById('overlay-title');
      const msg = document.getElementById('overlay-msg');

      const uptimeBar = document.getElementById('uptime-bar');
      const throughputVal = document.getElementById('throughput-val');
      const creditsVal = document.getElementById('credits-val');
      const waveVal = document.getElementById('wave-val');
      const speedBtn = document.getElementById('speed-btn');
      const pauseBtn = document.getElementById('pause-btn');

      const desc = document.getElementById('selected-node-desc');
      const btnFw = document.getElementById('btn-upgrade-firewall');
      const btnScrub = document.getElementById('btn-upgrade-scrubber');
      const btnHoney = document.getElementById('btn-upgrade-honeypot');

      startBtn.addEventListener('click', () => {
        game.audio.init();
        if (game.gameState === 'VICTORY') {
          game.loadStage(game.currentStageIdx + 1);
        } else {
          game.loadStage(game.currentStageIdx);
        }
        overlay.classList.add('hidden');
      });

      speedBtn.addEventListener('click', () => {
        game.speedMultiplier = game.speedMultiplier === 1.0 ? 2.0 : 1.0;
        speedBtn.textContent = `${game.speedMultiplier}x`;
      });

      pauseBtn.addEventListener('click', () => {
        game.isPaused = !game.isPaused;
        pauseBtn.textContent = game.isPaused ? 'RESUME' : 'PAUSE';
      });

      canvas.addEventListener('click', (e) => {
        const rect = canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;

        // Check if any node was clicked
        for (const node of game.nodes.values()) {
          if (Math.hypot(node.x - mx, node.y - my) <= 22) {
            game.selectedNodeId = node.id;
            if (node.type === NodeType.SWITCH) {
              game.toggleSwitch(node.id);
            }
            updateInspector();
            return;
          }
        }
      });

      function updateInspector() {
        const node = game.nodes.get(game.selectedNodeId);
        if (!node) {
          desc.textContent = 'Select any node on the network map';
          btnFw.disabled = true;
          btnScrub.disabled = true;
          btnHoney.disabled = true;
          return;
        }

        desc.textContent = `${node.label} (${node.type}) - Level ${node.level}`;
        const canUpgrade = node.type !== NodeType.CORE && node.type !== NodeType.INGRESS;
        btnFw.disabled = !canUpgrade || game.credits < 50;
        btnScrub.disabled = !canUpgrade || game.credits < 80;
        btnHoney.disabled = !canUpgrade || game.credits < 60;
      }

      btnFw.addEventListener('click', () => {
        if (game.upgradeNode(game.selectedNodeId, NodeType.FIREWALL, 50)) updateInspector();
      });
      btnScrub.addEventListener('click', () => {
        if (game.upgradeNode(game.selectedNodeId, NodeType.SCRUBBER, 80)) updateInspector();
      });
      btnHoney.addEventListener('click', () => {
        if (game.upgradeNode(game.selectedNodeId, NodeType.HONEYPOT, 60)) updateInspector();
      });

      let lastTime = performance.now();
      function loop(now) {
        const dt = Math.min(0.1, (now - lastTime) / 1000);
        lastTime = now;

        game.update(dt);
        game.render();

        if (uptimeBar) uptimeBar.style.width = `${Math.max(0, game.coreUptime)}%`;
        if (throughputVal) throughputVal.textContent = `${game.throughputMbps} Mbps`;
        if (creditsVal) creditsVal.textContent = `$${game.credits}`;
        if (waveVal) waveVal.textContent = `${game.currentStageIdx + 1} / ${STAGES.length}`;

        if (game.gameState === 'VICTORY') {
          title.textContent = 'NETWORK SECURED';
          msg.textContent = `Stage ${game.currentStageIdx + 1} defended successfully! Core uptime preserved at ${Math.round(game.coreUptime)}%.`;
          startBtn.textContent = 'NEXT STAGE';
          overlay.classList.remove('hidden');
        } else if (game.gameState === 'GAMEOVER') {
          title.textContent = 'CORE SYSTEM OFFLINE';
          msg.textContent = 'Malicious DDoS traffic overwhelmed the Datacenter.';
          startBtn.textContent = 'RETRY DEFENSE';
          overlay.classList.remove('hidden');
        }

        requestAnimationFrame(loop);
      }
      requestAnimationFrame(loop);
    });
  }

  const API = {
    NodeType,
    PacketType,
    NetworkNode,
    NetworkLink,
    Packet,
    STAGES,
    PacketStormGame
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof window !== 'undefined') {
    window.PacketStorm = API;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);


/* Centralized AudioContext Registry & ARCADEVERSE_TEARDOWN Cleanup (#4723: Packet Storm) */
(function initAudioLifecycle_4723() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const STORAGE_KEY = "av_muted_4723";
  const contexts = new Set();
  const timers = new Set();
  let muted = false;
  let tornDown = false;
  let muteBtn = null;

  try { muted = window.localStorage.getItem(STORAGE_KEY) === "true"; } catch (_) {}

  function createSafeContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      const ctx = new AudioCtx();
      contexts.add(ctx);
      return ctx;
    } catch (_) {
      return null;
    }
  }
  function registerContext(ctx) { if (ctx) contexts.add(ctx); return ctx; }
  function trackTimer(id) { if (id != null) timers.add(id); return id; }
  function clearAllTimers() {
    timers.forEach(function (id) { try { clearTimeout(id); } catch (_) {} try { clearInterval(id); } catch (_) {} });
    timers.clear();
  }
  function suspendAll() {
    contexts.forEach(function (ctx) {
      if (ctx && ctx.state === "running" && typeof ctx.suspend === "function") { try { ctx.suspend(); } catch (_) {} }
    });
  }
  function resumeAll() {
    if (muted || tornDown) return;
    contexts.forEach(function (ctx) {
      if (ctx && ctx.state === "suspended" && typeof ctx.resume === "function") { try { ctx.resume(); } catch (_) {} }
    });
  }
  function closeAll() {
    clearAllTimers();
    contexts.forEach(function (ctx) {
      if (ctx && ctx.state !== "closed" && typeof ctx.close === "function") { try { ctx.close(); } catch (_) {} }
    });
    contexts.clear();
  }
  function syncMuteUi() {
    if (!muteBtn) return;
    muteBtn.setAttribute("aria-pressed", muted ? "true" : "false");
    muteBtn.textContent = muted ? "Audio: Off" : "Audio: On";
  }
  function toggleMute() {
    muted = !muted;
    try { window.localStorage.setItem(STORAGE_KEY, muted ? "true" : "false"); } catch (_) {}
    if (muted) suspendAll(); else resumeAll();
    syncMuteUi();
  }
  function buildMuteControl() {
    if (document.getElementById("av-mute-btn-4723")) return;
    muteBtn = document.createElement("button");
    muteBtn.id = "av-mute-btn-4723";
    muteBtn.type = "button";
    muteBtn.setAttribute("aria-label", "Toggle audio mute for Packet Storm");
    muteBtn.style.cssText = "position:fixed;bottom:calc(env(safe-area-inset-bottom,0px)+0.6rem);left:calc(env(safe-area-inset-left,0px)+0.6rem);padding:0.3rem 0.65rem;border-radius:999px;border:1px solid rgba(148,163,184,0.35);background:rgba(15,23,42,0.82);color:#f8fafc;font:600 0.75rem system-ui,-apple-system,sans-serif;cursor:pointer;z-index:940;";
    muteBtn.addEventListener("click", toggleMute);
    document.body.appendChild(muteBtn);
    syncMuteUi();
  }
  function onUnlock() { resumeAll(); }
  function onVis() { if (document.hidden) suspendAll(); else resumeAll(); }
  function onMsg(e) { if (e && e.data && e.data.type === "ARCADEVERSE_TEARDOWN") teardown(); }
  function teardown() {
    if (tornDown) return;
    tornDown = true;
    closeAll();
    document.removeEventListener("pointerdown", onUnlock);
    document.removeEventListener("keydown", onUnlock);
    document.removeEventListener("visibilitychange", onVis);
    window.removeEventListener("pagehide", teardown);
    window.removeEventListener("message", onMsg);
    if (muteBtn && muteBtn.parentNode) muteBtn.parentNode.removeChild(muteBtn);
  }
  function init() {
    if (tornDown) return;
    buildMuteControl();
    document.addEventListener("pointerdown", onUnlock, { passive: true });
    document.addEventListener("keydown", onUnlock, { passive: true });
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", teardown, { once: true });
    window.addEventListener("message", onMsg);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
  window.__avAudioLifecycle_4723 = { createSafeContext, registerContext, trackTimer, suspendAll, resumeAll, closeAll, toggleMute, teardown };
})();
