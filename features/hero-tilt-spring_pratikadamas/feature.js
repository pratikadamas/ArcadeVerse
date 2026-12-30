(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeHeroTiltSpring = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function isTiltDisabled() {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return true;
      }
      if (window.matchMedia('(pointer: coarse)').matches) {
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

  function computeTiltAngles(pointerX, pointerY, rect, maxDeg) {
    if (!Number.isFinite(pointerX) || !Number.isFinite(pointerY)) {
      throw new Error('pointerX and pointerY must be finite numbers.');
    }
    if (!rect || !Number.isFinite(rect.width) || !Number.isFinite(rect.height) || rect.width <= 0 || rect.height <= 0) {
      throw new Error('rect must have positive finite width and height.');
    }
    var limit = typeof maxDeg === 'number' && maxDeg > 0 ? Math.min(6, maxDeg) : 6;
    var left = Number.isFinite(rect.left) ? rect.left : 0;
    var top = Number.isFinite(rect.top) ? rect.top : 0;

    var nx = clamp(((pointerX - left) / rect.width) * 2 - 1, -1, 1);
    var ny = clamp(((pointerY - top) / rect.height) * 2 - 1, -1, 1);

    return {
      rotateX: clamp(-ny * limit, -limit, limit) || 0,
      rotateY: clamp(nx * limit, -limit, limit) || 0
    };
  }

  function formatTiltTransform(rotateX, rotateY, perspectivePx) {
    if (Math.abs(rotateX) < 1e-4 && Math.abs(rotateY) < 1e-4) {
      return 'perspective(' + (perspectivePx || 900) + 'px) rotateX(0deg) rotateY(0deg)';
    }
    var persp = typeof perspectivePx === 'number' && perspectivePx > 0 ? perspectivePx : 900;
    return 'perspective(' + persp + 'px) rotateX(' + rotateX.toFixed(2) + 'deg) rotateY(' + rotateY.toFixed(2) + 'deg)';
  }

  var activeInstance = null;

  function init(targetOrOptions, maybeOptions) {
    if (typeof document === 'undefined') {
      return null;
    }

    var targetEl = targetOrOptions && targetOrOptions.nodeType === 1
      ? targetOrOptions
      : document.querySelector('.hero-card, .hero');
    var opts = targetOrOptions && targetOrOptions.nodeType === 1
      ? (maybeOptions || {})
      : (targetOrOptions || {});

    if (activeInstance) {
      activeInstance.destroy();
      activeInstance = null;
    }

    var maxDeg = typeof opts.maxDeg === 'number' ? opts.maxDeg : 6;
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var signal = controller ? controller.signal : undefined;

    function resetTilt() {
      if (!targetEl) return;
      targetEl.style.transform = formatTiltTransform(0, 0, 900);
    }

    if (targetEl && !isTiltDisabled()) {
      targetEl.classList.add('hts-tilt-target');
      var listenerOpts = signal ? { signal: signal } : false;

      targetEl.addEventListener('pointermove', function (evt) {
        if (isTiltDisabled()) {
          resetTilt();
          return;
        }
        var rect = targetEl.getBoundingClientRect();
        var angles = computeTiltAngles(evt.clientX, evt.clientY, rect, maxDeg);
        targetEl.style.transform = formatTiltTransform(angles.rotateX, angles.rotateY, 900);
      }, listenerOpts);

      targetEl.addEventListener('pointerleave', resetTilt, listenerOpts);
      if (typeof window !== 'undefined') {
        window.addEventListener('blur', resetTilt, listenerOpts);
      }
    }

    var instance = {
      resetTilt: resetTilt,
      destroy: function () {
        if (controller) {
          controller.abort();
        }
        if (targetEl) {
          targetEl.style.transform = '';
          targetEl.classList.remove('hts-tilt-target');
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
    isTiltDisabled: isTiltDisabled,
    computeTiltAngles: computeTiltAngles,
    formatTiltTransform: formatTiltTransform,
    init: init,
    destroy: destroy
  };
}));
