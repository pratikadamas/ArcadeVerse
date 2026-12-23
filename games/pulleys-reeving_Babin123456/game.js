(function () {
  "use strict";

  const STAGES = [
    { name: "Gun Tackle", targetMA: 2, loadKg: 120, upper: 1, lower: 1, anchor: "lower" },
    { name: "Luff Tackle", targetMA: 3, loadKg: 180, upper: 2, lower: 1, anchor: "upper" },
    { name: "Double Tackle", targetMA: 4, loadKg: 240, upper: 2, lower: 2, anchor: "lower" },
    { name: "Gyn Tackle", targetMA: 5, loadKg: 320, upper: 3, lower: 2, anchor: "upper" },
    { name: "Three-Fold Purchase", targetMA: 6, loadKg: 420, upper: 3, lower: 3, anchor: "lower" },
    { name: "Heavy Four-Three", targetMA: 7, loadKg: 540, upper: 4, lower: 3, anchor: "upper" },
    { name: "Four-Fold Purchase", targetMA: 8, loadKg: 640, upper: 4, lower: 4, anchor: "lower" },
    { name: "Dockside Derrick", targetMA: 5, loadKg: 480, upper: 3, lower: 2, anchor: "lower" },
    { name: "Mainmast Stay", targetMA: 6, loadKg: 520, upper: 4, lower: 3, anchor: "upper" },
    { name: "Drydock Caisson", targetMA: 8, loadKg: 800, upper: 4, lower: 4, anchor: "upper" }
  ];

  const canvas = document.getElementById("rigCanvas");
  const ctx = canvas.getContext("2d");

  const hudStage = document.getElementById("hudStage");
  const hudMA = document.getElementById("hudMA");
  const hudTarget = document.getElementById("hudTarget");
  const hudTwists = document.getElementById("hudTwists");
  const hudScore = document.getElementById("hudScore");
  const statusBar = document.getElementById("statusBar");
  const stageDesc = document.getElementById("stageDesc");
  const meterEff = document.getElementById("meterEff");
  const barEff = document.getElementById("barEff");
  const meterLoad = document.getElementById("meterLoad");
  const meterEffort = document.getElementById("meterEffort");
  const pathList = document.getElementById("pathList");
  const chkVectors = document.getElementById("chkVectors");
  const btnUndo = document.getElementById("btnUndo");
  const btnClear = document.getElementById("btnClear");
  const btnTest = document.getElementById("btnTest");
  const btnNext = document.getElementById("btnNext");
  const btnHelp = document.getElementById("btnHelp");
  const btnCloseHelp = document.getElementById("btnCloseHelp");
  const helpModal = document.getElementById("helpModal");

  let stageIdx = 0;
  let score = 0;
  let sheaves = [];
  let path = [];
  let hoistOffset = 0;
  let hoistAnim = 0;
  let stageCleared = false;
  let resizeTimer = null;

  function buildStage(index) {
    const st = STAGES[index];
    sheaves = [];
    path = [];
    hoistOffset = 0;
    stageCleared = false;
    btnNext.disabled = true;

    const upperY = 120;
    const lowerY = 330;
    const centerX = 420;
    const spacing = 86;

    const uStart = centerX - ((st.upper - 1) * spacing) / 2;
    for (let i = 0; i < st.upper; i++) {
      sheaves.push({ id: "U" + (i + 1), block: "upper", x: uStart + i * spacing, y: upperY, r: 24 });
    }
    const lStart = centerX - ((st.lower - 1) * spacing) / 2;
    for (let i = 0; i < st.lower; i++) {
      sheaves.push({ id: "L" + (i + 1), block: "lower", x: lStart + i * spacing, y: lowerY, r: 24 });
    }

    const anchorX = st.anchor === "upper" ? uStart - 46 : lStart - 46;
    const anchorY = st.anchor === "upper" ? upperY : lowerY;
    path.push({ id: "ANCHOR", block: st.anchor, x: anchorX, y: anchorY, isAnchor: true });

    updateUI();
    setStatus("Stage " + (index + 1) + ": " + st.name + ". Click sheaves alternately to reach " + st.targetMA + ":1 MA.");
    draw();
  }

  function segmentsIntersect(a, b, c, d) {
    function ccw(p1, p2, p3) {
      return (p3.y - p1.y) * (p2.x - p1.x) > (p2.y - p1.y) * (p3.x - p1.x);
    }
    return ccw(a, c, d) !== ccw(b, c, d) && ccw(a, b, c) !== ccw(a, b, d);
  }

  function computeMetrics() {
    let twists = 0;
    let supportingFalls = 0;
    const segs = [];
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i];
      const b = path[i + 1];
      segs.push([a, b]);
      if (a.block !== b.block) supportingFalls++;
    }
    for (let i = 0; i < segs.length; i++) {
      for (let j = i + 2; j < segs.length; j++) {
        if (segmentsIntersect(segs[i][0], segs[i][1], segs[j][0], segs[j][1])) {
          twists++;
        }
      }
    }
    const efficiency = Math.max(40, 100 - twists * 18);
    const ma = supportingFalls;
    return { ma, twists, efficiency };
  }

  function updateUI() {
    const st = STAGES[stageIdx];
    const m = computeMetrics();
    hudStage.textContent = (stageIdx + 1) + " / " + STAGES.length;
    hudMA.textContent = m.ma + " : 1";
    hudTarget.textContent = st.targetMA + " : 1";
    hudTwists.textContent = String(m.twists);
    hudScore.textContent = String(score);
    stageDesc.textContent = st.name + " (Anchor on " + st.anchor + " block)";
    meterEff.textContent = m.efficiency + "%";
    barEff.style.width = m.efficiency + "%";
    barEff.style.background = m.twists > 0 ? "#ef4444" : "#10b981";
    meterLoad.textContent = st.loadKg + " kg";
    if (m.ma > 0) {
      const eff = st.loadKg / (m.ma * (m.efficiency / 100));
      meterEffort.textContent = eff.toFixed(1) + " kg";
    } else {
      meterEffort.textContent = "--";
    }
    pathList.innerHTML = "";
    path.forEach(function (node) {
      const li = document.createElement("li");
      li.textContent = node.isAnchor ? "Anchor (" + node.block + ")" : node.id + " (" + node.block + ")";
      pathList.appendChild(li);
    });
  }

  function setStatus(msg) {
    statusBar.textContent = msg;
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Background grid
    ctx.strokeStyle = "rgba(148,163,184,0.08)";
    ctx.lineWidth = 1;
    for (let x = 0; x < canvas.width; x += 40) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
    }
    for (let y = 0; y < canvas.height; y += 40) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
    }

    // Overhead beam
    ctx.fillStyle = "#334155";
    ctx.fillRect(140, 24, 560, 26);
    ctx.strokeStyle = "#64748b";
    ctx.strokeRect(140, 24, 560, 26);

    // Upper and lower block housings
    const upperNodes = sheaves.filter(function (s) { return s.block === "upper"; });
    const lowerNodes = sheaves.filter(function (s) { return s.block === "lower"; });
    if (upperNodes.length) {
      const minX = upperNodes[0].x - 38;
      const maxX = upperNodes[upperNodes.length - 1].x + 38;
      ctx.fillStyle = "#1e293b";
      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 2;
      ctx.fillRect(minX, 82, maxX - minX, 76);
      ctx.strokeRect(minX, 82, maxX - minX, 76);
      // Hanger
      ctx.beginPath(); ctx.moveTo(420, 50); ctx.lineTo(420, 82); ctx.stroke();
    }
    if (lowerNodes.length) {
      const minX = lowerNodes[0].x - 38;
      const maxX = lowerNodes[lowerNodes.length - 1].x + 38;
      const ly = 292 - hoistOffset;
      ctx.fillStyle = "#1e293b";
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 2;
      ctx.fillRect(minX, ly, maxX - minX, 76);
      ctx.strokeRect(minX, ly, maxX - minX, 76);
      // Load crate
      ctx.fillStyle = "#78350f";
      ctx.fillRect(370, ly + 96, 100, 62);
      ctx.strokeStyle = "#f59e0b";
      ctx.strokeRect(370, ly + 96, 100, 62);
      ctx.beginPath(); ctx.moveTo(420, ly + 76); ctx.lineTo(420, ly + 96); ctx.stroke();
      ctx.fillStyle = "#fef3c7";
      ctx.font = "bold 14px system-ui";
      ctx.textAlign = "center";
      ctx.fillText(STAGES[stageIdx].loadKg + " kg", 420, ly + 132);
    }

    // Rope segments
    ctx.strokeStyle = "#eab308";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i];
      const b = path[i + 1];
      const ay = a.block === "lower" ? a.y - hoistOffset : a.y;
      const by = b.block === "lower" ? b.y - hoistOffset : b.y;
      ctx.beginPath();
      ctx.moveTo(a.x, ay);
      ctx.lineTo(b.x, by);
      ctx.stroke();
    }

    // Haul line arrow
    if (path.length > 1) {
      const last = path[path.length - 1];
      const ly = last.block === "lower" ? last.y - hoistOffset : last.y;
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(last.x, ly);
      ctx.lineTo(740, ly + 40);
      ctx.stroke();
      ctx.setLineDash([]);
      if (chkVectors.checked) {
        ctx.fillStyle = "#38bdf8";
        ctx.font = "bold 12px system-ui";
        ctx.textAlign = "left";
        ctx.fillText("HAUL", 746, ly + 44);
      }
    }

    // Sheaves
    sheaves.forEach(function (s) {
      const sy = s.block === "lower" ? s.y - hoistOffset : s.y;
      const used = path.some(function (p) { return p.id === s.id; });
      ctx.beginPath();
      ctx.arc(s.x, sy, s.r, 0, Math.PI * 2);
      ctx.fillStyle = used ? "#334155" : "#0f172a";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = used ? "#10b981" : "#94a3b8";
      ctx.stroke();
      ctx.fillStyle = "#f8fafc";
      ctx.font = "bold 12px system-ui";
      ctx.textAlign = "center";
      ctx.fillText(s.id, s.x, sy + 4);
    });

    // Anchor pin
    const anc = path[0];
    const ay = anc.block === "lower" ? anc.y - hoistOffset : anc.y;
    ctx.beginPath();
    ctx.arc(anc.x, ay, 8, 0, Math.PI * 2);
    ctx.fillStyle = "#f59e0b";
    ctx.fill();
    ctx.fillStyle = "#f8fafc";
    ctx.font = "11px system-ui";
    ctx.fillText("ANCHOR", anc.x, ay - 14);
  }

  function handleCanvasClick(evt) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const mx = (evt.clientX - rect.left) * scaleX;
    const my = (evt.clientY - rect.top) * scaleY;

    const hit = sheaves.find(function (s) {
      const sy = s.block === "lower" ? s.y - hoistOffset : s.y;
      return Math.hypot(mx - s.x, my - sy) <= s.r + 6;
    });
    if (!hit) return;

    const last = path[path.length - 1];
    if (hit.block === last.block) {
      setStatus("Alternate between upper and lower blocks for valid mechanical advantage.");
      return;
    }
    if (path.some(function (p) { return p.id === hit.id; })) {
      setStatus("Sheave " + hit.id + " is already reeved. Choose an unused sheave.");
      return;
    }
    path.push(hit);
    updateUI();
    setStatus("Threaded " + hit.id + ". Continue alternating or run Hoist Test.");
    draw();
  }

  function runHoistTest() {
    const st = STAGES[stageIdx];
    const m = computeMetrics();
    if (m.ma < st.targetMA) {
      setStatus("Insufficient MA (" + m.ma + ":1). Target is " + st.targetMA + ":1.");
      return;
    }
    if (m.twists > 0) {
      setStatus("Detected " + m.twists + " crossed lead(s). Clear or undo to eliminate twists.");
      return;
    }
    stageCleared = true;
    score += 100 + m.efficiency;
    btnNext.disabled = stageIdx >= STAGES.length - 1;
    setStatus("Clean hoist! Achieved " + m.ma + ":1 MA with zero twists.");
    if (hoistAnim) cancelAnimationFrame(hoistAnim);
    let frame = 0;
    function step() {
      frame++;
      hoistOffset = Math.min(48, frame * 2);
      draw();
      if (hoistOffset < 48) hoistAnim = requestAnimationFrame(step);
    }
    hoistAnim = requestAnimationFrame(step);
    updateUI();
  }

  canvas.addEventListener("click", handleCanvasClick);
  btnUndo.addEventListener("click", function () {
    if (path.length > 1) { path.pop(); updateUI(); draw(); }
  });
  btnClear.addEventListener("click", function () { buildStage(stageIdx); });
  btnTest.addEventListener("click", runHoistTest);
  btnNext.addEventListener("click", function () {
    if (stageCleared && stageIdx < STAGES.length - 1) { stageIdx++; buildStage(stageIdx); }
  });
  chkVectors.addEventListener("change", draw);
  btnHelp.addEventListener("click", function () { helpModal.classList.remove("hidden"); });
  btnCloseHelp.addEventListener("click", function () { helpModal.classList.add("hidden"); });

  window.addEventListener("keydown", function (e) {
    if (e.key === "Escape") helpModal.classList.add("hidden");
    else if (e.key.toLowerCase() === "z" && path.length > 1) { path.pop(); updateUI(); draw(); }
    else if (e.key.toLowerCase() === "r") buildStage(stageIdx);
    else if (e.key === "Enter" && helpModal.classList.contains("hidden")) runHoistTest();
  });

  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(draw, 120);
  });

  window.addEventListener("message", function (e) {
    if (e.data && e.data.type === "ARCADEVERSE_TEARDOWN") {
      if (hoistAnim) cancelAnimationFrame(hoistAnim);
      clearTimeout(resizeTimer);
    }
  });

  buildStage(0);
})();

/* Debounced Resize & AV_RESIZE Protocol Handler (#4446) */
(function () {
  "use strict";
  let avResizeRaf = 0;
  let avResizeTimer = null;
  function handleAvResize() {
    clearTimeout(avResizeTimer);
    avResizeTimer = setTimeout(function () {
      if (avResizeRaf) cancelAnimationFrame(avResizeRaf);
      avResizeRaf = requestAnimationFrame(function () {
        const canvas = document.querySelector("canvas");
        if (canvas && canvas.parentElement) {
          canvas.style.maxWidth = "100%";
          canvas.style.height = "auto";
        }
      });
    }, 120);
  }
  window.addEventListener("resize", handleAvResize, { passive: true });
  window.addEventListener("message", function (event) {
    if (!event || !event.data) return;
    if (event.data.type === "AV_RESIZE") {
      handleAvResize();
    } else if (event.data.type === "ARCADEVERSE_TEARDOWN") {
      clearTimeout(avResizeTimer);
      if (avResizeRaf) cancelAnimationFrame(avResizeRaf);
    }
  });
})();
