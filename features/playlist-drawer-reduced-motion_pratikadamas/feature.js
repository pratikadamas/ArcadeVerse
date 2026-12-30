(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadePlaylistDrawerReducedMotion = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function isReducedMotionActive(env) {
    if (env && typeof env.reducedMotion === "boolean") return env.reducedMotion;
    if (typeof document !== "undefined") {
      if (document.documentElement && document.documentElement.classList.contains("a11y-reduced-motion")) {
        return true;
      }
      if (document.body && document.body.classList.contains("arcade-reduced-motion")) {
        return true;
      }
    }
    if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    }
    return false;
  }

  function createDrawerMotionGuard() {
    let state = {
      open: false,
      animating: false,
      progress: 0
    };

    function beginTransition(targetOpen) {
      if (isReducedMotionActive()) {
        state = { open: Boolean(targetOpen), animating: false, progress: targetOpen ? 1 : 0 };
        return state;
      }
      state = { open: Boolean(targetOpen), animating: true, progress: 0.5 };
      return state;
    }

    function settleOnReducedMotion(reduced) {
      if (reduced) {
        state = {
          open: state.open,
          animating: false,
          progress: state.open ? 1 : 0
        };
      }
      return state;
    }

    function getState() {
      return Object.assign({}, state);
    }

    return {
      beginTransition,
      settleOnReducedMotion,
      getState
    };
  }

  let cleanupFns = [];

  function init() {
    destroy();
    if (typeof document === "undefined") return null;
    const guard = createDrawerMotionGuard();
    if (isReducedMotionActive()) {
      guard.settleOnReducedMotion(true);
    }
    return guard;
  }

  function destroy() {
    cleanupFns.forEach((fn) => fn());
    cleanupFns = [];
  }

  return {
    isReducedMotionActive,
    createDrawerMotionGuard,
    init,
    destroy
  };
});
