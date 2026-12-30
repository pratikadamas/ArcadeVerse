(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadePlaylistDrawerEscapeStrings = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function escapeHtml(raw) {
    return String(raw == null ? "" : raw)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderSafeLabel(targetEl, rawLabel) {
    const safeText = String(rawLabel == null ? "" : rawLabel);
    if (targetEl && "textContent" in targetEl) {
      targetEl.textContent = safeText;
    }
    return escapeHtml(safeText);
  }

  function init() {
    return { escapeHtml, renderSafeLabel };
  }

  function destroy() {}

  return {
    escapeHtml,
    renderSafeLabel,
    init,
    destroy
  };
});
