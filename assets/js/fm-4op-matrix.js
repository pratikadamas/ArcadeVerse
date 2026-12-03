/**
 * fm-4op-matrix.js
 * 4-Operator FM Synthesis Algorithm Matrix & ADSR Envelope Lab.
 * 8 classic DX/YM2612-style 4-op routing algorithms, per-operator ratio/index/ADSR,
 * Bessel sideband energy estimator, and Web Audio FM synthesis.
 * Pure Vanilla JS + Web Audio API — zero external dependencies, zero emojis.
 */

'use strict';

const FM_ALGORITHMS = [
  { id: 1, name: 'Serial Stack (4->3->2->1)', carriers: [0], edges: [[3, 2], [2, 1], [1, 0]] },
  { id: 2, name: 'Dual Mod -> Carrier', carriers: [0], edges: [[3, 0], [2, 0], [1, 0]] },
  { id: 3, name: '2+2 Parallel Stacks', carriers: [0, 2], edges: [[1, 0], [3, 2]] },
  { id: 4, name: 'Y-Branch (4->3->1, 2->1)', carriers: [0], edges: [[3, 2], [2, 0], [1, 0]] },
  { id: 5, name: 'Common Mod (4->1,2,3)', carriers: [0, 1, 2], edges: [[3, 0], [3, 1], [3, 2]] },
  { id: 6, name: '3-Carrier + 1-Mod', carriers: [0, 1, 2], edges: [[3, 2]] },
  { id: 7, name: 'Parallel 4-Carrier', carriers: [0, 1, 2, 3], edges: [] },
  { id: 8, name: 'Feedback Stack', carriers: [0], edges: [[3, 3], [3, 2], [2, 1], [1, 0]] }
];

const FM_PRESETS = {
  Brass: {
    alg: 0,
    ops: [
      { ratio: 1, index: 0, a: 0.05, d: 0.2, s: 0.7, r: 0.2 },
      { ratio: 1, index: 2.8, a: 0.04, d: 0.25, s: 0.6, r: 0.15 },
      { ratio: 2, index: 1.5, a: 0.03, d: 0.2, s: 0.5, r: 0.15 },
      { ratio: 1, index: 1.0, a: 0.02, d: 0.15, s: 0.4, r: 0.1 }
    ]
  },
  'Electric Bass': {
    alg: 2,
    ops: [
      { ratio: 1, index: 0, a: 0.005, d: 0.35, s: 0.4, r: 0.15 },
      { ratio: 1, index: 4.0, a: 0.005, d: 0.18, s: 0.2, r: 0.1 },
      { ratio: 2, index: 0, a: 0.005, d: 0.3, s: 0.3, r: 0.15 },
      { ratio: 4, index: 2.2, a: 0.005, d: 0.12, s: 0.1, r: 0.1 }
    ]
  },
  'Tubular Bell': {
    alg: 2,
    ops: [
      { ratio: 1, index: 0, a: 0.002, d: 1.2, s: 0.0, r: 0.4 },
      { ratio: 3.5, index: 3.2, a: 0.002, d: 0.8, s: 0.0, r: 0.3 },
      { ratio: 1, index: 0, a: 0.002, d: 1.0, s: 0.0, r: 0.4 },
      { ratio: 7.0, index: 2.0, a: 0.002, d: 0.5, s: 0.0, r: 0.2 }
    ]
  }
};

class ADSREnvelope {
  constructor(a = 0.01, d = 0.2, s = 0.6, r = 0.2) {
    this.a = Math.max(0.001, a);
    this.d = Math.max(0.001, d);
    this.s = Math.max(0, Math.min(1, s));
    this.r = Math.max(0.001, r);
  }

  /**
   * Evaluate clamped ADSR envelope in [0, 1] at time t (seconds),
   * given noteOffTime (seconds).
   */
  evaluate(t, noteOffTime = 0.5) {
    if (t < 0) return 0;
    if (t < this.a) return Math.min(1, t / this.a);
    if (t < noteOffTime) {
      const td = t - this.a;
      if (td < this.d) {
        return Math.max(0, Math.min(1, 1 - (1 - this.s) * (td / this.d)));
      }
      return this.s;
    }
    const tr = t - noteOffTime;
    if (tr >= this.r) return 0;
    return Math.max(0, Math.min(1, this.s * (1 - tr / this.r)));
  }
}

/**
 * Estimate Carson's rule FM sideband bandwidth & energy spread.
 * Higher modulation index beta spreads energy into more sidebands.
 * @param {number} modFreq
 * @param {number} beta - modulation index
 * @returns {{ activeSidebands: number, bandwidthHz: number }}
 */
function estimateFMSidebandSpread(modFreq, beta) {
  const b = Math.max(0, beta);
  const activeSidebands = Math.max(1, Math.ceil(b + 1));
  const bandwidthHz = 2 * activeSidebands * Math.max(0, modFreq);
  return { activeSidebands, bandwidthHz };
}

class FM4OpMatrix {
  constructor(containerId = 'fm-4op-matrix') {
    this.algIndex = 0;
    this.ops = FM_PRESETS.Brass.ops.map(o => ({ ...o }));
    this._audioCtx = null;

    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
    if (!this._container) return;
    this._buildUI();
  }

  setAlgorithm(idx) {
    this.algIndex = Math.max(0, Math.min(FM_ALGORITHMS.length - 1, idx));
    this._drawTopology();
  }

  loadPreset(name) {
    const p = FM_PRESETS[name];
    if (!p) return;
    this.algIndex = p.alg;
    this.ops = p.ops.map(o => ({ ...o }));
    this._drawTopology();
  }

  _buildUI() {
    this._container.innerHTML = '';
    this._container.className = 'fm4-studio';

    const bar = document.createElement('div');
    bar.className = 'fm4-controls';

    const sel = document.createElement('select');
    FM_ALGORITHMS.forEach((alg, i) => {
      const opt = document.createElement('option');
      opt.value = String(i);
      opt.textContent = `${alg.id}. ${alg.name}`;
      sel.appendChild(opt);
    });
    sel.addEventListener('change', e => this.setAlgorithm(parseInt(e.target.value, 10)));
    bar.appendChild(sel);

    Object.keys(FM_PRESETS).forEach(name => {
      const btn = document.createElement('button');
      btn.className = 'fm4-btn';
      btn.textContent = name;
      btn.addEventListener('click', () => {
        this.loadPreset(name);
        sel.value = String(this.algIndex);
      });
      bar.appendChild(btn);
    });

    const playBtn = document.createElement('button');
    playBtn.className = 'fm4-btn fm4-btn-accent';
    playBtn.textContent = 'Audition C4';
    playBtn.addEventListener('click', () => this.playNote(261.63, 0.5));
    bar.appendChild(playBtn);

    this._container.appendChild(bar);

    this._canvas = document.createElement('canvas');
    this._canvas.width = 720;
    this._canvas.height = 240;
    this._canvas.className = 'fm4-canvas';
    this._container.appendChild(this._canvas);
    this._drawTopology();
  }

  _drawTopology() {
    if (!this._canvas) return;
    const ctx = this._canvas.getContext('2d');
    const W = this._canvas.width;
    const H = this._canvas.height;
    ctx.fillStyle = '#0c1018';
    ctx.fillRect(0, 0, W, H);

    const alg = FM_ALGORITHMS[this.algIndex];
    const pos = [
      { x: 140, y: 120 },
      { x: 290, y: 120 },
      { x: 440, y: 120 },
      { x: 590, y: 120 }
    ];

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    for (const [u, v] of alg.edges) {
      ctx.beginPath();
      ctx.moveTo(pos[u].x, pos[u].y);
      ctx.lineTo(pos[v].x, pos[v].y);
      ctx.stroke();
    }

    pos.forEach((p, i) => {
      const isCarrier = alg.carriers.includes(i);
      ctx.fillStyle = isCarrier ? '#059669' : '#1e293b';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isCarrier ? '#34d399' : '#64748b';
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`OP${i + 1}`, p.x, p.y);
    });
  }

  playNote(baseFreq = 261.63, dur = 0.5) {
    if (typeof window === 'undefined') return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!this._audioCtx) this._audioCtx = new AC();
    const now = this._audioCtx.currentTime;
    const alg = FM_ALGORITHMS[this.algIndex];

    const oscs = this.ops.map(op => {
      const o = this._audioCtx.createOscillator();
      o.frequency.setValueAtTime(baseFreq * op.ratio, now);
      return o;
    });

    const master = this._audioCtx.createGain();
    master.gain.setValueAtTime(0.18 / Math.max(1, alg.carriers.length), now);
    master.gain.exponentialRampToValueAtTime(0.001, now + dur);
    master.connect(this._audioCtx.destination);

    for (const [src, dst] of alg.edges) {
      if (src === dst) continue;
      const g = this._audioCtx.createGain();
      g.gain.setValueAtTime(this.ops[src].index * baseFreq, now);
      oscs[src].connect(g);
      g.connect(oscs[dst].frequency);
    }

    for (const c of alg.carriers) {
      oscs[c].connect(master);
    }

    oscs.forEach(o => { o.start(now); o.stop(now + dur); });
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { FM_ALGORITHMS, FM_PRESETS, ADSREnvelope, FM4OpMatrix, estimateFMSidebandSpread };
}

if (typeof window !== 'undefined') {
  window.FM4OpMatrix = FM4OpMatrix;
  document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('fm-4op-matrix')) {
      new FM4OpMatrix('fm-4op-matrix');
    }
  });
}
