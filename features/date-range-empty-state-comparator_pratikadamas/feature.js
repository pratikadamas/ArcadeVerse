(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeDateRangeEmptyStateComparator = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function classifyField(record, key) {
    if (!record || !Object.prototype.hasOwnProperty.call(record, key) || record[key] === undefined) {
      return { kind: "omitted", display: "(omitted)", isEmpty: true };
    }
    const val = record[key];
    if (val === null) {
      return { kind: "null", display: "null", isEmpty: true };
    }
    if (val === "") {
      return { kind: "empty-string", display: '"" (empty)', isEmpty: true };
    }
    if (val === 0) {
      return { kind: "explicit-zero", display: "0", isEmpty: false };
    }
    return { kind: "value", display: String(val), isEmpty: false };
  }

  function compareRecords(fixture) {
    const keys = ["offsetDays", "emptyLabel", "nullBound", "omittedKey"];
    return keys.map((key) => {
      const info = classifyField(fixture, key);
      return Object.assign({ key }, info);
    });
  }

  const DEFAULT_FIXTURE = {
    offsetDays: 0,
    emptyLabel: "",
    nullBound: null
  };

  let mountedRoot = null;
  let cleanupFns = [];

  function init(container) {
    destroy();
    if (typeof document === "undefined") return null;
    const host = container || document.getElementById("date-range-empty-state-comparator-root");
    if (!host) return null;

    let currentFixture = Object.assign({}, DEFAULT_FIXTURE);

    host.innerHTML =
      '<div class="dresc-card">' +
      '  <div class="dresc-header">' +
      '    <h3>Date Range Empty State Comparator</h3>' +
      '    <button type="button" class="dresc-reset">Reset Fixture</button>' +
      "  </div>" +
      '  <div class="dresc-rows"></div>' +
      "</div>";

    const rowsEl = host.querySelector(".dresc-rows");
    const resetBtn = host.querySelector(".dresc-reset");

    function render() {
      const rows = compareRecords(currentFixture);
      rowsEl.innerHTML = rows
        .map((r) =>
          '<div class="dresc-row">' +
          '  <span class="dresc-key">' + r.key + "</span>" +
          '  <span class="dresc-kind">' + r.kind + "</span>" +
          '  <span class="dresc-val">' + r.display + "</span>" +
          "</div>"
        )
        .join("");
    }

    const onReset = () => {
      currentFixture = Object.assign({}, DEFAULT_FIXTURE);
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
    DEFAULT_FIXTURE,
    classifyField,
    compareRecords,
    init,
    destroy
  };
});
