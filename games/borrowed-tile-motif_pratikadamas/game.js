(() => {
  "use strict";

  const SIZE = 4;
  const TOTAL = SIZE * SIZE;

  const PATTERNS = [
    { color: "#f472b6", path: "M8 8 L40 40 M40 8 L8 40" },
    { color: "#38bdf8", path: "M24 6 L42 24 L24 42 L6 24 Z" },
    { color: "#fbbf24", path: "M10 10 H38 V38 H10 Z M18 18 H30 V30 H18 Z" },
    { color: "#34d399", path: "M24 8 A16 16 0 1 0 24 40 A16 16 0 1 0 24 8" },
    { color: "#a78bfa", path: "M8 24 H40 M24 8 V40 M12 12 L36 36" }
  ];

  const hudRound = document.getElementById("hud-round");
  const hudScore = document.getElementById("hud-score");
  const hudLives = document.getElementById("hud-lives");
  const hudPhase = document.getElementById("hud-phase");
  const phasePrompt = document.getElementById("phase-prompt");
  const timerReadout = document.getElementById("timer-readout");
  const feedbackTextEl = document.getElementById("feedback-text");
  const quiltGridEl = document.getElementById("quilt-grid");

  const btnHow = document.getElementById("btn-how");
  const btnCloseHow = document.getElementById("btn-close-how");
  const btnPause = document.getElementById("btn-pause");
  const btnRestart = document.getElementById("btn-restart");
  const howModal = document.getElementById("how-modal");

  const state = {
    round: 1,
    score: 0,
    lives: 3,
    phase: "study",
    paused: false,
    refIndex: 0,
    changedIndex: -1,
    revealedChangeIndex: -1,
    wrongIndex: -1,
    baseTiles: [],
    nextTiles: [],
    cursorIndex: 0,
    studyLeft: 3.5,
    lastTime: 0
  };

  function makeTileSvg(patternIdx) {
    const pat = PATTERNS[patternIdx];
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 48 48");
    svg.setAttribute("class", "tile-svg");
    svg.setAttribute("aria-hidden", "true");

    const path = document.createElementNS(svgNS, "path");
    path.setAttribute("d", pat.path);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", pat.color);
    path.setAttribute("stroke-width", "3.2");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    svg.appendChild(path);
    return svg;
  }

  function startRound(roundNum) {
    state.round = roundNum;
    state.phase = "study";
    state.revealedChangeIndex = -1;
    state.wrongIndex = -1;
    state.studyLeft = Math.max(2.0, 3.6 - roundNum * 0.15);
    feedbackTextEl.textContent = "";

    state.baseTiles = [];
    for (let i = 0; i < TOTAL; i += 1) {
      state.baseTiles.push(Math.floor(Math.random() * PATTERNS.length));
    }

    state.refIndex = Math.floor(Math.random() * TOTAL);
    do {
      state.changedIndex = Math.floor(Math.random() * TOTAL);
    } while (state.changedIndex === state.refIndex);

    state.nextTiles = state.baseTiles.slice();
    state.nextTiles[state.changedIndex] = (state.baseTiles[state.changedIndex] + 1) % PATTERNS.length;

    renderGrid();
    syncHud();
  }

  function syncHud() {
    hudRound.textContent = String(state.round);
    hudScore.textContent = String(state.score);
    hudLives.textContent = String(state.lives);
    hudPhase.textContent = state.phase === "study" ? "Study" : state.phase === "spot" ? "Spot" : "Game Over";

    if (state.phase === "study") {
      phasePrompt.textContent = "Study the quilt motif and its retained REF tile...";
      timerReadout.textContent = state.studyLeft.toFixed(1) + "s";
    } else if (state.phase === "spot") {
      phasePrompt.textContent = "Click the single tile that changed!";
      timerReadout.textContent = "Find Change";
    } else {
      phasePrompt.textContent = "Out of lives! Press Restart to try again.";
      timerReadout.textContent = "Done";
    }
  }

  function renderGrid() {
    quiltGridEl.innerHTML = "";
    const tiles = state.phase === "study" ? state.baseTiles : state.nextTiles;

    for (let i = 0; i < TOTAL; i += 1) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "quilt-tile";

      if (i === state.refIndex) btn.classList.add("ref-tile");
      if (state.phase === "spot" && i === state.cursorIndex) btn.classList.add("cursor");
      if (i === state.revealedChangeIndex) btn.classList.add("changed-marker");
      if (i === state.wrongIndex) btn.classList.add("wrong-tile");

      if (i === state.refIndex) {
        const badge = document.createElement("span");
        badge.className = "ref-badge";
        badge.textContent = "REF";
        btn.appendChild(badge);
      }

      btn.appendChild(makeTileSvg(tiles[i]));
      btn.addEventListener("click", () => handlePick(i));
      quiltGridEl.appendChild(btn);
    }
  }

  function handlePick(index) {
    if (state.phase !== "spot" || state.paused) return;
    state.cursorIndex = index;

    if (index === state.changedIndex) {
      state.score += 100 * state.round;
      state.revealedChangeIndex = index;
      state.wrongIndex = -1;
      feedbackTextEl.textContent = "Spotted! Advancing...";
      renderGrid();
      startRound(state.round + 1);
    } else {
      state.lives -= 1;
      state.wrongIndex = index;
      feedbackTextEl.textContent = index === state.refIndex ? "REF tile never changes!" : "Not that tile!";
      if (state.lives <= 0) {
        state.phase = "gameover";
        state.revealedChangeIndex = state.changedIndex;
      }
      renderGrid();
      syncHud();
    }
  }

  function tick(ts) {
    if (!state.lastTime) state.lastTime = ts;
    const dt = Math.min(0.05, (ts - state.lastTime) / 1000);
    state.lastTime = ts;

    if (!state.paused && state.phase === "study") {
      state.studyLeft = Math.max(0, state.studyLeft - dt);
      if (state.studyLeft === 0) {
        state.phase = "spot";
        renderGrid();
      }
      syncHud();
    }

    requestAnimationFrame(tick);
  }

  window.addEventListener("keydown", (e) => {
    if (state.phase !== "spot" || state.paused) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      state.cursorIndex = (state.cursorIndex + 1) % TOTAL;
      renderGrid();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      state.cursorIndex = (state.cursorIndex - 1 + TOTAL) % TOTAL;
      renderGrid();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      state.cursorIndex = (state.cursorIndex + SIZE) % TOTAL;
      renderGrid();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      state.cursorIndex = (state.cursorIndex - SIZE + TOTAL) % TOTAL;
      renderGrid();
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handlePick(state.cursorIndex);
    }
  });

  btnPause.addEventListener("click", () => {
    state.paused = !state.paused;
    btnPause.textContent = state.paused ? "Resume" : "Pause";
  });

  btnRestart.addEventListener("click", () => {
    state.score = 0;
    state.lives = 3;
    state.paused = false;
    state.revealedChangeIndex = -1;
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

