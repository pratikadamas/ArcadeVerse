(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeDateRangeBoundaryInspector = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const DEFAULT_MIN = "2026-01-01";
  const DEFAULT_MAX = "2026-12-31";
  const DEFAULT_VALUE = "2026-01-01";

  function parseIsoDate(str) {
    if (typeof str !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;
    const parts = str.split("-").map(Number);
    const y = parts[0];
    const m = parts[1];
    const d = parts[2];
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (
      dt.getUTCFullYear() !== y ||
      dt.getUTCMonth() !== m - 1 ||
      dt.getUTCDate() !== d
    ) {
      return null;
    }
    return dt.getTime();
  }

  function evaluateBoundary(inputStr, minStr, maxStr, mode) {
    const minMs = parseIsoDate(minStr);
    const maxMs = parseIsoDate(maxStr);
    const valMs = parseIsoDate(inputStr);

    if (minMs === null || maxMs === null || minMs > maxMs) {
      return {
        status: "rejected",
        reason: "Invalid range bounds",
        effectiveValue: null,
        isBoundary: false,
        clamped: false
      };
    }

    if (valMs === null) {
      return {
        status: "rejected",
        reason: "Malformed or non-existent calendar date",
        effectiveValue: null,
        isBoundary: false,
        clamped: false
      };
    }

    if (valMs === minMs || valMs === maxMs) {
      return {
        status: "boundary",
        reason: valMs === minMs ? "Exact minimum boundary" : "Exact maximum boundary",
        effectiveValue: inputStr,
        isBoundary: true,
        clamped: false
      };
    }

    if (valMs < minMs || valMs > maxMs) {
      if (mode === "clamp") {
        const clampedStr = valMs < minMs ? minStr : maxStr;
        return {
          status: "clamped",
          reason: valMs < minMs ? "Below minimum; clamped to min" : "Above maximum; clamped to max",
          effectiveValue: clampedStr,
          isBoundary: false,
          clamped: true
        };
      }
      return {
        status: "rejected",
        reason: valMs < minMs ? "Below minimum bound" : "Above maximum bound",
        effectiveValue: null,
        isBoundary: false,
        clamped: false
      };
    }

    return {
      status: "valid",
      reason: "Strictly inside range",
      effectiveValue: inputStr,
      isBoundary: false,
      clamped: false
    };
  }

  let mountedRoot = null;
  let cleanupFns = [];

  function init(container) {
    destroy();
    if (typeof document === "undefined") return null;
    const host = container || document.getElementById("date-range-boundary-inspector-root");
    if (!host) return null;

    host.innerHTML =
      '<div class="drbi-card" data-status="boundary">' +
      '  <div class="drbi-header">' +
      '    <h3>Date Range Boundary Inspector</h3>' +
      '    <button type="button" class="drbi-reset">Reset Fixture</button>' +
      "  </div>" +
      '  <div class="drbi-fields">' +
      '    <label>Min Date <input type="text" class="drbi-min" value="' + DEFAULT_MIN + '" /></label>' +
      '    <label>Max Date <input type="text" class="drbi-max" value="' + DEFAULT_MAX + '" /></label>' +
      '    <label>Test Input <input type="text" class="drbi-input" value="' + DEFAULT_VALUE + '" /></label>' +
      '    <label>Out-of-Range Mode <select class="drbi-mode"><option value="clamp">Clamp</option><option value="reject">Reject</option></select></label>' +
      "  </div>" +
      '  <div class="drbi-readout" aria-live="polite"></div>' +
      "</div>";

    const card = host.querySelector(".drbi-card");
    const minEl = host.querySelector(".drbi-min");
    const maxEl = host.querySelector(".drbi-max");
    const inputEl = host.querySelector(".drbi-input");
    const modeEl = host.querySelector(".drbi-mode");
    const resetEl = host.querySelector(".drbi-reset");
    const readoutEl = host.querySelector(".drbi-readout");

    function update() {
      const res = evaluateBoundary(inputEl.value.trim(), minEl.value.trim(), maxEl.value.trim(), modeEl.value);
      card.setAttribute("data-status", res.status);
      readoutEl.textContent =
        "Status: " + res.status.toUpperCase() +
        " | " + res.reason +
        " | Effective: " + (res.effectiveValue || "none");
    }

    function onReset() {
      minEl.value = DEFAULT_MIN;
      maxEl.value = DEFAULT_MAX;
      inputEl.value = DEFAULT_VALUE;
      modeEl.value = "clamp";
      update();
    }

    [minEl, maxEl, inputEl, modeEl].forEach((el) => {
      el.addEventListener("input", update);
      cleanupFns.push(() => el.removeEventListener("input", update));
    });
    resetEl.addEventListener("click", onReset);
    cleanupFns.push(() => resetEl.removeEventListener("click", onReset));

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
    parseIsoDate,
    evaluateBoundary,
    init,
    destroy
  };
});
