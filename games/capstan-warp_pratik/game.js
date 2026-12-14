(function () {
  "use strict";

  var BERTHS = [
    { name: "Slipway 1", tide: 1.5, load: 35 },
    { name: "North Pier", tide: 2.0, load: 55 },
    { name: "Timber Wharf", tide: 2.4, load: 72 },
    { name: "Drydock Gate", tide: 2.8, load: 90 },
    { name: "Coal Quay", tide: 3.1, load: 110 },
    { name: "Storm Berth A", tide: 3.5, load: 135 },
    { name: "Ferry Slip", tide: 2.2, load: 64 },
    { name: "Grain Pier", tide: 2.9, load: 98 },
    { name: "Naval Basin", tide: 3.8, load: 150 },
    { name: "Breakwater", tide: 4.0, load: 165 },
    { name: "Tidal Lock", tide: 3.3, load: 122 },
    { name: "Gale Berth B", tide: 4.2, load: 175 }
  ];

  var state = {
    berthIdx: 0,
    score: 0,
    wraps: 2
  };

  function computeHoldForce(wraps) {
    // Euler-Eytelwein: T_hold = T_tail * exp(mu * 2*pi * wraps)
    return Math.round(12 * Math.exp(0.22 * 2 * Math.PI * wraps));
  }

  function updateUI() {
    var b = BERTHS[state.berthIdx];
    var hold = computeHoldForce(state.wraps);
    document.getElementById("cw-berth").textContent =
      "Berth " + (state.berthIdx + 1) + " / " + BERTHS.length;
    document.getElementById("cw-score").textContent = "Score: " + state.score;
    document.getElementById("cw-berth-name").textContent =
      b.name + " (Tide: " + b.tide.toFixed(1) + " kn)";
    document.getElementById("cw-wraps-val").textContent = String(state.wraps);
    document.getElementById("cw-hold-val").textContent = String(hold);
    document.getElementById("cw-load-val").textContent = String(b.load);
    drawDock();
  }

  function drawDock() {
    var canvas = document.getElementById("cw-canvas");
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Quay wall
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(0, 0, w, 55);

    // Capstan bollard
    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    ctx.arc(120, 40, 12, 0, Math.PI * 2);
    ctx.fill();

    // Ship hull
    ctx.fillStyle = "#334155";
    ctx.fillRect(180, 140, 180, 60);

    // Spring-line hawser
    var b = BERTHS[state.berthIdx];
    var hold = computeHoldForce(state.wraps);
    ctx.strokeStyle = hold >= b.load ? "#22c55e" : "#ef4444";
    ctx.lineWidth = 1 + state.wraps;
    ctx.beginPath();
    ctx.moveTo(120, 40);
    ctx.lineTo(190, 145);
    ctx.stroke();
  }

  function warpShip() {
    var b = BERTHS[state.berthIdx];
    var hold = computeHoldForce(state.wraps);
    var statusEl = document.getElementById("cw-status");
    if (hold < b.load) {
      statusEl.textContent = "Insufficient friction! Add more capstan wraps.";
      return;
    }
    state.score += 150;
    state.berthIdx = (state.berthIdx + 1) % BERTHS.length;
    statusEl.textContent = "Ship berthed cleanly! Next slipway ready.";
    updateUI();
  }

  function init() {
    document.getElementById("cw-wraps").addEventListener("input", function (e) {
      state.wraps = parseInt(e.target.value, 10);
      updateUI();
    });
    document.getElementById("cw-warp-btn").addEventListener("click", warpShip);

    var modal = document.getElementById("cw-help-modal");
    document.getElementById("cw-help-btn").addEventListener("click", function () {
      modal.hidden = false;
    });
    document.getElementById("cw-close-help").addEventListener("click", function () {
      modal.hidden = true;
    });

    updateUI();
  }

  init();
})();
