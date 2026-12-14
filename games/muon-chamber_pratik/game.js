(function () {
  "use strict";

  var SPECIES = {
    alpha: { curv: -0.0005, width: 6, color: "#facc15" },
    beta: { curv: 0.0022, width: 1.8, color: "#38bdf8" },
    positron: { curv: -0.0022, width: 1.8, color: "#f472b6" },
    muon: { curv: -0.00012, width: 2.8, color: "#22c55e" }
  };

  var EVENTS = [
    "alpha", "beta", "positron", "muon",
    "beta", "alpha", "muon", "positron",
    "alpha", "muon", "beta", "positron"
  ];

  var state = {
    eventIdx: 0,
    score: 0,
    bField: 1.2
  };

  function drawTrack() {
    var canvas = document.getElementById("mc2-canvas");
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    var sp = SPECIES[EVENTS[state.eventIdx]];
    ctx.strokeStyle = sp.color;
    ctx.lineWidth = sp.width;
    ctx.lineCap = "round";
    ctx.beginPath();
    for (var x = 20; x < w - 20; x += 4) {
      var dx = x - 20;
      var y = h * 0.5 + sp.curv * state.bField * dx * dx;
      if (x === 20) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    document.getElementById("mc2-event").textContent =
      "Event " + (state.eventIdx + 1) + " / " + EVENTS.length;
    document.getElementById("mc2-score").textContent = "Score: " + state.score;
    document.getElementById("mc2-b-val").textContent = state.bField.toFixed(1);
  }

  function classify(guess) {
    var actual = EVENTS[state.eventIdx];
    var statusEl = document.getElementById("mc2-status");
    if (guess === actual) {
      state.score += 100;
      statusEl.textContent = "Correct! Identified " + actual.toUpperCase() + " track.";
      state.eventIdx = (state.eventIdx + 1) % EVENTS.length;
    } else {
      statusEl.textContent = "Misclassified! Check trail width and bend direction.";
    }
    drawTrack();
  }

  function init() {
    document.getElementById("mc2-b").addEventListener("input", function (e) {
      state.bField = parseFloat(e.target.value);
      drawTrack();
    });
    document.getElementById("mc2-clear-btn").addEventListener("click", drawTrack);
    document.querySelectorAll("[data-sp]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        classify(btn.getAttribute("data-sp"));
      });
    });

    var modal = document.getElementById("mc2-help-modal");
    document.getElementById("mc2-help-btn").addEventListener("click", function () {
      modal.hidden = false;
    });
    document.getElementById("mc2-close-help").addEventListener("click", function () {
      modal.hidden = true;
    });

    drawTrack();
  }

  init();
})();
