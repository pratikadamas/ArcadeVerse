(() => {
  "use strict";

  const SIZE = 3;
  const hudRound = document.getElementById("hud-round");
  const hudScore = document.getElementById("hud-score");
  const hudValid = document.getElementById("hud-valid");
  const statusText = document.getElementById("status-text");
  const ledgerGridEl = document.getElementById("ledger-grid");

  const btnInc = document.getElementById("btn-inc");
  const btnDec = document.getElementById("btn-dec");
  const btnHow = document.getElementById("btn-how");
  const btnCloseHow = document.getElementById("btn-close-how");
  const btnPause = document.getElementById("btn-pause");
  const btnRestart = document.getElementById("btn-restart");
  const howModal = document.getElementById("how-modal");

  const state = {
    round: 1,
    score: 0,
    paused: false,
    grid: [],
    targetRows: [],
    targetCols: [],
    selectedIdx: 0
  };

  function startRound(roundNum) {
    state.round = roundNum;
    state.selectedIdx = 0;

    const solved = [];
    for (let i = 0; i < SIZE * SIZE; i += 1) {
      solved.push(1 + Math.floor(Math.random() * 8));
    }

    state.targetRows = [0, 1, 2].map((r) =>
      solved[r * SIZE] + solved[r * SIZE + 1] + solved[r * SIZE + 2]
    );
    state.targetCols = [0, 1, 2].map((c) =>
      solved[c] + solved[SIZE + c] + solved[2 * SIZE + c]
    );

    state.grid = solved.slice();
    const corruptCount = Math.min(4, 1 + Math.floor(roundNum / 2));
    for (let k = 0; k < corruptCount; k += 1) {
      const idx = Math.floor(Math.random() * (SIZE * SIZE));
      state.grid[idx] = (state.grid[idx] + 2) % 10;
    }

    renderAll();
  }

  function renderAll() {
    const rowSums = [0, 1, 2].map((r) =>
      state.grid[r * SIZE] + state.grid[r * SIZE + 1] + state.grid[r * SIZE + 2]
    );
    const colSums = [0, 1, 2].map((c) =>
      state.grid[c] + state.grid[SIZE + c] + state.grid[2 * SIZE + c]
    );

    let validCount = 0;
    rowSums.forEach((s, i) => { if (s === state.targetRows[i]) validCount += 1; });
    colSums.forEach((s, i) => { if (s === state.targetCols[i]) validCount += 1; });

    hudRound.textContent = String(state.round);
    hudScore.textContent = String(state.score);
    hudValid.textContent = validCount + "/6";

    if (validCount === 6) {
      state.score += 150 * state.round;
      statusText.textContent = "Ledger reconciled! Advancing...";
      startRound(state.round + 1);
      return;
    }

    ledgerGridEl.innerHTML = "";
    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        const idx = r * SIZE + c;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "digit-btn" + (idx === state.selectedIdx ? " selected" : "");
        btn.textContent = String(state.grid[idx]);
        btn.addEventListener("click", () => {
          state.selectedIdx = idx;
          renderAll();
        });
        ledgerGridEl.appendChild(btn);
      }

      const rSum = document.createElement("div");
      const rOk = rowSums[r] === state.targetRows[r];
      rSum.className = "sum-cell " + (rOk ? "valid" : "invalid");
      rSum.textContent = rowSums[r] + "/" + state.targetRows[r];
      ledgerGridEl.appendChild(rSum);
    }

    for (let c = 0; c < SIZE; c += 1) {
      const cSum = document.createElement("div");
      const cOk = colSums[c] === state.targetCols[c];
      cSum.className = "sum-cell " + (cOk ? "valid" : "invalid");
      cSum.textContent = colSums[c] + "/" + state.targetCols[c];
      ledgerGridEl.appendChild(cSum);
    }

    const corner = document.createElement("div");
    corner.className = "sum-cell";
    corner.textContent = validCount + "/6";
    ledgerGridEl.appendChild(corner);
  }

  function setDigit(val) {
    if (state.paused) return;
    state.grid[state.selectedIdx] = Math.max(0, Math.min(9, val));
    renderAll();
  }

  window.addEventListener("keydown", (e) => {
    if (state.paused) return;
    if (e.key >= "0" && e.key <= "9") {
      setDigit(Number(e.key));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      state.selectedIdx = (state.selectedIdx + 1) % (SIZE * SIZE);
      renderAll();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      state.selectedIdx = (state.selectedIdx - 1 + SIZE * SIZE) % (SIZE * SIZE);
      renderAll();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      state.selectedIdx = (state.selectedIdx + SIZE) % (SIZE * SIZE);
      renderAll();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      state.selectedIdx = (state.selectedIdx - SIZE + SIZE * SIZE) % (SIZE * SIZE);
      renderAll();
    }
  });

  btnInc.addEventListener("click", () => setDigit(state.grid[state.selectedIdx] + 1));
  btnDec.addEventListener("click", () => setDigit(state.grid[state.selectedIdx] - 1));

  btnPause.addEventListener("click", () => {
    state.paused = !state.paused;
    btnPause.textContent = state.paused ? "Resume" : "Pause";
  });

  btnRestart.addEventListener("click", () => {
    state.score = 0;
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
})();
