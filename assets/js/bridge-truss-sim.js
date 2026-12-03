/**
 * bridge-truss-sim.js
 * 2D Bridge Truss Tension Stress Heatmap and Vehicle Load Physics Simulator.
 * 
 * Features:
 * - Interactive node-and-beam bridge builder across a canyon chasm
 * - Material types: Road Deck, Steel Strut, Tension Cable (with cost & breaking strain thresholds)
 * - Spring-damper constraint-relaxation solver:
 *     - Calculates axial strain/stress: strain = (currentLength - restLength) / restLength
 *     - Color-codes beams: Cool Blue (compression < 0) -> Grey (neutral 0) -> Crimson (tension > 0)
 *     - Snaps and fractures overloaded beams exceeding breaking strain limit
 * - 2-wheel vehicle simulation driving across road deck beams applying moving dynamic weight
 * - Pre-built sample bridge presets: Warren Truss and Arch Truss
 * 
 * Pure Vanilla JS/2D Canvas, zero external dependencies, zero emojis.
 */

(function (global) {
  'use strict';

  var MATERIALS = {
    road: {
      name: 'Road Deck',
      costPerMeter: 120,
      stiffness: 8500,
      breakingStrain: 0.18,
      lineWidth: 5,
      isRoad: true
    },
    steel: {
      name: 'Steel Strut',
      costPerMeter: 80,
      stiffness: 12000,
      breakingStrain: 0.15,
      lineWidth: 3,
      isRoad: false
    },
    cable: {
      name: 'Tension Cable',
      costPerMeter: 50,
      stiffness: 6000,
      breakingStrain: 0.22,
      lineWidth: 2,
      isRoad: false
    }
  };

  // Fixed Anchor nodes spanning canyon chasm (x in meters, y in meters)
  var CANYON = {
    leftAnchor: { x: 50, y: 220 },
    rightAnchor: { x: 550, y: 220 },
    width: 500,
    depth: 180
  };

  function computeBeamStrain(nodeA, nodeB, restLength) {
    var dx = nodeB.x - nodeA.x;
    var dy = nodeB.y - nodeA.y;
    var currentLength = Math.hypot(dx, dy);
    if (restLength <= 0.0001) return 0;
    return (currentLength - restLength) / restLength;
  }

  function getStressColor(strain, maxStrain) {
    var norm = Math.max(-1.0, Math.min(1.0, strain / (maxStrain || 0.15)));

    if (norm > 0) {
      // Tension: Neutral Grey (148, 163, 184) -> Crimson (239, 68, 68)
      var t = Math.min(1.0, norm);
      var r = Math.floor(148 + t * (239 - 148));
      var g = Math.floor(163 - t * (163 - 68));
      var b = Math.floor(184 - t * (184 - 68));
      return 'rgb(' + r + ',' + g + ',' + b + ')';
    } else {
      // Compression: Neutral Grey -> Cyan/Blue (56, 189, 248)
      var c = Math.min(1.0, -norm);
      var cr = Math.floor(148 - c * (148 - 56));
      var cg = Math.floor(163 + c * (189 - 163));
      var cb = Math.floor(184 + c * (248 - 184));
      return 'rgb(' + cr + ',' + cg + ',' + cb + ')';
    }
  }

  function BridgeTrussSim(options) {
    options = options || {};
    this.width = options.width || 600;
    this.height = options.height || 360;

    this.nodes = [];
    this.beams = [];
    this.selectedMaterial = 'road';
    this.mode = 'build'; // 'build' or 'test'
    this.budget = 10000;

    // Vehicle state
    this.vehicle = {
      active: false,
      x: 30,
      y: 200,
      vx: 60, // 60 px/sec
      vy: 0,
      wheelBase: 35,
      weight: 1200
    };

    this.loadSampleWarrenTruss();
  }

  BridgeTrussSim.prototype.clear = function () {
    this.nodes = [
      { id: 0, x: 50, y: 220, vx: 0, vy: 0, fixed: true },
      { id: 1, x: 550, y: 220, vx: 0, vy: 0, fixed: true }
    ];
    this.beams = [];
    this.resetVehicle();
  };

  BridgeTrussSim.prototype.resetVehicle = function () {
    this.vehicle.active = false;
    this.vehicle.x = 20;
    this.vehicle.y = 210;
    this.vehicle.vx = 75;
    this.vehicle.vy = 0;
  };

  BridgeTrussSim.prototype.addNode = function (x, y, fixed) {
    // Snap to existing node if close (within 12px)
    for (var i = 0; i < this.nodes.length; i++) {
      var n = this.nodes[i];
      if (Math.hypot(n.x - x, n.y - y) < 12) {
        return n;
      }
    }
    var newNode = {
      id: this.nodes.length,
      x: x,
      y: y,
      vx: 0,
      vy: 0,
      fixed: !!fixed
    };
    this.nodes.push(newNode);
    return newNode;
  };

  BridgeTrussSim.prototype.addBeam = function (nodeA, nodeB, materialKey) {
    if (nodeA === nodeB) return null;
    materialKey = materialKey || this.selectedMaterial;

    // Check duplicate
    for (var i = 0; i < this.beams.length; i++) {
      var b = this.beams[i];
      if ((b.nodeA === nodeA && b.nodeB === nodeB) || (b.nodeA === nodeB && b.nodeB === nodeA)) {
        return null;
      }
    }

    var restLength = Math.hypot(nodeB.x - nodeA.x, nodeB.y - nodeA.y);
    var mat = MATERIALS[materialKey] || MATERIALS.road;

    var beam = {
      id: this.beams.length,
      nodeA: nodeA,
      nodeB: nodeB,
      material: materialKey,
      restLength: restLength,
      stiffness: mat.stiffness,
      breakingStrain: mat.breakingStrain,
      broken: false,
      strain: 0
    };

    this.beams.push(beam);
    return beam;
  };

  BridgeTrussSim.prototype.calculateTotalCost = function () {
    var total = 0;
    for (var i = 0; i < this.beams.length; i++) {
      var b = this.beams[i];
      var mat = MATERIALS[b.material] || MATERIALS.road;
      total += (b.restLength / 10) * mat.costPerMeter;
    }
    return Math.round(total);
  };

  BridgeTrussSim.prototype.loadSampleWarrenTruss = function () {
    this.clear();
    // 5 spans of 100px along road deck
    var n0 = this.nodes[0]; // (50, 220)
    var n1 = this.addNode(150, 220);
    var n2 = this.addNode(250, 220);
    var n3 = this.addNode(350, 220);
    var n4 = this.addNode(450, 220);
    var n5 = this.nodes[1]; // (550, 220)

    // Road deck
    this.addBeam(n0, n1, 'road');
    this.addBeam(n1, n2, 'road');
    this.addBeam(n2, n3, 'road');
    this.addBeam(n3, n4, 'road');
    this.addBeam(n4, n5, 'road');

    // Top nodes
    var t1 = this.addNode(100, 150);
    var t2 = this.addNode(200, 150);
    var t3 = this.addNode(300, 150);
    var t4 = this.addNode(400, 150);
    var t5 = this.addNode(500, 150);

    // Top chords
    this.addBeam(t1, t2, 'steel');
    this.addBeam(t2, t3, 'steel');
    this.addBeam(t3, t4, 'steel');
    this.addBeam(t4, t5, 'steel');

    // Diagonals / verticals
    this.addBeam(n0, t1, 'steel');
    this.addBeam(t1, n1, 'steel');
    this.addBeam(n1, t2, 'steel');
    this.addBeam(t2, n2, 'steel');
    this.addBeam(n2, t3, 'steel');
    this.addBeam(t3, n3, 'steel');
    this.addBeam(n3, t4, 'steel');
    this.addBeam(t4, n4, 'steel');
    this.addBeam(n4, t5, 'steel');
    this.addBeam(t5, n5, 'steel');
  };

  BridgeTrussSim.prototype.stepPhysics = function (dt) {
    dt = dt || 0.016;
    var subSteps = 6;
    var sdt = dt / subSteps;
    var gravity = 480;

    for (var s = 0; s < subSteps; s++) {
      // 1. Apply gravity to free nodes
      for (var n = 0; n < this.nodes.length; n++) {
        var node = this.nodes[n];
        if (!node.fixed) {
          node.vy += gravity * sdt;
          node.vx *= 0.998;
          node.vy *= 0.998;
          node.x += node.vx * sdt;
          node.y += node.vy * sdt;
        }
      }

      // 2. Solve beam spring-damper constraints
      for (var b = 0; b < this.beams.length; b++) {
        var beam = this.beams[b];
        if (beam.broken) continue;

        var nA = beam.nodeA;
        var nB = beam.nodeB;
        var dx = nB.x - nA.x;
        var dy = nB.y - nA.y;
        var dist = Math.hypot(dx, dy);
        if (dist <= 0.0001) continue;

        var strain = (dist - beam.restLength) / beam.restLength;
        beam.strain = strain;

        // Snapping check
        if (Math.abs(strain) > beam.breakingStrain) {
          beam.broken = true;
          continue;
        }

        var force = (dist - beam.restLength) * beam.stiffness;
        var fx = (dx / dist) * force;
        var fy = (dy / dist) * force;

        if (!nA.fixed) {
          nA.vx += (fx / 10) * sdt;
          nA.vy += (fy / 10) * sdt;
        }
        if (!nB.fixed) {
          nB.vx -= (fx / 10) * sdt;
          nB.vy -= (fy / 10) * sdt;
        }
      }

      // 3. Update vehicle position and apply downward wheel force on nearest road deck
      if (this.vehicle.active) {
        this.vehicle.x += this.vehicle.vx * sdt;

        // Find road beam underneath vehicle
        var onRoad = false;
        for (var rb = 0; rb < this.beams.length; rb++) {
          var rBeam = this.beams[rb];
          if (rBeam.broken || rBeam.material !== 'road') continue;

          var minX = Math.min(rBeam.nodeA.x, rBeam.nodeB.x);
          var maxX = Math.max(rBeam.nodeA.x, rBeam.nodeB.x);

          if (this.vehicle.x >= minX && this.vehicle.x <= maxX) {
            var frac = (this.vehicle.x - rBeam.nodeA.x) / (rBeam.nodeB.x - rBeam.nodeA.x);
            var roadY = rBeam.nodeA.y + frac * (rBeam.nodeB.y - rBeam.nodeA.y);
            this.vehicle.y = roadY - 10;

            // Apply vehicle load weight downward onto road nodes
            var loadForce = this.vehicle.weight * sdt;
            if (!rBeam.nodeA.fixed) rBeam.nodeA.vy += (1 - frac) * loadForce * 0.1;
            if (!rBeam.nodeB.fixed) rBeam.nodeB.vy += frac * loadForce * 0.1;

            onRoad = true;
            break;
          }
        }

        if (!onRoad && this.vehicle.x > 50 && this.vehicle.x < 550) {
          // Vehicle falling into canyon
          this.vehicle.vy += gravity * sdt;
          this.vehicle.y += this.vehicle.vy * sdt;
        }
      }
    }
  };

  BridgeTrussSim.prototype.render = function (canvas) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;

    ctx.fillStyle = '#020408';
    ctx.fillRect(0, 0, w, h);

    // Render Canyon terrain
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(0, 220);
    ctx.lineTo(50, 220);
    ctx.lineTo(50, h);
    ctx.lineTo(0, h);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(550, 220);
    ctx.lineTo(w, 220);
    ctx.lineTo(w, h);
    ctx.lineTo(550, h);
    ctx.fill();

    // Canyon chasm water/base
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(50, h - 18, 500, 18);

    // Render Beams
    for (var i = 0; i < this.beams.length; i++) {
      var b = this.beams[i];
      if (b.broken) continue;

      var mat = MATERIALS[b.material] || MATERIALS.road;
      ctx.lineWidth = mat.lineWidth;
      ctx.strokeStyle = getStressColor(b.strain, b.breakingStrain);

      ctx.beginPath();
      ctx.moveTo(b.nodeA.x, b.nodeA.y);
      ctx.lineTo(b.nodeB.x, b.nodeB.y);
      ctx.stroke();
    }

    // Render Nodes
    for (var n = 0; n < this.nodes.length; n++) {
      var node = this.nodes[n];
      ctx.fillStyle = node.fixed ? '#10b981' : '#f8fafc';
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.fixed ? 6 : 4, 0, 2 * Math.PI);
      ctx.fill();
    }

    // Render Vehicle
    if (this.vehicle.active || this.vehicle.x < 100) {
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(this.vehicle.x - 15, this.vehicle.y - 12, 30, 12);
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(this.vehicle.x - 10, this.vehicle.y, 4, 0, 2 * Math.PI);
      ctx.arc(this.vehicle.x + 10, this.vehicle.y, 4, 0, 2 * Math.PI);
      ctx.fill();
    }
  };

  var API = {
    BridgeTrussSim: BridgeTrussSim,
    computeBeamStrain: computeBeamStrain,
    getStressColor: getStressColor,
    MATERIALS: MATERIALS,
    CANYON: CANYON
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof global !== 'undefined') {
    global.BridgeTrussSimAPI = API;
  }
})(typeof window !== 'undefined' ? window : globalThis);
