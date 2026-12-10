(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeShortcutsCheatsheetModal = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var SHORTCUTS = [
    { keys: "?", description: "Toggle keyboard shortcuts cheat-sheet", category: "General" },
    { keys: "/", description: "Focus game search bar", category: "Navigation" },
    { keys: "Esc", description: "Close active modal or dialog", category: "General" },
    { keys: "Arrow Keys", description: "Navigate game grid or in-game movement", category: "Controls" },
    { keys: "Enter / Space", description: "Launch selected game or confirm action", category: "Controls" }
  ];

  function isTextInputElement(el) {
    if (!el || typeof el.tagName !== "string") return false;
    var tag = el.tagName.toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
    return !!el.isContentEditable;
  }

  function shouldTriggerCheatSheet(event, activeElement) {
    if (!event || event.key !== "?") return false;
    if (event.ctrlKey || event.metaKey || event.altKey) return false;
    if (isTextInputElement(activeElement)) return false;
    return true;
  }

  var state = { modalEl: null, initialized: false };

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;
    var modal = document.createElement("div");
    modal.className = "scm-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-label", "Keyboard Shortcuts");

    var rows = SHORTCUTS.map(function (s) {
      return (
        '<div class="scm-row">' +
        '  <kbd class="scm-kbd">' + s.keys + "</kbd>" +
        '  <span class="scm-desc">' + s.description + "</span>" +
        '  <span class="scm-cat">' + s.category + "</span>" +
        "</div>"
      );
    }).join("");

    modal.innerHTML =
      '<div class="scm-panel">' +
      '  <div class="scm-header">' +
      '    <h2 class="scm-title">Keyboard Shortcuts</h2>' +
      '    <button class="scm-close-btn" id="scm-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="scm-body">' + rows + "</div>" +
      '  <div class="scm-footer"><span>Press ? to toggle</span><span>Press Esc to close</span></div>' +
      "</div>";

    modal.addEventListener("click", function (e) {
      if (e.target === modal) closeModal();
    });
    document.body.appendChild(modal);
    state.modalEl = modal;
    document.getElementById("scm-close-btn").addEventListener("click", closeModal);
  }

  function closeModal() {
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  function toggleModal() {
    if (state.modalEl) closeModal();
    else openModal();
  }

  function initGlobalListener() {
    if (typeof document === "undefined" || state.initialized) return;
    state.initialized = true;
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && state.modalEl) {
        closeModal();
        return;
      }
      if (shouldTriggerCheatSheet(e, document.activeElement)) {
        e.preventDefault();
        toggleModal();
      }
    });
  }

  return {
    SHORTCUTS: SHORTCUTS,
    isTextInputElement: isTextInputElement,
    shouldTriggerCheatSheet: shouldTriggerCheatSheet,
    openModal: openModal,
    closeModal: closeModal,
    toggleModal: toggleModal,
    initGlobalListener: initGlobalListener
  };
});
