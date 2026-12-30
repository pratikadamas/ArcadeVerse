(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeDateRangeStepTraceWorkbench = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function cloneSnapshot(snap) {
    return Object.freeze({
      step: snap.step,
      label: snap.label,
      start: snap.start,
      end: snap.end,
      days: snap.days
    });
  }

  function diffDays(startStr, endStr) {
    const s = Date.parse(startStr + "T00:00:00Z");
    const e = Date.parse(endStr + "T00:00:00Z");
    if (Number.isNaN(s) || Number.isNaN(e)) return 0;
    return Math.round((e - s) / 86400000);
  }

  function addDays(dateStr, delta) {
    const ms = Date.parse(dateStr + "T00:00:00Z") + delta * 86400000;
    return new Date(ms).toISOString().slice(0, 10);
  }

  function buildTrace(initialStart, initialEnd) {
    const s0 = cloneSnapshot({
      step: 0,
      label: "Initial Input",
      start: initialStart,
      end: initialEnd,
      days: diffDays(initialStart, initialEnd)
    });

    const swapped = s0.days < 0;
    const normStart = swapped ? s0.end : s0.start;
    const normEnd = swapped ? s0.start : s0.end;
    const s1 = cloneSnapshot({
      step: 1,
      label: swapped ? "Normalize Order (Swapped)" : "Normalize Order (Unchanged)",
      start: normStart,
      end: normEnd,
      days: diffDays(normStart, normEnd)
    });

    const clampedEnd = s1.days > 30 ? addDays(s1.start, 30) : s1.end;
    const s2 = cloneSnapshot({
      step: 2,
      label: s1.days > 30 ? "Clamp Span <= 30d" : "Span Within 30d",
      start: s1.start,
      end: clampedEnd,
      days: diffDays(s1.start, clampedEnd)
    });

    const s3 = cloneSnapshot({
      step: 3,
      label: "Finalize Inclusive Range",
      start: s2.start,
      end: s2.end,
      days: s2.days + 1
    });

    return [s0, s1, s2, s3];
  }

  function createWorkbench(initialStart, initialEnd) {
    let snapshots = buildTrace(initialStart || "2026-03-20", initialEnd || "2026-02-01");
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

    function reset(start, end) {
      snapshots = buildTrace(start || "2026-03-20", end || "2026-02-01");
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
    const host = container || document.getElementById("date-range-step-trace-workbench-root");
    if (!host) return null;

    const wb = createWorkbench("2026-03-20", "2026-02-01");

    host.innerHTML =
      '<div class="drst-card">' +
      '  <div class="drst-header">' +
      '    <h3>Date Range Step Trace Workbench</h3>' +
      '    <button type="button" class="drst-reset">Reset</button>' +
      "  </div>" +
      '  <div class="drst-controls">' +
      '    <button type="button" class="drst-prev">Step Back</button>' +
      '    <button type="button" class="drst-next">Step Forward</button>' +
      "  </div>" +
      '  <div class="drst-readout" aria-live="polite"></div>' +
      "</div>";

    const prevBtn = host.querySelector(".drst-prev");
    const nextBtn = host.querySelector(".drst-next");
    const resetBtn = host.querySelector(".drst-reset");
    const readout = host.querySelector(".drst-readout");

    function render() {
      const snap = wb.current();
      readout.textContent =
        "Step " + snap.step + "/" + (wb.getLength() - 1) +
        " (" + snap.label + "): " + snap.start + " -> " + snap.end + " [" + snap.days + "d]";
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
