(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeModalFocusTrap = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var FOCUSABLE_SELECTOR =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function isElementFocusable(el) {
    if (!el) return false;
    if (el.disabled === true || el.hidden === true) return false;
    if (typeof el.tabIndex === "number" && el.tabIndex < 0) return false;
    if (el.getAttribute && el.getAttribute("aria-hidden") === "true") return false;
    if (typeof el.visible === "boolean" && !el.visible) return false;
    return true;
  }

  function filterFocusableElements(elements) {
    if (!elements) return [];
    var out = [];
    for (var i = 0; i < elements.length; i++) {
      if (isElementFocusable(elements[i])) out.push(elements[i]);
    }
    return out;
  }

  function getNextFocusIndex(currentIndex, totalCount, shiftKey) {
    if (totalCount <= 0) return -1;
    if (currentIndex < 0 || currentIndex >= totalCount) {
      return shiftKey ? totalCount - 1 : 0;
    }
    return shiftKey
      ? (currentIndex - 1 + totalCount) % totalCount
      : (currentIndex + 1) % totalCount;
  }

  function createFocusTrap(modalEl, onEscape) {
    var previousActive = null;
    var active = false;

    function getFocusable() {
      if (!modalEl || !modalEl.querySelectorAll) return [];
      return filterFocusableElements(modalEl.querySelectorAll(FOCUSABLE_SELECTOR));
    }

    function handleKeyDown(e) {
      if (!active) return;
      if (e.key === "Escape") {
        if (typeof onEscape === "function") onEscape();
        return;
      }
      if (e.key !== "Tab") return;

      var list = getFocusable();
      if (list.length === 0) {
        e.preventDefault();
        return;
      }
      var curIdx = list.indexOf(document.activeElement);
      var nextIdx = getNextFocusIndex(curIdx, list.length, e.shiftKey);
      e.preventDefault();
      list[nextIdx].focus();
    }

    function activate() {
      if (active || typeof document === "undefined") return;
      previousActive = document.activeElement;
      active = true;
      document.addEventListener("keydown", handleKeyDown);
      var list = getFocusable();
      if (list.length > 0) list[0].focus();
    }

    function deactivate() {
      if (!active || typeof document === "undefined") return;
      active = false;
      document.removeEventListener("keydown", handleKeyDown);
      if (previousActive && typeof previousActive.focus === "function") {
        previousActive.focus();
      }
      previousActive = null;
    }

    return {
      activate: activate,
      deactivate: deactivate,
      getFocusable: getFocusable
    };
  }

  return {
    FOCUSABLE_SELECTOR: FOCUSABLE_SELECTOR,
    isElementFocusable: isElementFocusable,
    filterFocusableElements: filterFocusableElements,
    getNextFocusIndex: getNextFocusIndex,
    createFocusTrap: createFocusTrap
  };
});
