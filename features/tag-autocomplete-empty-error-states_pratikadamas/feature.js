(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeTagAutocompleteEmptyErrorStates = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function createStateController(defaultTags) {
    const baseTags = Array.isArray(defaultTags) ? defaultTags.slice() : [];
    let currentTags = baseTags.slice();
    let status = baseTags.length ? "ready" : "empty";
    let message = "";
    let announcement = "";

    function setFiltered(tags) {
      currentTags = Array.isArray(tags) ? tags.slice() : [];
      if (currentTags.length === 0) {
        status = "empty";
        message = "No matching tags found. Reset to restore all tags.";
        announcement = "0 tags shown.";
      } else {
        status = "ready";
        message = "";
        announcement = currentTags.length + " tags shown.";
      }
      return getState();
    }

    function setError(errMsg) {
      currentTags = [];
      status = "error";
      message = errMsg || "Unable to load tag suggestions. Reset to restore defaults.";
      announcement = "Error loading tags.";
      return getState();
    }

    function reset() {
      currentTags = baseTags.slice();
      status = "ready";
      message = "";
      announcement = "Restored " + currentTags.length + " tags.";
      return getState();
    }

    function getState() {
      return {
        status,
        items: currentTags.slice(),
        count: currentTags.length,
        message,
        announcement
      };
    }

    return { setFiltered, setError, reset, getState };
  }

  let mountedRoot = null;
  let cleanupFns = [];

  function init(container) {
    destroy();
    if (typeof document === "undefined") return null;
    const host = container || document.getElementById("tag-autocomplete-empty-error-states-root");
    if (!host) return null;

    const ctrl = createStateController(["puzzle", "arcade", "physics", "memory"]);
    ctrl.setFiltered([]);

    host.innerHTML =
      '<div class="taees-panel">' +
      '  <p class="taees-msg"></p>' +
      '  <button type="button" class="taees-reset">Reset Tags</button>' +
      '  <div class="taees-live" aria-live="polite"></div>' +
      "</div>";

    const msgEl = host.querySelector(".taees-msg");
    const resetBtn = host.querySelector(".taees-reset");
    const liveEl = host.querySelector(".taees-live");

    function render() {
      const st = ctrl.getState();
      msgEl.textContent = st.message || st.count + " tags available.";
      liveEl.textContent = st.announcement;
    }

    const onReset = () => {
      ctrl.reset();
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
    createStateController,
    init,
    destroy
  };
});
