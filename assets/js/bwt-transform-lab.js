/**
 * Burrows-Wheeler Transform (BWT), LF-Mapping & Move-to-Front Lab
 * Pure Vanilla JS implementation of BWT forward/inverse via LF-mapping,
 * Move-to-Front (MTF) encoding/decoding, and interactive visualization.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BWTTransformLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function bwtTransform(input) {
    const n = input.length;
    if (n === 0) return { bwt: '', primaryIndex: 0, rotations: [] };

    const indices = [];
    for (let i = 0; i < n; i++) indices.push(i);

    indices.sort(function (a, b) {
      for (let k = 0; k < n; k++) {
        const ca = input.charCodeAt((a + k) % n);
        const cb = input.charCodeAt((b + k) % n);
        if (ca !== cb) return ca - cb;
      }
      return 0;
    });

    let bwt = '';
    let primaryIndex = 0;
    const rotations = [];
    for (let i = 0; i < n; i++) {
      const idx = indices[i];
      if (idx === 0) primaryIndex = i;
      bwt += input[(idx + n - 1) % n];
      rotations.push(input.slice(idx) + input.slice(0, idx));
    }

    return {
      bwt: bwt,
      primaryIndex: primaryIndex,
      rotations: rotations
    };
  }

  function inverseBWT(bwt, primaryIndex) {
    const n = bwt.length;
    if (n === 0) return '';

    const counts = new Map();
    const ranks = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const ch = bwt[i];
      const c = counts.get(ch) || 0;
      ranks[i] = c;
      counts.set(ch, c + 1);
    }

    const sortedChars = Array.from(counts.keys()).sort();
    const firstOcc = new Map();
    let total = 0;
    for (let i = 0; i < sortedChars.length; i++) {
      const ch = sortedChars[i];
      firstOcc.set(ch, total);
      total += counts.get(ch);
    }

    const result = new Array(n);
    let row = primaryIndex;
    for (let i = n - 1; i >= 0; i--) {
      const ch = bwt[row];
      result[i] = ch;
      row = firstOcc.get(ch) + ranks[row];
    }

    return result.join('');
  }

  function mtfEncode(str) {
    const alphabet = [];
    for (let i = 0; i < 256; i++) alphabet.push(String.fromCharCode(i));
    const out = [];
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      const idx = alphabet.indexOf(ch);
      out.push(idx);
      alphabet.splice(idx, 1);
      alphabet.unshift(ch);
    }
    return out;
  }

  function mtfDecode(codes) {
    const alphabet = [];
    for (let i = 0; i < 256; i++) alphabet.push(String.fromCharCode(i));
    let out = '';
    for (let i = 0; i < codes.length; i++) {
      const idx = codes[i];
      const ch = alphabet[idx];
      out += ch;
      alphabet.splice(idx, 1);
      alphabet.unshift(ch);
    }
    return out;
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'bwt-lab-shell';

    const header = document.createElement('div');
    header.className = 'bwt-lab-header';
    header.innerHTML = '<h2>Burrows-Wheeler Transform &amp; MTF Lab</h2><p>LF-Mapping Inversion &amp; Move-to-Front Encoding</p>';

    const controls = document.createElement('div');
    controls.className = 'bwt-lab-controls';
    controls.innerHTML =
      '<input type="text" value="BANANA$" data-role="input" aria-label="Input string">' +
      '<button type="button" data-action="run">Transform</button>';

    const output = document.createElement('pre');
    output.className = 'bwt-lab-output';

    root.appendChild(header);
    root.appendChild(controls);
    root.appendChild(output);
    container.appendChild(root);

    const inputEl = controls.querySelector('[data-role="input"]');

    function render() {
      const text = inputEl.value || '';
      const res = bwtTransform(text);
      const mtf = mtfEncode(res.bwt);
      const restored = inverseBWT(res.bwt, res.primaryIndex);
      output.textContent =
        'BWT: ' + res.bwt + ' (primaryIndex=' + res.primaryIndex + ')\n' +
        'MTF: [' + mtf.join(', ') + ']\n' +
        'Inverse BWT: ' + restored;
    }

    controls.querySelector('[data-action="run"]').addEventListener('click', render);
    render();
    return { render: render };
  }

  return {
    bwtTransform: bwtTransform,
    inverseBWT: inverseBWT,
    mtfEncode: mtfEncode,
    mtfDecode: mtfDecode,
    initUI: initUI
  };
}));
