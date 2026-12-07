/**
 * ArcadeVerse - N-Body Barnes-Hut Quadtree Gravitational Galaxy-Collision Simulator
 * Architectural Implementation for Issue #2329
 *
 * - Dynamic O(N log N) Barnes-Hut Quadtree spatial subdivision with center-of-mass
 *   multipole approximation (theta opening-angle threshold) and Kick-Drift-Kick Leapfrog
 *   symplectic integrator.
 * - Simulates 1,000+ star colliding spiral galaxies with optional Quadtree overlay.
 * - 100% Pure Vanilla JS / 2D Canvas; zero external libs, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeBarnesHutGalaxy = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_TREE_DEPTH = 24;

  function createRng(seed) {
    var s = (seed >>> 0) || 2329;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function QuadNode(cx, cy, size) {
    this.cx = cx;
    this.cy = cy;
    this.size = size;
    this.totalMass = 0;
    this.comX = 0;
    this.comY = 0;
    this.body = null;
    this.extraBodies = null;
    this.isLeaf = true;
    this.children = null; // [NW, NE, SW, SE]
  }

  QuadNode.prototype.subdivide = function () {
    var half = this.size * 0.5;
    var q = this.size * 0.25;
    this.children = [
      new QuadNode(this.cx - q, this.cy - q, half),
      new QuadNode(this.cx + q, this.cy - q, half),
      new QuadNode(this.cx - q, this.cy + q, half),
      new QuadNode(this.cx + q, this.cy + q, half)
    ];
    this.isLeaf = false;
  };

  QuadNode.prototype.quadIndex = function (x, y) {
    var east = x >= this.cx ? 1 : 0;
    var south = y >= this.cy ? 2 : 0;
    return east | south;
  };

  QuadNode.prototype.insert = function (body, depth) {
    var d = depth || 0;
    var newMass = this.totalMass + body.mass;
    if (newMass > 0) {
      this.comX = (this.comX * this.totalMass + body.x * body.mass) / newMass;
      this.comY = (this.comY * this.totalMass + body.y * body.mass) / newMass;
    }
    this.totalMass = newMass;

    if (this.isLeaf) {
      if (this.body === null) {
        this.body = body;
        return;
      }
      if (d >= MAX_TREE_DEPTH) {
        if (!this.extraBodies) this.extraBodies = [];
        this.extraBodies.push(body);
        return;
      }
      var existing = this.body;
      this.body = null;
      this.subdivide();
      this.children[this.quadIndex(existing.x, existing.y)].insert(existing, d + 1);
      this.children[this.quadIndex(body.x, body.y)].insert(body, d + 1);
      return;
    }

    this.children[this.quadIndex(body.x, body.y)].insert(body, d + 1);
  };

  function buildQuadtree(bodies) {
    if (!bodies || bodies.length === 0) return null;
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (var i = 0; i < bodies.length; i++) {
      var b = bodies[i];
      if (b.x < minX) minX = b.x;
      if (b.y < minY) minY = b.y;
      if (b.x > maxX) maxX = b.x;
      if (b.y > maxY) maxY = b.y;
    }
    var span = Math.max(maxX - minX, maxY - minY, 10) * 1.02;
    var root = new QuadNode((minX + maxX) * 0.5, (minY + maxY) * 0.5, span);
    for (var j = 0; j < bodies.length; j++) {
      root.insert(bodies[j], 0);
    }
    return root;
  }

  function accumulateNodeForce(body, node, theta, G, softSq, out) {
    if (!node || node.totalMass === 0) return;

    if (node.isLeaf) {
      if (node.body && node.body !== body) {
        var dx1 = node.body.x - body.x;
        var dy1 = node.body.y - body.y;
        var d2 = dx1 * dx1 + dy1 * dy1 + softSq;
        var invD3 = (G * node.body.mass) / (d2 * Math.sqrt(d2));
        out.ax += dx1 * invD3;
        out.ay += dy1 * invD3;
      }
      if (node.extraBodies) {
        for (var e = 0; e < node.extraBodies.length; e++) {
          var eb = node.extraBodies[e];
          if (eb === body) continue;
          var dxe = eb.x - body.x;
          var dye = eb.y - body.y;
          var de2 = dxe * dxe + dye * dye + softSq;
          var invDe3 = (G * eb.mass) / (de2 * Math.sqrt(de2));
          out.ax += dxe * invDe3;
          out.ay += dye * invDe3;
        }
      }
      return;
    }

    var dx = node.comX - body.x;
    var dy = node.comY - body.y;
    var distSq = dx * dx + dy * dy;
    var dist = Math.sqrt(distSq);

    if (dist > 0 && node.size / dist < theta) {
      var d2m = distSq + softSq;
      var invD3m = (G * node.totalMass) / (d2m * Math.sqrt(d2m));
      out.ax += dx * invD3m;
      out.ay += dy * invD3m;
      return;
    }

    for (var c = 0; c < 4; c++) {
      accumulateNodeForce(body, node.children[c], theta, G, softSq, out);
    }
  }

  function computeBarnesHutForces(bodies, tree, options) {
    var opts = options || {};
    var theta = Number.isFinite(opts.theta) ? opts.theta : 0.6;
    var G = Number.isFinite(opts.G) ? opts.G : 1.0;
    var softSq = Number.isFinite(opts.softeningSq) ? opts.softeningSq : 16.0;

    var accels = new Array(bodies.length);
    for (var i = 0; i < bodies.length; i++) {
      var out = { ax: 0, ay: 0 };
      accumulateNodeForce(bodies[i], tree, theta, G, softSq, out);
      accels[i] = out;
    }
    return accels;
  }

  function computeDirectForces(bodies, options) {
    var opts = options || {};
    var G = Number.isFinite(opts.G) ? opts.G : 1.0;
    var softSq = Number.isFinite(opts.softeningSq) ? opts.softeningSq : 16.0;
    var accels = new Array(bodies.length);

    for (var i = 0; i < bodies.length; i++) {
      var ax = 0;
      var ay = 0;
      var bi = bodies[i];
      for (var j = 0; j < bodies.length; j++) {
        if (i === j) continue;
        var bj = bodies[j];
        var dx = bj.x - bi.x;
        var dy = bj.y - bi.y;
        var d2 = dx * dx + dy * dy + softSq;
        var invD3 = (G * bj.mass) / (d2 * Math.sqrt(d2));
        ax += dx * invD3;
        ay += dy * invD3;
      }
      accels[i] = { ax: ax, ay: ay };
    }
    return accels;
  }

  /**
   * Kick-Drift-Kick Leapfrog symplectic step.
   */
  function stepBarnesHut(bodies, options) {
    var opts = options || {};
    var dt = Number.isFinite(opts.dt) ? opts.dt : 0.08;
    var tree1 = buildQuadtree(bodies);
    var acc1 = computeBarnesHutForces(bodies, tree1, opts);

    for (var i = 0; i < bodies.length; i++) {
      bodies[i].vx += 0.5 * acc1[i].ax * dt;
      bodies[i].vy += 0.5 * acc1[i].ay * dt;
      bodies[i].x += bodies[i].vx * dt;
      bodies[i].y += bodies[i].vy * dt;
    }

    var tree2 = buildQuadtree(bodies);
    var acc2 = computeBarnesHutForces(bodies, tree2, opts);
    for (var j = 0; j < bodies.length; j++) {
      bodies[j].vx += 0.5 * acc2[j].ax * dt;
      bodies[j].vy += 0.5 * acc2[j].ay * dt;
    }
    return tree2;
  }

  function computeTotalMass(bodies) {
    var sum = 0;
    for (var i = 0; i < bodies.length; i++) sum += bodies[i].mass;
    return sum;
  }

  function createCollidingGalaxies(starsPerGalaxy, seed) {
    var count = starsPerGalaxy || 520;
    var rng = createRng(seed || 2329);
    var bodies = [];
    var G = 1.0;

    function addGalaxy(cx, cy, vxBulk, vyBulk, coreMass, color) {
      bodies.push({ x: cx, y: cy, vx: vxBulk, vy: vyBulk, mass: coreMass, color: '#fef08a', isCore: true });
      for (var i = 0; i < count; i++) {
        var r = 14 + Math.pow(rng(), 0.75) * 145;
        var arm = (i % 2) * Math.PI;
        var angle = arm + r * 0.035 + (rng() - 0.5) * 0.55;
        var x = cx + Math.cos(angle) * r;
        var y = cy + Math.sin(angle) * r;
        var speed = Math.sqrt((G * coreMass) / Math.max(12, r));
        var vx = vxBulk - Math.sin(angle) * speed;
        var vy = vyBulk + Math.cos(angle) * speed;
        bodies.push({ x: x, y: y, vx: vx, vy: vy, mass: 0.6, color: color, isCore: false });
      }
    }

    addGalaxy(250, 210, 0.85, 0.35, 1800, '#38bdf8');
    addGalaxy(530, 270, -0.85, -0.35, 1600, '#c084fc');
    return bodies;
  }

  // =========================================================================
  // Interactive Canvas UI
  // =========================================================================

  var modalEl = null;
  var animFrameId = null;
  var state = {
    bodies: [],
    tree: null,
    theta: 0.6,
    starsPerGalaxy: 520,
    showQuadtree: true
  };

  function drawQuadNode(ctx, node) {
    if (!node || node.isLeaf) return;
    var half = node.size * 0.5;
    ctx.strokeRect(node.cx - half, node.cy - half, node.size, node.size);
    for (var i = 0; i < 4; i++) {
      drawQuadNode(ctx, node.children[i]);
    }
  }

  function renderFrame() {
    if (!modalEl) return;
    var canvas = modalEl.querySelector('#bhg-canvas');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    state.tree = stepBarnesHut(state.bodies, { dt: 0.08, theta: state.theta, G: 1.0, softeningSq: 20 });

    ctx.fillStyle = 'rgba(2, 6, 23, 0.45)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (state.showQuadtree && state.tree) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.lineWidth = 0.8;
      drawQuadNode(ctx, state.tree);
    }

    for (var i = 0; i < state.bodies.length; i++) {
      var b = state.bodies[i];
      ctx.fillStyle = b.color;
      if (b.isCore) {
        ctx.beginPath();
        ctx.arc(b.x, b.y, 4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(b.x - 1, b.y - 1, 2, 2);
      }
    }
  }

  function buildModalDOM() {
    if (modalEl) return modalEl;
    var overlay = document.createElement('div');
    overlay.id = 'bhg-modal';
    overlay.className = 'bhg-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Barnes-Hut Quadtree Galaxy-Collision Simulator');

    overlay.innerHTML =
      '<div class="bhg-dialog">' +
        '<header class="bhg-header">' +
          '<div>' +
            '<h2>Barnes-Hut Quadtree Galaxy-Collision Simulator</h2>' +
            '<p class="bhg-subtitle">O(N log N) multipole approximation & Kick-Drift-Kick Leapfrog integrator</p>' +
          '</div>' +
          '<button type="button" class="bhg-close-btn" id="bhg-close-btn">Close</button>' +
        '</header>' +
        '<div class="bhg-body">' +
          '<aside class="bhg-controls">' +
            '<div class="bhg-group"><label class="bhg-label">Opening Angle theta (<span id="bhg-theta-val">0.60</span>)</label><input id="bhg-theta" type="range" min="0" max="1.2" step="0.05" value="0.6"></div>' +
            '<div class="bhg-group"><label class="bhg-label">Stars / Galaxy (<span id="bhg-stars-val">520</span>)</label><input id="bhg-stars" type="range" min="200" max="800" step="40" value="520"></div>' +
            '<label class="bhg-check"><input type="checkbox" id="bhg-tree-chk" checked> Show Quadtree Overlay</label>' +
            '<button type="button" class="bhg-btn" id="bhg-reset-btn">Reset Collision</button>' +
          '</aside>' +
          '<div class="bhg-stage-wrap"><canvas id="bhg-canvas" width="780" height="480"></canvas></div>' +
        '</div>' +
      '</div>';

    document.body.appendChild(overlay);
    modalEl = overlay;

    overlay.querySelector('#bhg-close-btn').addEventListener('click', closeModal);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });
    overlay.querySelector('#bhg-theta').addEventListener('input', function () {
      state.theta = parseFloat(this.value);
      overlay.querySelector('#bhg-theta-val').textContent = state.theta.toFixed(2);
    });
    overlay.querySelector('#bhg-stars').addEventListener('input', function () {
      state.starsPerGalaxy = parseInt(this.value, 10);
      overlay.querySelector('#bhg-stars-val').textContent = String(state.starsPerGalaxy);
      state.bodies = createCollidingGalaxies(state.starsPerGalaxy, 2329);
    });
    overlay.querySelector('#bhg-tree-chk').addEventListener('change', function () {
      state.showQuadtree = this.checked;
    });
    overlay.querySelector('#bhg-reset-btn').addEventListener('click', function () {
      state.bodies = createCollidingGalaxies(state.starsPerGalaxy, Math.floor(Math.random() * 10000) + 1);
    });

    return overlay;
  }

  function openModal() {
    var overlay = buildModalDOM();
    if (state.bodies.length === 0) {
      state.bodies = createCollidingGalaxies(state.starsPerGalaxy, 2329);
    }
    overlay.classList.add('is-open');
    function loop() {
      if (!modalEl || !modalEl.classList.contains('is-open')) return;
      renderFrame();
      animFrameId = window.requestAnimationFrame(loop);
    }
    if (animFrameId) window.cancelAnimationFrame(animFrameId);
    animFrameId = window.requestAnimationFrame(loop);
  }

  function closeModal() {
    if (animFrameId && typeof window !== 'undefined') {
      window.cancelAnimationFrame(animFrameId);
      animFrameId = null;
    }
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    buildQuadtree: buildQuadtree,
    computeBarnesHutForces: computeBarnesHutForces,
    computeDirectForces: computeDirectForces,
    stepBarnesHut: stepBarnesHut,
    computeTotalMass: computeTotalMass,
    createCollidingGalaxies: createCollidingGalaxies,
    openModal: openModal,
    closeModal: closeModal
  };
});
