(function () {
  "use strict";

  var STATIONS = [
    { name: "Shoal Alpha", depth: 12, targetX: 280 },
    { name: "River Mouth", depth: 14, targetX: 160 },
    { name: "Ice Bar", depth: 16, targetX: 320 },
    { name: "Narrows East", depth: 18, targetX: 140 },
    { name: "Outer Spit", depth: 20, targetX: 260 },
    { name: "Reef Bend", depth: 22, targetX: 190 },
    { name: "Fog Channel", depth: 15, targetX: 310 },
    { name: "Tide Rip", depth: 24, targetX: 150 },
    { name: "Sound Buoy", depth: 26, targetX: 290 },
    { name: "Gale Reach", depth: 28, targetX: 220 },
    { name: "Ice Floe 4", depth: 19, targetX: 130 },
    { name: "Harbor Gate", depth: 30, targetX: 250 }
  ];

  var state = {
    stIdx: 0,
    score: 0,
    craneX: 210,
    scope: 18,
    t: 0
  };

  function getHeave() {
    return Math.sin(state.t * 0.05);
  }

  function drawScene() {
    state.t++;
    var heave = getHeave();
    var isCalm = Math.abs(heave) < 0.55;
    var st = STATIONS[state.stIdx];

    var canvas = document.getElementById("cb-canvas");
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Target radar corridor
    ctx.fillStyle = "rgba(34, 197, 94, 0.25)";
    ctx.fillRect(st.targetX - 24, 90, 48, h - 90);

    // Waterline with swell
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (var x = 0; x <= w; x += 10) {
      var y = 110 + Math.sin(x * 0.03 + state.t * 0.06) * 8 * (isCalm ? 0.5 : 1.4);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Crane & suspended buoy
    var buoyY = 90 + heave * 12;
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(state.craneX, 20);
    ctx.lineTo(state.craneX, buoyY);
    ctx.stroke();

    ctx.fillStyle = "#ef4444";
    ctx.fillRect(state.craneX - 8, buoyY - 12, 16, 24);

    document.getElementById("cb-station").textContent =
      "Station " + (state.stIdx + 1) + " / " + STATIONS.length;
    document.getElementById("cb-score").textContent = "Score: " + state.score;
    document.getElementById("cb-st-name").textContent =
      st.name + " (Depth: " + st.depth + " m)";
    document.getElementById("cb-x-val").textContent = String(state.craneX);
    document.getElementById("cb-scope-val").textContent = String(state.scope);
    document.getElementById("cb-min-scope").textContent = String(Math.ceil(st.depth * 1.5));
    document.getElementById("cb-heave-val").textContent = isCalm ? "CALM" : "SWELL PEAK";

    requestAnimationFrame(drawScene);
  }

  function dropBuoy() {
    var st = STATIONS[state.stIdx];
    var isCalm = Math.abs(getHeave()) < 0.55;
    var minScope = Math.ceil(st.depth * 1.5);
    var statusEl = document.getElementById("cb-status");

    if (!isCalm) {
      statusEl.textContent = "Swell peak! Wait for CALM to avoid snapping sling.";
      return;
    }
    if (state.scope < minScope) {
      statusEl.textContent = "Chain scope too short! Need at least " + minScope + " m.";
      return;
    }
    if (Math.abs(state.craneX - st.targetX) > 24) {
      statusEl.textContent = "Outside radar corridor! Align Crane X with green zone.";
      return;
    }

    state.score += 180;
    state.stIdx = (state.stIdx + 1) % STATIONS.length;
    statusEl.textContent = "Spar buoy moored cleanly! Proceeding to next station.";
  }

  function init() {
    document.getElementById("cb-x").addEventListener("input", function (e) {
      state.craneX = parseInt(e.target.value, 10);
    });
    document.getElementById("cb-scope").addEventListener("input", function (e) {
      state.scope = parseInt(e.target.value, 10);
    });
    document.getElementById("cb-drop-btn").addEventListener("click", dropBuoy);

    var modal = document.getElementById("cb-help-modal");
    document.getElementById("cb-help-btn").addEventListener("click", function () {
      modal.hidden = false;
    });
    document.getElementById("cb-close-help").addEventListener("click", function () {
      modal.hidden = true;
    });

    drawScene();
  }

  init();
})();
