(function () {
  "use strict";

  const STAGES = [
    { name: "Twin-Cam 1600", idle: 52, air: 180, spark: 30, targetHP: 118 },
    { name: "Inline-4 1800", idle: 56, air: 170, spark: 32, targetHP: 132 },
    { name: "Rally 2000", idle: 62, air: 165, spark: 34, targetHP: 148 },
    { name: "Boxer 1600", idle: 48, air: 195, spark: 28, targetHP: 105 },
    { name: "GT Six 2400", idle: 60, air: 175, spark: 31, targetHP: 162 },
    { name: "Hillclimb 2200", idle: 66, air: 155, spark: 35, targetHP: 174 },
    { name: "Formula 1500", idle: 58, air: 185, spark: 33, targetHP: 140 },
    { name: "Touring 2500", idle: 64, air: 160, spark: 29, targetHP: 180 },
    { name: "Crossflow 1700", idle: 54, air: 190, spark: 31, targetHP: 126 },
    { name: "Endurance 3000", idle: 70, air: 150, spark: 32, targetHP: 198 }
  ];

  const canvas = document.getElementById("dynoCanvas");
  const ctx = canvas.getContext("2d");
  const hudStage = document.getElementById("hudStage");
  const hudHP = document.getElementById("hudHP");
  const hudAFR = document.getElementById("hudAFR");
  const hudScore = document.getElementById("hudScore");
  const statusBar = document.getElementById("statusBar");
  const targetHP = document.getElementById("targetHP");
  const idleRange = document.getElementById("idleRange");
  const idleVal = document.getElementById("idleVal");
  const airRange = document.getElementById("airRange");
  const airVal = document.getElementById("airVal");
  const sparkRange = document.getElementById("sparkRange");
  const sparkVal = document.getElementById("sparkVal");
  const btnPull = document.getElementById("btnPull");
  const btnNext = document.getElementById("btnNext");
  const btnHelp = document.getElementById("btnHelp");
  const btnCloseHelp = document.getElementById("btnCloseHelp");
  const helpModal = document.getElementById("helpModal");

  let stageIdx = 0;
  let score = 0;

  function calcMetrics() {
    const st = STAGES[stageIdx];
    const idle = Number(idleRange.value);
    const air = Number(airRange.value);
    const spark = Number(sparkRange.value);
    const afr = 12.9 + (air - st.air) * 0.03 - (idle - st.idle) * 0.04;
    const effIdle = Math.max(0.5, 1 - Math.abs(idle - st.idle) / 45);
    const effAir = Math.max(0.5, 1 - Math.abs(air - st.air) / 110);
    const effSpark = Math.max(0.5, 1 - Math.abs(spark - st.spark) / 28);
    const peakHP = Math.round(st.targetHP * 1.06 * effIdle * effAir * effSpark);
    const knock = spark > st.spark + 5;
    return { peakHP: peakHP, afr: afr, knock: knock };
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const st = STAGES[stageIdx];
    const m = calcMetrics();

    // Grid
    ctx.strokeStyle = "rgba(156,163,175,0.14)";
    ctx.lineWidth = 1;
    for (let x = 60; x <= 780; x += 80) {
      ctx.beginPath(); ctx.moveTo(x, 30); ctx.lineTo(x, 370); ctx.stroke();
    }
    for (let y = 30; y <= 370; y += 68) {
      ctx.beginPath(); ctx.moveTo(60, y); ctx.lineTo(780, y); ctx.stroke();
    }

    // HP curve
    ctx.strokeStyle = m.knock ? "#ef4444" : "#38bdf8";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const rpmNorm = i / 40;
      const x = 60 + rpmNorm * 720;
      const shape = Math.sin(rpmNorm * Math.PI * 0.85) * (0.4 + 0.6 * rpmNorm);
      const y = 370 - (shape * (m.peakHP / 220)) * 320;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Target line
    const ty = 370 - (st.targetHP / 220) * 320;
    ctx.strokeStyle = "#10b981";
    ctx.setLineDash([6, 4]);
    ctx.beginPath(); ctx.moveTo(60, ty); ctx.lineTo(780, ty); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#10b981";
    ctx.font = "12px system-ui";
    ctx.fillText("TARGET " + st.targetHP + " HP", 68, ty - 6);

    hudStage.textContent = (stageIdx + 1) + " / " + STAGES.length;
    hudHP.textContent = m.peakHP + " hp";
    hudAFR.textContent = m.afr.toFixed(1);
    hudScore.textContent = String(score);
    targetHP.textContent = st.targetHP + " hp";
  }

  function syncLabels() {
    idleVal.textContent = idleRange.value;
    airVal.textContent = airRange.value;
    sparkVal.textContent = sparkRange.value + " deg";
    draw();
  }

  idleRange.addEventListener("input", syncLabels);
  airRange.addEventListener("input", syncLabels);
  sparkRange.addEventListener("input", syncLabels);

  btnPull.addEventListener("click", function () {
    const st = STAGES[stageIdx];
    const m = calcMetrics();
    if (m.knock) {
      statusBar.textContent = "Detonation knock detected! Retard spark advance.";
      return;
    }
    if (m.peakHP >= st.targetHP && m.afr >= 12.2 && m.afr <= 13.6) {
      score += 140;
      btnNext.disabled = stageIdx >= STAGES.length - 1;
      statusBar.textContent = "Clean pull! " + m.peakHP + " hp at " + m.afr.toFixed(1) + " AFR.";
    } else {
      statusBar.textContent = "Got " + m.peakHP + " hp (AFR " + m.afr.toFixed(1) + "). Tune closer to target.";
    }
    draw();
  });

  btnNext.addEventListener("click", function () {
    if (stageIdx < STAGES.length - 1) {
      stageIdx++;
      btnNext.disabled = true;
      statusBar.textContent = "Loaded " + STAGES[stageIdx].name + " on the dyno.";
      draw();
    }
  });
  btnHelp.addEventListener("click", function () { helpModal.classList.remove("hidden"); });
  btnCloseHelp.addEventListener("click", function () { helpModal.classList.add("hidden"); });
  window.addEventListener("keydown", function (e) { if (e.key === "Escape") helpModal.classList.add("hidden"); });
  window.addEventListener("message", function () {});

  syncLabels();
})();
