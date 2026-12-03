/**
 * lsystem-turtle-studio.js
 * Deterministic and stochastic L-System string rewriter with 2D Turtle Graphics
 * renderer on HTML5 Canvas. Includes SVG export, preset systems, and interactive UI.
 * Pure Vanilla JS / Canvas 2D API — zero external dependencies.
 */

'use strict';

/* ─────────────────────────── L-System Rewriter ─────────────────────────── */

class LSysRewriter {
  /**
   * @param {string} axiom  - Starting symbol string.
   * @param {Object} rules  - Map of symbol → replacement string (or array for stochastic).
   * @param {number} maxLen - Safety cap: abort expansion if output length exceeds this.
   */
  constructor(axiom, rules, maxLen = 200000) {
    if (typeof axiom !== 'string' || axiom.length === 0) {
      throw new Error('LSysRewriter: axiom must be a non-empty string');
    }
    this.axiom  = axiom;
    this.rules  = rules || {};
    this.maxLen = maxLen;
  }

  /**
   * Expand the axiom by n iterations.
   * Returns the resulting string (capped at maxLen if exceeded).
   * @param {number} n - Number of rewriting steps (>= 0).
   * @returns {{ sentence: string, capped: boolean }}
   */
  expand(n) {
    if (!Number.isInteger(n) || n < 0) throw new Error('LSysRewriter: n must be a non-negative integer');
    let sentence = this.axiom;
    let capped   = false;

    for (let i = 0; i < n; i++) {
      let next = '';
      for (const ch of sentence) {
        const rule = this.rules[ch];
        if (rule === undefined) {
          next += ch;
        } else if (Array.isArray(rule)) {
          // Stochastic: pick replacement by weighted random
          next += LSysRewriter._pickStochastic(rule);
        } else {
          next += rule;
        }
        if (next.length > this.maxLen) {
          capped   = true;
          sentence = next.slice(0, this.maxLen);
          break;
        }
      }
      if (capped) break;
      sentence = next;
    }

    return { sentence, capped };
  }

  /**
   * Pick one replacement from an array of { weight, replacement } objects.
   * Falls back to plain string entries (uniform weight).
   * @private
   */
  static _pickStochastic(choices) {
    if (!Array.isArray(choices) || choices.length === 0) return '';
    // Plain strings → uniform
    if (typeof choices[0] === 'string') {
      return choices[Math.floor(Math.random() * choices.length)];
    }
    const totalWeight = choices.reduce((s, c) => s + (c.weight || 1), 0);
    let r = Math.random() * totalWeight;
    for (const c of choices) {
      r -= c.weight || 1;
      if (r <= 0) return c.replacement;
    }
    return choices[choices.length - 1].replacement;
  }
}

/* ──────────────────────────── Turtle Renderer ──────────────────────────── */

/**
 * State object used internally by TurtleRenderer.
 * @typedef {{ x: number, y: number, angle: number, lineWidth: number, depth: number }} TurtleState
 */

class TurtleRenderer {
  /**
   * @param {Object} opts
   * @param {number} opts.stepLen  - Forward step length in pixels.
   * @param {number} opts.angle    - Turn angle in degrees.
   * @param {number} opts.startX  - Initial X position (canvas coordinates).
   * @param {number} opts.startY  - Initial Y position.
   * @param {number} opts.startAngle - Initial heading in degrees (0 = up).
   * @param {number} [opts.baseWidth=2]  - Base stroke width.
   * @param {string} [opts.branchColor='#4a7c3f']
   * @param {string} [opts.leafColor='#78c44a']
   */
  constructor(opts = {}) {
    this.stepLen    = opts.stepLen    ?? 10;
    this.angle      = opts.angle      ?? 25;
    this.startX     = opts.startX     ?? 0;
    this.startY     = opts.startY     ?? 0;
    this.startAngle = opts.startAngle ?? -90; // -90 = pointing up
    this.baseWidth  = opts.baseWidth  ?? 2;
    this.branchColor = opts.branchColor ?? '#4a7c3f';
    this.leafColor   = opts.leafColor   ?? '#78c44a';
  }

  /**
   * Draw the L-System sentence on a 2D canvas context.
   * Symbols: F / G = draw forward, f = move forward (no draw),
   *          + = turn left (angle), - = turn right (angle),
   *          [ = push state, ] = pop state,
   *          | = turn 180
   * @param {CanvasRenderingContext2D} ctx
   * @param {string} sentence
   */
  draw(ctx, sentence) {
    const stack = [];
    let x     = this.startX;
    let y     = this.startY;
    let ang   = this.startAngle;
    let depth = 0;

    ctx.save();
    ctx.lineCap  = 'round';
    ctx.lineJoin = 'round';

    for (const ch of sentence) {
      switch (ch) {
        case 'F':
        case 'G': {
          const nx = x + this.stepLen * Math.cos((ang * Math.PI) / 180);
          const ny = y + this.stepLen * Math.sin((ang * Math.PI) / 180);
          const lw = Math.max(0.5, this.baseWidth - depth * 0.3);
          ctx.beginPath();
          ctx.strokeStyle = depth > 4 ? this.leafColor : this.branchColor;
          ctx.lineWidth   = lw;
          ctx.moveTo(x, y);
          ctx.lineTo(nx, ny);
          ctx.stroke();
          x = nx; y = ny;
          break;
        }
        case 'f': {
          x = x + this.stepLen * Math.cos((ang * Math.PI) / 180);
          y = y + this.stepLen * Math.sin((ang * Math.PI) / 180);
          break;
        }
        case '+':
          ang -= this.angle;
          break;
        case '-':
          ang += this.angle;
          break;
        case '[':
          stack.push({ x, y, ang, depth });
          depth++;
          break;
        case ']': {
          if (stack.length === 0) break;
          const st = stack.pop();
          x = st.x; y = st.y; ang = st.ang; depth = st.depth;
          break;
        }
        case '|':
          ang += 180;
          break;
        default:
          break;
      }
    }
    ctx.restore();
  }

  /**
   * Compute bounding box for a sentence WITHOUT drawing.
   * @param {string} sentence
   * @returns {{ minX: number, minY: number, maxX: number, maxY: number }}
   */
  boundingBox(sentence) {
    const stack = [];
    let x     = 0;
    let y     = 0;
    let ang   = this.startAngle;
    let minX = x, minY = y, maxX = x, maxY = y;

    for (const ch of sentence) {
      switch (ch) {
        case 'F':
        case 'G': {
          x = x + this.stepLen * Math.cos((ang * Math.PI) / 180);
          y = y + this.stepLen * Math.sin((ang * Math.PI) / 180);
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
          break;
        }
        case 'f': {
          x = x + this.stepLen * Math.cos((ang * Math.PI) / 180);
          y = y + this.stepLen * Math.sin((ang * Math.PI) / 180);
          break;
        }
        case '+': ang -= this.angle; break;
        case '-': ang += this.angle; break;
        case '[': stack.push({ x, y, ang }); break;
        case ']': if (stack.length) { const s = stack.pop(); x=s.x; y=s.y; ang=s.ang; } break;
        case '|': ang += 180; break;
        default: break;
      }
    }
    return { minX, minY, maxX, maxY };
  }

  /**
   * Export the drawing as SVG markup string.
   * @param {string} sentence
   * @param {number} svgW
   * @param {number} svgH
   * @returns {string} SVG markup
   */
  toSVG(sentence, svgW = 800, svgH = 600) {
    const bb = this.boundingBox(sentence);
    const bbW  = (bb.maxX - bb.minX) || 1;
    const bbH  = (bb.maxY - bb.minY) || 1;
    const scale = Math.min((svgW * 0.9) / bbW, (svgH * 0.9) / bbH);
    const offX  = svgW / 2 - ((bb.minX + bb.maxX) / 2) * scale;
    const offY  = svgH / 2 - ((bb.minY + bb.maxY) / 2) * scale;

    const paths = [];
    const stack = [];
    let x     = 0;
    let y     = 0;
    let ang   = this.startAngle;
    let depth = 0;

    const px = (v) => (v * scale + offX).toFixed(2);
    const py = (v) => (v * scale + offY).toFixed(2);

    for (const ch of sentence) {
      switch (ch) {
        case 'F':
        case 'G': {
          const nx = x + this.stepLen * Math.cos((ang * Math.PI) / 180);
          const ny = y + this.stepLen * Math.sin((ang * Math.PI) / 180);
          const color = depth > 4 ? this.leafColor : this.branchColor;
          const lw    = Math.max(0.5, this.baseWidth - depth * 0.3).toFixed(2);
          paths.push(`<line x1="${px(x)}" y1="${py(y)}" x2="${px(nx)}" y2="${py(ny)}" stroke="${color}" stroke-width="${lw}" stroke-linecap="round"/>`);
          x = nx; y = ny;
          break;
        }
        case 'f': {
          x = x + this.stepLen * Math.cos((ang * Math.PI) / 180);
          y = y + this.stepLen * Math.sin((ang * Math.PI) / 180);
          break;
        }
        case '+': ang -= this.angle; break;
        case '-': ang += this.angle; break;
        case '[': stack.push({ x, y, ang, depth }); depth++; break;
        case ']': if (stack.length) { const s=stack.pop(); x=s.x; y=s.y; ang=s.ang; depth=s.depth; } break;
        case '|': ang += 180; break;
        default: break;
      }
    }

    return [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}">`,
      `<rect width="${svgW}" height="${svgH}" fill="#0d1117"/>`,
      ...paths,
      `</svg>`
    ].join('\n');
  }
}

/* ──────────────────────────── Built-in Presets ─────────────────────────── */

const LSYS_PRESETS = {
  'Koch Snowflake': {
    axiom: 'F--F--F',
    rules: { F: 'F+F--F+F' },
    angle: 60,
    defaultN: 4,
    stepLen: 5,
    startAngle: 0,
  },
  'Dragon Curve': {
    axiom: 'FX',
    rules: { X: 'X+YF+', Y: '-FX-Y' },
    angle: 90,
    defaultN: 10,
    stepLen: 8,
    startAngle: 0,
  },
  'Sierpinski Triangle': {
    axiom: 'F-G-G',
    rules: { F: 'F-G+F+G-F', G: 'GG' },
    angle: 120,
    defaultN: 5,
    stepLen: 6,
    startAngle: 0,
  },
  'Fractal Fern': {
    axiom: 'X',
    rules: { X: 'F+[[X]-X]-F[-FX]+X', F: 'FF' },
    angle: 25,
    defaultN: 6,
    stepLen: 5,
    startAngle: -65,
  },
  'Algorithmic Tree': {
    axiom: 'F',
    rules: { F: 'FF+[+F-F-F]-[-F+F+F]' },
    angle: 22.5,
    defaultN: 4,
    stepLen: 7,
    startAngle: -90,
  },
};

/* ──────────────────────── Studio (UI Controller) ───────────────────────── */

class LSysTurtleStudio {
  /**
   * @param {string} canvasId - ID of the <canvas> element to render into.
   */
  constructor(canvasId = 'lsys-canvas') {
    if (typeof document === 'undefined') return; // SSR / Node guard
    this._canvas = document.getElementById(canvasId);
    if (!this._canvas) return;
    this._ctx = this._canvas.getContext('2d');

    this._currentPreset = 'Koch Snowflake';
    this._n             = 4;
    this._sentence      = '';

    this._buildUI();
    this._applyPreset(this._currentPreset);
  }

  _buildUI() {
    const container = this._canvas.parentElement;
    if (!container) return;

    // Preset selector
    const sel = document.createElement('select');
    sel.id = 'lsys-preset-select';
    Object.keys(LSYS_PRESETS).forEach(name => {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name;
      sel.appendChild(opt);
    });
    sel.addEventListener('change', (e) => this._applyPreset(e.target.value));

    // Iteration slider
    const nLabel = document.createElement('label');
    nLabel.textContent = 'Iterations: ';
    const nInput = document.createElement('input');
    nInput.type = 'range'; nInput.min = 1; nInput.max = 8; nInput.value = this._n;
    nInput.id = 'lsys-n-slider';
    const nVal = document.createElement('span');
    nVal.textContent = this._n;
    nInput.addEventListener('input', (e) => {
      this._n = parseInt(e.target.value, 10);
      nVal.textContent = this._n;
      this._render();
    });

    // Export SVG button
    const exportBtn = document.createElement('button');
    exportBtn.textContent = 'Export SVG';
    exportBtn.addEventListener('click', () => this._exportSVG());

    // Controls bar
    const bar = document.createElement('div');
    bar.className = 'lsys-controls';
    bar.appendChild(sel);
    nLabel.appendChild(nInput);
    nLabel.appendChild(nVal);
    bar.appendChild(nLabel);
    bar.appendChild(exportBtn);

    container.insertBefore(bar, this._canvas);
  }

  _applyPreset(name) {
    const p = LSYS_PRESETS[name];
    if (!p) return;
    this._currentPreset = name;
    this._n = p.defaultN;
    const nSlider = document.getElementById('lsys-n-slider');
    if (nSlider) { nSlider.value = this._n; }
    this._render();
  }

  _render() {
    const p   = LSYS_PRESETS[this._currentPreset];
    const rw  = new LSysRewriter(p.axiom, p.rules);
    const res = rw.expand(this._n);
    this._sentence = res.sentence;

    const W = this._canvas.width;
    const H = this._canvas.height;
    this._ctx.clearRect(0, 0, W, H);
    this._ctx.fillStyle = '#0d1117';
    this._ctx.fillRect(0, 0, W, H);

    // Compute bounding box to auto-fit
    const renderer = new TurtleRenderer({
      stepLen: p.stepLen, angle: p.angle,
      startX: 0, startY: 0, startAngle: p.startAngle
    });
    const bb = renderer.boundingBox(this._sentence);
    const bbW  = (bb.maxX - bb.minX) || 1;
    const bbH  = (bb.maxY - bb.minY) || 1;
    const scale = Math.min((W * 0.85) / bbW, (H * 0.85) / bbH);
    const startX = W / 2 - ((bb.minX + bb.maxX) / 2) * scale;
    const startY = H / 2 - ((bb.minY + bb.maxY) / 2) * scale;

    const fittedRenderer = new TurtleRenderer({
      stepLen: p.stepLen * scale, angle: p.angle,
      startX, startY, startAngle: p.startAngle,
    });
    fittedRenderer.draw(this._ctx, this._sentence);

    if (res.capped) {
      this._ctx.fillStyle = '#ff6b6b';
      this._ctx.font = '13px monospace';
      this._ctx.fillText('[Output capped at max length]', 10, H - 10);
    }
  }

  _exportSVG() {
    if (!this._sentence) return;
    const p  = LSYS_PRESETS[this._currentPreset];
    const renderer = new TurtleRenderer({
      stepLen: p.stepLen, angle: p.angle,
      startX: 0, startY: 0, startAngle: p.startAngle
    });
    const svg  = renderer.toSVG(this._sentence, 900, 700);
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url;
    a.download = `lsystem-${this._currentPreset.toLowerCase().replace(/\s+/g, '-')}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  }
}

/* ─────────────────────────── Exports (Node / Browser) ──────────────────── */

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { LSysRewriter, TurtleRenderer, LSysTurtleStudio, LSYS_PRESETS };
}

if (typeof window !== 'undefined') {
  window.LSysRewriter     = LSysRewriter;
  window.TurtleRenderer   = TurtleRenderer;
  window.LSysTurtleStudio = LSysTurtleStudio;
  window.LSYS_PRESETS     = LSYS_PRESETS;

  document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('lsys-canvas')) {
      new LSysTurtleStudio('lsys-canvas');
    }
  });
}
