(() => {
  "use strict";

  const CHIMES = [
    { id: 0, name: "Brass Bell", key: "D", freq: 330 },
    { id: 1, name: "Copper Gong", key: "F", freq: 440 },
    { id: 2, name: "Silver Chime", key: "J", freq: 554.37 },
    { id: 3, name: "Gold Bar", key: "K", freq: 659.25 }
  ];

  const hudRound = document.getElementById("hud-round");
  const hudScore = document.getElementById("hud-score");
  const hudLives = document.getElementById("hud-lives");
  const hudPhase = document.getElementById("hud-phase");
  const statusText = document.getElementById("status-text");
  const beatReadout = document.getElementById("beat-readout");
  const chimeGridEl = document.getElementById("chime-grid");

  const btnMute = document.getElementById("btn-mute");
  const btnHow = document.getElementById("btn-how");
  const btnCloseHow = document.getElementById("btn-close-how");
  const btnPause = document.getElementById("btn-pause");
  const btnRestart = document.getElementById("btn-restart");
  const howModal = document.getElementById("how-modal");

  const state = {
    round: 1,
    score: 0,
    lives: 3,
    phase: "listen",
    paused: false,
    muted: false,
    pattern: [],
    echoIndex: 0,
    playbackIdx: 0,
    playbackTimer: 0,
    pulseIdx: -1,
    pulseTimer: 0,
    wrongIdx: -1,
    lastTime: 0
  };

  let audioCtx = null;

  function playTone(freq) {
    if (state.muted) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "triangle";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.18, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.22);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.22);
    } catch (_err) {
      // Visual pulse feedback remains active when Web Audio is unavailable
    }
  }

  function triggerPulse(idx) {
    state.pulseIdx = idx;
    state.pulseTimer = 0.28;
    playTone(CHIMES[idx].freq);
    renderPads();
  }

  function startRound(roundNum) {
    state.round = roundNum;
    state.phase = "listen";
    state.echoIndex = 0;
    state.playbackIdx = 0;
    state.playbackTimer = 0.5;
    state.wrongIdx = -1;

    const len = Math.min(8, 3 + Math.floor((roundNum - 1) / 1));
    state.pattern = [];
    for (let i = 0; i < len; i += 1) {
      state.pattern.push(Math.floor(Math.random() * CHIMES.length));
    }

    renderPads();
    syncHud();
  }

  function syncHud() {
    hudRound.textContent = String(state.round);
    hudScore.textContent = String(state.score);
    hudLives.textContent = String(state.lives);
    hudPhase.textContent = state.phase === "listen" ? "Listen" : state.phase === "echo" ? "Echo" : "Game Over";
    beatReadout.textContent = "Beat " + state.echoIndex + " / " + state.pattern.length;

    if (state.phase === "listen") {
      statusText.textContent = "Watch the chime pulses...";
    } else if (state.phase === "echo") {
      statusText.textContent = "Your turn! Echo beat #" + (state.echoIndex + 1);
    } else {
      statusText.textContent = "Out of lives! Press Restart to play again.";
    }
  }

  function renderPads() {
    chimeGridEl.innerHTML = "";
    CHIMES.forEach((chime, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chime-pad";
      if (idx === state.pulseIdx) btn.classList.add("pulsing");
      if (idx === state.wrongIdx) btn.classList.add("wrong");

      const name = document.createElement("span");
      name.className = "chime-name";
      name.textContent = chime.name;
      btn.appendChild(name);

      const key = document.createElement("span");
      key.className = "chime-key";
      key.textContent = "Key " + chime.key + " / " + (idx + 1);
      btn.appendChild(key);

      btn.addEventListener("click", () => handleEcho(idx));
      chimeGridEl.appendChild(btn);
    });
  }

  function handleEcho(idx) {
    if (state.phase !== "echo" || state.paused) return;
    triggerPulse(idx);

    if (state.pattern[state.echoIndex] === idx) {
      state.echoIndex += 1;
      state.wrongIdx = -1;
      state.score += 50 * state.round;
      if (state.echoIndex >= state.pattern.length) {
        state.score += 150;
        startRound(state.round + 1);
        return;
      }
    } else {
      state.lives -= 1;
      state.wrongIdx = idx;
      if (state.lives <= 0) {
        state.phase = "gameover";
      }
    }

    renderPads();
    syncHud();
  }

  function tick(ts) {
    if (!state.lastTime) state.lastTime = ts;
    const dt = Math.min(0.05, (ts - state.lastTime) / 1000);
    state.lastTime = ts;

    if (!state.paused) {
      if (state.pulseTimer > 0) {
        state.pulseTimer = Math.max(0, state.pulseTimer - dt);
        if (state.pulseTimer === 0) {
          state.pulseIdx = -1;
          renderPads();
        }
      }

      if (state.phase === "listen") {
        state.playbackTimer -= dt;
        if (state.playbackTimer <= 0) {
          if (state.playbackIdx < state.pattern.length) {
            triggerPulse(state.pattern[state.playbackIdx]);
            state.playbackIdx += 1;
            state.playbackTimer = Math.max(0.36, 0.62 - state.round * 0.03);
          } else {
            state.phase = "echo";
            syncHud();
          }
        }
      }
    }

    requestAnimationFrame(tick);
  }

  window.addEventListener("keydown", (e) => {
    const k = e.key.toUpperCase();
    if (k === "D" || e.key === "1") handleEcho(0);
    else if (k === "F" || e.key === "2") handleEcho(1);
    else if (k === "J" || e.key === "3") handleEcho(2);
    else if (k === "K" || e.key === "4") handleEcho(3);
  });

  btnMute.addEventListener("click", () => {
    state.muted = !state.muted;
    btnMute.textContent = state.muted ? "Sound: Muted" : "Sound: On";
    btnMute.setAttribute("aria-pressed", String(state.muted));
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
