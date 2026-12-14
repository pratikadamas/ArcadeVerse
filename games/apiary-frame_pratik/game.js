(function () {
  "use strict";

  var SEASONS = 12;

  var state = {
    season: 1,
    score: 0,
    flavor: 100,
    agitation: 20,
    pestActive: false,
    cells: []
  };

  function generateFrame() {
    state.cells = [];
    for (var i = 0; i < 16; i++) {
      var r = Math.random();
      state.cells.push(r < 0.55 ? "capped" : r < 0.8 ? "brood" : "empty");
    }
    if (state.cells.indexOf("capped") === -1) state.cells[0] = "capped";
  }

  function renderGrid() {
    var grid = document.getElementById("af-grid");
    grid.innerHTML = "";
    state.cells.forEach(function (type, idx) {
      var btn = document.createElement("button");
      btn.className = "af-cell" + (type === "capped" ? " af-capped" : type === "brood" ? " af-brood" : "");
      btn.textContent = type === "capped" ? "HONEY" : type === "brood" ? "BROOD" : "EMPTY";
      btn.addEventListener("click", function () {
        if (type === "capped") {
          state.cells[idx] = "empty";
          state.score += Math.round(50 * (state.flavor / 100));
          state.agitation = Math.min(100, state.agitation + 6);
          if (state.cells.indexOf("capped") === -1) {
            state.season = (state.season % SEASONS) + 1;
            generateFrame();
            document.getElementById("af-status").textContent = "Frame harvested! Advancing to next season.";
          }
        } else if (type === "brood") {
          state.agitation = Math.min(100, state.agitation + 22);
          document.getElementById("af-status").textContent = "Disturbed brood nest! Agitation spiked.";
        }
        updateUI();
      });
      grid.appendChild(btn);
    });
  }

  function updateUI() {
    document.getElementById("af-season").textContent = "Season " + state.season + " / " + SEASONS;
    document.getElementById("af-score").textContent = "Yield: " + state.score;
    document.getElementById("af-flavor").textContent = "Flavor: " + state.flavor + "%";
    document.getElementById("af-agit").textContent = state.agitation + "%";
    document.getElementById("af-threat").textContent = state.pestActive ? "WASP AT GATE" : "CLEAR";
    renderGrid();
  }

  function puffSmoker() {
    state.agitation = Math.max(0, state.agitation - 25);
    if (state.agitation === 0) {
      state.flavor = Math.max(40, state.flavor - 10);
      document.getElementById("af-status").textContent = "Over-smoked! Honey flavor degraded.";
    } else {
      document.getElementById("af-status").textContent = "Gentle smoke calmed the colony.";
    }
    updateUI();
  }

  function swatPest() {
    if (state.pestActive) {
      state.pestActive = false;
      state.score += 40;
      document.getElementById("af-status").textContent = "Gate pest repelled!";
    }
    updateUI();
  }

  function init() {
    generateFrame();
    updateUI();

    document.getElementById("af-smoke-btn").addEventListener("click", puffSmoker);
    document.getElementById("af-swat-btn").addEventListener("click", swatPest);

    var modal = document.getElementById("af-help-modal");
    document.getElementById("af-help-btn").addEventListener("click", function () {
      modal.hidden = false;
    });
    document.getElementById("af-close-help").addEventListener("click", function () {
      modal.hidden = true;
    });

    window.addEventListener("keydown", function (e) {
      if (e.key === "s" || e.key === "S") puffSmoker();
      else if (e.key === "d" || e.key === "D") swatPest();
    });

    setInterval(function () {
      if (Math.random() < 0.25) state.pestActive = true;
      if (state.pestActive) state.agitation = Math.min(100, state.agitation + 3);
      updateUI();
    }, 2500);
  }

  init();
})();
