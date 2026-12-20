(function () {
  "use strict";
  const SEGMENTS = 48;
  const canvas = document.getElementById("latheCanvas");
  const ctx = canvas.getContext("2d");
  const hudStage = document.getElementById("hudStage");
  const hudMatch = document.getElementById("hudMatch");
  const hudScore = document.getElementById("hudScore");
  const statusBar = document.getElementById("statusBar");
  const bevelRange = document.getElementById("bevelRange");
  const bevelVal = document.getElementById("bevelVal");
  const btnReset = document.getElementById("btnReset");
  const btnCheck = document.getElementById("btnCheck");
  const btnNext = document.getElementById("btnNext");
  const btnHelp = document.getElementById("btnHelp");
  const btnCloseHelp = document.getElementById("btnCloseHelp");
  const helpModal = document.getElementById("helpModal");

  let stage = 1;
  let score = 0;
  let radii = [];
  let target = [];
  let dragging = false;

  function initStage(st) {
    stage = st;
    radii = Array(SEGMENTS).fill(110);
    target = [];
    for (let i = 0; i < SEGMENTS; i++) {
      const u = i / (SEGMENTS - 1);
      target.push(58 + Math.sin(u * Math.PI * (1.5 + (st % 3))) * 26 + Math.cos(u * Math.PI * 2) * 10);
    }
    btnNext.disabled = true;
    draw();
  }

  function matchPct() {
    let err = 0;
    for (let i = 0; i < SEGMENTS; i++) err += Math.min(60, Math.abs(radii[i] - target[i]));
    return Math.max(0, Math.round(100 - (err / (SEGMENTS * 45)) * 100));
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const midY = 200;
    const x0 = 50;
    const w = 720 / SEGMENTS;

    // Spindle wood blank
    for (let i = 0; i < SEGMENTS; i++) {
      const x = x0 + i * w;
      const r = radii[i];
      ctx.fillStyle = i % 2 === 0 ? "#92400e" : "#78350f";
      ctx.fillRect(x, midY - r, w + 0.5, r * 2);
    }

    // Target outline
    ctx.strokeStyle = "#10b981";
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    target.forEach(function (r, i) {
      const x = x0 + i * w + w / 2;
      if (i === 0) ctx.moveTo(x, midY - r); else ctx.lineTo(x, midY - r);
    });
    ctx.stroke();
    ctx.beginPath();
    target.forEach(function (r, i) {
      const x = x0 + i * w + w / 2;
      if (i === 0) ctx.moveTo(x, midY + r); else ctx.lineTo(x, midY + r);
    });
    ctx.stroke();
    ctx.setLineDash([]);

    hudStage.textContent = stage + " / 10";
    hudMatch.textContent = matchPct() + "%";
    hudScore.textContent = String(score);
  }

  function cutAt(e) {
    const rect = canvas.getBoundingClientRect();
    const mx = (e.clientX - rect.left) * (canvas.width / rect.width);
    const my = (e.clientY - rect.top) * (canvas.height / rect.height);
    const idx = Math.floor((mx - 50) / (720 / SEGMENTS));
    if (idx < 0 || idx >= SEGMENTS) return;
    const dist = Math.abs(my - 200);
    radii[idx] = Math.min(radii[idx], Math.max(24, dist));
    draw();
  }

  canvas.addEventListener("mousedown", function (e) { dragging = true; cutAt(e); });
  window.addEventListener("mouseup", function () { dragging = false; });
  canvas.addEventListener("mousemove", function (e) { if (dragging) cutAt(e); });
  bevelRange.addEventListener("input", function () { bevelVal.textContent = bevelRange.value + " deg"; });
  btnReset.addEventListener("click", function () { initStage(stage); });
  btnCheck.addEventListener("click", function () {
    const m = matchPct();
    if (m >= 84) {
      score += 120;
      btnNext.disabled = stage >= 10;
      statusBar.textContent = "Smooth spindle turned! Profile match: " + m + "%.";
    } else {
      statusBar.textContent = "Match is " + m + "% (need 84%+). Shear high ridges down.";
    }
    draw();
  });
  btnNext.addEventListener("click", function () { if (stage < 10) initStage(stage + 1); });
  btnHelp.addEventListener("click", function () { helpModal.classList.remove("hidden"); });
  btnCloseHelp.addEventListener("click", function () { helpModal.classList.add("hidden"); });
  window.addEventListener("keydown", function (e) { if (e.key === "Escape") helpModal.classList.add("hidden"); });
  window.addEventListener("message", function () {});
  initStage(1);
})();
