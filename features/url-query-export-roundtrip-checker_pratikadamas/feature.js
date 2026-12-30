(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeUrlQueryExportRoundtrip = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const DEFAULT_STATE = {
    version: 1,
    query: "?category=Puzzle&limit=24",
    sort: "asc"
  };

  function normalizeState(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    return {
      version: Number(src.version) || 1,
      query: typeof src.query === "string" ? src.query.trim() : "",
      sort: src.sort === "desc" ? "desc" : "asc"
    };
  }

  function exportState(stateObj) {
    return JSON.stringify(normalizeState(stateObj));
  }

  function importState(jsonText) {
    let parsed;
    try {
      parsed = JSON.parse(jsonText);
    } catch (_err) {
      return { ok: false, error: "Invalid JSON", state: null };
    }
    if (!parsed || typeof parsed !== "object" || typeof parsed.query !== "string" || !parsed.query.startsWith("?")) {
      return { ok: false, error: "Schema validation failed", state: null };
    }
    return { ok: true, error: null, state: normalizeState(parsed) };
  }

  let mountedRoot = null;
  let cleanupFns = [];

  function init(container) {
    destroy();
    if (typeof document === "undefined") return null;
    const host = container || document.getElementById("url-query-export-roundtrip-checker-root");
    if (!host) return null;

    host.innerHTML =
      '<div class="uqer-card">' +
      '  <div class="uqer-header">' +
      '    <h3>URL Query Export Roundtrip Checker</h3>' +
      '    <button type="button" class="uqer-reset">Reset Fixture</button>' +
      "  </div>" +
      '  <textarea class="uqer-json" rows="3"></textarea>' +
      '  <button type="button" class="uqer-verify">Verify Roundtrip</button>' +
      '  <div class="uqer-readout" aria-live="polite"></div>' +
      "</div>";

    const jsonEl = host.querySelector(".uqer-json");
    const verifyBtn = host.querySelector(".uqer-verify");
    const resetBtn = host.querySelector(".uqer-reset");
    const readout = host.querySelector(".uqer-readout");

    function verify() {
      const res = importState(jsonEl.value);
      readout.textContent = res.ok
        ? "Roundtrip OK: " + exportState(res.state)
        : "Import Error: " + res.error;
    }

    function reset() {
      jsonEl.value = exportState(DEFAULT_STATE);
      verify();
    }

    verifyBtn.addEventListener("click", verify);
    resetBtn.addEventListener("click", reset);
    cleanupFns.push(
      () => verifyBtn.removeEventListener("click", verify),
      () => resetBtn.removeEventListener("click", reset)
    );

    reset();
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
    DEFAULT_STATE,
    normalizeState,
    exportState,
    importState,
    init,
    destroy
  };
});
