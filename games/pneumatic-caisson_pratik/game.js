(function () {
  "use strict";

  var STAGES = [10, 12, 14, 15, 16, 18, 20, 21, 22, 24, 26, 28];

  var state = {
    stageIdx: 0,
    score: 0,
    depth: 2.0,
    airPsi: 17,
    tilt: 0
  };

  function hydroPsi() {
    return Math.round(14.7 + state.depth * 1.1);
  }

  function updateUI() {
    var target = STAGES[state.stageIdx];
    var hPsi = hydroPsi();
    document.getElementById("pc-stage").textContent =
      "Pier " + (state.stageIdx + 1) + " / " + STAGES.length;
    document.getElementById("pc-score").textContent = "Score: " + state.score;
    document.getElementById("pc-depth").textContent = state.depth.toFixed(1);
    document.getElementById("pc-target").textContent = target.toFixed(1);
    document.getElementById("pc-hydro").textContent = String(hPsi);
    document.getElementById("pc-air-val").textContent = String(state.airPsi);
    document.getElementById("pc-tilt").textContent = state.tilt.toFixed(1);
    drawCaisson();
  }

  function drawCaisson() {
    var canvas = document.getElementById("pc-canvas");
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // River & Silt
    ctx.fillStyle = "rgba(56, 189, 248, 0.25)";
    ctx.fillRect(0, 60, w, 90);
    ctx.fillStyle = "#334155";
    ctx.fillRect(0, 150, w, h - 150);

    var target = STAGES[state.stageIdx];
    var yPos = 70 + (state.depth / target) * 160;
    ctx.save();
    ctx.translate(w * 0.5, yPos);
    ctx.rotate((state.tilt * Math.PI) / 180);
    ctx.fillStyle = "#94a3b8";
    ctx.fillRect(-55, -50, 110, 70);
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(-42, 0, 84, 20);
    ctx.restore();
  }

  function muck(side) {
    var hPsi = hydroPsi();
    var statusEl = document.getElementById("pc-status");
    if (Math.abs(state.airPsi - hPsi) > 2) {
      statusEl.textContent = "Pressure imbalance! Set Chamber Air within +/- 2 PSI of " + hPsi + ".";
      return;
    }
    state.tilt += side === "L" ? -1.5 : 1.5;
    if (Math.abs(state.tilt) > 4.5) {
      statusEl.textContent = "Cutting edge tilted too far! Muck the opposite side.";
      updateUI();
      return;
    }

    state.depth += 1.5;
    var target = STAGES[state.stageIdx];
    if (state.depth >= target) {
      state.score += 200;
      state.stageIdx = (state.stageIdx + 1) % STAGES.length;
      state.depth = 2.0;
      state.tilt = 0;
      statusEl.textContent = "Bedrock reached plumb! Next river pier started.";
    } else {
      statusEl.textContent = "Excavated cleanly. Keep chamber air matched as depth increases.";
    }
    updateUI();
  }

  function init() {
    document.getElementById("pc-air").addEventListener("input", function (e) {
      state.airPsi = parseInt(e.target.value, 10);
      updateUI();
    });
    document.getElementById("pc-muck-l").addEventListener("click", function () {
      muck("L");
    });
    document.getElementById("pc-muck-r").addEventListener("click", function () {
      muck("R");
    });

    var modal = document.getElementById("pc-help-modal");
    document.getElementById("pc-help-btn").addEventListener("click", function () {
      modal.hidden = false;
    });
    document.getElementById("pc-close-help").addEventListener("click", function () {
      modal.hidden = true;
    });

    updateUI();
  }

  init();
})();
