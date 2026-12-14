(function () {
  "use strict";

  var PIGMENTS = [
    { name: "Ochre", color: "#d97706" },
    { name: "Lapis", color: "#0284c7" },
    { name: "Sienna", color: "#b91c1c" },
    { name: "Terre", color: "#15803d" }
  ];

  var PANELS = 12;

  var state = {
    panel: 1,
    score: 0,
    moisture: 100,
    selectedPigment: 0,
    targets: [],
    painted: []
  };

  function generatePanel() {
    state.targets = [];
    state.painted = [];
    for (var i = 0; i < 12; i++) {
      state.targets.push(Math.floor(Math.random() * PIGMENTS.length));
      state.painted.push(-1);
    }
    state.moisture = 100;
  }

  function renderPigments() {
    var wrap = document.getElementById("bf-pigments");
    wrap.innerHTML = "";
    PIGMENTS.forEach(function (p, idx) {
      var btn = document.createElement("button");
      btn.className = "bf-pig-btn" + (idx === state.selectedPigment ? " bf-active" : "");
      btn.style.background = p.color;
      btn.textContent = p.name;
      btn.addEventListener("click", function () {
        state.selectedPigment = idx;
        renderPigments();
      });
      wrap.appendChild(btn);
    });
  }

  function renderGrid() {
    var grid = document.getElementById("bf-grid");
    grid.innerHTML = "";
    state.targets.forEach(function (tIdx, i) {
      var tile = document.createElement("button");
      tile.className = "bf-tile";
      tile.style.borderColor = PIGMENTS[tIdx].color;
      tile.style.background = state.painted[i] === -1 ? "#cbd5e1" : PIGMENTS[state.painted[i]].color;
      tile.addEventListener("click", function () {
        if (state.moisture < 30) {
          document.getElementById("bf-status").textContent =
            "Intonaco too dry! Lay Fresh Intonaco before painting.";
          return;
        }
        state.painted[i] = state.selectedPigment;
        var allMatch = state.targets.every(function (t, k) {
          return state.painted[k] === t;
        });
        if (allMatch) {
          state.score += 150 + state.moisture;
          state.panel = (state.panel % PANELS) + 1;
          generatePanel();
          document.getElementById("bf-status").textContent =
            "Giornata mural bonded! Next lunette panel ready.";
        }
        updateUI();
      });
      grid.appendChild(tile);
    });
  }

  function updateUI() {
    document.getElementById("bf-panel").textContent = "Panel " + state.panel + " / " + PANELS;
    document.getElementById("bf-score").textContent = "Score: " + state.score;
    document.getElementById("bf-moist").textContent = "Moisture: " + state.moisture + "%";
    renderGrid();
  }

  function init() {
    generatePanel();
    renderPigments();
    updateUI();

    document.getElementById("bf-plaster-btn").addEventListener("click", function () {
      state.moisture = 100;
      document.getElementById("bf-status").textContent = "Fresh wet intonaco laid.";
      updateUI();
    });

    var modal = document.getElementById("bf-help-modal");
    document.getElementById("bf-help-btn").addEventListener("click", function () {
      modal.hidden = false;
    });
    document.getElementById("bf-close-help").addEventListener("click", function () {
      modal.hidden = true;
    });

    setInterval(function () {
      if (state.moisture > 0) {
        state.moisture = Math.max(0, state.moisture - 2);
        document.getElementById("bf-moist").textContent = "Moisture: " + state.moisture + "%";
      }
    }, 600);
  }

  init();
})();
