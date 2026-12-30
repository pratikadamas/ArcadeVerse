(() => {
  "use strict";

  const SIZE = 4;
  const BASE_PLATES = [
    [
      1, 1, 0, 1,
      1, 1, 1, 0,
      0, 1, 1, 1,
      1, 0, 1, 1
    ],
    [
      1, 0, 1, 1,
      1, 1, 0, 1,
      1, 1, 1, 0,
      0, 1, 1, 1
    ],
    [
      1, 1, 1, 0,
      0, 1, 1, 1,
      1, 0, 1, 1,
      1, 1, 0, 1
    ]
  ];

  const hudRound = document.getElementById("hud-round");
  const hudScore = document.getElementById("hud-score");
  const hudMatch = document.getElementById("hud-match");
  const statusText = document.getElementById("status-text");
  const targetGridEl = document.getElementById("target-grid");
  const stackGridEl = document.getElementById("stack-grid");
  const plateControlsEl = document.getElementById("plate-controls");

  const btnStamp = document.getElementById("btn-stamp");
  const btnHow = document.getElementById("btn-how");
  const btnCloseHow = document.getElementById("btn-close-how");
  const btnPause = document.getElementById("btn-pause");
  const btnRestart = document.getElementById("btn-restart");
  const howModal = document.getElementById("how-modal");

  const state = {
    round: 1,
    score: 0,
    paused: false,
    plates: [],
    targetMask: [],
    selectedPlate: 0
  };

  function rotateMask(mask, steps) {
    let cur = mask.slice();
    for (let s = 0; s < steps; s += 1) {
      const next = new Array(SIZE * SIZE).fill(0);
      for (let r = 0; r < SIZE; r += 1) {
        for (let c = 0; c < SIZE; c += 1) {
          next[c * SIZE + (SIZE - 1 - r)] = cur[r * SIZE + c];
        }
      }
      cur = next;
    }
    return cur;
  }

  function combinePlates(plates) {
    const out = new Array(SIZE * SIZE).fill(1);
    for (const p of plates) {
      const rotated = rotateMask(p.mask, p.rot);
      for (let i = 0; i < out.length; i += 1) {
        out[i] = out[i] & rotated[i];
      }
    }
    return out;
  }

  function startRound(roundNum) {
    state.round = roundNum;
    state.selectedPlate = 0;
    const count = Math.min(3, 2 + Math.floor((roundNum - 1) / 2));

    const solutionPlates = [];
    state.plates = [];
    for (let i = 0; i < count; i += 1) {
      const mask = BASE_PLATES[(i + roundNum) % BASE_PLATES.length];
      const solRot = Math.floor(Math.random() * 4);
      solutionPlates.push({ mask, rot: solRot });
      state.plates.push({
        id: i + 1,
        mask,
        rot: (solRot + 1 + Math.floor(Math.random() * 3)) % 4
      });
    }

    state.targetMask = combinePlates(solutionPlates);
    renderAll();
  }

  function renderGrid(el, mask) {
    el.innerHTML = "";
    mask.forEach((v) => {
      const cell = document.createElement("div");
      cell.className = "stencil-cell" + (v ? " open" : "");
      el.appendChild(cell);
    });
  }

  function renderAll() {
    const currentMask = combinePlates(state.plates);
    let same = 0;
    for (let i = 0; i < currentMask.length; i += 1) {
      if (currentMask[i] === state.targetMask[i]) same += 1;
    }
    const pct = Math.round((same / currentMask.length) * 100);

    hudRound.textContent = String(state.round);
    hudScore.textContent = String(state.score);
    hudMatch.textContent = pct + "%";

    const solved = pct === 100;
    btnStamp.disabled = state.paused || !solved;
    statusText.textContent = solved
      ? "Silhouette matched! Press Stamp Glyph or Enter."
      : "Rotate plates to match the Target Glyph (" + pct + "%).";

    renderGrid(targetGridEl, state.targetMask);
    renderGrid(stackGridEl, currentMask);

    plateControlsEl.innerHTML = "";
    state.plates.forEach((p, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "plate-btn" + (idx === state.selectedPlate ? " selected" : "");
      btn.textContent = "Plate " + p.id + " (" + (p.rot * 90) + " deg)";
      btn.addEventListener("click", () => rotatePlate(idx));
      plateControlsEl.appendChild(btn);
    });
  }

  function rotatePlate(idx) {
    if (state.paused || idx < 0 || idx >= state.plates.length) return;
    state.selectedPlate = idx;
    state.plates[idx].rot = (state.plates[idx].rot + 1) % 4;
    renderAll();
  }

  function stampGlyph() {
    if (state.paused || btnStamp.disabled) return;
    state.score += 120 * state.round;
    startRound(state.round + 1);
  }

  window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      state.selectedPlate = (state.selectedPlate + 1) % state.plates.length;
      renderAll();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      state.selectedPlate = (state.selectedPlate - 1 + state.plates.length) % state.plates.length;
      renderAll();
    } else if (e.key === "r" || e.key === "R" || e.key === " ") {
      e.preventDefault();
      rotatePlate(state.selectedPlate);
    } else if (e.key === "Enter") {
      stampGlyph();
    }
  });

  btnStamp.addEventListener("click", stampGlyph);

  btnPause.addEventListener("click", () => {
    state.paused = !state.paused;
    btnPause.textContent = state.paused ? "Resume" : "Pause";
    renderAll();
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
