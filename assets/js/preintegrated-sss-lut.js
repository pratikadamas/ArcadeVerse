(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadePreintegratedSssLut = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SKIN_VARIANCES = { r: 0.22, g: 0.06, b: 0.025 };

  function gaussian1D(x, variance) {
    return Math.exp(-(x * x) / (2 * variance)) / Math.sqrt(2 * Math.PI * variance);
  }

  function integrateSkinScatter(ndotl, curvature) {
    var theta = Math.acos(Math.max(-1, Math.min(1, ndotl)));
    var radius = 1 / Math.max(0.05, curvature);
    var samples = 48;
    var step = (Math.PI * 2) / samples;

    var accR = 0; var normR = 0;
    var accG = 0; var normG = 0;
    var accB = 0; var normB = 0;

    for (var i = 0; i < samples; i += 1) {
      var a = -Math.PI + (i + 0.5) * step;
      var dist = 2 * radius * Math.sin(Math.abs(a) * 0.5);
      var diffuse = Math.max(0, Math.cos(theta + a));

      var wr = gaussian1D(dist, SKIN_VARIANCES.r);
      var wg = gaussian1D(dist, SKIN_VARIANCES.g);
      var wb = gaussian1D(dist, SKIN_VARIANCES.b);

      accR += diffuse * wr; normR += wr;
      accG += diffuse * wg; normG += wg;
      accB += diffuse * wb; normB += wb;
    }

    return {
      r: accR / Math.max(1e-6, normR),
      g: accG / Math.max(1e-6, normG),
      b: accB / Math.max(1e-6, normB)
    };
  }

  function bakeLut(width, height) {
    var w = width || 64;
    var h = height || 32;
    var data = [];
    for (var y = 0; y < h; y += 1) {
      var curv = 0.2 + (y / Math.max(1, h - 1)) * 1.8;
      for (var x = 0; x < w; x += 1) {
        var ndotl = -1 + (x / Math.max(1, w - 1)) * 2;
        data.push(integrateSkinScatter(ndotl, curv));
      }
    }
    return { width: w, height: h, data: data };
  }

  function mountSssLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'av-sss-shell';
    var canvas = document.createElement('canvas');
    canvas.className = 'av-sss-canvas';
    canvas.width = 512;
    canvas.height = 256;
    wrap.appendChild(canvas);
    container.appendChild(wrap);

    var lut = bakeLut(64, 32);
    var ctx = canvas.getContext('2d');
    var cw = canvas.width / lut.width;
    var ch = canvas.height / lut.height;
    for (var y = 0; y < lut.height; y += 1) {
      for (var x = 0; x < lut.width; x += 1) {
        var c = lut.data[y * lut.width + x];
        ctx.fillStyle = 'rgb(' + Math.round(c.r * 255) + ',' + Math.round(c.g * 255) + ',' + Math.round(c.b * 255) + ')';
        ctx.fillRect(x * cw, y * ch, Math.ceil(cw), Math.ceil(ch));
      }
    }
    return lut;
  }

  return {
    integrateSkinScatter: integrateSkinScatter,
    bakeLut: bakeLut,
    mountSssLab: mountSssLab
  };
}));
