(function () {
  "use strict";

  const N = 24;
  const CX = 410;
  const CY = 220;

  const canvas = document.getElementById("knapCanvas");
  const ctx = canvas.getContext("2d");
  const hudStage = document.getElementById("hudStage");
  const hudStrikes = document.getElementById("hudStrikes");
  const hudMatch = document.getElementById("hudMatch");
  const hudHealth = document.getElementById("hudHealth");
  const hudScore = document.getElementById("hudScore");
  const statusBar = document.getElementById("statusBar");
  const angleRange = document.getElementById("angleRange");
  const angleVal = document.getElementById("angleVal");
  const forceRange = document.getElementById("forceRange");
  const forceVal = document.getElementById("forceVal");
  const btnReset = document.getElementById("btnReset");
  const btnCheck = document.getElementById("btnCheck");
  const btnNext = document.getElementById("btnNext");
  const btnHelp = document.getElementById("btnHelp");
  const btnCloseHelp = document.getElementById("btnCloseHelp");
  const helpModal = document.getElementById("helpModal");

  let stage = 1;
  let score = 0;
  let strikes = 16;
  let health = 100;
  let coreRadii = [];
  let targetRadii = [];

  function initStage(st) {
    stage = st;
    strikes = 14 + st * 2;
    health = 100;
    btnNext.disabled = true;
    coreRadii = [];
    targetRadii = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      coreRadii.push(145 + Math.sin(a * 3 + st) * 10);
      // Leaf/biface target silhouette
      const biface = 88 + Math.abs(Math.cos(a)) * 46 - Math.abs(Math.sin(a)) * 22;
      targetRadii.push(Math.max(46, biface));
    }
    updateUI();
    draw();
  }

  function calcMatch() {
    let err = 0;
    for (let i = 0; i < N; i++) {
      err += Math.min(80, Math.abs(coreRadii[i] - targetRadii[i]));
    }
    return Math.max(0, Math.round(100 - (err / (N * 55)) * 100));
  }

  function updateUI() {
    hudStage.textContent = stage + " / 10";
    hudStrikes.textContent = String(strikes);
    hudMatch.textContent = calcMatch() + "%";
    hudHealth.textContent = health + "%";
    hudScore.textContent = String(score);
  }

  function drawPoly(radii, fill, stroke, dashed) {
    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const x = CX + Math.cos(a) * radii[i];
      const y = CY + Math.sin(a) * radii[i];
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (dashed) ctx.setLineDash([7, 5]);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Target silhouette
    drawPoly(targetRadii, null, "#10b981", true);
    // Current obsidian core
    drawPoly(coreRadii, "rgba(39,35,52,0.95)", "#a78bfa", false);

    // Flake scars highlight
    ctx.strokeStyle = "rgba(196,181,253,0.18)";
    ctx.lineWidth = 1;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(CX, CY);
      ctx.lineTo(CX + Math.cos(a) * coreRadii[i], CY + Math.sin(a) * coreRadii[i]);
      ctx.stroke();
    }
  }

  canvas.addEventListener("click", function (e) {
    if (strikes <= 0 || health <= 0) {
      statusBar.textContent = "Out of strikes or core fractured. Click Fresh Core to retry.";
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const mx = (e.clientX - rect.left) * (canvas.width / rect.width);
    const my = (e.clientY - rect.top) * (canvas.height / rect.height);
    let ang = Math.atan2(my - CY, mx - CX);
    if (ang < 0) ang += Math.PI * 2;
    const idx = Math.round((ang / (Math.PI * 2)) * N) % N;

    const strikeAng = Number(angleRange.value);
    const force = Number(forceRange.value);
    const chip = (force / 100) * 28;
    const goodAngle = strikeAng >= 35 && strikeAng <= 50;

    if (!goodAngle) {
      health = Math.max(0, health - 14);
      statusBar.textContent = "Poor strike angle (" + strikeAng + " deg) caused edge shock! Keep 35-50 deg.";
    } else {
      statusBar.textContent = "Clean conchoidal flake detached at sector " + (idx + 1) + ".";
    }

    coreRadii[idx] = Math.max(36, coreRadii[idx] - chip);
    coreRadii[(idx + 1) % N] = Math.max(36, coreRadii[(idx + 1) % N] - chip * 0.45);
    coreRadii[(idx - 1 + N) % N] = Math.max(36, coreRadii[(idx - 1 + N) % N] - chip * 0.45);
    strikes--;
    updateUI();
    draw();
  });

  angleRange.addEventListener("input", function () { angleVal.textContent = angleRange.value + " deg"; });
  forceRange.addEventListener("input", function () { forceVal.textContent = forceRange.value + "%"; });
  btnReset.addEventListener("click", function () { initStage(stage); });
  btnCheck.addEventListener("click", function () {
    const m = calcMatch();
    if (m >= 82 && health > 0) {
      score += 100 + m;
      btnNext.disabled = stage >= 10;
      statusBar.textContent = "Fine obsidian biface complete! Silhouette match: " + m + "%.";
    } else {
      statusBar.textContent = "Match is " + m + "% (need 82%+). Trim protruding obsidian edges.";
    }
    updateUI();
  });
  btnNext.addEventListener("click", function () { if (stage < 10) initStage(stage + 1); });
  btnHelp.addEventListener("click", function () { helpModal.classList.remove("hidden"); });
  btnCloseHelp.addEventListener("click", function () { helpModal.classList.add("hidden"); });
  window.addEventListener("keydown", function (e) { if (e.key === "Escape") helpModal.classList.add("hidden"); });
  window.addEventListener("message", function () {});

  initStage(1);
})();
