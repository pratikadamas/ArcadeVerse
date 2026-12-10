(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeInputFilterChips = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var CHIPS = [
    { key: "all", label: "All" },
    { key: "easy", label: "Easy" },
    { key: "medium", label: "Medium" },
    { key: "hard", label: "Hard" }
  ];

  function normalizeDifficulty(game) {
    if (!game || typeof game.difficulty !== "string") return "";
    var d = game.difficulty.trim().toLowerCase();
    if (d === "easy" || d === "medium" || d === "hard") return d;
    return "";
  }

  function matchesFilter(game, filterKey) {
    var key = String(filterKey || "all").trim().toLowerCase();
    if (!key || key === "all") return true;
    return normalizeDifficulty(game) === key;
  }

  function filterGamesList(games, filterKey) {
    if (!Array.isArray(games)) return [];
    return games.filter(function (g) {
      return matchesFilter(g, filterKey);
    });
  }

  function chipSvg() {
    return (
      '<svg class="ifc-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
      '<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"></polygon>' +
      "</svg>"
    );
  }

  function mountFilterChips(containerEl, games, onFilterChange) {
    if (typeof document === "undefined" || !containerEl) return null;
    var activeKey = "all";
    var strip = document.createElement("div");
    strip.className = "ifc-strip";
    strip.setAttribute("role", "group");
    strip.setAttribute("aria-label", "Difficulty filter");

    function render() {
      strip.innerHTML = "";
      CHIPS.forEach(function (chip) {
        var btn = document.createElement("button");
        btn.type = "button";
        var isActive = chip.key === activeKey;
        btn.className = "ifc-chip" + (isActive ? " ifc-active" : "");
        btn.setAttribute("aria-pressed", isActive ? "true" : "false");
        btn.innerHTML = chipSvg() + "<span>" + chip.label + "</span>";
        btn.addEventListener("click", function () {
          activeKey = chip.key;
          render();
          if (typeof onFilterChange === "function") {
            onFilterChange(filterGamesList(games, activeKey), activeKey);
          }
        });
        strip.appendChild(btn);
      });
    }

    render();
    containerEl.appendChild(strip);
    return strip;
  }

  return {
    CHIPS: CHIPS,
    normalizeDifficulty: normalizeDifficulty,
    matchesFilter: matchesFilter,
    filterGamesList: filterGamesList,
    mountFilterChips: mountFilterChips
  };
});
