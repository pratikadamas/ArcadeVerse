(() => {
  "use strict";

  const PORTIONS = [
    { id: "rice", name: "Rice Bowl", color: "#f8fafc", path: "M8 22 H40 A16 14 0 0 1 8 22 Z M12 18 Q24 10 36 18 Z" },
    { id: "curry", name: "Curry", color: "#f59e0b", path: "M10 18 Q24 8 38 18 Q40 34 24 36 Q8 34 10 18 Z" },
    { id: "salad", name: "Greens", color: "#34d399", path: "M24 8 C34 8 40 18 36 30 C28 38 16 38 12 28 C8 18 14 8 24 8 Z" },
    { id: "fruit", name: "Fruit Cup", color: "#fb7185", path: "M14 14 H34 L31 38 H17 Z M18 14 A6 6 0 0 1 30 14" },
    { id: "roll", name: "Bread Roll", color: "#d97706", path: "M8 26 C8 14 40 14 40 26 C40 34 8 34 8 26 Z" }
  ];

  const LAYOUTS = [
    [
      { label: "Main", col: "1 / span 3", row: "1 / span 2" },
      { label: "Side A", col: "4 / span 3", row: "1 / span 1" },
      { label: "Side B", col: "4 / span 2", row: "2 / span 1" },
      { label: "Cup", col: "6 / span 1", row: "2 / span 1" }
    ],
    [
      { label: "Entree", col: "1 / span 4", row: "1 / span 1" },
      { label: "Soup", col: "5 / span 2", row: "1 / span 2" },
      { label: "Greens", col: "1 / span 2", row: "2 / span 1" },
      { label: "Roll", col: "3 / span 2", row: "2 / span 1" }
    ],
    [
      { label: "Main", col: "1 / span 3", row: "1 / span 2" },
      { label: "Top", col: "4 / span 3", row: "1 / span 1" },
      { label: "Mid", col: "4 / span 2", row: "2 / span 1" },
      { label: "Corner", col: "6 / span 1", row: "2 / span 1" },
      { label: "Base", col: "1 / span 6", row: "3 / span 1" }
    ]
  ];

  const hudRound = document.getElementById("hud-round");
  const hudScore = document.getElementById("hud-score");
  const hudLives = document.getElementById("hud-lives");
  const hudPhase = document.getElementById("hud-phase");
  const phasePrompt = document.getElementById("phase-prompt");
  const timerReadout = document.getElementById("timer-readout");
  const trayGridEl = document.getElementById("tray-grid");
  const portionListEl = document.getElementById("portion-list");
  const feedbackTextEl = document.getElementById("feedback-text");

  const btnServe = document.getElementById("btn-serve");
  const btnHow = document.getElementById("btn-how");
  const btnCloseHow = document.getElementById("btn-close-how");
  const btnPause = document.getElementById("btn-pause");
  const btnRestart = document.getElementById("btn-restart");
  const howModal = document.getElementById("how-modal");

  const state = {
    round: 1,
    score: 0,
    lives: 3,
    phase: "memorize",
    paused: false,
    layout: LAYOUTS[0],
    target: [],
    placed: [],
    mismatches: [],
    activeSlot: 0,
    memorizeLeft: 3.5,
    lastTime: 0
  };

  function makeFoodSvg(portion) {
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 48 48");
    svg.setAttribute("class", "cell-food-svg");
    svg.setAttribute("aria-hidden", "true");

    const path = document.createElementNS(svgNS, "path");
    path.setAttribute("d", portion.path);
    path.setAttribute("fill", portion.color);
    path.setAttribute("stroke", "#0f172a");
    path.setAttribute("stroke-width", "2");
    svg.appendChild(path);
    return svg;
  }

  function startRound(roundNum) {
    state.round = roundNum;
    state.phase = "memorize";
    state.layout = LAYOUTS[(roundNum - 1) % LAYOUTS.length];
    state.target = state.layout.map(() => PORTIONS[Math.floor(Math.random() * PORTIONS.length)]);
    state.placed = state.layout.map(() => null);
    state.mismatches = [];
    state.activeSlot = 0;
    state.memorizeLeft = Math.max(2.2, 3.8 - roundNum * 0.15);
    feedbackTextEl.textContent = "";
    renderTray();
    renderPantry();
    syncHud();
  }

  function syncHud() {
    hudRound.textContent = String(state.round);
    hudScore.textContent = String(state.score);
    hudLives.textContent = String(state.lives);
    hudPhase.textContent = state.phase === "memorize" ? "Memorize" : state.phase === "rebuild" ? "Rebuild" : "Game Over";

    if (state.phase === "memorize") {
      phasePrompt.textContent = "Memorize the meal portions in each irregular compartment...";
      timerReadout.textContent = state.memorizeLeft.toFixed(1) + "s";
    } else if (state.phase === "rebuild") {
      phasePrompt.textContent = "Rebuild each compartment, then press Serve Tray.";
      timerReadout.textContent = "Ready";
    } else {
      phasePrompt.textContent = "Out of lives! Press Restart to try again.";
      timerReadout.textContent = "Done";
    }

    const allFilled = state.placed.every((item) => item !== null);
    btnServe.disabled = state.phase !== "rebuild" || state.paused || !allFilled;
  }

  function renderTray() {
    trayGridEl.innerHTML = "";
    state.layout.forEach((cell, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tray-cell";
      btn.style.gridColumn = cell.col;
      btn.style.gridRow = cell.row;

      if (state.phase === "rebuild" && idx === state.activeSlot) {
        btn.classList.add("active");
      }
      if (state.mismatches.includes(idx)) {
        btn.classList.add("mismatch");
      }

      const tag = document.createElement("span");
      tag.className = "cell-tag";
      tag.textContent = cell.label;
      btn.appendChild(tag);

      const shown = state.phase === "memorize" ? state.target[idx] : state.placed[idx];
      if (shown) {
        btn.appendChild(makeFoodSvg(shown));
        const name = document.createElement("span");
        name.className = "cell-food-name";
        name.textContent = shown.name;
        btn.appendChild(name);
      } else {
        const empty = document.createElement("span");
        empty.className = "cell-food-name";
        empty.textContent = "Empty";
        btn.appendChild(empty);
      }

      btn.addEventListener("click", () => {
        if (state.phase !== "rebuild" || state.paused) return;
        state.activeSlot = idx;
        renderTray();
      });

      trayGridEl.appendChild(btn);
    });
  }

  function renderPantry() {
    portionListEl.innerHTML = "";
    PORTIONS.forEach((portion, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "portion-btn";
      btn.disabled = state.phase !== "rebuild" || state.paused;
      btn.appendChild(makeFoodSvg(portion));

      const name = document.createElement("span");
      name.className = "cell-food-name";
      name.textContent = portion.name;
      btn.appendChild(name);

      const key = document.createElement("span");
      key.className = "portion-key";
      key.textContent = "Key " + (idx + 1);
      btn.appendChild(key);

      btn.addEventListener("click", () => assignPortion(portion));
      portionListEl.appendChild(btn);
    });
  }

  function assignPortion(portion) {
    if (state.phase !== "rebuild" || state.paused) return;
    state.placed[state.activeSlot] = portion;
    state.mismatches = state.mismatches.filter((i) => i !== state.activeSlot);
    if (state.activeSlot < state.layout.length - 1) {
      state.activeSlot += 1;
    }
    renderTray();
    syncHud();
  }

  function verifyTray() {
    if (state.phase !== "rebuild" || state.paused) return;
    const mismatches = [];
    for (let i = 0; i < state.target.length; i += 1) {
      if (!state.placed[i] || state.placed[i].id !== state.target[i].id) {
        mismatches.push(i);
      }
    }

    if (mismatches.length === 0) {
      state.score += 150 * state.round;
      feedbackTextEl.textContent = "Perfect tray! Advancing...";
      startRound(state.round + 1);
    } else {
      state.lives -= 1;
      state.mismatches = mismatches;
      feedbackTextEl.textContent = mismatches.length + " compartment(s) swapped or wrong!";
      if (state.lives <= 0) {
        state.phase = "gameover";
      }
      renderTray();
      renderPantry();
      syncHud();
    }
  }

  function tick(ts) {
    if (!state.lastTime) state.lastTime = ts;
    const dt = Math.min(0.05, (ts - state.lastTime) / 1000);
    state.lastTime = ts;

    if (!state.paused && state.phase === "memorize") {
      state.memorizeLeft = Math.max(0, state.memorizeLeft - dt);
      if (state.memorizeLeft === 0) {
        state.phase = "rebuild";
        renderTray();
        renderPantry();
      }
      syncHud();
    }

    requestAnimationFrame(tick);
  }

  window.addEventListener("keydown", (e) => {
    const num = Number(e.key);
    if (num >= 1 && num <= PORTIONS.length) {
      assignPortion(PORTIONS[num - 1]);
    } else if (e.key === "ArrowRight") {
      state.activeSlot = (state.activeSlot + 1) % state.layout.length;
      renderTray();
    } else if (e.key === "ArrowLeft") {
      state.activeSlot = (state.activeSlot - 1 + state.layout.length) % state.layout.length;
      renderTray();
    } else if (e.key === "Enter" && !btnServe.disabled) {
      verifyTray();
    }
  });

  btnServe.addEventListener("click", verifyTray);

  btnPause.addEventListener("click", () => {
    state.paused = !state.paused;
    btnPause.textContent = state.paused ? "Resume" : "Pause";
    renderPantry();
    syncHud();
  });

  btnRestart.addEventListener("click", () => {
    state.score = 0;
    state.lives = 3;
    state.paused = false;
    btnPause.textContent = "Pause";
    startRound(1);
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

  startRound(1);
  requestAnimationFrame(tick);
})();
