(() => {
  "use strict";

  const hudRound = document.getElementById("hud-round");
  const hudScore = document.getElementById("hud-score");
  const hudAligned = document.getElementById("hud-aligned");
  const statusText = document.getElementById("status-text");
  const basinGridEl = document.getElementById("basin-grid");

  const btnHow = document.getElementById("btn-how");
  const btnCloseHow = document.getElementById("btn-close-how");
  const btnPause = document.getElementById("btn-pause");
  const btnRestart = document.getElementById("btn-restart");
  const howModal = document.getElementById("how-modal");

  const state = {
    round: 1,
    score: 0,
    paused: false,
    basins: [],
    lastTime: 0
  };

  function startRound(roundNum) {
    state.round = roundNum;
    state.basins = [0, 1, 2].map((idx) => ({
      id: idx + 1,
      level: 10,
      target: 50 + ((idx * 15 + roundNum * 10) % 35),
      rate: 18 + idx * 4 + roundNum * 2,
      valveOpen: false,
      bottleneck: false
    }));
    renderBasins();
    syncHud();
  }

  function isAligned(b) {
    return Math.abs(b.level - b.target) <= 4;
  }

  function syncHud() {
    const alignedCount = state.basins.filter(isAligned).length;
    hudRound.textContent = String(state.round);
    hudScore.textContent = String(state.score);
    hudAligned.textContent = alignedCount + "/3";

    const bottlenecked = state.basins.some((b) => b.bottleneck);
    if (bottlenecked) {
      statusText.textContent = "Overflow bottleneck! Flow paused — drain excess water.";
    } else if (alignedCount === 3) {
      statusText.textContent = "All basins aligned! Advancing schedule...";
    } else {
      statusText.textContent = "Toggle valves 1-3 to fill each basin to its yellow notch.";
    }
  }

  function renderBasins() {
    basinGridEl.innerHTML = "";
    state.basins.forEach((b, idx) => {
      const card = document.createElement("div");
      card.className = "basin-card";
      if (isAligned(b)) card.classList.add("aligned");
      if (b.bottleneck) card.classList.add("bottleneck");

      const title = document.createElement("div");
      title.className = "basin-title";
      title.innerHTML =
        "<span>Basin " + b.id + "</span><span>" + Math.round(b.level) + "% / " + b.target + "%</span>";
      card.appendChild(title);

      const tank = document.createElement("div");
      tank.className = "tank";
      const fill = document.createElement("div");
      fill.className = "water-fill";
      fill.style.height = Math.min(100, Math.max(0, b.level)) + "%";
      const notch = document.createElement("div");
      notch.className = "notch-line";
      notch.style.bottom = b.target + "%";
      tank.appendChild(fill);
      tank.appendChild(notch);
      card.appendChild(tank);

      const actions = document.createElement("div");
      actions.className = "basin-actions";

      const valveBtn = document.createElement("button");
      valveBtn.type = "button";
      valveBtn.className = "valve-btn" + (b.valveOpen ? " open" : "");
      valveBtn.textContent = "Valve " + b.id + ": " + (b.valveOpen ? "OPEN" : "CLOSED");
      valveBtn.addEventListener("click", () => toggleValve(idx));

      const drainBtn = document.createElement("button");
      drainBtn.type = "button";
      drainBtn.className = "valve-btn";
      drainBtn.textContent = "Drain -10%";
      drainBtn.addEventListener("click", () => drainBasin(idx));

      actions.appendChild(valveBtn);
      actions.appendChild(drainBtn);
      card.appendChild(actions);
      basinGridEl.appendChild(card);
    });
  }

  function toggleValve(idx) {
    if (state.paused || idx < 0 || idx >= state.basins.length) return;
    const b = state.basins[idx];
    if (b.bottleneck) {
      b.valveOpen = false;
    } else {
      b.valveOpen = !b.valveOpen;
    }
    renderBasins();
    syncHud();
  }

  function drainBasin(idx) {
    if (state.paused || idx < 0 || idx >= state.basins.length) return;
    const b = state.basins[idx];
    b.level = Math.max(0, b.level - 10);
    if (b.level < 95) b.bottleneck = false;
    renderBasins();
    syncHud();
  }

  function tick(ts) {
    if (!state.lastTime) state.lastTime = ts;
    const dt = Math.min(0.05, (ts - state.lastTime) / 1000);
    state.lastTime = ts;

    if (!state.paused) {
      let changed = false;
      for (const b of state.basins) {
        if (b.valveOpen && !b.bottleneck) {
          b.level += b.rate * dt;
          changed = true;
          if (b.level >= 100) {
            b.level = 100;
            b.valveOpen = false;
            b.bottleneck = true;
          }
        }
      }

      if (changed) {
        if (state.basins.every((b) => isAligned(b) && !b.valveOpen)) {
          state.score += 150 * state.round;
          startRound(state.round + 1);
          return;
        }
        renderBasins();
        syncHud();
      }
    }

    requestAnimationFrame(tick);
  }

  window.addEventListener("keydown", (e) => {
    if (e.key === "1" || e.key === "2" || e.key === "3") {
      toggleValve(Number(e.key) - 1);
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
  requestAnimationFrame(tick);
})();
