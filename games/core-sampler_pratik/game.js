(function () {
  "use strict";

  var SITES = [
    { name: "Sandstone", hard: 3, optRpm: 220, pore: 9.5, color: "#d97706" },
    { name: "Shale", hard: 4, optRpm: 200, pore: 10.5, color: "#64748b" },
    { name: "Limestone", hard: 5, optRpm: 180, pore: 11.0, color: "#94a3b8" },
    { name: "Dolomite", hard: 6, optRpm: 160, pore: 11.5, color: "#78716c" },
    { name: "Granite", hard: 8, optRpm: 120, pore: 12.5, color: "#b45309" },
    { name: "Basalt", hard: 9, optRpm: 100, pore: 13.5, color: "#334155" },
    { name: "Quartzite", hard: 9, optRpm: 100, pore: 13.0, color: "#cbd5e1" },
    { name: "Schist", hard: 6, optRpm: 160, pore: 12.0, color: "#475569" },
    { name: "Gneiss", hard: 7, optRpm: 140, pore: 12.5, color: "#57534e" },
    { name: "Gabbro", hard: 8, optRpm: 120, pore: 14.0, color: "#1e293b" },
    { name: "Rhyolite", hard: 7, optRpm: 140, pore: 14.5, color: "#a855f7" },
    { name: "Peridotite", hard: 10, optRpm: 80, pore: 15.0, color: "#15803d" }
  ];

  var state = {
    siteIdx: 0,
    cores: 0,
    rpm: 180,
    mud: 10.5
  };

  function updateUI() {
    var s = SITES[state.siteIdx];
    document.getElementById("cs2-site").textContent =
      "Site " + (state.siteIdx + 1) + " / " + SITES.length;
    document.getElementById("cs2-score").textContent = "Cores: " + state.cores;
    document.getElementById("cs2-strata-name").textContent =
      "Stratum: " + s.name + " (Hardness " + s.hard + ")";
    document.getElementById("cs2-rpm-val").textContent = String(state.rpm);
    document.getElementById("cs2-rpm-opt").textContent = String(s.optRpm);
    document.getElementById("cs2-mud-val").textContent = state.mud.toFixed(1);
    document.getElementById("cs2-pore").textContent = s.pore.toFixed(1);
    drawCoreLog();
  }

  function drawCoreLog() {
    var canvas = document.getElementById("cs2-canvas");
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    var s = SITES[state.siteIdx];
    ctx.fillStyle = s.color;
    ctx.fillRect(40, 60, w - 80, h - 90);

    // Drill string
    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(w * 0.5 - 8, 10, 16, h - 60);
  }

  function drillCore() {
    var s = SITES[state.siteIdx];
    var statusEl = document.getElementById("cs2-status");
    if (Math.abs(state.rpm - s.optRpm) > 40) {
      statusEl.textContent = "Torque spike! Adjust Bit RPM closer to " + s.optRpm + ".";
      return;
    }
    if (Math.abs(state.mud - s.pore) > 1.0) {
      statusEl.textContent = "Mud pressure imbalance! Match Pore Pressure (" + s.pore.toFixed(1) + " ppg).";
      return;
    }
    state.cores++;
    state.siteIdx = (state.siteIdx + 1) % SITES.length;
    statusEl.textContent = "Intact core barrel recovered! Moving to next bore site.";
    updateUI();
  }

  function init() {
    document.getElementById("cs2-rpm").addEventListener("input", function (e) {
      state.rpm = parseInt(e.target.value, 10);
      updateUI();
    });
    document.getElementById("cs2-mud").addEventListener("input", function (e) {
      state.mud = parseFloat(e.target.value);
      updateUI();
    });
    document.getElementById("cs2-drill-btn").addEventListener("click", drillCore);

    var modal = document.getElementById("cs2-help-modal");
    document.getElementById("cs2-help-btn").addEventListener("click", function () {
      modal.hidden = false;
    });
    document.getElementById("cs2-close-help").addEventListener("click", function () {
      modal.hidden = true;
    });

    updateUI();
  }

  init();
})();
