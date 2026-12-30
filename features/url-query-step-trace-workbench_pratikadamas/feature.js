(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeUrlQueryStepTraceWorkbench = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function cloneSnapshot(snap) {
    return Object.freeze({
      step: snap.step,
      label: snap.label,
      query: snap.query
    });
  }

  function buildTrace(rawQuery) {
    const q0 = typeof rawQuery === "string" ? rawQuery : "?b=2&a=1&empty=";
    const s0 = cloneSnapshot({ step: 0, label: "Raw Input", query: q0 });

    const params = new URLSearchParams(q0);
    const cleaned = new URLSearchParams();
    params.forEach((v, k) => {
      if (v !== "") cleaned.append(k, v.trim());
    });
    const s1 = cloneSnapshot({ step: 1, label: "Drop Empty & Trim", query: "?" + cleaned.toString() });

    const entries = Array.from(cleaned.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    const sorted = new URLSearchParams(entries);
    const s2 = cloneSnapshot({ step: 2, label: "Sort Keys", query: "?" + sorted.toString() });

    return [s0, s1, s2];
  }

  function createWorkbench(initialQuery) {
    let snapshots = buildTrace(initialQuery || "?b=2&a=1&empty=");
    let cursor = 0;

    function current() {
      return snapshots[cursor];
    }

    function stepForward() {
      if (cursor < snapshots.length - 1) cursor += 1;
      return current();
    }

    function stepBackward() {
      if (cursor > 0) cursor -= 1;
      return current();
    }

    function getSnapshot(index) {
      return snapshots[index] || null;
    }

    function reset(q) {
      snapshots = buildTrace(q || "?b=2&a=1&empty=");
      cursor = 0;
      return current();
    }

    return {
      current,
      stepForward,
      stepBackward,
      getSnapshot,
      getCursor: () => cursor,
      getLength: () => snapshots.length,
      reset
    };
  }

  let mountedRoot = null;
  let cleanupFns = [];

  function init(container) {
    destroy();
    if (typeof document === "undefined") return null;
    const host = container || document.getElementById("url-query-step-trace-workbench-root");
    if (!host) return null;

    const wb = createWorkbench("?b=2&a=1&empty=");

    host.innerHTML =
      '<div class="uqst-card">' +
      '  <div class="uqst-header">' +
      '    <h3>URL Query Step Trace Workbench</h3>' +
      '    <button type="button" class="uqst-reset">Reset</button>' +
      "  </div>" +
      '  <div class="uqst-controls">' +
      '    <button type="button" class="uqst-prev">Step Back</button>' +
      '    <button type="button" class="uqst-next">Step Forward</button>' +
      "  </div>" +
      '  <div class="uqst-readout" aria-live="polite"></div>' +
      "</div>";

    const prevBtn = host.querySelector(".uqst-prev");
    const nextBtn = host.querySelector(".uqst-next");
    const resetBtn = host.querySelector(".uqst-reset");
    const readout = host.querySelector(".uqst-readout");

    function render() {
      const snap = wb.current();
      readout.textContent = "Step " + snap.step + "/" + (wb.getLength() - 1) + " (" + snap.label + "): " + snap.query;
      prevBtn.disabled = wb.getCursor() === 0;
      nextBtn.disabled = wb.getCursor() === wb.getLength() - 1;
    }

    const onPrev = () => { wb.stepBackward(); render(); };
    const onNext = () => { wb.stepForward(); render(); };
    const onReset = () => { wb.reset(); render(); };

    prevBtn.addEventListener("click", onPrev);
    nextBtn.addEventListener("click", onNext);
    resetBtn.addEventListener("click", onReset);
    cleanupFns.push(
      () => prevBtn.removeEventListener("click", onPrev),
      () => nextBtn.removeEventListener("click", onNext),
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
    buildTrace,
    createWorkbench,
    init,
    destroy
  };
});
