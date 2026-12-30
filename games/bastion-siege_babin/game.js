/**
 * Bastion Siege - Physics Trebuchet Trajectory and Structural Block Demolition
 * Pure Vanilla 2D impulse physics, multi-material block destruction, wind dynamics, 8 levels.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BastionSiege = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var GRAVITY = 980;

  // Materials Definition
  var MAT_GLASS = { name: 'glass', mass: 1.0, hp: 35, color: '#38bdf8', restitution: 0.2 };
  var MAT_TIMBER = { name: 'timber', mass: 2.2, hp: 90, color: '#b45309', restitution: 0.35 };
  var MAT_STONE = { name: 'stone', mass: 5.0, hp: 220, color: '#64748b', restitution: 0.15 };
  var MAT_CORE = { name: 'core', mass: 3.0, hp: 50, color: '#ef4444', restitution: 0.2, isCore: true };

  // ---------------------------------------------------------------------
  // Rendering and simulation engine constants
  // ---------------------------------------------------------------------
  var WORLD_W = 1000;
  var WORLD_H = 560;
  var MAX_DPR = 2;
  var FIXED_DT = 1 / 60;
  var MAX_FRAME_DT = 0.05;
  var MAX_STEPS_PER_FRAME = 5;
  var TRAIL_CAPACITY = 80;
  var PARTICLE_CAPACITY = 220;
  var TEXT_CAPACITY = 24;
  var TRAIL_POOL_CAPACITY = 32;
  var GROUND_Y = 520;
  var MAX_PULL = 260;

  // ---------------------------------------------------------------------
  // Pure helpers (exported so they can be unit tested without a browser)
  // ---------------------------------------------------------------------

  /** Device pixel ratio clamped to [1, MAX_DPR]; garbage input falls back to 1. */
  function computeDpr(rawDpr) {
    var d = Number(rawDpr);
    if (!isFinite(d) || d < 1) return 1;
    return Math.min(d, MAX_DPR);
  }

  /**
   * Fit the logical world into a CSS box while keeping the aspect ratio.
   * The backing store is an integer pixel size; the transform matrix is
   * dpr * scale with a letterbox offset expressed in backing pixels.
   */
  function computeViewport(cssW, cssH, worldW, worldH, rawDpr) {
    var dpr = computeDpr(rawDpr);
    var cw = Math.max(1, Number(cssW) || 1);
    var ch = Math.max(1, Number(cssH) || 1);
    var scale = Math.min(cw / worldW, ch / worldH);
    var backW = Math.max(1, Math.round(cw * dpr));
    var backH = Math.max(1, Math.round(ch * dpr));
    return {
      cssW: cw,
      cssH: ch,
      dpr: dpr,
      scale: scale,
      backW: backW,
      backH: backH,
      matrixScale: dpr * scale,
      offsetX: Math.round((backW - worldW * dpr * scale) / 2),
      offsetY: Math.round((backH - worldH * dpr * scale) / 2)
    };
  }

  /** Canvas-local CSS pixel (as seen by the user) to logical world coordinate. */
  function screenToWorld(vp, localX, localY) {
    var k = vp.matrixScale;
    return {
      x: (localX * (vp.backW / vp.cssW) - vp.offsetX) / k,
      y: (localY * (vp.backH / vp.cssH) - vp.offsetY) / k
    };
  }

  /** Inverse of screenToWorld, used by tests and by DOM overlays. */
  function worldToScreen(vp, wx, wy) {
    return {
      x: (wx * vp.matrixScale + vp.offsetX) * (vp.cssW / vp.backW),
      y: (wy * vp.matrixScale + vp.offsetY) * (vp.cssH / vp.backH)
    };
  }

  /**
   * Deterministic fixed-timestep accumulator. Feed it the raw frame time and
   * it returns how many fixed steps to run plus the render interpolation alpha.
   * A spiral-of-death guard drops the backlog if a frame was far too slow.
   */
  function advanceAccumulator(state, frameDt, step, maxFrameDt, maxSteps) {
    var dt = Number(frameDt);
    if (!isFinite(dt) || dt < 0) dt = 0;
    if (dt > maxFrameDt) dt = maxFrameDt;
    state.acc += dt;
    var steps = 0;
    while (state.acc >= step - 1e-9 && steps < maxSteps) {
      state.acc -= step;
      steps++;
    }
    if (state.acc < 0) state.acc = 0;
    if (steps >= maxSteps && state.acc >= step) state.acc = 0;
    return { steps: steps, alpha: Math.min(1, state.acc / step) };
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  /**
   * Fixed-capacity object pool. All items are allocated up front; acquire()
   * hands out a free one (or null when full) and release() returns it, so no
   * garbage is produced while the game runs.
   */
  function ObjectPool(capacity, factory) {
    this.capacity = capacity;
    this.items = new Array(capacity);
    this.free = new Int32Array(capacity);
    this.freeCount = capacity;
    for (var i = 0; i < capacity; i++) {
      this.items[i] = factory(i);
      this.items[i]._slot = i;
      this.items[i]._live = false;
      this.free[i] = capacity - 1 - i;
    }
  }

  ObjectPool.prototype.acquire = function () {
    if (this.freeCount === 0) return null;
    var item = this.items[this.free[--this.freeCount]];
    item._live = true;
    return item;
  };

  ObjectPool.prototype.release = function (item) {
    if (!item || !item._live) return;
    item._live = false;
    this.free[this.freeCount++] = item._slot;
  };

  ObjectPool.prototype.liveCount = function () {
    return this.capacity - this.freeCount;
  };

  ObjectPool.prototype.releaseAll = function () {
    for (var i = 0; i < this.capacity; i++) {
      this.items[i]._live = false;
      this.free[i] = this.capacity - 1 - i;
    }
    this.freeCount = this.capacity;
  };

  /** Run fn(item) on every live item; release the ones for which it returns false. */
  ObjectPool.prototype.update = function (fn) {
    for (var i = 0; i < this.capacity; i++) {
      var it = this.items[i];
      if (it._live && fn(it) === false) this.release(it);
    }
  };

  /** Ring buffer holding the last N points of a projectile path (no per-point objects). */
  function TrailRing(capacity) {
    this.capacity = capacity;
    this.xs = new Float32Array(capacity);
    this.ys = new Float32Array(capacity);
    this.head = 0;
    this.count = 0;
  }

  TrailRing.prototype.clear = function () {
    this.head = 0;
    this.count = 0;
  };

  TrailRing.prototype.push = function (x, y) {
    this.xs[this.head] = x;
    this.ys[this.head] = y;
    this.head = (this.head + 1) % this.capacity;
    if (this.count < this.capacity) this.count++;
  };

  /** Index 0 is the oldest stored point. */
  TrailRing.prototype.at = function (i) {
    var idx = (this.head - this.count + i + this.capacity * 2) % this.capacity;
    return { x: this.xs[idx], y: this.ys[idx] };
  };

  function createParticle() {
    return { x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#fff' };
  }

  function createFloatText() {
    return { x: 0, y: 0, vy: 0, life: 0, maxLife: 1, text: '', color: '#fff' };
  }

  function createTrail() {
    return new TrailRing(TRAIL_CAPACITY);
  }

  function integrateProjectile(proj, windX, dt) {
    dt = dt || 0.016;
    proj.vx += windX * dt;
    proj.vy += GRAVITY * dt;
    proj.x += proj.vx * dt;
    proj.y += proj.vy * dt;

    if (!proj.trail) proj.trail = [];
    if (typeof proj.trail.push === 'function' && typeof proj.trail.at === 'function') {
      proj.trail.push(proj.x, proj.y);
    } else {
      proj.trail.push({ x: proj.x, y: proj.y });
      if (proj.trail.length > TRAIL_CAPACITY) proj.trail.shift();
    }
  }

  function checkCircleBoxCollision(circle, box) {
    var closestX = Math.max(box.x, Math.min(circle.x, box.x + box.w));
    var closestY = Math.max(box.y, Math.min(circle.y, box.y + box.h));

    var dx = circle.x - closestX;
    var dy = circle.y - closestY;
    var distSq = dx * dx + dy * dy;

    if (distSq < circle.r * circle.r) {
      var dist = Math.sqrt(distSq);
      var nx = (dist === 0) ? 0 : dx / dist;
      var ny = (dist === 0) ? -1 : dy / dist;
      return {
        hit: true,
        nx: nx,
        ny: ny,
        depth: circle.r - dist,
        point: { x: closestX, y: closestY }
      };
    }
    return { hit: false };
  }

  function resolveBlockImpact(projectile, block) {
    var col = checkCircleBoxCollision(projectile, block);
    if (!col.hit) return false;

    // Calculate relative impact momentum
    var relVx = projectile.vx - (block.vx || 0);
    var relVy = projectile.vy - (block.vy || 0);
    var impactSpeed = Math.sqrt(relVx * relVx + relVy * relVy);
    var momentum = projectile.mass * impactSpeed;

    // Damage block based on momentum threshold
    var damage = momentum * 0.45;
    block.hp -= damage;

    // Impulse transfer
    var impulse = momentum * (1 + block.material.restitution) * 0.5;
    if (!block.static) {
      block.vx = (block.vx || 0) + (projectile.vx / impactSpeed) * (impulse / block.material.mass);
      block.vy = (block.vy || 0) + (projectile.vy / impactSpeed) * (impulse / block.material.mass);
    }

    // Bounce / slow down projectile
    projectile.vx *= 0.4;
    projectile.vy *= 0.4;

    return true;
  }

  function splitClusterProjectile(parentProj) {
    // Splits cluster bomb into 3 spread child projectiles
    var subProjs = [];
    var angles = [-0.25, 0, 0.25];

    for (var i = 0; i < angles.length; i++) {
      var cosA = Math.cos(angles[i]);
      var sinA = Math.sin(angles[i]);
      var nvx = parentProj.vx * cosA - parentProj.vy * sinA;
      var nvy = parentProj.vx * sinA + parentProj.vy * cosA;

      subProjs.push({
        x: parentProj.x,
        y: parentProj.y,
        vx: nvx * 1.1,
        vy: nvy * 1.1,
        r: parentProj.r * 0.65,
        mass: parentProj.mass / 3,
        type: 'sub-cluster',
        active: true,
        trail: []
      });
    }

    return subProjs;
  }

  // 8 Handcrafted Fortress Levels
  var FORTRESS_LEVELS = [
    {
      id: 1,
      name: 'Timber Outpost',
      wind: 20,
      shots: 4,
      blocks: [
        { x: 700, y: 440, w: 30, h: 80, material: MAT_TIMBER, hp: 90 },
        { x: 770, y: 440, w: 30, h: 80, material: MAT_TIMBER, hp: 90 },
        { x: 685, y: 410, w: 130, h: 30, material: MAT_TIMBER, hp: 90 },
        { x: 735, y: 370, w: 30, h: 40, material: MAT_CORE, hp: 50 } // Red Core
      ]
    },
    {
      id: 2,
      name: 'Glass Watchtower',
      wind: -30,
      shots: 4,
      blocks: [
        { x: 680, y: 440, w: 30, h: 80, material: MAT_GLASS, hp: 35 },
        { x: 760, y: 440, w: 30, h: 80, material: MAT_GLASS, hp: 35 },
        { x: 670, y: 410, w: 130, h: 30, material: MAT_STONE, hp: 220 },
        { x: 720, y: 370, w: 30, h: 40, material: MAT_CORE, hp: 50 }
      ]
    },
    {
      id: 3,
      name: 'Stone Bastion',
      wind: 40,
      shots: 5,
      blocks: [
        { x: 650, y: 440, w: 40, h: 80, material: MAT_STONE, hp: 220 },
        { x: 750, y: 440, w: 40, h: 80, material: MAT_STONE, hp: 220 },
        { x: 640, y: 400, w: 160, h: 40, material: MAT_STONE, hp: 220 },
        { x: 700, y: 350, w: 40, h: 50, material: MAT_CORE, hp: 50 }
      ]
    },
    {
      id: 4,
      name: 'Double Tower Vault',
      wind: -15,
      shots: 5,
      blocks: [
        { x: 600, y: 440, w: 30, h: 80, material: MAT_TIMBER, hp: 90 },
        { x: 660, y: 440, w: 30, h: 80, material: MAT_TIMBER, hp: 90 },
        { x: 590, y: 410, w: 110, h: 30, material: MAT_GLASS, hp: 35 },
        { x: 635, y: 370, w: 30, h: 40, material: MAT_CORE, hp: 50 },

        { x: 780, y: 440, w: 30, h: 80, material: MAT_STONE, hp: 220 },
        { x: 840, y: 440, w: 30, h: 80, material: MAT_STONE, hp: 220 },
        { x: 770, y: 410, w: 110, h: 30, material: MAT_STONE, hp: 220 },
        { x: 815, y: 370, w: 30, h: 40, material: MAT_CORE, hp: 50 }
      ]
    },
    {
      id: 5,
      name: 'High Pierced Keep',
      wind: 50,
      shots: 5,
      blocks: [
        { x: 700, y: 440, w: 40, h: 80, material: MAT_STONE, hp: 220 },
        { x: 780, y: 440, w: 40, h: 80, material: MAT_STONE, hp: 220 },
        { x: 690, y: 400, w: 140, h: 40, material: MAT_TIMBER, hp: 90 },
        { x: 710, y: 320, w: 30, h: 80, material: MAT_GLASS, hp: 35 },
        { x: 770, y: 320, w: 30, h: 80, material: MAT_GLASS, hp: 35 },
        { x: 700, y: 290, w: 110, h: 30, material: MAT_TIMBER, hp: 90 },
        { x: 740, y: 240, w: 30, h: 50, material: MAT_CORE, hp: 50 }
      ]
    },
    {
      id: 6,
      name: 'Tiered Zig-Zag Castle',
      wind: -45,
      shots: 6,
      blocks: [
        { x: 620, y: 440, w: 30, h: 80, material: MAT_STONE, hp: 220 },
        { x: 720, y: 440, w: 30, h: 80, material: MAT_STONE, hp: 220 },
        { x: 610, y: 410, w: 150, h: 30, material: MAT_STONE, hp: 220 },
        { x: 660, y: 370, w: 30, h: 40, material: MAT_CORE, hp: 50 },

        { x: 800, y: 440, w: 30, h: 80, material: MAT_GLASS, hp: 35 },
        { x: 860, y: 440, w: 30, h: 80, material: MAT_GLASS, hp: 35 },
        { x: 790, y: 410, w: 110, h: 30, material: MAT_TIMBER, hp: 90 },
        { x: 835, y: 370, w: 30, h: 40, material: MAT_CORE, hp: 50 }
      ]
    },
    {
      id: 7,
      name: 'Triple Vault Spire',
      wind: 60,
      shots: 6,
      blocks: [
        { x: 580, y: 440, w: 30, h: 80, material: MAT_TIMBER, hp: 90 },
        { x: 640, y: 440, w: 30, h: 80, material: MAT_TIMBER, hp: 90 },
        { x: 570, y: 410, w: 110, h: 30, material: MAT_TIMBER, hp: 90 },
        { x: 615, y: 370, w: 30, h: 40, material: MAT_CORE, hp: 50 },

        { x: 720, y: 440, w: 30, h: 80, material: MAT_STONE, hp: 220 },
        { x: 780, y: 440, w: 30, h: 80, material: MAT_STONE, hp: 220 },
        { x: 710, y: 410, w: 110, h: 30, material: MAT_STONE, hp: 220 },
        { x: 755, y: 370, w: 30, h: 40, material: MAT_CORE, hp: 50 },

        { x: 850, y: 440, w: 30, h: 80, material: MAT_GLASS, hp: 35 },
        { x: 910, y: 440, w: 30, h: 80, material: MAT_GLASS, hp: 35 },
        { x: 840, y: 410, w: 110, h: 30, material: MAT_TIMBER, hp: 90 },
        { x: 885, y: 370, w: 30, h: 40, material: MAT_CORE, hp: 50 }
      ]
    },
    {
      id: 8,
      name: 'The Iron Citadel',
      wind: -70,
      shots: 7,
      blocks: [
        { x: 680, y: 440, w: 50, h: 80, material: MAT_STONE, hp: 220 },
        { x: 780, y: 440, w: 50, h: 80, material: MAT_STONE, hp: 220 },
        { x: 670, y: 390, w: 170, h: 50, material: MAT_STONE, hp: 220 },
        { x: 710, y: 330, w: 40, h: 60, material: MAT_TIMBER, hp: 90 },
        { x: 770, y: 330, w: 40, h: 60, material: MAT_TIMBER, hp: 90 },
        { x: 700, y: 290, w: 120, h: 40, material: MAT_GLASS, hp: 35 },
        { x: 745, y: 240, w: 35, h: 50, material: MAT_CORE, hp: 50 }
      ]
    }
  ];

  function Game(canvas, hud) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.hud = hud || {};
    this.currentLevelIdx = 0;

    this.launcher = { x: 140, y: 450, r: 20 };
    this.isDragging = false;
    this.dragPos = { x: 140, y: 450 };
    this.kbAim = false;
    this.kbAngle = 0.7;
    this.kbPower = 90;
    this.ammoType = 'boulder'; // boulder, cluster, piercer
    this.projectiles = [];
    this.blocks = [];
    this.wind = 0;
    this.shotsLeft = 4;
    this.cameraX = 0;
    this.prevCameraX = 0;
    this.soundEnabled = true;
    this.audioCtx = null;

    // Engine state
    this.destroyed = false;
    this.paused = false;
    this.reducedMotion = false;
    this.clock = { acc: 0 };
    this.alpha = 0;
    this.stepCount = 0;
    this.rafId = 0;
    this.lastTime = null;
    this.shake = 0;
    this.flash = 0;
    this.viewport = computeViewport(WORLD_W, WORLD_H, WORLD_W, WORLD_H, 1);
    this.bgCache = null;
    this.bgKey = '';
    this._hudCache = {};
    this._listeners = [];
    this._resizeTimer = 0;
    this._ro = null;
    this._dprQuery = null;
    this._dprHandler = null;

    // Pre-allocated pools: nothing below is allocated again during play
    this.particles = new ObjectPool(PARTICLE_CAPACITY, createParticle);
    this.texts = new ObjectPool(TEXT_CAPACITY, createFloatText);
    this.trails = new ObjectPool(TRAIL_POOL_CAPACITY, createTrail);

    this.loadLevel(0);
    this.bindEvents();
  }

  // ----- Viewport -------------------------------------------------------

  Game.prototype.measure = function () {
    var c = this.canvas;
    var cw = c.clientWidth || WORLD_W;
    var ch = c.clientHeight || WORLD_H;
    var dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    return { w: cw, h: ch, dpr: dpr };
  };

  /** Re-sync the backing store with the displayed size. Never touches game state. */
  Game.prototype.resize = function () {
    if (this.destroyed) return false;
    var m = this.measure();
    var vp = computeViewport(m.w, m.h, WORLD_W, WORLD_H, m.dpr);
    var old = this.viewport;
    var same = old && old.backW === vp.backW && old.backH === vp.backH &&
      old.cssW === vp.cssW && old.cssH === vp.cssH && old.dpr === vp.dpr && this._viewportApplied;
    if (same) return false;
    this.viewport = vp;
    this._viewportApplied = true;
    if (this.canvas.width !== vp.backW) this.canvas.width = vp.backW;
    if (this.canvas.height !== vp.backH) this.canvas.height = vp.backH;
    this.bgKey = '';
    if (!this.paused && !this.rafId) this.draw(this.alpha);
    return true;
  };

  Game.prototype.scheduleResize = function () {
    var self = this;
    if (this._resizeTimer) clearTimeout(this._resizeTimer);
    this._resizeTimer = setTimeout(function () {
      self._resizeTimer = 0;
      self.resize();
    }, 80);
  };

  /** Pointer position (client px) to logical world coordinates, camera included. */
  Game.prototype.pointerToWorld = function (clientX, clientY) {
    var rect = this.canvas.getBoundingClientRect();
    var vp = this.viewport;
    var lx = (clientX - rect.left) * (vp.cssW / (rect.width || vp.cssW));
    var ly = (clientY - rect.top) * (vp.cssH / (rect.height || vp.cssH));
    var w = screenToWorld(vp, lx, ly);
    return { x: w.x + this.cameraX, y: w.y };
  };

  // ----- Audio ----------------------------------------------------------

  Game.prototype.playTone = function (freq, type, duration) {
    if (!this.soundEnabled || this.destroyed || typeof window === 'undefined') return;
    try {
      if (!this.audioCtx) {
        var AudioContext = window.AudioContext || window.webkitAudioContext;
        this.audioCtx = new AudioContext();
      }
      var osc = this.audioCtx.createOscillator();
      var gain = this.audioCtx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, this.audioCtx.currentTime);
      gain.gain.setValueAtTime(0.08, this.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start();
      osc.stop(this.audioCtx.currentTime + duration);
    } catch (e) {}
  };

  // ----- Level / HUD ----------------------------------------------------

  Game.prototype.releaseProjectileTrail = function (proj) {
    if (proj && proj.trail && proj.trail._live !== undefined) {
      this.trails.release(proj.trail);
    }
    if (proj) proj.trail = null;
  };

  Game.prototype.newTrail = function () {
    var t = this.trails.acquire();
    if (t) {
      t.clear();
      return t;
    }
    return new TrailRing(8);
  };

  Game.prototype.loadLevel = function (idx) {
    this.currentLevelIdx = idx;
    var lvl = FORTRESS_LEVELS[idx];
    this.wind = lvl.wind;
    this.shotsLeft = lvl.shots;
    for (var i = 0; i < this.projectiles.length; i++) this.releaseProjectileTrail(this.projectiles[i]);
    this.projectiles = [];
    this.particles.releaseAll();
    this.texts.releaseAll();
    this.shake = 0;
    this.flash = 0;
    this.isDragging = false;
    this.kbAim = false;
    this.blocks = JSON.parse(JSON.stringify(lvl.blocks)).map(function (b, bi) {
      // Materials are shared singletons, not copies, so identity checks keep working
      b.material = lvl.blocks[bi].material;
      b.vx = 0;
      b.vy = 0;
      b.px = b.x;
      b.py = b.y;
      b.dead = false;
      return b;
    });

    this.cameraX = 0;
    this.prevCameraX = 0;
    this._hudCache = {};
    this.updateHud();

    if (this.hud.modal) {
      this.hud.modal.classList.add('hidden');
    }
  };

  Game.prototype.setHud = function (key, el, value) {
    if (!el) return;
    var text = String(value);
    if (this._hudCache[key] === text) return;
    this._hudCache[key] = text;
    el.textContent = text;
  };

  Game.prototype.updateHud = function () {
    this.setHud('level', this.hud.level, (this.currentLevelIdx + 1) + '/' + FORTRESS_LEVELS.length);
    this.setHud('shots', this.hud.shots, this.shotsLeft);

    var totalCores = 0;
    var destroyedCores = 0;
    for (var i = 0; i < this.blocks.length; i++) {
      if (this.blocks[i].material.isCore) {
        totalCores++;
        if (this.blocks[i].hp <= 0) destroyedCores++;
      }
    }
    this.setHud('cores', this.hud.cores, destroyedCores + '/' + totalCores);
    this.setHud('wind', this.hud.wind, ((this.wind >= 0) ? '+' : '') + this.wind);
  };

  // ----- Shooting -------------------------------------------------------

  Game.prototype.fireProjectile = function () {
    if (this.shotsLeft <= 0) return;
    this.shotsLeft--;

    var pullX = this.launcher.x - this.dragPos.x;
    var pullY = this.launcher.y - this.dragPos.y;

    var powerMult = 3.6;
    var mass = 4.0;
    var radius = 12;

    if (this.ammoType === 'cluster') {
      mass = 3.5;
      radius = 11;
    } else if (this.ammoType === 'piercer') {
      mass = 8.0;
      radius = 9;
      powerMult = 4.2;
    }

    this.projectiles.push({
      x: this.launcher.x,
      y: this.launcher.y,
      px: this.launcher.x,
      py: this.launcher.y,
      vx: pullX * powerMult,
      vy: pullY * powerMult,
      r: radius,
      mass: mass,
      type: this.ammoType,
      active: true,
      trail: this.newTrail()
    });

    this.playTone(320, 'triangle', 0.2);
    this.burst(this.launcher.x, this.launcher.y, 6, '#f97316', 120);
    this.updateHud();
  };

  Game.prototype.triggerClusterSplit = function () {
    for (var i = 0; i < this.projectiles.length; i++) {
      var p = this.projectiles[i];
      if (p.active && p.type === 'cluster') {
        p.active = false;
        var subProjs = splitClusterProjectile(p);
        for (var s = 0; s < subProjs.length; s++) {
          subProjs[s].px = p.x;
          subProjs[s].py = p.y;
          subProjs[s].trail = this.newTrail();
          this.projectiles.push(subProjs[s]);
        }
        this.releaseProjectileTrail(p);
        this.burst(p.x, p.y, 8, '#fbbf24', 160);
        this.playTone(650, 'square', 0.15);
        break;
      }
    }
  };

  // ----- Effects (pooled) -----------------------------------------------

  /** Spawn up to `count` particles; honours reduced motion and pool capacity. */
  Game.prototype.burst = function (x, y, count, color, speed) {
    var n = this.reducedMotion ? Math.ceil(count / 4) : count;
    for (var i = 0; i < n; i++) {
      var p = this.particles.acquire();
      if (!p) return;
      var a = (i / n) * Math.PI * 2 + (i * 0.37);
      var s = speed * (0.35 + ((i * 7919) % 100) / 100 * 0.65);
      p.x = x;
      p.y = y;
      p.vx = Math.cos(a) * s;
      p.vy = Math.sin(a) * s - speed * 0.25;
      p.maxLife = this.reducedMotion ? 0.35 : 0.3 + ((i * 31) % 50) / 100;
      p.life = p.maxLife;
      p.size = 2 + (i % 3);
      p.color = color;
    }
  };

  Game.prototype.floatText = function (x, y, text, color) {
    var t = this.texts.acquire();
    if (!t) return;
    t.x = x;
    t.y = y;
    t.vy = this.reducedMotion ? 0 : -46;
    t.maxLife = this.reducedMotion ? 0.9 : 1.1;
    t.life = t.maxLife;
    t.text = text;
    t.color = color;
  };

  Game.prototype.kick = function (amount) {
    if (this.reducedMotion) return;
    this.shake = Math.min(10, this.shake + amount);
  };

  Game.prototype.updateFx = function (dt) {
    this.particles.update(function (p) {
      p.life -= dt;
      if (p.life <= 0) return false;
      p.vy += GRAVITY * 0.6 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      return true;
    });
    this.texts.update(function (t) {
      t.life -= dt;
      if (t.life <= 0) return false;
      t.y += t.vy * dt;
      return true;
    });
    this.shake = this.shake > 0.15 ? this.shake * 0.88 : 0;
    this.flash = this.flash > 0.02 ? this.flash * 0.9 : 0;
  };

  // ----- Simulation (fixed step) ----------------------------------------

  Game.prototype.step = function (dt) {
    dt = dt || FIXED_DT;
    this.stepCount++;

    // Remember the previous state for render interpolation
    this.prevCameraX = this.cameraX;
    var i;
    for (i = 0; i < this.projectiles.length; i++) {
      this.projectiles[i].px = this.projectiles[i].x;
      this.projectiles[i].py = this.projectiles[i].y;
    }
    for (i = 0; i < this.blocks.length; i++) {
      this.blocks[i].px = this.blocks[i].x;
      this.blocks[i].py = this.blocks[i].y;
    }

    // Step projectiles
    for (var p = this.projectiles.length - 1; p >= 0; p--) {
      var proj = this.projectiles[p];
      if (!proj.active) continue;

      integrateProjectile(proj, this.wind, dt);

      // Check floor collision
      if (proj.y + proj.r >= GROUND_Y) {
        if (proj.vy > 120) this.burst(proj.x, GROUND_Y, 5, '#64748b', 90);
        proj.y = GROUND_Y - proj.r;
        proj.vy = -proj.vy * 0.35;
        proj.vx *= 0.6;
        if (Math.abs(proj.vy) < 20 && Math.abs(proj.vx) < 10) {
          proj.active = false;
        }
      }

      // Check block collisions
      for (var b = 0; b < this.blocks.length; b++) {
        var blk = this.blocks[b];
        if (blk.hp <= 0) continue;

        var hpBefore = blk.hp;
        if (resolveBlockImpact(proj, blk)) {
          this.playTone(220, 'sawtooth', 0.15);
          this.onImpact(proj, blk, hpBefore - blk.hp);
          if (proj.type !== 'piercer') {
            proj.active = false;
          }
          break;
        }
      }

      // Camera follows active projectile
      if (proj.active) {
        this.cameraX = Math.max(0, Math.min(200, proj.x - 300));
      }
    }

    // Retire spent projectiles and give their trail back to the pool
    for (i = this.projectiles.length - 1; i >= 0; i--) {
      if (!this.projectiles[i].active) {
        this.releaseProjectileTrail(this.projectiles[i]);
        this.projectiles.splice(i, 1);
      }
    }

    // Step block physics & gravity
    for (var bi = 0; bi < this.blocks.length; bi++) {
      var block = this.blocks[bi];
      if (block.hp <= 0) continue;

      block.vy = (block.vy || 0) + GRAVITY * dt;
      block.y += block.vy * dt;
      block.x += (block.vx || 0) * dt;

      // Floor clamp
      if (block.y + block.h >= GROUND_Y) {
        block.y = GROUND_Y - block.h;
        block.vy = 0;
        block.vx = (block.vx || 0) * 0.8;
      }
    }

    this.updateFx(dt);
    this.updateHud();
    this.checkWinCondition();
  };

  Game.prototype.onImpact = function (proj, blk, damage) {
    var cx = blk.x + blk.w / 2;
    var cy = blk.y + blk.h / 2;
    this.kick(Math.min(4, damage / 40));
    this.floatText(proj.x, proj.y - proj.r, '-' + Math.round(Math.max(0, Math.min(damage, blk.hp + damage))), '#fbbf24');
    this.burst(proj.x, proj.y, 6, blk.material.color, 150);
    if (blk.hp <= 0 && !blk.dead) {
      blk.dead = true;
      this.burst(cx, cy, 14, blk.material.color, 220);
      this.kick(4);
      if (blk.material.isCore) {
        this.floatText(cx, blk.y - 8, 'CORE DOWN', '#ef4444');
        if (!this.reducedMotion) this.flash = 1;
      }
    }
  };

  Game.prototype.checkWinCondition = function () {
    var cores = this.blocks.filter(function (b) { return b.material.isCore; });
    var allCoresDestroyed = cores.length > 0 && cores.every(function (c) { return c.hp <= 0; });

    if (allCoresDestroyed && this.hud.modal && this.hud.modal.classList.contains('hidden')) {
      this.playTone(740, 'triangle', 0.4);
      this.hud.modal.classList.remove('hidden');
    }
  };

  /** Feed raw frame time; runs as many fixed steps as are due. Returns the step count. */
  Game.prototype.advance = function (frameDt) {
    var r = advanceAccumulator(this.clock, frameDt, FIXED_DT, MAX_FRAME_DT, MAX_STEPS_PER_FRAME);
    for (var i = 0; i < r.steps; i++) this.step(FIXED_DT);
    this.alpha = r.alpha;
    return r.steps;
  };

  // ----- Rendering --------------------------------------------------------

  Game.prototype.applyWorldTransform = function (ctx) {
    var vp = this.viewport;
    ctx.setTransform(vp.matrixScale, 0, 0, vp.matrixScale, vp.offsetX, vp.offsetY);
  };

  /** Static background (sky + faint grid) rendered once per size / DPR change. */
  Game.prototype.ensureBackground = function () {
    var vp = this.viewport;
    var key = vp.backW + 'x' + vp.backH + '@' + vp.matrixScale + ':' + vp.offsetX + ',' + vp.offsetY;
    if (this.bgKey === key) return;
    this.bgKey = key;
    if (typeof document === 'undefined') {
      this.bgCache = null;
      return;
    }
    if (!this.bgCache) this.bgCache = document.createElement('canvas');
    var c = this.bgCache;
    c.width = vp.backW;
    c.height = vp.backH;
    var g = c.getContext('2d');
    if (!g) {
      this.bgCache = null;
      return;
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#050608';
    g.fillRect(0, 0, vp.backW, vp.backH);
    this.applyWorldTransform(g);
    g.strokeStyle = 'rgba(148, 163, 184, 0.05)';
    g.lineWidth = 1;
    g.beginPath();
    for (var x = 0; x <= WORLD_W; x += 40) {
      g.moveTo(x, 0);
      g.lineTo(x, GROUND_Y);
    }
    for (var y = 0; y <= GROUND_Y; y += 40) {
      g.moveTo(0, y);
      g.lineTo(WORLD_W, y);
    }
    g.stroke();
    g.setTransform(1, 0, 0, 1, 0, 0);
  };

  Game.prototype.draw = function (alpha) {
    if (this.destroyed) return;
    var ctx = this.ctx;
    var vp = this.viewport;
    var a = (alpha === undefined) ? this.alpha : alpha;
    var cam = lerp(this.prevCameraX, this.cameraX, a);

    this.ensureBackground();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (this.bgCache) {
      ctx.drawImage(this.bgCache, 0, 0);
    } else {
      ctx.fillStyle = '#050608';
      ctx.fillRect(0, 0, vp.backW, vp.backH);
    }

    ctx.save();
    this.applyWorldTransform(ctx);
    ctx.beginPath();
    ctx.rect(0, 0, WORLD_W, WORLD_H);
    ctx.clip();

    var sx = 0;
    var sy = 0;
    if (this.shake > 0) {
      sx = (Math.random() - 0.5) * this.shake;
      sy = (Math.random() - 0.5) * this.shake;
    }
    ctx.translate(-cam + sx, sy);

    // Ground floor
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-200, GROUND_Y, WORLD_W + 600, 40);

    // Draw Blocks
    var i;
    for (var b = 0; b < this.blocks.length; b++) {
      var blk = this.blocks[b];
      if (blk.hp <= 0) continue;
      var bx = lerp(blk.px, blk.x, a);
      var by = lerp(blk.py, blk.y, a);

      ctx.fillStyle = blk.material.color;
      ctx.fillRect(bx, by, blk.w, blk.h);

      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx, by, blk.w, blk.h);
    }

    // Draw Trajectory Aim Preview
    if (this.isDragging && this.shotsLeft > 0) {
      var pullX = this.launcher.x - this.dragPos.x;
      var pullY = this.launcher.y - this.dragPos.y;
      var v0x = pullX * 3.6;
      var v0y = pullY * 3.6;

      ctx.strokeStyle = 'rgba(249, 115, 22, 0.4)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(this.launcher.x, this.launcher.y);

      var simX = this.launcher.x;
      var simY = this.launcher.y;
      var simVx = v0x;
      var simVy = v0y;

      for (var s = 0; s < 25; s++) {
        simVx += this.wind * 0.04;
        simVy += GRAVITY * 0.04;
        simX += simVx * 0.04;
        simY += simVy * 0.04;
        ctx.lineTo(simX, simY);
        if (simY >= GROUND_Y) break;
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Slingshot / Launcher
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(this.launcher.x, this.launcher.y);
    ctx.lineTo(this.launcher.x, GROUND_Y);
    ctx.stroke();

    if (this.isDragging) {
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(this.launcher.x, this.launcher.y);
      ctx.lineTo(this.dragPos.x, this.dragPos.y);
      ctx.stroke();

      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(this.dragPos.x, this.dragPos.y, 10, 0, Math.PI * 2);
      ctx.fill();
      this.drawPowerGauge(ctx);
    } else {
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(this.launcher.x, this.launcher.y, 8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Projectiles with motion trails
    for (var p = 0; p < this.projectiles.length; p++) {
      var proj = this.projectiles[p];
      if (!proj.active) continue;

      var tr = proj.trail;
      if (!this.reducedMotion && tr && tr.count > 1) {
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (i = 0; i < tr.count; i++) {
          var pt = tr.at(i);
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();
      }

      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(lerp(proj.px, proj.x, a), lerp(proj.py, proj.y, a), proj.r, 0, Math.PI * 2);
      ctx.fill();
    }

    this.drawFx(ctx);
    ctx.restore();

    // Core-destroyed flash, drawn over the whole world rectangle
    if (this.flash > 0) {
      ctx.save();
      this.applyWorldTransform(ctx);
      ctx.fillStyle = 'rgba(255, 255, 255, ' + (this.flash * 0.16).toFixed(3) + ')';
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      ctx.restore();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  };

  Game.prototype.drawFx = function (ctx) {
    var parts = this.particles.items;
    var i;
    for (i = 0; i < parts.length; i++) {
      var q = parts[i];
      if (!q._live) continue;
      ctx.globalAlpha = Math.max(0, Math.min(1, q.life / q.maxLife));
      ctx.fillStyle = q.color;
      ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size);
    }
    ctx.globalAlpha = 1;

    var texts = this.texts.items;
    ctx.font = 'bold 16px Consolas, Menlo, monospace';
    ctx.textAlign = 'center';
    for (i = 0; i < texts.length; i++) {
      var t = texts[i];
      if (!t._live) continue;
      ctx.globalAlpha = Math.max(0, Math.min(1, t.life / (t.maxLife * 0.6)));
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'start';
  };

  Game.prototype.drawPowerGauge = function (ctx) {
    var dx = this.launcher.x - this.dragPos.x;
    var dy = this.launcher.y - this.dragPos.y;
    var power = Math.min(1, Math.sqrt(dx * dx + dy * dy) / MAX_PULL);
    var gx = this.launcher.x - 40;
    var gy = this.launcher.y + 44;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.fillRect(gx, gy, 80, 8);
    ctx.fillStyle = power > 0.85 ? '#ef4444' : '#f97316';
    ctx.fillRect(gx, gy, 80 * power, 8);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.strokeRect(gx, gy, 80, 8);

    ctx.font = 'bold 12px Consolas, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('PWR ' + Math.round(power * 100) + '%', this.launcher.x, gy - 5);
    ctx.textAlign = 'start';
  };

  // ----- Input, lifecycle -------------------------------------------------

  Game.prototype.on = function (target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    this._listeners.push([target, type, fn, opts]);
  };

  Game.prototype.syncKeyboardAim = function () {
    var P = this.kbPower;
    this.dragPos = {
      x: this.launcher.x - Math.cos(this.kbAngle) * P,
      y: this.launcher.y + Math.sin(this.kbAngle) * P
    };
  };

  Game.prototype.start = function () {
    if (this.destroyed || this.rafId) return;
    var self = this;
    this.lastTime = null;
    var loop = function (ts) {
      if (self.destroyed || self.paused) {
        self.rafId = 0;
        return;
      }
      self.rafId = requestAnimationFrame(loop);
      var dt = (self.lastTime === null) ? 0 : (ts - self.lastTime) / 1000;
      self.lastTime = ts;
      self.advance(dt);
      self.draw(self.alpha);
    };
    this.rafId = requestAnimationFrame(loop);
  };

  Game.prototype.pause = function () {
    this.paused = true;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  };

  Game.prototype.resume = function () {
    if (this.destroyed) return;
    this.paused = false;
    this.start();
  };

  /** Release the loop, observers, listeners, pools, offscreen cache and audio. */
  Game.prototype.destroy = function () {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(this.rafId);
    this.rafId = 0;
    if (this._resizeTimer) clearTimeout(this._resizeTimer);
    this._resizeTimer = 0;
    if (this._ro) {
      try { this._ro.disconnect(); } catch (_) {}
      this._ro = null;
    }
    if (this._dprQuery && this._dprHandler) {
      try { this._dprQuery.removeEventListener('change', this._dprHandler); } catch (_) {}
    }
    this._dprQuery = null;
    this._dprHandler = null;
    for (var i = 0; i < this._listeners.length; i++) {
      var l = this._listeners[i];
      try { l[0].removeEventListener(l[1], l[2], l[3]); } catch (_) {}
    }
    this._listeners = [];
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      try { this.audioCtx.close(); } catch (_) {}
    }
    this.audioCtx = null;
    this.particles.releaseAll();
    this.texts.releaseAll();
    this.trails.releaseAll();
    this.projectiles = [];
    if (this.bgCache) {
      this.bgCache.width = 0;
      this.bgCache.height = 0;
    }
    this.bgCache = null;
  };

  Game.prototype.watchDpr = function () {
    var self = this;
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    if (this._dprQuery && this._dprHandler) {
      try { this._dprQuery.removeEventListener('change', this._dprHandler); } catch (_) {}
    }
    var q = window.matchMedia('(resolution: ' + (window.devicePixelRatio || 1) + 'dppx)');
    var handler = function () {
      self.resize();
      self.watchDpr();
    };
    if (q && q.addEventListener) {
      q.addEventListener('change', handler);
      this._dprQuery = q;
      this._dprHandler = handler;
    }
  };

  Game.prototype.bindEvents = function () {
    var self = this;
    if (typeof window === 'undefined') return;

    var canvas = this.canvas;
    var activePointer = null;

    // Reduced motion: follow the OS setting live
    if (typeof window.matchMedia === 'function') {
      var rm = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.reducedMotion = !!rm.matches;
      var onRm = function (e) { self.reducedMotion = !!e.matches; };
      if (rm.addEventListener) {
        rm.addEventListener('change', onRm);
        this._listeners.push([rm, 'change', onRm, undefined]);
      }
    }

    // Viewport: ResizeObserver, debounced window resize, hub AV_RESIZE, DPR changes
    this.resize();
    if (typeof ResizeObserver === 'function') {
      this._ro = new ResizeObserver(function () { self.resize(); });
      this._ro.observe(canvas);
    }
    this.on(window, 'resize', function () { self.scheduleResize(); });
    this.watchDpr();

    this.on(window, 'message', function (e) {
      var d = e && e.data;
      if (!d || typeof d !== 'object') return;
      if (d.type === 'AV_RESIZE') {
        self.scheduleResize();
      } else if (d.type === 'ARCADEVERSE_PAUSE') {
        self.pause();
      } else if (d.type === 'ARCADEVERSE_RESUME') {
        self.resume();
      } else if (d.type === 'ARCADEVERSE_TEARDOWN') {
        self.destroy();
      }
    });
    this.on(window, 'pagehide', function () { self.destroy(); });

    // Pointer input (mouse, touch and pen)
    this.on(canvas, 'pointerdown', function (e) {
      if (self.paused || (e.pointerType === 'mouse' && e.button !== 0)) return;
      var w = self.pointerToWorld(e.clientX, e.clientY);
      var dx = w.x - self.launcher.x;
      var dy = w.y - self.launcher.y;
      var grab = Math.max(45, 34 / (self.viewport.scale || 1));
      if (Math.sqrt(dx * dx + dy * dy) < grab) {
        self.isDragging = true;
        self.kbAim = false;
        self.dragPos = { x: w.x, y: w.y };
        activePointer = e.pointerId;
        try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
        e.preventDefault();
      } else {
        self.triggerClusterSplit();
      }
    });

    this.on(window, 'pointermove', function (e) {
      if (self.isDragging && !self.kbAim && e.pointerId === activePointer) {
        self.dragPos = self.pointerToWorld(e.clientX, e.clientY);
      }
    });

    this.on(window, 'pointerup', function (e) {
      if (self.isDragging && !self.kbAim && e.pointerId === activePointer) {
        self.isDragging = false;
        activePointer = null;
        self.fireProjectile();
      }
    });

    this.on(window, 'pointercancel', function (e) {
      if (self.isDragging && !self.kbAim && e.pointerId === activePointer) {
        self.isDragging = false;
        activePointer = null;
      }
    });

    // Keyboard: Space splits cluster shells; arrows aim, Enter fires, Escape cancels
    this.on(window, 'keydown', function (e) {
      var t = e.target;
      var free = !t || t === document.body || t === canvas || t === document.documentElement;
      if (e.code === 'Space') {
        if (free) e.preventDefault();
        self.triggerClusterSplit();
        return;
      }
      if (!free || self.paused) return;
      var handled = true;
      if (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
        if (!self.kbAim) {
          self.kbAim = true;
          self.isDragging = true;
        }
        if (e.code === 'ArrowUp') self.kbAngle = Math.min(1.5, self.kbAngle + 0.04);
        if (e.code === 'ArrowDown') self.kbAngle = Math.max(0.09, self.kbAngle - 0.04);
        if (e.code === 'ArrowRight') self.kbPower = Math.min(MAX_PULL, self.kbPower + 6);
        if (e.code === 'ArrowLeft') self.kbPower = Math.max(20, self.kbPower - 6);
        self.syncKeyboardAim();
      } else if (e.code === 'Enter' && self.kbAim) {
        self.isDragging = false;
        self.kbAim = false;
        self.fireProjectile();
      } else if (e.code === 'Escape' && self.kbAim) {
        self.isDragging = false;
        self.kbAim = false;
      } else {
        handled = false;
      }
      if (handled) e.preventDefault();
    });

    if (this.hud.btnRestart) {
      this.on(this.hud.btnRestart, 'click', function () {
        self.loadLevel(self.currentLevelIdx);
      });
    }

    if (this.hud.btnModalNext) {
      this.on(this.hud.btnModalNext, 'click', function () {
        self.loadLevel((self.currentLevelIdx + 1) % FORTRESS_LEVELS.length);
      });
    }

    if (this.hud.btnModalRetry) {
      this.on(this.hud.btnModalRetry, 'click', function () {
        self.loadLevel(self.currentLevelIdx);
      });
    }

    var ammoBtns = document.querySelectorAll('.ammo-btn');
    ammoBtns.forEach(function (btn) {
      self.on(btn, 'click', function () {
        ammoBtns.forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        self.ammoType = btn.dataset.type;
      });
    });

    // Render stage pills
    var pillsBar = document.getElementById('level-pills');
    if (pillsBar) {
      pillsBar.innerHTML = '';
      FORTRESS_LEVELS.forEach(function (lvl, idx) {
        var pill = document.createElement('button');
        pill.className = 'level-pill' + (idx === self.currentLevelIdx ? ' active' : '');
        pill.textContent = 'Stage ' + (idx + 1);
        pill.addEventListener('click', function () {
          self.loadLevel(idx);
          var all = pillsBar.querySelectorAll('.level-pill');
          all.forEach(function (p) { p.classList.remove('active'); });
          pill.classList.add('active');
        });
        pillsBar.appendChild(pill);
      });
    }

    this.start();
  };

  // Browser bootstrapper
  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', function () {
      var canvas = document.getElementById('game-canvas');
      if (canvas) {
        var hud = {
          level: document.getElementById('hud-level'),
          shots: document.getElementById('hud-shots'),
          cores: document.getElementById('hud-cores'),
          wind: document.getElementById('hud-wind'),
          btnRestart: document.getElementById('btn-restart'),
          modal: document.getElementById('modal-overlay'),
          btnModalNext: document.getElementById('btn-modal-next'),
          btnModalRetry: document.getElementById('btn-modal-retry')
        };
        new Game(canvas, hud);
      }
    });
  }

  return {
    MAT_GLASS: MAT_GLASS,
    MAT_TIMBER: MAT_TIMBER,
    MAT_STONE: MAT_STONE,
    MAT_CORE: MAT_CORE,
    integrateProjectile: integrateProjectile,
    checkCircleBoxCollision: checkCircleBoxCollision,
    resolveBlockImpact: resolveBlockImpact,
    splitClusterProjectile: splitClusterProjectile,
    computeDpr: computeDpr,
    computeViewport: computeViewport,
    screenToWorld: screenToWorld,
    worldToScreen: worldToScreen,
    advanceAccumulator: advanceAccumulator,
    ObjectPool: ObjectPool,
    TrailRing: TrailRing,
    WORLD_W: WORLD_W,
    WORLD_H: WORLD_H,
    FIXED_DT: FIXED_DT,
    MAX_FRAME_DT: MAX_FRAME_DT,
    MAX_STEPS_PER_FRAME: MAX_STEPS_PER_FRAME,
    FORTRESS_LEVELS: FORTRESS_LEVELS,
    Game: Game
  };
});
