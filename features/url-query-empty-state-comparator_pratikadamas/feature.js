(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeUrlQueryEmptyStateComparator = factory();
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
    if (val === 0 || val === "0") {
      return { kind: "explicit-zero", display: "0", isEmpty: false };
    }
    return { kind: "value", display: String(val), isEmpty: false };
  }

  function compareRecords(fixture) {
    const keys = ["page", "filter", "cursor", "missing"];
    return keys.map((key) => {
      const info = classifyField(fixture, key);
      return Object.assign({ key }, info);
    });
  }

  const DEFAULT_FIXTURE = {
    page: 0,
    filter: "",
    cursor: null
  };

  let mountedRoot = null;
  let cleanupFns = [];

  function init(container) {
    destroy();
    if (typeof document === "undefined") return null;
    const host = container || document.getElementById("url-query-empty-state-comparator-root");
    if (!host) return null;

    let currentFixture = Object.assign({}, DEFAULT_FIXTURE);

    host.innerHTML =
      '<div class="uqesc-card">' +
      '  <div class="uqesc-header">' +
      '    <h3>URL Query Empty State Comparator</h3>' +
      '    <button type="button" class="uqesc-reset">Reset Fixture</button>' +
      "  </div>" +
      '  <div class="uqesc-rows"></div>' +
      "</div>";

    const rowsEl = host.querySelector(".uqesc-rows");
    const resetBtn = host.querySelector(".uqesc-reset");

    function render() {
      const rows = compareRecords(currentFixture);
      rowsEl.innerHTML = rows
        .map((r) =>
          '<div class="uqesc-row">' +
          '  <span class="uqesc-key">' + r.key + "</span>" +
          '  <span class="uqesc-kind">' + r.kind + "</span>" +
          '  <span class="uqesc-val">' + r.display + "</span>" +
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
