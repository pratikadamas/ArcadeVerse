(() => {
  "use strict";

  const SIZE = 3;
  const hudRound = document.getElementById("hud-round");
  const hudScore = document.getElementById("hud-score");
  const hudLives = document.getElementById("hud-lives");
  const hudRotation = document.getElementById("hud-rotation");
  const phasePrompt = document.getElementById("phase-prompt");
  const timerReadout = document.getElementById("timer-readout");
  const stepReadout = document.getElementById("step-readout");
  const feedbackTextEl = document.getElementById("feedback-text");
  const lampGridEl = document.getElementById("lamp-grid");

  const doorTop = document.getElementById("door-top");
  const doorRight = document.getElementById("door-right");
  const doorBottom = document.getElementById("door-bottom");
  const doorLeft = document.getElementById("door-left");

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
    rotationSteps: 0,
    sequence: [],
    recalledCount: 0,
    cursorRow: 0,
    cursorCol: 0,
    wrongCell: -1,
    studyLeft: 3.5,
    lastTime: 0
  };

  function rotateCW(r, c, steps) {
    let nr = r;
    let nc = c;
    for (let s = 0; s < steps; s += 1) {
      const prevR = nr;
      nr = nc;
      nc = (SIZE - 1) - prevR;
    }
    return { row: nr, col: nc };
  }

  function makeLampSvg() {
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("class", "lamp-svg");
    svg.setAttribute("aria-hidden", "true");

    const path = document.createElementNS(svgNS, "path");
    path.setAttribute("d", "M9 18 H15 M10 21 H14 M12 3 A6 6 0 0 0 8 13.5 C8.5 14 9 15 9 16 H15 C15 15 15.5 14 16 13.5 A6 6 0 0 0 12 3 Z");
    path.setAttribute("fill", "currentColor");
    path.setAttribute("fill-opacity", "0.25");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "1.8");
    svg.appendChild(path);
    return svg;
  }

  function updateDoorDisplay(steps) {
    doorBottom.hidden = steps !== 0;
    doorLeft.hidden = steps !== 1;
    doorTop.hidden = steps !== 2;
    doorRight.hidden = steps !== 3;
  }

  function startRound(roundNum) {
    state.round = roundNum;
    state.phase = "study";
    state.rotationSteps = 0;
    state.recalledCount = 0;
    state.wrongCell = -1;
    state.studyLeft = Math.max(2.2, 3.8 - roundNum * 0.15);
    feedbackTextEl.textContent = "";

    const seqLen = Math.min(6, 3 + Math.floor((roundNum - 1) / 2));
    const used = new Set();
    state.sequence = [];

    while (state.sequence.length < seqLen) {
      const r = Math.floor(Math.random() * SIZE);
      const c = Math.floor(Math.random() * SIZE);
      const key = r * SIZE + c;
      if (used.has(key)) continue;
      used.add(key);
      state.sequence.push({ origRow: r, origCol: c });
    }

    updateDoorDisplay(0);
    renderGrid();
    syncHud();
  }

  function syncHud() {
    hudRound.textContent = String(state.round);
    hudScore.textContent = String(state.score);
    hudLives.textContent = String(state.lives);
    hudRotation.textContent = (state.rotationSteps * 90) + " deg";
    stepReadout.textContent = "Lamp " + state.recalledCount + " / " + state.sequence.length;

    if (state.phase === "study") {
      phasePrompt.textContent = "Study the lit lamps relative to the ENTRANCE...";
      timerReadout.textContent = state.studyLeft.toFixed(1) + "s";
    } else if (state.phase === "recall") {
      phasePrompt.textContent = "Room rotated! Select lamp #" + (state.recalledCount + 1);
      timerReadout.textContent = "Recall";
    } else {
      phasePrompt.textContent = "Out of lives! Press Restart to try again.";
      timerReadout.textContent = "Done";
    }
  }

  function renderGrid() {
    lampGridEl.innerHTML = "";
    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        const idx = r * SIZE + c;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "lamp-btn";

        if (state.phase === "recall" && r === state.cursorRow && c === state.cursorCol) {
          btn.classList.add("cursor");
        }
        if (idx === state.wrongCell) {
          btn.classList.add("wrong");
        }

        if (state.phase === "study") {
          const seqIdx = state.sequence.findIndex((item) => item.origRow === r && item.origCol === c);
          if (seqIdx !== -1) {
            btn.classList.add("lit");
            const badge = document.createElement("span");
            badge.className = "lamp-order";
            badge.textContent = "#" + (seqIdx + 1);
            btn.appendChild(badge);
          }
        } else {
          const seqIdx = state.sequence.findIndex((item) => {
            const rot = rotateCW(item.origRow, item.origCol, state.rotationSteps);
            return rot.row === r && rot.col === c;
          });
          if (seqIdx !== -1 && seqIdx < state.recalledCount) {
            btn.classList.add("lit");
            const badge = document.createElement("span");
            badge.className = "lamp-order";
            badge.textContent = "#" + (seqIdx + 1);
            btn.appendChild(badge);
          }
        }

        btn.appendChild(makeLampSvg());
        btn.addEventListener("click", () => handlePick(r, c));
        lampGridEl.appendChild(btn);
      }
    }
  }

  function handlePick(r, c) {
    if (state.phase !== "recall" || state.paused) return;
    state.cursorRow = r;
    state.cursorCol = c;
    const target = state.sequence[state.recalledCount];
    const expected = rotateCW(target.origRow, target.origCol, state.rotationSteps);

    if (expected.row === r && expected.col === c) {
      state.recalledCount += 1;
      state.wrongCell = -1;
      state.score += 75 * state.round;
      feedbackTextEl.textContent = "Correct!";
      if (state.recalledCount >= state.sequence.length) {
        state.score += 150;
        startRound(state.round + 1);
        return;
      }
    } else {
      state.lives -= 1;
      state.wrongCell = r * SIZE + c;
      feedbackTextEl.textContent = "Check position relative to ENTRANCE!";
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

    if (!state.paused && state.phase === "study") {
      state.studyLeft = Math.max(0, state.studyLeft - dt);
      if (state.studyLeft === 0) {
        state.phase = "recall";
        state.rotationSteps = 1 + Math.floor(Math.random() * 3);
        updateDoorDisplay(state.rotationSteps);
        renderGrid();
      }
      syncHud();
    }

    requestAnimationFrame(tick);
  }

  window.addEventListener("keydown", (e) => {
    if (state.phase !== "recall" || state.paused) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      state.cursorCol = (state.cursorCol + 1) % SIZE;
      renderGrid();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      state.cursorCol = (state.cursorCol - 1 + SIZE) % SIZE;
      renderGrid();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      state.cursorRow = (state.cursorRow + 1) % SIZE;
      renderGrid();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      state.cursorRow = (state.cursorRow - 1 + SIZE) % SIZE;
      renderGrid();
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handlePick(state.cursorRow, state.cursorCol);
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
