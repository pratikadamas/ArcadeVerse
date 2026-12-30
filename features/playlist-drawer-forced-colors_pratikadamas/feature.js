(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadePlaylistDrawerForcedColors = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const SYSTEM_TOKENS = {
    idle: { borderColor: "ButtonBorder", outlineColor: "transparent", backgroundColor: "Canvas", color: "CanvasText" },
    selected: { borderColor: "Highlight", outlineColor: "Highlight", backgroundColor: "Highlight", color: "HighlightText" },
    focused: { borderColor: "Highlight", outlineColor: "Highlight", backgroundColor: "Canvas", color: "CanvasText" }
  };

  function resolveForcedColorsStyle(state) {
    if (state && state.selected) return Object.assign({}, SYSTEM_TOKENS.selected);
    if (state && state.focused) return Object.assign({}, SYSTEM_TOKENS.focused);
    return Object.assign({}, SYSTEM_TOKENS.idle);
  }

  function init() {
    return { resolveForcedColorsStyle };
  }

  function destroy() {}

  return {
    SYSTEM_TOKENS,
    resolveForcedColorsStyle,
    init,
    destroy
  };
});
