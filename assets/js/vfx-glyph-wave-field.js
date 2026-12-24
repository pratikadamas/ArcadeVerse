(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeVfxGlyphWaveField = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function isReducedMotionActive() {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return true;
      }
    }
    if (typeof document !== 'undefined') {
      if (document.documentElement && document.documentElement.classList.contains('a11y-reduced-motion')) {
        return true;
      }
      if (document.body && document.body.classList.contains('arcade-reduced-motion')) {
        return true;
      }
    }
    return false;
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  /**
   * Computes bounded per-character baseline phase offsets, rotation angles,
   * and optional hover spring displacement without DOM reflow.
   */
  function computeGlyphTransforms(text, timeSec, options) {
    if (typeof text !== 'string') {
      throw new Error('Text must be a string.');
    }
    if (typeof timeSec !== 'number' || !Number.isFinite(timeSec)) {
      throw new Error('timeSec must be a finite number.');
    }

    var opts = options || {};
    var reduced = typeof opts.reducedMotion === 'boolean' ? opts.reducedMotion : isReducedMotionActive();
    var amp = typeof opts.amplitude === 'number' ? Math.max(0, opts.amplitude) : 10;
    var maxAngle = typeof opts.maxAngle === 'number' ? Math.max(0, opts.maxAngle) : 12;
    var freq = typeof opts.frequency === 'number' ? opts.frequency : 0.45;
    var speed = typeof opts.speed === 'number' ? opts.speed : 3.2;
    var charStep = typeof opts.charStep === 'number' ? opts.charStep : 18;
    var pointer = opts.pointer || null;
    var scatterRadius = typeof opts.scatterRadius === 'number' ? opts.scatterRadius : 64;
    var maxScatter = typeof opts.maxScatter === 'number' ? opts.maxScatter : 18;

    var out = new Array(text.length);
    for (var i = 0; i < text.length; i++) {
      if (reduced) {
        out[i] = { char: text[i], offsetX: 0, offsetY: 0, angleDeg: 0 };
        continue;
      }

      var phase = freq * i - speed * timeSec;
      var offsetY = clamp(amp * Math.sin(phase), -amp, amp);
      var angleDeg = clamp(maxAngle * Math.cos(phase), -maxAngle, maxAngle);
      var offsetX = 0;

      if (pointer && Number.isFinite(pointer.x) && Number.isFinite(pointer.y)) {
        var gx = i * charStep;
        var gy = 0;
        var dx = gx - pointer.x;
        var dy = gy - pointer.y;
        var dist = Math.hypot(dx, dy);
        if (dist < scatterRadius && dist > 1e-6) {
          var push = ((scatterRadius - dist) / scatterRadius) * maxScatter;
          offsetX = clamp((dx / dist) * push, -maxScatter, maxScatter);
          offsetY = clamp(offsetY + (dy / dist) * push, -(amp + maxScatter), amp + maxScatter);
        }
      }

      out[i] = {
        char: text[i],
        offsetX: offsetX,
        offsetY: offsetY,
        angleDeg: angleDeg
      };
    }

    return out;
  }

  function mount(container, options) {
    if (typeof document === 'undefined' || !container) {
      return null;
    }

    var opts = options || {};
    var text = typeof opts.text === 'string' && opts.text.length > 0 ? opts.text : 'ARCADEVERSE';
    var rafId = null;
    var startTime = Date.now();
    var pointer = null;

    container.innerHTML = '';
    var rootEl = document.createElement('div');
    rootEl.className = 'vgw-root';

    var stage = document.createElement('div');
    stage.className = 'vgw-stage';
    stage.setAttribute('role', 'img');
    stage.setAttribute('aria-label', text);

    var spans = [];
    for (var i = 0; i < text.length; i++) {
      var sp = document.createElement('span');
      sp.className = 'vgw-glyph';
      sp.setAttribute('aria-hidden', 'true');
      sp.textContent = text[i] === ' ' ? '\u00a0' : text[i];
      stage.appendChild(sp);
      spans.push(sp);
    }

    rootEl.appendChild(stage);
    container.appendChild(rootEl);

    stage.addEventListener('pointermove', function (evt) {
      var rect = stage.getBoundingClientRect();
      pointer = {
        x: evt.clientX - rect.left - 24,
        y: evt.clientY - rect.top - rect.height / 2
      };
    });

    stage.addEventListener('pointerleave', function () {
      pointer = null;
    });

    function render() {
      var t = (Date.now() - startTime) / 1000;
      var transforms = computeGlyphTransforms(text, t, { pointer: pointer });
      for (var j = 0; j < spans.length; j++) {
        var tr = transforms[j];
        spans[j].style.transform =
          'translate3d(' + tr.offsetX.toFixed(2) + 'px,' + tr.offsetY.toFixed(2) + 'px,0) rotate(' + tr.angleDeg.toFixed(2) + 'deg)';
      }
    }

    function tick() {
      render();
      if (!isReducedMotionActive()) {
        rafId = window.requestAnimationFrame(tick);
      }
    }

    tick();

    return {
      render: render,
      destroy: function () {
        if (rafId !== null && typeof window !== 'undefined') {
          window.cancelAnimationFrame(rafId);
        }
        container.innerHTML = '';
      }
    };
  }

  return {
    isReducedMotionActive: isReducedMotionActive,
    computeGlyphTransforms: computeGlyphTransforms,
    mount: mount
  };
}));
