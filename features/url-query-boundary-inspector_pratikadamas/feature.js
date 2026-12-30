(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeUrlQueryBoundaryInspector = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const DEFAULT_MIN = 1;
  const DEFAULT_MAX = 100;
  const DEFAULT_QUERY = "?limit=1";

  function evaluateQueryParam(rawQuery, key, minVal, maxVal, mode) {
    const params = new URLSearchParams(typeof rawQuery === "string" ? rawQuery : "");
    if (!params.has(key)) {
      return {
        status: "rejected",
        reason: "Missing query parameter: " + key,
        effectiveValue: null,
        isBoundary: false,
        clamped: false
      };
    }

    const raw = params.get(key);
    const num = Number(raw);
    if (raw === "" || !Number.isFinite(num)) {
      return {
        status: "rejected",
        reason: "Non-numeric query value",
        effectiveValue: null,
        isBoundary: false,
        clamped: false
      };
    }

    if (num === minVal || num === maxVal) {
      return {
        status: "boundary",
        reason: num === minVal ? "Exact minimum boundary" : "Exact maximum boundary",
        effectiveValue: num,
        isBoundary: true,
        clamped: false
      };
    }

    if (num < minVal || num > maxVal) {
      if (mode === "clamp") {
        const clampedVal = num < minVal ? minVal : maxVal;
        return {
          status: "clamped",
          reason: num < minVal ? "Below min; clamped to min" : "Above max; clamped to max",
          effectiveValue: clampedVal,
          isBoundary: false,
          clamped: true
        };
      }
      return {
        status: "rejected",
        reason: num < minVal ? "Below minimum bound" : "Above maximum bound",
        effectiveValue: null,
        isBoundary: false,
        clamped: false
      };
    }

    return {
      status: "valid",
      reason: "Strictly inside range",
      effectiveValue: num,
      isBoundary: false,
      clamped: false
    };
  }

  let mountedRoot = null;
  let cleanupFns = [];

  function init(container) {
    destroy();
    if (typeof document === "undefined") return null;
    const host = container || document.getElementById("url-query-boundary-inspector-root");
    if (!host) return null;

    host.innerHTML =
      '<div class="uqbi-card" data-status="boundary">' +
      '  <div class="uqbi-header">' +
      '    <h3>URL Query Boundary Inspector</h3>' +
      '    <button type="button" class="uqbi-reset">Reset Fixture</button>' +
      "  </div>" +
      '  <div class="uqbi-fields">' +
      '    <label>Query String <input type="text" class="uqbi-query" value="' + DEFAULT_QUERY + '" /></label>' +
      '    <label>Mode <select class="uqbi-mode"><option value="clamp">Clamp</option><option value="reject">Reject</option></select></label>' +
      "  </div>" +
      '  <div class="uqbi-readout" aria-live="polite"></div>' +
      "</div>";

    const card = host.querySelector(".uqbi-card");
    const queryEl = host.querySelector(".uqbi-query");
    const modeEl = host.querySelector(".uqbi-mode");
    const resetEl = host.querySelector(".uqbi-reset");
    const readoutEl = host.querySelector(".uqbi-readout");

    function update() {
      const res = evaluateQueryParam(queryEl.value, "limit", DEFAULT_MIN, DEFAULT_MAX, modeEl.value);
      card.setAttribute("data-status", res.status);
      readoutEl.textContent =
        "Status: " + res.status.toUpperCase() +
        " | " + res.reason +
        " | Effective: " + (res.effectiveValue === null ? "none" : res.effectiveValue);
    }

    function onReset() {
      queryEl.value = DEFAULT_QUERY;
      modeEl.value = "clamp";
      update();
    }

    queryEl.addEventListener("input", update);
    modeEl.addEventListener("input", update);
    resetEl.addEventListener("click", onReset);
    cleanupFns.push(
      () => queryEl.removeEventListener("input", update),
      () => modeEl.removeEventListener("input", update),
      () => resetEl.removeEventListener("click", onReset)
    );

    update();
    mountedRoot = host;
    return host;
  }

  function destroy() {
    cleanupFns.forEach((fn) => fn());
    cleanupFns = [];
    if (mountedRoot) {
      mountedRoot.innerHTML = "";
      mountedRoot = null;
    }
  }

  return {
    evaluateQueryParam,
    init,
    destroy
  };
});
