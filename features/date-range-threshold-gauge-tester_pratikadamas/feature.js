(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeDateRangeThresholdGauge = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const DEFAULT_WARN = 60;
  const DEFAULT_CRIT = 85;

  function classifyLevel(value, warnAt, critAt) {
    const v = Math.max(0, Math.min(100, Number(value) || 0));
    if (v >= critAt) return "critical";
    if (v >= warnAt) return "warning";
    return "normal";
  }

  function createGaugeController(initialValue, warnAt, critAt) {
    const warn = Number(warnAt) || DEFAULT_WARN;
    const crit = Number(critAt) || DEFAULT_CRIT;
    let value = Number(initialValue) || 30;
    let level = classifyLevel(value, warn, crit);
    let announcement = "";

    function setValue(nextVal) {
      const prevLevel = level;
      value = Math.max(0, Math.min(100, Number(nextVal) || 0));
      level = classifyLevel(value, warn, crit);
      if (level !== prevLevel) {
        announcement = "Threshold crossed: " + level.toUpperCase() + " (" + value + "%)";
      }
      return { value, level, announcement, crossed: level !== prevLevel };
    }

    function reset() {
      return setValue(30);
    }

    return {
      setValue,
      reset,
      getState: () => ({ value, level, announcement })
    };
  }

  let mountedRoot = null;
  let cleanupFns = [];

  function init(container) {
    destroy();
    if (typeof document === "undefined") return null;
    const host = container || document.getElementById("date-range-threshold-gauge-tester-root");
    if (!host) return null;

    const ctrl = createGaugeController(30, DEFAULT_WARN, DEFAULT_CRIT);

    host.innerHTML =
      '<div class="drtg-card" data-level="normal">' +
      '  <div class="drtg-header">' +
      '    <h3>Date Range Threshold Gauge Tester</h3>' +
      '    <button type="button" class="drtg-reset">Reset</button>' +
      "  </div>" +
      '  <label>Span Utilization (%): <input type="range" min="0" max="100" value="30" class="drtg-slider" /></label>' +
      '  <div class="drtg-live" aria-live="polite"></div>' +
      "</div>";

    const card = host.querySelector(".drtg-card");
    const slider = host.querySelector(".drtg-slider");
    const resetBtn = host.querySelector(".drtg-reset");
    const liveEl = host.querySelector(".drtg-live");

    function render(res) {
      card.setAttribute("data-level", res.level);
      liveEl.textContent = res.announcement || "Level: " + res.level.toUpperCase() + " (" + res.value + "%)";
    }

    const onInput = () => render(ctrl.setValue(slider.value));
    const onReset = () => {
      slider.value = "30";
      render(ctrl.reset());
    };

    slider.addEventListener("input", onInput);
    resetBtn.addEventListener("click", onReset);
    cleanupFns.push(
      () => slider.removeEventListener("input", onInput),
      () => resetBtn.removeEventListener("click", onReset)
    );

    render(ctrl.getState());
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
    classifyLevel,
    createGaugeController,
    init,
    destroy
  };
});
