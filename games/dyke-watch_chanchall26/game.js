/* Dyke Watch: Storm-Surge Patrol. Vanilla JS, canvas, no external assets. */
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
  const N = 16, SEG_W = 56, X0 = 32;
  const LP = 8;               // seepage path length through the dyke, m
  const IC = 0.25;            // critical gradient times permeability
  const BAG_COURSE = 0.35;    // m per ring course
  const BAGS_PER_COURSE = 6;
  const RING_CAP = 2.8;       // m
  const RAISE_PER_BAG = 0.0625, RAISE_CAP = 1.0;
  const WALK = 110;
  // name, note, peak sea level, base level, weak sections, crews, bags, truck bags per 14 s, watch seconds, wave height, permeability of weak sections
  const WATCHES = [
    ['Light Gale', 'A short, low surge. Learn the tools.', 3.35, 1.6, 2, 3, 130, 30, 55, 0.25, 0.85],
    ['Spring Surge', 'Higher tide, two leaky sections.', 3.5, 1.6, 2, 3, 130, 30, 60, 0.3, 0.9],
    ['Soft Clay', 'Seepage is slow but the crest is low.', 3.55, 1.7, 3, 3, 130, 28, 60, 0.4, 0.8],
    ['Sandy Foundation', 'Sand under the dyke: boils appear fast.', 3.6, 1.7, 3, 3, 140, 28, 65, 0.3, 1.0],
    ['Overtopping Waves', 'Big waves ride the surge.', 3.55, 1.7, 3, 3, 140, 28, 65, 0.6, 0.85],
    ['Double Surge', 'The tide peaks, dips, and peaks again.', 3.65, 1.7, 4, 3, 150, 28, 75, 0.4, 0.95],
    ['Night Watch', 'More weak sections to cover.', 3.7, 1.8, 4, 3, 150, 28, 70, 0.4, 0.9],
    ['Boil Cluster', 'Leaky sections side by side.', 3.7, 1.8, 4, 3, 160, 28, 75, 0.35, 0.9],
    ['Long Fetch', 'Long waves, higher crest demand.', 3.75, 1.8, 4, 3, 170, 28, 75, 0.55, 0.9],
    ['Storm Tide', 'Rising fast. Prioritise.', 3.8, 1.8, 4, 4, 180, 28, 75, 0.45, 0.88],
    ['Gale Warning', 'Four weak spots, four crews, a high peak.', 3.85, 1.9, 4, 4, 190, 30, 80, 0.45, 0.88],
    ['Great Gale', 'The worst night of the year.', 3.95, 1.9, 4, 4, 200, 30, 85, 0.5, 0.9]
  ].map((a) => ({ name: a[0], note: a[1], peak: a[2], base: a[3], weak: a[4], crews: a[5], bags: a[6], truck: a[7], dur: a[8], wave: a[9], perm: a[10] }));
  WATCHES.forEach((p, i) => { p.double = i === 5; p.brief = p.note + ' Peak sea level ' + p.peak.toFixed(2) + ' m, up to ' + p.wave.toFixed(2) + ' m waves, ' + p.weak + ' weak sections, ' + p.crews + ' crews, ' + p.bags + ' sandbags to start, ' + p.dur + ' s.'; });
  function segX(k) { return X0 + (k + 0.5) * SEG_W; }
  function createWatch(i, seed) {
    const P = WATCHES[i], rng = mulberry(seed || 6100 + i * 71);
    const segs = [];
    for (let k = 0; k < N; k++) segs.push({ crest: 4.5 + rng() * 0.2, perm: 0.25 + rng() * 0.3, p: 0, ringBags: 0, ringW: 0, raise: 0, ero: 0, breached: false, weak: false });
    const idx = []; while (idx.length < P.weak) { const k = Math.floor(rng() * N); if (idx.indexOf(k) < 0) idx.push(k); }
    idx.forEach((k) => { segs[k].weak = true; segs[k].perm = P.perm - rng() * 0.1; if (rng() < 0.5) segs[k].crest = 3.85 + rng() * 0.25; });
    const crews = [];
    for (let c = 0; c < P.crews; c++) crews.push({ x: X0 + 30 + c * 22, state: 'idle', seg: -1, job: '', st: 100 });
    return { i, P, rng, segs, crews, t: 0, sea: P.base, wave: 0, bags: P.bags, truckT: 0, flood: 0, breaches: 0, sel: 0, msg: '', done: false, result: null, usedBags: 0 };
  }
  function seaAt(P, t) {
    const T = P.dur;
    const b = (c, w) => Math.exp(-Math.pow((t / T - c) / w, 2));
    const surge = P.double ? 0.8 * b(0.32, 0.12) + 1.0 * b(0.72, 0.12) : b(0.58, 0.22);
    return P.base + (P.peak - P.base) * clamp(surge, 0, 1);
  }
  function crestEff(sg) { return sg.crest + sg.raise; }
  function ringCrest(sg) { return Math.min(RING_CAP, sg.ringBags / BAGS_PER_COURSE * BAG_COURSE); }
  function riskOf(s, sg) {
    const lead = 0.35;
    const head = Math.max(0, s.sea - sg.ringW);
    const pipeRate = head / LP * sg.perm - IC;
    const free = crestEff(sg) - (s.sea + s.P.wave);
    return Math.max(sg.p, pipeRate > 0 ? 0.3 + pipeRate : 0, free < lead ? 0.4 + (lead - free) * 0.5 : 0);
  }
  function ringTarget(s, sg) { return clamp(s.P.peak - 0.8 * IC * LP / sg.perm, 0.35, RING_CAP); }
  function jobNeeded(s, k) {
    const sg = s.segs[k];
    const peak = s.P.peak;
    if (sg.breached) return '';
    const wouldPipe = peak / LP * sg.perm > IC;
    if ((sg.p > 0.04 || wouldPipe) && ringCrest(sg) < ringTarget(s, sg)) return 'ring';
    if (crestEff(sg) < peak + s.P.wave + 0.2 && sg.raise < RAISE_CAP) return 'raise';
    return '';
  }
  function dispatch(s, k, job) {
    if (s.done) return false;
    const sg = s.segs[k];
    if (sg.breached) { s.msg = 'Section ' + (k + 1) + ' has already breached.'; return false; }
    const j = job || jobNeeded(s, k) || (sg.p > 0.04 ? 'ring' : 'raise');
    let best = null, bd = 1e9;
    s.crews.forEach((c) => { if ((c.state === 'idle') && c.st >= 25) { const d = Math.abs(c.x - segX(k)); if (d < bd) { bd = d; best = c; } } });
    if (!best) { s.msg = 'No rested crew is free.'; return false; }
    best.state = 'walk'; best.seg = k; best.job = j;
    s.msg = 'Crew sent to section ' + (k + 1) + ' to ' + (j === 'ring' ? 'ring the boil' : 'raise the crest') + '.';
    return true;
  }
  function stepWatch(s, dt) {
    if (s.done) return;
    const P = s.P;
    s.t += dt;
    s.sea = seaAt(P, s.t);
    s.waveAmp = P.wave;
    s.truckT += dt;
    if (s.truckT >= 14) { s.truckT = 0; s.bags += P.truck; s.msg = 'A truck delivered ' + P.truck + ' sandbags.'; }
    // crews
    s.crews.forEach((c) => {
      if (c.state === 'rest') { c.st = Math.min(100, c.st + 12 * dt); if (c.st >= 60) c.state = 'idle'; return; }
      if (c.state === 'idle') { c.st = Math.min(100, c.st + 2 * dt); return; }
      const tx = segX(c.seg), sg = s.segs[c.seg];
      if (c.state === 'walk') {
        const d = tx - c.x; const mv = Math.sign(d) * Math.min(Math.abs(d), WALK * dt);
        c.x += mv; c.st = Math.max(0, c.st - 1.2 * dt);
        if (Math.abs(tx - c.x) < 1) c.state = 'work';
      } else if (c.state === 'work') {
        const done = sg.breached || (c.job === 'ring' ? ringCrest(sg) >= ringTarget(s, sg) : (sg.raise >= RAISE_CAP || crestEff(sg) >= s.sea + P.wave + 0.45));
        if (done || s.bags < 1) { c.state = 'idle'; if (s.bags < 1 && !done) s.msg = 'Out of sandbags. Wait for the truck.'; return; }
        const rate = 1.8 * (0.4 + 0.6 * c.st / 100);
        const nb = Math.min(s.bags, rate * dt);
        s.bags -= nb; s.usedBags += nb; c.st = Math.max(0, c.st - 3.5 * dt);
        if (c.job === 'ring') sg.ringBags += nb; else sg.raise = Math.min(RAISE_CAP, sg.raise + nb * RAISE_PER_BAG);
        if (c.st < 10) { c.state = 'rest'; s.msg = 'A crew is exhausted and resting.'; }
      }
    });
    // seepage and overtopping
    let flooded = 0;
    s.segs.forEach((sg, k) => {
      if (sg.breached) { s.flood += 3.2 * dt; return; }
      const rc = ringCrest(sg);
      const target = Math.min(rc, s.sea - 0.05);
      const boiling = sg.p > 0.05;
      const fill = boiling ? 0.3 : 0.12;
      if (sg.ringW < target) sg.ringW = Math.min(target, sg.ringW + fill * dt);
      else sg.ringW = Math.max(target, sg.ringW - 0.2 * dt);
      sg.ringW = Math.max(0, sg.ringW);
      const head = Math.max(0, s.sea - sg.ringW);
      const d = head / LP * sg.perm - IC;
      if (d > 0) sg.p = Math.min(1, sg.p + 0.5 * d * dt); else sg.p = Math.max(0, sg.p - 0.02 * dt);
      const wv = P.wave * (0.5 + 0.5 * Math.abs(Math.sin(2.1 * s.t + 0.37 * k)));
      const ex = s.sea + wv - crestEff(sg);
      if (ex > 0) { s.flood += 9 * Math.pow(ex, 1.5) * dt; sg.ero += 0.45 * ex * dt; }
      if (sg.p >= 1 || sg.ero >= 1) { sg.breached = true; s.breaches++; s.msg = 'BREACH at section ' + (k + 1) + '. The polder is flooding.'; }
    });
    s.flood = Math.min(100, s.flood);
    if (s.flood >= 100) { s.done = true; s.result = { win: false, why: 'The polder flooded.' }; return; }
    if (s.t >= P.dur) {
      s.done = true;
      let stars = 1; if (s.breaches === 0) stars = 2; if (s.breaches === 0 && s.flood < 10) stars = 3;
      s.result = { win: true, stars, score: Math.round(200 + 3 * (100 - s.flood) + s.bags) };
    }
  }
  window.DykeWatchSim = { current: () => sim, WATCHES, createWatch, stepWatch, dispatch, jobNeeded, riskOf, seaAt, segX, ringCrest, crestEff, N };

  /* ---------- presentation ---------- */
  const cv = $('cv');
  const ctx = cv.getContext('2d');
  let sim = createWatch(0);
  let lastMsg = '';
  const CH_Y0 = 170, CH_PX = 30;   // chart: y of 0 m and pixels per metre
  const yOf = (m) => CH_Y0 - m * CH_PX;
  function select(k) { sim.sel = clamp(k, 0, N - 1); refreshSel(); }
  function refreshSel() {
    const s = sim, sg = s.segs[s.sel];
    $('sel-out').textContent = String(s.sel + 1);
    const need = jobNeeded(s, s.sel);
    $('sel-info').textContent = sg.breached ? 'Breached.' : 'Crest ' + crestEff(sg).toFixed(2) + ' m, erosion progress ' + Math.round(sg.p * 100) + '%, ring ' + ringCrest(sg).toFixed(2) + ' m, water in ring ' + sg.ringW.toFixed(2) + ' m' + (need ? '. Needs: ' + (need === 'ring' ? 'ring-dike' : 'crest raise') + '.' : '. Looks safe for now.');
  }
  $('btn-prev').addEventListener('click', () => select(sim.sel - 1));
  $('btn-next-seg').addEventListener('click', () => select(sim.sel + 1));
  $('btn-send').addEventListener('click', () => { if (Shell.mode === 'play') dispatch(sim, sim.sel, ''); });
  $('btn-ring').addEventListener('click', () => { if (Shell.mode === 'play') dispatch(sim, sim.sel, 'ring'); });
  $('btn-raise').addEventListener('click', () => { if (Shell.mode === 'play') dispatch(sim, sim.sel, 'raise'); });
  cv.addEventListener('pointerdown', (e) => {
    if (Shell.mode !== 'play') return;
    const r = cv.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width * cv.width;
    const k = Math.floor((x - X0) / SEG_W);
    if (k >= 0 && k < N) { select(k); dispatch(sim, k, ''); }
  });

  const game = {
    key: 'dykeWatch', shifts: WATCHES,
    begin(i) { sim = createWatch(i, 6100 + i * 71 + Math.floor(Math.random() * 500)); lastMsg = ''; refreshSel(); },
    key_down(e) {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') { select(sim.sel - 1); e.preventDefault(); }
      else if (k === 'arrowright' || k === 'd') { select(sim.sel + 1); e.preventDefault(); }
      else if (k === ' ' || k === 'enter') { if (!e.repeat) dispatch(sim, sim.sel, ''); e.preventDefault(); }
      else if (k === '1') { dispatch(sim, sim.sel, 'ring'); e.preventDefault(); }
      else if (k === '2') { dispatch(sim, sim.sel, 'raise'); e.preventDefault(); }
    },
    update(dt) {
      stepWatch(sim, dt);
      this.acc = (this.acc || 0) + dt;
      if (this.acc > 0.2) { this.acc = 0; refreshSel(); }
      if (sim.msg && sim.msg !== lastMsg) { Shell.say(sim.msg); lastMsg = sim.msg; }
      this.hudUpdate();
      if (sim.done && Shell.mode === 'play') {
        const r = sim.result;
        if (r.win) Shell.finish({ win: true, title: 'Dyke held', stars: r.stars, score: r.score, note: 'Polder flood ' + sim.flood.toFixed(0) + '%, ' + sim.breaches + ' breaches, ' + Math.round(sim.bags) + ' sandbags left.' });
        else Shell.finish({ win: false, title: 'Polder flooded', stars: 0, score: 0, note: 'The flood meter hit 100% after ' + sim.breaches + ' breaches. Ring the boils early and raise the low crests before the peak.' });
      }
    },
    hudUpdate() {
      const s = sim, P = s.P;
      Shell.hud('time', Math.max(0, Math.ceil(P.dur - s.t)) + ' s');
      Shell.hud('sea', s.sea.toFixed(2) + ' m');
      Shell.hud('flood', Math.round(s.flood) + '%', s.flood > 50 ? 'bad' : s.flood > 10 ? 'warn' : 'good');
      Shell.hud('bags', String(Math.round(s.bags)), s.bags < 20 ? 'warn' : '');
      Shell.hud('crews', s.crews.filter((c) => c.state === 'idle' && c.st >= 25).length + ' / ' + s.crews.length);
      Shell.hud('breach', String(s.breaches), s.breaches ? 'bad' : 'good');
      const worst = Math.max.apply(null, s.segs.map((g) => (g.breached ? 0 : g.p)));
      Shell.hud('worst', Math.round(worst * 100) + '%', worst > 0.6 ? 'bad' : worst > 0.25 ? 'warn' : '');
    },
    draw() { drawScene(); }
  };

  function drawScene() {
    const s = sim, g = ctx, P = s.P;
    g.clearRect(0, 0, cv.width, cv.height);
    g.fillStyle = '#0d1b27'; g.fillRect(0, 0, cv.width, cv.height);
    // chart of crest heights against the sea
    g.fillStyle = '#10222f'; g.fillRect(X0, 10, N * SEG_W, 168);
    g.strokeStyle = '#223c4e'; g.lineWidth = 1; g.fillStyle = '#7f9fb2'; g.font = '10px system-ui, sans-serif';
    for (let m = 0; m <= 5; m++) { g.beginPath(); g.moveTo(X0, yOf(m)); g.lineTo(X0 + N * SEG_W, yOf(m)); g.stroke(); g.fillText(m + ' m', 4, yOf(m) + 3); }
    s.segs.forEach((sg, k) => {
      const bx = X0 + k * SEG_W + 8, bw = SEG_W - 16;
      g.fillStyle = sg.breached ? '#5a2a22' : '#6b5a42';
      g.fillRect(bx, yOf(sg.breached ? 0.3 : sg.crest), bw, (sg.breached ? 0.3 : sg.crest) * CH_PX);
      if (!sg.breached && sg.raise > 0) { g.fillStyle = '#e8b45a'; g.fillRect(bx, yOf(sg.crest + sg.raise), bw, sg.raise * CH_PX); }
    });
    const wv = P.wave;
    g.fillStyle = 'rgba(106,166,216,0.5)'; g.fillRect(X0, yOf(s.sea), N * SEG_W, s.sea * CH_PX);
    g.strokeStyle = '#6aa6d8'; g.lineWidth = 2; g.beginPath(); g.moveTo(X0, yOf(s.sea)); g.lineTo(X0 + N * SEG_W, yOf(s.sea)); g.stroke();
    g.strokeStyle = 'rgba(180,220,255,0.6)'; g.setLineDash([5, 4]); g.lineWidth = 1.5; g.beginPath();
    for (let k = 0; k < N; k++) { const w = wv * (0.5 + 0.5 * Math.abs(Math.sin(2.1 * s.t + 0.37 * k))); const y = yOf(s.sea + w); if (k === 0) g.moveTo(X0, y); g.lineTo(X0 + k * SEG_W, y); g.lineTo(X0 + (k + 1) * SEG_W, y); }
    g.stroke(); g.setLineDash([]);
    s.segs.forEach((sg, k) => { if (!sg.breached) { const w = wv * (0.5 + 0.5 * Math.abs(Math.sin(2.1 * s.t + 0.37 * k))); if (s.sea + w > crestEff(sg)) { g.fillStyle = '#ff6b57'; g.fillRect(X0 + k * SEG_W + 6, yOf(s.sea + w), SEG_W - 12, (s.sea + w - crestEff(sg)) * CH_PX); } } });
    g.fillStyle = '#9fc4d8'; g.font = '600 11px system-ui, sans-serif'; g.fillText('Crest height and sea level (dashed = wave crest)', X0 + 6, 24);
    // plan: sea, dyke, polder
    g.fillStyle = '#16405e'; g.fillRect(0, 186, cv.width, 16);
    g.fillStyle = 'rgba(180,220,255,0.35)'; for (let x = 0; x < cv.width; x += 28) g.fillRect(x + ((s.t * 20) % 28), 192, 12, 2);
    g.fillStyle = '#7a6444'; g.fillRect(X0, 202, N * SEG_W, 40);
    g.fillStyle = '#34503a'; g.fillRect(0, 242, cv.width, 298);
    g.fillStyle = 'rgba(70,130,190,' + (s.flood / 160) + ')'; g.fillRect(0, 242, cv.width, 298);
    s.segs.forEach((sg, k) => {
      const cx = segX(k), r = riskOf(s, sg);
      g.fillStyle = sg.breached ? '#ff6b57' : r > 0.6 ? '#ff8a6b' : r > 0.3 ? '#ffcf5a' : '#6fe39a';
      g.fillRect(cx - SEG_W / 2 + 3, 206, SEG_W - 6, 8);
      if (k === s.sel) { g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(cx - SEG_W / 2 + 1, 203, SEG_W - 2, 38); }
      g.fillStyle = '#f2e8d4'; g.font = '700 12px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(String(k + 1), cx, 232); g.textAlign = 'left';
      // boil and ring behind the dyke
      const by = 300;
      if (sg.breached) { g.fillStyle = 'rgba(80,150,220,0.8)'; g.beginPath(); g.ellipse(cx, 262, 26, 30, 0, 0, 6.2832); g.fill(); g.fillStyle = '#fff'; g.font = '700 11px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('BREACH', cx, 268); g.textAlign = 'left'; }
      else if (sg.p > 0.04 || sg.ringBags > 0) {
        const rad = 6 + sg.p * 16;
        g.fillStyle = 'rgba(' + Math.round(110 + 60 * sg.p) + ',' + Math.round(86 - 20 * sg.p) + ',55,' + (0.4 + 0.5 * sg.p) + ')';
        g.beginPath(); g.arc(cx, by, rad, 0, 6.2832); g.fill();
        if (sg.ringBags > 0) { const rr = 14 + ringCrest(sg) * 9; g.strokeStyle = '#e8b45a'; g.lineWidth = 3 + ringCrest(sg) * 2; g.beginPath(); g.arc(cx, by, rr, 0, 6.2832); g.stroke(); g.fillStyle = 'rgba(106,166,216,0.45)'; g.beginPath(); g.arc(cx, by, rr - 2, 0, 6.2832); g.fill(); g.fillStyle = '#fff'; g.font = '600 10px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(sg.ringW.toFixed(1) + '/' + ringCrest(sg).toFixed(1), cx, by + rr + 14); g.textAlign = 'left'; }
        g.fillStyle = '#fff'; g.font = '700 11px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(Math.round(sg.p * 100) + '%', cx, by + 4); g.textAlign = 'left';
      }
    });
    // crews
    s.crews.forEach((c, n) => {
      const cx = c.x, cy = 222 + (n % 2) * 6;
      g.fillStyle = c.state === 'rest' ? '#8a8f95' : c.state === 'work' ? '#ffb454' : '#e8f1f6'; g.strokeStyle = '#0a1520'; g.lineWidth = 2;
      g.beginPath(); g.arc(cx, cy, 8, 0, 6.2832); g.fill(); g.stroke();
      g.fillStyle = '#0a1520'; g.fillRect(cx - 9, cy + 11, 18, 4); g.fillStyle = c.st < 25 ? '#ff6b57' : '#6fe39a'; g.fillRect(cx - 9, cy + 11, 18 * c.st / 100, 4);
    });
    g.fillStyle = '#9fc4d8'; g.font = '600 11px system-ui, sans-serif'; g.fillText('Polder (land behind the dyke). Sand boils and ring-dikes show here: erosion % and water-in-ring / ring height.', X0 + 6, 520);
  }

  Shell.init(game);

})();
