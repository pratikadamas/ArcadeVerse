(() => {
  "use strict";

  const CODEBOOK = [
    { letter: "A", left: 225, right: 180 },
    { letter: "B", left: 270, right: 180 },
    { letter: "C", left: 315, right: 180 },
    { letter: "D", left: 0, right: 180 },
    { letter: "E", left: 180, right: 45 },
    { letter: "F", left: 180, right: 90 },
    { letter: "G", left: 180, right: 135 },
    { letter: "H", left: 270, right: 225 }
  ];

  const hudRound = document.getElementById("hud-round");
  const hudScore = document.getElementById("hud-score");
  const hudProgress = document.getElementById("hud-progress");
  const statusText = document.getElementById("status-text");
  const flagSlotsEl = document.getElementById("flag-slots");
  const letterPadEl = document.getElementById("letter-pad");

  const btnHow = document.getElementById("btn-how");
  const btnCloseHow = document.getElementById("btn-close-how");
  const btnPause = document.getElementById("btn-pause");
  const btnRestart = document.getElementById("btn-restart");
  const howModal = document.getElementById("how-modal");

  const state = {
    round: 1,
    score: 0,
    paused: false,
    code: [],
    confirmedCount: 0
  };

  function makeSemaphoreSvg(entry, cls) {
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 64 64");
    svg.setAttribute("class", cls);
    svg.setAttribute("aria-hidden", "true");

    const cx = 32;
    const cy = 32;
    const len = 22;

    [
      { angle: entry.left, color: "#f59e0b" },
      { angle: entry.right, color: "#38bdf8" }
    ].forEach((arm) => {
      const rad = (arm.angle - 90) * (Math.PI / 180);
      const x2 = cx + Math.cos(rad) * len;
      const y2 = cy + Math.sin(rad) * len;

      const line = document.createElementNS(svgNS, "line");
      line.setAttribute("x1", String(cx));
      line.setAttribute("y1", String(cy));
      line.setAttribute("x2", x2.toFixed(1));
      line.setAttribute("y2", y2.toFixed(1));
      line.setAttribute("stroke", arm.color);
      line.setAttribute("stroke-width", "3.5");
      line.setAttribute("stroke-linecap", "round");
      svg.appendChild(line);
    });

    const hub = document.createElementNS(svgNS, "circle");
    hub.setAttribute("cx", String(cx));
    hub.setAttribute("cy", String(cy));
    hub.setAttribute("r", "4");
    hub.setAttribute("fill", "#fafaf9");
    svg.appendChild(hub);

    return svg;
  }

  function startRound(roundNum) {
    state.round = roundNum;
    state.confirmedCount = 0;
    const len = Math.min(6, 3 + Math.floor((roundNum - 1) / 2));
    state.code = [];
    for (let i = 0; i < len; i += 1) {
      state.code.push(CODEBOOK[Math.floor(Math.random() * CODEBOOK.length)]);
    }
    statusText.textContent = "Decode flag #1 using keys A-H or the buttons below";
    renderAll();
  }

  function renderAll() {
    hudRound.textContent = String(state.round);
    hudScore.textContent = String(state.score);
    hudProgress.textContent = state.confirmedCount + "/" + state.code.length;

    flagSlotsEl.innerHTML = "";
    state.code.forEach((entry, idx) => {
      const card = document.createElement("div");
      card.className = "flag-card";
      if (idx < state.confirmedCount) card.classList.add("confirmed");
      else if (idx === state.confirmedCount) card.classList.add("active");

      card.appendChild(makeSemaphoreSvg(entry, "flag-svg"));

      const lbl = document.createElement("span");
      lbl.className = "flag-letter";
      lbl.textContent = idx < state.confirmedCount ? entry.letter : "?";
      card.appendChild(lbl);

      flagSlotsEl.appendChild(card);
    });

    letterPadEl.innerHTML = "";
    CODEBOOK.forEach((entry) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "key-btn";
      btn.appendChild(makeSemaphoreSvg(entry, "mini-svg"));
      const txt = document.createElement("span");
      txt.textContent = entry.letter;
      btn.appendChild(txt);
      btn.addEventListener("click", () => submitLetter(entry.letter));
      letterPadEl.appendChild(btn);
    });
  }

  function submitLetter(letter) {
    if (state.paused || state.confirmedCount >= state.code.length) return;
    const expected = state.code[state.confirmedCount].letter;
    if (letter === expected) {
      state.confirmedCount += 1;
      state.score += 50 * state.round;
      if (state.confirmedCount >= state.code.length) {
        state.score += 120;
        startRound(state.round + 1);
        return;
      }
      statusText.textContent = "Confirmed! Decode flag #" + (state.confirmedCount + 1);
    } else {
      statusText.textContent = "Mismatch on flag #" + (state.confirmedCount + 1) + " — prior letters preserved.";
    }
    renderAll();
  }

  window.addEventListener("keydown", (e) => {
    const k = e.key.toUpperCase();
    if (k >= "A" && k <= "H" && k.length === 1) {
      submitLetter(k);
    }
  });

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

