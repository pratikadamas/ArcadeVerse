(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeLzwPrefixTrieLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function lzwEncode(input) {
    var dict = new Map();
    for (var i = 0; i < 256; i += 1) dict.set(String.fromCharCode(i), i);
    var nextCode = 256;
    var w = '';
    var codes = [];
    for (var j = 0; j < input.length; j += 1) {
      var c = input[j];
      var wc = w + c;
      if (dict.has(wc)) {
        w = wc;
      } else {
        codes.push(dict.get(w));
        if (nextCode < 4096) {
          dict.set(wc, nextCode);
          nextCode += 1;
        }
        w = c;
      }
    }
    if (w !== '') codes.push(dict.get(w));
    return codes;
  }

  function lzwDecode(codes) {
    if (!codes || codes.length === 0) return '';
    var dict = new Map();
    for (var i = 0; i < 256; i += 1) dict.set(i, String.fromCharCode(i));
    var nextCode = 256;
    var w = dict.get(codes[0]);
    var out = [w];
    for (var j = 1; j < codes.length; j += 1) {
      var k = codes[j];
      var entry;
      if (dict.has(k)) {
        entry = dict.get(k);
      } else if (k === nextCode) {
        entry = w + w[0];
      } else {
        throw new Error('Invalid LZW code: ' + k);
      }
      out.push(entry);
      if (nextCode < 4096) {
        dict.set(nextCode, w + entry[0]);
        nextCode += 1;
      }
      w = entry;
    }
    return out.join('');
  }

  function mountLzwLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'av-lzw-shell';
    var canvas = document.createElement('canvas');
    canvas.className = 'av-lzw-canvas';
    canvas.width = 640;
    canvas.height = 300;
    wrap.appendChild(canvas);
    container.appendChild(wrap);
    return { canvas: canvas };
  }

  return {
    lzwEncode: lzwEncode,
    lzwDecode: lzwDecode,
    mountLzwLab: mountLzwLab
  };
}));
