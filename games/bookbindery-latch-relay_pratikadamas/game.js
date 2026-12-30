(() => {
  "use strict";

  const canvas = document.getElementById("relay-canvas");
  const ctx = canvas.getContext("2d");

  const hudShift = document.getElementById("hud-shift");
  const hudScore = document.getElementById("hud-score");
  const hudTimer = document.getElementById("hud-timer");
  const hudRouted = document.getElementById("hud-routed");
  const routeStatus = document.getElementById("route-status");
  const gateButtonsEl = document.getElementById("gate-buttons");

  const btnDispatch = document.getElementById("btn-dispatch");
  const btnHow = document.getElementById("btn-how");
  const btnCloseHow = document.getElementById("btn-close-how");
  const btnPause = document.getElementById("btn-pause");
  const btnRestart = document.getElementById("btn-restart");
  const howModal = document.getElementById("how-modal");

  const LANE_Y = [110, 220, 330];
  const COLORS = ["#38bdf8", "#f59e0b", "#34d399"];
  const LABELS = ["A", "B", "C"];

  const state = {
    shift: 1,
    score: 0,
    timer: 30,
    paused: false,
    gameOver: false,
    gates: [],
    selectedGate: 0,
    routes: [],
    matchedCount: 0,
    lastTime: 0
  };

  function buildShift(shiftNum) {
    state.shift = shiftNum;
    state.timer = Math.max(16, 32 - shiftNum * 1.5);
    state.gameOver = false;
    state.selectedGate = 0;

    const gateCount = Math.min(6, 4 + Math.floor((shiftNum - 1) / 2));
    state.gates = [];
    for (let i = 0; i < gateCount; i += 1) {
      state.gates.push({
        id: i + 1,
        x: 180 + i * (520 / Math.max(1, gateCount - 1)),
        pair: i % 2 === 0 ? [0, 1] : [1, 2],
        swapped: Math.random() < 0.5
      });
    }

    // Ensure not already solved on spawn
    evaluateRoutes();
    if (state.matchedCount === 3 && state.gates.length > 0) {
      state.gates[0].swapped = !state.gates[0].swapped;
      evaluateRoutes();
    }

    renderGateButtons();
    syncHud();
  }

  function evaluateRoutes() {
    state.routes = [];
    state.matchedCount = 0;

    for (let startLane = 0; startLane < 3; startLane += 1) {
      let lane = startLane;
      const points = [{ x: 70, y: LANE_Y[lane] }];

      for (const gate of state.gates) {
        points.push({ x: gate.x - 16, y: LANE_Y[lane] });
        if (gate.swapped) {
          if (lane === gate.pair[0]) lane = gate.pair[1];
          else if (lane === gate.pair[1]) lane = gate.pair[0];
        }
        points.push({ x: gate.x + 16, y: LANE_Y[lane] });
      }

      points.push({ x: 810, y: LANE_Y[lane] });
      const matched = lane === startLane;
      if (matched) state.matchedCount += 1;
      state.routes.push({ startLane, endLane: lane, matched, points });
    }

    btnDispatch.disabled = state.paused || state.gameOver || state.matchedCount < 3;
    if (state.gameOver) {
      routeStatus.textContent = "Shift timer expired! Press Restart.";
    } else if (state.matchedCount === 3) {
      routeStatus.textContent = "All 3 signals aligned! Dispatch Shift now.";
    } else {
      routeStatus.textContent = state.matchedCount + "/3 signals aligned. Flip downstream latches to fix.";
    }
  }

  function syncHud() {
    hudShift.textContent = String(state.shift);
    hudScore.textContent = String(state.score);
    hudTimer.textContent = state.timer.toFixed(1) + "s";
    hudRouted.textContent = state.matchedCount + "/3";
  }

  function renderGateButtons() {
    gateButtonsEl.innerHTML = "";
    state.gates.forEach((gate, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "gate-btn";
      if (idx === state.selectedGate) btn.classList.add("selected");
      if (gate.swapped) btn.classList.add("state-swap");

      const title = document.createElement("span");
      title.className = "gate-title";
      title.textContent = "Gate " + gate.id + " (" + LABELS[gate.pair[0]] + "-" + LABELS[gate.pair[1]] + ")";
      btn.appendChild(title);

      const st = document.createElement("span");
      st.className = "gate-state";
      st.textContent = gate.swapped ? "Hinge: CROSS" : "Hinge: STRAIGHT";
      btn.appendChild(st);

      btn.addEventListener("click", () => toggleGate(idx));
      gateButtonsEl.appendChild(btn);
    });
  }

  function toggleGate(idx) {
    if (state.paused || state.gameOver || idx < 0 || idx >= state.gates.length) return;
    state.selectedGate = idx;
    state.gates[idx].swapped = !state.gates[idx].swapped;
    evaluateRoutes();
    renderGateButtons();
    syncHud();
  }

  function dispatchShift() {
    if (state.paused || state.gameOver || state.matchedCount < 3) return;
    state.score += Math.round(150 * state.shift + state.timer * 10);
    buildShift(state.shift + 1);
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#141210";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw rails
    for (let i = 0; i < 3; i += 1) {
      ctx.strokeStyle = "rgba(168, 162, 158, 0.2)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(70, LANE_Y[i]);
      ctx.lineTo(810, LANE_Y[i]);
      ctx.stroke();

      // Intake chute
      ctx.fillStyle = COLORS[i];
      ctx.fillRect(28, LANE_Y[i] - 18, 42, 36);
      ctx.fillStyle = "#0c0a09";
      ctx.font = "bold 14px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(LABELS[i], 49, LANE_Y[i]);

      // Target bay
      ctx.strokeStyle = COLORS[i];
      ctx.lineWidth = 3;
      ctx.strokeRect(810, LANE_Y[i] - 18, 44, 36);
      ctx.fillStyle = COLORS[i];
      ctx.fillText("Bay " + LABELS[i], 832, LANE_Y[i]);
    }

    // Draw active routes
    for (const route of state.routes) {
      ctx.strokeStyle = route.matched ? COLORS[route.startLane] : "rgba(248, 113, 113, 0.75)";
      ctx.lineWidth = route.matched ? 4 : 3;
      ctx.beginPath();
      route.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();
    }

    // Draw hinged latch gates
    state.gates.forEach((gate, idx) => {
      const y1 = LANE_Y[gate.pair[0]];
      const y2 = LANE_Y[gate.pair[1]];
      ctx.fillStyle = idx === state.selectedGate ? "#f59e0b" : "#44403c";
      ctx.fillRect(gate.x - 16, y1 - 16, 32, (y2 - y1) + 32);

      ctx.strokeStyle = "#fafaf9";
      ctx.lineWidth = 2;
      ctx.strokeRect(gate.x - 16, y1 - 16, 32, (y2 - y1) + 32);

      ctx.fillStyle = "#0c0a09";
      ctx.font = "bold 12px sans-serif";
      ctx.fillText("G" + gate.id, gate.x, (y1 + y2) / 2);
    });
  }

  function loop(ts) {
    if (!state.lastTime) state.lastTime = ts;
    const dt = Math.min(0.05, (ts - state.lastTime) / 1000);
    state.lastTime = ts;

    if (!state.paused && !state.gameOver) {
      state.timer = Math.max(0, state.timer - dt);
      if (state.timer === 0) {
        state.gameOver = true;
        evaluateRoutes();
      }
      syncHud();
    }

    draw();
    requestAnimationFrame(loop);
  }

  window.addEventListener("keydown", (e) => {
    const num = Number(e.key);
    if (num >= 1 && num <= state.gates.length) {
      toggleGate(num - 1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      state.selectedGate = (state.selectedGate + 1) % state.gates.length;
      renderGateButtons();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      state.selectedGate = (state.selectedGate - 1 + state.gates.length) % state.gates.length;
      renderGateButtons();
    } else if (e.key === " ") {
      e.preventDefault();
      toggleGate(state.selectedGate);
    } else if (e.key === "Enter" || e.key === "d" || e.key === "D") {
      dispatchShift();
    }
  });

  btnDispatch.addEventListener("click", dispatchShift);

  btnPause.addEventListener("click", () => {
    state.paused = !state.paused;
    btnPause.textContent = state.paused ? "Resume" : "Pause";
    evaluateRoutes();
  });

  btnRestart.addEventListener("click", () => {
    state.score = 0;
    state.paused = false;
    btnPause.textContent = "Pause";
    buildShift(1);
  });

  btnHow.addEventListener("click", () => {
    howModal.hidden = false;
  });

  btnCloseHow.addEventListener("click", () => {
    howModal.hidden = true;
  });

  howModal.addEventListener("click", (e) => {
    if (e.target === howModal) howModal.hidden = true;
  });

  buildShift(1);
  requestAnimationFrame(loop);
})();

