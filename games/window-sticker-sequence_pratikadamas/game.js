(() => {
  "use strict";

  const STICKERS = [
    { id: "star", name: "Star", hue: 42, path: "M24 4 L29 17 L43 17 L32 26 L36 40 L24 31 L12 40 L16 26 L5 17 L19 17 Z" },
    { id: "diamond", name: "Diamond", hue: 195, path: "M24 4 L42 24 L24 44 L6 24 Z" },
    { id: "hexagon", name: "Hexagon", hue: 145, path: "M24 4 L41 14 L41 34 L24 44 L7 34 L7 14 Z" },
    { id: "triangle", name: "Triangle", hue: 330, path: "M24 6 L43 40 L5 40 Z" },
    { id: "cross", name: "Plus", hue: 265, path: "M18 6 H30 V18 H42 V30 H30 V42 H18 V30 H6 V18 H18 Z" },
    { id: "moon", name: "Crescent", hue: 18, path: "M31 6 A18 18 0 1 0 40 38 A14 14 0 1 1 31 6 Z" }
  ];

  const hudRound = document.getElementById("hud-round");
  const hudScore = document.getElementById("hud-score");
  const hudLives = document.getElementById("hud-lives");
  const hudPhase = document.getElementById("hud-phase");
  const phasePrompt = document.getElementById("phase-prompt");
  const timerReadout = document.getElementById("timer-readout");
  const windowSlotsEl = document.getElementById("window-slots");
  const stickerTrayEl = document.getElementById("sticker-tray");

  const btnGrayscale = document.getElementById("btn-grayscale");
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
    placed: [],
    memorizeLeft: 3.0,
    colorShift: 0,
    lastTime: 0,
    wrongIndex: -1
  };

  function makeSvg(sticker, hueOffset) {
    const hue = (sticker.hue + hueOffset) % 360;
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 48 48");
    svg.setAttribute("class", "sticker-svg");
    svg.setAttribute("aria-hidden", "true");

    const path = document.createElementNS(svgNS, "path");
    path.setAttribute("d", sticker.path);
    path.setAttribute("fill", "hsl(" + Math.round(hue) + ", 82%, 58%)");
    path.setAttribute("stroke", "#f8fafc");
    path.setAttribute("stroke-width", "2.2");
    svg.appendChild(path);
    return svg;
  }

  function startRound(roundNum) {
    const seqLen = Math.min(8, 3 + Math.floor((roundNum - 1) / 1));
    state.round = roundNum;
    state.phase = "memorize";
    state.sequence = [];
    state.placed = [];
    state.wrongIndex = -1;
    state.memorizeLeft = Math.max(2.2, 3.8 - roundNum * 0.15);

    for (let i = 0; i < seqLen; i += 1) {
      const idx = Math.floor(Math.random() * STICKERS.length);
      state.sequence.push(STICKERS[idx]);
    }

    renderWindowSlots();
    renderTray();
    syncHud();
  }

  function syncHud() {
    hudRound.textContent = String(state.round);
    hudScore.textContent = String(state.score);
    hudLives.textContent = String(state.lives);
    hudPhase.textContent = state.phase === "memorize" ? "Memorize" : state.phase === "place" ? "Place" : "Game Over";

    if (state.phase === "memorize") {
      phasePrompt.textContent = "Memorize the sticker shapes and order...";
      timerReadout.textContent = state.memorizeLeft.toFixed(1) + "s";
    } else if (state.phase === "place") {
      phasePrompt.textContent = "Place sticker #" + (state.placed.length + 1) + " of " + state.sequence.length;
      timerReadout.textContent = "Colors shifting";
    } else {
      phasePrompt.textContent = "Out of lives! Press Restart to play again.";
      timerReadout.textContent = "Done";
    }
  }

  function renderWindowSlots() {
    windowSlotsEl.innerHTML = "";
    state.sequence.forEach((targetSticker, idx) => {
      const pane = document.createElement("div");
      pane.className = "window-pane";
      if (state.phase === "place" && idx === state.placed.length) {
        pane.classList.add("active-slot");
      }
      if (idx === state.wrongIndex) {
        pane.classList.add("wrong-slot");
      }

      const num = document.createElement("span");
      num.className = "slot-index";
      num.textContent = "#" + (idx + 1);
      pane.appendChild(num);

      if (state.phase === "memorize") {
        pane.appendChild(makeSvg(targetSticker, 0));
        const name = document.createElement("span");
        name.className = "sticker-label";
        name.textContent = targetSticker.name;
        pane.appendChild(name);
      } else if (idx < state.placed.length) {
        const placedSticker = state.placed[idx];
        pane.appendChild(makeSvg(placedSticker, state.colorShift));
        const name = document.createElement("span");
        name.className = "sticker-label";
        name.textContent = placedSticker.name;
        pane.appendChild(name);
      } else {
        const empty = document.createElement("span");
        empty.className = "sticker-label";
        empty.textContent = "?";
        pane.appendChild(empty);
      }

      windowSlotsEl.appendChild(pane);
    });
  }

  function renderTray() {
    stickerTrayEl.innerHTML = "";
    STICKERS.forEach((sticker, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sticker-btn";
      btn.disabled = state.phase !== "place" || state.paused;
      btn.appendChild(makeSvg(sticker, state.colorShift));

      const label = document.createElement("span");
      label.className = "sticker-label";
      label.textContent = sticker.name;
      btn.appendChild(label);

      const keyHint = document.createElement("span");
      keyHint.className = "sticker-key";
      keyHint.textContent = "Key " + (idx + 1);
      btn.appendChild(keyHint);

      btn.addEventListener("click", () => handlePick(sticker));
      stickerTrayEl.appendChild(btn);
    });
  }

  function handlePick(sticker) {
    if (state.phase !== "place" || state.paused) return;
    const nextIdx = state.placed.length;
    const expected = state.sequence[nextIdx];

    if (sticker.id === expected.id) {
      state.placed.push(sticker);
      state.wrongIndex = -1;
      state.score += 50 * state.round;
      if (state.placed.length >= state.sequence.length) {
        state.score += 150;
        startRound(state.round + 1);
        return;
      }
    } else {
      state.lives -= 1;
      state.wrongIndex = nextIdx;
      if (state.lives <= 0) {
        state.phase = "gameover";
      }
    }

    renderWindowSlots();
    renderTray();
    syncHud();
  }

  function tick(ts) {
    if (!state.lastTime) state.lastTime = ts;
    const dt = Math.min(0.05, (ts - state.lastTime) / 1000);
    state.lastTime = ts;

    if (!state.paused) {
      if (state.phase === "memorize") {
        state.memorizeLeft = Math.max(0, state.memorizeLeft - dt);
        if (state.memorizeLeft === 0) {
          state.phase = "place";
          renderWindowSlots();
          renderTray();
        }
        syncHud();
      } else if (state.phase === "place") {
        state.colorShift = (state.colorShift + dt * (28 + state.round * 6)) % 360;
        const traySvgs = stickerTrayEl.querySelectorAll(".sticker-svg path");
        traySvgs.forEach((pathEl, idx) => {
          const hue = (STICKERS[idx].hue + state.colorShift) % 360;
          pathEl.setAttribute("fill", "hsl(" + Math.round(hue) + ", 82%, 58%)");
        });
      }
    }

    requestAnimationFrame(tick);
  }

  window.addEventListener("keydown", (e) => {
    const num = Number(e.key);
    if (num >= 1 && num <= STICKERS.length) {
      handlePick(STICKERS[num - 1]);
    }
  });

  btnGrayscale.addEventListener("click", () => {
    const active = document.body.classList.toggle("grayscale-mode");
    btnGrayscale.setAttribute("aria-pressed", String(active));
  });

  btnPause.addEventListener("click", () => {
    state.paused = !state.paused;
    btnPause.textContent = state.paused ? "Resume" : "Pause";
    renderTray();
  });

  btnRestart.addEventListener("click", () => {
    state.score = 0;
    state.lives = 3;
    state.paused = false;
    state.colorShift = 0;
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
