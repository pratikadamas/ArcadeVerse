(() => {
  "use strict";

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const hudLevel = document.getElementById("hud-level");
  const hudCleaned = document.getElementById("hud-cleaned");
  const hudScore = document.getElementById("hud-score");
  const hudTilt = document.getElementById("hud-tilt");
  const statusBanner = document.getElementById("status-banner");

  const btnHow = document.getElementById("btn-how");
  const btnCloseHow = document.getElementById("btn-close-how");
  const btnPause = document.getElementById("btn-pause");
  const btnRestart = document.getElementById("btn-restart");
  const howModal = document.getElementById("how-modal");

  const STAGE_W = canvas.width;
  const STAGE_H = canvas.height;
  const FACADE_X = 130;
  const FACADE_Y = 56;
  const FACADE_W = 620;
  const FACADE_H = 410;
  const RIG_LEFT_X = FACADE_X + 26;
  const RIG_RIGHT_X = FACADE_X + FACADE_W - 26;
  const MAX_SAFE_DIFF = 72;

  const keys = new Set();
  const activeButtons = new Set();

  const state = {
    level: 1,
    score: 0,
    paused: false,
    leftY: 280,
    rightY: 280,
    p1Offset: 0.22,
    p2Offset: 0.78,
    panes: [],
    totalMarked: 0,
    cleanedCount: 0,
    bannerTimer: 0,
    lastTime: 0
  };

  function showBanner(msg, duration = 2.0) {
    statusBanner.textContent = msg;
    statusBanner.classList.add("visible");
    state.bannerTimer = duration;
  }

  function buildFloor(level) {
    const cols = Math.min(6, 4 + Math.floor((level - 1) / 2));
    const rows = Math.min(5, 3 + Math.floor(level / 2));
    const padX = 24;
    const padY = 22;
    const cellW = (FACADE_W - padX * (cols + 1)) / cols;
    const cellH = (FACADE_H - padY * (rows + 1)) / rows;

    state.panes = [];
    state.totalMarked = 0;
    state.cleanedCount = 0;

    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const marked = ((r + c + level) % 2 === 0) || (level > 2 && r === 0);
        const pane = {
          x: FACADE_X + padX + c * (cellW + padX),
          y: FACADE_Y + padY + r * (cellH + padY),
          w: cellW,
          h: cellH,
          marked,
          cleaned: false,
          progress: 0
        };
        if (marked) state.totalMarked += 1;
        state.panes.push(pane);
      }
    }

    state.leftY = FACADE_Y + FACADE_H - 60;
    state.rightY = FACADE_Y + FACADE_H - 60;
    state.p1Offset = 0.22;
    state.p2Offset = 0.78;
    showBanner("Floor " + level + ": Wash all marked panes!");
    syncHud();
  }

  function syncHud() {
    hudLevel.textContent = String(state.level);
    hudCleaned.textContent = state.cleanedCount + "/" + state.totalMarked;
    hudScore.textContent = String(state.score);
    const angle = Math.round(Math.atan2(state.rightY - state.leftY, RIG_RIGHT_X - RIG_LEFT_X) * (180 / Math.PI));
    hudTilt.textContent = angle + " deg";
  }

  function isPressed(code, actionName) {
    return keys.has(code) || activeButtons.has(actionName);
  }

  function getPlayerCoords(offset) {
    const x = RIG_LEFT_X + (RIG_RIGHT_X - RIG_LEFT_X) * offset;
    const y = state.leftY + (state.rightY - state.leftY) * offset;
    return { x, y };
  }

  function washAt(playerPos, dt) {
    const reach = 42;
    for (const pane of state.panes) {
      if (!pane.marked || pane.cleaned) continue;
      const cx = pane.x + pane.w / 2;
      const cy = pane.y + pane.h / 2;
      const dx = Math.abs(playerPos.x - cx);
      const dy = Math.abs(playerPos.y - 22 - cy);
      if (dx <= pane.w / 2 + reach && dy <= pane.h / 2 + reach) {
        pane.progress = Math.min(1, pane.progress + dt * 1.9);
        if (pane.progress >= 1) {
          pane.cleaned = true;
          state.cleanedCount += 1;
          state.score += 100 * state.level;
          syncHud();
          if (state.cleanedCount >= state.totalMarked) {
            state.level += 1;
            state.score += 250;
            buildFloor(state.level);
          }
        }
      }
    }
  }

  function update(dt) {
    if (state.paused) return;

    if (state.bannerTimer > 0) {
      state.bannerTimer = Math.max(0, state.bannerTimer - dt);
      if (state.bannerTimer === 0) {
        statusBanner.classList.remove("visible");
      }
    }

    const winchSpeed = 135;
    const walkSpeed = 0.48;
    const minY = FACADE_Y + 32;
    const maxY = FACADE_Y + FACADE_H - 12;

    if (isPressed("KeyW", "p1-up")) state.leftY -= winchSpeed * dt;
    if (isPressed("KeyS", "p1-down")) state.leftY += winchSpeed * dt;
    if (isPressed("ArrowUp", "p2-up")) state.rightY -= winchSpeed * dt;
    if (isPressed("ArrowDown", "p2-down")) state.rightY += winchSpeed * dt;

    state.leftY = Math.max(minY, Math.min(maxY, state.leftY));
    state.rightY = Math.max(minY, Math.min(maxY, state.rightY));

    if (isPressed("KeyA", "p1-left")) state.p1Offset -= walkSpeed * dt;
    if (isPressed("KeyD", "p1-right")) state.p1Offset += walkSpeed * dt;
    if (isPressed("ArrowLeft", "p2-left")) state.p2Offset -= walkSpeed * dt;
    if (isPressed("ArrowRight", "p2-right")) state.p2Offset += walkSpeed * dt;

    const diff = state.rightY - state.leftY;
    if (Math.abs(diff) > MAX_SAFE_DIFF) {
      const slide = Math.sign(diff) * 0.25 * dt;
      state.p1Offset += slide;
      state.p2Offset += slide;
      showBanner("Rig tilted! Level both cables!", 0.6);
    }

    state.p1Offset = Math.max(0.06, Math.min(0.94, state.p1Offset));
    state.p2Offset = Math.max(0.06, Math.min(0.94, state.p2Offset));

    const p1 = getPlayerCoords(state.p1Offset);
    const p2 = getPlayerCoords(state.p2Offset);

    if (isPressed("KeyE", "p1-wash")) washAt(p1, dt);
    if (isPressed("Enter", "p2-wash")) washAt(p2, dt);

    syncHud();
  }

  function draw() {
    ctx.clearRect(0, 0, STAGE_W, STAGE_H);

    // Sky & building facade
    ctx.fillStyle = "#0b192c";
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);

    ctx.fillStyle = "#1e293b";
    ctx.fillRect(FACADE_X, FACADE_Y, FACADE_W, FACADE_H);
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 3;
    ctx.strokeRect(FACADE_X, FACADE_Y, FACADE_W, FACADE_H);

    // Window panes
    for (const pane of state.panes) {
      if (!pane.marked) {
        ctx.fillStyle = "#0f172a";
      } else if (pane.cleaned) {
        ctx.fillStyle = "#38bdf8";
      } else {
        ctx.fillStyle = "#64748b";
      }
      ctx.fillRect(pane.x, pane.y, pane.w, pane.h);

      if (pane.marked && !pane.cleaned) {
        ctx.fillStyle = "rgba(245, 158, 11, 0.35)";
        ctx.fillRect(pane.x + 6, pane.y + 6, pane.w - 12, pane.h - 12);
        if (pane.progress > 0) {
          ctx.fillStyle = "rgba(52, 211, 153, 0.65)";
          ctx.fillRect(pane.x, pane.y + pane.h - 6, pane.w * pane.progress, 6);
        }
      }

      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 2;
      ctx.strokeRect(pane.x, pane.y, pane.w, pane.h);
    }

    // Winch cables
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(RIG_LEFT_X, 14);
    ctx.lineTo(RIG_LEFT_X, state.leftY);
    ctx.moveTo(RIG_RIGHT_X, 14);
    ctx.lineTo(RIG_RIGHT_X, state.rightY);
    ctx.stroke();

    // Suspended platform
    ctx.strokeStyle = Math.abs(state.rightY - state.leftY) > MAX_SAFE_DIFF ? "#f87171" : "#e2e8f0";
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(RIG_LEFT_X, state.leftY);
    ctx.lineTo(RIG_RIGHT_X, state.rightY);
    ctx.stroke();

    // Workers
    const p1 = getPlayerCoords(state.p1Offset);
    const p2 = getPlayerCoords(state.p2Offset);

    drawWorker(p1.x, p1.y, "#38bdf8", "P1");
    drawWorker(p2.x, p2.y, "#f59e0b", "P2");
  }

  function drawWorker(x, y, color, label) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y - 18, 12, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 10px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, x, y - 18);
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
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
      e.preventDefault();
    }
    keys.add(e.code);
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
  });

  document.querySelectorAll("[data-action]").forEach((btn) => {
    const action = btn.getAttribute("data-action");
    const start = () => activeButtons.add(action);
    const end = () => activeButtons.delete(action);
    btn.addEventListener("mousedown", start);
    btn.addEventListener("mouseup", end);
    btn.addEventListener("mouseleave", end);
    btn.addEventListener("touchstart", (e) => { e.preventDefault(); start(); }, { passive: false });
    btn.addEventListener("touchend", end);
  });

  btnPause.addEventListener("click", () => {
    state.paused = !state.paused;
    btnPause.textContent = state.paused ? "Resume" : "Pause";
    showBanner(state.paused ? "Paused" : "Resumed", 1.2);
  });

  btnRestart.addEventListener("click", () => {
    state.level = 1;
    state.score = 0;
    state.paused = false;
    btnPause.textContent = "Pause";
    buildFloor(1);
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

  buildFloor(1);
  requestAnimationFrame(loop);
})();
