/* Anchor Drop: Harbor Anchoring Watch. Vanilla JS, canvas, no external assets. */
(function () {
  'use strict';
  /* ---------- shell: overlays, shift menu, loop, help dialog ---------- */
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  function lsGet(k, d) { try { const v = window.localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, String(v)); } catch (e) { /* storage blocked */ } }
  function mulberry(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const Shell = {
    game: null, mode: 'menu', shift: 0, unlocked: 1, best: [], reduce: reduceMotion, helpOpen: false, lastFocus: null,
    init(game) {
      this.game = game;
      this.unlocked = clamp(parseInt(lsGet(game.key + 'Unlocked', '1'), 10) || 1, 1, game.shifts.length);
      this.best = lsGet(game.key + 'Best', '').split(',').map((s) => parseInt(s, 10) || 0);
      const sel = $('shift-select');
      game.shifts.forEach((s, i) => {
        const o = document.createElement('option');
        o.value = String(i);
        o.textContent = 'Shift ' + (i + 1) + ': ' + s.name;
        sel.appendChild(o);
      });
      this.refreshMenu();
      sel.addEventListener('change', () => { this.shift = parseInt(sel.value, 10); this.refreshMenu(); });
      $('btn-start').addEventListener('click', () => this.start(this.shift));
      $('btn-howto').addEventListener('click', () => this.openHelp());
      $('btn-help').addEventListener('click', () => this.openHelp());
      $('btn-help-close').addEventListener('click', () => this.closeHelp());
      $('btn-help-done').addEventListener('click', () => this.closeHelp());
      $('btn-restart').addEventListener('click', () => { if (this.mode !== 'menu') this.start(this.shift); });
      $('btn-pause').addEventListener('click', () => this.togglePause());
      $('btn-resume').addEventListener('click', () => this.togglePause());
      $('btn-retry').addEventListener('click', () => this.start(this.shift));
      $('btn-next').addEventListener('click', () => { if (this.shift + 1 < game.shifts.length) this.start(this.shift + 1); });
      $('btn-menu').addEventListener('click', () => this.toMenu());
      $('btn-menu2').addEventListener('click', () => this.toMenu());
      document.addEventListener('keydown', (e) => this.onKey(e));
      document.addEventListener('visibilitychange', () => { if (document.hidden && this.mode === 'play') this.togglePause(); });
      window.addEventListener('message', (e) => {
        const d = e.data;
        if (d === 'ARCADEVERSE_PAUSE' || (d && d.type === 'ARCADEVERSE_PAUSE')) { if (this.mode === 'play') this.togglePause(); }
      });
      this.last = performance.now();
      const frame = (t) => {
        const dt = Math.min(0.05, Math.max(0, (t - this.last) / 1000));
        this.last = t;
        if (this.mode === 'play' && !this.helpOpen) game.update(dt);
        if (this.mode !== 'menu' || game.drawMenu) game.draw();
        this.raf = requestAnimationFrame(frame);
      };
      this.raf = requestAnimationFrame(frame);
      game.draw();
    },
    refreshMenu() {
      const g = this.game;
      const sel = $('shift-select');
      sel.value = String(this.shift);
      Array.from(sel.options).forEach((o, i) => { o.disabled = i >= this.unlocked; });
      if (this.shift >= this.unlocked) { this.shift = this.unlocked - 1; sel.value = String(this.shift); }
      const b = this.best[this.shift] || 0;
      $('shift-brief').textContent = g.shifts[this.shift].brief + (b ? ' Best score: ' + b + '.' : '');
    },
    show(id, on) { $(id).hidden = !on; },
    start(i) {
      this.shift = i;
      this.show('overlay-start', false); this.show('overlay-over', false); this.show('overlay-pause', false);
      this.mode = 'play';
      $('btn-pause').disabled = false; $('btn-restart').disabled = false;
      this.game.begin(i);
      this.say('Shift ' + (i + 1) + ': ' + this.game.shifts[i].name + '.');
      $('stage-focus').focus({ preventScroll: true });
    },
    toMenu() {
      this.mode = 'menu';
      this.show('overlay-over', false); this.show('overlay-pause', false); this.show('overlay-start', true);
      $('btn-pause').disabled = true; $('btn-restart').disabled = true;
      this.refreshMenu();
      if (this.game.toMenu) this.game.toMenu();
    },
    togglePause() {
      if (this.mode === 'play') { this.mode = 'pause'; this.show('overlay-pause', true); $('btn-resume').focus(); }
      else if (this.mode === 'pause') { this.mode = 'play'; this.show('overlay-pause', false); $('stage-focus').focus({ preventScroll: true }); }
    },
    finish(res) {
      this.mode = 'over';
      const g = this.game;
      const i = this.shift;
      if (res.win) {
        if (i + 1 < g.shifts.length && this.unlocked < i + 2) { this.unlocked = i + 2; lsSet(g.key + 'Unlocked', this.unlocked); }
        if (res.score > (this.best[i] || 0)) { this.best[i] = res.score; lsSet(g.key + 'Best', this.best.map((n) => n || 0).join(',')); }
      }
      $('over-title').textContent = res.title;
      $('over-score').textContent = String(res.score);
      $('over-note').textContent = res.note;
      const stars = document.querySelectorAll('#over-stars svg');
      stars.forEach((s, k) => { s.classList.toggle('on', res.win && k < res.stars); });
      $('over-stars').setAttribute('aria-label', res.win ? res.stars + ' of 3 stars' : 'No stars');
      $('btn-next').hidden = !(res.win && i + 1 < g.shifts.length);
      this.show('overlay-over', true);
      $('btn-pause').disabled = true;
      this.say(res.title + ' Score ' + res.score + '.');
      const focusBtn = res.win && !$('btn-next').hidden ? $('btn-next') : $('btn-retry');
      focusBtn.focus();
    },
    say(msg) { $('status').textContent = msg; },
    hud(id, text, cls) {
      const el = $('hud-' + id);
      if (!el) return;
      if (el.textContent !== text) el.textContent = text;
      const c = 'v' + (cls ? ' ' + cls : '');
      if (el.className !== c) el.className = c;
    },
    openHelp() {
      if (this.helpOpen) return;
      this.helpOpen = true; this.lastFocus = document.activeElement;
      this.show('overlay-help', true); $('btn-help-close').focus();
    },
    closeHelp() {
      if (!this.helpOpen) return;
      this.helpOpen = false; this.show('overlay-help', false);
      if (this.lastFocus && this.lastFocus.focus) this.lastFocus.focus({ preventScroll: true });
    },
    onKey(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target && e.target.tagName) || '';
      if (this.helpOpen) {
        if (e.key === 'Escape' || e.key === 'h' || e.key === 'H') { e.preventDefault(); this.closeHelp(); return; }
        if (e.key === 'Tab') {
          const f = Array.from($('overlay-help').querySelectorAll('button')).filter((b) => !b.disabled);
          if (!f.length) return;
          const first = f[0], last = f[f.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
        return;
      }
      if (tag === 'SELECT') return;
      const k = e.key;
      if (k === 'h' || k === 'H') { e.preventDefault(); this.openHelp(); return; }
      if (k === 'p' || k === 'P' || k === 'Escape') { if (this.mode === 'play' || this.mode === 'pause') { e.preventDefault(); this.togglePause(); } return; }
      if ((k === 'r' || k === 'R') && this.mode !== 'menu' && this.game.restartKey !== false) { e.preventDefault(); this.start(this.shift); return; }
      if (tag === 'INPUT') return;
      if (this.mode === 'play' && this.game.key_down) this.game.key_down(e);
    }
  };

  /* ---------- simulation (pure, no DOM) ---------- */
  const GW = 80, GH = 50, CELL = 6, WORLD_W = GW * CELL, WORLD_H = GH * CELL;
  const SOIL = ['Mud', 'Sand', 'Kelp', 'Rock'];
  const SOIL_HOLD = [11, 16, 5, 8];
  const SOIL_COL = ['#6b5a46', '#c8b27a', '#2f7d4f', '#7a8088'];
  const CHAIN_W = 0.13;      // kN per metre of chain
  const WIND_CW = 0.0072;    // kN per knot squared
  const BOW = 2;             // fairlead height above water, m
  const SHOAL = 2.6;         // m: shallower than this is reef or shoal
  const SCALE = 2;           // canvas px per metre
  const RODE_UP = 6, RODE_DN = 3;

  const SHIFTS = [
    { name: 'Calm Cove', note: 'A gentle warm-up blow.', dk: 0.7, vp: 24, vb: 10, veer: 20, th0: 0.5, tide: 0.2, reef: 0.06, soil: [3, 5, 1, 1], rode: 110, dur: 45, mass: 1.0 },
    { name: 'Sandy Bay', note: 'Mostly sand, a steady breeze.', dk: 0.8, vp: 28, vb: 12, veer: 35, th0: 1.1, tide: 0.3, reef: 0.07, soil: [2, 5, 1.5, 1], rode: 110, dur: 50, mass: 1.0 },
    { name: 'Kelp Beds', note: 'Kelp mats foul the flukes. Find clean bottom.', dk: 0.8, vp: 30, vb: 12, veer: 40, th0: 2.0, tide: 0.3, reef: 0.07, soil: [2, 3, 4, 1], rode: 110, dur: 50, mass: 1.0 },
    { name: 'Rocky Shelf', note: 'Rock outcrops. Flukes may not bite.', dk: 0.9, vp: 33, vb: 12, veer: 50, th0: 3.0, tide: 0.4, reef: 0.08, soil: [2, 2.5, 1.5, 4], rode: 110, dur: 55, mass: 1.05 },
    { name: 'Squall Line', note: 'A fast squall with a sharp veer.', dk: 0.9, vp: 38, vb: 14, veer: 60, th0: 4.0, tide: 0.4, reef: 0.08, soil: [2.5, 4, 2, 1.5], rode: 120, dur: 55, mass: 1.1 },
    { name: 'Backing Wind', note: 'The wind swings through a quarter circle.', dk: 1.0, vp: 40, vb: 14, veer: 80, th0: 5.2, tide: 0.5, reef: 0.09, soil: [2.5, 3.5, 2.5, 1.5], rode: 120, dur: 60, mass: 1.15 },
    { name: 'Spring Tide', note: 'A big tide changes your depth and scope.', dk: 1.0, vp: 42, vb: 15, veer: 90, th0: 0.2, tide: 1.0, reef: 0.09, soil: [3, 3.5, 2, 1.5], rode: 120, dur: 60, mass: 1.2 },
    { name: 'Crowded Reef', note: 'Reefs everywhere. Swing circle is tight.', dk: 1.0, vp: 44, vb: 15, veer: 90, th0: 1.4, tide: 0.6, reef: 0.13, soil: [2.5, 4, 2, 1.5], rode: 125, dur: 60, mass: 1.25 },
    { name: 'Gale Watch', note: 'Force 9 and rising.', dk: 1.0, vp: 48, vb: 16, veer: 100, th0: 2.6, tide: 0.7, reef: 0.09, soil: [2.5, 3.5, 2.5, 1.5], rode: 130, dur: 65, mass: 1.3 },
    { name: 'Veering Front', note: 'A front turns the wind almost around.', dk: 1.0, vp: 50, vb: 16, veer: 120, th0: 3.8, tide: 0.7, reef: 0.10, soil: [2.5, 3.5, 2, 2], rode: 130, dur: 65, mass: 1.35 },
    { name: 'Hurricane Hole', note: 'Deep water, short rode. Choose carefully.', dk: 1.05, vp: 54, vb: 18, veer: 110, th0: 5.0, tide: 0.8, reef: 0.10, soil: [3, 3, 2.5, 1.5], rode: 135, dur: 70, mass: 1.4 },
    { name: 'Storm Anchorage', note: 'The full storm. Everything at once.', dk: 1.1, vp: 56, vb: 18, veer: 140, th0: 0.9, tide: 0.9, reef: 0.11, soil: [3, 3, 2.5, 1.5], rode: 140, dur: 75, mass: 1.45 }
  ];
  SHIFTS.forEach((s) => {
    s.brief = s.note + ' Forecast: wind ' + s.vb + ' rising to ' + s.vp + ' kn, veering ' + s.veer + ' degrees over ' + s.dur + ' s. Rode available: ' + s.rode + ' m.';
  });

  function smooth(t) { return t * t * (3 - 2 * t); }
  function makeNoise(rng, nx, ny) {
    const g = [];
    for (let i = 0; i < nx * ny; i++) g.push(rng());
    return (x, y) => {
      const fx = clamp(x, 0, 0.9999) * (nx - 1), fy = clamp(y, 0, 0.9999) * (ny - 1);
      const ix = Math.floor(fx), iy = Math.floor(fy);
      const tx = smooth(fx - ix), ty = smooth(fy - iy);
      const a = g[iy * nx + ix], b = g[iy * nx + ix + 1], c = g[(iy + 1) * nx + ix], d = g[(iy + 1) * nx + ix + 1];
      return lerp(lerp(a, b, tx), lerp(c, d, tx), ty);
    };
  }
  function rankNormalise(arr) {
    const idx = arr.map((v, i) => i).sort((p, q) => arr[p] - arr[q]);
    const out = new Float32Array(arr.length);
    idx.forEach((i, r) => { out[i] = r / (arr.length - 1); });
    return out;
  }

  function createWorld(i) {
    const P = SHIFTS[i];
    const rng = mulberry(7000 + i * 131);
    const nd = makeNoise(rng, 9, 6), ns = makeNoise(rng, 12, 8);
    const rawD = [], rawS = [];
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { rawD.push(nd((x + 0.5) / GW, (y + 0.5) / GH)); rawS.push(ns((x + 0.5) / GW, (y + 0.5) / GH)); }
    const u = rankNormalise(rawD), v = rankNormalise(rawS);
    const depth = new Float32Array(GW * GH), soil = new Uint8Array(GW * GH);
    const tot = P.soil.reduce((a, b) => a + b, 0);
    const cuts = [P.soil[0] / tot, (P.soil[0] + P.soil[1]) / tot, (P.soil[0] + P.soil[1] + P.soil[2]) / tot];
    const danger = [];
    for (let y = 0; y < GH; y++) {
      for (let x = 0; x < GW; x++) {
        const k = y * GW + x;
        let d = u[k] < P.reef ? 0.8 + 1.8 * (u[k] / P.reef) : SHOAL + (u[k] - P.reef) / (1 - P.reef) * 12 * P.dk;
        const edge = Math.min(x, y, GW - 1 - x, GH - 1 - y) / 4;
        d *= 0.3 + 0.7 * smooth(clamp(edge, 0, 1));
        if (Math.min(x, y, GW - 1 - x, GH - 1 - y) === 0) d = Math.min(d, 1.2);
        depth[k] = d;
        const q = v[k];
        soil[k] = q < cuts[0] ? 0 : q < cuts[1] ? 1 : q < cuts[2] ? 2 : 3;
        if (d < SHOAL) danger.push({ x: (x + 0.5) * CELL, y: (y + 0.5) * CELL });
      }
    }
    return {
      i, P, depth, soil, danger,
      ph: [rng() * 6.28, rng() * 6.28, rng() * 6.28],
      phase: 'plan', t: 0, setT: 0, freeT: 0, resetCd: 0,
      a: { x: 240, y: 150 }, boat: { x: 240, y: 150 }, L: 40, scope: 5, trail: [],
      drag: 0, fuel: 100, engine: false, minClear: 999, tideNow: 0, H: 0, hold: 0, f: 1, h: 8, s: 0, r: 0, V: P.vb, th: P.th0,
      dragging: false, result: null
    };
  }
  function cellIndex(x, y) {
    return clamp(Math.floor(y / CELL), 0, GH - 1) * GW + clamp(Math.floor(x / CELL), 0, GW - 1);
  }
  function depthAt(w, x, y) { return w.depth[cellIndex(x, y)]; }
  function soilAt(w, x, y) { return w.soil[cellIndex(x, y)]; }
  function windAt(w, t) {
    const P = w.P, T = P.dur;
    const bump = Math.exp(-Math.pow((t / T - 0.6) / 0.24, 2));
    const gustEnv = Math.max(0, Math.sin(1.9 * t + w.ph[0]) * Math.sin(0.77 * t + w.ph[1]));
    const v = (P.vb + (P.vp - P.vb) * bump) * (1 + 0.22 * gustEnv * bump);
    const sw = smooth(clamp((t / T - 0.4) / 0.3, 0, 1));
    const th = P.th0 + (P.veer * Math.PI / 180) * sw + 0.04 * Math.sin(0.9 * t + w.ph[2]);
    return { v, th };
  }
  // Catenary of a chain with weight CHAIN_W per metre under horizontal pull H (kN),
  // from anchor on the bottom to a fairlead h metres above it. Returns lifted length s
  // and horizontal reach r, plus the fraction f of holding that survives an upward pull.
  function catenary(H, h, L) {
    const a = H / CHAIN_W;
    const s = Math.sqrt(h * h + 2 * h * a);
    if (L >= s) {
      const xc = a > 1e-6 ? a * Math.asinh(s / a) : 0;
      return { a, s, r: (L - s) + xc, f: 1, lifted: false };
    }
    return { a, s, r: Math.sqrt(Math.max(0, L * L - h * h)), f: clamp(1 - (s - L) / (0.12 * s), 0, 1), lifted: true };
  }
  function forecastPeakLoad(P) { return WIND_CW * P.vp * P.vp * 1.22; }
  function planInfo(w, ax, ay, scope) {
    const P = w.P;
    const d = depthAt(w, ax, ay) + 0.0;
    const h = d + BOW;
    const soil = soilAt(w, ax, ay);
    const Hp = forecastPeakLoad(P);
    const cat = catenary(Hp, h, scope * h);
    const need = catenary(Hp, h, 9999);
    return { depth: d, h, soil, hold: SOIL_HOLD[soil] * P.mass, Hp, reachPeak: cat.r, lifted: cat.lifted, rodeNeeded: need.s, scopeNeeded: need.s / h };
  }
  function clearanceFrom(w, x, y) {
    let m = 9999;
    for (let k = 0; k < w.danger.length; k++) {
      const dx = w.danger[k].x - x, dy = w.danger[k].y - y;
      const d = Math.sqrt(dx * dx + dy * dy) - 4.2;
      if (d < m) m = d;
    }
    return m;
  }
  function dropAnchor(w, x, y, scope) {
    w.a.x = clamp(x, 6, WORLD_W - 6); w.a.y = clamp(y, 6, WORLD_H - 6);
    w.scope = scope;
    const h = depthAt(w, w.a.x, w.a.y) + BOW;
    w.L = Math.min(scope * h, w.P.rode);
    const wd = windAt(w, 0);
    w.boat.x = w.a.x + Math.cos(wd.th) * (w.L - h); w.boat.y = w.a.y + Math.sin(wd.th) * (w.L - h);
    w.phase = 'set'; w.t = 0; w.setT = 0; w.trail = [{ x: w.a.x, y: w.a.y }];
  }
  function stepWorld(w, dt, input) {
    if (w.phase === 'plan' || w.phase === 'done') return;
    const P = w.P;
    w.t += dt;
    const storm = w.phase === 'storm';
    const wd = windAt(w, storm ? w.t : 0);
    // engine
    w.engine = !!(input && input.engine) && w.fuel > 0 && storm;
    if (w.engine) w.fuel = Math.max(0, w.fuel - 9 * dt);
    const dirx = Math.cos(wd.th), diry = Math.sin(wd.th);
    const Hraw = WIND_CW * wd.v * wd.v;
    const H = Hraw * (w.engine ? 0.66 : 1);
    w.V = wd.v; w.th = wd.th; w.H = H;
    w.tideNow = P.tide * Math.sin(Math.PI * 2 * w.t / (P.dur * 1.4));
    if (w.resetCd > 0) w.resetCd -= dt;
    if (w.freeT > 0) {
      // anchor is up: boat drifts with the wind until the new drop bites
      w.freeT -= dt;
      w.boat.x += dirx * 0.14 * wd.v * dt; w.boat.y += diry * 0.14 * wd.v * dt;
      w.hold = 0; w.dragging = true;
      if (w.freeT <= 0) { w.a.x = w.boat.x; w.a.y = w.boat.y; w.setT = 0; w.trail.push({ x: w.a.x, y: w.a.y }); w.dragging = false; }
    } else {
      const h = Math.max(1.5, depthAt(w, w.a.x, w.a.y) + w.tideNow + BOW);
      w.h = h;
      const lt = Math.min(w.scope * h, P.rode);
      w.L += clamp(lt - w.L, -RODE_DN * dt, RODE_UP * dt);
      w.setT += dt;
      const cat = catenary(H, h, w.L);
      w.s = cat.s; w.r = cat.r; w.f = cat.f;
      const burial = clamp(w.setT / 2.5, 0.12, 1);
      w.hold = SOIL_HOLD[soilAt(w, w.a.x, w.a.y)] * P.mass * cat.f * burial;
      if (H > w.hold) {
        const v = 0.5 + 0.9 * (H - w.hold);
        w.a.x = clamp(w.a.x + dirx * v * dt, 4, WORLD_W - 4); w.a.y = clamp(w.a.y + diry * v * dt, 4, WORLD_H - 4);
        w.drag += v * dt; w.setT = Math.min(w.setT, 1.2); w.dragging = true;
        const last = w.trail[w.trail.length - 1];
        if (!last || Math.hypot(last.x - w.a.x, last.y - w.a.y) > 3) w.trail.push({ x: w.a.x, y: w.a.y });
      } else w.dragging = false;
      const yaw = 0.05 * Math.sin(1.3 * w.t + w.ph[1]);
      w.boat.x = w.a.x + Math.cos(wd.th + yaw) * w.r; w.boat.y = w.a.y + Math.sin(wd.th + yaw) * w.r;
    }
    // reef checks: hull is 12 m long, centre at the fairlead end
    const cl = clearanceFrom(w, w.boat.x, w.boat.y) - 6;
    if (storm && cl < w.minClear) w.minClear = cl;
    const sx = w.boat.x + dirx * 5, sy = w.boat.y + diry * 5;
    const dBoat = Math.min(depthAt(w, w.boat.x, w.boat.y), depthAt(w, sx, sy)) + w.tideNow;
    if (w.phase === 'set') {
      if (w.setT >= 3) { w.phase = 'storm'; w.t = 0; w.minClear = 999; }
      return;
    }
    if (cl <= 0 || dBoat < 1.9) { w.phase = 'done'; w.result = { win: false, why: 'The hull struck the reef.' }; return; }
    if (w.t >= P.dur) {
      w.phase = 'done';
      const drag = w.drag, clr = w.minClear;
      let stars = 1;
      if (drag < 40) stars = 2;
      if (drag <= 8 && clr > 15 && w.fuel >= 25) stars = 3;
      const score = Math.round(300 + 120 * stars + clamp(clr, 0, 60) * 3 + w.fuel - drag * 1.5);
      w.result = { win: true, stars, score: Math.max(60, score), drag, clr };
    }
  }
  function reAnchor(w) {
    if (w.phase !== 'storm' || w.freeT > 0 || w.resetCd > 0) return false;
    w.freeT = 4; w.resetCd = 12; return true;
  }
  function alarmState(w, L) {
    const h = Math.max(1.5, depthAt(w, w.a.x, w.a.y) + BOW);
    const R = Math.sqrt(Math.max(0, L * L - h * h)) + 6;
    const c = clearanceFrom(w, w.a.x, w.a.y) - R;
    return { R, level: c <= 0 ? 2 : c < 20 ? 1 : 0, gap: c };
  }
  window.AnchorDropSim = { SHIFTS, createWorld, stepWorld, dropAnchor, planInfo, catenary, windAt, alarmState, reAnchor, forecastPeakLoad, clearanceFrom, depthAt, soilAt, BOW, SOIL_HOLD, GW, GH, CELL, WORLD_W, WORLD_H };

  /* ---------- presentation ---------- */
  const cv = $('cv');
  const ctx = cv.getContext('2d');
  const scopeRange = $('scope-range');
  let world = createWorld(0);
  let terrain = null;
  let cand = { x: 240, y: 150 };
  const keys = {};
  let engineHeld = false;
  let flash = 0;

  function buildTerrain(w) {
    const c = document.createElement('canvas');
    c.width = cv.width; c.height = cv.height;
    const g = c.getContext('2d');
    for (let y = 0; y < GH; y++) {
      for (let x = 0; x < GW; x++) {
        const k = y * GW + x, d = w.depth[k];
        const dark = clamp((d - 2) / 14, 0, 1);
        g.fillStyle = 'rgb(' + Math.round(26 - 14 * dark) + ',' + Math.round(88 - 48 * dark) + ',' + Math.round(122 - 52 * dark) + ')';
        g.fillRect(x * CELL * SCALE, y * CELL * SCALE, CELL * SCALE + 1, CELL * SCALE + 1);
        g.globalAlpha = 0.4; g.fillStyle = SOIL_COL[w.soil[k]];
        g.fillRect(x * CELL * SCALE, y * CELL * SCALE, CELL * SCALE + 1, CELL * SCALE + 1);
        g.globalAlpha = 1;
        if (d < SHOAL) {
          g.fillStyle = 'rgba(179,65,47,0.78)';
          g.fillRect(x * CELL * SCALE, y * CELL * SCALE, CELL * SCALE + 1, CELL * SCALE + 1);
          g.strokeStyle = 'rgba(255,200,180,0.55)'; g.lineWidth = 1;
          g.beginPath(); g.moveTo(x * CELL * SCALE, (y + 1) * CELL * SCALE); g.lineTo((x + 1) * CELL * SCALE, y * CELL * SCALE); g.stroke();
        }
      }
    }
    g.fillStyle = 'rgba(255,255,255,0.8)'; g.font = '10px system-ui, sans-serif';
    for (let y = 3; y < GH; y += 8) for (let x = 4; x < GW; x += 10) {
      const d = w.depth[y * GW + x];
      if (d >= SHOAL) g.fillText(d.toFixed(0) + 'm', x * CELL * SCALE, y * CELL * SCALE + 8);
    }
    return c;
  }

  function currentScope() { return parseFloat(scopeRange.value); }
  function syncScopeOut() { $('scope-out').textContent = currentScope().toFixed(1) + ' : 1'; }
  function setScope(v) {
    scopeRange.value = String(clamp(Math.round(v * 10) / 10, 3, 10));
    syncScopeOut();
    if (world.phase === 'storm' || world.phase === 'set') world.scope = currentScope();
  }
  function refreshPlanInfo() {
    if (world.phase !== 'plan') { return; }
    const p = planInfo(world, cand.x, cand.y, currentScope());
    const ok = p.depth >= 3.5;
    $('plan-info').textContent = (ok ? '' : 'Too shallow here. ') + 'Depth ' + p.depth.toFixed(1) + ' m, ' + SOIL[p.soil] + ' bottom, holding ' + p.hold.toFixed(1) + ' kN. Forecast peak load about ' + p.Hp.toFixed(1) + ' kN needs ' + p.rodeNeeded.toFixed(0) + ' m of rode (scope ' + p.scopeNeeded.toFixed(1) + ':1); you have ' + world.P.rode + ' m. Boat reach at the peak with this scope: ' + p.reachPeak.toFixed(0) + ' m' + (p.lifted ? ', and the rode is too short, so the anchor would lift.' : '.');
    $('btn-drop').disabled = !ok;
  }

  function canvasToWorld(ev) {
    const r = cv.getBoundingClientRect();
    return { x: (ev.clientX - r.left) / r.width * WORLD_W, y: (ev.clientY - r.top) / r.height * WORLD_H };
  }
  cv.addEventListener('pointerdown', (ev) => {
    if (world.phase !== 'plan' || Shell.mode !== 'play') return;
    const p = canvasToWorld(ev);
    cand.x = clamp(p.x, 6, WORLD_W - 6); cand.y = clamp(p.y, 6, WORLD_H - 6);
    refreshPlanInfo();
  });
  scopeRange.addEventListener('input', () => { setScope(currentScope()); refreshPlanInfo(); });
  $('btn-drop').addEventListener('click', doDrop);
  const eb = $('btn-engine');
  const engineOn = (on) => { engineHeld = on; eb.setAttribute('aria-pressed', on ? 'true' : 'false'); };
  eb.addEventListener('pointerdown', (e) => { e.preventDefault(); engineOn(true); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((n) => eb.addEventListener(n, () => engineOn(false)));
  eb.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); engineOn(true); } });
  eb.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') engineOn(false); });
  $('btn-reset').addEventListener('click', doReset);
  document.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; if (e.key === 'e' || e.key === 'E' || e.key === ' ') { if (document.activeElement !== eb) engineOn(false); } });

  function doDrop() {
    if (Shell.mode !== 'play' || world.phase !== 'plan') return;
    const p = planInfo(world, cand.x, cand.y, currentScope());
    if (p.depth < 3.5) { Shell.say('Too shallow to anchor there.'); return; }
    dropAnchor(world, cand.x, cand.y, currentScope());
    $('btn-drop').disabled = true;
    Shell.say('Anchor down. Setting it with a test pull.');
  }
  function doReset() {
    if (Shell.mode !== 'play') return;
    if (reAnchor(world)) Shell.say('Anchor weighed. Drifting while you re-drop.');
    else Shell.say(world.resetCd > 0 ? 'Re-set is cooling down.' : 'Re-set is only possible during the storm.');
  }

  const game = {
    key: 'anchorDrop', shifts: SHIFTS, restartKey: true,
    begin(i) {
      world = createWorld(i);
      terrain = buildTerrain(world);
      // start with a sensible candidate: the deepest-enough, best-holding cell near the middle
      let best = null;
      for (let y = 8; y < GH - 8; y += 2) for (let x = 8; x < GW - 8; x += 2) {
        const k = y * GW + x;
        if (world.depth[k] < 4) continue;
        const sc = SOIL_HOLD[world.soil[k]] - Math.abs(x - GW / 2) * 0.02;
        if (!best || sc > best.sc) best = { sc, x: (x + 0.5) * CELL, y: (y + 0.5) * CELL };
      }
      cand = best ? { x: best.x, y: best.y } : { x: 240, y: 150 };
      setScope(5);
      engineOn(false);
      $('btn-drop').disabled = false;
      flash = 0;
      refreshPlanInfo();
      Shell.say('Shift ' + (i + 1) + ': ' + SHIFTS[i].name + '. Choose where to drop.');
    },
    toMenu() { terrain = null; },
    key_down(e) {
      const k = e.key.toLowerCase();
      keys[k] = true;
      if (world.phase === 'plan') {
        const stepM = e.shiftKey ? 24 : 6;
        if (k === 'arrowleft' || k === 'a') cand.x = clamp(cand.x - stepM, 6, WORLD_W - 6);
        else if (k === 'arrowright' || k === 'd') cand.x = clamp(cand.x + stepM, 6, WORLD_W - 6);
        else if (k === 'arrowup' || k === 'w') cand.y = clamp(cand.y - stepM, 6, WORLD_H - 6);
        else if (k === 'arrowdown' || k === 's') cand.y = clamp(cand.y + stepM, 6, WORLD_H - 6);
        else if (k === 'enter') doDrop();
        else if (k === '+' || k === '=') setScope(currentScope() + 0.5);
        else if (k === '-' || k === '_') setScope(currentScope() - 0.5);
        else return;
        e.preventDefault(); refreshPlanInfo(); return;
      }
      if (k === 'arrowup' || k === 'w' || k === '+' || k === '=') { setScope(currentScope() + 0.3); e.preventDefault(); }
      else if (k === 'arrowdown' || k === 's' || k === '-' || k === '_') { setScope(currentScope() - 0.3); e.preventDefault(); }
      else if (k === 'e' || k === ' ') { engineOn(true); e.preventDefault(); }
      else if (k === 'x') { doReset(); e.preventDefault(); }
    },
    update(dt) {
      world.scope = currentScope();
      stepWorld(world, dt, { engine: engineHeld });
      if (world.phase === 'storm' || world.phase === 'set') {
        if (world.dragging && world.phase === 'storm' && flash <= 0) { Shell.say('The anchor is dragging.'); flash = 2; }
        if (!world.dragging) flash = 0;
        flash = Math.max(0, flash - dt);
      }
      if (world.phase === 'set' && world.setT > 0.01 && world.setT < 0.05) Shell.say('Setting the anchor with a test pull.');
      if (world.phase === 'done' && world.result && Shell.mode === 'play') {
        const r = world.result;
        if (r.win) Shell.finish({ win: true, title: 'Boat held', stars: r.stars, score: r.score, note: 'Dragged ' + r.drag.toFixed(0) + ' m, closest approach to a reef ' + Math.max(0, r.clr).toFixed(0) + ' m, ' + world.fuel.toFixed(0) + '% fuel left.' });
        else Shell.finish({ win: false, title: 'Aground', stars: 0, score: 0, note: r.why + ' Pick firmer bottom, give it more scope, or check where the wind will swing you.' });
      }
      this.hudUpdate();
    },
    hudUpdate() {
      const w = world;
      const T = w.P.dur;
      const left = w.phase === 'storm' ? Math.max(0, T - w.t) : T;
      Shell.hud('time', Math.ceil(left) + ' s');
      const kn = w.phase === 'plan' ? windAt(w, 0).v : w.V;
      const deg = Math.round(((windAt(w, w.phase === 'plan' ? 0 : w.t).th * 180 / Math.PI) % 360 + 360) % 360);
      Shell.hud('wind', Math.round(kn) + ' kn / ' + deg + '°', kn > 40 ? 'warn' : '');
      if (w.phase === 'plan') { Shell.hud('load', '-'); Shell.hud('hold', '-'); Shell.hud('scope', currentScope().toFixed(1) + ':1'); Shell.hud('drag', '0 m'); Shell.hud('fuel', '100%'); Shell.hud('alarm', '-'); return; }
      Shell.hud('load', w.H.toFixed(1) + ' kN', w.H > w.hold ? 'bad' : '');
      Shell.hud('hold', w.hold.toFixed(1) + ' kN', w.hold < w.H * 1.15 ? 'warn' : 'good');
      Shell.hud('scope', (w.L / Math.max(1, w.h)).toFixed(1) + ':1', w.f < 1 ? 'bad' : '');
      Shell.hud('drag', w.drag.toFixed(0) + ' m', w.dragging ? 'bad' : '');
      Shell.hud('fuel', w.fuel.toFixed(0) + '%', w.fuel < 25 ? 'warn' : '');
      const al = alarmState(w, w.L);
      Shell.hud('alarm', al.level === 2 ? 'REEF' : al.level === 1 ? 'Near' : 'Clear', al.level === 2 ? 'bad' : al.level === 1 ? 'warn' : 'good');
    },
    draw() { drawScene(); }
  };

  function arrow(g, x, y, ang, len, col) {
    g.save(); g.translate(x, y); g.rotate(ang); g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 3;
    g.beginPath(); g.moveTo(-len / 2, 0); g.lineTo(len / 2 - 6, 0); g.stroke();
    g.beginPath(); g.moveTo(len / 2, 0); g.lineTo(len / 2 - 11, -6); g.lineTo(len / 2 - 11, 6); g.closePath(); g.fill(); g.restore();
  }
  function drawScene() {
    const w = world;
    ctx.clearRect(0, 0, cv.width, cv.height);
    if (!terrain) { ctx.fillStyle = '#0a2233'; ctx.fillRect(0, 0, cv.width, cv.height); return; }
    ctx.drawImage(terrain, 0, 0);
    const S = SCALE;
    if (w.phase === 'plan') {
      const p = planInfo(w, cand.x, cand.y, currentScope());
      const th1 = w.P.th0, th2 = w.P.th0 + w.P.veer * Math.PI / 180;
      ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.setLineDash([6, 5]); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(cand.x * S, cand.y * S);
      ctx.arc(cand.x * S, cand.y * S, Math.max(4, p.reachPeak) * S, th1, th2, false);
      ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
      const al = (() => { const save = { ax: w.a.x, ay: w.a.y }; w.a.x = cand.x; w.a.y = cand.y; const r = alarmState(w, currentScope() * p.h); w.a.x = save.ax; w.a.y = save.ay; return r; })();
      ctx.strokeStyle = al.level === 2 ? '#ff6b57' : al.level === 1 ? '#f2b84b' : '#5ee08a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cand.x * S, cand.y * S, al.R * S, 0, 6.2832); ctx.stroke();
      drawAnchorIcon(cand.x * S, cand.y * S, '#ffffff');
      ctx.fillStyle = '#fff'; ctx.font = '600 13px system-ui, sans-serif';
      ctx.fillText('Forecast wind sector', cand.x * S + 10, cand.y * S - 12);
      arrow(ctx, 70, 60, w.P.th0, 70, '#ffffff');
      return;
    }
    // trail and swing circle
    ctx.strokeStyle = 'rgba(255,120,100,0.9)'; ctx.lineWidth = 2; ctx.beginPath();
    w.trail.forEach((p, k) => { if (k === 0) ctx.moveTo(p.x * S, p.y * S); else ctx.lineTo(p.x * S, p.y * S); });
    ctx.lineTo(w.a.x * S, w.a.y * S); ctx.stroke();
    const al = alarmState(w, w.L);
    const pulse = reduceMotion ? 1 : 0.6 + 0.4 * Math.sin(performance.now() / 120);
    ctx.strokeStyle = al.level === 2 ? 'rgba(255,107,87,' + pulse + ')' : al.level === 1 ? '#f2b84b' : '#5ee08a';
    ctx.lineWidth = al.level === 2 ? 3 : 2; ctx.setLineDash([8, 6]);
    ctx.beginPath(); ctx.arc(w.a.x * S, w.a.y * S, al.R * S, 0, 6.2832); ctx.stroke(); ctx.setLineDash([]);
    // rode
    const tens = clamp(w.H / Math.max(1, w.hold || 1), 0, 1.2);
    ctx.strokeStyle = tens > 0.9 ? '#ff6b57' : tens > 0.65 ? '#f2b84b' : '#e7f5ff'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(w.a.x * S, w.a.y * S); ctx.lineTo(w.boat.x * S, w.boat.y * S); ctx.stroke();
    drawAnchorIcon(w.a.x * S, w.a.y * S, w.dragging ? '#ff6b57' : '#ffffff');
    // boat
    ctx.save(); ctx.translate(w.boat.x * S, w.boat.y * S); ctx.rotate(w.th + Math.PI);
    ctx.fillStyle = '#f4f1e8'; ctx.strokeStyle = '#0b1c2a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(14, 0); ctx.quadraticCurveTo(4, -9, -14, -8); ctx.lineTo(-14, 8); ctx.quadraticCurveTo(4, 9, 14, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2fd6c3'; ctx.fillRect(-6, -4, 8, 8);
    ctx.restore();
    if (w.freeT > 0) { ctx.fillStyle = '#fff'; ctx.font = '600 14px system-ui, sans-serif'; ctx.fillText('Drifting, re-dropping', w.boat.x * S + 16, w.boat.y * S - 14); }
    if (w.phase === 'set') { ctx.fillStyle = '#fff'; ctx.font = '600 14px system-ui, sans-serif'; ctx.fillText('Setting anchor...', w.a.x * S + 14, w.a.y * S - 14); }
    arrow(ctx, 70, 60, w.th, 40 + w.V * 1.6, '#ffffff');
    ctx.fillStyle = '#fff'; ctx.font = '600 13px system-ui, sans-serif'; ctx.fillText(Math.round(w.V) + ' kn', 24, 100);
    if (al.level === 2) { ctx.fillStyle = 'rgba(255,107,87,' + (0.75 * pulse) + ')'; ctx.fillRect(330, 14, 300, 30); ctx.fillStyle = '#10080a'; ctx.font = '700 15px system-ui, sans-serif'; ctx.fillText('GPS ALARM: SWING CIRCLE ON REEF', 342, 35); }
    drawProfile(w);
  }
  function drawAnchorIcon(x, y, col) {
    ctx.save(); ctx.translate(x, y); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, -7, 3, 0, 6.2832); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(0, 8); ctx.moveTo(-5, -1); ctx.lineTo(5, -1); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 3, 8, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    ctx.restore();
  }
  // side view of the rode: seabed on the bottom, chain lying and lifted, anchor, boat
  function drawProfile(w) {
    const X = 610, Y = 436, W = 336, H = 152;
    ctx.fillStyle = 'rgba(4,16,26,0.86)'; ctx.strokeStyle = '#21475f'; ctx.lineWidth = 1;
    ctx.fillRect(X, Y, W, H); ctx.strokeRect(X, Y, W, H);
    ctx.fillStyle = '#9fc4d4'; ctx.font = '600 11px system-ui, sans-serif'; ctx.fillText('Rode profile (side view)', X + 8, Y + 15);
    const h = w.h, H0 = Math.max(0.5, w.H);
    const cat = catenary(H0, h, w.L);
    const reach = Math.max(30, w.r + 12);
    const sx = (W - 40) / reach, sy = Math.min(7, (H - 54) / (h + 1));
    const x0 = X + 20, yb = Y + H - 20;
    const px = (m) => x0 + m * sx, py = (m) => yb - m * sy;
    ctx.fillStyle = SOIL_COL[soilAt(w, w.a.x, w.a.y)]; ctx.fillRect(X + 4, yb, W - 8, 14);
    ctx.fillStyle = 'rgba(40,120,170,0.35)'; ctx.fillRect(X + 4, py(h - BOW), W - 8, yb - py(h - BOW));
    ctx.strokeStyle = '#e7f5ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px(0), py(0));
    if (cat.lifted) {
      ctx.lineTo(px(cat.r), py(h));
    } else {
      const flat = w.L - cat.s;
      ctx.lineTo(px(flat), py(0));
      const a = Math.max(1e-6, cat.a);
      for (let k = 1; k <= 24; k++) { const u = cat.s * k / 24; ctx.lineTo(px(flat + a * Math.asinh(u / a)), py(Math.sqrt(a * a + u * u) - a)); }
    }
    ctx.stroke();
    drawMini(px(0), py(0), w.dragging ? '#ff6b57' : '#ffffff');
    ctx.fillStyle = '#f4f1e8'; ctx.beginPath(); ctx.moveTo(px(cat.r) - 14, py(h) - 2); ctx.lineTo(px(cat.r) + 14, py(h) - 2); ctx.lineTo(px(cat.r) + 9, py(h) + 7); ctx.lineTo(px(cat.r) - 9, py(h) + 7); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#9fc4d4'; ctx.fillText('Lifted chain ' + Math.min(cat.s, w.L).toFixed(0) + ' m of ' + w.L.toFixed(0) + ' m' + (cat.lifted ? ' (anchor lifting)' : ''), X + 8, Y + H - 4);
  }
  function drawMini(x, y, col) {
    ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x, y - 8); ctx.lineTo(x, y); ctx.moveTo(x - 6, y - 4); ctx.lineTo(x + 6, y - 4); ctx.moveTo(x - 6, y - 1); ctx.lineTo(x, y + 1); ctx.lineTo(x + 6, y - 1); ctx.stroke(); ctx.restore();
  }

  syncScopeOut();
  Shell.init(game);

})();

/* Issue #4542: HiDPI DevicePixelRatio Canvas Scaling & Lifecycle Guard */
(function initHiDpiCanvas_4542() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  let rafId = 0;
  let destroyed = false;
  function getDpr() {
    const raw = Number(window.devicePixelRatio || 1);
    if (!Number.isFinite(raw) || raw < 1) return 1;
    return Math.min(raw, 2);
  }
  function scaleCanvases() {
    if (destroyed) return;
    const dpr = getDpr();
    const list = document.querySelectorAll("canvas");
    for (let i = 0; i < list.length; i += 1) {
      const c = list[i];
      if (!c || typeof c.getBoundingClientRect !== "function") continue;
      const rect = c.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width || c.clientWidth || c.width || 300));
      const h = Math.max(1, Math.round(rect.height || c.clientHeight || c.height || 150));
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
        c.style.width = w + "px";
        c.style.height = h + "px";
      }
      const ctx = typeof c.getContext === "function" ? c.getContext("2d") : null;
      if (ctx && typeof ctx.setTransform === "function") {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    }
  }
  function scheduleScale() {
    if (destroyed || rafId) return;
    const raf = typeof requestAnimationFrame === "function" ? requestAnimationFrame : function (cb) { return setTimeout(cb, 16); };
    rafId = raf(function () {
      rafId = 0;
      scaleCanvases();
    });
  }
  function onMessage(event) {
    const type = event && event.data && event.data.type;
    if (type === "AV_RESIZE") {
      scheduleScale();
    } else if (type === "ARCADEVERSE_TEARDOWN") {
      destroyed = true;
      if (rafId) {
        if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafId);
        else clearTimeout(rafId);
        rafId = 0;
      }
      window.removeEventListener("resize", scheduleScale);
      window.removeEventListener("message", onMessage);
    }
  }
  window.addEventListener("resize", scheduleScale, { passive: true });
  window.addEventListener("message", onMessage);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", scheduleScale, { once: true });
  } else {
    scheduleScale();
  }
  window.__avHiDpi_4542 = { getDpr, scaleCanvases, scheduleScale };
})();
