(function () {
  "use strict";

  var CASKS = [
    { name: "Firkin", circ: 36 },
    { name: "Kilderkin", circ: 42 },
    { name: "Pin Cask", circ: 32 },
    { name: "Quarter Cask", circ: 48 },
    { name: "Barrel", circ: 54 },
    { name: "Hogshead", circ: 60 },
    { name: "Puncheon", circ: 66 },
    { name: "Butt", circ: 72 },
    { name: "Barrique", circ: 56 },
    { name: "Gorda", circ: 64 },
    { name: "Port Pipe", circ: 76 },
    { name: "Tun", circ: 84 }
  ];

  var state = {
    caskIdx: 0,
    score: 0,
    staves: [],
    heat: 80,
    hoops: [0, 0, 0, 0]
  };

  function staveSum() {
    return state.staves.reduce(function (a, b) {
      return a + b;
    }, 0);
  }

  function updateUI() {
    var cask = CASKS[state.caskIdx];
    document.getElementById("ch-cask").textContent =
      "Cask " + (state.caskIdx + 1) + " / " + CASKS.length;
    document.getElementById("ch-score").textContent = "Score: " + state.score;
    document.getElementById("ch-cask-name").textContent =
      "Cask: " + cask.name + " (" + cask.circ + " cm)";
    document.getElementById("ch-sum").textContent = String(staveSum());
    document.getElementById("ch-target").textContent = String(cask.circ);
    document.getElementById("ch-heat-val").textContent = String(state.heat);
    document.getElementById("ch-hoop-val").textContent = state.hoops.join(",");
    drawBarrel();
  }

  function drawBarrel() {
    var canvas = document.getElementById("ch-canvas");
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    var cask = CASKS[state.caskIdx];
    var frac = Math.min(1, staveSum() / cask.circ);
    var cx = w * 0.5;
    var cy = h * 0.5;
    var r = 95;

    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "#d97706";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#f8fafc";
    ctx.font = "14px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(Math.round(frac * 100) + "% Sealed", cx, cy);
  }

  function runLeakTest() {
    var cask = CASKS[state.caskIdx];
    var statusEl = document.getElementById("ch-status");
    if (staveSum() !== cask.circ) {
      statusEl.textContent = "Stave circumference mismatch! Need " + cask.circ + " cm.";
      return;
    }
    if (state.heat < 65 || state.heat > 95) {
      statusEl.textContent = "Steam heat out of 65-95 C range!";
      return;
    }
    var minH = Math.min.apply(null, state.hoops);
    var maxH = Math.max.apply(null, state.hoops);
    if (minH < 2 || maxH - minH > 1) {
      statusEl.textContent = "Hoop blows uneven! Drive all 4 sides >= 2 evenly.";
      return;
    }

    state.score += 200;
    state.staves = [];
    state.hoops = [0, 0, 0, 0];
    state.caskIdx = (state.caskIdx + 1) % CASKS.length;
    statusEl.textContent = "Watertight seal passed! Next oak cask ready.";
    updateUI();
  }

  function init() {
    document.querySelectorAll("[data-stave]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.staves.push(parseInt(btn.getAttribute("data-stave"), 10));
        updateUI();
      });
    });
    document.getElementById("ch-reset-staves").addEventListener("click", function () {
      state.staves = [];
      updateUI();
    });
    document.getElementById("ch-heat").addEventListener("input", function (e) {
      state.heat = parseInt(e.target.value, 10);
      updateUI();
    });
    document.querySelectorAll("[data-hoop]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var idx = parseInt(btn.getAttribute("data-hoop"), 10);
        state.hoops[idx]++;
        updateUI();
      });
    });
    document.getElementById("ch-test-btn").addEventListener("click", runLeakTest);

    var modal = document.getElementById("ch-help-modal");
    document.getElementById("ch-help-btn").addEventListener("click", function () {
      modal.hidden = false;
    });
    document.getElementById("ch-close-help").addEventListener("click", function () {
      modal.hidden = true;
    });

    updateUI();
  }

  init();
})();
