(function () {
  "use strict";

  const STORAGE_KEY = "arcadeverse_fix_critical_full_screen_blur_inactive_overlay_r_best";
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const hudScore = document.getElementById("hud-score");
  const hudBest = document.getElementById("hud-best");
  const hudLevel = document.getElementById("hud-level");
  const hudLives = document.getElementById("hud-lives");
  const finalScore = document.getElementById("final-score");
  const finalBest = document.getElementById("final-best");
  const finalLevel = document.getElementById("final-level");

  const overlayStart = document.getElementById("overlay-start");
  const overlayPause = document.getElementById("overlay-pause");
  const overlayGameOver = document.getElementById("overlay-gameover");

  const W = canvas.width;
  const H = canvas.height;
  const ACCENT = "#34d399";

  const state = {
    mode: "start",
    score: 0,
    best: 0,
    level: 1,
    lives: 3,
    combo: 0,
    pulseCooldown: 0,
    spawnTimer: 0,
    elapsed: 0,
    shake: 0,
    wind: 0,
    rafId: null,
    lastTime: 0,
    player: {
      x: W / 2,
      y: H - 72,
      vx: 0,
      vy: 0,
      radius: 18,
      speed: 320,
      invuln: 0
    },
    targets: [],
    hazards: [],
    particles: [],
    keys: new Set()
  };

  try {
    state.best = parseInt(localStorage.getItem(STORAGE_KEY) || "0", 10) || 0;
  } catch (_) {
    state.best = 0;
  }

  function saveBest() {
    if (state.score > state.best) {
      state.best = state.score;
      try {
        localStorage.setItem(STORAGE_KEY, String(state.best));
      } catch (_) {}
    }
  }

  function setOverlay(el, show) {
    if (!el) return;
    el.classList.toggle("active", show);
    el.setAttribute("aria-hidden", show ? "false" : "true");
  }

  function updateHud() {
    hudScore.textContent = String(state.score);
    hudBest.textContent = String(state.best);
    hudLevel.textContent = String(state.level);
    hudLives.textContent = String(state.lives);
  }

  function emitParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 60 + Math.random() * 190;
      state.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7,
        size: 2 + Math.random() * 4,
        color
      });
    }
  }

  function spawnEntities() {
    const levelFactor = 1 + (state.level - 1) * 0.14;
    if (Math.random() < 0.62) {
      state.targets.push({
        x: 42 + Math.random() * (W - 84),
        y: -24,
        vy: (95 + Math.random() * 75) * levelFactor,
        radius: 14,
        points: 100,
        phase: Math.random() * Math.PI * 2
      });
    } else {
      state.hazards.push({
        x: 42 + Math.random() * (W - 84),
        y: -28,
        vx: (Math.random() - 0.5) * 80 * levelFactor,
        vy: (125 + Math.random() * 95) * levelFactor,
        size: 22 + Math.random() * 14,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 4
      });
    }
  }

  function triggerPulse() {
    if (state.mode !== "playing" || state.pulseCooldown > 0) return;
    state.pulseCooldown = 1.6;
    emitParticles(state.player.x, state.player.y, ACCENT, 18);
    const radius = 145;
    for (let i = state.hazards.length - 1; i >= 0; i--) {
      const h = state.hazards[i];
      const d = Math.hypot(h.x - state.player.x, h.y - state.player.y);
      if (d < radius) {
        emitParticles(h.x, h.y, "#f43f5e", 10);
        state.hazards.splice(i, 1);
        state.score += 35;
      }
    }
    saveBest();
    updateHud();
  }

  function resetRun() {
    state.score = 0;
    state.level = 1;
    state.lives = 3;
    state.combo = 0;
    state.pulseCooldown = 0;
    state.spawnTimer = 0.2;
    state.elapsed = 0;
    state.shake = 0;
    state.wind = 0;
    state.player.x = W / 2;
    state.player.y = H - 72;
    state.player.vx = 0;
    state.player.vy = 0;
    state.player.invuln = 0;
    state.targets = [];
    state.hazards = [];
    state.particles = [];
    updateHud();
  }

  function startGame() {
    resetRun();
    state.mode = "playing";
    setOverlay(overlayStart, false);
    setOverlay(overlayPause, false);
    setOverlay(overlayGameOver, false);
    state.lastTime = performance.now();
    loop(state.lastTime);
  }

  function togglePause() {
    if (state.mode === "playing") {
      state.mode = "paused";
      setOverlay(overlayPause, true);
    } else if (state.mode === "paused") {
      state.mode = "playing";
      setOverlay(overlayPause, false);
      state.lastTime = performance.now();
      loop(state.lastTime);
    }
  }

  function endGame() {
    state.mode = "gameover";
    saveBest();
    updateHud();
    finalScore.textContent = String(state.score);
    finalBest.textContent = String(state.best);
    finalLevel.textContent = String(state.level);
    setOverlay(overlayGameOver, true);
  }

  function step(dt) {
    state.elapsed += dt;
    state.level = 1 + Math.floor(state.score / 750);
    state.wind = Math.sin(state.elapsed * 0.55) * (12 + state.level * 3);
    if (state.pulseCooldown > 0) state.pulseCooldown = Math.max(0, state.pulseCooldown - dt);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 20);
    if (state.player.invuln > 0) state.player.invuln = Math.max(0, state.player.invuln - dt);

    let mx = 0;
    let my = 0;
    if (state.keys.has("ArrowLeft") || state.keys.has("KeyA")) mx -= 1;
    if (state.keys.has("ArrowRight") || state.keys.has("KeyD")) mx += 1;
    if (state.keys.has("ArrowUp") || state.keys.has("KeyW")) my -= 1;
    if (state.keys.has("ArrowDown") || state.keys.has("KeyS")) my += 1;
    if (mx !== 0 && my !== 0) {
      mx *= 0.7071;
      my *= 0.7071;
    }

    state.player.x += (mx * state.player.speed + state.wind * 0.25) * dt;
    state.player.y += my * state.player.speed * dt;
    state.player.x = Math.max(26, Math.min(W - 26, state.player.x));
    state.player.y = Math.max(46, Math.min(H - 28, state.player.y));

    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnEntities();
      state.spawnTimer = Math.max(0.28, 0.85 - (state.level - 1) * 0.06);
    }

    for (let i = state.targets.length - 1; i >= 0; i--) {
      const t = state.targets[i];
      t.phase += dt * 3;
      t.y += t.vy * dt;
      t.x += Math.sin(t.phase) * 28 * dt;

      if (Math.hypot(t.x - state.player.x, t.y - state.player.y) < t.radius + state.player.radius) {
        state.combo += 1;
        state.score += t.points + Math.min(100, state.combo * 10);
        emitParticles(t.x, t.y, ACCENT, 12);
        state.targets.splice(i, 1);
        saveBest();
        updateHud();
        continue;
      }
      if (t.y > H + 30) {
        state.combo = 0;
        state.targets.splice(i, 1);
      }
    }

    for (let i = state.hazards.length - 1; i >= 0; i--) {
      const h = state.hazards[i];
      h.x += (h.vx + state.wind * 0.3) * dt;
      h.y += h.vy * dt;
      h.rot += h.vrot * dt;
      if (h.x < 20 || h.x > W - 20) h.vx *= -1;

      const hit = Math.hypot(h.x - state.player.x, h.y - state.player.y) < h.size * 0.55 + state.player.radius;
      if (hit && state.player.invuln <= 0) {
        state.lives -= 1;
        state.combo = 0;
        state.shake = 10;
        state.player.invuln = 1.15;
        emitParticles(state.player.x, state.player.y, "#f43f5e", 18);
        state.hazards.splice(i, 1);
        updateHud();
        if (state.lives <= 0) {
          endGame();
          return;
        }
        continue;
      }
      if (h.y > H + 40) state.hazards.splice(i, 1);
    }

    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 120 * dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
  }

  function draw() {
    ctx.save();
    if (state.shake > 0) {
      ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    }

    ctx.fillStyle = "#060912";
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 0; y <= H; y += 60) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    for (const t of state.targets) {
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.fillStyle = ACCENT;
      ctx.shadowColor = ACCENT;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(0, 0, t.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#020617";
      ctx.beginPath();
      ctx.arc(0, 0, t.radius * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const h of state.hazards) {
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.rotate(h.rot);
      ctx.fillStyle = "#f43f5e";
      ctx.fillRect(-h.size / 2, -h.size / 2, h.size, h.size);
      ctx.strokeStyle = "#ffe4e6";
      ctx.lineWidth = 2;
      ctx.strokeRect(-h.size / 2, -h.size / 2, h.size, h.size);
      ctx.restore();
    }

    ctx.save();
    ctx.translate(state.player.x, state.player.y);
    if (state.player.invuln > 0 && Math.floor(state.player.invuln * 14) % 2 === 0) {
      ctx.globalAlpha = 0.45;
    }
    ctx.fillStyle = ACCENT;
    ctx.beginPath();
    ctx.moveTo(0, -state.player.radius - 4);
    ctx.lineTo(state.player.radius, state.player.radius);
    ctx.lineTo(-state.player.radius, state.player.radius);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = "rgba(248, 250, 252, 0.72)";
    ctx.font = "600 13px system-ui, sans-serif";
    ctx.fillText("Combo x" + Math.max(1, state.combo), 16, 26);
    ctx.fillText(
      state.pulseCooldown > 0 ? "Pulse: " + state.pulseCooldown.toFixed(1) + "s" : "Pulse: READY [Space]",
      110,
      26
    );
    ctx.restore();
  }

  function loop(now) {
    if (state.mode !== "playing") return;
    const dt = Math.min(0.05, Math.max(0, (now - state.lastTime) / 1000));
    state.lastTime = now;
    step(dt);
    draw();
    state.rafId = requestAnimationFrame(loop);
  }

  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    state.keys.add(e.code);
    if (e.code === "Space") triggerPulse();
    if (e.code === "KeyP") togglePause();
    if (e.code === "KeyR" && state.mode !== "start") startGame();
  });

  window.addEventListener("keyup", (e) => state.keys.delete(e.code));

  canvas.addEventListener("pointerdown", () => triggerPulse());

  document.getElementById("btn-start").addEventListener("click", startGame);
  document.getElementById("btn-retry").addEventListener("click", startGame);
  document.getElementById("btn-restart").addEventListener("click", startGame);
  document.getElementById("btn-pause-restart").addEventListener("click", startGame);
  document.getElementById("btn-pause").addEventListener("click", togglePause);
  document.getElementById("btn-resume").addEventListener("click", togglePause);

  document.querySelectorAll(".touch-btn").forEach((btn) => {
    const dir = btn.dataset.dir;
    const map = { left: "ArrowLeft", right: "ArrowRight", up: "ArrowUp", down: "ArrowDown" };
    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (dir === "action") triggerPulse();
      else state.keys.add(map[dir]);
    });
    btn.addEventListener("pointerup", () => {
      if (map[dir]) state.keys.delete(map[dir]);
    });
    btn.addEventListener("pointerleave", () => {
      if (map[dir]) state.keys.delete(map[dir]);
    });
  });

  updateHud();
  draw();
})();
