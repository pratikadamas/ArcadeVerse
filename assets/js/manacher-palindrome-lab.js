/**
 * Manacher's O(N) Longest Palindromic Substring Radius-Array Debugger
 * Pure Vanilla JS + CSS3 #-sentinel padding and P[i] mirror-reuse solver.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ManacherPalindromeLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function manacher(s) {
    if (!s || s.length === 0) return { longest: '', P: [], t: '' };
    const t = '^#' + s.split('').join('#') + '#$';
    const n = t.length;
    const P = new Int32Array(n);
    let C = 0, R = 0;

    for (let i = 1; i < n - 1; i++) {
      const mirror = 2 * C - i;
      if (i < R) P[i] = Math.min(R - i, P[mirror]);
      while (t[i + 1 + P[i]] === t[i - 1 - P[i]]) P[i]++;
      if (i + P[i] > R) {
        C = i;
        R = i + P[i];
      }
    }

    let maxLen = 0, centerIdx = 0;
    for (let i = 1; i < n - 1; i++) {
      if (P[i] > maxLen) {
        maxLen = P[i];
        centerIdx = i;
      }
    }
    const start = Math.floor((centerIdx - maxLen) / 2);
    return {
      longest: s.slice(start, start + maxLen),
      P: Array.from(P),
      t: t
    };
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'manacher-lab-shell';
    root.innerHTML = '<h2>Manacher O(N) Palindrome Debugger</h2><p>Sentinel Padding &amp; Mirror-Index Reuse</p>';
    const pre = document.createElement('pre');
    pre.className = 'manacher-lab-output';
    const res = manacher('babad');
    pre.textContent = 'Input: babad | Longest: ' + res.longest;
    root.appendChild(pre);
    container.appendChild(root);
    return { render: function () {} };
  }

  return {
    manacher: manacher,
    initUI: initUI
  };
}));
