(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeSessionBreakTimer = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function formatDuration(ms) {
    var safeMs = Math.max(0, Math.floor(Number.isFinite(ms) ? ms : 0));
    var totalSec = Math.ceil(safeMs / 1000);
    var mins = Math.floor(totalSec / 60);
    var secs = totalSec % 60;
    return String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
  }

  function createBreakTimer(options) {
    var opts = options || {};
    var durationMs = typeof opts.durationMs === 'number' && opts.durationMs > 0 ? opts.durationMs : 25 * 60 * 1000;
    var nowFn = typeof opts.nowFn === 'function' ? opts.nowFn : function () { return Date.now(); };
    var onBreakDue = typeof opts.onBreakDue === 'function' ? opts.onBreakDue : function () {};

    var state = 'idle';
    var accumulatedMs = 0;
    var startedAtMs = null;
    var breakNotified = false;

    function computeElapsed() {
      var raw = accumulatedMs;
      if (state === 'running' && startedAtMs !== null) {
        raw += Math.max(0, nowFn() - startedAtMs);
      }
      return Math.max(0, Math.min(durationMs, raw));
    }

    function getSnapshot() {
      var elapsed = computeElapsed();
      var remaining = Math.max(0, durationMs - elapsed);
      if (state === 'running' && remaining === 0) {
        state = 'break_due';
        if (!breakNotified) {
          breakNotified = true;
          onBreakDue();
        }
      }
      return {
        state: state,
        durationMs: durationMs,
        elapsedMs: elapsed,
        remainingMs: remaining,
        formattedRemaining: formatDuration(remaining)
      };
    }

    function start() {
      if (state === 'running') return getSnapshot();
      if (state === 'break_due') {
        accumulatedMs = 0;
        breakNotified = false;
      }
      startedAtMs = nowFn();
      state = 'running';
      return getSnapshot();
    }

    function pause() {
      if (state !== 'running') return getSnapshot();
      accumulatedMs = computeElapsed();
      startedAtMs = null;
      state = 'paused';
      return getSnapshot();
    }

    function resume() {
      if (state !== 'paused') return getSnapshot();
      startedAtMs = nowFn();
      state = 'running';
      return getSnapshot();
    }

    function reset(nextDurationMs) {
      if (typeof nextDurationMs === 'number') {
        if (!Number.isFinite(nextDurationMs) || nextDurationMs <= 0) {
          throw new Error('durationMs must be a positive finite number.');
        }
        durationMs = nextDurationMs;
      }
      accumulatedMs = 0;
      startedAtMs = null;
      state = 'idle';
      breakNotified = false;
      return getSnapshot();
    }

    return {
      start: start,
      pause: pause,
      resume: resume,
      reset: reset,
      getSnapshot: getSnapshot
    };
  }

  function mount(container, options) {
    if (typeof document === 'undefined' || !container) {
      return null;
    }

    var opts = options || {};
    var timer = createBreakTimer({
      durationMs: opts.durationMs || 25 * 60 * 1000,
      onBreakDue: function () {
        toastEl.textContent = 'Break time! Step away for a quick stretch.';
        toastEl.hidden = false;
      }
    });

    container.innerHTML = '';
    var rootEl = document.createElement('div');
    rootEl.className = 'sbt-root';
    rootEl.innerHTML =
      '<div class="sbt-header">' +
      '  <span class="sbt-title">Session Break Timer</span>' +
      '  <span class="sbt-clock" role="timer" aria-live="off">25:00</span>' +
      '</div>' +
      '<div class="sbt-actions">' +
      '  <button type="button" class="sbt-btn" data-role="toggle">Start</button>' +
      '  <button type="button" class="sbt-btn" data-role="reset">Reset</button>' +
      '</div>' +
      '<div class="sbt-toast" role="status" aria-live="polite" hidden></div>';

    container.appendChild(rootEl);

    var clockEl = rootEl.querySelector('.sbt-clock');
    var toggleBtn = rootEl.querySelector('[data-role="toggle"]');
    var toastEl = rootEl.querySelector('.sbt-toast');
    var rafId = null;

    function render() {
      var snap = timer.getSnapshot();
      clockEl.textContent = snap.formattedRemaining;
      toggleBtn.textContent = snap.state === 'running' ? 'Pause' : snap.state === 'paused' ? 'Resume' : 'Start';
    }

    function tick() {
      render();
      if (timer.getSnapshot().state === 'running') {
        rafId = window.requestAnimationFrame(tick);
      }
    }

    rootEl.addEventListener('click', function (evt) {
      var role = evt.target.getAttribute('data-role');
      if (role === 'toggle') {
        var st = timer.getSnapshot().state;
        if (st === 'running') timer.pause();
        else if (st === 'paused') timer.resume();
        else timer.start();
        tick();
      } else if (role === 'reset') {
        timer.reset();
        toastEl.hidden = true;
        render();
      }
    });

    render();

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
    formatDuration: formatDuration,
    createBreakTimer: createBreakTimer,
    mount: mount
  };
}));
