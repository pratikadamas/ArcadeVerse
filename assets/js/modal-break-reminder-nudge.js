(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeModalBreakReminderNudge = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VALID_INTERVALS = [0, 15, 30, 45];

  function sanitizeIntervalMinutes(value) {
    var num = Number(value);
    return VALID_INTERVALS.indexOf(num) !== -1 ? num : 0;
  }

  function advanceTimerMs(elapsedMs, deltaMs, intervalMinutes, isHidden) {
    var mins = sanitizeIntervalMinutes(intervalMinutes);
    if (mins === 0 || isHidden) {
      return { elapsedMs: elapsedMs, shouldTrigger: false };
    }
    var next = Math.max(0, elapsedMs + Math.max(0, Number(deltaMs) || 0));
    var targetMs = mins * 60 * 1000;
    if (next >= targetMs) {
      return { elapsedMs: 0, shouldTrigger: true };
    }
    return { elapsedMs: next, shouldTrigger: false };
  }

  function createBreakReminderController(modalEl, options) {
    if (!modalEl || typeof document === 'undefined') return null;
    var opts = options || {};
    var intervalMinutes = sanitizeIntervalMinutes(opts.initialMinutes || 0);
    var elapsedMs = 0;

    var bar = document.createElement('div');
    bar.className = 'av-break-nudge-bar';
    bar.hidden = true;

    var msg = document.createElement('span');
    msg.textContent = 'Take a quick eye and stretch break between rounds.';
    var snoozeBtn = document.createElement('button');
    snoozeBtn.type = 'button';
    snoozeBtn.className = 'av-break-nudge-btn';
    snoozeBtn.textContent = 'Dismiss';
    snoozeBtn.addEventListener('click', function () {
      bar.hidden = true;
      elapsedMs = 0;
    });

    bar.appendChild(msg);
    bar.appendChild(snoozeBtn);
    modalEl.appendChild(bar);

    var timerId = setInterval(function () {
      var hidden = typeof document !== 'undefined' && document.hidden;
      var res = advanceTimerMs(elapsedMs, 1000, intervalMinutes, hidden);
      elapsedMs = res.elapsedMs;
      if (res.shouldTrigger) bar.hidden = false;
    }, 1000);

    return {
      setIntervalMinutes: function (mins) {
        intervalMinutes = sanitizeIntervalMinutes(mins);
        elapsedMs = 0;
        if (intervalMinutes === 0) bar.hidden = true;
      },
      destroy: function () {
        clearInterval(timerId);
        if (bar.parentNode) bar.parentNode.removeChild(bar);
      }
    };
  }

  return {
    VALID_INTERVALS: VALID_INTERVALS,
    sanitizeIntervalMinutes: sanitizeIntervalMinutes,
    advanceTimerMs: advanceTimerMs,
    createBreakReminderController: createBreakReminderController
  };
}));
