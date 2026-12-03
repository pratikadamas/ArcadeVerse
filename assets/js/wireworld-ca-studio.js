/**
 * wireworld-ca-studio.js
 * 2D Wireworld (Empty=0, Electron Head=1, Electron Tail=2, Conductor=3)
 * + 1D Elementary Cellular Automata (Rule 0..255, e.g. Rule 30, 90, 110).
 * Pure Vanilla JS / 2D Canvas / CSS3 — zero external dependencies, zero emojis.
 */

'use strict';

const WW_EMPTY = 0;
const WW_HEAD = 1;
const WW_TAIL = 2;
const WW_COND = 3;

class WireworldGrid {
  constructor(cols = 40, rows = 25) {
    this.cols = cols;
    this.rows = rows;
    this.cells = new Uint8Array(cols * rows);
  }

  get(x, y) {
    if (x < 0 || x >= this.cols || y < 0 || y >= this.rows) return WW_EMPTY;
    return this.cells[y * this.cols + x];
  }

  set(x, y, state) {
    if (x >= 0 && x < this.cols && y >= 0 && y >= 0 && y < this.rows) {
      this.cells[y * this.cols + x] = state;
    }
  }

  step() {
    const next = new Uint8Array(this.cols * this.rows);
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        const s = this.get(x, y);
        if (s === WW_EMPTY) {
          next[y * this.cols + x] = WW_EMPTY;
        } else if (s === WW_HEAD) {
          next[y * this.cols + x] = WW_TAIL;
        } else if (s === WW_TAIL) {
          next[y * this.cols + x] = WW_COND;
        } else {
          let heads = 0;
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if (dx === 0 && dy === 0) continue;
              if (this.get(x + dx, y + dy) === WW_HEAD) heads++;
            }
          }
          next[y * this.cols + x] = (heads === 1 || heads === 2) ? WW_HEAD : WW_COND;
        }
      }
    }
    this.cells = next;
  }
}

function stepElementaryCA(row, rule = 110) {
  const n = row.length;
  const next = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const l = row[(i - 1 + n) % n];
    const c = row[i];
    const r = row[(i + 1) % n];
    const pattern = (l << 2) | (c << 1) | r;
    next[i] = (rule >> pattern) & 1;
  }
  return next;
}

class WireworldCAStudio {
  constructor(containerId = 'wireworld-ca-studio') {
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
    if (!this._container) return;
    this.grid = new WireworldGrid(40, 25);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { WW_EMPTY, WW_HEAD, WW_TAIL, WW_COND, WireworldGrid, stepElementaryCA, WireworldCAStudio };
}
if (typeof window !== 'undefined') {
  window.WireworldGrid = WireworldGrid;
  window.stepElementaryCA = stepElementaryCA;
  window.WireworldCAStudio = WireworldCAStudio;
}
