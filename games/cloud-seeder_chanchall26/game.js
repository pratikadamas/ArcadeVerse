/* Cloud Seeder: Drought-Relief Flight. Vanilla JS, canvas, no external assets. */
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
  const GY = 490;            // ground line (canvas y)
  const AIR = 75;            // airspeed, px/s
  const CLIMB = 95;          // pitch authority, px/s
  const VF = 60;             // rain fall speed, px/s
  const M_C = 7;             // mm of liquid each crystal needs before it falls out
  const RATE0 = 2.2;         // mm/s converted per nucleus once crystals are heavy enough
  const L_MAX = 60;
  const MS = 0.4;            // px/s to m/s for display
  // name, note, surface wind, shear (extra wind at the top), humidity, flares, flight s, basin x, basin width, dry zones, cloud count, strength, target mm, freezing y
  const SORTIES = [
    ['First Cumulus', 'A mild day. Seed a cloud upwind of the basin.', 15, 10, 0.80, 8, 60, 480, 160, [], 3, 1.0, 18, 330],
    ['Gentle Drift', 'A steady breeze carries the rain a little downwind.', 20, 15, 0.80, 8, 60, 600, 150, [], 3, 1.0, 20, 330],
    ['Headwind', 'The wind blows from the right today.', -22, -15, 0.75, 8, 65, 380, 150, [], 4, 1.0, 22, 330],
    ['Dry Air Virga', 'Dry air: rain evaporates on the way down.', 18, 20, 0.50, 8, 65, 560, 140, [], 4, 1.1, 20, 330],
    ['Market Day', 'Keep the rain off the market on the right.', 20, 20, 0.70, 7, 70, 420, 140, [[660, 120]], 4, 1.1, 22, 330],
    ['Wind Shear', 'Strong shear: rain slants as it falls.', 10, 55, 0.70, 7, 70, 500, 130, [[720, 110]], 4, 1.1, 22, 335],
    ['Shear Reversal', 'Upper winds oppose the surface wind.', 30, -55, 0.70, 7, 70, 450, 120, [[260, 100]], 5, 1.15, 22, 335],
    ['Thin Clouds', 'Weak updrafts: be selective.', 22, 25, 0.65, 6, 75, 560, 120, [[400, 90]], 5, 0.8, 18, 330],
    ['Narrow Basin', 'A small reservoir between two dry zones.', 25, 30, 0.70, 6, 75, 500, 90, [[350, 90], [650, 90]], 5, 1.0, 15, 330],
    ['Racing Wind', 'A fast wind: lead your seeding upwind.', 45, 40, 0.70, 6, 75, 620, 110, [[300, 100]], 5, 1.2, 15, 335],
    ['Late Season', 'Dry air and two dry zones.', 30, 35, 0.55, 6, 80, 480, 110, [[300, 80], [660, 80]], 6, 0.95, 12, 335],
    ['Final Relief', 'Reverse flow, narrow basin, few flares.', -35, 50, 0.55, 5, 85, 400, 100, [[650, 110]], 6, 1.1, 16, 335]
  ].map((a) => ({ name: a[0], note: a[1], u0: a[2], shear: a[3], hum: a[4], flares: a[5], dur: a[6], resX: a[7], resW: a[8], dry: a[9].map((d) => ({ x: d[0], w: d[1] })), n: a[10], str: a[11], target: a[12], yf: a[13] }));
  SORTIES.forEach((p) => {
    p.brief = p.note + ' Surface wind ' + Math.round(p.u0 * MS) + ' m/s, upper wind ' + Math.round((p.u0 + p.shear) * MS) + ' m/s (positive blows right). ' + p.flares + ' flares, ' + p.dur + ' s of flight, target ' + p.target + ' mm.';
  });
  function windAtY(P, y) { return P.u0 + P.shear * clamp((GY - y) / GY, 0, 1); }
  function newCloud(s, x, young) {
    const r = s.rng;
    const yb = 245 + r() * 90, h = 110 + r() * 110;
    return { x, yb, yt: Math.max(60, yb - h), w: 55 + r() * 40, W0: (48 + r() * 42) * s.P.str, L: young ? 4 + r() * 6 : 8 + r() * 18, Ns: 0, age: young ? 0 : 5 + r() * 8, life: 26 + r() * 16, acc: 0, emit: 0 };
  }
  function createSortie(i, seed) {
    const P = SORTIES[i];
    const s = { i, P, rng: mulberry(seed || 4300 + i * 97), t: 0, x: 120, y: 200, dir: 1, vy: 0, turnCd: 0, flares: P.flares, clouds: [], rain: [], meter: 0, dryHit: 0, resHit: 0, lost: 0, lift: 0, inCloud: null, msg: '', done: false, result: null, spawnIdx: 0, spawns: [], events: [] };
    const up = P.u0 + P.shear * 0.5 >= 0;
    for (let k = 0; k < 2; k++) s.clouds.push(newCloud(s, 150 + s.rng() * 600, false));
    for (let k = 0; k < P.n; k++) s.spawns.push({ t: 4 + (P.dur * 0.62) * (k + s.rng() * 0.6) / Math.max(1, P.n), x: up ? -70 + s.rng() * 160 : 1030 - s.rng() * 160 });
    s.spawns.sort((a, b) => a.t - b.t);
    return s;
  }
  function liftAt(s, x, y) {
    let w = 0;
    for (let k = 0; k < s.clouds.length; k++) {
      const c = s.clouds[k];
      const dx = Math.abs(x - c.x);
      const act = c.age < c.life ? 1 : Math.max(0, 1 - (c.age - c.life) / 6);
      let vf = 0;
      if (y <= c.yb + 60 && y >= c.yt) vf = y > c.yb ? (c.yb + 60 - y) / 60 : Math.sin(Math.PI * clamp((c.yb - y) / (c.yb - c.yt), 0, 1)) * 0.6 + 0.4;
      if (vf <= 0) continue;
      if (dx < c.w) w += c.W0 * act * vf * Math.pow(Math.cos(Math.PI * dx / (2 * c.w)), 2);
      else if (dx < c.w * 1.5) w -= 0.5 * c.W0 * act * vf * Math.sin(Math.PI * (dx - c.w) / (0.5 * c.w));
    }
    return w;
  }
  function landingX(s, c) {
    let x = c.x, y = c.yb;
    while (y < GY) { x += windAtY(s.P, y) * 0.1; y += VF * 0.1; }
    return x;
  }
  function zoneOf(P, x) {
    for (let k = 0; k < P.dry.length; k++) if (Math.abs(x - P.dry[k].x) < P.dry[k].w / 2) return 'dry';
    if (Math.abs(x - P.resX) < P.resW / 2) return 'basin';
    if (Math.abs(x - P.resX) < P.resW / 2 + 70) return 'slope';
    return 'none';
  }
  function cloudAt(s, x, y) {
    for (let k = 0; k < s.clouds.length; k++) { const c = s.clouds[k]; if (Math.abs(x - c.x) < c.w * 1.05 && y > c.yt - 6 && y < c.yb + 6) return c; }
    return null;
  }
  function releaseFlare(s) {
    if (s.done || s.flares <= 0) return 'none';
    s.flares--;
    const c = cloudAt(s, s.x, s.y);
    if (!c) { s.msg = 'Flare wasted: you are outside any cloud.'; return 'outside'; }
    if (s.y > s.P.yf) { s.msg = 'Flare wasted: below the freezing line the droplets are not supercooled.'; return 'warm'; }
    c.Ns++;
    s.msg = 'Seeded: ' + c.Ns + ' flare' + (c.Ns > 1 ? 's' : '') + ' in this cloud.';
    return 'seeded';
  }
  function stepSortie(s, dt, inp) {
    if (s.done) return;
    inp = inp || {};
    const P = s.P;
    s.t += dt; s.turnCd = Math.max(0, s.turnCd - dt);
    while (s.spawnIdx < s.spawns.length && s.spawns[s.spawnIdx].t <= s.t) { s.clouds.push(newCloud(s, s.spawns[s.spawnIdx].x, true)); s.spawnIdx++; }
    // aircraft
    if (inp.turn && s.turnCd === 0) { s.dir = -s.dir; s.turnCd = 0.8; }
    if (inp.dir && inp.dir !== s.dir && s.turnCd === 0) { s.dir = inp.dir; s.turnCd = 0.8; }
    let cmd = inp.climb || 0;
    if (inp.targetY !== undefined && inp.targetY !== null) cmd = clamp((s.y - inp.targetY) / 40, -1, 1);
    s.vy += (cmd * CLIMB - s.vy) * Math.min(1, 3 * dt);
    s.lift = liftAt(s, s.x, s.y);
    const turb = Math.sin(s.t * 7.3) * 6 + Math.sin(s.t * 3.1 + 1) * 5;
    s.y -= (s.vy + s.lift + (s.lift !== 0 ? turb : 0)) * dt;
    if (s.y < 28) s.y = 28;
    s.x += (s.dir * AIR + windAtY(P, s.y)) * dt;
    if (s.x < 24) { s.x = 24; if (s.dir < 0) { s.dir = 1; s.turnCd = 0.8; } }
    if (s.x > 936) { s.x = 936; if (s.dir > 0) { s.dir = -1; s.turnCd = 0.8; } }
    s.inCloud = cloudAt(s, s.x, s.y);
    if (inp.flare) releaseFlare(s);
    if (s.y > GY - 12) { s.done = true; s.result = { win: false, why: 'The aircraft hit the ground in a downdraft.' }; return; }
    // clouds
    for (let k = s.clouds.length - 1; k >= 0; k--) {
      const c = s.clouds[k];
      c.age += dt;
      c.x += 0.85 * windAtY(P, (c.yb + c.yt) / 2) * dt;
      const active = c.age < c.life;
      if (active) c.L += 7 * (c.W0 / 60) * (1 - c.L / L_MAX) * dt; else c.L = Math.max(0, c.L - 5 * dt);
      if (c.Ns > 0 && c.L > 0 && c.L / c.Ns >= M_C) {
        const pr = Math.min(c.L - M_C * c.Ns > 0 ? c.L - M_C * c.Ns : 0, RATE0 * c.Ns * dt);
        c.L -= pr; c.acc += pr;
      }
      c.emit += dt;
      if (c.emit >= 0.12 && c.acc > 0) {
        s.rain.push({ x: c.x + (s.rng() - 0.5) * c.w * 1.2, y: c.yb + 4, m: c.acc });
        c.acc = 0; c.emit = 0;
      }
      if (c.x < -220 || c.x > 1180 || c.age > c.life + 10) { if (c.acc > 0) s.rain.push({ x: c.x, y: c.yb, m: c.acc }); s.clouds.splice(k, 1); }
    }
    // rain
    const ev = 0.28 * (1 - P.hum);
    for (let k = s.rain.length - 1; k >= 0; k--) {
      const p = s.rain[k];
      p.y += VF * dt; p.x += windAtY(P, p.y) * dt; p.m *= Math.exp(-ev * dt);
      if (p.y >= GY) {
        const z = zoneOf(P, p.x);
        if (z === 'basin') { s.meter += p.m; s.resHit += p.m; }
        else if (z === 'slope') { s.meter += 0.4 * p.m; s.resHit += 0.4 * p.m; }
        else if (z === 'dry') { s.meter = Math.max(0, s.meter - 0.6 * p.m); s.dryHit += p.m; }
        else s.lost += p.m;
        s.rain.splice(k, 1);
      }
    }
    if (s.meter >= P.target) return finish(s, true);
    if ((s.t >= P.dur && s.rain.length === 0) || s.t >= P.dur + 9) {
      finish(s, false);
    }
  }
  function finish(s, win) {
    s.done = true;
    const P = s.P;
    if (win) {
      let stars = 1; if (s.dryHit < 0.5) stars = 2; if (s.dryHit < 0.5 && s.flares >= 1) stars = 3;
      s.result = { win: true, stars, score: Math.round(s.meter * 10 + Math.max(0, P.dur - s.t) * 3 + s.flares * 25) };
    } else s.result = { win: false, why: 'The flight ended with ' + s.meter.toFixed(1) + ' of ' + P.target + ' mm in the basin watershed.' };
  }
  window.CloudSeederSim = { current: () => sim, SORTIES, createSortie, stepSortie, releaseFlare, liftAt, landingX, zoneOf, cloudAt, windAtY, M_C, GY };

  /* ---------- presentation ---------- */
  const cv = $('cv');
  const ctx = cv.getContext('2d');
  let sim = createSortie(0);
  const keys = { up: false, down: false };
  const hold = { climb: false, dive: false };
  let wantTurn = false, wantFlare = false, wantDir = 0, ptrY = null, lastMsg = '';
  const bindHold = (id, name) => {
    const b = $(id);
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); hold[name] = true; });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((n) => b.addEventListener(n, () => { hold[name] = false; }));
    b.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); hold[name] = true; } });
    b.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') hold[name] = false; });
  };
  bindHold('btn-climb', 'climb'); bindHold('btn-dive', 'dive');
  $('btn-turn').addEventListener('click', () => { wantTurn = true; });
  $('btn-flare').addEventListener('click', () => { wantFlare = true; });
  cv.addEventListener('pointerdown', (e) => { setPtr(e); cv.setPointerCapture && cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => { if (ptrY !== null && (e.buttons || e.pointerType === 'touch')) setPtr(e); });
  ['pointerup', 'pointercancel'].forEach((n) => cv.addEventListener(n, () => { ptrY = null; }));
  function setPtr(e) { const r = cv.getBoundingClientRect(); ptrY = (e.clientY - r.top) / r.height * cv.height; }
  document.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'arrowup' || k === 'w') keys.up = false;
    if (k === 'arrowdown' || k === 's') keys.down = false;
  });

  const game = {
    key: 'cloudSeeder', shifts: SORTIES, restartKey: true,
    begin(i) {
      sim = createSortie(i, 4300 + i * 97 + Math.floor(Math.random() * 500));
      keys.up = keys.down = false; hold.climb = hold.dive = false; wantTurn = wantFlare = false; wantDir = 0; ptrY = null; lastMsg = '';
      $('sortie-info').textContent = SORTIES[i].brief;
    },
    key_down(e) {
      const k = e.key.toLowerCase();
      if (k === 'arrowup' || k === 'w') { keys.up = true; e.preventDefault(); }
      else if (k === 'arrowdown' || k === 's') { keys.down = true; e.preventDefault(); }
      else if (k === 'arrowleft' || k === 'a') { wantDir = -1; e.preventDefault(); }
      else if (k === 'arrowright' || k === 'd') { wantDir = 1; e.preventDefault(); }
      else if (k === 't') { wantTurn = true; e.preventDefault(); }
      else if (k === ' ' || k === 'enter') { if (!e.repeat) wantFlare = true; e.preventDefault(); }
    },
    update(dt) {
      const climb = (keys.up || hold.climb ? 1 : 0) - (keys.down || hold.dive ? 1 : 0);
      const usePtr = ptrY !== null && climb === 0;
      stepSortie(sim, dt, { climb, targetY: usePtr ? clamp(ptrY, 40, GY - 40) : null, turn: wantTurn, dir: wantDir, flare: wantFlare });
      wantTurn = false; wantFlare = false; wantDir = 0;
      if (sim.msg && sim.msg !== lastMsg) { Shell.say(sim.msg); lastMsg = sim.msg; }
      this.hudUpdate();
      if (sim.done && Shell.mode === 'play') {
        const r = sim.result;
        if (r.win) Shell.finish({ win: true, title: 'Reservoir relieved', stars: r.stars, score: r.score, note: sim.meter.toFixed(1) + ' mm collected, ' + sim.dryHit.toFixed(1) + ' mm fell on dry zones, ' + sim.flares + ' flares left.' });
        else Shell.finish({ win: false, title: r.why.indexOf('ground') >= 0 ? 'Aircraft lost' : 'Still dry', stars: 0, score: Math.round(sim.meter * 10), note: r.why });
      }
    },
    hudUpdate() {
      const s = sim, P = s.P;
      Shell.hud('time', Math.max(0, Math.ceil(P.dur - s.t)) + ' s');
      Shell.hud('rain', s.meter.toFixed(1) + ' / ' + P.target + ' mm', s.meter >= P.target * 0.75 ? 'good' : '');
      Shell.hud('flares', String(s.flares), s.flares <= 1 ? 'warn' : '');
      Shell.hud('alt', ((GY - s.y) / GY * 4).toFixed(1) + ' km', s.y > GY - 70 ? 'bad' : '');
      Shell.hud('lift', (s.lift * MS >= 0 ? '+' : '') + (s.lift * MS).toFixed(1) + ' m/s', s.lift < -10 ? 'bad' : s.lift > 10 ? 'good' : '');
      const c = s.inCloud;
      Shell.hud('cloud', c ? Math.round(c.L) + ' mm, ' + c.Ns + ' fl' : 'clear', c && s.y <= P.yf ? 'good' : '');
      Shell.hud('wind', Math.round(windAtY(P, s.y) * MS) + ' m/s');
    },
    draw() { drawScene(); }
  };

  function drawCloud(c, s) {
    const act = c.age < c.life ? 1 : Math.max(0.35, 1 - (c.age - c.life) / 10);
    const g = ctx, shade = clamp(c.L / L_MAX, 0, 1);
    const col = 'rgb(' + Math.round(236 - 90 * shade) + ',' + Math.round(244 - 80 * shade) + ',' + Math.round(252 - 60 * shade) + ')';
    g.globalAlpha = 0.9 * act; g.fillStyle = col;
    const cx = c.x, h = c.yb - c.yt;
    const r = Math.min(c.w * 0.5, h * 0.3);
    const blobs = [[-0.65 * c.w, 0.05, 0.9], [0, 0.0, 1.1], [0.65 * c.w, 0.05, 0.9], [-0.3 * c.w, 0.35, 1.0], [0.3 * c.w, 0.4, 0.95], [0, 0.65, 0.9], [0, 0.88, 0.6]];
    blobs.forEach((b) => { g.beginPath(); g.arc(cx + b[0], c.yb - b[1] * h - r * 0.7 * b[2], r * b[2], 0, 6.2832); g.fill(); });
    g.fillRect(cx - c.w * 0.85, c.yb - 8, c.w * 1.7, 9);
    g.globalAlpha = 1;
    // updraft hints
    g.strokeStyle = 'rgba(94,224,138,0.35)'; g.lineWidth = 2;
    for (let k = -1; k <= 1; k++) { const ax = cx + k * c.w * 0.35; g.beginPath(); g.moveTo(ax, c.yb + 28); g.lineTo(ax, c.yb + 6); g.lineTo(ax - 4, c.yb + 12); g.moveTo(ax, c.yb + 6); g.lineTo(ax + 4, c.yb + 12); g.stroke(); }
    // meters above the cloud
    const bw = 70, bx = cx - bw / 2, by = c.yt - 18;
    g.fillStyle = 'rgba(5,19,31,0.7)'; g.fillRect(bx - 2, by - 2, bw + 4, 10);
    g.fillStyle = '#7fd4ff'; g.fillRect(bx, by, bw * shade, 6);
    if (c.Ns > 0) { const tx = bx + bw * clamp(M_C * c.Ns / L_MAX, 0, 1); g.fillStyle = c.L / c.Ns >= M_C ? '#5ee08a' : '#ff8a6b'; g.fillRect(tx - 1, by - 3, 3, 12); }
    g.fillStyle = '#e6f2fb'; g.font = '600 10px system-ui, sans-serif'; g.textAlign = 'center';
    g.fillText(c.Ns ? c.Ns + ' flare' + (c.Ns > 1 ? 's' : '') + (c.L / c.Ns >= M_C ? ', raining' : ', too many') : 'unseeded', cx, by - 6);
    g.textAlign = 'left';
    // landing marker
    if (c.L > 10 && c.age < c.life + 4) {
      const lx = landingX(s, c), z = zoneOf(s.P, lx);
      g.fillStyle = z === 'basin' ? '#5ee08a' : z === 'slope' ? '#ffcf5a' : z === 'dry' ? '#ff8a6b' : '#9fb3c4';
      g.beginPath(); g.moveTo(lx, GY + 2); g.lineTo(lx - 7, GY + 14); g.lineTo(lx + 7, GY + 14); g.closePath(); g.fill();
    }
  }
  function drawScene() {
    const s = sim, P = s.P, g = ctx;
    const sky = g.createLinearGradient(0, 0, 0, GY);
    sky.addColorStop(0, '#0b2a47'); sky.addColorStop(1, '#3a6f9a');
    g.fillStyle = sky; g.fillRect(0, 0, cv.width, GY);
    // freezing line
    g.strokeStyle = 'rgba(180,230,255,0.55)'; g.setLineDash([8, 6]); g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, P.yf); g.lineTo(cv.width, P.yf); g.stroke(); g.setLineDash([]);
    g.fillStyle = 'rgba(200,235,255,0.8)'; g.font = '600 11px system-ui, sans-serif'; g.fillText('Freezing level: seed above this line', 10, P.yf - 6);
    // wind arrows at three heights
    [90, 270, 440].forEach((yy) => { const u = windAtY(P, yy); const L = clamp(Math.abs(u) * 1.2, 10, 70); const x = 880; g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - (u >= 0 ? L : -L) / 2, yy); g.lineTo(x + (u >= 0 ? L : -L) / 2, yy); g.stroke(); const hx = x + (u >= 0 ? L : -L) / 2; g.beginPath(); g.moveTo(hx, yy); g.lineTo(hx - (u >= 0 ? 8 : -8), yy - 5); g.lineTo(hx - (u >= 0 ? 8 : -8), yy + 5); g.closePath(); g.fillStyle = 'rgba(255,255,255,0.7)'; g.fill(); g.fillStyle = 'rgba(255,255,255,0.8)'; g.font = '10px system-ui, sans-serif'; g.fillText(Math.round(u * MS) + ' m/s', x - 20, yy - 8); });
    // ground
    g.fillStyle = '#3c5a36'; g.fillRect(0, GY, cv.width, cv.height - GY);
    g.fillStyle = 'rgba(255,207,90,0.25)'; g.fillRect(P.resX - P.resW / 2 - 70, GY, P.resW + 140, 6);
    P.dry.forEach((d) => { g.fillStyle = 'rgba(255,138,107,0.75)'; g.fillRect(d.x - d.w / 2, GY, d.w, 12); g.strokeStyle = 'rgba(80,20,10,0.6)'; g.lineWidth = 2; for (let k = -d.w / 2; k < d.w / 2; k += 12) { g.beginPath(); g.moveTo(d.x + k, GY + 12); g.lineTo(d.x + k + 10, GY); g.stroke(); } g.fillStyle = '#fff'; g.font = '600 11px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('Dry zone', d.x, GY + 28); g.textAlign = 'left'; });
    const fill = clamp(s.meter / P.target, 0, 1);
    g.fillStyle = '#1b3a52'; g.fillRect(P.resX - P.resW / 2, GY, P.resW, 22);
    g.fillStyle = '#7fd4ff'; g.fillRect(P.resX - P.resW / 2, GY + 22 - 22 * fill, P.resW, 22 * fill);
    g.strokeStyle = '#cfe8ff'; g.lineWidth = 2; g.strokeRect(P.resX - P.resW / 2, GY, P.resW, 22);
    g.fillStyle = '#fff'; g.font = '600 11px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('Reservoir', P.resX, GY + 38); g.textAlign = 'left';
    s.clouds.forEach((c) => drawCloud(c, s));
    // rain
    g.strokeStyle = 'rgba(160,215,255,0.9)'; g.lineWidth = 1.5;
    g.beginPath(); s.rain.forEach((p) => { const len = 4 + Math.min(10, p.m * 3); g.moveTo(p.x, p.y); g.lineTo(p.x - windAtY(P, p.y) * 0.05, p.y - len); }); g.stroke();
    // aircraft
    g.save(); g.translate(s.x, s.y); g.scale(s.dir, 1); g.rotate(clamp(-s.vy / 400, -0.3, 0.3));
    g.fillStyle = '#f4f1e8'; g.strokeStyle = '#0b1c2a'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(20, 0); g.lineTo(6, -5); g.lineTo(-16, -4); g.lineTo(-20, -12); g.lineTo(-14, -12); g.lineTo(-10, -4); g.lineTo(-18, 4); g.lineTo(6, 5); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#7fd4ff'; g.fillRect(6, -4, 7, 4);
    g.beginPath(); g.moveTo(-2, 3); g.lineTo(-10, 14); g.lineTo(2, 14); g.lineTo(8, 3); g.closePath(); g.fillStyle = '#d7dde3'; g.fill(); g.stroke();
    g.restore();
    if (ptrY !== null) { g.strokeStyle = 'rgba(255,255,255,0.5)'; g.setLineDash([4, 6]); g.beginPath(); g.moveTo(0, ptrY); g.lineTo(cv.width, ptrY); g.stroke(); g.setLineDash([]); }
    if (s.lift < -15) { g.fillStyle = 'rgba(255,138,107,0.9)'; g.font = '700 16px system-ui, sans-serif'; g.fillText('DOWNDRAFT', s.x - 44, s.y - 24); }
    if (s.y > GY - 90) { g.fillStyle = 'rgba(255,138,107,0.9)'; g.font = '700 16px system-ui, sans-serif'; g.fillText('TERRAIN: PULL UP', s.x - 56, s.y - 24); }
  }

  Shell.init(game);

})();
