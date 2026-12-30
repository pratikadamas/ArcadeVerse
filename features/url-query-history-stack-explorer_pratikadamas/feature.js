(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeUrlQueryHistoryStack = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function createHistoryStack(initialQuery, maxSize) {
    const limit = Math.max(2, Number(maxSize) || 10);
    let stack = [String(initialQuery || "?page=1")];
    let cursor = 0;

    function push(nextQuery) {
      stack = stack.slice(0, cursor + 1);
      stack.push(String(nextQuery));
      if (stack.length > limit) {
        stack.shift();
      }
      cursor = stack.length - 1;
      return current();
    }

    function undo() {
      if (cursor > 0) cursor -= 1;
      return current();
    }

    function redo() {
      if (cursor < stack.length - 1) cursor += 1;
      return current();
    }

    function current() {
      return stack[cursor];
    }

    function reset(q) {
      stack = [String(q || "?page=1")];
      cursor = 0;
      return current();
    }

    return {
      push,
      undo,
      redo,
      current,
      reset,
      getCursor: () => cursor,
      getStack: () => stack.slice()
    };
  }

  let mountedRoot = null;
  let cleanupFns = [];

  function init(container) {
    destroy();
    if (typeof document === "undefined") return null;
    const host = container || document.getElementById("url-query-history-stack-explorer-root");
    if (!host) return null;

    const history = createHistoryStack("?page=1", 8);

    host.innerHTML =
      '<div class="uqhs-card">' +
      '  <div class="uqhs-header">' +
      '    <h3>URL Query History Stack Explorer</h3>' +
      '    <button type="button" class="uqhs-reset">Reset</button>' +
      "  </div>" +
      '  <div class="uqhs-controls">' +
      '    <button type="button" class="uqhs-undo">Undo</button>' +
      '    <button type="button" class="uqhs-redo">Redo</button>' +
      '    <button type="button" class="uqhs-edit">Next Page</button>' +
      "  </div>" +
      '  <div class="uqhs-readout" aria-live="polite"></div>' +
      "</div>";

    const undoBtn = host.querySelector(".uqhs-undo");
    const redoBtn = host.querySelector(".uqhs-redo");
    const editBtn = host.querySelector(".uqhs-edit");
    const resetBtn = host.querySelector(".uqhs-reset");
    const readout = host.querySelector(".uqhs-readout");

    function render() {
      const stack = history.getStack();
      readout.textContent =
        "Cursor " + (history.getCursor() + 1) + "/" + stack.length +
        " | Query: " + history.current();
      undoBtn.disabled = history.getCursor() === 0;
      redoBtn.disabled = history.getCursor() === stack.length - 1;
    }

    const onUndo = () => { history.undo(); render(); };
    const onRedo = () => { history.redo(); render(); };
    const onEdit = () => {
      history.push("?page=" + (history.getCursor() + 2));
      render();
    };
    const onReset = () => { history.reset(); render(); };

    undoBtn.addEventListener("click", onUndo);
    redoBtn.addEventListener("click", onRedo);
    editBtn.addEventListener("click", onEdit);
    resetBtn.addEventListener("click", onReset);
    cleanupFns.push(
      () => undoBtn.removeEventListener("click", onUndo),
      () => redoBtn.removeEventListener("click", onRedo),
      () => editBtn.removeEventListener("click", onEdit),
      () => resetBtn.removeEventListener("click", onReset)
    );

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
    createHistoryStack,
    init,
    destroy
  };
});
