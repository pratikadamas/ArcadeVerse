(() => {
  "use strict";

  const SLOTS = [-3, -2, -1, 1, 2, 3];
  const WEIGHTS = [1, 2, 3, 4, 5];

  const canvas = document.getElementById("lantern-canvas");
  const ctx = canvas.getContext("2d");

  const hudRound = document.getElementById("hud-round");
  const hudScore = document.getElementById("hud-score");
  const hudTarget = document.getElementById("hud-target");
  const hudTorque = document.getElementById("hud-torque");
  const statusText = document.getElementById("status-text");
  const slotStripEl = document.getElementById("slot-strip");
  const weightStripEl = document.getElementById("weight-strip");

  const btnLock = document.getElementById("btn-lock");
  const btnHow = document.getElementById("btn-how");
  const btnCloseHow = document.getElementById("btn-close-how");
  const btnPause = document.getElementById("btn-pause");
  const btnRestart = document.getElementById("btn-restart");
  const howModal = document.getElementById("how-modal");

  const state = {
    round: 1,
    score: 0,
    paused: false,
    targetTorque: 0,
    placed: {},
    selectedSlotIdx: 3,
    beamAngle: 0
  };

  function computeNetTorque() {
    let total = 0;
    for (const pos of SLOTS) {
      total += pos * (state.placed[pos] || 0);
    }
    return total;
  }

  function startRound(roundNum) {
    state.round = roundNum;
    state.placed = {};
    SLOTS.forEach((pos) => { state.placed[pos] = 0; });

    const s1 = SLOTS[3 + Math.floor(Math.random() * 3)];
    const w1 = WEIGHTS[Math.floor(Math.random() * WEIGHTS.length)];
    const s2 = SLOTS[Math.floor(Math.random() * 3)];
    const w2 = WEIGHTS[Math.floor(Math.random() * 3)];
    state.targetTorque = s1 * w1 + s2 * w2;
    if (state.targetTorque === 0) state.targetTorque = 5;

    renderControls();
    syncHud();
  }

  function syncHud() {
    const net = computeNetTorque();
    const balanced = net === state.targetTorque;
    hudRound.textContent = String(state.round);
    hudScore.textContent = String(state.score);
    hudTarget.textContent = String(state.targetTorque);
    hudTorque.textContent = String(net);
    btnLock.disabled = state.paused || !balanced;

    if (balanced) {
      statusText.textContent = "Lantern rig balanced! Press Lock Lantern Rig or Enter.";
    } else {
      const diff = state.targetTorque - net;
      statusText.textContent = diff > 0 ? "Needs +" + diff + " more torque." : "Too heavy by " + Math.abs(diff) + " torque.";
    }
  }

  function renderControls() {
    slotStripEl.innerHTML = "";
    SLOTS.forEach((pos, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "slot-btn";
      if (idx === state.selectedSlotIdx) btn.classList.add("selected");
      const w = state.placed[pos] || 0;
      btn.textContent = "Slot " + (pos > 0 ? "+" + pos : pos) + " (" + (w ? w + "kg" : "Empty") + ")";
      btn.addEventListener("click", () => {
        state.selectedSlotIdx = idx;
        renderControls();
      });
      slotStripEl.appendChild(btn);
    });

    weightStripEl.innerHTML = "";
    WEIGHTS.forEach((w) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "weight-btn";
      btn.textContent = "Place " + w + "kg";
      btn.addEventListener("click", () => setWeight(w));
      weightStripEl.appendChild(btn);
    });

    const clearBtn = document.createElement("button");
    clearBtn.type = "button";
    clearBtn.className = "weight-btn";
    clearBtn.textContent = "Remove (0)";
    clearBtn.addEventListener("click", () => setWeight(0));
    weightStripEl.appendChild(clearBtn);
  }

  function setWeight(w) {
    if (state.paused) return;
    const pos = SLOTS[state.selectedSlotIdx];
    state.placed[pos] = w;
    renderControls();
    syncHud();
  }

  function lockRound() {
    if (state.paused || computeNetTorque() !== state.targetTorque) return;
    state.score += 100 * state.round;
    startRound(state.round + 1);
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#09111e";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const cx = canvas.width / 2;
    const cy = 220;
    const net = computeNetTorque();
    const diff = net - state.targetTorque;
    const targetAngle = Math.max(-0.28, Math.min(0.28, diff * 0.025));
    state.beamAngle += (targetAngle - state.beamAngle) * 0.16;

    // Fulcrum
    ctx.fillStyle = "#475569";
    ctx.beginPath();
    ctx.moveTo(cx, cy + 8);
    ctx.lineTo(cx - 34, cy + 88);
    ctx.lineTo(cx + 34, cy + 88);
    ctx.closePath();
    ctx.fill();

    // Rotating beam
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(state.beamAngle);

    ctx.fillStyle = net === state.targetTorque ? "#34d399" : "#fbbf24";
    ctx.fillRect(-340, -8, 680, 16);

    SLOTS.forEach((pos) => {
      const sx = pos * 96;
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(sx - 18, -14, 36, 6);
      const w = state.placed[pos] || 0;
      if (w > 0) {
        const size = 18 + w * 4;
        ctx.fillStyle = "#fbbf24";
        ctx.fillRect(sx - size / 2, -14 - size, size, size);
        ctx.fillStyle = "#0f172a";
        ctx.font = "bold 12px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(w + "kg", sx, -14 - size / 2);
      }
    });

    ctx.restore();
  }

  function loop() {
    draw();
    requestAnimationFrame(loop);
  }

  window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      state.selectedSlotIdx = (state.selectedSlotIdx + 1) % SLOTS.length;
      renderControls();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      state.selectedSlotIdx = (state.selectedSlotIdx - 1 + SLOTS.length) % SLOTS.length;
      renderControls();
    } else if (e.key >= "1" && e.key <= "5") {
      setWeight(Number(e.key));
    } else if (e.key === "0") {
      setWeight(0);
    } else if (e.key === "Enter") {
      lockRound();
    }
  });

  btnLock.addEventListener("click", lockRound);

  btnPause.addEventListener("click", () => {
    state.paused = !state.paused;
    btnPause.textContent = state.paused ? "Resume" : "Pause";
    syncHud();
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
  requestAnimationFrame(loop);
})();
