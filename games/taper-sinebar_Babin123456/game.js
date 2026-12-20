(function () {
  "use strict";

  const BAR_LEN = 5.0;
  const BLOCKS = [1.0, 0.5, 0.25, 0.2, 0.15, 0.1, 0.05, 0.025, 0.01, 0.005, 0.002, 0.001];
  const STAGES = [
    { name: "Dovetail Relief", angle: 15.0 },
    { name: "Morse Taper #2", angle: 12.5 },
    { name: "Miter Bevel", angle: 22.5 },
    { name: "Die Clearance", angle: 7.5 },
    { name: "Countersink Check", angle: 30.0 },
    { name: "Keyway Ramp", angle: 18.0 },
    { name: "Collet Seat", angle: 10.0 },
    { name: "Compound Jig", angle: 26.5 },
    { name: "Lathe Tailstock", angle: 14.2 },
    { name: "Master Fixture", angle: 35.0 }
  ];

  const canvas = document.getElementById("barCanvas");
  const ctx = canvas.getContext("2d");
  const hudStage = document.getElementById("hudStage");
  const hudTarget = document.getElementById("hudTarget");
  const hudActual = document.getElementById("hudActual");
  const hudStack = document.getElementById("hudStack");
  const hudScore = document.getElementById("hudScore");
  const statusBar = document.getElementById("statusBar");
  const reqHeight = document.getElementById("reqHeight");
  const blockTray = document.getElementById("blockTray");
  const btnUndo = document.getElementById("btnUndo");
  const btnClear = document.getElementById("btnClear");
  const btnCheck = document.getElementById("btnCheck");
  const btnNext = document.getElementById("btnNext");
  const btnHelp = document.getElementById("btnHelp");
  const btnCloseHelp = document.getElementById("btnCloseHelp");
  const helpModal = document.getElementById("helpModal");

  let stageIdx = 0;
  let score = 0;
  let stack = [];

  function stackHeight() {
    return stack.reduce(function (acc, v) { return acc + v; }, 0);
  }

  function currentAngleDeg() {
    const h = stackHeight();
    const ratio = Math.max(-1, Math.min(1, h / BAR_LEN));
    return (Math.asin(ratio) * 180) / Math.PI;
  }

  function renderTray() {
    blockTray.innerHTML = "";
    BLOCKS.forEach(function (val) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "blk-btn";
      btn.textContent = val.toFixed(val < 0.01 ? 3 : 2) + "\"";
      btn.addEventListener("click", function () {
        if (stackHeight() + val > BAR_LEN) {
          statusBar.textContent = "Stack exceeds 5.000 in sine bar capacity.";
          return;
        }
        stack.push(val);
        updateUI();
        draw();
      });
      blockTray.appendChild(btn);
    });
  }

  function loadStage(idx) {
    stageIdx = idx;
    stack = [];
    btnNext.disabled = true;
    const st = STAGES[idx];
    const req = BAR_LEN * Math.sin((st.angle * Math.PI) / 180);
    reqHeight.textContent = req.toFixed(3) + " in";
    statusBar.textContent = "Stage " + (idx + 1) + ": " + st.name + " (" + st.angle.toFixed(1) + " deg).";
    updateUI();
    draw();
  }

  function updateUI() {
    const st = STAGES[stageIdx];
    const h = stackHeight();
    const deg = currentAngleDeg();
    hudStage.textContent = (stageIdx + 1) + " / " + STAGES.length;
    hudTarget.textContent = st.angle.toFixed(2) + " deg";
    hudActual.textContent = deg.toFixed(2) + " deg";
    hudStack.textContent = h.toFixed(3) + " in";
    hudScore.textContent = String(score);
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const baseY = 365;
    const leftX = 160;
    const pxPerIn = 96;

    // Granite surface plate
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(40, baseY, 760, 44);
    ctx.strokeStyle = "#475569";
    ctx.strokeRect(40, baseY, 760, 44);

    // Draw gauge block stack under right roller
    const h = stackHeight();
    const angleRad = Math.asin(Math.max(0, Math.min(1, h / BAR_LEN)));
    const rightX = leftX + Math.cos(angleRad) * (BAR_LEN * pxPerIn);
    const rightY = baseY - h * pxPerIn;

    let yCursor = baseY;
    stack.forEach(function (val, i) {
      const bh = Math.max(4, val * pxPerIn);
      ctx.fillStyle = i % 2 === 0 ? "#cbd5e1" : "#94a3b8";
      ctx.fillRect(rightX - 28, yCursor - bh, 56, bh);
      ctx.strokeStyle = "#0f172a";
      ctx.strokeRect(rightX - 28, yCursor - bh, 56, bh);
      yCursor -= bh;
    });

    // Sine bar beam
    ctx.save();
    ctx.translate(leftX, baseY - 14);
    ctx.rotate(-angleRad);
    ctx.fillStyle = "#334155";
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2;
    ctx.fillRect(-10, -28, BAR_LEN * pxPerIn + 20, 28);
    ctx.strokeRect(-10, -28, BAR_LEN * pxPerIn + 20, 28);
    ctx.restore();

    // Precision rollers
    ctx.fillStyle = "#f59e0b";
    ctx.beginPath(); ctx.arc(leftX, baseY - 14, 14, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(rightX, rightY - 14, 14, 0, Math.PI * 2); ctx.fill();

    // Angle readout arc
    ctx.strokeStyle = "#10b981";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(leftX, baseY - 14, 80, -angleRad, 0);
    ctx.stroke();
    ctx.fillStyle = "#10b981";
    ctx.font = "bold 14px system-ui";
    ctx.fillText(currentAngleDeg().toFixed(2) + " deg", leftX + 90, baseY - 24);
  }

  btnUndo.addEventListener("click", function () { if (stack.length) { stack.pop(); updateUI(); draw(); } });
  btnClear.addEventListener("click", function () { stack = []; updateUI(); draw(); });
  btnCheck.addEventListener("click", function () {
    const st = STAGES[stageIdx];
    const err = Math.abs(currentAngleDeg() - st.angle);
    if (err <= 0.08) {
      score += 120;
      btnNext.disabled = stageIdx >= STAGES.length - 1;
      statusBar.textContent = "Indicator reads zero! Error: " + err.toFixed(3) + " deg.";
    } else {
      statusBar.textContent = "Off by " + err.toFixed(2) + " deg. Adjust gauge block stack.";
    }
    updateUI();
  });
  btnNext.addEventListener("click", function () { if (stageIdx < STAGES.length - 1) loadStage(stageIdx + 1); });
  btnHelp.addEventListener("click", function () { helpModal.classList.remove("hidden"); });
  btnCloseHelp.addEventListener("click", function () { helpModal.classList.add("hidden"); });
  window.addEventListener("keydown", function (e) { if (e.key === "Escape") helpModal.classList.add("hidden"); });
  window.addEventListener("message", function () {});

  renderTray();
  loadStage(0);
})();
