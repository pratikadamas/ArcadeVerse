/* Bale Press: Hydraulic Baler Shift. Vanilla JS, canvas, no external assets. */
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
  const RHO_REF = 3.2;      // compression ratio at density index u = 1
  const JAM_U = 1.12;
  const LEAK = 0.06;        // pressure leak per second when the ram is held
  const L_FREE = 600;       // px of loose fibre
  const WALL_X = 700, RAM_HOME = 90;
  // name, material note, stiffness n, relaxation, springback, target u, tolerance, ties, sweep (traverses/s), quota, time, tie tolerance
  const SHIFTS = [
    ['Hay Meadow', 'Soft hay, forgiving.', 2.0, 0.35, 0.04, 0.62, 0.14, 3, 0.45, 3, 80, 0.075],
    ['Straw Run', 'Springier straw.', 2.2, 0.35, 0.06, 0.66, 0.12, 3, 0.50, 4, 85, 0.070],
    ['Cotton Gin', 'Cotton fights back.', 2.5, 0.45, 0.09, 0.72, 0.11, 4, 0.55, 4, 90, 0.065],
    ['Alfalfa Cubes', 'Dense, dry alfalfa.', 2.1, 0.30, 0.05, 0.78, 0.10, 4, 0.60, 5, 95, 0.060],
    ['Wool Clip', 'Greasy wool, big springback.', 2.6, 0.45, 0.10, 0.70, 0.09, 4, 0.65, 5, 95, 0.060],
    ['Corn Stover', 'Stalky and stubborn.', 2.3, 0.40, 0.07, 0.82, 0.085, 4, 0.70, 5, 100, 0.055],
    ['Lint Rush', 'Cotton lint, fast feed.', 2.8, 0.50, 0.11, 0.76, 0.08, 5, 0.75, 6, 100, 0.055],
    ['Flax Straw', 'Tough fibre, tight band.', 2.4, 0.40, 0.08, 0.86, 0.075, 5, 0.80, 6, 105, 0.050],
    ['Hemp Fiber', 'Hemp. Heat builds fast.', 2.7, 0.45, 0.10, 0.80, 0.07, 5, 0.85, 6, 105, 0.050],
    ['Kapok Fluff', 'Very springy, very light.', 3.0, 0.55, 0.12, 0.74, 0.065, 5, 0.90, 7, 110, 0.045],
    ['Silage Mix', 'Heavy, tight band.', 2.5, 0.45, 0.09, 0.90, 0.06, 5, 0.95, 7, 110, 0.045],
    ['Harvest Peak', 'The full rush.', 2.9, 0.50, 0.11, 0.88, 0.05, 5, 1.05, 8, 120, 0.040]
  ].map((a) => ({ name: a[0], note: a[1], n: a[2], relax: a[3], sb: a[4], uT: a[5], tol: a[6], ties: a[7], sweep: a[8], quota: a[9], time: a[10], tt: a[11] }));
  SHIFTS.forEach((s) => {
    s.win = tieWindow(s);
    s.brief = s.note + ' Target final density ' + Math.round(s.uT * 100) + '% plus or minus ' + Math.round(s.tol * 100) + ' points, springback ' + Math.round(s.sb * 100) + '%, ' + s.ties + ' wire ties per bale. Make ' + s.quota + ' good bales in ' + s.time + ' s.';
  });
  function tieWindow(P) { return { c: P.uT / (1 - P.sb), h: P.tol / (1 - P.sb) }; }
  function stress(P, u, r) { return Math.pow(Math.max(0, u), P.n) * (1 - P.relax * r); }
  function newBale(s) {
    s.phase = 'feed'; s.phaseT = 0.7; s.P = 0; s.u = 0; s.r = 0; s.ties = []; s.tieU = []; s.tieAcc = [];
    s.fill = 0.88 + 0.24 * s.rng(); s.jamHits = 0; s.misses = 0; s.fibres = [];
    for (let k = 0; k < 70; k++) s.fibres.push({ f: s.rng(), y: s.rng(), l: 0.05 + 0.1 * s.rng() });
    s.slots = []; for (let k = 0; k < s.sh.ties; k++) s.slots.push((k + 0.5) / s.sh.ties);
  }
  function createBaler(i, seed) {
    const sh = SHIFTS[i];
    const s = { i, sh, rng: mulberry(seed || (9100 + i * 53)), t: 0, heat: 0, left: sh.time, good: 0, rejects: 0, jams: 0, heats: 0, score: 0, wire: 0, press: false, needle: 0, needleLock: 0, msg: '', flash: 0, done: false, result: null, history: [], lastBale: null, accSum: 0 };
    newBale(s);
    return s;
  }
  function needlePos(s) { const x = (s.t * s.sh.sweep) % 2; return x < 1 ? x : 2 - x; }
  function lenOf(s) { return L_FREE * s.fill / (1 + s.u * (RHO_REF - 1)); }
  function stepBaler(s, dt, pressing) {
    if (s.done) return;
    const sh = s.sh;
    s.t += dt; s.left -= dt; s.flash = Math.max(0, s.flash - dt);
    s.needleLock = Math.max(0, s.needleLock - dt);
    if (s.phase === 'feed') { s.phaseT -= dt; if (s.phaseT <= 0) s.phase = 'press'; }
    else if (s.phase === 'eject') { s.phaseT -= dt; if (s.phaseT <= 0) newBale(s); }
    else if (s.phase === 'lock') { s.phaseT -= dt; s.P = 0; s.u = Math.max(0, s.u - 2 * dt); if (s.phaseT <= 0) { s.heat = 0.55; newBale(s); } }
    else if (s.phase === 'jam') { s.P = 1; }
    else if (s.phase === 'press') {
      const push = pressing && s.P < 1.0001;
      if (pressing) {
        s.P = Math.min(1, s.P + (0.55 + 0.03 * s.i) * dt);
        s.heat += 0.03 * s.P * dt;
        if (s.P >= 0.999) s.heat += 0.3 * dt;
      } else s.P = Math.max(0, s.P - LEAK * dt);
      if (!pressing || !push) s.heat = Math.max(0, s.heat - (pressing ? 0 : 0.12) * dt);
      if (s.u > 0.05) s.r += (1 - s.r) / 2.5 * dt;
      const sg = stress(sh, s.u, s.r);
      let du = 2.2 * (s.P - sg);
      du = Math.max(-1.0, Math.min(1.4, du));
      if (s.P < 0.01 && !pressing) du = -0.6;
      s.u = Math.max(0, s.u + du * dt);
      if (s.u > JAM_U) { s.phase = 'jam'; s.jams++; s.jamHits = 0; s.msg = 'Chamber jammed. Tap retract to clear.'; s.flash = 1.5; }
      else if (s.heat >= 1) { s.phase = 'lock'; s.phaseT = 3; s.heats++; s.heat = 1; s.msg = 'Oil overheated. Pump locked out, bale lost.'; s.flash = 1.5; }
    }
    if (s.heat === undefined) s.heat = 0;
    if (s.left <= 0 && s.good < sh.quota) {
      s.done = true; s.result = { win: false, why: 'Time ran out with ' + s.good + ' of ' + sh.quota + ' good bales.' };
    }
  }
  function tryTie(s) {
    if (s.done || s.phase !== 'press' || s.needleLock > 0) return { ok: false, why: 'none' };
    const pos = needlePos(s), P = s.sh;
    let best = -1, bd = 9;
    s.slots.forEach((f, k) => { if (!s.ties[k]) { const d = Math.abs(f - pos); if (d < bd) { bd = d; best = k; } } });
    if (best < 0 || bd > P.tt) { s.misses++; s.wire++; s.needleLock = 0.5; s.score = Math.max(0, s.score - 5); s.msg = 'Missed the slot. Wire wasted.'; return { ok: false, why: 'miss' }; }
    const w = P.win;
    if (s.u < w.c - w.h - 0.03) { s.needleLock = 0.5; s.msg = 'Bale too loose, wire went slack.'; return { ok: false, why: 'loose' }; }
    if (s.u > w.c + w.h + 0.03) { s.needleLock = 0.5; s.wire++; s.score = Math.max(0, s.score - 5); s.msg = 'Bale too tight, wire snapped.'; return { ok: false, why: 'tight' }; }
    s.ties[best] = true; s.tieU.push(s.u); s.tieAcc.push(1 - bd / P.tt);
    s.msg = 'Tie ' + s.tieU.length + ' of ' + P.ties + ' laced.';
    if (s.tieU.length === P.ties) finishBale(s);
    return { ok: true, why: 'tie' };
  }
  function finishBale(s) {
    const P = s.sh;
    const mean = s.tieU.reduce((a, b) => a + b, 0) / s.tieU.length;
    const finalU = mean * (1 - P.sb);
    const dev = finalU - P.uT;
    const acc = s.tieAcc.reduce((a, b) => a + b, 0) / s.tieAcc.length;
    let kind, pts = 0;
    if (Math.abs(dev) <= P.tol) { kind = 'good'; pts = Math.round(60 + 40 * (1 - Math.abs(dev) / P.tol) + 40 * acc); s.good++; s.score += pts; }
    else { kind = dev < 0 ? 'loose' : 'dense'; s.rejects++; }
    s.lastBale = { kind, finalU, pts };
    s.history.push(kind);
    s.msg = kind === 'good' ? 'Good bale: density ' + Math.round(finalU * 100) + '%, +' + pts + '.' : 'Rejected: ' + (kind === 'loose' ? 'too loose' : 'too dense') + ' after springback (' + Math.round(finalU * 100) + '%).';
    s.phase = 'eject'; s.phaseT = 0.9; s.P = 0;
    if (s.good >= P.quota) {
      s.done = true;
      const bonus = Math.round(Math.max(0, s.left) * 2);
      s.score += bonus;
      let stars = 1; if (s.rejects === 0) stars = 2; if (s.rejects === 0 && s.jams === 0 && s.heats === 0) stars = 3;
      s.result = { win: true, stars, score: s.score, bonus };
    }
  }
  function retract(s) {
    if (s.done) return;
    if (s.phase === 'jam') {
      s.jamHits++;
      if (s.jamHits >= 6) { s.msg = 'Jam cleared. Bale lost.'; s.heat = Math.min(s.heat, 0.7); newBale(s); }
      return;
    }
    if (s.phase === 'press' && (s.u > 0.02 || s.tieU.length)) { s.msg = 'Ram retracted, bale dumped.'; newBale(s); }
  }
  window.BalePressSim = { current: () => sim, SHIFTS, createBaler, stepBaler, tryTie, retract, needlePos, stress, tieWindow, lenOf };

  /* ---------- presentation ---------- */
  const cv = $('cv');
  const ctx = cv.getContext('2d');
  let sim = createBaler(0);
  let pressKey = false, pressBtn = false;
  const bp = $('btn-press');
  const pressOn = (on) => { pressBtn = on; bp.classList.toggle('on', on); };
  bp.addEventListener('pointerdown', (e) => { e.preventDefault(); pressOn(true); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((n) => bp.addEventListener(n, () => pressOn(false)));
  bp.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); pressOn(true); } });
  bp.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') pressOn(false); });
  $('btn-tie').addEventListener('pointerdown', (e) => { e.preventDefault(); doTie(); });
  $('btn-tie').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); doTie(); } });
  $('btn-retract').addEventListener('click', () => { if (Shell.mode === 'play') retract(sim); });
  document.addEventListener('keyup', (e) => { const k = e.key.toLowerCase(); if (k === ' ' || k === 'arrowright' || k === 'd') pressKey = false; });
  function doTie() { if (Shell.mode === 'play') { const r = tryTie(sim); sim.tieFx = { ok: r.ok, t: 0.4 }; } }

  const game = {
    key: 'balePress', shifts: SHIFTS,
    begin(i) { sim = createBaler(i, 9100 + i * 53 + Math.floor(Math.random() * 1000)); pressKey = false; pressOn(false); sim.heat = 0; },
    key_down(e) {
      const k = e.key.toLowerCase();
      if (k === ' ' || k === 'arrowright' || k === 'd') { pressKey = true; e.preventDefault(); }
      else if (k === 't' || k === 'enter' || k === 'arrowup') { if (!e.repeat) doTie(); e.preventDefault(); }
      else if (k === 'b' || k === 'arrowdown' || k === 'backspace') { if (!e.repeat) retract(sim); e.preventDefault(); }
    },
    update(dt) {
      stepBaler(sim, dt, pressKey || pressBtn);
      if (sim.tieFx) { sim.tieFx.t -= dt; if (sim.tieFx.t <= 0) sim.tieFx = null; }
      if (sim.msg && sim.msg !== this.lastMsg) { Shell.say(sim.msg); this.lastMsg = sim.msg; }
      this.hudUpdate();
      if (sim.done && Shell.mode === 'play') {
        const r = sim.result;
        if (r.win) Shell.finish({ win: true, title: 'Quota met', stars: r.stars, score: r.score, note: sim.good + ' good bales, ' + sim.rejects + ' rejected, ' + sim.jams + ' jams, ' + sim.heats + ' overheats. Time bonus ' + r.bonus + '.' });
        else Shell.finish({ win: false, title: 'Shift over', stars: 0, score: sim.score, note: r.why });
      }
    },
    hudUpdate() {
      const s = sim, P = s.sh;
      Shell.hud('time', Math.max(0, Math.ceil(s.left)) + ' s', s.left < 15 ? 'warn' : '');
      Shell.hud('bales', s.good + ' / ' + P.quota);
      Shell.hud('score', String(s.score));
      Shell.hud('press', Math.round(s.P * 100) + '%', s.P >= 0.999 ? 'warn' : '');
      Shell.hud('heat', Math.round(s.heat * 100) + '%', s.heat > 0.75 ? 'bad' : s.heat > 0.45 ? 'warn' : '');
      const inWin = Math.abs(s.u - P.win.c) <= P.win.h;
      Shell.hud('dens', Math.round(s.u * 100) + '%', inWin ? 'good' : '');
      Shell.hud('ties', s.tieU.length + ' / ' + P.ties);
      const w = P.win;
      $('bale-info').textContent = 'Press until density is inside the tie window (' + Math.round((w.c - w.h) * 100) + '% to ' + Math.round((w.c + w.h) * 100) + '%), then lace ' + P.ties + ' ties. After springback of ' + Math.round(P.sb * 100) + '% the bale lands at ' + Math.round((P.uT - P.tol) * 100) + '% to ' + Math.round((P.uT + P.tol) * 100) + '%.';
    },
    draw() { drawScene(); }
  };

  function gaugeArc(x, y, r, v, label, col) {
    ctx.save(); ctx.lineWidth = 12; ctx.lineCap = 'round';
    ctx.strokeStyle = '#33291a'; ctx.beginPath(); ctx.arc(x, y, r, Math.PI * 0.8, Math.PI * 2.2); ctx.stroke();
    ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(x, y, r, Math.PI * 0.8, Math.PI * (0.8 + 1.4 * clamp(v, 0, 1))); ctx.stroke();
    ctx.strokeStyle = '#ff6b57'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y, r + 11, Math.PI * (0.8 + 1.4 * 0.92), Math.PI * 2.2); ctx.stroke();
    ctx.fillStyle = '#f6ecd8'; ctx.textAlign = 'center'; ctx.font = '700 22px system-ui, sans-serif'; ctx.fillText(Math.round(v * 100) + '%', x, y + 8);
    ctx.font = '600 12px system-ui, sans-serif'; ctx.fillStyle = '#bba886'; ctx.fillText(label, x, y + 30); ctx.restore();
  }
  function drawScene() {
    const s = sim, P = s.sh, g = ctx;
    g.clearRect(0, 0, cv.width, cv.height);
    g.fillStyle = '#17130b'; g.fillRect(0, 0, cv.width, cv.height);
    // floor
    g.fillStyle = '#231c10'; g.fillRect(0, 400, cv.width, 140);
    const len = lenOf(s);
    const feedK = s.phase === 'feed' ? 1 - s.phaseT / 0.7 : 1;
    const ramX = s.phase === 'eject' ? WALL_X - len : WALL_X - len;
    const x0 = RAM_HOME + (ramX - RAM_HOME) ;
    const top = 170, bot = 330;
    // chamber
    g.fillStyle = '#2d2414'; g.fillRect(RAM_HOME - 6, top - 10, WALL_X - RAM_HOME + 22, bot - top + 20);
    g.fillStyle = '#0f0c06'; g.fillRect(RAM_HOME, top, WALL_X - RAM_HOME, bot - top);
    // material
    const ejectK = s.phase === 'eject' ? 1 - s.phaseT / 0.9 : 0;
    const ox = ejectK * 240;
    const mx = x0 + ox, mw = len;
    const shade = clamp(s.u / 1.1, 0, 1);
    g.fillStyle = 'rgb(' + Math.round(196 - 60 * shade) + ',' + Math.round(158 - 60 * shade) + ',' + Math.round(80 - 30 * shade) + ')';
    g.globalAlpha = s.phase === 'feed' ? feedK : 1;
    g.fillRect(mx, top + 4, mw, bot - top - 8);
    g.strokeStyle = 'rgba(70,40,10,0.55)'; g.lineWidth = 1.5;
    g.beginPath();
    s.fibres.forEach((fb) => { const fx = mx + fb.f * mw, fy = top + 8 + fb.y * (bot - top - 16); g.moveTo(fx, fy); g.lineTo(fx + Math.min(mw - fb.f * mw, fb.l * 200 * (1 - shade * 0.6)), fy + (fb.y - 0.5) * 10 * (1 - shade)); });
    g.stroke(); g.globalAlpha = 1;
    // ties on bale
    const needle = needlePos(s);
    s.slots.forEach((f, k) => {
      const sx = mx + f * mw;
      g.strokeStyle = s.ties[k] ? '#d9dde2' : 'rgba(255,255,255,0.18)'; g.lineWidth = s.ties[k] ? 4 : 2;
      g.beginPath(); g.moveTo(sx, top + 2); g.lineTo(sx, bot - 2); g.stroke();
      g.fillStyle = s.ties[k] ? '#8fe06a' : '#f0aa3c';
      g.fillRect(sx - 12, top - 30, 24, 8);
      if (!s.ties[k]) { g.strokeStyle = 'rgba(240,170,60,0.4)'; g.lineWidth = 1; g.strokeRect(mx + (f - P.tt) * mw, top - 34, 2 * P.tt * mw, 16); }
    });
    // needle
    if (s.phase === 'press' || s.phase === 'feed') {
      const nx = mx + needle * mw;
      g.fillStyle = s.needleLock > 0 ? '#ff6b57' : (s.tieFx && s.tieFx.ok ? '#8fe06a' : '#ffffff');
      g.beginPath(); g.moveTo(nx, top - 6); g.lineTo(nx - 9, top - 44); g.lineTo(nx + 9, top - 44); g.closePath(); g.fill();
    }
    // ram
    g.fillStyle = '#7d8691'; g.fillRect(RAM_HOME + 4, top + 2, Math.max(8, ramX - RAM_HOME - 4 + 0), bot - top - 4);
    g.fillStyle = '#a7b0ba'; g.fillRect(Math.max(RAM_HOME + 4, ramX - 14), top + 2, 14, bot - top - 4);
    g.fillStyle = '#4c535b'; g.fillRect(20, 235, RAM_HOME - 10, 30);
    g.fillStyle = '#1d1810'; g.fillRect(WALL_X, top - 10, 22, bot - top + 20);
    // jam / lock overlays
    if (s.phase === 'jam') { g.fillStyle = 'rgba(255,107,87,0.28)'; g.fillRect(RAM_HOME, top, WALL_X - RAM_HOME, bot - top); g.fillStyle = '#ffd9d2'; g.font = '700 20px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('JAM: tap Retract ' + (6 - s.jamHits) + ' more', 400, 255); g.textAlign = 'left'; }
    if (s.phase === 'lock') { g.fillStyle = 'rgba(255,107,87,0.25)'; g.fillRect(RAM_HOME, top, WALL_X - RAM_HOME, bot - top); g.fillStyle = '#ffd9d2'; g.font = '700 20px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('PUMP LOCKOUT ' + s.phaseT.toFixed(1) + ' s', 400, 255); g.textAlign = 'left'; }
    // density bar
    const bx = 90, bw = 610, by = 372;
    g.fillStyle = '#2b2214'; g.fillRect(bx, by, bw, 22);
    const ux = (u) => bx + bw * clamp(u / 1.2, 0, 1);
    g.fillStyle = 'rgba(143,224,106,0.35)'; g.fillRect(ux(P.win.c - P.win.h), by, ux(P.win.c + P.win.h) - ux(P.win.c - P.win.h), 22);
    g.fillStyle = 'rgba(255,107,87,0.4)'; g.fillRect(ux(JAM_U), by, bx + bw - ux(JAM_U), 22);
    g.fillStyle = '#f6ecd8'; g.fillRect(ux(s.u) - 2, by - 5, 4, 32);
    g.fillStyle = '#bba886'; g.font = '600 12px system-ui, sans-serif'; g.fillText('Density (tie window in green, jam zone in red)', bx, by + 40);
    // gauges
    gaugeArc(840, 120, 52, s.P, 'Pressure', s.P >= 0.999 ? '#ffcf5a' : '#f0aa3c');
    gaugeArc(840, 250, 36, s.heat, 'Oil heat', s.heat > 0.75 ? '#ff6b57' : '#ffcf5a');
    // stress curve
    const cx = 735, cy = 330, cw = 210, ch = 130;
    g.fillStyle = '#1d170d'; g.fillRect(cx, cy, cw, ch); g.strokeStyle = '#4d3d22'; g.strokeRect(cx, cy, cw, ch);
    g.fillStyle = 'rgba(143,224,106,0.25)'; g.fillRect(cx + cw * clamp((P.win.c - P.win.h) / 1.2, 0, 1), cy, cw * (2 * P.win.h / 1.2), ch);
    g.strokeStyle = '#f0aa3c'; g.lineWidth = 2; g.beginPath();
    for (let k = 0; k <= 60; k++) { const u = 1.2 * k / 60; const v = clamp(stress(P, u, s.r), 0, 1.2) / 1.2; const px = cx + cw * k / 60, py = cy + ch - ch * v; if (k === 0) g.moveTo(px, py); else g.lineTo(px, py); }
    g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(cx + cw * clamp(s.u / 1.2, 0, 1), cy + ch - ch * clamp(s.P / 1.2, 0, 1), 5, 0, 6.2832); g.fill();
    g.fillStyle = '#bba886'; g.font = '600 11px system-ui, sans-serif'; g.fillText('Fibre stress vs density (dot = pressure)', cx + 4, cy + 14);
    // bale tally
    g.font = '600 12px system-ui, sans-serif'; g.fillStyle = '#bba886'; g.fillText('Bales', 90, 440);
    s.history.slice(-24).forEach((h, k) => { g.fillStyle = h === 'good' ? '#8fe06a' : '#ff6b57'; g.fillRect(90 + k * 26, 450, 22, 22); });
    if (s.lastBale) { g.fillStyle = s.lastBale.kind === 'good' ? '#8fe06a' : '#ff9b8a'; g.font = '700 14px system-ui, sans-serif'; g.fillText(s.lastBale.kind === 'good' ? 'Last bale: good, final density ' + Math.round(s.lastBale.finalU * 100) + '%' : 'Last bale: rejected (' + s.lastBale.kind + ', ' + Math.round(s.lastBale.finalU * 100) + '%)', 90, 500); }
  }

  Shell.init(game);

})();

/* Issue #4601: HiDPI DevicePixelRatio Canvas Scaling & Lifecycle Guard */
(function initHiDpiCanvas_4601() {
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
  window.__avHiDpi_4601 = { getDpr, scaleCanvases, scheduleScale };
})();
