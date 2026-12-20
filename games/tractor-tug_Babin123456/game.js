(function () {
  "use strict";

  const canvas = document.getElementById("harborCanvas");
  const ctx = canvas.getContext("2d");
  const hudStage = document.getElementById("hudStage");
  const hudSpeed = document.getElementById("hudSpeed");
  const hudScore = document.getElementById("hudScore");
  const statusBar = document.getElementById("statusBar");
  const btnStart = document.getElementById("btnStart");
  const btnReset = document.getElementById("btnReset");
  const btnHelp = document.getElementById("btnHelp");
  const btnCloseHelp = document.getElementById("btnCloseHelp");
  const helpModal = document.getElementById("helpModal");

  let stage = 1;
  let score = 0;
  let running = false;
  let rafId = 0;
  let keys = {};
  let tug = null;
  let berth = null;

  function setupStage(st) {
    stage = st;
    tug = { x: 140, y: 220, vx: 0.4 + st * 0.1, vy: (st % 2 === 0 ? -0.3 : 0.3) };
    berth = { x: 640, y: 120 + ((st * 47) % 180), w: 120, h: 80 };
    hudStage.textContent = stage + " / 10";
    hudScore.textContent = String(score);
    draw();
  }

  function step() {
    if (keys["w"] || keys["arrowup"]) tug.vy -= 0.08;
    if (keys["s"] || keys["arrowdown"]) tug.vy += 0.08;
    if (keys["a"] || keys["arrowleft"]) tug.vx -= 0.08;
    if (keys["d"] || keys["arrowright"]) tug.vx += 0.08;

    tug.vx *= 0.985;
    tug.vy *= 0.985;
    tug.x = Math.max(30, Math.min(canvas.width - 30, tug.x + tug.vx));
    tug.y = Math.max(30, Math.min(canvas.height - 30, tug.y + tug.vy));

    const speed = Math.hypot(tug.vx, tug.vy);
    hudSpeed.textContent = speed.toFixed(1) + " kt";

    const inside = tug.x > berth.x && tug.x < berth.x + berth.w && tug.y > berth.y && tug.y < berth.y + berth.h;
    if (inside && speed < 2.0) {
      score += 120;
      statusBar.textContent = "Clean berthing! Advancing to next harbor shift.";
      if (stage < 10) setupStage(stage + 1);
      else { running = false; statusBar.textContent = "All 10 harbor shifts complete! Score: " + score; }
    }
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Water lines
    ctx.strokeStyle = "rgba(56,189,248,0.1)";
    for (let y = 40; y < canvas.height; y += 44) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
    }

    // Berth zone
    ctx.fillStyle = "rgba(16,185,129,0.2)";
    ctx.strokeStyle = "#10b981";
    ctx.lineWidth = 2.5;
    ctx.fillRect(berth.x, berth.y, berth.w, berth.h);
    ctx.strokeRect(berth.x, berth.y, berth.w, berth.h);
    ctx.fillStyle = "#a7f3d0";
    ctx.font = "12px system-ui";
    ctx.fillText("BERTH " + stage, berth.x + 28, berth.y + 44);

    // Tractor tug hull
    ctx.fillStyle = "#f97316";
    ctx.fillRect(tug.x - 20, tug.y - 12, 40, 24);
    ctx.strokeStyle = "#f8fafc";
    ctx.strokeRect(tug.x - 20, tug.y - 12, 40, 24);
    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(tug.x - 6, tug.y - 6, 12, 12);
  }

  function loop() {
    if (!running) return;
    step();
    draw();
    rafId = requestAnimationFrame(loop);
  }

  btnStart.addEventListener("click", function () {
    running = !running;
    btnStart.textContent = running ? "Pause" : "Resume";
    if (running) loop();
    else cancelAnimationFrame(rafId);
  });
  btnReset.addEventListener("click", function () { setupStage(stage); });
  btnHelp.addEventListener("click", function () { helpModal.classList.remove("hidden"); });
  btnCloseHelp.addEventListener("click", function () { helpModal.classList.add("hidden"); });
  window.addEventListener("keydown", function (e) {
    keys[e.key.toLowerCase()] = true;
    if (e.key === "Escape") helpModal.classList.add("hidden");
  });
  window.addEventListener("keyup", function (e) { keys[e.key.toLowerCase()] = false; });
  window.addEventListener("message", function (e) {
    if (e.data && e.data.type === "ARCADEVERSE_TEARDOWN") { running = false; cancelAnimationFrame(rafId); }
  });

  setupStage(1);
})();
