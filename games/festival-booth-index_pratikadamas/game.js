(() => {
  "use strict";

  const ROW_NAMES = ["Row A", "Row B", "Row C", "Row D"];
  const BOOTHS_PER_ROW = 4;

  const hudRound = document.getElementById("hud-round");
  const hudScore = document.getElementById("hud-score");
  const hudLives = document.getElementById("hud-lives");
  const hudPhase = document.getElementById("hud-phase");
  const phasePrompt = document.getElementById("phase-prompt");
  const timerReadout = document.getElementById("timer-readout");
  const orderTrailEl = document.getElementById("order-trail");
  const stepReadoutEl = document.getElementById("step-readout");
  const boothRowsEl = document.getElementById("booth-rows");

  const btnHow = document.getElementById("btn-how");
  const btnCloseHow = document.getElementById("btn-close-how");
  const btnPause = document.getElementById("btn-pause");
  const btnRestart = document.getElementById("btn-restart");
  const howModal = document.getElementById("how-modal");

  const state = {
    round: 1,
    score: 0,
    lives: 3,
    phase: "observe",
    paused: false,
    rowCount: 3,
    sequence: [],
    matchedCount: 0,
    cursorRow: 0,
    cursorCol: 0,
    wrongKey: "",
    observeLeft: 3.5,
    lastTime: 0
  };

  function boothKey(r, c) {
    return r + ":" + c;
  }

  function startRound(roundNum) {
    state.round = roundNum;
    state.phase = "observe";
    state.rowCount = Math.min(ROW_NAMES.length, 3 + Math.floor((roundNum - 1) / 3));
    state.matchedCount = 0;
    state.wrongKey = "";
    state.observeLeft = Math.max(2.2, 3.8 - roundNum * 0.15);

    const seqLen = Math.min(7, 3 + Math.floor((roundNum - 1) / 1));
    const used = new Set();

    // Ensure at least two rows share a booth number so row disambiguation is always practiced
    const sharedBoothCol = Math.floor(Math.random() * BOOTHS_PER_ROW);
    state.sequence = [
      { row: 0, col: sharedBoothCol },
      { row: 1, col: sharedBoothCol }
    ];
    used.add(boothKey(0, sharedBoothCol));
    used.add(boothKey(1, sharedBoothCol));

    while (state.sequence.length < seqLen) {
      const r = Math.floor(Math.random() * state.rowCount);
      const c = Math.floor(Math.random() * BOOTHS_PER_ROW);
      const key = boothKey(r, c);
      if (used.has(key)) continue;
      used.add(key);
      state.sequence.push({ row: r, col: c });
    }

    renderRows();
    syncHud();
  }

  function syncHud() {
    hudRound.textContent = String(state.round);
    hudScore.textContent = String(state.score);
    hudLives.textContent = String(state.lives);
    hudPhase.textContent = state.phase === "observe" ? "Observe" : state.phase === "rebuild" ? "Rebuild" : "Game Over";
    stepReadoutEl.textContent = state.matchedCount + " / " + state.sequence.length;

    const visited = state.sequence
      .slice(0, state.matchedCount)
      .map((item) => ROW_NAMES[item.row] + " #" + (item.col + 1));
    orderTrailEl.textContent = visited.length ? "Visited: " + visited.join(" -> ") : "Visited: none";

    if (state.phase === "observe") {
      phasePrompt.textContent = "Observe the highlighted booths in order...";
      timerReadout.textContent = state.observeLeft.toFixed(1) + "s";
    } else if (state.phase === "rebuild") {
      phasePrompt.textContent = "Select booth #" + (state.matchedCount + 1) + " in the sequence.";
      timerReadout.textContent = "Rebuild";
    } else {
      phasePrompt.textContent = "Out of lives! Press Restart to try again.";
      timerReadout.textContent = "Done";
    }
  }

  function renderRows() {
    boothRowsEl.innerHTML = "";
    for (let r = 0; r < state.rowCount; r += 1) {
      const rowWrap = document.createElement("div");
      rowWrap.className = "booth-row";

      const label = document.createElement("div");
      label.className = "row-label";
      label.textContent = ROW_NAMES[r];
      rowWrap.appendChild(label);

      for (let c = 0; c < BOOTHS_PER_ROW; c += 1) {
        const key = boothKey(r, c);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "booth-btn";

        if (state.phase === "rebuild" && r === state.cursorRow && c === state.cursorCol) {
          btn.classList.add("cursor");
        }
        if (key === state.wrongKey) {
          btn.classList.add("wrong");
        }

        const seqIdx = state.sequence.findIndex((item) => item.row === r && item.col === c);
        if (state.phase === "observe" && seqIdx !== -1) {
          btn.classList.add("observed");
          const badge = document.createElement("span");
          badge.className = "booth-order";
          badge.textContent = "#" + (seqIdx + 1);
          btn.appendChild(badge);
        } else if (state.phase !== "observe" && seqIdx !== -1 && seqIdx < state.matchedCount) {
          btn.classList.add("matched");
          const badge = document.createElement("span");
          badge.className = "booth-order";
          badge.textContent = "#" + (seqIdx + 1);
          btn.appendChild(badge);
        }

        const num = document.createElement("span");
        num.className = "booth-num";
        num.textContent = "#" + (c + 1);
        btn.appendChild(num);

        const tag = document.createElement("span");
        tag.className = "booth-tag";
        tag.textContent = ROW_NAMES[r];
        btn.appendChild(tag);

        btn.addEventListener("click", () => handlePick(r, c));
        rowWrap.appendChild(btn);
      }

      boothRowsEl.appendChild(rowWrap);
    }
  }

  function handlePick(r, c) {
    if (state.phase !== "rebuild" || state.paused) return;
    state.cursorRow = r;
    state.cursorCol = c;
    const expected = state.sequence[state.matchedCount];

    if (expected.row === r && expected.col === c) {
      state.matchedCount += 1;
      state.wrongKey = "";
      state.score += 60 * state.round;
      if (state.matchedCount >= state.sequence.length) {
        state.score += 150;
        startRound(state.round + 1);
        return;
      }
    } else {
      state.lives -= 1;
      state.wrongKey = boothKey(r, c);
      if (state.lives <= 0) {
        state.phase = "gameover";
      }
    }

    renderRows();
    syncHud();
  }

  function tick(ts) {
    if (!state.lastTime) state.lastTime = ts;
    const dt = Math.min(0.05, (ts - state.lastTime) / 1000);
    state.lastTime = ts;

    if (!state.paused && state.phase === "observe") {
      state.observeLeft = Math.max(0, state.observeLeft - dt);
      if (state.observeLeft === 0) {
        state.phase = "rebuild";
        renderRows();
      }
      syncHud();
    }

    requestAnimationFrame(tick);
  }

  window.addEventListener("keydown", (e) => {
    if (state.phase !== "rebuild" || state.paused) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      state.cursorCol = (state.cursorCol + 1) % BOOTHS_PER_ROW;
      renderRows();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      state.cursorCol = (state.cursorCol - 1 + BOOTHS_PER_ROW) % BOOTHS_PER_ROW;
      renderRows();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      state.cursorRow = (state.cursorRow + 1) % state.rowCount;
      renderRows();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      state.cursorRow = (state.cursorRow - 1 + state.rowCount) % state.rowCount;
      renderRows();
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
