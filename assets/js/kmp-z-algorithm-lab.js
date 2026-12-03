/**
 * kmp-z-algorithm-lab.js
 * Knuth-Morris-Pratt (KMP) LPS prefix table & streaming matcher,
 * Z-Algorithm [L, R] Z-box matcher, and naive comparison baseline.
 * Pure Vanilla JS / Canvas / CSS3 — zero external libs, zero emojis.
 */

'use strict';

function computeLPS(pattern) {
  const m = pattern.length;
  const lps = new Int32Array(m);
  let len = 0;
  for (let i = 1; i < m; ) {
    if (pattern[i] === pattern[len]) {
      lps[i++] = ++len;
    } else if (len > 0) {
      len = lps[len - 1];
    } else {
      lps[i++] = 0;
    }
  }
  return lps;
}

function kmpSearch(text, pattern) {
  if (pattern.length === 0) return { matches: [], comparisons: 0, lps: new Int32Array(0) };
  const lps = computeLPS(pattern);
  const matches = [];
  let comparisons = 0;
  let i = 0, j = 0;
  while (i < text.length) {
    comparisons++;
    if (text[i] === pattern[j]) {
      i++; j++;
      if (j === pattern.length) {
        matches.push(i - j);
        j = lps[j - 1];
      }
    } else if (j > 0) {
      j = lps[j - 1];
    } else {
      i++;
    }
  }
  return { matches, comparisons, lps };
}

function computeZArray(s) {
  const n = s.length;
  const z = new Int32Array(n);
  let l = 0, r = 0;
  for (let i = 1; i < n; i++) {
    if (i <= r) z[i] = Math.min(r - i + 1, z[i - l]);
    while (i + z[i] < n && s[z[i]] === s[i + z[i]]) z[i]++;
    if (i + z[i] - 1 > r) {
      l = i;
      r = i + z[i] - 1;
    }
  }
  return z;
}

function zSearch(text, pattern) {
  if (pattern.length === 0) return { matches: [], zArray: new Int32Array(0) };
  const concat = pattern + '\0' + text;
  const zArray = computeZArray(concat);
  const matches = [];
  const offset = pattern.length + 1;
  for (let i = offset; i < concat.length; i++) {
    if (zArray[i] === pattern.length) matches.push(i - offset);
  }
  return { matches, zArray };
}

class KMPZAlgorithmLab {
  constructor(containerId = 'kmp-z-algorithm-lab') {
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { computeLPS, kmpSearch, computeZArray, zSearch, KMPZAlgorithmLab };
}
if (typeof window !== 'undefined') {
  window.KMPZAlgorithmLab = KMPZAlgorithmLab;
}
