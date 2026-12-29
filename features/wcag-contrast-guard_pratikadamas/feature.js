(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeWcagContrastGuard = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function parseColor(input) {
    if (input && typeof input === 'object' && Number.isFinite(input.r) && Number.isFinite(input.g) && Number.isFinite(input.b)) {
      return {
        r: Math.max(0, Math.min(255, Math.round(input.r))),
        g: Math.max(0, Math.min(255, Math.round(input.g))),
        b: Math.max(0, Math.min(255, Math.round(input.b)))
      };
    }
    if (typeof input !== 'string') {
      throw new Error('Color must be a hex/rgb string or {r,g,b} object.');
    }
    var s = input.trim();
    var hex3 = /^#([0-9a-f]{3})$/i.exec(s);
    if (hex3) {
      return {
        r: parseInt(hex3[1][0] + hex3[1][0], 16),
        g: parseInt(hex3[1][1] + hex3[1][1], 16),
        b: parseInt(hex3[1][2] + hex3[1][2], 16)
      };
    }
    var hex6 = /^#([0-9a-f]{6})$/i.exec(s);
    if (hex6) {
      return {
        r: parseInt(hex6[1].slice(0, 2), 16),
        g: parseInt(hex6[1].slice(2, 4), 16),
        b: parseInt(hex6[1].slice(4, 6), 16)
      };
    }
    var rgbMatch = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*[\d.]+)?\s*\)$/i.exec(s);
    if (rgbMatch) {
      return {
        r: Math.max(0, Math.min(255, parseInt(rgbMatch[1], 10))),
        g: Math.max(0, Math.min(255, parseInt(rgbMatch[2], 10))),
        b: Math.max(0, Math.min(255, parseInt(rgbMatch[3], 10)))
      };
    }
    throw new Error('Unsupported color format: ' + input);
  }

  function linearizeChannel(c255) {
    var s = c255 / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  }

  function relativeLuminance(color) {
    var rgb = parseColor(color);
    var r = linearizeChannel(rgb.r);
    var g = linearizeChannel(rgb.g);
    var b = linearizeChannel(rgb.b);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function contrastRatio(fg, bg) {
    var l1 = relativeLuminance(fg);
    var l2 = relativeLuminance(bg);
    var lighter = Math.max(l1, l2);
    var darker = Math.min(l1, l2);
    return (lighter + 0.05) / (darker + 0.05);
  }

  function evaluateContrast(fg, bg) {
    var ratio = contrastRatio(fg, bg);
    return {
      ratio: ratio,
      aaLarge: ratio >= 3.0,
      aaNormal: ratio >= 4.5,
      aaaLarge: ratio >= 4.5,
      aaaNormal: ratio >= 7.0
    };
  }

  function toHex(rgb) {
    var hex = function (n) {
      return Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
    };
    return '#' + hex(rgb.r) + hex(rgb.g) + hex(rgb.b);
  }

  function mixRgb(c1, c2, t) {
    return {
      r: c1.r + (c2.r - c1.r) * t,
      g: c1.g + (c2.g - c1.g) * t,
      b: c1.b + (c2.b - c1.b) * t
    };
  }

  function suggestCompliantColor(fg, bg, targetRatio) {
    var goal = typeof targetRatio === 'number' && targetRatio > 1 ? targetRatio : 4.5;
    var fgRgb = parseColor(fg);
    var bgRgb = parseColor(bg);
    if (contrastRatio(fgRgb, bgRgb) >= goal) {
      return toHex(fgRgb);
    }

    var bgLum = relativeLuminance(bgRgb);
    var targetEndpoint = bgLum > 0.5 ? { r: 0, g: 0, b: 0 } : { r: 255, g: 255, b: 255 };
    var lo = 0;
    var hi = 1;
    for (var i = 0; i < 24; i++) {
      var mid = 0.5 * (lo + hi);
      var candidate = mixRgb(fgRgb, targetEndpoint, mid);
      if (contrastRatio(candidate, bgRgb) >= goal) {
        hi = mid;
      } else {
        lo = mid;
      }
    }
    return toHex(mixRgb(fgRgb, targetEndpoint, hi));
  }

  var activeInstance = null;

  function init(containerOrOptions, maybeOptions) {
    if (typeof document === 'undefined') {
      return null;
    }

    var container = containerOrOptions && containerOrOptions.nodeType === 1
      ? containerOrOptions
      : document.body;
    var opts = containerOrOptions && containerOrOptions.nodeType === 1
      ? (maybeOptions || {})
      : (containerOrOptions || {});

    if (activeInstance) {
      activeInstance.destroy();
      activeInstance = null;
    }

    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var signal = controller ? controller.signal : undefined;

    var el = document.createElement('section');
    el.className = 'wcg-card';
    el.setAttribute('role', 'region');
    el.setAttribute('aria-label', 'WCAG contrast ratio checker');
    el.innerHTML =
      '<div class="wcg-title">WCAG Contrast Guard</div>' +
      '<div class="wcg-inputs">' +
      '  <label class="wcg-field">FG <input type="text" class="wcg-input" data-role="fg" value="' + (opts.fg || '#94a3b8') + '"></label>' +
      '  <label class="wcg-field">BG <input type="text" class="wcg-input" data-role="bg" value="' + (opts.bg || '#0f172a') + '"></label>' +
      '</div>' +
      '<div class="wcg-result" aria-live="polite"></div>';

    container.appendChild(el);

    var fgInput = el.querySelector('[data-role="fg"]');
    var bgInput = el.querySelector('[data-role="bg"]');
    var resEl = el.querySelector('.wcg-result');

    function render() {
      try {
        var ev = evaluateContrast(fgInput.value, bgInput.value);
        var suggestion = ev.aaNormal ? 'Compliant' : ('Suggested: ' + suggestCompliantColor(fgInput.value, bgInput.value, 4.5));
        resEl.textContent = 'Ratio: ' + ev.ratio.toFixed(2) + ':1 | AA: ' +
          (ev.aaNormal ? 'PASS' : 'FAIL') + ' | AAA: ' + (ev.aaaNormal ? 'PASS' : 'FAIL') + ' | ' + suggestion;
      } catch (err) {
        resEl.textContent = err.message;
      }
    }

    var listenerOpts = signal ? { signal: signal } : false;
    fgInput.addEventListener('input', render, listenerOpts);
    bgInput.addEventListener('input', render, listenerOpts);

    render();

    var instance = {
      render: render,
      destroy: function () {
        if (controller) {
          controller.abort();
        }
        if (el.parentNode) {
          el.parentNode.removeChild(el);
        }
        if (activeInstance === instance) {
          activeInstance = null;
        }
      }
    };

    activeInstance = instance;
    return instance;
  }

  function destroy() {
    if (activeInstance) {
      activeInstance.destroy();
      activeInstance = null;
    }
  }

  return {
    parseColor: parseColor,
    relativeLuminance: relativeLuminance,
    contrastRatio: contrastRatio,
    evaluateContrast: evaluateContrast,
    suggestCompliantColor: suggestCompliantColor,
    init: init,
    destroy: destroy
  };
}));
