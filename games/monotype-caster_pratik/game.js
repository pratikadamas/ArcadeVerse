(function () {
  "use strict";

  var EDITIONS = [
    { word: "PRESS", wedge: 10 },
    { word: "LEAD", wedge: 8 },
    { word: "TYPE", wedge: 8 },
    { word: "GALLEY", wedge: 12 },
    { word: "MATRIX", wedge: 12 },
    { word: "RIBBON", wedge: 12 },
    { word: "COLUMN", wedge: 12 },
    { word: "EDITION", wedge: 14 },
    { word: "LINOTYPE", wedge: 16 },
    { word: "HOTMETAL", wedge: 16 },
    { word: "CHRONICLE", wedge: 18 },
    { word: "DISPATCH", wedge: 16 }
  ];

  var ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ-".split("");

  var state = {
    editionIdx: 0,
    score: 0,
    timeLeft: 60,
    galley: "",
    wedge: 10,
    temp: 710,
    timerId: null
  };

  function renderMatrix() {
    var container = document.getElementById("mc-matrix");
    container.innerHTML = "";
    ALPHABET.forEach(function (ch) {
      var btn = document.createElement("button");
      btn.className = "mc-cell";
      btn.textContent = ch;
      btn.addEventListener("click", function () {
        state.galley += ch;
        updateUI();
      });
      container.appendChild(btn);
    });
  }

  function updateUI() {
    var ed = EDITIONS[state.editionIdx];
    document.getElementById("mc-edition").textContent =
      "Edition " + (state.editionIdx + 1) + " / " + EDITIONS.length;
    document.getElementById("mc-score").textContent = "Score: " + state.score;
    document.getElementById("mc-timer").textContent = "Time: " + state.timeLeft + "s";
    document.getElementById("mc-target-word").textContent = ed.word;
    document.getElementById("mc-galley").textContent = state.galley || "_";
    document.getElementById("mc-wedge-target").textContent = String(ed.wedge);
    document.getElementById("mc-wedge-val").textContent = String(state.wedge);
    document.getElementById("mc-temp-val").textContent = String(state.temp);
  }

  function castLine() {
    var ed = EDITIONS[state.editionIdx];
    var statusEl = document.getElementById("mc-status");
    if (state.galley !== ed.word) {
      statusEl.textContent = "Galley mismatch! Expected " + ed.word + ".";
      return;
    }
    if (state.wedge !== ed.wedge) {
      statusEl.textContent = "Justification wedge off! Set to " + ed.wedge + " units.";
      return;
    }
    if (state.temp < 680 || state.temp > 740) {
      statusEl.textContent = "Crucible temperature out of optimal 680-740 F range.";
      return;
    }

    state.score += 150 + state.timeLeft;
    state.galley = "";
    state.editionIdx = (state.editionIdx + 1) % EDITIONS.length;
    state.timeLeft = 60;
    statusEl.textContent = "Line cast cleanly! Advancing to next edition.";
    updateUI();
  }

  function init() {
    renderMatrix();
    updateUI();

    document.getElementById("mc-wedge").addEventListener("input", function (e) {
      state.wedge = parseInt(e.target.value, 10);
      updateUI();
    });
    document.getElementById("mc-temp").addEventListener("input", function (e) {
      state.temp = parseInt(e.target.value, 10);
      updateUI();
    });
    document.getElementById("mc-cast-btn").addEventListener("click", castLine);
    document.getElementById("mc-clear-btn").addEventListener("click", function () {
      state.galley = "";
      updateUI();
    });

    var modal = document.getElementById("mc-help-modal");
    document.getElementById("mc-help-btn").addEventListener("click", function () {
      modal.hidden = false;
    });
    document.getElementById("mc-close-help").addEventListener("click", function () {
      modal.hidden = true;
    });

    window.addEventListener("keydown", function (e) {
      if (e.key === "Backspace") {
        state.galley = state.galley.slice(0, -1);
        updateUI();
      } else if (e.key === "Enter") {
        castLine();
      } else if (/^[a-zA-Z-]$/.test(e.key)) {
        state.galley += e.key.toUpperCase();
        updateUI();
      }
    });

    state.timerId = setInterval(function () {
      if (state.timeLeft > 0) {
        state.timeLeft--;
        updateUI();
      }
    }, 1000);
  }

  init();
})();
