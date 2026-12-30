(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeSpringScrollPulse = factory();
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

  function computeTargetOffset(elementTop, currentScrollY, headerOffset) {
    if (!Number.isFinite(elementTop) || !Number.isFinite(currentScrollY)) {
      throw new Error('elementTop and currentScrollY must be finite numbers.');
    }
    var offset = typeof headerOffset === 'number' && Number.isFinite(headerOffset) && headerOffset >= 0
      ? headerOffset
      : 0;
    return Math.max(0, elementTop + currentScrollY - offset);
  }

  /**
   * Advances a critically damped spring (damping ratio zeta = 1) by dt seconds.
   */
  function stepCriticallyDampedSpring(position, velocity, target, omega, dt) {
    var w = typeof omega === 'number' && omega > 0 ? omega : 12;
    var step = typeof dt === 'number' && dt > 0 ? Math.min(dt, 0.05) : 1 / 60;
    var x0 = position - target;
    var expTerm = Math.exp(-w * step);
    var c1 = x0;
    var c2 = velocity + w * x0;
    var nextX = target + (c1 + c2 * step) * expTerm;
    var nextV = (c2 - w * (c1 + c2 * step)) * expTerm;
    return { position: nextX, velocity: nextV };
  }

  function generateSpringTrajectory(startY, targetY, options) {
    if (!Number.isFinite(startY) || !Number.isFinite(targetY)) {
      throw new Error('startY and targetY must be finite numbers.');
    }
    var opts = options || {};
    var omega = typeof opts.omega === 'number' && opts.omega > 0 ? opts.omega : 12;
    var dt = typeof opts.dt === 'number' && opts.dt > 0 ? opts.dt : 1 / 60;
    var maxSteps = typeof opts.maxSteps === 'number' ? opts.maxSteps : 240;

    var pos = startY;
    var vel = 0;
    var frames = [{ y: pos, v: vel, t: 0 }];

    for (var i = 1; i <= maxSteps; i++) {
      var res = stepCriticallyDampedSpring(pos, vel, targetY, omega, dt);
      pos = res.position;
      vel = res.velocity;
      frames.push({ y: pos, v: vel, t: i * dt });
      if (Math.abs(pos - targetY) < 0.5 && Math.abs(vel) < 2) {
        frames.push({ y: targetY, v: 0, t: i * dt });
        break;
      }
    }
    return frames;
  }

  function triggerHighlightPulse(targetEl) {
    if (!targetEl || !targetEl.classList || isReducedMotionActive()) return;
    targetEl.classList.remove('ssp-highlight-pulse');
    void targetEl.offsetWidth;
    targetEl.classList.add('ssp-highlight-pulse');
  }

  var activeInstance = null;

  function init(options) {
    if (typeof document === 'undefined') {
      return null;
    }

    if (activeInstance) {
      activeInstance.destroy();
      activeInstance = null;
    }

    var opts = options || {};
    var headerOffset = typeof opts.headerOffset === 'number' ? opts.headerOffset : 64;
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var signal = controller ? controller.signal : undefined;
    var rafId = null;

    function scrollToSection(targetOrSelector) {
      var target = typeof targetOrSelector === 'string'
        ? document.querySelector(targetOrSelector)
        : targetOrSelector;
      if (!target || typeof target.getBoundingClientRect !== 'function') return;

      if (rafId !== null && typeof window !== 'undefined') {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }

      var rect = target.getBoundingClientRect();
      var startY = typeof window !== 'undefined' ? (window.scrollY || 0) : 0;
      var targetY = computeTargetOffset(rect.top, startY, headerOffset);

      if (isReducedMotionActive()) {
        if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
          window.scrollTo({ top: targetY, behavior: 'auto' });
        }
        return;
      }

      var pos = startY;
      var vel = 0;
      var lastTime = Date.now();

      function tick() {
        var now = Date.now();
        var dt = Math.max(0.001, (now - lastTime) / 1000);
        lastTime = now;
        var res = stepCriticallyDampedSpring(pos, vel, targetY, 12, dt);
        pos = res.position;
        vel = res.velocity;

        if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
          window.scrollTo(0, pos);
        }

        if (Math.abs(pos - targetY) < 0.75 && Math.abs(vel) < 5) {
          if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
            window.scrollTo(0, targetY);
          }
          rafId = null;
          triggerHighlightPulse(target);
          return;
        }
        rafId = window.requestAnimationFrame(tick);
      }

      rafId = window.requestAnimationFrame(tick);
    }

    if (typeof document !== 'undefined') {
      var listenerOpts = signal ? { signal: signal } : false;
      document.addEventListener('click', function (evt) {
        var link = evt.target.closest('a[data-ssp-target], button[data-ssp-target]');
        if (!link) return;
        evt.preventDefault();
        scrollToSection(link.getAttribute('data-ssp-target'));
      }, listenerOpts);
    }

    var instance = {
      scrollToSection: scrollToSection,
      destroy: function () {
        if (rafId !== null && typeof window !== 'undefined') {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
        if (controller) {
          controller.abort();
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
    isReducedMotionActive: isReducedMotionActive,
    computeTargetOffset: computeTargetOffset,
    stepCriticallyDampedSpring: stepCriticallyDampedSpring,
    generateSpringTrajectory: generateSpringTrajectory,
    triggerHighlightPulse: triggerHighlightPulse,
    init: init,
    destroy: destroy
  };
}));
