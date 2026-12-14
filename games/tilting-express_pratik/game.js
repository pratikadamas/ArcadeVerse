(function () {
  "use strict";

  var CORRIDORS = [
    { name: "Alpine Bend 1", curv: 0.0008, limit: 160 },
    { name: "Gorge Left", curv: -0.001, limit: 150 },
    { name: "Summit S-Curve", curv: 0.0012, limit: 140 },
    { name: "Viaduct Right", curv: 0.0009, limit: 160 },
    { name: "Switchback A", curv: -0.0014, limit: 130 },
    { name: "Tunnel Exit", curv: 0.0011, limit: 150 },
    { name: "Canyon Sweep", curv: -0.0009, limit: 170 },
    { name: "Ridge Turn", curv: 0.0015, limit: 120 },
    { name: "Glacier Curve", curv: -0.0013, limit: 140 },
    { name: "Pass Hairpin", curv: 0.0016, limit: 120 },
    { name: "Valley Arc", curv: -0.001, limit: 160 },
    { name: "Express Finish", curv: 0.0012, limit: 150 }
  ];

  var state = {
    idx: 0,
    score: 0,
    speed: 140,
    tilt: 0
  };

  function computeLatG() {
    var c = CORRIDORS[state.idx];
    var v = state.speed / 3.6;
    var centG = (v * v * c.curv) / 9.81;
    var tiltComp = Math.sin((state.tilt * Math.PI) / 180);
    return Math.abs(centG - tiltComp);
  }

  function updateUI() {
    var c = CORRIDORS[state.idx];
    var latG = computeLatG();
    document.getElementById("te-corridor").textContent =
      "Corridor " + (state.idx + 1) + " / " + CORRIDORS.length;
    document.getElementById("te-score").textContent = "Score: " + state.score;
    document.getElementById("te-curve-name").textContent =
      c.name + " (" + (c.curv > 0 ? "Right" : "Left") + ", Limit " + c.limit + " km/h)";
    document.getElementById("te-spd-val").textContent = String(state.speed);
    document.getElementById("te-tilt-val").textContent = String(state.tilt);
    document.getElementById("te-lat-val").textContent = latG.toFixed(2) + " G";
    drawCar(latG);
  }

  function drawCar(latG) {
    var canvas = document.getElementById("te-canvas");
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Track bed
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(40, 220, w - 80, 14);

    // Tilting railcar body
    ctx.save();
    ctx.translate(w * 0.5, 190);
    ctx.rotate((state.tilt * Math.PI) / 180);
    ctx.fillStyle = latG <= 0.12 ? "#38bdf8" : "#ef4444";
    ctx.fillRect(-55, -70, 110, 70);
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(-40, -52, 80, 24);
    ctx.restore();
  }

  function clearCurve() {
    var c = CORRIDORS[state.idx];
    var latG = computeLatG();
    var statusEl = document.getElementById("te-status");
    if (state.speed > c.limit + 20) {
      statusEl.textContent = "Overspeed! Reduce speed below " + (c.limit + 20) + " km/h.";
      return;
    }
    if (latG > 0.12) {
      statusEl.textContent = "Lateral G too high (" + latG.toFixed(2) + " G)! Adjust tilt or speed.";
      return;
    }
    state.score += state.speed;
    state.idx = (state.idx + 1) % CORRIDORS.length;
    statusEl.textContent = "Curve cleared smoothly! Entering next switchback.";
    updateUI();
  }

  function init() {
    document.getElementById("te-spd").addEventListener("input", function (e) {
      state.speed = parseInt(e.target.value, 10);
      updateUI();
    });
    document.getElementById("te-tilt").addEventListener("input", function (e) {
      state.tilt = parseInt(e.target.value, 10);
      updateUI();
    });
    document.getElementById("te-clear-btn").addEventListener("click", clearCurve);

    var modal = document.getElementById("te-help-modal");
    document.getElementById("te-help-btn").addEventListener("click", function () {
      modal.hidden = false;
    });
    document.getElementById("te-close-help").addEventListener("click", function () {
      modal.hidden = true;
    });

    updateUI();
  }

  init();
})();
