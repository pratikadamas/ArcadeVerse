(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadePlaylistDrawerEmptyErrorStates = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function createStateController(defaultItems) {
    const baseItems = Array.isArray(defaultItems) ? defaultItems.slice() : [];
    let currentItems = baseItems.slice();
    let status = baseItems.length ? "ready" : "empty";
    let message = "";
    let announcement = "";

    function setFiltered(items) {
      currentItems = Array.isArray(items) ? items.slice() : [];
      if (currentItems.length === 0) {
        status = "empty";
        message = "No playlists match your filter. Reset to restore all playlists.";
        announcement = "0 playlists shown.";
      } else {
        status = "ready";
        message = "";
        announcement = currentItems.length + " playlists shown.";
      }
      return getState();
    }

    function setError(errMsg) {
      currentItems = [];
      status = "error";
      message = errMsg || "Unable to load playlists. Reset to restore default view.";
      announcement = "Error loading playlists.";
      return getState();
    }

    function reset() {
      currentItems = baseItems.slice();
      status = "ready";
      message = "";
      announcement = "Restored " + currentItems.length + " playlists.";
      return getState();
    }

    function getState() {
      return {
        status,
        items: currentItems.slice(),
        count: currentItems.length,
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
    const host = container || document.getElementById("playlist-drawer-empty-error-states-root");
    if (!host) return null;

    const ctrl = createStateController(["Favorites", "Retro Classics", "Puzzle Mix"]);
    ctrl.setFiltered([]);

    host.innerHTML =
      '<div class="pdees-panel">' +
      '  <p class="pdees-msg"></p>' +
      '  <button type="button" class="pdees-reset">Reset Filters</button>' +
      '  <div class="pdees-live" aria-live="polite"></div>' +
      "</div>";

    const msgEl = host.querySelector(".pdees-msg");
    const resetBtn = host.querySelector(".pdees-reset");
    const liveEl = host.querySelector(".pdees-live");

    function render() {
      const st = ctrl.getState();
      msgEl.textContent = st.message || st.count + " playlists available.";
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
