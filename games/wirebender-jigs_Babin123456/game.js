(function () {
  "use strict";
  const PEGS = [
    { id: 0, x: 140, y: 310 }, { id: 1, x: 280, y: 120 }, { id: 2, x: 410, y: 310 },
    { id: 3, x: 540, y: 120 }, { id: 4, x: 680, y: 310 }, { id: 5, x: 410, y: 120 },
    { id: 6, x: 280, y: 260 }, { id: 7, x: 540, y: 260 }
  ];
  const TARGETS = [
    [0, 1, 2], [0, 6, 5, 7, 4], [0, 1, 3, 4], [0, 5, 4], [0, 6, 1, 3, 7, 4],
    [0, 2, 3, 4], [0, 1, 2, 3, 4], [0, 6, 2, 7, 3], [0, 1, 5, 3, 4], [0, 6, 1, 2, 3, 7, 4]
  ];
  const canvas = document.getElementById("jigCanvas");
  const ctx = canvas.getContext("2d");
  const hudStage = document.getElementById("hudStage");
  const hudScore = document.getElementById("hudScore");
  const statusBar = document.getElementById("statusBar");
  const btnUndo = document.getElementById("btnUndo");
  const btnClear = document.getElementById("btnClear");
  const btnCheck = document.getElementById("btnCheck");
  const btnNext = document.getElementById("btnNext");
  const btnHelp = document.getElementById("btnHelp");
  const btnCloseHelp = document.getElementById("btnCloseHelp");
  const helpModal = document.getElementById("helpModal");

  let stage = 0;
  let score = 0;
  let path = [0];

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const t = TARGETS[stage];

    // Target template
    ctx.strokeStyle = "rgba(16,185,129,0.55)";
    ctx.lineWidth = 4;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    t.forEach(function (id, i) {
      const p = PEGS[id];
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
    ctx.setLineDash([]);

    // Player wire
    ctx.strokeStyle = "#eab308";
    ctx.lineWidth = 5;
    ctx.beginPath();
    path.forEach(function (id, i) {
      const p = PEGS[id];
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();

    // Pegs
    PEGS.forEach(function (p) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 16, 0, Math.PI * 2);
      ctx.fillStyle = path.includes(p.id) ? "#eab308" : "#1e293b";
      ctx.fill();
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = path.includes(p.id) ? "#111827" : "#f8fafc";
      ctx.font = "bold 12px system-ui";
      ctx.textAlign = "center";
      ctx.fillText(String(p.id + 1), p.x, p.y + 4);
    });

    hudStage.textContent = (stage + 1) + " / 10";
    hudScore.textContent = String(score);
  }

  canvas.addEventListener("click", function (e) {
    const rect = canvas.getBoundingClientRect();
    const mx = (e.clientX - rect.left) * (canvas.width / rect.width);
    const my = (e.clientY - rect.top) * (canvas.height / rect.height);
    const hit = PEGS.find(function (p) { return Math.hypot(mx - p.x, my - p.y) <= 22; });
    if (hit && path[path.length - 1] !== hit.id) {
      path.push(hit.id);
      draw();
    }
  });

  btnUndo.addEventListener("click", function () { if (path.length > 1) { path.pop(); draw(); } });
  btnClear.addEventListener("click", function () { path = [0]; draw(); });
  btnCheck.addEventListener("click", function () {
    const ok = JSON.stringify(path) === JSON.stringify(TARGETS[stage]);
    if (ok) {
      score += 110;
      btnNext.disabled = stage >= 9;
      statusBar.textContent = "Gauge fit confirmed! Exact bend sequence.";
    } else {
      statusBar.textContent = "Wire does not match the green dashed template yet.";
    }
    draw();
  });
  btnNext.addEventListener("click", function () { if (stage < 9) { stage++; path = [0]; btnNext.disabled = true; draw(); } });
  btnHelp.addEventListener("click", function () { helpModal.classList.remove("hidden"); });
  btnCloseHelp.addEventListener("click", function () { helpModal.classList.add("hidden"); });
  window.addEventListener("keydown", function (e) { if (e.key === "Escape") helpModal.classList.add("hidden"); });
  window.addEventListener("message", function () {});
  draw();
})();
