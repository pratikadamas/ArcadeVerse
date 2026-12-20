(function () {
  "use strict";
  const canvas = document.getElementById("trussCanvas");
  const ctx = canvas.getContext("2d");
  const hudStage = document.getElementById("hudStage");
  const hudDefl = document.getElementById("hudDefl");
  const hudLimit = document.getElementById("hudLimit");
  const hudScore = document.getElementById("hudScore");
  const statusBar = document.getElementById("statusBar");
  const chordRange = document.getElementById("chordRange");
  const chordVal = document.getElementById("chordVal");
  const diagRange = document.getElementById("diagRange");
  const diagVal = document.getElementById("diagVal");
  const depthRange = document.getElementById("depthRange");
  const depthVal = document.getElementById("depthVal");
  const btnTest = document.getElementById("btnTest");
  const btnNext = document.getElementById("btnNext");
  const btnHelp = document.getElementById("btnHelp");
  const btnCloseHelp = document.getElementById("btnCloseHelp");
  const helpModal = document.getElementById("helpModal");

  let stage = 1;
  let score = 0;

  function calcDeflection() {
    const load = 220 + stage * 45;
    const chord = Number(chordRange.value);
    const diag = Number(diagRange.value);
    const depth = Number(depthRange.value);
    return (load * 18) / (chord * 0.65 + diag * 0.35) / (depth * 0.85);
  }

  function limitMm() { return Math.max(8, 20 - stage * 0.9); }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const defl = calcDeflection();
    const lim = limitMm();
    const depthPx = Number(depthRange.value) * 36;
    const baseY = 260;

    // Supports
    ctx.fillStyle = "#475569";
    ctx.fillRect(60, baseY, 40, 60);
    ctx.fillRect(720, baseY, 40, 60);

    // Truss nodes
    const bays = 6;
    const span = 640;
    const x0 = 90;
    ctx.strokeStyle = defl <= lim ? "#10b981" : "#ef4444";
    ctx.lineWidth = 4;

    const botY = [];
    const topY = [];
    for (let i = 0; i <= bays; i++) {
      const u = i / bays;
      const sag = Math.sin(u * Math.PI) * Math.min(70, defl * 1.8);
      botY.push(baseY + sag);
      topY.push(baseY - depthPx + sag * 0.9);
    }

    // Bottom & top chords + diagonals
    ctx.beginPath();
    for (let i = 0; i < bays; i++) {
      const x1 = x0 + (i / bays) * span;
      const x2 = x0 + ((i + 1) / bays) * span;
      ctx.moveTo(x1, botY[i]); ctx.lineTo(x2, botY[i + 1]);
      ctx.moveTo(x1, topY[i]); ctx.lineTo(x2, topY[i + 1]);
      ctx.moveTo(x1, botY[i]); ctx.lineTo(x2, topY[i + 1]);
      ctx.moveTo(x1, topY[i]); ctx.lineTo(x2, botY[i + 1]);
    }
    ctx.stroke();

    hudStage.textContent = stage + " / 10";
    hudDefl.textContent = defl.toFixed(1) + " mm";
    hudLimit.textContent = lim.toFixed(1) + " mm";
    hudScore.textContent = String(score);
  }

  function sync() {
    chordVal.textContent = chordRange.value + " cm2";
    diagVal.textContent = diagRange.value + " cm2";
    depthVal.textContent = Number(depthRange.value).toFixed(1) + " m";
    draw();
  }

  chordRange.addEventListener("input", sync);
  diagRange.addEventListener("input", sync);
  depthRange.addEventListener("input", sync);
  btnTest.addEventListener("click", function () {
    const defl = calcDeflection();
    const lim = limitMm();
    if (defl <= lim) {
      score += 120;
      btnNext.disabled = stage >= 10;
      statusBar.textContent = "Pass! Deflection " + defl.toFixed(1) + " mm <= " + lim.toFixed(1) + " mm.";
    } else {
      statusBar.textContent = "Excess sag (" + defl.toFixed(1) + " mm). Increase chord area or truss depth.";
    }
    draw();
  });
  btnNext.addEventListener("click", function () { if (stage < 10) { stage++; btnNext.disabled = true; draw(); } });
  btnHelp.addEventListener("click", function () { helpModal.classList.remove("hidden"); });
  btnCloseHelp.addEventListener("click", function () { helpModal.classList.add("hidden"); });
  window.addEventListener("keydown", function (e) { if (e.key === "Escape") helpModal.classList.add("hidden"); });
  window.addEventListener("message", function () {});
  sync();
})();
