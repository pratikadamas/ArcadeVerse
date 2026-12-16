(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeArithmeticRansCoder = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function computeShannonEntropy(symbols) {
    if (!symbols || symbols.length === 0) return 0;
    var counts = new Map();
    for (var i = 0; i < symbols.length; i++) {
      counts.set(symbols[i], (counts.get(symbols[i]) || 0) + 1);
    }
    var n = symbols.length;
    var h = 0;
    counts.forEach(function (c) {
      var p = c / n;
      h -= p * Math.log2(p);
    });
    return h;
  }

  function buildFrequencyTable(symbols, scaleBits) {
    var bits = scaleBits || 12;
    var M = 1 << bits;
    var counts = new Map();
    for (var i = 0; i < symbols.length; i++) {
      counts.set(symbols[i], (counts.get(symbols[i]) || 0) + 1);
    }

    var uniq = Array.from(counts.keys());
    var n = symbols.length;
    var freqs = new Map();
    var sum = 0;

    uniq.forEach(function (sym) {
      var f = Math.max(1, Math.floor((counts.get(sym) / n) * M));
      freqs.set(sym, f);
      sum += f;
    });

    // Adjust to exact M
    var idx = 0;
    while (sum < M) {
      var s = uniq[idx % uniq.length];
      freqs.set(s, freqs.get(s) + 1);
      sum++;
      idx++;
    }
    while (sum > M) {
      var s2 = uniq[idx % uniq.length];
      if (freqs.get(s2) > 1) {
        freqs.set(s2, freqs.get(s2) - 1);
        sum--;
      }
      idx++;
    }

    var cumFreq = new Map();
    var symAt = new Array(M);
    var cur = 0;
    uniq.forEach(function (sym) {
      var f = freqs.get(sym);
      cumFreq.set(sym, cur);
      for (var k = 0; k < f; k++) symAt[cur + k] = sym;
      cur += f;
    });

    return {
      scaleBits: bits,
      M: M,
      freqs: freqs,
      cumFreq: cumFreq,
      symAt: symAt,
      length: symbols.length
    };
  }

  function ransEncode(symbols, scaleBits) {
    if (!symbols || symbols.length === 0) {
      return { state: 0, words: [], table: null };
    }
    var table = buildFrequencyTable(symbols, scaleBits || 12);
    var bits = table.scaleBits;
    var L = 1 << 16;
    var x = L;
    var words = [];

    for (var i = symbols.length - 1; i >= 0; i--) {
      var sym = symbols[i];
      var f = table.freqs.get(sym);
      var c = table.cumFreq.get(sym);
      var xMax = ((L >> bits) << 16) * f;
      while (x >= xMax) {
        words.push(x & 0xffff);
        x >>>= 16;
      }
      x = Math.floor(x / f) * table.M + (x % f) + c;
    }

    return {
      state: x,
      words: words,
      table: table,
      totalBits: words.length * 16 + 32
    };
  }

  function ransDecode(encoded) {
    if (!encoded || !encoded.table) return [];
    var table = encoded.table;
    var bits = table.scaleBits;
    var mask = table.M - 1;
    var L = 1 << 16;
    var x = encoded.state;
    var words = encoded.words.slice();
    var out = new Array(table.length);

    for (var i = 0; i < table.length; i++) {
      var slot = x & mask;
      var sym = table.symAt[slot];
      var f = table.freqs.get(sym);
      var c = table.cumFreq.get(sym);
      out[i] = sym;
      x = f * (x >>> bits) + slot - c;
      while (x < L && words.length > 0) {
        x = ((x << 16) | words.pop()) >>> 0;
      }
    }
    return out;
  }

  function arithmeticEncode(symbols) {
    if (!symbols || symbols.length === 0) {
      return { bits: [], table: null };
    }
    var table = buildFrequencyTable(symbols, 12);
    var TOP = 0xffffffff;
    var HALF = 0x80000000;
    var Q1 = 0x40000000;
    var Q3 = 0xc0000000;

    var low = 0;
    var high = TOP;
    var pending = 0;
    var outBits = [];

    function emit(bit) {
      outBits.push(bit);
      while (pending > 0) {
        outBits.push(bit ^ 1);
        pending--;
      }
    }

    for (var i = 0; i < symbols.length; i++) {
      var sym = symbols[i];
      var c = table.cumFreq.get(sym);
      var f = table.freqs.get(sym);
      var range = high - low + 1;
      high = low + Math.floor((range * (c + f)) / table.M) - 1;
      low = low + Math.floor((range * c) / table.M);

      while (true) {
        if (high < HALF) {
          emit(0);
        } else if (low >= HALF) {
          emit(1);
          low -= HALF;
          high -= HALF;
        } else if (low >= Q1 && high < Q3) {
          pending++;
          low -= Q1;
          high -= Q1;
        } else {
          break;
        }
        low = (low * 2) >>> 0;
        high = (high * 2 + 1) >>> 0;
      }
    }

    pending++;
    emit(low < Q1 ? 0 : 1);

    return { bits: outBits, table: table, totalBits: outBits.length };
  }

  function arithmeticDecode(encoded) {
    if (!encoded || !encoded.table) return [];
    var table = encoded.table;
    var bits = encoded.bits;
    var TOP = 0xffffffff;
    var HALF = 0x80000000;
    var Q1 = 0x40000000;
    var Q3 = 0xc0000000;

    var bitIdx = 0;
    function readBit() {
      return bitIdx < bits.length ? bits[bitIdx++] : 0;
    }

    var value = 0;
    for (var b = 0; b < 32; b++) {
      value = ((value * 2) + readBit()) >>> 0;
    }

    var low = 0;
    var high = TOP;
    var out = new Array(table.length);

    for (var i = 0; i < table.length; i++) {
      var range = high - low + 1;
      var scaled = Math.floor(((value - low + 1) * table.M - 1) / range);
      var sym = table.symAt[Math.max(0, Math.min(table.M - 1, scaled))];
      var c = table.cumFreq.get(sym);
      var f = table.freqs.get(sym);
      out[i] = sym;

      high = low + Math.floor((range * (c + f)) / table.M) - 1;
      low = low + Math.floor((range * c) / table.M);

      while (true) {
        if (high < HALF) {
          // E1
        } else if (low >= HALF) {
          value -= HALF;
          low -= HALF;
          high -= HALF;
        } else if (low >= Q1 && high < Q3) {
          value -= Q1;
          low -= Q1;
          high -= Q1;
        } else {
          break;
        }
        low = (low * 2) >>> 0;
        high = (high * 2 + 1) >>> 0;
        value = ((value * 2) + readBit()) >>> 0;
      }
    }

    return out;
  }

  var modalEl = null;

  function openModal() {
    if (typeof document === 'undefined') return;
    if (modalEl) {
      modalEl.classList.add('is-open');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.className = 'arc-modal is-open';
    modalEl.innerHTML =
      '<div class="arc-dialog" role="dialog" aria-modal="true" aria-label="Arithmetic and rANS Entropy Lab">' +
      '  <div class="arc-header">' +
      '    <h2>Arithmetic Range Coder &amp; rANS Entropy Lab</h2>' +
      '    <button type="button" class="arc-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <textarea id="arc-input" rows="3">aaaaabbbccdeeeeeeee</textarea>' +
      '  <pre id="arc-stats"></pre>' +
      '</div>';

    document.body.appendChild(modalEl);

    var inputEl = modalEl.querySelector('#arc-input');
    var statsEl = modalEl.querySelector('#arc-stats');

    function update() {
      var syms = Array.from(inputEl.value);
      var h = computeShannonEntropy(syms);
      var rans = ransEncode(syms);
      var arith = arithmeticEncode(syms);
      statsEl.textContent =
        'Symbols: ' + syms.length + '\n' +
        'Shannon Entropy: ' + h.toFixed(3) + ' bits/sym\n' +
        'rANS Total Bits: ' + rans.totalBits + ' (' + (rans.totalBits / Math.max(1, syms.length)).toFixed(3) + ' bits/sym)\n' +
        'Arithmetic Bits: ' + arith.totalBits + ' (' + (arith.totalBits / Math.max(1, syms.length)).toFixed(3) + ' bits/sym)';
    }

    inputEl.addEventListener('input', update);
    modalEl.querySelector('.arc-close').addEventListener('click', closeModal);
    update();
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    computeShannonEntropy: computeShannonEntropy,
    buildFrequencyTable: buildFrequencyTable,
    ransEncode: ransEncode,
    ransDecode: ransDecode,
    arithmeticEncode: arithmeticEncode,
    arithmeticDecode: arithmeticDecode,
    openModal: openModal,
    closeModal: closeModal
  };
});
