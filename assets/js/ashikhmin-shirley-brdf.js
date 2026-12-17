(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeAshikhminShirleyBrdf = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function dot(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  }

  function normalize(v) {
    var len = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / len, v[1] / len, v[2] / len];
  }

  function schlickFresnel(rs, cosTheta) {
    return rs + (1 - rs) * Math.pow(Math.max(0, 1 - cosTheta), 5);
  }

  function evaluateBrdf(l, v, n, u, w, params) {
    var p = params || {};
    var nu = p.nu || 120;
    var nv = p.nv || 20;
    var rs = typeof p.rs === 'number' ? p.rs : 0.85;
    var rd = typeof p.rd === 'number' ? p.rd : 0.1;

    var nl = Math.max(0, dot(n, l));
    var nvDot = Math.max(0, dot(n, v));
    if (nl <= 1e-6 || nvDot <= 1e-6) return 0;

    var h = normalize([l[0] + v[0], l[1] + v[1], l[2] + v[2]]);
    var nh = Math.max(1e-6, dot(n, h));
    var kh = Math.max(0, dot(v, h));
    var hu = dot(h, u);
    var hw = dot(h, w);

    var denomSin = Math.max(1e-6, 1 - nh * nh);
    var exponent = (nu * hu * hu + nv * hw * hw) / denomSin;
    var specNorm = Math.sqrt((nu + 1) * (nv + 1)) / (8 * Math.PI);
    var specDenom = kh * Math.max(nl, nvDot);
    var specular = specNorm * (Math.pow(nh, exponent) / Math.max(1e-6, specDenom)) * schlickFresnel(rs, kh);

    var diffNorm = (28 * rd) / (23 * Math.PI);
    var diffuse = diffNorm * (1 - rs) * (1 - Math.pow(1 - nl * 0.5, 5)) * (1 - Math.pow(1 - nvDot * 0.5, 5));

    return specular + diffuse;
  }

  function mountBrdfStudio(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'av-brdf-shell';
    var canvas = document.createElement('canvas');
    canvas.className = 'av-brdf-canvas';
    canvas.width = 400;
    canvas.height = 400;
    wrap.appendChild(canvas);
    container.appendChild(wrap);

    var ctx = canvas.getContext('2d');
    var l = normalize([0.5, 0.5, 0.7]);
    var n = [0, 0, 1];
    var u = [1, 0, 0];
    var w = [0, 1, 0];
    var val = evaluateBrdf(l, normalize([-0.3, 0.2, 0.9]), n, u, w, { nu: 160, nv: 20 });
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, 400, 400);
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('BRDF sample: ' + val.toFixed(4), 20, 30);
    return { sample: val };
  }

  return {
    evaluateBrdf: evaluateBrdf,
    mountBrdfStudio: mountBrdfStudio
  };
}));
