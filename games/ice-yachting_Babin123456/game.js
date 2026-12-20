(function () {
  "use strict";

  const canvas = document.getElementById("iceCanvas");
  const ctx = canvas.getContext("2d");

  const hudSpeed = document.getElementById("hudSpeed");
  const hudWind = document.getElementById("hudWind");
  const hudRatio = document.getElementById("hudRatio");
  const hudMark = document.getElementById("hudMark");
  const hudScore = document.getElementById("hudScore");
  const statusBar = document.getElementById("statusBar");
  const sheetRange = document.getElementById("sheetRange");
  const sheetVal = document.getElementById("sheetVal");
  const meterApparent = document.getElementById("meterApparent");
  const meterDrive = document.getElementById("meterDrive");
  const barDrive = document.getElementById("barDrive");
  const meterGrip = document.getElementById("meterGrip");
  const btnStart = document.getElementById("btnStart");
  const btnReset = document.getElementById("btnReset");
  const btnHelp = document.getElementById("btnHelp");
  const btnCloseHelp = document.getElementById("btnCloseHelp");
  const helpModal = document.getElementById("helpModal");

  const TRUE_WIND_SPEED = 14;
  const TRUE_WIND_DIR = Math.PI * 0.5; // Blowing straight down (+y)

  const MARKS = [
    { x: 640, y: 120 },
    { x: 690, y: 360 },
    { x: 420, y: 420 },
    { x: 160, y: 340 },
    { x: 200, y: 120 },
    { x: 420, y: 90 }
  ];

  let boat = null;
  let running = false;
  let rafId = 0;
  let keys = {};
  let markIdx = 0;
  let score = 0;
  let trail = [];

  function resetCourse() {
    boat = { x: 420, y: 260, heading: -0.25, speed: 0, sheetDeg: 24, appSpeed: TRUE_WIND_SPEED, drive: 0 };
    markIdx = 0;
    score = 0;
    trail = [];
    sheetRange.value = "24";
    sheetVal.textContent = "24 deg";
    statusBar.textContent = "Course reset. Press Launch to sail across the black ice.";
    updateHUD();
    draw();
  }

  function updateHUD() {
    hudSpeed.textContent = boat.speed.toFixed(1) + " kt";
    hudWind.textContent = TRUE_WIND_SPEED.toFixed(1) + " kt";
    hudRatio.textContent = (boat.speed / TRUE_WIND_SPEED).toFixed(2) + "x";
    hudMark.textContent = (markIdx + 1) + " / " + MARKS.length;
    hudScore.textContent = String(score);
    meterApparent.textContent = boat.appSpeed.toFixed(1) + " kt";
    const drivePct = Math.min(100, Math.round(boat.drive * 100));
    meterDrive.textContent = drivePct + "%";
    barDrive.style.width = drivePct + "%";
    meterGrip.textContent = boat.speed > 32 ? "92%" : "100%";
  }

  function stepPhysics(dt) {
    if (keys["a"] || keys["arrowleft"]) boat.heading -= 1.8 * dt;
    if (keys["d"] || keys["arrowright"]) boat.heading += 1.8 * dt;
    if (keys["w"] || keys["arrowup"]) boat.sheetDeg = Math.max(5, boat.sheetDeg - 38 * dt);
    if (keys["s"] || keys["arrowdown"]) boat.sheetDeg = Math.min(80, boat.sheetDeg + 38 * dt);
    sheetRange.value = String(Math.round(boat.sheetDeg));
    sheetVal.textContent = Math.round(boat.sheetDeg) + " deg";

    const wx = Math.cos(TRUE_WIND_DIR) * TRUE_WIND_SPEED;
    const wy = Math.sin(TRUE_WIND_DIR) * TRUE_WIND_SPEED;
    const vx = Math.cos(boat.heading) * boat.speed;
    const vy = Math.sin(boat.heading) * boat.speed;

    // Apparent wind vector (wind minus boat velocity)
    const awx = wx - vx;
    const awy = wy - vy;
    boat.appSpeed = Math.hypot(awx, awy);
    const awAngle = Math.atan2(awy, awx);

    let relAngle = awAngle - boat.heading;
    while (relAngle > Math.PI) relAngle -= Math.PI * 2;
    while (relAngle < -Math.PI) relAngle += Math.PI * 2;

    const absRelDeg = Math.abs((relAngle * 180) / Math.PI);
    const optSheet = Math.max(8, Math.min(75, absRelDeg * 0.45));
    const trimError = Math.abs(boat.sheetDeg - optSheet);
    const efficiency = Math.max(0.15, 1 - trimError / 48);

    // Thrust peaks on a beam/broad reach and drops dead upwind
    const pointOfSail = absRelDeg < 18 ? 0.05 : Math.sin((absRelDeg * Math.PI) / 180);
    boat.drive = Math.max(0, pointOfSail * efficiency * (boat.appSpeed / 22));

    const drag = 0.008 * boat.speed * boat.speed + 0.14 * boat.speed;
    const accel = boat.drive * 14 - drag;
    boat.speed = Math.max(0, Math.min(44, boat.speed + accel * dt));

    boat.x += Math.cos(boat.heading) * boat.speed * dt * 5.2;
    boat.y += Math.sin(boat.heading) * boat.speed * dt * 5.2;

    if (boat.x < 24) boat.x = canvas.width - 24;
    if (boat.x > canvas.width - 24) boat.x = 24;
    if (boat.y < 24) boat.y = canvas.height - 24;
    if (boat.y > canvas.height - 24) boat.y = 24;

    trail.push({ x: boat.x, y: boat.y });
    if (trail.length > 70) trail.shift();

    const target = MARKS[markIdx];
    if (Math.hypot(boat.x - target.x, boat.y - target.y) < 30) {
      const bonus = boat.speed > TRUE_WIND_SPEED ? 150 : 100;
      score += bonus;
      markIdx = (markIdx + 1) % MARKS.length;
      statusBar.textContent = "Mark rounded! +" + bonus + " pts (" + (boat.speed / TRUE_WIND_SPEED).toFixed(2) + "x wind speed).";
    }
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Ice crack lines
    ctx.strokeStyle = "rgba(125,211,252,0.08)";
    ctx.lineWidth = 1;
    for (let i = 0; i < canvas.width; i += 60) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i - 40, canvas.height); ctx.stroke();
    }

    // Wind arrow indicator
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(52, 24); ctx.lineTo(52, 68); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(46, 60); ctx.lineTo(52, 68); ctx.lineTo(58, 60); ctx.stroke();
    ctx.fillStyle = "#bae6fd";
    ctx.font = "11px system-ui";
    ctx.fillText("WIND", 37, 84);

    // Runner trail
    if (trail.length > 1) {
      ctx.strokeStyle = "rgba(226,232,240,0.3)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(trail[0].x, trail[0].y);
      for (let i = 1; i < trail.length; i++) ctx.lineTo(trail[i].x, trail[i].y);
      ctx.stroke();
    }

    // Racing marks
    MARKS.forEach(function (m, idx) {
      const active = idx === markIdx;
      ctx.beginPath();
      ctx.arc(m.x, m.y, active ? 16 : 10, 0, Math.PI * 2);
      ctx.fillStyle = active ? "rgba(249,115,22,0.28)" : "rgba(148,163,184,0.18)";
      ctx.fill();
      ctx.strokeStyle = active ? "#f97316" : "#64748b";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "#f8fafc";
      ctx.font = "bold 11px system-ui";
      ctx.textAlign = "center";
      ctx.fillText(String(idx + 1), m.x, m.y + 4);
    });

    // Iceboat hull & runners
    ctx.save();
    ctx.translate(boat.x, boat.y);
    ctx.rotate(boat.heading);
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-18, -16); ctx.lineTo(-18, 16); ctx.stroke(); // Plank
    ctx.beginPath(); ctx.moveTo(-22, 0); ctx.lineTo(22, 0); ctx.stroke(); // Fuselage
    // Sail
    const sailRad = (boat.sheetDeg * Math.PI) / 180;
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(4 - Math.cos(sailRad) * 28, Math.sin(sailRad) * 28);
    ctx.stroke();
    ctx.restore();
  }

  let lastTs = 0;
  function loop(ts) {
    if (!running) return;
    const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
    lastTs = ts;
    stepPhysics(dt);
    updateHUD();
    draw();
    rafId = requestAnimationFrame(loop);
  }

  btnStart.addEventListener("click", function () {
    running = !running;
    btnStart.textContent = running ? "Pause" : "Resume";
    if (running) {
      lastTs = performance.now();
      rafId = requestAnimationFrame(loop);
      statusBar.textContent = "Sailing! Exceed 14.0 kt true wind speed on the reach.";
    } else {
      cancelAnimationFrame(rafId);
    }
  });
  btnReset.addEventListener("click", function () {
    running = false;
    btnStart.textContent = "Launch";
    cancelAnimationFrame(rafId);
    resetCourse();
  });
  sheetRange.addEventListener("input", function () {
    boat.sheetDeg = Number(sheetRange.value);
    sheetVal.textContent = sheetRange.value + " deg";
  });
  btnHelp.addEventListener("click", function () { helpModal.classList.remove("hidden"); });
  btnCloseHelp.addEventListener("click", function () { helpModal.classList.add("hidden"); });

  window.addEventListener("keydown", function (e) {
    keys[e.key.toLowerCase()] = true;
    if (e.key === "Escape") helpModal.classList.add("hidden");
  });
  window.addEventListener("keyup", function (e) { keys[e.key.toLowerCase()] = false; });
  window.addEventListener("message", function (e) {
    if (e.data && e.data.type === "ARCADEVERSE_TEARDOWN") {
      running = false;
      cancelAnimationFrame(rafId);
    }
  });

  resetCourse();
})();
