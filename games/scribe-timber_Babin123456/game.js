(function () {
  "use strict";

  const STAGES = [
    { span: 52, tilt: 6, depth: 36 },
    { span: 64, tilt: -10, depth: 44 },
    { span: 40, tilt: 14, depth: 28 },
    { span: 72, tilt: -16, depth: 52 },
    { span: 58, tilt: 18, depth: 48 },
    { span: 46, tilt: -8, depth: 62 },
    { span: 80, tilt: 12, depth: 58 },
    { span: 34, tilt: -20, depth: 38 },
    { span: 68, tilt: 22, depth: 64 },
    { span: 54, tilt: -18, depth: 46 }
  ];

  const canvas = document.getElementById("logCanvas");
  const ctx = canvas.getContext("2d");
  const hudStage = document.getElementById("hudStage");
  const hudGap = document.getElementById("hudGap");
  const hudScore = document.getElementById("hudScore");
  const statusBar = document.getElementById("statusBar");
  const spanRange = document.getElementById("spanRange");
  const spanVal = document.getElementById("spanVal");
  const tiltRange = document.getElementById("tiltRange");
  const tiltVal = document.getElementById("tiltVal");
  const depthRange = document.getElementById("depthRange");
  const depthVal = document.getElementById("depthVal");
  const btnCheck = document.getElementById("btnCheck");
  const btnNext = document.getElementById("btnNext");
  const btnHelp = document.getElementById("btnHelp");
  const btnCloseHelp = document.getElementById("btnCloseHelp");
  const helpModal = document.getElementById("helpModal");

  let stageIdx = 0;
  let score = 0;

  function calcMaxGap() {
    const t = STAGES[stageIdx];
    const dSpan = Math.abs(Number(spanRange.value) - t.span) * 0.45;
    const dTilt = Math.abs(Number(tiltRange.value) - t.tilt) * 0.9;
    const dDepth = Math.abs(Number(depthRange.value) - t.depth) * 0.5;
    return Math.round(dSpan + dTilt + dDepth);
  }

  function lowerY(x) {
    const t = STAGES[stageIdx];
    const u = (x - 80) / 660;
    return 290 + (u - 0.5) * t.tilt * 2.1 + Math.sin(u * Math.PI * 2) * 14;
  }

  function upperY(x) {
    const u = (x - 80) / 660;
    const tilt = Number(tiltRange.value);
    const span = Number(spanRange.value);
    const depth = Number(depthRange.value);
    const targetSpan = STAGES[stageIdx].span;
    const targetDepth = STAGES[stageIdx].depth;
    const offset = (span - targetSpan) * 0.45 + (depth - targetDepth) * 0.5;
    return 290 + (u - 0.5) * tilt * 2.1 + Math.sin(u * Math.PI * 2) * 14 - Math.max(0, offset);
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Lower sill log
    ctx.fillStyle = "#5c4033";
    ctx.strokeStyle = "#8d6e63";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(80, 390);
    for (let x = 80; x <= 740; x += 20) ctx.lineTo(x, lowerY(x));
    ctx.lineTo(740, 390);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Upper scribed log
    ctx.fillStyle = "#78533d";
    ctx.strokeStyle = "#d97706";
    ctx.beginPath();
    ctx.moveTo(80, 90);
    ctx.lineTo(740, 90);
    for (let x = 740; x >= 80; x -= 20) ctx.lineTo(x, upperY(x) - 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Daylight gap line
    const gap = calcMaxGap();
    ctx.strokeStyle = gap <= 4 ? "#10b981" : "#ef4444";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(80, lowerY(80));
    ctx.lineTo(740, lowerY(740));
    ctx.stroke();

    hudStage.textContent = (stageIdx + 1) + " / " + STAGES.length;
    hudGap.textContent = gap + " mm";
    hudScore.textContent = String(score);
  }

  function updateLabels() {
    spanVal.textContent = spanRange.value + " mm";
    tiltVal.textContent = tiltRange.value + " deg";
    depthVal.textContent = depthRange.value + " mm";
    draw();
  }

  spanRange.addEventListener("input", updateLabels);
  tiltRange.addEventListener("input", updateLabels);
  depthRange.addEventListener("input", updateLabels);

  btnCheck.addEventListener("click", function () {
    const gap = calcMaxGap();
    if (gap <= 4) {
      score += 130;
      btnNext.disabled = stageIdx >= STAGES.length - 1;
      statusBar.textContent = "Tight saddle-notch fit! Maximum gap: " + gap + " mm.";
    } else {
      statusBar.textContent = "Daylight gap is " + gap + " mm (need 4 mm or less). Adjust scribe dials.";
    }
    draw();
  });
  btnNext.addEventListener("click", function () {
    if (stageIdx < STAGES.length - 1) {
      stageIdx++;
      btnNext.disabled = true;
      statusBar.textContent = "New crooked green log loaded. Calibrate the bubble scribe.";
      draw();
    }
  });
  btnHelp.addEventListener("click", function () { helpModal.classList.remove("hidden"); });
  btnCloseHelp.addEventListener("click", function () { helpModal.classList.add("hidden"); });
  window.addEventListener("keydown", function (e) { if (e.key === "Escape") helpModal.classList.add("hidden"); });
  window.addEventListener("message", function () {});

  updateLabels();
})();
