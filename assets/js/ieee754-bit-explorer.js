/**
 * ieee754-bit-explorer.js
 * Interactive IEEE-754 Float32 / Float64 bit-field decomposition tool.
 * Uses DataView / ArrayBuffer for bit manipulation — no external libraries.
 * Exports IEEE754Float32, IEEE754Float64, IEEE754BitExplorer.
 * Pure Vanilla JS / Web API — zero external dependencies, zero emojis.
 */

'use strict';

/* ─────────────────────────── Shared Utilities ──────────────────────────── */

/**
 * Format an integer as a fixed-width binary string (MSB first).
 * @param {number} val   - Non-negative integer.
 * @param {number} width - Number of bits.
 * @returns {string}
 */
function toBinaryString(val, width) {
  let s = (val >>> 0).toString(2);
  while (s.length < width) s = '0' + s;
  return s.slice(-width);
}

/**
 * Compute ULP (Unit in the Last Place) spacing for a normal Float32.
 * Returns the absolute value of nextFloat32 - x (using DataView arithmetic).
 * @param {number} x
 * @returns {number}
 */
function ulpFloat32(x) {
  const buf = new ArrayBuffer(4);
  const dv  = new DataView(buf);
  dv.setFloat32(0, x, false);
  let bits = dv.getUint32(0, false);
  // Handle -0 → +0
  if ((bits & 0x7fffffff) === 0) bits = 0;
  // For NaN / Inf just return the difference between this and next representable
  const nextBits = (bits & 0x80000000) === 0 ? bits + 1 : bits - 1;
  dv.setUint32(0, nextBits, false);
  const nextVal = dv.getFloat32(0, false);
  return Math.abs(nextVal - x);
}

/**
 * Compute ULP spacing for a normal Float64.
 * @param {number} x
 * @returns {number}
 */
function ulpFloat64(x) {
  const buf    = new ArrayBuffer(8);
  const dv     = new DataView(buf);
  dv.setFloat64(0, x, false);
  let hiWord   = dv.getUint32(0, false);
  let loWord   = dv.getUint32(4, false);
  // Increment the 64-bit integer by 1 (handle carry)
  loWord += 1;
  if (loWord > 0xffffffff) { loWord = 0; hiWord += 1; }
  dv.setUint32(0, hiWord, false);
  dv.setUint32(4, loWord, false);
  const nextVal = dv.getFloat64(0, false);
  return Math.abs(nextVal - x);
}

/* ───────────────────────────── Float32 Class ───────────────────────────── */

class IEEE754Float32 {
  /**
   * Decompose a JavaScript number into IEEE-754 Float32 fields.
   * @param {number} value - Any JS number (will be stored as float32).
   */
  constructor(value = 0) {
    this.buf = new ArrayBuffer(4);
    this.dv  = new DataView(this.buf);
    this.setValue(value);
  }

  /**
   * Store `value` as float32 and re-derive fields.
   * @param {number} value
   */
  setValue(value) {
    this.dv.setFloat32(0, value, false);        // big-endian
    const raw     = this.dv.getUint32(0, false);
    this.raw      = raw;
    this.sign     = (raw >>> 31) & 0x1;         // 1 bit
    this.expBits  = (raw >>> 23) & 0xff;        // 8 bits (biased, bias=127)
    this.mantissa = raw & 0x7fffff;             // 23 bits

    // Reconstruct the actual stored float32
    this.value    = this.dv.getFloat32(0, false);

    // Derived
    this.exponent      = this.expBits === 0 ? 1 - 127 : this.expBits - 127; // unbiased
    this.isNaN         = isNaN(this.value);
    this.isInfinite    = !isFinite(this.value) && !isNaN(this.value);
    this.isSubnormal   = this.expBits === 0 && this.mantissa !== 0;
    this.isZero        = this.expBits === 0 && this.mantissa === 0;
    this.isNegative    = this.sign === 1;
  }

  /**
   * Set the float from a raw 32-bit integer (bit pattern).
   * @param {number} bits - Uint32
   */
  setRawBits(bits) {
    this.dv.setUint32(0, bits >>> 0, false);
    this.setValue(this.dv.getFloat32(0, false));
  }

  /** Toggle a single bit (0=MSB, 31=LSB) and update. */
  toggleBit(bitIndex) {
    if (bitIndex < 0 || bitIndex > 31) throw new RangeError('Float32 bit index must be 0-31');
    const mask = 1 << (31 - bitIndex);
    this.setRawBits(this.raw ^ mask);
  }

  /** ULP spacing (NaN → NaN, Inf → Infinity). */
  get ulp() {
    if (this.isNaN || this.isInfinite) return NaN;
    return ulpFloat32(this.value);
  }

  /**
   * @returns {{ sign: string, exponent: string, mantissa: string }}
   */
  toBinaryFields() {
    return {
      sign:     toBinaryString(this.sign,     1),
      exponent: toBinaryString(this.expBits,  8),
      mantissa: toBinaryString(this.mantissa, 23),
    };
  }

  /** @returns {string} Hex representation of the 32-bit pattern. */
  toHex() {
    return '0x' + this.raw.toString(16).padStart(8, '0').toUpperCase();
  }

  /** Summary object for display. */
  describe() {
    const f = this.toBinaryFields();
    return {
      type:      'float32',
      value:     this.value,
      hex:       this.toHex(),
      bits:      f.sign + '_' + f.exponent + '_' + f.mantissa,
      sign:      f.sign,
      exponent:  f.exponent,
      mantissa:  f.mantissa,
      expBiased: this.expBits,
      expUnbiased: this.exponent,
      ulp:       this.ulp,
      isNaN:     this.isNaN,
      isInfinite: this.isInfinite,
      isSubnormal: this.isSubnormal,
      isZero:    this.isZero,
      isNegative: this.isNegative,
    };
  }
}

/* ───────────────────────────── Float64 Class ───────────────────────────── */

class IEEE754Float64 {
  /**
   * Decompose a JavaScript number into IEEE-754 Float64 (double) fields.
   * @param {number} value
   */
  constructor(value = 0) {
    this.buf = new ArrayBuffer(8);
    this.dv  = new DataView(this.buf);
    this.setValue(value);
  }

  setValue(value) {
    this.dv.setFloat64(0, value, false);       // big-endian
    const hiWord  = this.dv.getUint32(0, false);
    const loWord  = this.dv.getUint32(4, false);

    this.hiWord   = hiWord;
    this.loWord   = loWord;
    this.sign     = (hiWord >>> 31) & 0x1;     // 1 bit
    this.expBits  = (hiWord >>> 20) & 0x7ff;   // 11 bits (biased, bias=1023)
    // mantissa: upper 20 bits from hiWord + all 32 bits from loWord
    this.mantissaHi = hiWord & 0xfffff;         // upper 20 bits of 52
    this.mantissaLo = loWord;                   // lower 32 bits of 52

    this.value       = value;
    this.exponent    = this.expBits === 0 ? 1 - 1023 : this.expBits - 1023;
    this.isNaN       = isNaN(value);
    this.isInfinite  = !isFinite(value) && !isNaN(value);
    this.isSubnormal = this.expBits === 0 && (this.mantissaHi !== 0 || this.mantissaLo !== 0);
    this.isZero      = this.expBits === 0 && this.mantissaHi === 0 && this.mantissaLo === 0;
    this.isNegative  = this.sign === 1;
  }

  setRawBits(hiWord, loWord) {
    this.dv.setUint32(0, hiWord >>> 0, false);
    this.dv.setUint32(4, loWord >>> 0, false);
    this.setValue(this.dv.getFloat64(0, false));
  }

  /** Toggle a single bit (0=MSB, 63=LSB). */
  toggleBit(bitIndex) {
    if (bitIndex < 0 || bitIndex > 63) throw new RangeError('Float64 bit index must be 0-63');
    if (bitIndex < 32) {
      const mask = 1 << (31 - bitIndex);
      this.setRawBits(this.hiWord ^ mask, this.loWord);
    } else {
      const mask = 1 << (63 - bitIndex);
      this.setRawBits(this.hiWord, this.loWord ^ mask);
    }
  }

  get ulp() {
    if (this.isNaN || this.isInfinite) return NaN;
    return ulpFloat64(this.value);
  }

  toBinaryFields() {
    return {
      sign:        toBinaryString(this.sign,       1),
      exponent:    toBinaryString(this.expBits,    11),
      mantissaHi:  toBinaryString(this.mantissaHi, 20),
      mantissaLo:  toBinaryString(this.mantissaLo, 32),
      get mantissa() { return this.mantissaHi + this.mantissaLo; },
    };
  }

  toHex() {
    const hi = this.hiWord.toString(16).padStart(8, '0').toUpperCase();
    const lo = this.loWord.toString(16).padStart(8, '0').toUpperCase();
    return '0x' + hi + lo;
  }

  describe() {
    const f = this.toBinaryFields();
    return {
      type:        'float64',
      value:       this.value,
      hex:         this.toHex(),
      sign:        f.sign,
      exponent:    f.exponent,
      mantissa:    f.mantissa,
      expBiased:   this.expBits,
      expUnbiased: this.exponent,
      ulp:         this.ulp,
      isNaN:       this.isNaN,
      isInfinite:  this.isInfinite,
      isSubnormal: this.isSubnormal,
      isZero:      this.isZero,
      isNegative:  this.isNegative,
    };
  }
}

/* ───────────────────────── Interactive Explorer UI ────────────────────── */

class IEEE754BitExplorer {
  /**
   * @param {string} containerId - ID of the container <div> to build the UI inside.
   */
  constructor(containerId = 'ieee754-explorer') {
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
    if (!this._container) return;

    this._mode   = 'float32';    // 'float32' | 'float64'
    this._f32    = new IEEE754Float32(1.0);
    this._f64    = new IEEE754Float64(1.0);

    this._buildUI();
    this._refresh();
  }

  get _current() {
    return this._mode === 'float32' ? this._f32 : this._f64;
  }

  _buildUI() {
    const c = this._container;
    c.innerHTML = '';
    c.className = 'ieee754-explorer';

    // Mode toggle
    const modeBar = this._el('div', 'ieee754-mode-bar');
    ['float32', 'float64'].forEach(m => {
      const btn = this._el('button', 'ieee754-mode-btn' + (m === this._mode ? ' active' : ''));
      btn.textContent = m === 'float32' ? 'Float32 (single)' : 'Float64 (double)';
      btn.dataset.mode = m;
      btn.addEventListener('click', () => { this._mode = m; this._refresh(); });
      modeBar.appendChild(btn);
    });
    c.appendChild(modeBar);

    // Value input
    const inputRow = this._el('div', 'ieee754-input-row');
    const label    = this._el('label', '');
    label.textContent = 'Value: ';
    label.htmlFor  = 'ieee754-val-input';
    const input    = this._el('input', 'ieee754-val-input');
    input.id = 'ieee754-val-input';
    input.type  = 'text';
    input.value = '1.0';
    input.addEventListener('change', (e) => {
      const v = parseFloat(e.target.value);
      if (!isNaN(v)) {
        this._f32.setValue(v);
        this._f64.setValue(v);
        this._refresh();
      }
    });
    // Special values
    const specials = ['0', '-0', '1', '-1', 'Infinity', '-Infinity', 'NaN', '3.14159265'];
    specials.forEach(sv => {
      const pill = this._el('button', 'ieee754-special-pill');
      pill.textContent = sv;
      pill.addEventListener('click', () => {
        const num = sv === 'NaN' ? NaN : sv === 'Infinity' ? Infinity : sv === '-Infinity' ? -Infinity : parseFloat(sv);
        this._f32.setValue(num);
        this._f64.setValue(num);
        input.value = sv;
        this._refresh();
      });
      inputRow.appendChild(pill);
    });
    label.appendChild(input);
    inputRow.insertBefore(label, inputRow.firstChild);
    c.appendChild(inputRow);

    // Bit grid container
    this._bitGrid = this._el('div', 'ieee754-bit-grid-wrapper');
    c.appendChild(this._bitGrid);

    // Info panel
    this._infoPanel = this._el('div', 'ieee754-info-panel');
    c.appendChild(this._infoPanel);
  }

  _refresh() {
    this._renderBitGrid();
    this._renderInfo();
    // Update mode buttons
    this._container.querySelectorAll('.ieee754-mode-btn').forEach(btn => {
      btn.className = 'ieee754-mode-btn' + (btn.dataset.mode === this._mode ? ' active' : '');
    });
  }

  _renderBitGrid() {
    this._bitGrid.innerHTML = '';
    const info   = this._current.describe();
    const bits   = info.sign + info.exponent + info.mantissa;
    const is32   = this._mode === 'float32';
    const nBits  = is32 ? 32 : 64;
    const signW  = 1;
    const expW   = is32 ? 8 : 11;
    const manW   = is32 ? 23 : 52;

    const grid = this._el('div', 'ieee754-bit-grid');

    bits.split('').forEach((bit, idx) => {
      const cell = this._el('div', 'ieee754-bit-cell');
      cell.textContent = bit;

      if (idx === 0)                               cell.classList.add('sign');
      else if (idx < signW + expW)                 cell.classList.add('exp');
      else                                         cell.classList.add('man');

      cell.title = `Bit ${idx} (${idx < 1 ? 'sign' : idx < signW + expW ? 'exponent' : 'mantissa'})`;
      cell.addEventListener('click', () => {
        this._current.toggleBit(idx);
        // Sync the other format's value input if needed
        this._refresh();
        const valInput = this._container.querySelector('.ieee754-val-input, #ieee754-val-input');
        if (valInput) valInput.value = this._current.value;
      });
      grid.appendChild(cell);
    });

    // Field labels
    const labels = this._el('div', 'ieee754-field-labels');
    const signLbl = this._el('div', 'ieee754-field-lbl sign');
    signLbl.textContent = 'S'; signLbl.style.width = `${(signW / nBits) * 100}%`;
    const expLbl  = this._el('div', 'ieee754-field-lbl exp');
    expLbl.textContent  = `EXP (${expW}b)`; expLbl.style.width = `${(expW / nBits) * 100}%`;
    const manLbl  = this._el('div', 'ieee754-field-lbl man');
    manLbl.textContent  = `MANTISSA (${manW}b)`; manLbl.style.width = `${(manW / nBits) * 100}%`;
    labels.appendChild(signLbl);
    labels.appendChild(expLbl);
    labels.appendChild(manLbl);

    this._bitGrid.appendChild(labels);
    this._bitGrid.appendChild(grid);
  }

  _renderInfo() {
    const d = this._current.describe();
    const rows = [
      ['Stored Value',   d.isNaN ? 'NaN' : d.isInfinite ? (d.isNegative ? '-Infinity' : 'Infinity') : String(d.value)],
      ['Hex Pattern',    d.hex],
      ['Sign',           d.sign + (d.isNegative ? '  (negative)' : '  (positive)')],
      ['Biased Exp',     String(d.expBiased)],
      ['Unbiased Exp',   String(d.expUnbiased)],
      ['Mantissa Bits',  d.mantissa.slice(0, 20) + (d.mantissa.length > 20 ? '...' : '')],
      ['ULP Spacing',    d.isNaN || d.isInfinite ? 'N/A' : d.ulp.toExponential(6)],
      ['Special',        [
        d.isNaN       ? 'NaN'       : null,
        d.isInfinite  ? 'Infinity'  : null,
        d.isSubnormal ? 'Subnormal' : null,
        d.isZero      ? 'Zero'      : null,
      ].filter(Boolean).join(', ') || 'Normal'],
    ];

    this._infoPanel.innerHTML = '';
    rows.forEach(([label, val]) => {
      const row   = this._el('div', 'ieee754-info-row');
      const lSpan = this._el('span', 'ieee754-info-label');
      lSpan.textContent = label;
      const vSpan = this._el('span', 'ieee754-info-value');
      vSpan.textContent = val;
      row.appendChild(lSpan);
      row.appendChild(vSpan);
      this._infoPanel.appendChild(row);
    });
  }

  /** Convenience element factory. */
  _el(tag, className) {
    const el = document.createElement(tag);
    if (className) el.className = className.trim();
    return el;
  }
}

/* ─────────────────────────── Exports ───────────────────────────────────── */

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { IEEE754Float32, IEEE754Float64, IEEE754BitExplorer, toBinaryString, ulpFloat32, ulpFloat64 };
}

if (typeof window !== 'undefined') {
  window.IEEE754Float32    = IEEE754Float32;
  window.IEEE754Float64    = IEEE754Float64;
  window.IEEE754BitExplorer = IEEE754BitExplorer;

  document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('ieee754-explorer')) {
      new IEEE754BitExplorer('ieee754-explorer');
    }
  });
}
