/**
 * Mach-Cone and Acoustic Doppler Wavefront Simulator
 * A source moving along +x at Mach number M = v / c emits circular wavefronts.
 * Subsonic sources compress the waves ahead (Doppler shift), a sonic source
 * piles them onto a single plane, and a supersonic source drags a Mach cone
 * whose half angle obeys sin(mu) = c / v = 1 / M. A stationary listener hears
 * the exact retarded-time pitch. ArcadeVerse - Pure Vanilla JavaScript.
 *
 * Layers (kept apart so the engine is testable under node):
 *   physics  - Mach angle, Doppler factor, retarded-time solver, wavefronts,
 *              cone edges and tangent points
 *   mount    - canvas, controls, keyboard, aria-live status
 *
 * Units and conventions
 *   c = 1 (distance in wave-speed-times-seconds). The source moves along +x on
 *   the line y = y0 at x(t) = x0 + M t, and emits a wave crest every `period`
 *   time units at te = k * period. A crest emitted at te is a circle centred on
 *   x(te) with radius t - te. Listener frequency is f0 * (d te / d t_obs), where
 *   t_obs = te + |L - x(te)| is the arrival time, which gives the textbook
 *   f = f0 / (1 - M cos(phi)) with phi measured at emission time between the
 *   source velocity and the line to the listener.
 *
 *   For M > 1 a listener inside the cone receives two emission instants: the
 *   direct one (ratio > 0) and a time-reversed one (ratio < 0, the pitch is
 *   reported as |ratio|). Outside the cone nothing has arrived yet.
 */

(function (global) {
  'use strict';

  const C = 1;
  const SONIC_TOL = 1e-9;
  const MACH_MIN = 0.2;
  const MACH_MAX = 2.5;

  // ------------------------------------------------------------- physics

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clampMach(m) {
    const v = Number(m);
    if (!isFinite(v)) return 1;
    return Math.min(MACH_MAX, Math.max(MACH_MIN, v));
  }

  function regime(m) {
    if (Math.abs(m - 1) <= SONIC_TOL) return 'sonic';
    return m < 1 ? 'subsonic' : 'supersonic';
  }

  /** Mach half angle mu in radians with sin(mu) = 1 / M. NaN below M = 1. */
  function machAngle(m) {
    if (!(m >= 1)) return NaN;
    return Math.asin(Math.min(1, 1 / m));
  }

  function machAngleDeg(m) {
    return machAngle(m) * 180 / Math.PI;
  }

  /** Inverse relation: M = 1 / sin(mu). */
  function machFromAngle(mu) {
    return 1 / Math.sin(mu);
  }

  /**
   * Doppler ratio f_obs / f_src for a moving source and a still listener,
   * cosPhi = cosine of the angle between the source velocity and the line from
   * source to listener, both taken at emission. Negative result (M cos > 1)
   * means the arrival order is reversed.
   */
  function dopplerFactor(m, cosPhi) {
    const d = 1 - m * cosPhi;
    if (Math.abs(d) < 1e-12) return Infinity;
    return 1 / d;
  }

  /** On-axis special cases: approaching 1/(1-M), receding 1/(1+M). */
  function dopplerAxial(m, approaching) {
    return dopplerFactor(m, approaching ? 1 : -1);
  }

  function emitterX(m, t, x0) {
    return (x0 || 0) + m * t;
  }

  /**
   * Emission instants whose crest reaches `listener` at time t.
   * Solves |L - x(te)| = t - te:
   *   (M^2 - 1) te^2 + 2 (t - dx M) te + (dx^2 + dy^2 - t^2) = 0
   * and keeps roots with t - te >= 0. Each result carries the signed ratio
   * d te / d t_obs = 1 / (1 - M cos(phi)).
   */
  function retardedTimes(opts) {
    const m = opts.mach;
    const t = opts.t;
    const x0 = opts.x0 || 0;
    const y0 = opts.y0 || 0;
    const dx = opts.listener.x - x0;
    const dy = opts.listener.y - y0;
    const a = m * m - 1;
    const b = 2 * (t - dx * m);
    const c = dx * dx + dy * dy - t * t;
    let roots = [];
    if (Math.abs(a) < 1e-14) {
      if (Math.abs(b) > 1e-14) roots = [-c / b];
    } else {
      let disc = b * b - 4 * a * c;
      if (disc < 0 && disc > -1e-12) disc = 0;
      if (disc >= 0) {
        const sq = Math.sqrt(disc);
        const q = -0.5 * (b + (b >= 0 ? sq : -sq));
        if (q === 0) {
          roots = [q / a];
        } else {
          roots = [q / a, c / q];
        }
      }
    }
    const out = [];
    roots.forEach((te) => {
      const tau = t - te;
      if (tau < -1e-12) return;
      const ex = x0 + m * te;
      const r = Math.hypot(opts.listener.x - ex, opts.listener.y - y0);
      const cosPhi = r > 1e-12 ? (opts.listener.x - ex) / r : 0;
      const ratio = dopplerFactor(m, cosPhi);
      out.push({
        te: te,
        tau: tau,
        cosPhi: cosPhi,
        ratio: ratio,
        reversed: ratio < 0,
        pitch: Math.abs(ratio)
      });
    });
    out.sort((p, q) => p.te - q.te);
    return out;
  }

  /** Wavefront circles alive at time t (emitted on the grid k * period). */
  function wavefronts(opts) {
    const m = opts.mach;
    const t = opts.t;
    const period = opts.period;
    const maxR = opts.maxRadius;
    const x0 = opts.x0 || 0;
    const y0 = opts.y0 || 0;
    const kMax = Math.floor(t / period);
    const kMin = Math.ceil((t - maxR) / period);
    const out = [];
    for (let k = kMax; k >= kMin; k--) {
      const te = k * period;
      const r = t - te;
      if (r < 0 || r > maxR) continue;
      out.push({ k: k, te: te, cx: x0 + m * te, cy: y0, r: r });
    }
    return out;
  }

  /**
   * Cone edges for the source currently at (ex, ey). Returns null unless the
   * source is supersonic or sonic. Directions are unit vectors pointing from
   * the tip back along the cone surface.
   */
  function machConeEdges(m, tip) {
    if (!(m >= 1 - SONIC_TOL)) return null;
    const mu = machAngle(Math.max(1, m));
    const cm = Math.cos(mu);
    const sm = Math.sin(mu);
    return {
      mu: mu,
      tip: { x: tip.x, y: tip.y },
      upper: { x: -cm, y: sm },
      lower: { x: -cm, y: -sm },
      normalUpper: { x: sm, y: cm },
      normalLower: { x: sm, y: -cm }
    };
  }

  /** Points where a wavefront touches the two cone lines (circle envelope). */
  function tangentPoints(m, front) {
    const mu = machAngle(Math.max(1, m));
    const sm = Math.sin(mu);
    const cm = Math.cos(mu);
    return {
      upper: { x: front.cx + front.r * sm, y: front.cy + front.r * cm },
      lower: { x: front.cx + front.r * sm, y: front.cy - front.r * cm }
    };
  }

  /** Signed distance from point p to the cone line (positive = outside). */
  function distanceToConeLine(edges, p, which) {
    const n = which === 'lower' ? edges.normalLower : edges.normalUpper;
    return (p.x - edges.tip.x) * n.x + (p.y - edges.tip.y) * n.y;
  }

  /** True when p lies inside the wedge trailing a supersonic source at tip. */
  function insideCone(m, tip, p) {
    if (!(m > 1)) return false;
    const e = machConeEdges(m, tip);
    return distanceToConeLine(e, p, 'upper') < 0 && distanceToConeLine(e, p, 'lower') < 0;
  }

  /** Human sentence for the listener readout, shared by UI and tests. */
  function describeListener(m, roots, f0) {
    if (!roots.length) {
      return 'Silent: the listener is ahead of the Mach cone, no sound has arrived yet.';
    }
    const parts = roots.map((r) => {
      const hz = r.pitch * f0;
      const tag = r.reversed ? 'time-reversed' : (r.pitch > 1.0005 ? 'raised' : (r.pitch < 0.9995 ? 'lowered' : 'unshifted'));
      return r.pitch.toFixed(3) + 'x = ' + hz.toFixed(0) + ' Hz (' + tag + ')';
    });
    return (roots.length > 1 ? 'Two arrivals: ' : 'Pitch: ') + parts.join('; ');
  }

  // --------------------------------------------------------------- mount

  let uid = 0;
  const WORLD_HALF_W = 8;
  const PERIOD = 0.4;
  const MAX_R = 26;
  const F0 = 440;

  function mount(container, options) {
    const doc = container.ownerDocument;
    const opt = options || {};
    const id = 'mcw' + (++uid);
    const reduced = !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);

    function h(tag, cls, text, attrs) {
      const e = doc.createElement(tag);
      if (cls) e.className = cls;
      if (text != null) e.textContent = text;
      if (attrs) Object.keys(attrs).forEach((k) => e.setAttribute(k, attrs[k]));
      return e;
    }

    container.textContent = '';
    const root = h('section', 'mcw-lab', null, { 'aria-label': 'Mach cone and Doppler wavefront simulator' });
    root.appendChild(h('h2', 'mcw-title', 'Mach Cone and Doppler Wavefronts'));
    root.appendChild(h('p', 'mcw-intro',
      'A source moves right at Mach number M. Each ring is a wave crest emitted earlier. Above M = 1 the rings ' +
      'pile into a cone with sin(mu) = 1 / M. The listener (L) hears the exact Doppler pitch.'));

    const stage = h('div', 'mcw-stage');
    const canvas = h('canvas', 'mcw-canvas', null, {
      tabindex: '0',
      role: 'application',
      'aria-label': 'Wavefront field. Arrow keys move the listener, plus and minus change the Mach number, space pauses, R restarts.',
      'aria-describedby': id + '-help'
    });
    stage.appendChild(canvas);
    root.appendChild(stage);
    root.appendChild(h('p', 'mcw-help',
      'Keys on the field: arrows move the listener (Shift for fine steps), + and - change Mach number, ' +
      'Space pause or play, N step, R restart.', { id: id + '-help' }));

    const form = h('form', 'mcw-controls', null, { 'aria-label': 'Simulation controls' });
    const machRow = h('div', 'mcw-row');
    const machLabel = h('label', 'mcw-label', 'Mach number', { for: id + '-mach' });
    const mach = h('input', 'mcw-range', null, { type: 'range', id: id + '-mach', min: String(MACH_MIN), max: String(MACH_MAX), step: '0.05', value: '1.6' });
    const machOut = h('output', 'mcw-out', '1.60', { for: id + '-mach' });
    machRow.append(machLabel, mach, machOut);
    form.appendChild(machRow);

    const lxRow = h('div', 'mcw-row');
    const lxLabel = h('label', 'mcw-label', 'Listener x', { for: id + '-lx' });
    const lx = h('input', 'mcw-range', null, { type: 'range', id: id + '-lx', min: '-7.5', max: '7.5', step: '0.1', value: '-2.5' });
    lxRow.append(lxLabel, lx);
    const lyRow = h('div', 'mcw-row');
    const lyLabel = h('label', 'mcw-label', 'Listener y', { for: id + '-ly' });
    const ly = h('input', 'mcw-range', null, { type: 'range', id: id + '-ly', min: '-4', max: '4', step: '0.1', value: '2' });
    lyRow.append(lyLabel, ly);
    form.append(lxRow, lyRow);

    const btnRow = h('div', 'mcw-buttons');
    const playBtn = h('button', 'mcw-btn', reduced ? 'Play' : 'Pause', { type: 'button', 'aria-pressed': reduced ? 'false' : 'true' });
    const stepBtn = h('button', 'mcw-btn', 'Step', { type: 'button' });
    const restartBtn = h('button', 'mcw-btn', 'Restart', { type: 'button' });
    btnRow.append(playBtn, stepBtn, restartBtn);
    [['Subsonic 0.5', 0.5], ['Sonic 1.0', 1], ['Mach 2', 2]].forEach((p) => {
      const b = h('button', 'mcw-btn mcw-preset', p[0], { type: 'button', 'data-mach': String(p[1]) });
      btnRow.appendChild(b);
    });
    form.appendChild(btnRow);
    root.appendChild(form);

    const read = h('dl', 'mcw-readout');
    function item(label) {
      const d = h('div', 'mcw-item');
      const dt = h('dt', 'mcw-k', label);
      const dd = h('dd', 'mcw-v', '-');
      d.append(dt, dd);
      read.appendChild(d);
      return dd;
    }
    const vRegime = item('Regime');
    const vAngle = item('Mach angle mu');
    const vAxial = item('On-axis Doppler');
    const vPitch = item('Listener pitch (f0 = ' + F0 + ' Hz)');
    root.appendChild(read);

    const status = h('p', 'mcw-status', '', { role: 'status', 'aria-live': 'polite' });
    root.appendChild(status);
    container.appendChild(root);

    const state = {
      mach: 1.6,
      t: 0,
      playing: !reduced,
      listener: { x: -2.5, y: 2 },
      lastRegime: ''
    };
    let raf = 0;
    let last = 0;
    let announceAt = 0;
    const ctx = canvas.getContext('2d');
    let view = { w: 0, h: 0, s: 1, halfH: 4.5, dpr: 1 };

    function say(msg) {
      status.textContent = msg;
    }

    function layout() {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(200, Math.round(rect.width || 640));
      const hgt = Math.max(150, Math.round(rect.height || 360));
      const dpr = Math.min(2, global.devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(hgt * dpr);
      view = { w: w, h: hgt, s: w / (2 * WORLD_HALF_W), halfH: hgt / (w / (2 * WORLD_HALF_W)) / 2, dpr: dpr };
      ly.min = String(-Math.floor((view.halfH - 0.3) * 10) / 10);
      ly.max = String(Math.floor((view.halfH - 0.3) * 10) / 10);
    }

    function toPx(x, y) {
      return { x: view.w / 2 + x * view.s, y: view.h / 2 - y * view.s };
    }

    function wrapTime() {
      const span = 2 * WORLD_HALF_W / state.mach;
      while (state.mach * state.t > WORLD_HALF_W) state.t -= span;
      while (state.mach * state.t < -WORLD_HALF_W) state.t += span;
    }

    function rate() {
      return Math.max(1, (2 * WORLD_HALF_W / state.mach) / 10);
    }

    function setMach(v, why) {
      const old = state.mach;
      const xs = old * state.t;
      state.mach = Math.round(clampMach(v) * 100) / 100;
      state.t = xs / state.mach;
      mach.value = String(state.mach);
      machOut.textContent = state.mach.toFixed(2);
      if (why) say(why);
      draw();
    }

    function compute() {
      const m = state.mach;
      const tip = { x: emitterX(m, state.t), y: 0 };
      const roots = retardedTimes({ mach: m, t: state.t, listener: state.listener });
      return { m: m, tip: tip, roots: roots };
    }

    function updateReadout(c) {
      const m = state.mach;
      const reg = regime(m);
      vRegime.textContent = reg + ' (M = ' + m.toFixed(2) + ')';
      if (reg === 'subsonic') {
        vAngle.textContent = 'none, no cone below M = 1';
      } else {
        vAngle.textContent = machAngleDeg(m).toFixed(2) + ' deg (sin mu = 1/M = ' + (1 / m).toFixed(3) + ')';
      }
      vAxial.textContent = reg === 'subsonic'
        ? 'ahead ' + dopplerAxial(m, true).toFixed(3) + 'x, behind ' + dopplerAxial(m, false).toFixed(3) + 'x'
        : (reg === 'sonic' ? 'ahead unbounded (shock plane), behind 0.500x'
          : 'ahead silent until the cone arrives, behind ' + dopplerAxial(m, false).toFixed(3) + 'x');
      vPitch.textContent = describeListener(m, c.roots, F0);
    }

    function draw() {
      const c = compute();
      updateReadout(c);
      const m = c.m;
      ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
      ctx.clearRect(0, 0, view.w, view.h);
      ctx.fillStyle = '#0a1020';
      ctx.fillRect(0, 0, view.w, view.h);
      ctx.strokeStyle = 'rgba(148,163,184,0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let gx = -WORLD_HALF_W; gx <= WORLD_HALF_W; gx += 2) {
        const p = toPx(gx, 0);
        ctx.moveTo(p.x, 0);
        ctx.lineTo(p.x, view.h);
      }
      ctx.moveTo(0, view.h / 2);
      ctx.lineTo(view.w, view.h / 2);
      ctx.stroke();

      const fronts = wavefronts({ mach: m, t: state.t, period: PERIOD, maxRadius: MAX_R });
      ctx.lineWidth = 1.5;
      fronts.forEach((f) => {
        const cp = toPx(f.cx, f.cy);
        const alpha = Math.max(0.12, 1 - f.r / 16);
        ctx.strokeStyle = 'rgba(56,189,248,' + alpha.toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(cp.x, cp.y, f.r * view.s, 0, Math.PI * 2);
        ctx.stroke();
      });

      const edges = machConeEdges(m, c.tip);
      const tp = toPx(c.tip.x, c.tip.y);
      if (edges) {
        const len = 40 * view.s;
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        if (regime(m) === 'sonic') {
          ctx.moveTo(tp.x, 0);
          ctx.lineTo(tp.x, view.h);
        } else {
          ctx.moveTo(tp.x, tp.y);
          ctx.lineTo(tp.x + edges.upper.x * len, tp.y - edges.upper.y * len);
          ctx.moveTo(tp.x, tp.y);
          ctx.lineTo(tp.x + edges.lower.x * len, tp.y - edges.lower.y * len);
        }
        ctx.stroke();
        if (regime(m) === 'supersonic') {
          ctx.fillStyle = '#fde68a';
          fronts.forEach((f) => {
            if (f.r < 0.4) return;
            const t2 = tangentPoints(m, f);
            [t2.upper, t2.lower].forEach((q) => {
              const qp = toPx(q.x, q.y);
              ctx.beginPath();
              ctx.arc(qp.x, qp.y, 2, 0, Math.PI * 2);
              ctx.fill();
            });
          });
          ctx.strokeStyle = '#fde68a';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(tp.x, tp.y, 36, Math.PI - edges.mu, Math.PI + edges.mu, false);
          ctx.stroke();
        }
      }

      // source
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(tp.x, tp.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(tp.x + 8, tp.y);
      ctx.lineTo(tp.x + 22, tp.y);
      ctx.lineTo(tp.x + 17, tp.y - 4);
      ctx.moveTo(tp.x + 22, tp.y);
      ctx.lineTo(tp.x + 17, tp.y + 4);
      ctx.stroke();

      // listener
      const lp = toPx(state.listener.x, state.listener.y);
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(lp.x, lp.y, 9, 0, Math.PI * 2);
      ctx.moveTo(lp.x - 13, lp.y);
      ctx.lineTo(lp.x + 13, lp.y);
      ctx.moveTo(lp.x, lp.y - 13);
      ctx.lineTo(lp.x, lp.y + 13);
      ctx.stroke();
      ctx.fillStyle = '#fb923c';
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillText('L', lp.x + 12, lp.y - 12);

      ctx.font = '13px system-ui, sans-serif';
      let label = 'M = ' + m.toFixed(2);
      if (regime(m) === 'supersonic') label += '   mu = ' + machAngleDeg(m).toFixed(1) + ' deg';
      else if (regime(m) === 'sonic') label += '   mu = 90.0 deg (shock plane)';
      else label += '   subsonic, no cone';
      ctx.fillStyle = 'rgba(10,16,32,0.88)';
      ctx.fillRect(4, 4, ctx.measureText(label).width + 12, 24);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(label, 10, 21);
      if (opt.onFrame) opt.onFrame(c);
    }

    function announceRegime() {
      const reg = regime(state.mach);
      if (reg === state.lastRegime) return;
      state.lastRegime = reg;
      const msg = reg === 'supersonic'
        ? 'Supersonic, Mach ' + state.mach.toFixed(2) + ': a Mach cone forms with half angle ' + machAngleDeg(state.mach).toFixed(1) + ' degrees.'
        : (reg === 'sonic' ? 'Sonic, Mach 1: wavefronts pile onto one plane at the source.'
          : 'Subsonic, Mach ' + state.mach.toFixed(2) + ': no cone, waves bunch up ahead of the source.');
      say(msg);
    }

    function tick(now) {
      raf = 0;
      if (!state.playing) return;
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now;
      state.t += dt * rate();
      wrapTime();
      draw();
      raf = global.requestAnimationFrame(tick);
    }

    function setPlaying(on) {
      state.playing = on;
      playBtn.textContent = on ? 'Pause' : 'Play';
      playBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      last = 0;
      if (on && !raf) raf = global.requestAnimationFrame(tick);
      say(on ? 'Playing.' : 'Paused.');
    }

    function moveListener(x, y, silent) {
      state.listener.x = Math.max(-7.8, Math.min(7.8, x));
      const lim = Math.max(0.5, view.halfH - 0.3);
      state.listener.y = Math.max(-lim, Math.min(lim, y));
      lx.value = String(state.listener.x);
      ly.value = String(state.listener.y);
      draw();
      const now = Date.now();
      if (!silent && now - announceAt > 400) {
        announceAt = now;
        say('Listener at x ' + state.listener.x.toFixed(1) + ', y ' + state.listener.y.toFixed(1) + '. ' +
          describeListener(state.mach, compute().roots, F0));
      }
    }

    function restart() {
      state.t = -WORLD_HALF_W / state.mach;
      draw();
      say('Restarted from the left edge.');
    }

    mach.addEventListener('input', () => {
      setMach(Number(mach.value));
      announceRegime();
    });
    lx.addEventListener('input', () => moveListener(Number(lx.value), state.listener.y));
    ly.addEventListener('input', () => moveListener(state.listener.x, Number(ly.value)));
    playBtn.addEventListener('click', () => setPlaying(!state.playing));
    stepBtn.addEventListener('click', () => {
      if (state.playing) setPlaying(false);
      state.t += 0.5;
      wrapTime();
      draw();
      say('Stepped half a time unit.');
    });
    restartBtn.addEventListener('click', restart);
    Array.prototype.forEach.call(form.querySelectorAll('.mcw-preset'), (b) => {
      b.addEventListener('click', () => {
        setMach(Number(b.getAttribute('data-mach')));
        state.lastRegime = '';
        announceRegime();
      });
    });
    form.addEventListener('submit', (e) => e.preventDefault());

    canvas.addEventListener('keydown', (e) => {
      const fine = e.shiftKey;
      const step = fine ? 0.05 : 0.25;
      let used = true;
      switch (e.key) {
        case 'ArrowLeft': moveListener(state.listener.x - step, state.listener.y); break;
        case 'ArrowRight': moveListener(state.listener.x + step, state.listener.y); break;
        case 'ArrowUp': moveListener(state.listener.x, state.listener.y + step); break;
        case 'ArrowDown': moveListener(state.listener.x, state.listener.y - step); break;
        case '+': case '=': case 'PageUp':
          setMach(state.mach + (fine ? 0.05 : 0.1)); announceRegime(); break;
        case '-': case '_': case 'PageDown':
          setMach(state.mach - (fine ? 0.05 : 0.1)); announceRegime(); break;
        case ' ': setPlaying(!state.playing); break;
        case 'n': case 'N': stepBtn.click(); break;
        case 'r': case 'R': restart(); break;
        default: used = false;
      }
      if (used) e.preventDefault();
    });

    let dragging = false;
    function pointerToWorld(e) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) - rect.width / 2) / (rect.width / (2 * WORLD_HALF_W)),
        y: -((e.clientY - rect.top) - rect.height / 2) / (rect.width / (2 * WORLD_HALF_W))
      };
    }
    canvas.addEventListener('pointerdown', (e) => {
      dragging = true;
      if (canvas.setPointerCapture) {
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      }
      canvas.focus();
      const p = pointerToWorld(e);
      moveListener(p.x, p.y, true);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const p = pointerToWorld(e);
      moveListener(p.x, p.y, true);
    });
    const endDrag = () => {
      if (dragging) {
        dragging = false;
        say('Listener placed. ' + describeListener(state.mach, compute().roots, F0));
      }
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    let resizeTimer = 0;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        layout();
        draw();
      }, 80);
    };
    global.addEventListener('resize', onResize);

    layout();
    machOut.textContent = state.mach.toFixed(2);
    draw();
    announceRegime();
    if (state.playing) raf = global.requestAnimationFrame(tick);

    return {
      state: state,
      setMach: setMach,
      setPlaying: setPlaying,
      restart: restart,
      moveListener: moveListener,
      draw: draw,
      destroy: function () {
        global.removeEventListener('resize', onResize);
        if (raf) global.cancelAnimationFrame(raf);
        raf = 0;
        state.playing = false;
      }
    };
  }

  const API = {
    C, MACH_MIN, MACH_MAX, mulberry32, clampMach, regime, machAngle, machAngleDeg, machFromAngle,
    dopplerFactor, dopplerAxial, emitterX, retardedTimes, wavefronts, machConeEdges, tangentPoints,
    distanceToConeLine, insideCone, describeListener, mount
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof window !== 'undefined') {
    window.MachConeWavefront = API;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
