/**
 * Maxwell-Boltzmann Ideal-Gas Lab
 * Event-driven 2D elastic hard-disk gas in a box with a spatial-hash broad
 * phase, compared live against the 2D Maxwell-Boltzmann speed distribution
 *     f(v) = (m v / kT) exp(-m v^2 / (2 kT))
 * ArcadeVerse - Pure Vanilla JavaScript, no libraries.
 *
 * Layers (kept apart so the engine is testable under node):
 *   rng / theory   - mulberry32, f(v), its exact CDF, binned expectation, TV distance
 *   gas engine     - disks, exact pair/wall event times, elastic resolution
 *   mount          - gas canvas, histogram canvas, controls, keyboard, aria-live status
 *
 * Physics
 *   Disks of radius r and masses m_i move freely between events. The next event
 *   is the earliest of (a) a pair reaching centre distance r_i + r_j, solved
 *   exactly from |d + w t| = R, and (b) a disk touching a wall. The simulation
 *   jumps to that instant, resolves it, and repeats until the frame time is
 *   used. Pair collisions exchange impulse J along the line of centres
 *       J = 2 m_i m_j / (m_i + m_j) * ((v_i - v_j) . n)
 *   so momentum and kinetic energy are conserved per collision. Wall hits flip
 *   the normal velocity component, so kinetic energy is conserved overall
 *   (momentum is not, the walls absorb it).
 *
 *   In 2D the mean kinetic energy per disk is kT, so the temperature used for
 *   the theory curve is kT = (total KE) / N, which the dynamics conserve.
 *   Then <v^2> = 2 kT / m and <v> = sqrt(pi kT / (2 m)), i.e.
 *   <v> / sqrt(<v^2>) = sqrt(pi) / 2 = 0.8862 in equilibrium (exactly 1 when
 *   every disk starts at the same speed).
 *
 * Broad phase
 *   Once per step() a spatial hash (cell size 2 r_max + margin) lists candidate
 *   pairs. The margin is 2 * vb * dt where vb = sqrt(2 KE_total / m_min) bounds
 *   any single speed, so no pair that can touch within dt is missed.
 */

(function (global) {
  'use strict';

  // ------------------------------------------------------------- rng

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ------------------------------------------------------------- theory

  /** 2D Maxwell-Boltzmann speed density. */
  function mbPdf(v, m, kT) {
    if (v < 0) return 0;
    return (m * v / kT) * Math.exp(-m * v * v / (2 * kT));
  }

  /** Exact CDF: P(speed <= v) = 1 - exp(-m v^2 / 2kT). */
  function mbCdf(v, m, kT) {
    if (v <= 0) return 0;
    return 1 - Math.exp(-m * v * v / (2 * kT));
  }

  /** Probability mass of each of nbins equal bins on [0, vmax]. */
  function mbBinProbabilities(nbins, vmax, m, kT) {
    const out = new Array(nbins);
    const w = vmax / nbins;
    for (let i = 0; i < nbins; i++) out[i] = mbCdf((i + 1) * w, m, kT) - mbCdf(i * w, m, kT);
    return out;
  }

  /** Normalised histogram (fractions, overflow above vmax is dropped from the numerator but counted in n). */
  function speedHistogram(vx, vy, nbins, vmax) {
    const h = new Array(nbins).fill(0);
    const n = vx.length;
    for (let i = 0; i < n; i++) {
      const s = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]);
      let b = Math.floor(s / vmax * nbins);
      if (b >= nbins) b = nbins - 1;
      h[b] += 1 / n;
    }
    return h;
  }

  /** Total variation distance 0.5 * sum |p - q| between two bin vectors. */
  function totalVariation(p, q) {
    let s = 0;
    for (let i = 0; i < p.length; i++) s += Math.abs(p[i] - q[i]);
    return s / 2;
  }

  // ------------------------------------------------------------- gas engine

  function createGas(opts) {
    const o = opts || {};
    const rand = mulberry32(o.seed === undefined ? 2397 : o.seed);
    const n = o.n || 150;
    const W = o.width || 1.6;
    const H = o.height || 1;
    const r = o.radius || 0.022;
    const speed = o.speed === undefined ? 1 : o.speed;
    const mass = o.mass || 1;
    const x = new Float64Array(n), y = new Float64Array(n);
    const vx = new Float64Array(n), vy = new Float64Array(n);
    const m = new Float64Array(n), rad = new Float64Array(n);

    // Jittered grid start: guaranteed non-overlapping while still looking random.
    const cols = Math.ceil(Math.sqrt(n * W / H));
    const rows = Math.ceil(n / cols);
    const cw = (W - 2 * r) / cols, ch = (H - 2 * r) / rows;
    if (Math.min(cw, ch) < 2 * r * 1.0001) throw new Error('gas too dense for grid placement');
    const slackX = cw - 2 * r, slackY = ch - 2 * r;
    for (let i = 0; i < n; i++) {
      const cx = i % cols, cy = Math.floor(i / cols);
      x[i] = r + cx * cw + r + rand() * slackX;
      y[i] = r + cy * ch + r + rand() * slackY;
      m[i] = o.masses ? o.masses[i] : mass;
      rad[i] = o.radii ? o.radii[i] : r;
      let th = rand() * Math.PI * 2;
      let sp = speed;
      if (o.speeds) sp = o.speeds[i];
      vx[i] = Math.cos(th) * sp;
      vy[i] = Math.sin(th) * sp;
    }
    // Remove net drift, then rescale to restore the requested total energy.
    if (o.zeroDrift !== false && !o.speeds) {
      let px = 0, py = 0, mt = 0;
      for (let i = 0; i < n; i++) { px += m[i] * vx[i]; py += m[i] * vy[i]; mt += m[i]; }
      for (let i = 0; i < n; i++) { vx[i] -= px / mt; vy[i] -= py / mt; }
      let ke = 0;
      for (let i = 0; i < n; i++) ke += 0.5 * m[i] * (vx[i] * vx[i] + vy[i] * vy[i]);
      let want = 0;
      for (let i = 0; i < n; i++) want += 0.5 * m[i] * speed * speed;
      const k = ke > 0 ? Math.sqrt(want / ke) : 1;
      for (let i = 0; i < n; i++) { vx[i] *= k; vy[i] *= k; }
    }

    return {
      n, W, H, r, x, y, vx, vy, m, rad,
      time: 0, collisions: 0, wallHits: 0, steps: 0, lastPairCount: 0
    };
  }

  function kineticEnergy(g) {
    let ke = 0;
    for (let i = 0; i < g.n; i++) ke += 0.5 * g.m[i] * (g.vx[i] * g.vx[i] + g.vy[i] * g.vy[i]);
    return ke;
  }

  function momentum(g) {
    let px = 0, py = 0;
    for (let i = 0; i < g.n; i++) { px += g.m[i] * g.vx[i]; py += g.m[i] * g.vy[i]; }
    return { x: px, y: py };
  }

  /** Mean kinetic energy per disk = kT in 2D. */
  function temperature(g) {
    return kineticEnergy(g) / g.n;
  }

  function speedsOf(g) {
    const s = new Float64Array(g.n);
    for (let i = 0; i < g.n; i++) s[i] = Math.sqrt(g.vx[i] * g.vx[i] + g.vy[i] * g.vy[i]);
    return s;
  }

  /** Smallest centre distance minus contact distance over all pairs (negative = overlap). */
  function minGap(g) {
    let best = Infinity;
    for (let i = 0; i < g.n; i++) {
      for (let j = i + 1; j < g.n; j++) {
        const dx = g.x[j] - g.x[i], dy = g.y[j] - g.y[i];
        const gap = Math.sqrt(dx * dx + dy * dy) - (g.rad[i] + g.rad[j]);
        if (gap < best) best = gap;
      }
    }
    return best;
  }

  /**
   * Elastic collision of disks i and j along the line of centres. Returns false
   * (and changes nothing) when the pair is not approaching.
   */
  function collidePair(g, i, j) {
    let nx = g.x[j] - g.x[i], ny = g.y[j] - g.y[i];
    const d = Math.sqrt(nx * nx + ny * ny);
    if (d === 0) return false;
    nx /= d; ny /= d;
    const rel = (g.vx[i] - g.vx[j]) * nx + (g.vy[i] - g.vy[j]) * ny;
    if (rel <= 0) return false;
    const J = 2 * g.m[i] * g.m[j] / (g.m[i] + g.m[j]) * rel;
    g.vx[i] -= J / g.m[i] * nx; g.vy[i] -= J / g.m[i] * ny;
    g.vx[j] += J / g.m[j] * nx; g.vy[j] += J / g.m[j] * ny;
    return true;
  }

  /** Time until disks i and j touch, or Infinity. 0 if already overlapping and closing. */
  function pairTime(g, i, j) {
    const dx = g.x[j] - g.x[i], dy = g.y[j] - g.y[i];
    const wx = g.vx[j] - g.vx[i], wy = g.vy[j] - g.vy[i];
    const b = dx * wx + dy * wy;
    if (b >= 0) return Infinity;
    const R = g.rad[i] + g.rad[j];
    const a = wx * wx + wy * wy;
    const c = dx * dx + dy * dy - R * R;
    if (c <= 0) return 0;
    const disc = b * b - a * c;
    if (disc < 0) return Infinity;
    // Numerically stable root: t = c / (-b + sqrt(disc))
    return c / (-b + Math.sqrt(disc));
  }

  function wallTime(g, i) {
    let t = Infinity;
    const ri = g.rad[i];
    if (g.vx[i] > 0) t = Math.min(t, (g.W - ri - g.x[i]) / g.vx[i]);
    else if (g.vx[i] < 0) t = Math.min(t, (ri - g.x[i]) / g.vx[i]);
    if (g.vy[i] > 0) t = Math.min(t, (g.H - ri - g.y[i]) / g.vy[i]);
    else if (g.vy[i] < 0) t = Math.min(t, (ri - g.y[i]) / g.vy[i]);
    return t < 0 ? 0 : t;
  }

  /** Spatial hash broad phase. Returns a flat Int32Array [i0, j0, i1, j1, ...] of candidate pairs. */
  function candidatePairs(g, margin) {
    let rmax = 0;
    for (let i = 0; i < g.n; i++) if (g.rad[i] > rmax) rmax = g.rad[i];
    const cs = 2 * rmax + margin;
    const nx = Math.max(1, Math.floor(g.W / cs)), ny = Math.max(1, Math.floor(g.H / cs));
    const cellW = g.W / nx, cellH = g.H / ny;
    const head = new Int32Array(nx * ny).fill(-1);
    const next = new Int32Array(g.n);
    const cellOf = new Int32Array(g.n);
    for (let i = 0; i < g.n; i++) {
      const cx = Math.min(nx - 1, Math.max(0, Math.floor(g.x[i] / cellW)));
      const cy = Math.min(ny - 1, Math.max(0, Math.floor(g.y[i] / cellH)));
      const c = cy * nx + cx;
      cellOf[i] = c;
      next[i] = head[c];
      head[c] = i;
    }
    const out = [];
    // The cell must be at least cs wide for a one-cell neighbourhood to be sufficient.
    for (let cy = 0; cy < ny; cy++) {
      for (let cx = 0; cx < nx; cx++) {
        for (let i = head[cy * nx + cx]; i !== -1; i = next[i]) {
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              const ax = cx + dx, ay = cy + dy;
              if (ax < 0 || ay < 0 || ax >= nx || ay >= ny) continue;
              for (let j = head[ay * nx + ax]; j !== -1; j = next[j]) {
                if (j > i) out.push(i, j);
              }
            }
          }
        }
      }
    }
    return Int32Array.from(out);
  }

  function advance(g, t) {
    if (t <= 0) return;
    for (let i = 0; i < g.n; i++) { g.x[i] += g.vx[i] * t; g.y[i] += g.vy[i] * t; }
    g.time += t;
  }

  /**
   * Advance the gas by dt of simulated time, event by event. Returns the number
   * of events processed (pair + wall).
   */
  function step(g, dt) {
    let mmin = Infinity;
    for (let i = 0; i < g.n; i++) if (g.m[i] < mmin) mmin = g.m[i];
    const vb = Math.sqrt(2 * kineticEnergy(g) / mmin);
    // Margin holds for the whole step because no speed can exceed vb.
    const pairs = candidatePairs(g, 2 * vb * dt);
    g.lastPairCount = pairs.length / 2;
    let remaining = dt;
    let events = 0;
    const cap = 200 * g.n + 1000;
    while (remaining > 0 && events < cap) {
      let tBest = Infinity, kind = 0, a = -1, b = -1;
      for (let p = 0; p < pairs.length; p += 2) {
        const t = pairTime(g, pairs[p], pairs[p + 1]);
        if (t < tBest) { tBest = t; kind = 1; a = pairs[p]; b = pairs[p + 1]; }
      }
      for (let i = 0; i < g.n; i++) {
        const t = wallTime(g, i);
        if (t < tBest) { tBest = t; kind = 2; a = i; }
      }
      if (tBest > remaining) { advance(g, remaining); remaining = 0; break; }
      advance(g, tBest);
      remaining -= tBest;
      events++;
      if (kind === 1) {
        collidePair(g, a, b);
        g.collisions++;
      } else {
        const ri = g.rad[a];
        if ((g.vx[a] > 0 && g.x[a] >= g.W - ri - 1e-12) || (g.vx[a] < 0 && g.x[a] <= ri + 1e-12)) {
          g.vx[a] = -g.vx[a];
          g.x[a] = Math.min(g.W - ri, Math.max(ri, g.x[a]));
        }
        if ((g.vy[a] > 0 && g.y[a] >= g.H - ri - 1e-12) || (g.vy[a] < 0 && g.y[a] <= ri + 1e-12)) {
          g.vy[a] = -g.vy[a];
          g.y[a] = Math.min(g.H - ri, Math.max(ri, g.y[a]));
        }
        g.wallHits++;
      }
    }
    if (remaining > 0) advance(g, remaining); // event cap hit: drift the rest (pathological only)
    g.steps++;
    return events;
  }

  // ------------------------------------------------------------- UI

  function el(tag, attrs, text) {
    const e = document.createElement(tag);
    if (attrs) for (const k of Object.keys(attrs)) e.setAttribute(k, attrs[k]);
    if (text !== undefined) e.textContent = text;
    return e;
  }

  const NBINS = 28;
  const VMAX_FACTOR = 3.2; // histogram range in units of the initial speed
  const START_MODES = {
    same: { label: 'All disks at one speed' },
    hotcold: { label: 'Half still, half fast' }
  };

  function mount(container, options) {
    const opts = options || {};
    const reduce = typeof opts.reducedMotion === 'boolean'
      ? opts.reducedMotion
      : !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);

    const S = {
      gas: null, running: !reduce, mode: 'same', n: 150, seedCounter: 0, rate: 1,
      ema: null, relaxedAnnounced: false, v0: 1, vmax: VMAX_FACTOR, kT0: 0.5, tv: 1, ke0: 0, raf: 0, last: 0
    };

    container.classList.add('mbg-lab');
    container.textContent = '';

    const title = el('h2', { class: 'mbg-title' }, 'Maxwell-Boltzmann Ideal-Gas Lab');
    const intro = el('p', { class: 'mbg-intro' },
      'Hard disks bounce elastically in a box. Every disk starts at the same speed, yet random collisions that conserve momentum and energy reshape the speeds ' +
      'into the Maxwell-Boltzmann curve f(v) = (m v / kT) exp(-m v^2 / 2kT) drawn over the histogram.');

    const form = el('form', { class: 'mbg-controls', 'aria-label': 'Gas controls' });
    form.addEventListener('submit', (e) => e.preventDefault());
    const mkBtn = (txt, id) => el('button', { type: 'button', class: 'mbg-btn', id: id }, txt);
    const bPlay = mkBtn(S.running ? 'Pause' : 'Play', 'mbg-play');
    bPlay.setAttribute('aria-pressed', S.running ? 'true' : 'false');
    const bStep = mkBtn('Advance 1 s', 'mbg-step');
    const bReset = mkBtn('Reset', 'mbg-reset');
    const bSay = mkBtn('Read status', 'mbg-say');

    const modeWrap = el('label', { class: 'mbg-field', for: 'mbg-mode' });
    modeWrap.appendChild(el('span', null, 'Start'));
    const modeSel = el('select', { id: 'mbg-mode' });
    Object.keys(START_MODES).forEach((k) => modeSel.appendChild(el('option', { value: k }, START_MODES[k].label)));
    modeWrap.appendChild(modeSel);

    const nWrap = el('label', { class: 'mbg-field mbg-range', for: 'mbg-n' });
    const nText = el('span', null, 'Disks: 150');
    nWrap.appendChild(nText);
    const nRange = el('input', { id: 'mbg-n', type: 'range', min: '40', max: '300', step: '10', value: '150' });
    nWrap.appendChild(nRange);

    const rateWrap = el('label', { class: 'mbg-field mbg-range', for: 'mbg-rate' });
    const rateText = el('span', null, 'Speed: 1.0x');
    rateWrap.appendChild(rateText);
    const rateRange = el('input', { id: 'mbg-rate', type: 'range', min: '0.25', max: '4', step: '0.25', value: '1' });
    rateWrap.appendChild(rateRange);

    [bPlay, bStep, bReset, bSay, modeWrap, nWrap, rateWrap].forEach((c) => form.appendChild(c));

    const help = el('p', { class: 'mbg-help', id: 'mbg-help' },
      'Keys (focus either canvas): Space plays or pauses, S advances 1 second, R resets, A reads the status, plus and minus change the speed.');

    const views = el('div', { class: 'mbg-views' });
    const fig1 = el('figure', { class: 'mbg-fig' });
    const boxCanvas = el('canvas', {
      class: 'mbg-canvas mbg-canvas-box', id: 'mbg-box', tabindex: '0', role: 'application',
      'aria-label': 'Gas box with colliding disks, colour shows speed', 'aria-describedby': 'mbg-help'
    });
    fig1.appendChild(boxCanvas);
    fig1.appendChild(el('figcaption', null, 'Gas box (colour = speed, slow cool to fast warm)'));
    const fig2 = el('figure', { class: 'mbg-fig' });
    const histCanvas = el('canvas', {
      class: 'mbg-canvas mbg-canvas-hist', id: 'mbg-hist', tabindex: '0', role: 'application',
      'aria-label': 'Speed histogram with Maxwell-Boltzmann curve', 'aria-describedby': 'mbg-help'
    });
    fig2.appendChild(histCanvas);
    fig2.appendChild(el('figcaption', null, 'Speed histogram (smoothed over time) and f(v)'));
    views.appendChild(fig1);
    views.appendChild(fig2);

    const stats = el('dl', { class: 'mbg-stats' });
    const statEls = {};
    [['time', 'Time'], ['coll', 'Collisions per disk'], ['kT', 'kT (mean KE per disk)'], ['drift', 'Energy drift'],
      ['ratio', 'Mean speed / rms speed'], ['tv', 'Distance to theory (TV)']].forEach((s) => {
      const box = el('div', { class: 'mbg-stat' });
      box.appendChild(el('dt', null, s[1]));
      const dd = el('dd', null, '-');
      box.appendChild(dd);
      stats.appendChild(box);
      statEls[s[0]] = dd;
    });

    const status = el('p', { class: 'mbg-status', role: 'status', 'aria-live': 'polite' });
    container.appendChild(title);
    container.appendChild(intro);
    container.appendChild(form);
    container.appendChild(help);
    container.appendChild(views);
    container.appendChild(stats);
    container.appendChild(status);

    const fmt = (v, d) => v.toFixed(d === undefined ? 2 : d);

    function reset() {
      const n = S.n;
      const seed = 2397 + S.seedCounter;
      const speeds = S.mode === 'hotcold'
        ? Array.from({ length: n }, (_, i) => (i % 2 === 0 ? 0 : Math.SQRT2))
        : null;
      S.gas = createGas({ n, seed, speed: 1, speeds, radius: Math.sqrt(0.15 * 1.6 / (Math.PI * n)) });
      S.v0 = 1;
      S.vmax = VMAX_FACTOR;
      S.ke0 = kineticEnergy(S.gas);
      S.ema = null;
      S.relaxedAnnounced = false;
      S.tv = 1;
      refreshStats();
      draw();
      status.textContent = 'Reset: ' + n + ' disks, ' + START_MODES[S.mode].label.toLowerCase() + '.';
    }

    function observe(update) {
      const g = S.gas;
      const h = speedHistogram(g.vx, g.vy, NBINS, S.vmax * S.v0);
      if (!S.ema) S.ema = h.slice();
      else if (update) {
        // Called once per 1/120 s sub-step: tau = 1 / (120 * 0.015) = about 0.55 s.
        const k = 0.015;
        for (let i = 0; i < NBINS; i++) S.ema[i] += k * (h[i] - S.ema[i]);
      }
      const kT = temperature(g);
      const theory = mbBinProbabilities(NBINS, S.vmax * S.v0, g.m[0], kT);
      S.tv = totalVariation(S.ema, theory);
      return { h, kT, theory };
    }

    function refreshStats() {
      const g = S.gas;
      const o = observe(false);
      let s1 = 0, s2 = 0;
      for (let i = 0; i < g.n; i++) {
        const sp = Math.sqrt(g.vx[i] * g.vx[i] + g.vy[i] * g.vy[i]);
        s1 += sp; s2 += sp * sp;
      }
      statEls.time.textContent = fmt(g.time) + ' s';
      statEls.coll.textContent = fmt(2 * g.collisions / g.n, 1);
      statEls.kT.textContent = fmt(o.kT, 4);
      statEls.drift.textContent = (Math.abs(kineticEnergy(g) / S.ke0 - 1)).toExponential(1);
      statEls.ratio.textContent = fmt((s1 / g.n) / Math.sqrt(s2 / g.n), 3) + ' (equilibrium 0.886)';
      statEls.tv.textContent = fmt(S.tv, 3);
      if (!S.relaxedAnnounced && g.time > 1 && S.tv < 0.08) {
        S.relaxedAnnounced = true;
        status.textContent = 'The speed histogram now matches the Maxwell-Boltzmann curve (distance ' + fmt(S.tv, 3) + ').';
      }
      return o;
    }

    function sizeCanvas(c, wCss, hCss) {
      const dpr = Math.min(2, global.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(wCss * dpr)), h = Math.max(1, Math.round(hCss * dpr));
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      const ctx = c.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return ctx;
    }

    function drawBox(o) {
      const g = S.gas;
      const wCss = boxCanvas.clientWidth || 400;
      const hCss = wCss * g.H / g.W;
      boxCanvas.style.height = hCss + 'px';
      const ctx = sizeCanvas(boxCanvas, wCss, hCss);
      const sc = wCss / g.W;
      ctx.fillStyle = '#0b1220';
      ctx.fillRect(0, 0, wCss, hCss);
      for (let i = 0; i < g.n; i++) {
        const sp = Math.sqrt(g.vx[i] * g.vx[i] + g.vy[i] * g.vy[i]);
        const u = Math.min(1, sp / (2.2 * S.v0));
        ctx.fillStyle = 'hsl(' + Math.round(210 - 190 * u) + ',85%,' + Math.round(52 + 8 * u) + '%)';
        ctx.beginPath();
        ctx.arc(g.x[i] * sc, g.y[i] * sc, g.rad[i] * sc, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawHist(o) {
      const wCss = histCanvas.clientWidth || 400;
      const hCss = Math.max(180, Math.min(320, wCss * 0.625));
      histCanvas.style.height = hCss + 'px';
      const ctx = sizeCanvas(histCanvas, wCss, hCss);
      const g = S.gas;
      const padL = 38, padR = 10, padT = 12, padB = 30;
      const pw = wCss - padL - padR, ph = hCss - padT - padB;
      const vmax = S.vmax * S.v0;
      const bw = vmax / NBINS;
      const kT = o.kT, m = g.m[0];
      const peak = mbPdf(Math.sqrt(kT / m), m, kT);
      const yMax = peak * 2.2;
      ctx.fillStyle = '#0b1220';
      ctx.fillRect(0, 0, wCss, hCss);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, padT); ctx.lineTo(padL, padT + ph); ctx.lineTo(padL + pw, padT + ph);
      ctx.stroke();
      const X = (v) => padL + v / vmax * pw;
      const Y = (d) => padT + ph - Math.min(1, d / yMax) * ph;
      // Bars (time-smoothed density), clipped at the top with a marker.
      ctx.fillStyle = 'rgba(56,189,248,0.55)';
      for (let i = 0; i < NBINS; i++) {
        const dens = S.ema[i] / bw;
        const y = Y(dens);
        ctx.fillRect(X(i * bw) + 1, y, Math.max(1, pw / NBINS - 2), padT + ph - y);
        if (dens > yMax) {
          ctx.fillStyle = '#fde047';
          ctx.fillRect(X(i * bw) + 1, padT, Math.max(1, pw / NBINS - 2), 3);
          ctx.fillStyle = 'rgba(56,189,248,0.55)';
        }
      }
      // Theory curve.
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let k = 0; k <= 160; k++) {
        const v = vmax * k / 160;
        const px = X(v), py = Y(mbPdf(v, m, kT));
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
      // Axes labels.
      ctx.fillStyle = '#a8b3c7';
      ctx.font = '11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('speed v', padL + pw / 2, hCss - 6);
      for (let k = 0; k <= 3; k++) {
        const v = vmax * k / 3;
        ctx.fillText(v.toFixed(1), X(v), padT + ph + 14);
      }
      ctx.save();
      ctx.translate(12, padT + ph / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText('density f(v)', 0, 0);
      ctx.restore();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#facc15';
      ctx.fillText('f(v)', padL + 8, padT + 12);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillText('simulated', padL + 44, padT + 12);
    }

    function draw() {
      const o = refreshStats();
      drawBox(o);
      drawHist(o);
    }

    function advanceBy(simSeconds) {
      const g = S.gas;
      const sub = 1 / 120;
      let left = simSeconds;
      while (left > 1e-12) {
        const d = Math.min(sub, left);
        step(g, d);
        observe(true);
        left -= d;
      }
    }

    function frame(ts) {
      S.raf = 0;
      if (!S.running) return;
      const dtWall = S.last ? Math.min(0.05, (ts - S.last) / 1000) : 1 / 60;
      S.last = ts;
      advanceBy(dtWall * S.rate);
      draw();
      S.raf = global.requestAnimationFrame(frame);
    }

    function setRunning(on) {
      S.running = on;
      bPlay.textContent = on ? 'Pause' : 'Play';
      bPlay.setAttribute('aria-pressed', on ? 'true' : 'false');
      S.last = 0;
      if (on && !S.raf && global.requestAnimationFrame) S.raf = global.requestAnimationFrame(frame);
      if (!on && S.raf) { global.cancelAnimationFrame(S.raf); S.raf = 0; }
    }

    function say() {
      const g = S.gas;
      status.textContent = 'Time ' + fmt(g.time) + ' s, ' + fmt(2 * g.collisions / g.n, 1) + ' collisions per disk, distance to the Maxwell-Boltzmann curve ' +
        fmt(S.tv, 3) + ', energy drift ' + Math.abs(kineticEnergy(g) / S.ke0 - 1).toExponential(1) + '.';
    }

    function doAdvance() {
      advanceBy(1);
      draw();
      say();
    }

    bPlay.addEventListener('click', () => setRunning(!S.running));
    bStep.addEventListener('click', doAdvance);
    bReset.addEventListener('click', () => { S.seedCounter++; reset(); });
    bSay.addEventListener('click', say);
    modeSel.addEventListener('change', () => { S.mode = modeSel.value; reset(); });
    nRange.addEventListener('input', () => {
      S.n = parseInt(nRange.value, 10);
      nText.textContent = 'Disks: ' + S.n;
    });
    nRange.addEventListener('change', reset);
    rateRange.addEventListener('input', () => {
      S.rate = parseFloat(rateRange.value);
      rateText.textContent = 'Speed: ' + S.rate.toFixed(1) + 'x';
    });

    function onKey(e) {
      const k = e.key;
      if (k === ' ' || k === 'Spacebar') { e.preventDefault(); setRunning(!S.running); }
      else if (k === 's' || k === 'S') { e.preventDefault(); doAdvance(); }
      else if (k === 'r' || k === 'R') { e.preventDefault(); S.seedCounter++; reset(); }
      else if (k === 'a' || k === 'A') { e.preventDefault(); say(); }
      else if (k === '+' || k === '=') { e.preventDefault(); rateRange.value = String(Math.min(4, S.rate + 0.25)); rateRange.dispatchEvent(new Event('input')); }
      else if (k === '-' || k === '_') { e.preventDefault(); rateRange.value = String(Math.max(0.25, S.rate - 0.25)); rateRange.dispatchEvent(new Event('input')); }
    }
    boxCanvas.addEventListener('keydown', onKey);
    histCanvas.addEventListener('keydown', onKey);
    if (global.addEventListener) global.addEventListener('resize', () => { if (S.gas) draw(); });

    reset();
    if (S.running && global.requestAnimationFrame) S.raf = global.requestAnimationFrame(frame);
    else if (reduce) status.textContent = 'Reduced motion is on, so the gas is paused. Use Advance 1 s or Play to run it.';

    return {
      state: S,
      destroy: function () { setRunning(false); container.textContent = ''; container.classList.remove('mbg-lab'); }
    };
  }

  const API = {
    mulberry32, mbPdf, mbCdf, mbBinProbabilities, speedHistogram, totalVariation,
    createGas, step, collidePair, pairTime, wallTime, candidatePairs,
    kineticEnergy, momentum, temperature, speedsOf, minGap, mount
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof window !== 'undefined') {
    window.MaxwellBoltzmannGas = API;
  }
})(typeof window !== 'undefined' ? window : globalThis);
