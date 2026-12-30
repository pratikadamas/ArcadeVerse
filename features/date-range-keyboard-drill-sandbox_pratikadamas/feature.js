(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeDateRangeKeyboardDrill = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const ACTIONS = [
    { id: "prev-week", label: "Previous 7 Days" },
    { id: "next-week", label: "Next 7 Days" },
    { id: "apply-range", label: "Apply Range" },
    { id: "reset-range", label: "Reset Fixture" }
  ];

  function createDrillController() {
    let focusIndex = 0;
    let range = { start: "2026-01-01", end: "2026-01-07" };
    let announcement = "Ready. Use Tab to move, Enter or Space to activate.";

    function tabNext() {
      focusIndex = (focusIndex + 1) % ACTIONS.length;
      return ACTIONS[focusIndex];
    }

    function tabPrev() {
      focusIndex = (focusIndex - 1 + ACTIONS.length) % ACTIONS.length;
      return ACTIONS[focusIndex];
    }

    function activateKey(key, actionId) {
      if (key !== "Enter" && key !== " ") return null;
      const targetId = actionId || ACTIONS[focusIndex].id;
      if (targetId === "prev-week") {
        range = { start: "2025-12-25", end: "2025-12-31" };
        announcement = "Shifted to previous 7 days: " + range.start + " to " + range.end;
      } else if (targetId === "next-week") {
        range = { start: "2026-01-08", end: "2026-01-14" };
        announcement = "Shifted to next 7 days: " + range.start + " to " + range.end;
      } else if (targetId === "apply-range") {
        announcement = "Applied range: " + range.start + " to " + range.end;
      } else if (targetId === "reset-range") {
        range = { start: "2026-01-01", end: "2026-01-07" };
        announcement = "Reset fixture to " + range.start + " to " + range.end;
      }
      return { actionId: targetId, range: Object.assign({}, range), announcement };
    }

    return {
      ACTIONS,
      tabNext,
      tabPrev,
      activateKey,
      getState: () => ({ focusIndex, range: Object.assign({}, range), announcement })
    };
  }

  let mountedRoot = null;
  let cleanupFns = [];

  function init(container) {
    destroy();
    if (typeof document === "undefined") return null;
    const host = container || document.getElementById("date-range-keyboard-drill-sandbox-root");
    if (!host) return null;

    const ctrl = createDrillController();

    host.innerHTML =
      '<div class="drkd-card">' +
      '  <div class="drkd-header"><h3>Date Range Keyboard Drill Sandbox</h3></div>' +
      '  <div class="drkd-actions">' +
      ACTIONS.map((a) => '<button type="button" class="drkd-btn" data-action="' + a.id + '">' + a.label + "</button>").join("") +
      "  </div>" +
      '  <div class="drkd-live" aria-live="polite"></div>' +
      "</div>";

    const liveEl = host.querySelector(".drkd-live");
    const buttons = host.querySelectorAll(".drkd-btn");

    function render() {
      liveEl.textContent = ctrl.getState().announcement;
    }

    buttons.forEach((btn) => {
      const id = btn.getAttribute("data-action");
      const onClick = () => { ctrl.activateKey("Enter", id); render(); };
      const onKey = (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          ctrl.activateKey(e.key, id);
          render();
        }
      };
      btn.addEventListener("click", onClick);
      btn.addEventListener("keydown", onKey);
      cleanupFns.push(
        () => btn.removeEventListener("click", onClick),
        () => btn.removeEventListener("keydown", onKey)
      );
    });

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
    ACTIONS,
    createDrillController,
    init,
    destroy
  };
});
