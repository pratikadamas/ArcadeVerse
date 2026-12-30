(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeDateRangeHistoryStack = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function createHistoryStack(initialEntry, maxSize) {
    const limit = Math.max(2, Number(maxSize) || 10);
    let stack = [Object.freeze(Object.assign({}, initialEntry || { start: "2026-01-01", end: "2026-01-07" }))];
    let cursor = 0;

    function push(entry) {
      // Drop only the stale redo branch beyond cursor
      stack = stack.slice(0, cursor + 1);
      stack.push(Object.freeze(Object.assign({}, entry)));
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

    function reset(entry) {
      stack = [Object.freeze(Object.assign({}, entry || { start: "2026-01-01", end: "2026-01-07" }))];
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
    const host = container || document.getElementById("date-range-history-stack-explorer-root");
    if (!host) return null;

    const history = createHistoryStack({ start: "2026-01-01", end: "2026-01-07" }, 8);

    host.innerHTML =
      '<div class="drhs-card">' +
      '  <div class="drhs-header">' +
      '    <h3>Date Range History Stack Explorer</h3>' +
      '    <button type="button" class="drhs-reset">Reset</button>' +
      "  </div>" +
      '  <div class="drhs-controls">' +
      '    <button type="button" class="drhs-undo">Undo</button>' +
      '    <button type="button" class="drhs-redo">Redo</button>' +
      '    <button type="button" class="drhs-edit">+7 Days</button>' +
      "  </div>" +
      '  <div class="drhs-readout" aria-live="polite"></div>' +
      "</div>";

    const undoBtn = host.querySelector(".drhs-undo");
    const redoBtn = host.querySelector(".drhs-redo");
    const editBtn = host.querySelector(".drhs-edit");
    const resetBtn = host.querySelector(".drhs-reset");
    const readout = host.querySelector(".drhs-readout");

    function render() {
      const cur = history.current();
      const stack = history.getStack();
      readout.textContent =
        "Cursor " + (history.getCursor() + 1) + "/" + stack.length +
        " | Range: " + cur.start + " -> " + cur.end;
      undoBtn.disabled = history.getCursor() === 0;
      redoBtn.disabled = history.getCursor() === stack.length - 1;
    }

    const onUndo = () => { history.undo(); render(); };
    const onRedo = () => { history.redo(); render(); };
    const onEdit = () => {
      const cur = history.current();
      const nextEndMs = Date.parse(cur.end + "T00:00:00Z") + 7 * 86400000;
      history.push({ start: cur.start, end: new Date(nextEndMs).toISOString().slice(0, 10) });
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
