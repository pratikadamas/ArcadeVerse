(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeDattorroPlateReverb = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function createAllpass(length, gain) {
    var buf = new Float64Array(length);
    var idx = 0;
    return function (x) {
      var delayed = buf[idx];
      var out = -gain * x + delayed;
      buf[idx] = x + gain * out;
      idx = (idx + 1) % length;
      return out;
    };
  }

  function processDattorroImpulse(length, decay) {
    var d = Math.max(0, Math.min(1, typeof decay === 'number' ? decay : 0.75));
    var ap1 = createAllpass(142, 0.75);
    var ap2 = createAllpass(107, 0.75);
    var ap3 = createAllpass(379, 0.625);
    var ap4 = createAllpass(277, 0.625);

    var tankL = new Float64Array(1024);
    var tankR = new Float64Array(1187);
    var iL = 0; var iR = 0;
    var outL = new Float64Array(length);
    var outR = new Float64Array(length);

    for (var n = 0; n < length; n += 1) {
      var inp = n === 0 ? 1.0 : 0.0;
      var diff = ap4(ap3(ap2(ap1(inp))));
      var fbL = tankR[iR] * d;
      var fbR = tankL[iL] * d;
      tankL[iL] = diff + fbL;
      tankR[iR] = diff + fbR;
      outL[n] = tankL[iL];
      outR[n] = tankR[iR];
      iL = (iL + 1) % tankL.length;
      iR = (iR + 1) % tankR.length;
    }
    return { left: outL, right: outR };
  }

  function mountDattorroLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'av-dpr-shell';
    var canvas = document.createElement('canvas');
    canvas.className = 'av-dpr-canvas';
    canvas.width = 640;
    canvas.height = 280;
    wrap.appendChild(canvas);
    container.appendChild(wrap);
    return { canvas: canvas };
  }

  return {
    createAllpass: createAllpass,
    processDattorroImpulse: processDattorroImpulse,
    mountDattorroLab: mountDattorroLab
  };
}));
