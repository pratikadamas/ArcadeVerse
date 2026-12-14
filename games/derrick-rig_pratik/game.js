(function () {
  "use strict";

  var LIFTS = [
    { name: "I-Beam Girder", tons: 18, targetX: 300 },
    { name: "Steel Column", tons: 22, targetX: 350 },
    { name: "Bridge Truss", tons: 28, targetX: 270 },
    { name: "Turbine Tower", tons: 32, targetX: 390 },
    { name: "Nacelle Housing", tons: 36, targetX: 330 },
    { name: "Rotor Hub", tons: 26, targetX: 410 },
    { name: "Reactor Vessel", tons: 42, targetX: 290 },
    { name: "Gantry Girder", tons: 34, targetX: 370 },
    { name: "Transformer", tons: 38, targetX: 310 },
    { name: "Caisson Gate", tons: 44, targetX: 280 },
    { name: "Radar Dome", tons: 24, targetX: 430 },
    { name: "Offshore Jacket", tons: 46, targetX: 320 }
  ];

  var state = {
    liftIdx: 0,
    score: 0,
    boomDeg: 58,
    cableLen: 110,
    swayAngle: 0.08,
    swayVel: 0,
    keys: {}
  };

  function landLoad() {
    var lift = LIFTS[state.liftIdx];
    var rad = (state.boomDeg * Math.PI) / 180;
    var tipX = 90 + Math.cos(rad) * 260;
    var tipY = 290 - Math.sin(rad) * 260;
    var loadX = tipX + Math.sin(state.swayAngle) * state.cableLen;
    var loadY = tipY + Math.cos(state.swayAngle) * state.cableLen;

    var cue = document.getElementById("dr-cue");
    if (Math.abs(loadX - lift.targetX) < 32 && loadY > 250) {
      state.score += 200;
      state.liftIdx = (state.liftIdx + 1) % LIFTS.length;
      state.swayAngle = 0.05;
      state.swayVel = 0;
      cue.textContent = "LANDED CLEANLY! NEXT LIFT READY";
    } else {
      cue.textContent = "OFF TARGET - LOWER INTO GREEN ZONE";
    }
  }

  function stepPhysics() {
    var prevBoom = state.boomDeg;
    if (state.keys.ArrowLeft) state.boomDeg = Math.min(78, state.boomDeg + 0.55);
    if (state.keys.ArrowRight) state.boomDeg = Math.max(25, state.boomDeg - 0.55);
    if (state.keys.ArrowUp) state.cableLen = Math.max(30, state.cableLen - 1.8);
    if (state.keys.ArrowDown) state.cableLen = Math.min(200, state.cableLen + 1.8);

    var boomDelta = state.boomDeg - prevBoom;
    var accel = -(9.8 / Math.max(30, state.cableLen)) * Math.sin(state.swayAngle) * 1.6 + boomDelta * 0.008;
    state.swayVel = (state.swayVel + accel) * 0.985;
    state.swayAngle += state.swayVel;
  }

  function drawScene() {
    stepPhysics();
    var canvas = document.getElementById("dr-canvas");
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    var lift = LIFTS[state.liftIdx];
    var rad = (state.boomDeg * Math.PI) / 180;
    var baseX = 90;
    var baseY = 290;
    var tipX = baseX + Math.cos(rad) * 260;
    var tipY = baseY - Math.sin(rad) * 260;
    var loadX = tipX + Math.sin(state.swayAngle) * state.cableLen;
    var loadY = tipY + Math.cos(state.swayAngle) * state.cableLen;

    // Ground & Drop Zone
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(0, 290, w, 50);
    ctx.fillStyle = "rgba(34, 197, 94, 0.35)";
    ctx.fillRect(lift.targetX - 28, 286, 56, 8);

    // Lattice Boom
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(baseX, baseY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    // Hoist Cable & Load
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(loadX, loadY);
    ctx.stroke();

    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(loadX - 14, loadY - 10, 28, 20);

    var radius = Math.cos(rad) * 40;
    var momentPct = Math.round((lift.tons * radius) / 14);
    document.getElementById("dr-lift").textContent = "Lift " + (state.liftIdx + 1) + " / " + LIFTS.length;
    document.getElementById("dr-score").textContent = "Score: " + state.score;
    document.getElementById("dr-moment").textContent = "Moment: " + momentPct + "%";

    requestAnimationFrame(drawScene);
  }

  function init() {
    window.addEventListener("keydown", function (e) {
      state.keys[e.key] = true;
      if (e.key === " ") {
        e.preventDefault();
        landLoad();
      }
    });
    window.addEventListener("keyup", function (e) {
      state.keys[e.key] = false;
    });

    document.getElementById("dr-luff-up").addEventListener("click", function () {
      state.boomDeg = Math.min(78, state.boomDeg + 3);
    });
    document.getElementById("dr-luff-dn").addEventListener("click", function () {
      state.boomDeg = Math.max(25, state.boomDeg - 3);
    });
    document.getElementById("dr-hoist-up").addEventListener("click", function () {
      state.cableLen = Math.max(30, state.cableLen - 10);
    });
    document.getElementById("dr-hoist-dn").addEventListener("click", function () {
      state.cableLen = Math.min(200, state.cableLen + 10);
    });
    document.getElementById("dr-drop-btn").addEventListener("click", landLoad);

    var modal = document.getElementById("dr-help-modal");
    document.getElementById("dr-help-btn").addEventListener("click", function () {
      modal.hidden = false;
    });
    document.getElementById("dr-close-help").addEventListener("click", function () {
      modal.hidden = true;
    });

    drawScene();
  }

  init();
})();
