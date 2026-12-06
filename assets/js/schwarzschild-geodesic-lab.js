/**
 * Schwarzschild Geodesic Lab
 * Null geodesics (light rays) around a non-rotating black hole, integrated with
 * RK4 in the orbit equation  u'' + u = (3/2) r_s u^2,  u = 1/r.
 * Shows photon-sphere capture, the critical impact parameter, weak-field
 * deflection and a ray-traced lensed starfield with an Einstein ring.
 * ArcadeVerse - Pure Vanilla JavaScript, no libraries.
 *
 * Layers (kept apart so the engine is testable under node):
 *   physics   - units, invariants, RK4 step, tracers, reference formulas
 *   lensing   - observer ray table, sky direction mapping, starfield renderer
 *   mount     - canvases, controls, keyboard, aria-live status
 *
 * Units
 *   Everything is in units of the Schwarzschild radius r_s = 2GM/c^2, so the
 *   horizon is r = 1 (u = 1) and G = c = 1 with M = 1/2. Conversions to GM/c^2
 *   multiply lengths by 2.
 *
 * Physics
 *   A photon with impact parameter b = L/E obeys, with w = du/dphi,
 *       w^2 + u^2 - u^3 = 1/b^2          (first integral, r_s = 1)
 *   whose derivative is u'' + u = 1.5 u^2. The photon sphere is the unstable
 *   circular orbit r = 1.5 r_s (u = 2/3), reached at b_crit = 3*sqrt(3)/2 r_s
 *   = 3*sqrt(3) GM/c^2. Rays with b < b_crit have no turning point and fall to
 *   the horizon; rays with b > b_crit turn at u_max < 2/3 and escape, bent by
 *   about 4GM/(c^2 b) = 2 r_s / b when b is large.
 *
 * Lensing geometry
 *   A static observer at radius D launches the backward ray at angle psi from
 *   the direction to the hole, so b = D sin(psi) / sqrt(1 - 1/D). The ray sweeps
 *   a total angle phiEnd about the hole before reaching infinity. The sky
 *   direction it sees is (sin(phiEnd) cos(chi), sin(phiEnd) sin(chi), cos(phiEnd))
 *   in a frame whose z axis points from the hole to the observer. With no
 *   gravity phiEnd = pi - psi and the map is the identity on the sky.
 *   Pixels with psi below the shadow angle asin(b_crit sqrt(1-1/D)/D) are
 *   captured and drawn black, exactly (this is the b < b_crit rule).
 */

(function (global) {
  'use strict';

  const RS = 1;
  const B_CRIT = 1.5 * Math.sqrt(3);          // 3*sqrt(3)/2 r_s
  const R_PHOTON = 1.5;                       // r_s
  const U_PHOTON = 2 / 3;
  const H_DEFAULT = 0.004;                    // RK4 step in phi
  const MAX_PHI = 50;                         // rays turning more than this are "orbiting"
  const TWO_PI = Math.PI * 2;

  // ------------------------------------------------------------- physics

  function accel(u) { return 1.5 * u * u - u; }

  function rk4(u, w, h) {
    const k1u = w;
    const k1w = accel(u);
    const k2u = w + 0.5 * h * k1w;
    const k2w = accel(u + 0.5 * h * k1u);
    const k3u = w + 0.5 * h * k2w;
    const k3w = accel(u + 0.5 * h * k2u);
    const k4u = w + h * k3w;
    const k4w = accel(u + h * k3u);
    return {
      u: u + (h / 6) * (k1u + 2 * k2u + 2 * k3u + k4u),
      w: w + (h / 6) * (k1w + 2 * k2w + 2 * k3w + k4w)
    };
  }

  /** Conserved quantity w^2 + u^2 - u^3 (equals 1/b^2). */
  function invariant(u, w) { return w * w + u * u - u * u * u; }

  /** Weak-field deflection 4GM/(c^2 b) = 2 r_s / b, radians. */
  function weakFieldDeflection(b) { return 2 * RS / b; }

  /** Second-order series 4GM/(c^2 b) + 15 pi G^2M^2/(4 c^4 b^2), i.e. 2/b + 15*pi/(16 b^2) with r_s = 1. */
  function secondOrderDeflection(b) { return 2 / b + (15 * Math.PI) / (16 * b * b); }

  /** Smallest positive root u_max of 1/b^2 - u^2 + u^3 = 0 (b > b_crit). */
  function turningU(b) {
    if (!(b > B_CRIT)) return null;
    const c = 1 / (b * b);
    let lo = 0;
    let hi = U_PHOTON;
    for (let i = 0; i < 200; i++) {
      const mid = 0.5 * (lo + hi);
      if (c - mid * mid + mid * mid * mid > 0) lo = mid; else hi = mid;
    }
    return 0.5 * (lo + hi);
  }

  /** Closest approach radius of a deflected ray, in r_s. */
  function periapsis(b) {
    const um = turningU(b);
    return um === null ? null : 1 / um;
  }

  /**
   * Independent reference for the total deflection of a ray from infinity:
   * alpha = 2 * Int_0^{u_max} du / sqrt(1/b^2 - u^2 + u^3) - pi, evaluated by
   * Gauss-Legendre quadrature after the substitution u = u_max (1 - s^2), which
   * removes the inverse-square-root singularity at the turning point. Valid for
   * b > b_crit only.
   */
  const GL_X = [0.1488743389816312, 0.4333953941292472, 0.6794095682990244, 0.8650633666889845, 0.9739065285171717];
  const GL_W = [0.2955242247147529, 0.2692667193099963, 0.2190863625159820, 0.1494513491505806, 0.0666713443086881];

  function referenceDeflection(b) {
    const um = turningU(b);
    if (um === null) return null;
    const p = um - 1;
    const q = um * p;
    const disc = p * p - 4 * q;
    const sq = Math.sqrt(disc);
    const u2 = (-p - sq) / 2;
    const u3 = (-p + sq) / 2;
    const g = (u) => (u - u2) * (u3 - u);
    const panels = 40;
    let sum = 0;
    for (let k = 0; k < panels; k++) {
      const a = k / panels;
      const bb = (k + 1) / panels;
      const mid = 0.5 * (a + bb);
      const half = 0.5 * (bb - a);
      for (let i = 0; i < 5; i++) {
        const s1 = mid + half * GL_X[i];
        const s2 = mid - half * GL_X[i];
        sum += half * GL_W[i] * (1 / Math.sqrt(g(um * (1 - s1 * s1))) + 1 / Math.sqrt(g(um * (1 - s2 * s2))));
      }
    }
    return 2 * 2 * Math.sqrt(um) * sum - Math.PI;
  }

  /**
   * Core tracer. Integrates (u, w) in phi from the given state until the ray
   * is captured (u >= 1), escapes (u back to 0 while moving outward) or sweeps
   * more than maxPhi radians (a ray hugging the photon sphere).
   * Returns { outcome, phi, steps, uMax, points? }. points hold {u, phi}.
   */
  function integrate(u0, w0, opts) {
    const o = opts || {};
    const h = o.h || H_DEFAULT;
    const maxPhi = o.maxPhi || MAX_PHI;
    const record = !!o.record;
    const every = o.every || 2;
    let u = u0;
    let w = w0;
    let phi = 0;
    let steps = 0;
    let uMax = u0;
    const points = record ? [{ u: u, phi: 0 }] : null;
    while (phi < maxPhi) {
      const next = rk4(u, w, h);
      steps++;
      if (next.u >= 1) {
        // Horizon crossing: linear interpolation in the step for the crossing phi.
        const f = (1 - u) / (next.u - u);
        const phiHit = phi + h * f;
        if (record) points.push({ u: 1, phi: phiHit });
        return { outcome: 'captured', phi: phiHit, steps: steps, uMax: Math.max(uMax, 1), points: points };
      }
      if (next.u <= 0 && next.w < 0) {
        // Escape: bisect the step for the exact u = 0 crossing.
        let lo = 0;
        let hi = h;
        for (let i = 0; i < 60; i++) {
          const mid = 0.5 * (lo + hi);
          if (rk4(u, w, mid).u > 0) lo = mid; else hi = mid;
        }
        const phiEsc = phi + 0.5 * (lo + hi);
        if (record) points.push({ u: 0, phi: phiEsc });
        return { outcome: 'escaped', phi: phiEsc, steps: steps, uMax: uMax, points: points };
      }
      u = next.u;
      w = next.w;
      phi += h;
      if (u > uMax) uMax = u;
      if (record && steps % every === 0) points.push({ u: u, phi: phi });
    }
    return { outcome: 'orbiting', phi: phi, steps: steps, uMax: uMax, points: points };
  }

  /**
   * Trace a photon that arrives from infinity with impact parameter b.
   * deflection = phiEnd - pi for escaped rays; null otherwise.
   */
  function traceFromInfinity(b, opts) {
    if (!(b > 0)) throw new RangeError('impact parameter must be positive');
    const res = integrate(0, 1 / b, opts);
    res.b = b;
    res.deflection = res.outcome === 'escaped' ? res.phi - Math.PI : null;
    return res;
  }

  /** Impact parameter of an observer ray launched at angle psi from "toward the hole". */
  function impactFromAngle(D, psi) { return D * Math.sin(psi) / Math.sqrt(1 - RS / D); }

  /** Angular radius of the shadow seen by a static observer at radius D (> 1.5). */
  function shadowAngle(D) { return Math.asin(Math.min(1, B_CRIT * Math.sqrt(1 - RS / D) / D)); }

  /**
   * Trace the backward ray of a static observer at radius D launched at angle
   * psi from the inward radial direction. Inward launches with b < b_crit are
   * captured by the horizon with no integration (no turning point exists).
   */
  function traceFromObserver(D, psi, opts) {
    if (!(D > R_PHOTON)) throw new RangeError('observer must sit outside the photon sphere');
    const b = impactFromAngle(D, psi);
    if (b < B_CRIT) return { outcome: 'captured', phi: null, b: b, psi: psi };
    const u0 = 1 / D;
    const w0 = Math.sqrt(Math.max(0, 1 / (b * b) - u0 * u0 + u0 * u0 * u0));
    const res = integrate(u0, w0, opts);
    res.b = b;
    res.psi = psi;
    return res;
  }

  /** Bisect the capture boundary using the integrator alone. */
  function findCriticalImpact(opts) {
    const o = opts || {};
    let lo = o.lo || 2.0;
    let hi = o.hi || 3.5;
    const iters = o.iters || 40;
    const traceOpts = { h: o.h || 0.002, maxPhi: o.maxPhi || 80 };
    for (let i = 0; i < iters; i++) {
      const mid = 0.5 * (lo + hi);
      if (traceFromInfinity(mid, traceOpts).outcome === 'captured') lo = mid; else hi = mid;
    }
    return 0.5 * (lo + hi);
  }

  // ------------------------------------------------------------- lens table

  /**
   * phiEnd as a function of observer angle psi, for psi in [shadow, psiMax].
   * Samples are spaced as shadow + range * t^3 to resolve the logarithmic
   * divergence at the shadow edge.
   */
  function buildLensTable(D, psiMax, n) {
    const count = n || 512;
    const psiSh = shadowAngle(D);
    const hi = Math.min(psiMax, Math.PI / 2 - 1e-6);
    const range = Math.max(0, hi - psiSh);
    const phiEnd = new Float64Array(count + 1);
    const orbiting = new Uint8Array(count + 1);
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const psi = psiSh + range * t * t * t;
      // Start a hair outside the edge so the ray exists (b > b_crit strictly).
      const r = traceFromObserver(D, Math.max(psi, psiSh + 1e-9), { h: 0.005 });
      phiEnd[i] = r.phi;
      orbiting[i] = r.outcome === 'orbiting' ? 1 : 0;
    }
    return { D: D, psiSh: psiSh, psiMax: hi, range: range, count: count, phiEnd: phiEnd, orbiting: orbiting };
  }

  /** Look up phiEnd for a pixel angle psi (>= shadow). Returns NaN if inside shadow. */
  function lookupPhiEnd(table, psi) {
    if (psi < table.psiSh) return NaN;
    if (table.range <= 0) return table.phiEnd[0];
    const t = Math.cbrt(Math.min(1, (psi - table.psiSh) / table.range));
    const x = t * table.count;
    const i = Math.min(table.count - 1, Math.floor(x));
    const f = x - i;
    return table.phiEnd[i] * (1 - f) + table.phiEnd[i + 1] * f;
  }

  /** Einstein ring angle: psi where phiEnd = pi (source on the far axis). */
  function einsteinRingAngle(D) {
    let lo = shadowAngle(D) + 1e-9;
    let hi = Math.min(Math.PI / 2 - 1e-6, lo + 1);
    const f = (psi) => traceFromObserver(D, psi, { h: 0.002 }).phi - Math.PI;
    // phiEnd decreases from large values at the shadow edge toward pi - psi + alpha.
    if (f(lo) < 0) return null;
    if (f(hi) > 0) return null;
    for (let i = 0; i < 50; i++) {
      const mid = 0.5 * (lo + hi);
      if (f(mid) > 0) lo = mid; else hi = mid;
    }
    return 0.5 * (lo + hi);
  }

  // ------------------------------------------------------------- starfield

  function hash32(a, b, c) {
    let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1);
    h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  const STAR_CELL = 0.09;
  const STAR_SIGMA = 0.012;

  /** Star brightness (0..1+) and tint seed for a unit sky direction. */
  function starAt(sx, sy, sz, seed) {
    const lat = Math.asin(Math.max(-1, Math.min(1, sz)));
    const lon = Math.atan2(sy, sx);
    const row = Math.floor((lat + Math.PI / 2) / STAR_CELL);
    const rowLat = -Math.PI / 2 + (row + 0.5) * STAR_CELL;
    const cosLat = Math.max(0.05, Math.cos(rowLat));
    const cols = Math.max(1, Math.floor(TWO_PI * cosLat / STAR_CELL));
    const colW = TWO_PI / cols;
    const col = Math.floor((lon + Math.PI) / colW) % cols;
    if (hash32(row, col, seed) > 0.55) return { v: 0, tint: 0 };
    const cLat = -Math.PI / 2 + (row + 0.35 + 0.3 * hash32(row, col, seed + 1)) * STAR_CELL;
    const cLon = -Math.PI + (col + 0.35 + 0.3 * hash32(row, col, seed + 2)) * colW;
    const dLat = lat - cLat;
    let dLon = (lon - cLon) * Math.cos(cLat);
    if (dLon > Math.PI) dLon -= TWO_PI * Math.cos(cLat);
    const d2 = dLat * dLat + dLon * dLon;
    const bright = 0.35 + 0.65 * hash32(row, col, seed + 3);
    return { v: bright * Math.exp(-d2 / (2 * STAR_SIGMA * STAR_SIGMA)), tint: hash32(row, col, seed + 4) };
  }

  function skyGridValue(sx, sy, sz) {
    const lat = Math.asin(Math.max(-1, Math.min(1, sz)));
    const lon = Math.atan2(sy, sx);
    const step = Math.PI / 12;
    const near = (a) => { const m = Math.abs(((a % step) + step) % step); return Math.min(m, step - m); };
    const w = 0.012;
    const dl = near(lat);
    const dn = near(lon) * Math.max(0.15, Math.cos(lat));
    const g = Math.max(Math.exp(-(dl * dl) / (2 * w * w)), Math.exp(-(dn * dn) / (2 * w * w)));
    return g;
  }

  /**
   * Render the lensed sky into an RGBA buffer (size x size). Pure function: the
   * output depends only on its arguments, so it is deterministic under node.
   * opts: { size, table, grid, beaconOffset (rad), seed, halfFov (rad) }
   * Returns stats { shadow, lensed, ring } pixel counts.
   */
  function renderLens(out, opts) {
    const size = opts.size;
    const table = opts.table;
    const halfFov = opts.halfFov;
    const seed = opts.seed || 7;
    const beaconOff = opts.beaconOffset || 0;
    const bx = Math.sin(beaconOff);
    const bz = -Math.cos(beaconOff);
    const stats = { shadow: 0, lensed: 0, ring: 0 };
    const half = size / 2;
    const scale = Math.tan(halfFov) / half;
    for (let py = 0; py < size; py++) {
      for (let px = 0; px < size; px++) {
        const dx = (px + 0.5 - half) * scale;
        const dy = (half - (py + 0.5)) * scale;
        const rad = Math.hypot(dx, dy);
        const psi = Math.atan(rad);
        const idx = (py * size + px) * 4;
        if (psi > halfFov + 1e-9 && opts.circle) {
          out[idx] = 7; out[idx + 1] = 11; out[idx + 2] = 20; out[idx + 3] = 255;
          continue;
        }
        const phi = lookupPhiEnd(table, psi);
        if (phi !== phi) {
          out[idx] = 0; out[idx + 1] = 0; out[idx + 2] = 0; out[idx + 3] = 255;
          stats.shadow++;
          continue;
        }
        const chi = rad > 0 ? Math.atan2(dy, dx) : 0;
        const sp = Math.sin(phi);
        const sx = sp * Math.cos(chi);
        const sy = sp * Math.sin(chi);
        const sz = Math.cos(phi);
        const star = starAt(sx, sy, sz, seed);
        let r = 8 + 10 * (0.5 + 0.5 * Math.sin(3 * Math.atan2(sy, sx))) * (0.5 + 0.5 * sz);
        let g = 12 + 12 * (0.5 + 0.5 * Math.sin(2 * sz * 3));
        let b = 26 + 22 * (0.5 + 0.5 * Math.cos(2 * Math.atan2(sy, sx)));
        if (opts.grid) {
          const gv = skyGridValue(sx, sy, sz) * 38;
          r += gv * 0.5; g += gv * 0.8; b += gv;
        }
        if (star.v > 0.004) {
          const sv = Math.min(1, star.v) * 235;
          r += sv * (0.85 + 0.15 * star.tint);
          g += sv * (0.9 + 0.1 * (1 - star.tint));
          b += sv;
        }
        // Bright beacon source (orange) at angular offset from the far axis.
        const chord2 = (sx - bx) * (sx - bx) + sy * sy + (sz - bz) * (sz - bz);
        const beacon = Math.exp(-chord2 / (2 * 0.05 * 0.05));
        if (beacon > 0.003) {
          r += 255 * beacon; g += 150 * beacon; b += 60 * beacon;
          if (beacon > 0.2 && Math.abs(phi - Math.PI) < 0.9) stats.ring++;
        }
        if (Math.abs(phi - (Math.PI - psi)) > 0.02) stats.lensed++;
        out[idx] = Math.min(255, r);
        out[idx + 1] = Math.min(255, g);
        out[idx + 2] = Math.min(255, b);
        out[idx + 3] = 255;
      }
    }
    return stats;
  }

  /** Auto field of view: a few shadow radii, clamped to a usable range. */
  function autoHalfFov(D) {
    const sh = shadowAngle(D);
    return Math.min(1.2, Math.max(0.12, sh * 3.2));
  }

  // ------------------------------------------------------------- orbit plot

  /** Polyline of a ray in the orbit plane, x right, y up, in r_s, clipped at radius clipR. */
  function pathPoints(trace, clipR, sign) {
    const s = sign || 1;
    const pts = [];
    const pts0 = trace.points || [];
    for (let i = 0; i < pts0.length; i++) {
      const p = pts0[i];
      if (p.u <= 0) continue;
      const r = 1 / p.u;
      if (r > clipR) continue;
      pts.push({ x: -r * Math.cos(p.phi), y: s * r * Math.sin(p.phi), phi: p.phi, r: r });
    }
    return pts;
  }

  // ------------------------------------------------------------- mount

  function el(tag, attrs, text) {
    const n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach((k) => n.setAttribute(k, attrs[k]));
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  let instanceCounter = 0;

  function mount(container, options) {
    if (!container) throw new Error('SchwarzschildGeodesicLab.mount needs a container element');
    const opts = options || {};
    const reduce = typeof opts.reducedMotion === 'boolean'
      ? opts.reducedMotion
      : !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const uid = 'sgl' + (++instanceCounter);

    const state = {
      b: 3.2,
      D: 20,
      beacon: 0,
      grid: true,
      trace: null,
      path: [],
      table: null,
      halfFov: 0,
      anim: null,
      raf: 0,
      lastMsg: ''
    };

    container.classList.add('sgl-lab');
    container.textContent = '';

    container.appendChild(el('h2', { class: 'sgl-title' }, 'Schwarzschild Geodesic Lab'));
    container.appendChild(el('p', { class: 'sgl-intro' },
      'Light rays bend around a black hole. Each ray follows u\'\' + u = 1.5 r_s u^2 (u = 1/r), integrated with RK4. ' +
      'Rays with impact parameter b below 3*sqrt(3)/2 r_s spiral into the horizon; rays above it are deflected. ' +
      'The right view traces the same physics for an observer, giving a lensed starfield and an Einstein ring.'));

    const views = el('div', { class: 'sgl-views' });
    const orbitFig = el('figure', { class: 'sgl-fig' });
    const orbitCv = el('canvas', {
      class: 'sgl-canvas sgl-orbit', width: '560', height: '360', tabindex: '0',
      role: 'img', 'aria-label': 'Orbit plane view of a light ray near a black hole'
    });
    orbitFig.appendChild(orbitCv);
    orbitFig.appendChild(el('figcaption', null, 'Orbit plane (units of r_s). Focus the plot and use arrow keys to change b.'));
    const lensFig = el('figure', { class: 'sgl-fig' });
    const LENS_PX = 240;
    const lensCv = el('canvas', {
      class: 'sgl-canvas sgl-lens', width: String(LENS_PX), height: String(LENS_PX),
      role: 'img', 'aria-label': 'Lensed starfield seen by an observer near the black hole'
    });
    lensFig.appendChild(lensCv);
    const lensCap = el('figcaption', null, '');
    lensFig.appendChild(lensCap);
    views.appendChild(orbitFig);
    views.appendChild(lensFig);
    container.appendChild(views);

    const form = el('form', { class: 'sgl-controls', 'aria-label': 'Geodesic lab controls' });
    form.addEventListener('submit', (e) => e.preventDefault());

    function rangeField(id, label, min, max, step, value) {
      const wrap = el('label', { class: 'sgl-field', for: uid + '-' + id });
      const text = el('span', { class: 'sgl-field-label' }, label);
      const out = el('output', { class: 'sgl-out', for: uid + '-' + id });
      const input = el('input', { id: uid + '-' + id, type: 'range', min: String(min), max: String(max), step: String(step), value: String(value) });
      const top = el('span', { class: 'sgl-field-top' });
      top.appendChild(text);
      top.appendChild(out);
      wrap.appendChild(top);
      wrap.appendChild(input);
      form.appendChild(wrap);
      return { input: input, out: out };
    }

    const bField = rangeField('b', 'Impact parameter b (r_s)', 1, 8, 0.01, state.b);
    const dField = rangeField('d', 'Observer distance D (r_s)', 3, 100, 1, state.D);
    const oField = rangeField('o', 'Beacon offset (deg)', 0, 20, 0.5, 0);

    const btnRow = el('div', { class: 'sgl-buttons' });
    const mkBtn = (txt, id) => { const b = el('button', { type: 'button', class: 'sgl-btn', id: uid + '-' + id }, txt); btnRow.appendChild(b); return b; };
    const bBelow = mkBtn('b just below critical', 'below');
    const bAbove = mkBtn('b just above critical', 'above');
    const bWeak = mkBtn('Weak field (b = 8)', 'weak');
    const bLaunch = mkBtn('Launch photon', 'launch');
    if (reduce) {
      bLaunch.disabled = true;
      bLaunch.setAttribute('title', 'Disabled because reduced motion is requested');
    }
    form.appendChild(btnRow);

    const gridLab = el('label', { class: 'sgl-check', for: uid + '-grid' });
    const gridBox = el('input', { id: uid + '-grid', type: 'checkbox' });
    gridBox.checked = state.grid;
    gridLab.appendChild(gridBox);
    gridLab.appendChild(el('span', null, 'Show sky grid'));
    form.appendChild(gridLab);
    container.appendChild(form);

    const readout = el('dl', { class: 'sgl-readout' });
    const rows = {};
    [['outcome', 'Outcome'], ['bcrit', 'Critical b'], ['defl', 'Deflection'], ['weak', 'Weak-field 4GM/(c^2 b)'],
      ['peri', 'Closest approach'], ['ring', 'Einstein ring / shadow']].forEach((p) => {
      const dt = el('dt', null, p[1]);
      const dd = el('dd', null, '');
      readout.appendChild(dt);
      readout.appendChild(dd);
      rows[p[0]] = dd;
    });
    container.appendChild(readout);

    const status = el('p', { class: 'sgl-status', role: 'status', 'aria-live': 'polite' }, '');
    container.appendChild(status);

    // ---------------------------------------------------------- compute

    const fmt = (x, d) => (x === null || x === undefined || x !== x) ? 'n/a' : x.toFixed(d === undefined ? 3 : d);
    const deg = (rad) => rad * 180 / Math.PI;

    function recomputeTrace() {
      const t = traceFromInfinity(state.b, { record: true, every: 3 });
      state.trace = t;
      state.path = pathPoints(t, 200, 1);
    }

    function recomputeLens() {
      state.halfFov = autoHalfFov(state.D);
      state.table = buildLensTable(state.D, state.halfFov * 1.45, 512);
    }

    function describe() {
      const t = state.trace;
      let msg;
      if (t.outcome === 'captured') msg = 'Captured: b = ' + fmt(state.b, 2) + ' r_s is below b_crit = ' + fmt(B_CRIT, 3) + ' r_s, the photon spirals into the horizon.';
      else if (t.outcome === 'orbiting') msg = 'Near critical: the photon winds around the photon sphere at 1.5 r_s more than ' + fmt(MAX_PHI / TWO_PI, 1) + ' turns before escaping.';
      else msg = 'Deflected: b = ' + fmt(state.b, 2) + ' r_s, deflection ' + fmt(deg(t.deflection), 2) + ' degrees.';
      return msg;
    }

    function updateReadout() {
      const t = state.trace;
      const lbl = { captured: 'Captured by horizon', escaped: 'Deflected, escapes', orbiting: 'Orbiting photon sphere' };
      rows.outcome.textContent = lbl[t.outcome];
      rows.bcrit.textContent = fmt(B_CRIT, 4) + ' r_s = ' + fmt(2 * B_CRIT, 4) + ' GM/c^2';
      if (t.outcome === 'escaped') {
        const wk = weakFieldDeflection(state.b);
        rows.defl.textContent = fmt(deg(t.deflection), 3) + ' deg (' + fmt(t.deflection, 4) + ' rad)';
        rows.weak.textContent = fmt(deg(wk), 3) + ' deg, numeric / weak = ' + fmt(t.deflection / wk, 3);
        rows.peri.textContent = fmt(periapsis(state.b), 3) + ' r_s';
      } else {
        rows.defl.textContent = t.outcome === 'captured' ? 'no escape' : 'more than ' + fmt(deg(MAX_PHI - Math.PI), 0) + ' deg';
        rows.weak.textContent = fmt(deg(weakFieldDeflection(state.b)), 3) + ' deg (invalid this close)';
        rows.peri.textContent = t.outcome === 'captured' ? 'inside the horizon' : '1.5 r_s (photon sphere)';
      }
      const sh = shadowAngle(state.D);
      const ring = einsteinRingAngle(state.D);
      rows.ring.textContent = 'shadow ' + fmt(deg(sh), 2) + ' deg, ring ' + (ring === null ? 'outside view' : fmt(deg(ring), 2) + ' deg');
      lensCap.textContent = 'Observer at D = ' + state.D + ' r_s, half field of view ' + fmt(deg(state.halfFov), 1) +
        ' deg. Black disc: shadow. Dashed circle: selected b.';
      bField.out.textContent = fmt(state.b, 2);
      dField.out.textContent = String(state.D);
      oField.out.textContent = fmt(state.beacon, 1);
      const msg = describe();
      if (msg !== state.lastMsg) {
        status.textContent = msg;
        state.lastMsg = msg;
      }
      orbitCv.setAttribute('aria-label', 'Orbit plane: ' + msg);
    }

    // ---------------------------------------------------------- drawing

    const oc = orbitCv.getContext('2d');
    const lc = lensCv.getContext('2d');
    const R_VIEW = 7;
    const W = orbitCv.width;
    const H = orbitCv.height;
    const sc = W / (2 * R_VIEW);
    const toX = (x) => W / 2 + x * sc;
    const toY = (y) => H / 2 - y * sc;

    function strokePath(pts, style, width) {
      if (pts.length < 2) return;
      oc.beginPath();
      oc.moveTo(toX(pts[0].x), toY(pts[0].y));
      for (let i = 1; i < pts.length; i++) oc.lineTo(toX(pts[i].x), toY(pts[i].y));
      oc.strokeStyle = style;
      oc.lineWidth = width;
      oc.stroke();
    }

    const BUNDLE = [0.9, 1.8, 2.3, 2.5, 2.7, 2.9, 3.3, 4, 5, 6.5];
    const bundleCache = BUNDLE.map((b) => {
      const t = traceFromInfinity(b, { record: true, every: 3 });
      return { b: b, up: pathPoints(t, 200, 1), down: pathPoints(t, 200, -1), outcome: t.outcome };
    });

    function drawOrbit() {
      oc.clearRect(0, 0, W, H);
      oc.fillStyle = '#070b14';
      oc.fillRect(0, 0, W, H);
      oc.save();
      oc.beginPath();
      oc.rect(0, 0, W, H);
      oc.clip();
      // Reference circles.
      oc.setLineDash([5, 5]);
      oc.lineWidth = 1;
      oc.strokeStyle = '#facc15';
      oc.beginPath(); oc.arc(W / 2, H / 2, R_PHOTON * sc, 0, TWO_PI); oc.stroke();
      oc.strokeStyle = '#475569';
      oc.beginPath(); oc.arc(W / 2, H / 2, B_CRIT * sc, 0, TWO_PI); oc.stroke();
      oc.setLineDash([]);
      // Bundle of parallel rays.
      bundleCache.forEach((r) => {
        const col = r.outcome === 'captured' ? 'rgba(248,113,113,0.5)' : 'rgba(125,211,252,0.45)';
        strokePath(withEntry(r.up, r.b, 1), col, 1);
        strokePath(withEntry(r.down, r.b, -1), col, 1);
      });
      // Horizon.
      oc.fillStyle = '#000';
      oc.beginPath(); oc.arc(W / 2, H / 2, RS * sc, 0, TWO_PI); oc.fill();
      oc.strokeStyle = '#f87171';
      oc.lineWidth = 1.5;
      oc.stroke();
      // Selected ray.
      const col = state.trace.outcome === 'captured' ? '#fb7185' : state.trace.outcome === 'orbiting' ? '#facc15' : '#34d399';
      strokePath(withEntry(state.path, state.b, 1), col, 2.5);
      // Photon marker.
      const m = markerPosition();
      if (m) {
        oc.fillStyle = '#fff';
        oc.beginPath(); oc.arc(toX(m.x), toY(m.y), 5, 0, TWO_PI); oc.fill();
        oc.strokeStyle = col; oc.lineWidth = 2; oc.stroke();
      }
      oc.restore();
      // Legend text.
      oc.font = '12px system-ui, sans-serif';
      oc.fillStyle = '#facc15';
      oc.fillText('photon sphere 1.5 r_s', 10, 18);
      oc.fillStyle = '#94a3b8';
      oc.fillText('b_crit = ' + fmt(B_CRIT, 3) + ' r_s', 10, 34);
      oc.fillStyle = '#f87171';
      oc.fillText('horizon r_s', 10, 50);
      if (document.activeElement === orbitCv) {
        oc.strokeStyle = '#38bdf8';
        oc.lineWidth = 3;
        oc.strokeRect(1.5, 1.5, W - 3, H - 3);
      }
    }

    /** Prepend the incoming straight segment from the left edge at height +/- b. */
    function withEntry(pts, b, sign) {
      if (!pts.length) return pts;
      return [{ x: -200, y: sign * b }].concat(pts);
    }

    function markerPosition() {
      if (!state.anim || !state.path.length) return null;
      const full = withEntry(state.path, state.b, 1);
      const idx = Math.min(full.length - 1, Math.floor(state.anim.pos));
      return full[idx];
    }

    function drawLens() {
      const img = lc.createImageData(LENS_PX, LENS_PX);
      renderLens(img.data, {
        size: LENS_PX, table: state.table, halfFov: state.halfFov,
        grid: state.grid, beaconOffset: state.beacon * Math.PI / 180, seed: 7
      });
      lc.putImageData(img, 0, 0);
      // Selected b as a dashed circle.
      const bMax = state.D / Math.sqrt(1 - RS / state.D);
      if (state.b < bMax) {
        const psi = Math.asin(state.b * Math.sqrt(1 - RS / state.D) / state.D);
        if (psi < state.halfFov) {
          const r = Math.tan(psi) / Math.tan(state.halfFov) * (LENS_PX / 2);
          lc.save();
          lc.setLineDash([4, 4]);
          lc.strokeStyle = state.trace.outcome === 'captured' ? '#fb7185' : '#34d399';
          lc.lineWidth = 1.5;
          lc.beginPath(); lc.arc(LENS_PX / 2, LENS_PX / 2, r, 0, TWO_PI); lc.stroke();
          lc.restore();
        }
      }
    }

    function redrawAll(lens) {
      recomputeTrace();
      if (lens) { recomputeLens(); drawLens(); }
      else drawLens();
      state.anim = null;
      updateReadout();
      drawOrbit();
    }

    // ---------------------------------------------------------- animation

    function frame(ts) {
      if (!state.anim) return;
      const a = state.anim;
      const dt = a.last ? (ts - a.last) / 1000 : 0;
      a.last = ts;
      a.pos += dt * 90;
      const len = withEntry(state.path, state.b, 1).length;
      if (a.pos >= len - 1) {
        a.pos = len - 1;
        drawOrbit();
        state.anim = null;
        return;
      }
      drawOrbit();
      state.raf = global.requestAnimationFrame(frame);
    }

    function launch() {
      if (reduce || !global.requestAnimationFrame) return;
      if (state.raf && global.cancelAnimationFrame) global.cancelAnimationFrame(state.raf);
      state.anim = { pos: 0, last: 0 };
      state.raf = global.requestAnimationFrame(frame);
    }

    // ---------------------------------------------------------- events

    function setB(v) {
      const nb = Math.max(1, Math.min(8, Math.round(v * 100) / 100));
      state.b = nb;
      bField.input.value = String(nb);
      redrawAll(false);
    }

    bField.input.addEventListener('input', () => setB(parseFloat(bField.input.value)));
    dField.input.addEventListener('input', () => { state.D = parseInt(dField.input.value, 10); redrawAll(true); });
    oField.input.addEventListener('input', () => { state.beacon = parseFloat(oField.input.value); redrawAll(false); });
    gridBox.addEventListener('change', () => { state.grid = gridBox.checked; redrawAll(false); });
    bBelow.addEventListener('click', () => setB(B_CRIT * 0.99));
    bAbove.addEventListener('click', () => setB(B_CRIT * 1.01));
    bWeak.addEventListener('click', () => setB(8));
    bLaunch.addEventListener('click', launch);
    orbitCv.addEventListener('focus', drawOrbit);
    orbitCv.addEventListener('blur', drawOrbit);
    orbitCv.addEventListener('keydown', (e) => {
      const big = e.shiftKey ? 5 : 1;
      let handled = true;
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') setB(state.b + 0.01 * big);
      else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') setB(state.b - 0.01 * big);
      else if (e.key === 'PageUp') setB(state.b + 0.5);
      else if (e.key === 'PageDown') setB(state.b - 0.5);
      else if (e.key === 'Home') setB(1);
      else if (e.key === 'End') setB(8);
      else if (e.key === 'Enter' || e.key === ' ') launch();
      else handled = false;
      if (handled) e.preventDefault();
    });

    redrawAll(true);

    return {
      state: state,
      setImpactParameter: setB,
      destroy: function () {
        if (state.raf && global.cancelAnimationFrame) global.cancelAnimationFrame(state.raf);
        container.textContent = '';
        container.classList.remove('sgl-lab');
      }
    };
  }

  const API = {
    RS, B_CRIT, R_PHOTON, U_PHOTON, MAX_PHI,
    accel, rk4, invariant, integrate,
    weakFieldDeflection, secondOrderDeflection, turningU, periapsis, referenceDeflection,
    traceFromInfinity, traceFromObserver, impactFromAngle, shadowAngle, findCriticalImpact,
    buildLensTable, lookupPhiEnd, einsteinRingAngle,
    hash32, starAt, renderLens, autoHalfFov, pathPoints, mount
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof window !== 'undefined') {
    global.SchwarzschildGeodesicLab = API;
  }
}(typeof window !== 'undefined' ? window : globalThis));
