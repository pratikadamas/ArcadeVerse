(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeAlphaJumpRibbon = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var LETTERS = ["#"].concat("ABCDEFGHIJKLMNOPQRSTUVWXYZ".split(""));

  function getInitialBucket(title) {
    var s = String(title || "").trim();
    if (!s) return "#";
    var ch = s[0].toUpperCase();
    return /^[A-Z]$/.test(ch) ? ch : "#";
  }

  function buildAlphaAvailabilityMap(games) {
    var counts = {};
    var buckets = {};
    for (var i = 0; i < LETTERS.length; i++) {
      counts[LETTERS[i]] = 0;
      buckets[LETTERS[i]] = [];
    }
    if (Array.isArray(games)) {
      for (var j = 0; j < games.length; j++) {
        var g = games[j];
        var key = getInitialBucket(g && (g.title || g.name || g.id));
        counts[key]++;
        buckets[key].push(g);
      }
    }
    return { counts: counts, buckets: buckets };
  }

  function mountAlphaRibbon(containerEl, games, onLetterClick) {
    if (typeof document === "undefined" || !containerEl) return null;
    var map = buildAlphaAvailabilityMap(games);
    var nav = document.createElement("nav");
    nav.className = "ajr-ribbon";
    nav.setAttribute("aria-label", "Alphabetical jump index");

    LETTERS.forEach(function (letter) {
      var count = map.counts[letter] || 0;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ajr-btn" + (count === 0 ? " ajr-disabled" : "");
      btn.textContent = letter;
      btn.disabled = count === 0;
      btn.setAttribute("aria-disabled", count === 0 ? "true" : "false");
      btn.title = count + (count === 1 ? " game" : " games");
      if (count > 0) {
        btn.addEventListener("click", function () {
          nav.querySelectorAll(".ajr-btn").forEach(function (b) {
            b.classList.remove("ajr-active");
          });
          btn.classList.add("ajr-active");
          if (typeof onLetterClick === "function") {
            onLetterClick(letter, map.buckets[letter]);
          }
        });
      }
      nav.appendChild(btn);
    });

    containerEl.appendChild(nav);
    return nav;
  }

  return {
    LETTERS: LETTERS,
    getInitialBucket: getInitialBucket,
    buildAlphaAvailabilityMap: buildAlphaAvailabilityMap,
    mountAlphaRibbon: mountAlphaRibbon
  };
});
