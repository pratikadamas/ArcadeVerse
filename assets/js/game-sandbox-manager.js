(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeGameSandboxManager = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const STATES = Object.freeze({
    IDLE: "IDLE",
    LOADING: "LOADING",
    RUNNING: "RUNNING",
    PAUSED: "PAUSED",
    TEARDOWN: "TEARDOWN",
    ERROR: "ERROR"
  });

  const MESSAGES = Object.freeze({
    INIT: "AV_INIT",
    PAUSE: "AV_PAUSE",
    RESUME: "AV_RESUME",
    MUTE: "AV_MUTE",
    RESIZE: "AV_RESIZE",
    TEARDOWN: "ARCADEVERSE_TEARDOWN"
  });

  const ALLOWED_TRANSITIONS = Object.freeze({
    IDLE: ["LOADING", "RUNNING", "TEARDOWN", "ERROR"],
    LOADING: ["RUNNING", "ERROR", "TEARDOWN"],
    RUNNING: ["PAUSED", "TEARDOWN", "ERROR"],
    PAUSED: ["RUNNING", "TEARDOWN", "ERROR"],
    TEARDOWN: ["IDLE", "LOADING"],
    ERROR: ["IDLE", "LOADING", "TEARDOWN"]
  });

  function isValidTransition(fromState, toState) {
    const allowed = ALLOWED_TRANSITIONS[fromState];
    return Array.isArray(allowed) && allowed.includes(toState);
  }

  function detectReducedMotion() {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return false;
    }
    return Boolean(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function safeStorageSet(storage, key, value) {
    if (!storage || typeof storage.setItem !== "function") {
      return { ok: false, reason: "unavailable" };
    }
    try {
      storage.setItem(key, JSON.stringify(value));
      return { ok: true };
    } catch (err) {
      return { ok: false, reason: err && err.name === "QuotaExceededError" ? "quota" : "error" };
    }
  }

  function safeStorageGet(storage, key, fallback) {
    if (!storage || typeof storage.getItem !== "function") {
      return fallback;
    }
    try {
      const raw = storage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function buildMessage(type, payload) {
    return Object.assign({
      type: type,
      timestamp: Date.now(),
      reducedMotion: detectReducedMotion()
    }, payload || {});
  }

  function createSandboxManager(options) {
    const opts = Object.assign({
      timeoutMs: 8000,
      targetOrigin: "*",
      onStateChange: null,
      onError: null,
      onMessage: null
    }, options || {});

    let state = STATES.IDLE;
    let activeGame = null;
    let muted = false;
    let iframeEl = null;
    let watchdogTimer = null;
    const history = [];

    function record(event, detail) {
      history.push({ event: event, state: state, detail: detail || null, at: Date.now() });
      if (history.length > 100) history.shift();
    }

    function setState(next, detail) {
      if (state === next) return true;
      if (!isValidTransition(state, next)) {
        return false;
      }
      state = next;
      record("state", detail || next);
      if (typeof opts.onStateChange === "function") {
        opts.onStateChange(state, activeGame, detail);
      }
      return true;
    }

    function clearWatchdog() {
      if (watchdogTimer) {
        clearTimeout(watchdogTimer);
        watchdogTimer = null;
      }
    }

    function post(type, payload) {
      const msg = buildMessage(type, payload);
      record("post", msg);
      if (iframeEl && iframeEl.contentWindow && typeof iframeEl.contentWindow.postMessage === "function") {
        try {
          iframeEl.contentWindow.postMessage(msg, opts.targetOrigin);
          return true;
        } catch (err) {
          record("post_error", err.message);
          return false;
        }
      }
      if (typeof opts.onMessage === "function") {
        opts.onMessage(msg);
      }
      return true;
    }

    function launch(gameMeta, iframe) {
      if (state === STATES.RUNNING || state === STATES.PAUSED) {
        teardown("relaunch");
      }
      activeGame = gameMeta ? Object.assign({}, gameMeta) : { id: "unknown" };
      iframeEl = iframe || null;
      setState(STATES.LOADING, activeGame.id);
      clearWatchdog();

      if (opts.timeoutMs > 0) {
        watchdogTimer = setTimeout(function () {
          if (state === STATES.LOADING) {
            setState(STATES.ERROR, "timeout");
            if (typeof opts.onError === "function") {
              opts.onError(new Error("Game frame load timed out"), activeGame);
            }
          }
        }, opts.timeoutMs);
      }

      setState(STATES.RUNNING, activeGame.id);
      clearWatchdog();
      post(MESSAGES.INIT, {
        gameId: activeGame.id,
        muted: muted,
        reducedMotion: detectReducedMotion()
      });
      return true;
    }

    function pause() {
      if (state !== STATES.RUNNING) return false;
      setState(STATES.PAUSED, "user");
      post(MESSAGES.PAUSE, { gameId: activeGame ? activeGame.id : null });
      return true;
    }

    function resume() {
      if (state !== STATES.PAUSED) return false;
      setState(STATES.RUNNING, "user");
      post(MESSAGES.RESUME, { gameId: activeGame ? activeGame.id : null });
      return true;
    }

    function setMuted(nextMuted) {
      muted = Boolean(nextMuted);
      post(MESSAGES.MUTE, { muted: muted });
      return muted;
    }

    function notifyResize(width, height) {
      if (state !== STATES.RUNNING && state !== STATES.PAUSED) return false;
      return post(MESSAGES.RESIZE, {
        width: Number(width) || 0,
        height: Number(height) || 0
      });
    }

    function reportError(err) {
      clearWatchdog();
      setState(STATES.ERROR, err && err.message ? err.message : String(err));
      if (typeof opts.onError === "function") {
        opts.onError(err, activeGame);
      }
      return true;
    }

    function teardown(reason) {
      clearWatchdog();
      if (state === STATES.TEARDOWN || state === STATES.IDLE) {
        return false;
      }
      post(MESSAGES.TEARDOWN, { reason: reason || "close" });
      setState(STATES.TEARDOWN, reason || "close");
      iframeEl = null;
      activeGame = null;
      return true;
    }

    function reset() {
      clearWatchdog();
      if (state !== STATES.IDLE) {
        setState(STATES.IDLE, "reset");
      }
      activeGame = null;
      iframeEl = null;
      return true;
    }

    return {
      STATES: STATES,
      MESSAGES: MESSAGES,
      launch: launch,
      pause: pause,
      resume: resume,
      setMuted: setMuted,
      notifyResize: notifyResize,
      reportError: reportError,
      teardown: teardown,
      reset: reset,
      isMuted: function () { return muted; },
      getState: function () { return state; },
      getActiveGame: function () { return activeGame; },
      getHistory: function () { return history.slice(); }
    };
  }

  return {
    STATES: STATES,
    MESSAGES: MESSAGES,
    ALLOWED_TRANSITIONS: ALLOWED_TRANSITIONS,
    isValidTransition: isValidTransition,
    detectReducedMotion: detectReducedMotion,
    safeStorageSet: safeStorageSet,
    safeStorageGet: safeStorageGet,
    buildMessage: buildMessage,
    createSandboxManager: createSandboxManager
  };
});
