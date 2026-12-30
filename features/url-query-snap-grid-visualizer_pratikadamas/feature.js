(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeUrlQuerySnapGridVisualizer = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const DEFAULT_STEP = 10;
  const DEFAULT_INPUT = 15;

  /**
   * Snap continuous value to nearest step multiple using symmetric half-away-from-zero tie-breaking.
   */
  function snapToGrid(value, step) {
    const s = Math.max(1, Number(step) || 1);
    const v = Number(value) || 0;
    const ratio = v / s;
    const rounded = ratio >= 0 ? Math.floor(ratio + 0.5) : Math.ceil(ratio - 0.5);
    const snapped = rounded * s;
    return {
      input: v,
      step: s,
      snapped: Object.is(snapped, -0) ? 0 : snapped,
      rule: "half-away-from-zero"
    };
  }

  let mountedRoot = null;
  let cleanupFns = [];

  function init(container) {
    destroy();
    if (typeof document === "undefined") return null;
    const host = container || document.getElementById("url-query-snap-grid-visualizer-root");
    if (!host) return null;

    host.innerHTML =
      '<div class="uqsg-card">' +
      '  <div class="uqsg-header">' +
      '    <h3>URL Query Snap Grid Visualizer</h3>' +
      '    <button type="button" class="uqsg-reset">Reset Fixture</button>' +
      "  </div>" +
      '  <div class="uqsg-fields">' +
      '    <label>Continuous Value <input type="number" step="0.5" class="uqsg-input" value="' + DEFAULT_INPUT + '" /></label>' +
      '    <label>Step Interval <input type="number" min="1" step="1" class="uqsg-step" value="' + DEFAULT_STEP + '" /></label>' +
      "  </div>" +
      '  <div class="uqsg-readout" aria-live="polite"></div>' +
      "</div>";

    const inputEl = host.querySelector(".uqsg-input");
    const stepEl = host.querySelector(".uqsg-step");
    const resetEl = host.querySelector(".uqsg-reset");
    const readoutEl = host.querySelector(".uqsg-readout");

    function update() {
      const res = snapToGrid(inputEl.value, stepEl.value);
      readoutEl.textContent =
        "Input: " + res.input + " | Step: " + res.step + " | Snapped: " + res.snapped + " (" + res.rule + ")";
    }

    function onReset() {
      inputEl.value = String(DEFAULT_INPUT);
      stepEl.value = String(DEFAULT_STEP);
      update();
    }

    inputEl.addEventListener("input", update);
    stepEl.addEventListener("input", update);
    resetEl.addEventListener("click", onReset);
    cleanupFns.push(
      () => inputEl.removeEventListener("input", update),
      () => stepEl.removeEventListener("input", update),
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
    snapToGrid,
    init,
    destroy
  };
});
