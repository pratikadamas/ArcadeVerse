(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeOklabGamutMapper = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function srgbToLinearChannel(c) {
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }

  function linearToSrgbChannel(c) {
    var clamped = Math.max(0, Math.min(1, c));
    return clamped <= 0.0031308
      ? 12.92 * clamped
      : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  }

  function srgbToLinear(rgb) {
    if (!rgb || typeof rgb.r !== 'number' || typeof rgb.g !== 'number' || typeof rgb.b !== 'number') {
      throw new Error('RGB must be an object with numeric r, g, b.');
    }
    return {
      r: srgbToLinearChannel(rgb.r),
      g: srgbToLinearChannel(rgb.g),
      b: srgbToLinearChannel(rgb.b)
    };
  }

  function linearToSrgb(lin) {
    return {
      r: linearToSrgbChannel(lin.r),
      g: linearToSrgbChannel(lin.g),
      b: linearToSrgbChannel(lin.b)
    };
  }

  function linearSrgbToOklab(lin) {
    var l = 0.4122214708 * lin.r + 0.5363325363 * lin.g + 0.0514459929 * lin.b;
    var m = 0.2119034982 * lin.r + 0.6806995451 * lin.g + 0.1073969566 * lin.b;
    var s = 0.0883024619 * lin.r + 0.2817188376 * lin.g + 0.6299787005 * lin.b;

    var l_ = Math.cbrt(l);
    var m_ = Math.cbrt(m);
    var s_ = Math.cbrt(s);

    return {
      L: 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
      a: 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
      b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_
    };
  }

  function oklabToLinearSrgb(lab) {
    var l_ = lab.L + 0.3963377774 * lab.a + 0.2158037573 * lab.b;
    var m_ = lab.L - 0.1055613458 * lab.a - 0.0638541728 * lab.b;
    var s_ = lab.L - 0.0894841775 * lab.a - 1.2914855480 * lab.b;

    var l = l_ * l_ * l_;
    var m = m_ * m_ * m_;
    var s = s_ * s_ * s_;

    return {
      r: +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      g: -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      b: -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
    };
  }

  function srgbToOklab(rgb) {
    return linearSrgbToOklab(srgbToLinear(rgb));
  }

  function oklabToOklch(lab) {
    var C = Math.hypot(lab.a, lab.b);
    var h = C < 1e-7 ? 0 : (Math.atan2(lab.b, lab.a) * 180) / Math.PI;
    if (h < 0) h += 360;
    return { L: lab.L, C: C, h: h };
  }

  function oklchToOklab(lch) {
    var rad = (lch.h * Math.PI) / 180;
    return {
      L: lch.L,
      a: lch.C * Math.cos(rad),
      b: lch.C * Math.sin(rad)
    };
  }

  function isInGamut(lin, eps) {
    var tol = typeof eps === 'number' ? eps : 1e-6;
    return (
      lin.r >= -tol && lin.r <= 1 + tol &&
      lin.g >= -tol && lin.g <= 1 + tol &&
      lin.b >= -tol && lin.b <= 1 + tol
    );
  }

  /**
   * Clips an Oklch color into the sRGB [0,1]^3 gamut via binary-search chroma reduction,
   * preserving perceptual lightness L and hue h.
   */
  function clipOklchToSrgb(lch) {
    if (!lch || !Number.isFinite(lch.L) || !Number.isFinite(lch.C) || !Number.isFinite(lch.h)) {
      throw new Error('Oklch color must have finite L, C, h.');
    }
    if (lch.L <= 0) return { r: 0, g: 0, b: 0, clippedC: 0 };
    if (lch.L >= 1) return { r: 1, g: 1, b: 1, clippedC: 0 };

    var targetC = Math.max(0, lch.C);
    var direct = oklabToLinearSrgb(oklchToOklab({ L: lch.L, C: targetC, h: lch.h }));
    if (isInGamut(direct, 1e-6)) {
      var srgb = linearToSrgb(direct);
      srgb.clippedC = targetC;
      return srgb;
    }

    var lo = 0;
    var hi = targetC;
    for (var i = 0; i < 48; i++) {
      var mid = 0.5 * (lo + hi);
      var lin = oklabToLinearSrgb(oklchToOklab({ L: lch.L, C: mid, h: lch.h }));
      if (isInGamut(lin, 0)) {
        lo = mid;
      } else {
        hi = mid;
      }
    }

    var finalLin = oklabToLinearSrgb(oklchToOklab({ L: lch.L, C: lo, h: lch.h }));
    var out = linearToSrgb(finalLin);
    out.clippedC = lo;
    return out;
  }

  /**
   * Smoothly interpolates two Oklch colors using shortest-arc hue blending and gamut clipping.
   */
  function interpolateOklch(c1, c2, t) {
    var u = Math.max(0, Math.min(1, t));
    var dh = ((c2.h - c1.h + 540) % 360) - 180;
    var lch = {
      L: c1.L + (c2.L - c1.L) * u,
      C: c1.C + (c2.C - c1.C) * u,
      h: (c1.h + dh * u + 360) % 360
    };
    return {
      lch: lch,
      srgb: clipOklchToSrgb(lch)
    };
  }

  function srgbToHex(rgb) {
    var toHex = function (v) {
      var n = Math.max(0, Math.min(255, Math.round(v * 255)));
      return n.toString(16).padStart(2, '0');
    };
    return '#' + toHex(rgb.r) + toHex(rgb.g) + toHex(rgb.b);
  }

  function mount(container) {
    if (typeof document === 'undefined' || !container) {
      return null;
    }

    var state = { L: 0.7, C: 0.25, h: 145 };

    container.innerHTML = '';
    var rootEl = document.createElement('div');
    rootEl.className = 'okl-root';
    rootEl.innerHTML =
      '<div class="okl-header"><div class="okl-title">Oklab / Oklch Gamut Clipper</div></div>' +
      '<div class="okl-controls">' +
      '  <label class="okl-row"><span>L</span><input type="range" data-k="L" min="0" max="1" step="0.01" value="0.7"><span data-v="L">0.70</span></label>' +
      '  <label class="okl-row"><span>C</span><input type="range" data-k="C" min="0" max="0.4" step="0.005" value="0.25"><span data-v="C">0.250</span></label>' +
      '  <label class="okl-row"><span>h</span><input type="range" data-k="h" min="0" max="360" step="1" value="145"><span data-v="h">145</span></label>' +
      '</div>' +
      '<div class="okl-swatch"></div>' +
      '<div class="okl-info"></div>' +
      '<div class="okl-gradient"></div>';

    container.appendChild(rootEl);

    var swatchEl = rootEl.querySelector('.okl-swatch');
    var infoEl = rootEl.querySelector('.okl-info');
    var gradEl = rootEl.querySelector('.okl-gradient');

    function render() {
      var clipped = clipOklchToSrgb(state);
      var hex = srgbToHex(clipped);
      swatchEl.style.background = hex;
      infoEl.textContent = 'sRGB: ' + hex + ' | Clipped C: ' + clipped.clippedC.toFixed(4) +
        ' (Requested: ' + state.C.toFixed(3) + ')';

      var stops = [];
      for (var i = 0; i <= 10; i++) {
        var interp = interpolateOklch(state, { L: 0.55, C: 0.22, h: (state.h + 140) % 360 }, i / 10);
        stops.push(srgbToHex(interp.srgb) + ' ' + (i * 10) + '%');
      }
      gradEl.style.background = 'linear-gradient(90deg, ' + stops.join(', ') + ')';
    }

    rootEl.querySelector('.okl-controls').addEventListener('input', function (evt) {
      var k = evt.target.getAttribute('data-k');
      if (!k) return;
      state[k] = parseFloat(evt.target.value);
      rootEl.querySelector('[data-v="' + k + '"]').textContent =
        k === 'h' ? String(state[k]) : state[k].toFixed(k === 'C' ? 3 : 2);
      render();
    });

    render();

    return {
      render: render,
      destroy: function () {
        container.innerHTML = '';
      }
    };
  }

  return {
    srgbToLinear: srgbToLinear,
    linearToSrgb: linearToSrgb,
    linearSrgbToOklab: linearSrgbToOklab,
    oklabToLinearSrgb: oklabToLinearSrgb,
    srgbToOklab: srgbToOklab,
    oklabToOklch: oklabToOklch,
    oklchToOklab: oklchToOklab,
    isInGamut: isInGamut,
    clipOklchToSrgb: clipOklchToSrgb,
    interpolateOklch: interpolateOklch,
    srgbToHex: srgbToHex,
    mount: mount
  };
}));
