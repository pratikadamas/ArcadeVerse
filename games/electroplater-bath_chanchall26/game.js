/* Electroplater Bath: Current-Density Craft. Vanilla JS, canvas, no external assets. */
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
  const GW = 64, GH = 36, CELL = 14, OX = 32, OY = 18;
  const T_FLUID = 0, T_ANODE = 1, T_CATH = 2, T_INS = 3;
  const K_FARADAY = 0.1;   // um per (A/dm2 * min)
  const rect = (x0, y0, x1, y1) => (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  const or = (...f) => (x, y) => f.some((g) => g(x, y));
  const minus = (a, b) => (x, y) => a(x, y) && !b(x, y);
  // part builders: width, height, solid(x, y)
  const PARTS = [
    { name: 'Flat Plate', w: 3, h: 18, f: rect(0, 0, 2, 17) },
    { name: 'Slotted Plate', w: 12, h: 16, f: minus(rect(0, 0, 11, 15), rect(4, 6, 8, 15)) },
    { name: 'L Bracket', w: 14, h: 16, f: or(rect(0, 0, 3, 15), rect(0, 12, 13, 15)) },
    { name: 'Cup', w: 14, h: 14, f: minus(rect(0, 0, 13, 13), rect(3, 0, 10, 10)) },
    { name: 'Twin Fin', w: 12, h: 14, f: or(rect(0, 10, 11, 13), rect(0, 0, 1, 13), rect(10, 0, 11, 13)) },
    { name: 'Heat Sink', w: 20, h: 14, f: or(rect(0, 10, 19, 13), rect(0, 0, 1, 13), rect(6, 0, 7, 13), rect(12, 0, 13, 13), rect(18, 0, 19, 13)) },
    { name: 'Blind Hole Block', w: 14, h: 14, f: minus(rect(0, 0, 13, 13), rect(4, 5, 13, 8)) },
    { name: 'Gear Blank', w: 14, h: 14, f: minus(rect(0, 0, 13, 13), or(rect(0, 2, 1, 3), rect(0, 6, 1, 7), rect(0, 10, 1, 11), rect(12, 2, 13, 3), rect(12, 6, 13, 7), rect(12, 10, 13, 11))) },
    { name: 'Deep Cup', w: 12, h: 20, f: minus(rect(0, 0, 11, 19), rect(3, 0, 8, 15)) },
    { name: 'Zigzag Spring', w: 12, h: 14, f: or(rect(0, 0, 11, 1), rect(10, 0, 11, 7), rect(0, 6, 11, 7), rect(0, 6, 1, 13), rect(0, 12, 11, 13)) },
    { name: 'Connector Block', w: 16, h: 14, f: minus(rect(0, 0, 15, 13), or(rect(2, 0, 5, 9), rect(10, 0, 13, 9))) },
    { name: 'Hub Cross', w: 16, h: 16, f: or(rect(6, 0, 9, 15), rect(0, 6, 15, 9)) },
    { name: 'Double Cup', w: 18, h: 14, f: minus(rect(0, 0, 17, 13), or(rect(2, 0, 6, 10), rect(11, 0, 15, 10))) }
  ];
  // name, note, bath, burn limit A/dm2, minutes, min um, max um, anodes, anode length, shields, thieves, pass %
  const LEVELS = [
    ['Flat Plate', 'A plain plate. Edges draw more than the middle.', 'Copper', 12, 20, 5, 25, 2, 12, 0, 0, 85],
    ['Slotted Plate', 'A narrow slot starves.', 'Copper', 12, 20, 5, 25, 2, 12, 0, 0, 48],
    ['L Bracket', 'An inside corner and an outer edge.', 'Copper', 12, 20, 5, 25, 3, 10, 0, 0, 85],
    ['Cup', 'The inside of a cup is shielded. Put an anode in.', 'Copper', 12, 20, 5, 25, 3, 9, 0, 0, 90],
    ['Twin Fin', 'Two tall fins and a deep gap.', 'Copper', 12, 20, 5, 24, 3, 10, 0, 0, 78],
    ['Heat Sink', 'Four fins with narrow gaps.', 'Copper', 12, 20, 5, 24, 3, 10, 0, 0, 45],
    ['Blind Hole Block', 'A blind hole. Use a shield on the corners.', 'Nickel', 10, 20, 4, 22, 3, 10, 1, 0, 65],
    ['Gear Blank', 'Many outside corners; try a thief.', 'Nickel', 10, 20, 4, 22, 3, 10, 0, 1, 55],
    ['Deep Cup', 'Narrow and deep.', 'Nickel', 10, 20, 4, 22, 3, 12, 1, 0, 78],
    ['Zigzag Spring', 'Long thin strip. Rotate an anode to fit a gap.', 'Nickel', 10, 20, 4, 20, 3, 8, 1, 1, 45],
    ['Connector Block', 'Two narrow pockets.', 'Nickel', 9.5, 20, 4, 20, 4, 9, 1, 1, 50],
    ['Hub Cross', 'Four inside corners and four tips.', 'Nickel', 9.5, 20, 4, 20, 4, 10, 2, 1, 58],
    ['Double Cup', 'Two cavities.', 'Nickel', 9, 20, 4, 20, 4, 9, 2, 2, 52]
  ].map((a, i) => ({ name: a[0], note: a[1], bath: a[2], jb: a[3], min: a[4], tmin: a[5], tmax: a[6], anodes: a[7], alen: a[8], shields: a[9], thieves: a[10], pass: a[11], part: PARTS[i] }));
  LEVELS.forEach((L) => { L.brief = L.note + ' ' + L.bath + ' bath, burn limit ' + L.jb + ' A/dm2, ' + L.min + ' min, spec ' + L.tmin + ' to ' + L.tmax + ' um, ' + L.anodes + ' anodes' + (L.shields ? ', ' + L.shields + ' shield' + (L.shields > 1 ? 's' : '') : '') + (L.thieves ? ', ' + L.thieves + ' thief' + (L.thieves > 1 ? 'ves' : '') : '') + '. Pass mark ' + L.pass + '% in spec.'; });

  function createBath(i) {
    const L = LEVELS[i], P = L.part;
    const gx0 = Math.floor((GW - P.w) / 2), gy0 = 6;
    const b = { i, L, gx0, gy0, type: new Uint8Array(GW * GH), phi: new Float32Array(GW * GH), part: new Uint8Array(GW * GH), items: [], sel: 0, result: null };
    // part and rack
    for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) if (P.f(x, y)) b.part[(gy0 + y) * GW + gx0 + x] = 1;
    let hx = gx0; for (let x = 0; x < P.w; x++) if (P.f(x, 0)) { hx = gx0 + x; break; }
    b.hanger = hx;
    // default items
    const L0 = L.alen;
    const slots = [[5, 12], [GW - 8, 12], [gx0 - 8, GH - 4 - L0], [gx0 + P.w + 6, GH - 4 - L0]];
    for (let k = 0; k < L.anodes; k++) b.items.push({ kind: 'anode', x: slots[k % 4][0] + (k > 3 ? 4 : 0), y: Math.min(slots[k % 4][1], GH - 2 - L0), w: 2, h: L0 });
    for (let k = 0; k < L.shields; k++) b.items.push({ kind: 'shield', x: 14 + k * 3, y: 20, w: 2, h: 7 });
    for (let k = 0; k < L.thieves; k++) b.items.push({ kind: 'thief', x: GW - 14 - k * 3, y: 20, w: 1, h: 8 });
    // make sure defaults are legal: nudge down/right until valid
    b.items.forEach((it, n) => { let g = 0; while (!placeOk(b, it, it.x, it.y, n) && g++ < 400) { it.x = (it.x + 3) % (GW - 3); it.y = 4 + ((it.y + 2) % (GH - it.h - 6)); } });
    rebuild(b); solve(b, 400);
    return b;
  }
  function placeOk(b, it, nx, ny, skip) {
    if (nx < 1 || ny < 1 || nx + it.w > GW - 1 || ny + it.h > GH - 1) return false;
    if (ny < 4) return false;
    for (let y = ny - 1; y < ny + it.h + 1; y++) for (let x = nx - 1; x < nx + it.w + 1; x++) {
      if (x < 0 || y < 0 || x >= GW || y >= GH) continue;
      if (b.part[y * GW + x]) return false;
    }
    for (let n = 0; n < b.items.length; n++) {
      if (n === skip) continue;
      const o = b.items[n];
      if (nx < o.x + o.w + 1 && nx + it.w + 1 > o.x && ny < o.y + o.h + 1 && ny + it.h + 1 > o.y) return false;
    }
    return true;
  }
  function rebuild(b) {
    b.type.fill(T_FLUID);
    // rack bar and hanger
    for (let x = 24; x <= 40; x++) b.type[1 * GW + x] = T_CATH;
    for (let y = 1; y < b.gy0; y++) b.type[y * GW + b.hanger] = T_CATH;
    for (let k = 0; k < GW * GH; k++) if (b.part[k]) b.type[k] = T_CATH;
    b.items.forEach((it) => {
      const t = it.kind === 'anode' ? T_ANODE : it.kind === 'shield' ? T_INS : T_CATH;
      for (let y = it.y; y < it.y + it.h; y++) for (let x = it.x; x < it.x + it.w; x++) b.type[y * GW + x] = t;
    });
    for (let k = 0; k < GW * GH; k++) { if (b.type[k] === T_ANODE) b.phi[k] = 1; else if (b.type[k] !== T_FLUID) b.phi[k] = 0; }
  }
  function solve(b, iters) {
    const ph = b.phi, ty = b.type, w = 1.88;
    for (let it = 0; it < iters; it++) {
      for (let y = 0; y < GH; y++) {
        for (let x = 0; x < GW; x++) {
          const k = y * GW + x;
          if (ty[k] !== T_FLUID) continue;
          let s = 0, n = 0;
          if (x > 0 && ty[k - 1] !== T_INS) { s += ph[k - 1]; n++; }
          if (x < GW - 1 && ty[k + 1] !== T_INS) { s += ph[k + 1]; n++; }
          if (y > 0 && ty[k - GW] !== T_INS) { s += ph[k - GW]; n++; }
          if (y < GH - 1 && ty[k + GW] !== T_INS) { s += ph[k + GW]; n++; }
          if (n) ph[k] += w * (s / n - ph[k]);
        }
      }
    }
  }
  function analyze(b, I) {
    const L = b.L, ty = b.type, ph = b.phi;
    const surf = [], idx = new Int32Array(GW * GH).fill(-1);
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      const k = y * GW + x;
      if (!b.part[k]) continue;
      let J = 0, open = 0;
      [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach((d) => {
        const nx = x + d[0], ny = y + d[1];
        if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) return;
        const kk = ny * GW + nx;
        if (ty[kk] === T_FLUID || ty[kk] === T_ANODE) { J += ph[kk]; open++; }
      });
      if (open) { idx[k] = surf.length; surf.push({ x, y, J, Js: J }); }
    }
    surf.forEach((c) => {
      let s = c.J, n = 1;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const q = idx[(c.y + dy) * GW + c.x + dx]; if (q >= 0) { s += surf[q].J; n++; } }
      c.Js = 0.5 * c.J + 0.5 * s / n;
    });
    let mean = 0; surf.forEach((c) => { mean += c.Js; }); mean = surf.length ? mean / surf.length : 1;
    let jmax = 0, jmin = 1e9, ok = 0, burn = 0, under = 0, over = 0, tsum = 0, tmx = 0, tmn = 1e9;
    surf.forEach((c) => {
      c.j = mean > 0 ? I * c.Js / mean : 0;
      c.t = c.j * L.min * K_FARADAY;
      c.cls = c.j > L.jb ? 'burn' : c.t < L.tmin ? 'under' : c.t > L.tmax ? 'over' : 'ok';
      if (c.cls === 'ok') ok++; else if (c.cls === 'burn') burn++; else if (c.cls === 'under') under++; else over++;
      jmax = Math.max(jmax, c.j); jmin = Math.min(jmin, c.j); tsum += c.t; tmx = Math.max(tmx, c.t); tmn = Math.min(tmn, c.t);
    });
    const n = Math.max(1, surf.length);
    return { surf, pct: 100 * ok / n, ok, burn, under, over, ratio: jmin > 0 ? jmax / jmin : 99, avgT: tsum / n, tmax: tmx, tmin: tmn === 1e9 ? 0 : tmn, n };
  }
  function bestCurrent(b) {
    let best = null;
    for (let I = 1; I <= 14.01; I += 0.25) { const a = analyze(b, I); if (!best || a.pct > best.a.pct || (a.pct === best.a.pct && a.burn < best.a.burn)) best = { I, a }; }
    return best;
  }
  function rotateItem(b, n) {
    const it = b.items[n];
    if (!it) return false;
    const w = it.w, h = it.h;
    it.w = h; it.h = w;
    if (!placeOk(b, it, it.x, it.y, n)) { it.w = w; it.h = h; return false; }
    rebuild(b); solve(b, 140);
    return true;
  }
  function moveItem(b, n, nx, ny) {
    const it = b.items[n];
    if (!it || !placeOk(b, it, nx, ny, n)) return false;
    it.x = nx; it.y = ny; rebuild(b); solve(b, 140);
    return true;
  }
  window.ElectroplaterSim = { LEVELS, createBath, placeOk, moveItem, rotateItem, solve, analyze, bestCurrent, rebuild, current: () => bath, GW, GH };

  /* ---------- presentation ---------- */
  const cv = $('cv');
  const ctx = cv.getContext('2d');
  const curRange = $('cur-range');
  let bath = createBath(0);
  const saved = {};
  let drag = null, plating = null, lastAn = null, dirty = true;

  function curI() { return parseFloat(curRange.value); }
  function setCur(v) { curRange.value = String(clamp(Math.round(v * 10) / 10, 1, 14)); $('cur-out').textContent = curI().toFixed(1) + ' A/dm2'; dirty = true; }
  curRange.addEventListener('input', () => { setCur(curI()); });
  function itemName(it) { return it.kind === 'anode' ? 'Anode' : it.kind === 'shield' ? 'Shield' : 'Thief'; }
  function refreshItem() {
    const it = bath.items[bath.sel];
    $('item-info').textContent = it ? 'Selected: ' + itemName(it) + ' ' + (bath.sel + 1) + ' of ' + bath.items.length + ' at column ' + it.x + ', row ' + it.y + '. Tab picks the next item.' : '';
  }
  function selectItem(n) { bath.sel = (n + bath.items.length) % bath.items.length; refreshItem(); }
  function nudge(dx, dy) { const it = bath.items[bath.sel]; if (it && !plating && moveItem(bath, bath.sel, it.x + dx, it.y + dy)) { dirty = true; refreshItem(); } }
  $('btn-prev-item').addEventListener('click', () => selectItem(bath.sel - 1));
  $('btn-next-item').addEventListener('click', () => selectItem(bath.sel + 1));
  $('btn-plate').addEventListener('click', doPlate);
  $('btn-rotate').addEventListener('click', doRotate);
  $('btn-reset-layout').addEventListener('click', resetLayout);
  function doRotate() { if (Shell.mode !== 'play' || plating) return; if (rotateItem(bath, bath.sel)) { dirty = true; refreshItem(); } else Shell.say('No room to rotate there.'); }
  function resetLayout() { if (Shell.mode !== 'play' || plating) return; const i = bath.i; delete saved[i]; bath = createBath(i); dirty = true; refreshItem(); Shell.say('Layout reset.'); }
  function doPlate() {
    if (Shell.mode !== 'play' || plating) return;
    const a = analyze(bath, curI());
    plating = { t: 0, a };
    Shell.say('Plating...');
  }
  function cellAt(ev) {
    const r = cv.getBoundingClientRect();
    return { x: Math.floor(((ev.clientX - r.left) / r.width * cv.width - OX) / CELL), y: Math.floor(((ev.clientY - r.top) / r.height * cv.height - OY) / CELL) };
  }
  cv.addEventListener('pointerdown', (e) => {
    if (Shell.mode !== 'play' || plating) return;
    const c = cellAt(e);
    const hit = bath.items.findIndex((it) => c.x >= it.x - 1 && c.x <= it.x + it.w && c.y >= it.y && c.y < it.y + it.h);
    if (hit >= 0) { selectItem(hit); drag = { n: hit, dx: c.x - bath.items[hit].x, dy: c.y - bath.items[hit].y }; cv.setPointerCapture && cv.setPointerCapture(e.pointerId); }
    else { const it = bath.items[bath.sel]; if (it && moveItem(bath, bath.sel, c.x - Math.floor(it.w / 2), c.y - Math.floor(it.h / 2))) { dirty = true; refreshItem(); } }
  });
  cv.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const c = cellAt(e);
    if (moveItem(bath, drag.n, c.x - drag.dx, c.y - drag.dy)) { dirty = true; refreshItem(); }
  });
  ['pointerup', 'pointercancel'].forEach((n) => cv.addEventListener(n, () => { drag = null; }));

  const game = {
    key: 'electroplater', shifts: LEVELS, restartKey: false,
    begin(i) {
      if (saved[i]) bath = saved[i]; else bath = createBath(i);
      saved[i] = bath; plating = null; drag = null; dirty = true;
      setCur(6);
      refreshItem();
    },
    key_down(e) {
      const k = e.key.toLowerCase(), st = e.shiftKey ? 3 : 1;
      if (k === 'tab') { selectItem(bath.sel + (e.shiftKey ? -1 : 1)); e.preventDefault(); }
      else if (k === 'q') { selectItem(bath.sel - 1); e.preventDefault(); }
      else if (k === 'e') { selectItem(bath.sel + 1); e.preventDefault(); }
      else if (k === 'arrowleft' || k === 'a') { nudge(-st, 0); e.preventDefault(); }
      else if (k === 'arrowright' || k === 'd') { nudge(st, 0); e.preventDefault(); }
      else if (k === 'arrowup' || k === 'w') { nudge(0, -st); e.preventDefault(); }
      else if (k === 'arrowdown' || k === 's') { nudge(0, st); e.preventDefault(); }
      else if (k === '+' || k === '=') { setCur(curI() + 0.5); e.preventDefault(); }
      else if (k === '-' || k === '_') { setCur(curI() - 0.5); e.preventDefault(); }
      else if (k === 'enter') { doPlate(); e.preventDefault(); }
      else if (k === 'z') { resetLayout(); e.preventDefault(); }
      else if (k === 'r') { doRotate(); e.preventDefault(); }
    },
    update(dt) {
      if (dirty) { lastAn = analyze(bath, curI()); dirty = false; this.hudUpdate(); }
      if (plating) {
        plating.t += dt;
        if (plating.t >= (Shell.reduce ? 0.3 : 2.4)) {
          const a = plating.a; plating = null;
          const score = Math.max(0, Math.round(a.pct * 10 - a.burn * 20));
          const L = bath.L;
          const win = a.pct >= L.pass;
          let stars = 0;
          if (win) { stars = 1; if (a.pct >= L.pass + 6) stars = 2; if (a.pct >= 97 && a.burn === 0) stars = 3; }
          const note = a.pct.toFixed(0) + '% of ' + a.n + ' surface cells in spec (pass mark ' + L.pass + '%). Burnt ' + a.burn + ', too thin ' + a.under + ', too thick ' + a.over + '. Thickness ' + a.tmin.toFixed(1) + ' to ' + a.tmax.toFixed(1) + ' um.';
          Shell.finish({ win, title: win ? 'Part plated' : 'Rejected', stars, score, note: win ? note : note + ' Move the anodes so recesses and edges see similar current.' });
        }
      }
    },
    hudUpdate() {
      const a = lastAn, L = bath.L;
      Shell.hud('part', L.part.name);
      Shell.hud('spec', a.pct.toFixed(0) + '%', a.pct >= L.pass ? 'good' : a.pct >= L.pass - 15 ? 'warn' : 'bad');
      Shell.hud('burn', String(a.burn), a.burn ? 'bad' : 'good');
      Shell.hud('under', String(a.under), a.under ? 'warn' : 'good');
      Shell.hud('ratio', (a.ratio > 99 ? '>99' : a.ratio.toFixed(1)) + ' x', a.ratio < 2 ? 'good' : a.ratio < 3 ? 'warn' : 'bad');
      Shell.hud('thick', a.tmin.toFixed(0) + '-' + a.tmax.toFixed(0) + ' um');
      Shell.hud('cur', curI().toFixed(1) + ' A/dm2');
    },
    draw() { drawScene(); }
  };

  const CLS = { ok: '#5ee08a', under: '#4aa3ff', over: '#f2c14e', burn: '#ff5a4d' };
  function drawScene() {
    const b = bath, g = ctx;
    g.clearRect(0, 0, cv.width, cv.height);
    g.fillStyle = '#0a1115'; g.fillRect(0, 0, cv.width, cv.height);
    // field (potential) as banded cells
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      const k = y * GW + x, t = b.type[k], px = OX + x * CELL, py = OY + y * CELL;
      if (t === T_FLUID) {
        const v = b.phi[k], band = Math.round(v * 10) / 10;
        g.fillStyle = 'rgb(' + Math.round(14 + 70 * band) + ',' + Math.round(46 + 70 * band) + ',' + Math.round(62 + 30 * band) + ')';
        g.fillRect(px, py, CELL, CELL);
        if (Math.abs(v - band) < 0.012 && v > 0.04 && v < 0.96) { g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(px + 4, py + 4, 5, 5); }
      }
    }
    g.strokeStyle = '#2b4651'; g.lineWidth = 2; g.strokeRect(OX, OY, GW * CELL, GH * CELL);
    // solids
    const col = (k) => { const t = b.type[k]; return t === T_ANODE ? '#ff8a3d' : t === T_INS ? '#5a6470' : null; };
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      const k = y * GW + x, t = b.type[k];
      if (t === T_FLUID) continue;
      const px = OX + x * CELL, py = OY + y * CELL;
      if (b.part[k]) continue;
      g.fillStyle = t === T_CATH ? (y <= b.gy0 - 1 ? '#aab3bc' : '#4aa3ff') : col(k);
      g.fillRect(px, py, CELL, CELL);
    }
    // part with classification or coating
    const a = plating ? plating.a : lastAn;
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      if (!b.part[y * GW + x]) continue;
      g.fillStyle = '#8a96a3'; g.fillRect(OX + x * CELL, OY + y * CELL, CELL, CELL);
    }
    if (a) a.surf.forEach((c) => {
      const px = OX + c.x * CELL, py = OY + c.y * CELL;
      if (plating) {
        const f = clamp(plating.t / 2.4, 0, 1);
        const th = clamp(c.t * f / 20, 0, 1);
        g.fillStyle = c.cls === 'burn' && f > 0.25 ? '#2a1a14' : 'rgb(' + Math.round(150 + 70 * th) + ',' + Math.round(86 + 30 * th) + ',' + Math.round(50) + ')';
        g.fillRect(px, py, CELL, CELL);
      } else { g.fillStyle = CLS[c.cls]; g.globalAlpha = 0.9; g.fillRect(px + 1, py + 1, CELL - 2, CELL - 2); g.globalAlpha = 1; }
    });
    // item selection
    const it = b.items[b.sel];
    if (it && !plating) { g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.strokeRect(OX + it.x * CELL - 2, OY + it.y * CELL - 2, it.w * CELL + 4, it.h * CELL + 4); }
    g.fillStyle = '#9fc2cc'; g.font = '600 11px system-ui, sans-serif';
    g.fillText('Lines of equal potential shown as dots. Part colour = spec at ' + curI().toFixed(1) + ' A/dm2', OX + 6, OY + GH * CELL - 6);
    if (plating) { g.fillStyle = '#ffffff'; g.font = '700 16px system-ui, sans-serif'; g.fillText('Plating ' + Math.round(clamp(plating.t / 2.4, 0, 1) * b.L.min) + ' / ' + b.L.min + ' min', OX + 10, OY + 22); }
  }

  setCur(6);
  Shell.init(game);

})();
