(() => {
  "use strict";

  const STORAGE_KEY = "arcade.foundryIngotTongs.best";
  const canvas = document.getElementById("forge-canvas");
  const ctx = canvas.getContext("2d");

  const hudLevel = document.getElementById("hud-level");
  const hudScore = document.getElementById("hud-score");
  const hudBest = document.getElementById("hud-best");
  const hudLives = document.getElementById("hud-lives");

  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlay-title");
  const overlayDesc = document.getElementById("overlay-desc");
  const btnStart = document.getElementById("btn-start");
  const btnPause = document.getElementById("btn-pause");
  const btnRestart = document.getElementById("btn-restart");

  const BATH_X = 680;
  const BATH_W = 160;
  const CONVEYOR_Y = 360;
  const keys = new Set();

  function readBest() {
    try {
      return Number(localStorage.getItem(STORAGE_KEY)) || 0;
    } catch (_err) {
      return 0;
    }
  }

  function saveBest(val) {
    try {
      localStorage.setItem(STORAGE_KEY, String(val));
    } catch (_err) {
      // Ignore storage errors
    }
  }

  const state = {
    mode: "start",
    level: 1,
    score: 0,
    best: readBest(),
    lives: 3,
    tongsX: 280,
    heldIngot: null,
    ingots: [],
    spawnTimer: 0.6,
    lastTime: 0
  };

  function syncHud() {
    hudLevel.textContent = String(state.level);
    hudScore.textContent = String(state.score);
    hudBest.textContent = String(state.best);
    hudLives.textContent = String(state.lives);
  }

  function startGame() {
    state.mode = "playing";
    state.level = 1;
    state.score = 0;
    state.lives = 3;
    state.tongsX = 280;
    state.heldIngot = null;
    state.ingots = [];
    state.spawnTimer = 0.4;
    overlay.hidden = true;
    btnPause.textContent = "Pause";
    syncHud();
  }

  function togglePause() {
    if (state.mode === "playing") {
      state.mode = "paused";
      btnPause.textContent = "Resume";
      overlayTitle.textContent = "Shift Paused";
      overlayDesc.textContent = "Press Resume to continue quenching ingots.";
      btnStart.textContent = "Resume";
      overlay.hidden = false;
    } else if (state.mode === "paused") {
      state.mode = "playing";
      btnPause.textContent = "Pause";
      overlay.hidden = true;
    }
  }

  function triggerGameOver() {
    state.mode = "gameover";
    overlayTitle.textContent = "Shift Over";
    overlayDesc.textContent = "Final Score: " + state.score + ". Press Start Shift to try again.";
    btnStart.textContent = "Play Again";
    overlay.hidden = false;
  }

  function handleAction() {
    if (state.mode !== "playing") return;
    if (state.heldIngot) {
      if (state.tongsX >= BATH_X && state.tongsX <= BATH_X + BATH_W) {
        state.score += 100 * state.level;
        if (state.score > state.best) {
          state.best = state.score;
          saveBest(state.best);
        }
        state.level = 1 + Math.floor(state.score / 400);
      } else {
        state.lives -= 1;
        if (state.lives <= 0) triggerGameOver();
      }
      state.heldIngot = null;
      syncHud();
      return;
    }

    const idx = state.ingots.findIndex((ing) => Math.abs((ing.x + ing.w / 2) - state.tongsX) <= 46);
    if (idx !== -1) {
      state.heldIngot = state.ingots.splice(idx, 1)[0];
    }
  }

  function update(dt) {
    if (state.mode !== "playing") return;

    const speed = 340;
    if (keys.has("ArrowLeft") || keys.has("KeyA")) state.tongsX -= speed * dt;
    if (keys.has("ArrowRight") || keys.has("KeyD")) state.tongsX += speed * dt;
    state.tongsX = Math.max(50, Math.min(canvas.width - 50, state.tongsX));

    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      state.ingots.push({
        x: -90,
        y: CONVEYOR_Y - 26,
        w: 76,
        h: 24,
        speed: 110 + state.level * 18
      });
      state.spawnTimer = Math.max(1.1, 2.5 - state.level * 0.15);
    }

    for (let i = state.ingots.length - 1; i >= 0; i -= 1) {
      const ing = state.ingots[i];
      ing.x += ing.speed * dt;
      if (ing.x > BATH_X - 40) {
        state.ingots.splice(i, 1);
        state.lives -= 1;
        syncHud();
        if (state.lives <= 0) {
          triggerGameOver();
          return;
        }
      }
    }
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#141210";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Conveyor belt
    ctx.fillStyle = "#292524";
    ctx.fillRect(0, CONVEYOR_Y, BATH_X - 20, 22);

    // Oil quench bath
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(BATH_X, CONVEYOR_Y - 12, BATH_W, 92);
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 3;
    ctx.strokeRect(BATH_X, CONVEYOR_Y - 12, BATH_W, 92);
    ctx.fillStyle = "#bae6fd";
    ctx.font = "bold 13px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("OIL QUENCH BATH", BATH_X + BATH_W / 2, CONVEYOR_Y + 38);

    // Ingots on conveyor
    for (const ing of state.ingots) {
      ctx.fillStyle = "#f97316";
      ctx.fillRect(ing.x, ing.y, ing.w, ing.h);
      ctx.strokeStyle = "#fef08a";
      ctx.lineWidth = 2;
      ctx.strokeRect(ing.x, ing.y, ing.w, ing.h);
    }

    // Tongs
    ctx.strokeStyle = "#d6d3d1";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(state.tongsX, 20);
    ctx.lineTo(state.tongsX, 220);
    ctx.stroke();

    ctx.strokeStyle = "#a8a29e";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(state.tongsX - 22, 220);
    ctx.lineTo(state.tongsX - 10, 260);
    ctx.moveTo(state.tongsX + 22, 220);
    ctx.lineTo(state.tongsX + 10, 260);
    ctx.stroke();

    if (state.heldIngot) {
      ctx.fillStyle = "#fb923c";
      ctx.fillRect(state.tongsX - 38, 250, 76, 24);
      ctx.strokeStyle = "#fef08a";
      ctx.lineWidth = 2;
      ctx.strokeRect(state.tongsX - 38, 250, 76, 24);
    }
  }

  function loop(ts) {
    if (!state.lastTime) state.lastTime = ts;
    const dt = Math.min(0.05, (ts - state.lastTime) / 1000);
    state.lastTime = ts;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  window.addEventListener("keydown", (e) => {
    if (["ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
    keys.add(e.code);
    if (e.code === "Space" || e.code === "Enter") handleAction();
  });

  window.addEventListener("keyup", (e) => keys.delete(e.code));

  canvas.addEventListener("mousemove", (e) => {
    if (state.mode !== "playing") return;
    const rect = canvas.getBoundingClientRect();
    state.tongsX = ((e.clientX - rect.left) / rect.width) * canvas.width;
  });

  canvas.addEventListener("click", handleAction);

  btnStart.addEventListener("click", () => {
    if (state.mode === "paused") togglePause();
    else startGame();
  });
  btnPause.addEventListener("click", togglePause);
  btnRestart.addEventListener("click", startGame);

  syncHud();
  requestAnimationFrame(loop);
})();
