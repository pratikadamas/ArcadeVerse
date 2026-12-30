(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeDateRangeExportRoundtrip = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const DEFAULT_STATE = {
    version: 1,
    start: "2026-01-01",
    end: "2026-01-31",
    inclusive: true
  };

  function normalizeState(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    return {
      version: Number(src.version) || 1,
      start: typeof src.start === "string" ? src.start.trim() : "",
      end: typeof src.end === "string" ? src.end.trim() : "",
      inclusive: Boolean(src.inclusive)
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
    if (!parsed || typeof parsed !== "object" || !/^\d{4}-\d{2}-\d{2}$/.test(parsed.start) || !/^\d{4}-\d{2}-\d{2}$/.test(parsed.end)) {
      return { ok: false, error: "Schema validation failed", state: null };
    }
    return { ok: true, error: null, state: normalizeState(parsed) };
  }

  let mountedRoot = null;
  let cleanupFns = [];

  function init(container) {
    destroy();
    if (typeof document === "undefined") return null;
    const host = container || document.getElementById("date-range-export-roundtrip-checker-root");
    if (!host) return null;

    host.innerHTML =
      '<div class="drer-card">' +
      '  <div class="drer-header">' +
      '    <h3>Date Range Export Roundtrip Checker</h3>' +
      '    <button type="button" class="drer-reset">Reset Fixture</button>' +
      "  </div>" +
      '  <textarea class="drer-json" rows="3"></textarea>' +
      '  <button type="button" class="drer-verify">Verify Roundtrip</button>' +
      '  <div class="drer-readout" aria-live="polite"></div>' +
      "</div>";

    const jsonEl = host.querySelector(".drer-json");
    const verifyBtn = host.querySelector(".drer-verify");
    const resetBtn = host.querySelector(".drer-reset");
    const readout = host.querySelector(".drer-readout");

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
