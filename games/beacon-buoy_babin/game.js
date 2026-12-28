/**
 * Beacon Buoy - harbor rescue under shifting tidal currents.
 * Vanilla canvas game: HiDPI viewport matrix, fixed-timestep accumulator with
 * interpolated rendering, pooled wake/spray effects and an offscreen chart layer.
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.BeaconBuoy = factory(root);
  }
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  // ---------------------------------------------------------------------
  // Rendering and simulation engine constants
  // ---------------------------------------------------------------------
  var WORLD_W = 900;
  var WORLD_H = 520;
  var MAX_DPR = 2;
  var FIXED_DT = 1 / 60;
  var MAX_FRAME_DT = 0.05;
  var MAX_STEPS_PER_FRAME = 5;
  var TRAIL_CAPACITY = 90;
  var PARTICLE_CAPACITY = 160;
  var TEXT_CAPACITY = 12;
  var TRAIL_POOL_CAPACITY = 8;
  var LEVEL_COUNT = 10;
  var THRUST = 220;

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

  /** Storage slot of the i-th stored point; index 0 is the oldest. */
  TrailRing.prototype.slot = function (i) {
    return (this.head - this.count + i + this.capacity * 2) % this.capacity;
  };

  /** Convenience accessor for tests; the renderer reads xs/ys through slot() to avoid garbage. */
  TrailRing.prototype.at = function (i) {
    var idx = this.slot(i);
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

  /** Tidal current vector at a world position for a given chart (same field as always). */
  function currentAt(x, y, lvlIdx) {
    return {
      cx: 18 * Math.sin(y * 0.015 + lvlIdx),
      cy: 16 * Math.cos(x * 0.012 + lvlIdx)
    };
  }

  function buildLevel(idx) {
    var lvlIdx = ((idx % LEVEL_COUNT) + LEVEL_COUNT) % LEVEL_COUNT;
    return {
      lvlIdx: lvlIdx,
      boat: { x: 90, y: 260, vx: 0, vy: 0, hull: 100, px: 90, py: 260 },
      buoys: [
        { x: 320, y: 140 + (lvlIdx * 23) % 180, vx: 0, vy: 0, towed: false, moored: false },
        { x: 520, y: 360 - (lvlIdx * 19) % 160, vx: 0, vy: 0, towed: false, moored: false }
      ],
      shoals: [
        { x: 420, y: 250, r: 34 },
        { x: 630, y: 150 + (lvlIdx * 31) % 200, r: 30 }
      ]
    };
  }

  var HARBOR = { x: 760, y: 180, w: 110, h: 160 };

  // ---------------------------------------------------------------------
  // Game
  // ---------------------------------------------------------------------

  function Game(env) {
    env = env || {};
    this.canvas = env.canvas;
    this.ctx = env.canvas.getContext('2d');
    this.hud = env.hud || {};
    this.banner = env.banner || null;
    this.modal = env.modal || null;

    this.keys = {};
    this.pointer = { active: false, x: 0, y: 0, id: null };
    this.harbor = HARBOR;
    this.lvlIdx = 0;
    this.boat = null;
    this.buoys = [];
    this.shoals = [];
    this.finished = false;

    this.destroyed = false;
    this.paused = false;
    this.reducedMotion = false;
    this.clock = { acc: 0 };
    this.alpha = 0;
    this.stepCount = 0;
    this.stepClock = 0;
    this.rafId = 0;
    this.lastTime = null;
    this.shake = 0;
    this.flash = 0;
    this.flashColor = '34, 197, 94';
    this.hitCooldown = 0;
    this.viewport = computeViewport(WORLD_W, WORLD_H, WORLD_W, WORLD_H, 1);
    this._viewportApplied = false;
    this.bgCache = null;
    this.bgKey = '';
    this._hudCache = {};
    this._listeners = [];
    this._resizeTimer = 0;
    this._ro = null;
    this._dprQuery = null;
    this._dprHandler = null;

    this.particles = new ObjectPool(PARTICLE_CAPACITY, createParticle);
    this.texts = new ObjectPool(TEXT_CAPACITY, createFloatText);
    this.trails = new ObjectPool(TRAIL_POOL_CAPACITY, createTrail);
    this.boatTrail = null;

    this.loadLevel(0);
    this.bindEvents();
  }

  // ----- Viewport -------------------------------------------------------

  Game.prototype.measure = function () {
    var c = this.canvas;
    var dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    return { w: c.clientWidth || WORLD_W, h: c.clientHeight || WORLD_H, dpr: dpr };
  };

  /** Re-sync the backing store with the displayed size. Never touches game state. */
  Game.prototype.resize = function () {
    if (this.destroyed) return false;
    var m = this.measure();
    var vp = computeViewport(m.w, m.h, WORLD_W, WORLD_H, m.dpr);
    var old = this.viewport;
    if (this._viewportApplied && old.backW === vp.backW && old.backH === vp.backH &&
        old.cssW === vp.cssW && old.cssH === vp.cssH && old.dpr === vp.dpr) {
      return false;
    }
    this.viewport = vp;
    this._viewportApplied = true;
    if (this.canvas.width !== vp.backW) this.canvas.width = vp.backW;
    if (this.canvas.height !== vp.backH) this.canvas.height = vp.backH;
    this.bgKey = '';
    if (!this.rafId) this.draw(this.alpha);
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

  /** Pointer position (client px) to logical world coordinates. */
  Game.prototype.pointerToWorld = function (clientX, clientY) {
    var rect = this.canvas.getBoundingClientRect();
    var vp = this.viewport;
    var lx = (clientX - rect.left) * (vp.cssW / (rect.width || vp.cssW));
    var ly = (clientY - rect.top) * (vp.cssH / (rect.height || vp.cssH));
    return screenToWorld(vp, lx, ly);
  };

  // ----- Level / HUD ----------------------------------------------------

  Game.prototype.newTrail = function () {
    var t = this.trails.acquire();
    if (t) {
      t.clear();
      return t;
    }
    return new TrailRing(8);
  };

  Game.prototype.releaseTrails = function () {
    var i;
    for (i = 0; i < this.buoys.length; i++) this.freeTrail(this.buoys[i]);
    if (this.boatTrail && this.boatTrail._live !== undefined) this.trails.release(this.boatTrail);
    this.boatTrail = null;
  };

  Game.prototype.freeTrail = function (owner) {
    if (owner.trail && owner.trail._live !== undefined) this.trails.release(owner.trail);
    owner.trail = null;
  };

  Game.prototype.loadLevel = function (idx) {
    this.releaseTrails();
    var lvl = buildLevel(idx);
    this.lvlIdx = lvl.lvlIdx;
    this.boat = lvl.boat;
    this.buoys = lvl.buoys;
    this.shoals = lvl.shoals;
    this.finished = false;
    this.shake = 0;
    this.flash = 0;
    this.hitCooldown = 0;
    this.particles.releaseAll();
    this.texts.releaseAll();
    this.boatTrail = this.newTrail();
    for (var i = 0; i < this.buoys.length; i++) {
      this.buoys[i].px = this.buoys[i].x;
      this.buoys[i].py = this.buoys[i].y;
      this.buoys[i].trail = this.newTrail();
    }
    this.bgKey = '';
    this._hudCache = {};
    this.updateHud();
    if (this.banner) this.banner.classList.add('hidden');
  };

  Game.prototype.setHud = function (key, el, value) {
    if (!el) return;
    if (this._hudCache[key] === value) return;
    this._hudCache[key] = value;
    el.textContent = value;
  };

  Game.prototype.mooredCount = function () {
    var n = 0;
    for (var i = 0; i < this.buoys.length; i++) if (this.buoys[i].moored) n++;
    return n;
  };

  Game.prototype.updateHud = function () {
    this.setHud('lvl', this.hud.lvl, (this.lvlIdx + 1) + ' / ' + LEVEL_COUNT);
    this.setHud('moored', this.hud.moored, this.mooredCount() + ' / ' + this.buoys.length);
    this.setHud('hull', this.hud.hull, Math.round(this.boat.hull) + '%');
  };

  Game.prototype.showBanner = function (html) {
    if (!this.banner) return;
    this.banner.innerHTML = html;
    this.banner.classList.remove('hidden');
  };

  // ----- Effects (pooled) -----------------------------------------------

  Game.prototype.burst = function (x, y, count, color, speed) {
    var n = this.reducedMotion ? Math.ceil(count / 4) : count;
    for (var i = 0; i < n; i++) {
      var p = this.particles.acquire();
      if (!p) return;
      var a = (i / n) * Math.PI * 2 + i * 0.41;
      var s = speed * (0.35 + ((i * 7919) % 100) / 100 * 0.65);
      p.x = x;
      p.y = y;
      p.vx = Math.cos(a) * s;
      p.vy = Math.sin(a) * s;
      p.maxLife = this.reducedMotion ? 0.35 : 0.35 + ((i * 29) % 40) / 100;
      p.life = p.maxLife;
      p.size = 2 + (i % 3);
      p.color = color;
    }
  };

  Game.prototype.wake = function (x, y, vx, vy) {
    if (this.reducedMotion) return;
    var p = this.particles.acquire();
    if (!p) return;
    p.x = x - vx * 0.04;
    p.y = y - vy * 0.04;
    p.vx = -vx * 0.15;
    p.vy = -vy * 0.15;
    p.maxLife = 0.6;
    p.life = 0.6;
    p.size = 3;
    p.color = '#7dd3fc';
  };

  Game.prototype.floatText = function (x, y, text, color) {
    var t = this.texts.acquire();
    if (!t) return;
    t.x = x;
    t.y = y;
    t.vy = this.reducedMotion ? 0 : -34;
    t.maxLife = 1.1;
    t.life = 1.1;
    t.text = text;
    t.color = color;
  };

  Game.prototype.kick = function (amount) {
    if (this.reducedMotion) return;
    this.shake = Math.min(7, this.shake + amount);
  };

  Game.prototype.updateFx = function (dt) {
    this.particles.update(function (p) {
      p.life -= dt;
      if (p.life <= 0) return false;
      p.vx *= 0.97;
      p.vy *= 0.97;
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
    this.shake = this.shake > 0.12 ? this.shake * 0.86 : 0;
    this.flash = this.flash > 0.02 ? this.flash * 0.93 : 0;
  };

  // ----- Simulation (fixed step) ----------------------------------------

  Game.prototype.step = function (dt) {
    dt = dt || FIXED_DT;
    this.stepCount++;
    var i;
    var boat = this.boat;

    boat.px = boat.x;
    boat.py = boat.y;
    for (i = 0; i < this.buoys.length; i++) {
      this.buoys[i].px = this.buoys[i].x;
      this.buoys[i].py = this.buoys[i].y;
    }

    if (this.finished) {
      this.updateFx(dt);
      return;
    }

    var keys = this.keys;
    if (keys.KeyW || keys.ArrowUp) boat.vy -= THRUST * dt;
    if (keys.KeyS || keys.ArrowDown) boat.vy += THRUST * dt;
    if (keys.KeyA || keys.ArrowLeft) boat.vx -= THRUST * dt;
    if (keys.KeyD || keys.ArrowRight) boat.vx += THRUST * dt;

    if (this.pointer.active) {
      var tx = this.pointer.x - boat.x;
      var ty = this.pointer.y - boat.y;
      var td = Math.sqrt(tx * tx + ty * ty);
      if (td > 8) {
        boat.vx += (tx / td) * THRUST * dt;
        boat.vy += (ty / td) * THRUST * dt;
      }
    }

    var cur = currentAt(boat.x, boat.y, this.lvlIdx);
    boat.vx = (boat.vx + cur.cx * dt) * Math.exp(-1.8 * dt);
    boat.vy = (boat.vy + cur.cy * dt) * Math.exp(-1.8 * dt);
    boat.x = Math.max(20, Math.min(WORLD_W - 20, boat.x + boat.vx * dt));
    boat.y = Math.max(20, Math.min(WORLD_H - 20, boat.y + boat.vy * dt));

    var speed = Math.sqrt(boat.vx * boat.vx + boat.vy * boat.vy);
    if (speed > 10) {
      this.boatTrail.push(boat.x, boat.y);
      if (this.stepCount % 3 === 0 && speed > 30) this.wake(boat.x, boat.y, boat.vx, boat.vy);
    }

    this.hitCooldown = Math.max(0, this.hitCooldown - dt);
    for (i = 0; i < this.shoals.length; i++) {
      var s = this.shoals[i];
      if (Math.hypot(boat.x - s.x, boat.y - s.y) < s.r + 12) {
        boat.hull = Math.max(0, boat.hull - 35 * dt);
        if (this.hitCooldown === 0) {
          this.hitCooldown = 0.25;
          this.burst(boat.x, boat.y, 6, '#f97316', 90);
          this.kick(3);
        }
      }
    }

    for (i = 0; i < this.buoys.length; i++) {
      var b = this.buoys[i];
      if (b.moored) continue;
      if (!b.towed && Math.hypot(boat.x - b.x, boat.y - b.y) < 32) {
        b.towed = true;
        this.burst(b.x, b.y, 8, '#38bdf8', 80);
        this.floatText(b.x, b.y - 18, 'HOOKED', '#38bdf8');
      }
      if (b.towed) {
        var dx = boat.x - b.x;
        var dy = boat.y - b.y;
        var d = Math.hypot(dx, dy) || 1;
        if (d > 48) {
          b.vx += (dx / d) * (d - 48) * 14 * dt;
          b.vy += (dy / d) * (d - 48) * 14 * dt;
        }
      }
      b.vx *= Math.exp(-2.2 * dt);
      b.vy *= Math.exp(-2.2 * dt);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.towed && b.trail) b.trail.push(b.x, b.y);

      var h = this.harbor;
      if (b.x > h.x && b.x < h.x + h.w && b.y > h.y && b.y < h.y + h.h) {
        b.moored = true;
        b.towed = false;
        this.burst(b.x, b.y, 14, '#22c55e', 120);
        this.floatText(b.x, b.y - 18, 'MOORED', '#22c55e');
        this.freeTrail(b);
      }
    }

    this.updateFx(dt);
    this.updateHud();

    var moored = this.mooredCount();
    if (boat.hull <= 0) {
      this.finished = true;
      this.flashColor = '244, 63, 94';
      if (!this.reducedMotion) this.flash = 0.8;
      this.showBanner('<div style="color:#f43f5e">Hull Breached!</div><div style="font-size:0.95rem;color:#e2e8f0">Press R or Reset</div>');
    } else if (moored === this.buoys.length) {
      this.finished = true;
      this.flashColor = '34, 197, 94';
      if (!this.reducedMotion) this.flash = 1;
      this.showBanner('<div>Chart ' + (this.lvlIdx + 1) + ' Cleared!</div><div style="font-size:0.95rem;color:#e2e8f0">Click Next Chart</div>');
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

  /** Static chart layer: sea, current streaks, harbor zone and shoals. */
  Game.prototype.ensureBackground = function () {
    var vp = this.viewport;
    var key = vp.backW + 'x' + vp.backH + '@' + vp.matrixScale + ':' + vp.offsetX + ',' + vp.offsetY + ':' + this.lvlIdx;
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
    g.fillStyle = '#030b12';
    g.fillRect(0, 0, vp.backW, vp.backH);
    this.applyWorldTransform(g);

    // Current streaks follow the tidal field of this chart
    g.strokeStyle = 'rgba(56, 189, 248, 0.12)';
    g.lineWidth = 1.5;
    g.lineCap = 'round';
    g.beginPath();
    for (var x = 30; x < WORLD_W; x += 60) {
      for (var y = 30; y < WORLD_H; y += 60) {
        var cur = currentAt(x, y, this.lvlIdx);
        g.moveTo(x - cur.cx * 0.6, y - cur.cy * 0.6);
        g.lineTo(x + cur.cx * 0.6, y + cur.cy * 0.6);
      }
    }
    g.stroke();

    // Harbor
    g.fillStyle = 'rgba(34, 197, 94, 0.16)';
    g.fillRect(this.harbor.x, this.harbor.y, this.harbor.w, this.harbor.h);
    g.strokeStyle = '#22c55e';
    g.lineWidth = 1;
    g.strokeRect(this.harbor.x, this.harbor.y, this.harbor.w, this.harbor.h);

    // Shoals
    g.fillStyle = '#334155';
    for (var i = 0; i < this.shoals.length; i++) {
      var s = this.shoals[i];
      g.beginPath();
      g.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      g.fill();
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
  };

  Game.prototype.drawTrail = function (ctx, ring, style, width) {
    if (!ring || ring.count < 2) return;
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (var i = 0; i < ring.count; i++) {
      var k = ring.slot(i);
      if (i === 0) ctx.moveTo(ring.xs[k], ring.ys[k]);
      else ctx.lineTo(ring.xs[k], ring.ys[k]);
    }
    ctx.stroke();
  };

  Game.prototype.draw = function (alpha) {
    if (this.destroyed) return;
    var ctx = this.ctx;
    var vp = this.viewport;
    var a = (alpha === undefined) ? this.alpha : alpha;
    var boat = this.boat;
    var i;

    this.ensureBackground();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (this.bgCache) {
      ctx.drawImage(this.bgCache, 0, 0);
    } else {
      ctx.fillStyle = '#030b12';
      ctx.fillRect(0, 0, vp.backW, vp.backH);
      this.applyWorldTransform(ctx);
      this.drawStaticFallback(ctx);
    }

    ctx.save();
    this.applyWorldTransform(ctx);
    ctx.beginPath();
    ctx.rect(0, 0, WORLD_W, WORLD_H);
    ctx.clip();
    if (this.shake > 0) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }

    var bx = lerp(boat.px, boat.x, a);
    var by = lerp(boat.py, boat.y, a);

    if (!this.reducedMotion) this.drawTrail(ctx, this.boatTrail, 'rgba(186, 230, 253, 0.22)', 3);

    // Buoys and tow lines
    for (i = 0; i < this.buoys.length; i++) {
      var b = this.buoys[i];
      var ux = lerp(b.px, b.x, a);
      var uy = lerp(b.py, b.y, a);
      if (b.towed) {
        if (!this.reducedMotion) this.drawTrail(ctx, b.trail, 'rgba(251, 191, 36, 0.25)', 2);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(ux, uy);
        ctx.stroke();
      }
      ctx.fillStyle = b.moored ? '#22c55e' : '#fbbf24';
      ctx.beginPath();
      ctx.arc(ux, uy, 10, 0, Math.PI * 2);
      ctx.fill();
    }

    // Pointer steering marker
    if (this.pointer.active) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(this.pointer.x, this.pointer.y, 14, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Boat
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(bx, by, 12, 0, Math.PI * 2);
    ctx.fill();
    if (boat.hull < 100) this.drawHullGauge(ctx, bx, by);

    this.drawFx(ctx);
    ctx.restore();

    if (this.flash > 0) {
      ctx.save();
      this.applyWorldTransform(ctx);
      ctx.fillStyle = 'rgba(' + this.flashColor + ', ' + (this.flash * 0.18).toFixed(3) + ')';
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      ctx.restore();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  };

  /** Used only when no offscreen canvas can be created. */
  Game.prototype.drawStaticFallback = function (ctx) {
    ctx.fillStyle = 'rgba(34, 197, 94, 0.16)';
    ctx.fillRect(this.harbor.x, this.harbor.y, this.harbor.w, this.harbor.h);
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 1;
    ctx.strokeRect(this.harbor.x, this.harbor.y, this.harbor.w, this.harbor.h);
    ctx.fillStyle = '#334155';
    for (var i = 0; i < this.shoals.length; i++) {
      var s = this.shoals[i];
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  Game.prototype.drawHullGauge = function (ctx, x, y) {
    var w = 30;
    var frac = Math.max(0, Math.min(1, this.boat.hull / 100));
    ctx.fillStyle = 'rgba(3, 11, 18, 0.85)';
    ctx.fillRect(x - w / 2, y - 26, w, 5);
    ctx.fillStyle = frac > 0.5 ? '#22c55e' : (frac > 0.25 ? '#fbbf24' : '#f43f5e');
    ctx.fillRect(x - w / 2, y - 26, w * frac, 5);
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
    ctx.font = 'bold 13px Consolas, Menlo, monospace';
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

  // ----- Loop and lifecycle -------------------------------------------------

  Game.prototype.on = function (target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    this._listeners.push([target, type, fn, opts]);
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

  /** Release loop, observers, listeners, pools, offscreen cache. */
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
    this.keys = {};
    this.pointer.active = false;
    this.particles.releaseAll();
    this.texts.releaseAll();
    this.trails.releaseAll();
    this.boatTrail = null;
    for (i = 0; i < this.buoys.length; i++) this.buoys[i].trail = null;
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

  Game.prototype.toggleHelp = function (force) {
    if (!this.modal) return;
    if (force === true) this.modal.classList.remove('hidden');
    else if (force === false) this.modal.classList.add('hidden');
    else this.modal.classList.toggle('hidden');
  };

  Game.prototype.bindEvents = function () {
    var self = this;
    if (typeof window === 'undefined') return;
    var canvas = this.canvas;

    if (typeof window.matchMedia === 'function') {
      var rm = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.reducedMotion = !!rm.matches;
      var onRm = function (e) { self.reducedMotion = !!e.matches; };
      if (rm.addEventListener) this.on(rm, 'change', onRm);
    }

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
      if (d.type === 'AV_RESIZE') self.scheduleResize();
      else if (d.type === 'ARCADEVERSE_PAUSE') self.pause();
      else if (d.type === 'ARCADEVERSE_RESUME') self.resume();
      else if (d.type === 'ARCADEVERSE_TEARDOWN') self.destroy();
    });
    this.on(window, 'pagehide', function () { self.destroy(); });

    // Keyboard steering (unchanged bindings) plus R reset, H help, Escape closes help
    this.on(window, 'keydown', function (e) {
      var t = e.target;
      var free = !t || t === document.body || t === canvas || t === document.documentElement;
      if (free && (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight')) {
        e.preventDefault();
      }
      self.keys[e.code] = true;
      if (e.code === 'KeyR') self.loadLevel(self.lvlIdx);
      if (e.code === 'KeyH') self.toggleHelp();
      if (e.code === 'Escape') self.toggleHelp(false);
    });
    this.on(window, 'keyup', function (e) { self.keys[e.code] = false; });
    this.on(window, 'blur', function () { self.keys = {}; self.pointer.active = false; });

    // Pointer steering: hold on the sea and the cutter thrusts toward that point
    this.on(canvas, 'pointerdown', function (e) {
      if (self.paused || (e.pointerType === 'mouse' && e.button !== 0)) return;
      var w = self.pointerToWorld(e.clientX, e.clientY);
      self.pointer.active = true;
      self.pointer.id = e.pointerId;
      self.pointer.x = w.x;
      self.pointer.y = w.y;
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
      e.preventDefault();
    });
    this.on(window, 'pointermove', function (e) {
      if (self.pointer.active && e.pointerId === self.pointer.id) {
        var w = self.pointerToWorld(e.clientX, e.clientY);
        self.pointer.x = w.x;
        self.pointer.y = w.y;
      }
    });
    var release = function (e) {
      if (self.pointer.active && e.pointerId === self.pointer.id) {
        self.pointer.active = false;
        self.pointer.id = null;
      }
    };
    this.on(window, 'pointerup', release);
    this.on(window, 'pointercancel', release);

    var byId = function (id) { return document.getElementById(id); };
    var click = function (id, fn) {
      var el = byId(id);
      if (el) self.on(el, 'click', fn);
    };
    click('btn-prev', function () { self.loadLevel(self.lvlIdx - 1); });
    click('btn-next', function () { self.loadLevel(self.lvlIdx + 1); });
    click('btn-reset', function () { self.loadLevel(self.lvlIdx); });
    click('btn-help', function () { self.toggleHelp(true); });
    click('btn-close-help', function () { self.toggleHelp(false); });

    this.start();
  };

  // Browser bootstrap
  if (typeof document !== 'undefined') {
    var boot = function () {
      var canvas = document.getElementById('bb-canvas');
      if (!canvas) return;
      root.beaconBuoyGame = new Game({
        canvas: canvas,
        hud: {
          lvl: document.getElementById('hud-lvl'),
          moored: document.getElementById('hud-moored'),
          hull: document.getElementById('hud-hull')
        },
        banner: document.getElementById('bb-banner'),
        modal: document.getElementById('bb-modal')
      });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }

  return {
    computeDpr: computeDpr,
    computeViewport: computeViewport,
    screenToWorld: screenToWorld,
    worldToScreen: worldToScreen,
    advanceAccumulator: advanceAccumulator,
    ObjectPool: ObjectPool,
    TrailRing: TrailRing,
    currentAt: currentAt,
    buildLevel: buildLevel,
    WORLD_W: WORLD_W,
    WORLD_H: WORLD_H,
    FIXED_DT: FIXED_DT,
    MAX_FRAME_DT: MAX_FRAME_DT,
    MAX_STEPS_PER_FRAME: MAX_STEPS_PER_FRAME,
    LEVEL_COUNT: LEVEL_COUNT,
    Game: Game
  };
});
