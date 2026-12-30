(() => {
  "use strict";

  const COLS = 4;
  const ROWS = 4;
  const GLYPHS = [
    "M12 36 L24 10 L36 36 Z",
    "M12 14 L36 34 M36 14 L12 34",
    "M24 10 A14 14 0 1 0 24 38 A14 14 0 1 0 24 10",
    "M10 24 H38 M24 10 V38",
    "M10 30 Q18 12 24 24 T38 18"
  ];

  const hudRound = document.getElementById("hud-round");
  const hudScore = document.getElementById("hud-score");
  const hudLives = document.getElementById("hud-lives");
  const hudPhase = document.getElementById("hud-phase");
  const phasePrompt = document.getElementById("phase-prompt");
  const timerReadout = document.getElementById("timer-readout");
  const stepReadout = document.getElementById("step-readout");
  const chalkGridEl = document.getElementById("chalk-grid");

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
    sequence: [],
    sketchedCount: 0,
    cursorRow: 0,
    cursorCol: 0,
    wrongCell: -1,
    memorizeLeft: 3.5,
    lastTime: 0
  };

  function makeChalkSvg(pathData) {
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 48 48");
    svg.setAttribute("class", "chalk-svg");
    svg.setAttribute("aria-hidden", "true");

    const path = document.createElementNS(svgNS, "path");
    path.setAttribute("d", pathData);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "#f8fafc");
    path.setAttribute("stroke-width", "3.2");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    svg.appendChild(path);
    return svg;
  }

  function startRound(roundNum) {
    const seqLen = Math.min(7, 3 + Math.floor((roundNum - 1) / 1));
    state.round = roundNum;
    state.phase = "memorize";
    state.sketchedCount = 0;
    state.wrongCell = -1;
    state.memorizeLeft = Math.max(2.2, 3.8 - roundNum * 0.15);

    const used = new Set();
    const firstRow = Math.floor(Math.random() * ROWS);
    const firstIdx = firstRow * COLS + 0;
    used.add(firstIdx);

    state.sequence = [
      {
        origRow: firstRow,
        origCol: 0,
        mirroredRow: firstRow,
        mirroredCol: COLS - 1,
        glyph: GLYPHS[0]
      }
    ];

    while (state.sequence.length < seqLen) {
      const r = Math.floor(Math.random() * ROWS);
      const c = Math.floor(Math.random() * COLS);
      const idx = r * COLS + c;
      if (used.has(idx)) continue;
      used.add(idx);
      state.sequence.push({
        origRow: r,
        origCol: c,
        mirroredRow: r,
        mirroredCol: (COLS - 1) - c,
        glyph: GLYPHS[state.sequence.length % GLYPHS.length]
      });
    }

    renderGrid();
    syncHud();
  }

  function syncHud() {
    hudRound.textContent = String(state.round);
    hudScore.textContent = String(state.score);
    hudLives.textContent = String(state.lives);
    hudPhase.textContent = state.phase === "memorize" ? "Memorize" : state.phase === "sketch" ? "Mirror" : "Game Over";
    stepReadout.textContent = "Step " + state.sketchedCount + " / " + state.sequence.length;

    if (state.phase === "memorize") {
      phasePrompt.textContent = "Study the chalk marks before the board mirrors...";
      timerReadout.textContent = state.memorizeLeft.toFixed(1) + "s";
    } else if (state.phase === "sketch") {
      phasePrompt.textContent = "Board mirrored! Sketch mark #" + (state.sketchedCount + 1);
      timerReadout.textContent = "Mirrored";
    } else {
      phasePrompt.textContent = "Out of lives! Press Restart to try again.";
      timerReadout.textContent = "Done";
    }
  }

  function renderGrid() {
    chalkGridEl.innerHTML = "";
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const idx = r * COLS + c;
        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = "chalk-cell";

        if (state.phase === "sketch" && r === state.cursorRow && c === state.cursorCol) {
          cell.classList.add("cursor");
        }
        if (idx === state.wrongCell) {
          cell.classList.add("wrong");
        }

        if (state.phase === "memorize") {
          const seqIdx = state.sequence.findIndex((item) => item.origRow === r && item.origCol === c);
          if (seqIdx !== -1) {
            const badge = document.createElement("span");
            badge.className = "order-badge";
            badge.textContent = "#" + (seqIdx + 1);
            cell.appendChild(badge);
            cell.appendChild(makeChalkSvg(state.sequence[seqIdx].glyph));
          }
        } else {
          const seqIdx = state.sequence.findIndex((item) => item.mirroredRow === r && item.mirroredCol === c);
          if (seqIdx !== -1 && seqIdx < state.sketchedCount) {
            cell.classList.add("sketched");
            const badge = document.createElement("span");
            badge.className = "order-badge";
            badge.textContent = "#" + (seqIdx + 1);
            cell.appendChild(badge);
            cell.appendChild(makeChalkSvg(state.sequence[seqIdx].glyph));
          }
        }

        cell.addEventListener("click", () => handleCellPick(r, c));
        chalkGridEl.appendChild(cell);
      }
    }
  }

  function handleCellPick(r, c) {
    if (state.phase !== "sketch" || state.paused) return;
    state.cursorRow = r;
    state.cursorCol = c;
    const expected = state.sequence[state.sketchedCount];

    if (expected.mirroredRow === r && expected.mirroredCol === c) {
      state.sketchedCount += 1;
      state.wrongCell = -1;
      state.score += 60 * state.round;
      if (state.sketchedCount >= state.sequence.length) {
        state.score += 150;
        startRound(state.round + 1);
        return;
      }
    } else {
      state.lives -= 1;
      state.wrongCell = r * COLS + c;
      if (state.lives <= 0) {
        state.phase = "gameover";
      }
    }

    renderGrid();
    syncHud();
  }

  function tick(ts) {
    if (!state.lastTime) state.lastTime = ts;
    const dt = Math.min(0.05, (ts - state.lastTime) / 1000);
    state.lastTime = ts;

    if (!state.paused && state.phase === "memorize") {
      state.memorizeLeft = Math.max(0, state.memorizeLeft - dt);
      if (state.memorizeLeft === 0) {
        state.phase = "sketch";
        renderGrid();
      }
      syncHud();
    }

    requestAnimationFrame(tick);
  }

  window.addEventListener("keydown", (e) => {
    if (state.phase !== "sketch" || state.paused) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      state.cursorCol = (state.cursorCol + 1) % COLS;
      renderGrid();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      state.cursorCol = (state.cursorCol - 1 + COLS) % COLS;
      renderGrid();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      state.cursorRow = (state.cursorRow + 1) % ROWS;
      renderGrid();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      state.cursorRow = (state.cursorRow - 1 + ROWS) % ROWS;
      renderGrid();
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleCellPick(state.cursorRow, state.cursorCol);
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
