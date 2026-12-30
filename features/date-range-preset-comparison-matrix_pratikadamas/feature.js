(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeDateRangePresetMatrix = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const DEFAULT_PRESET_A = {
    name: "Q1 Sprint",
    start: "2026-01-01",
    end: "2026-03-31",
    inclusive: true,
    maxDays: 90
  };

  const DEFAULT_PRESET_B = {
    name: "Q1 Extended",
    start: "2026-01-01",
    end: "2026-04-15",
    inclusive: true,
    maxDays: 120
  };

  function computeDiffMatrix(presetA, presetB) {
    const fields = ["name", "start", "end", "inclusive", "maxDays"];
    return fields.map((field) => {
      const aVal = presetA[field];
      const bVal = presetB[field];
      return {
        field,
        a: aVal,
        b: bVal,
        changed: aVal !== bVal
      };
    });
  }

  function createMatrixState(initA, initB) {
    let presetA = Object.assign({}, DEFAULT_PRESET_A, initA || {});
    let presetB = Object.assign({}, DEFAULT_PRESET_B, initB || {});

    function updateA(field, value) {
      presetA = Object.assign({}, presetA, { [field]: value });
      return computeDiffMatrix(presetA, presetB);
    }

    function updateB(field, value) {
      presetB = Object.assign({}, presetB, { [field]: value });
      return computeDiffMatrix(presetA, presetB);
    }

    function reset() {
      presetA = Object.assign({}, DEFAULT_PRESET_A);
      presetB = Object.assign({}, DEFAULT_PRESET_B);
      return computeDiffMatrix(presetA, presetB);
    }

    return {
      getA: () => Object.assign({}, presetA),
      getB: () => Object.assign({}, presetB),
      getDiff: () => computeDiffMatrix(presetA, presetB),
      updateA,
      updateB,
      reset
    };
  }

  let mountedRoot = null;
  let cleanupFns = [];

  function init(container) {
    destroy();
    if (typeof document === "undefined") return null;
    const host = container || document.getElementById("date-range-preset-comparison-matrix-root");
    if (!host) return null;

    const matrix = createMatrixState();

    host.innerHTML =
      '<div class="drpm-card">' +
      '  <div class="drpm-header">' +
      '    <h3>Date Range Preset Comparison Matrix</h3>' +
      '    <button type="button" class="drpm-reset">Reset Presets</button>' +
      "  </div>" +
      '  <div class="drpm-rows"></div>' +
      "</div>";

    const rowsEl = host.querySelector(".drpm-rows");
    const resetBtn = host.querySelector(".drpm-reset");

    function render() {
      const diff = matrix.getDiff();
      rowsEl.innerHTML = diff
        .map((row) => {
          const badge = row.changed ? '<span class="drpm-badge diff">DIFF</span>' : '<span class="drpm-badge same">SAME</span>';
          return (
            '<div class="drpm-row">' +
            '  <span class="drpm-field">' + row.field + "</span>" +
            '  <span class="drpm-val">' + String(row.a) + "</span>" +
            '  <span class="drpm-val">' + String(row.b) + "</span>" +
            "  " + badge +
            "</div>"
          );
        })
        .join("");
    }

    const onReset = () => {
      matrix.reset();
      render();
    };
    resetBtn.addEventListener("click", onReset);
    cleanupFns.push(() => resetBtn.removeEventListener("click", onReset));

    render();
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
    computeDiffMatrix,
    createMatrixState,
    init,
    destroy
  };
});
