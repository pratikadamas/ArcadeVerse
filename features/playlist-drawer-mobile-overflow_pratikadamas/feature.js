(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadePlaylistDrawerMobileOverflow = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function clampDrawerWidth(viewportWidth, requestedWidth) {
    const vw = Math.max(240, Number(viewportWidth) || 320);
    const req = Number(requestedWidth) || vw;
    return Math.min(vw, req);
  }

  function hasHorizontalOverflow(scrollWidth, innerWidth) {
    return Number(scrollWidth) > Number(innerWidth);
  }

  let cleanupFns = [];

  function init() {
    destroy();
    if (typeof document === "undefined") return null;

    function syncViewport() {
      const vw = typeof window !== "undefined" ? window.innerWidth : 320;
      const drawers = document.querySelectorAll(".pdmo-drawer");
      drawers.forEach((el) => {
        el.style.maxWidth = clampDrawerWidth(vw, 420) + "px";
      });
    }

    if (typeof window !== "undefined") {
      window.addEventListener("resize", syncViewport);
      cleanupFns.push(() => window.removeEventListener("resize", syncViewport));
    }

    syncViewport();
    return { syncViewport };
  }

  function destroy() {
    cleanupFns.forEach((fn) => fn());
    cleanupFns = [];
  }

  return {
    clampDrawerWidth,
    hasHorizontalOverflow,
    init,
    destroy
  };
});
