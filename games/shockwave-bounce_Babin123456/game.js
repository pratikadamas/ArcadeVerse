(() => {
  const canvas = document.getElementById('sb-canvas');
  const ctx = canvas.getContext('2d');
  const levelEl = document.getElementById('sb-level');
  const bellsEl = document.getElementById('sb-bells');
  const pulsesEl = document.getElementById('sb-pulses');
  const scoreEl = document.getElementById('sb-score');
  const fxBtn = document.getElementById('sb-fx-btn');
  const modal = document.getElementById('sb-modal');

  let level = 1;
  let pulses = 0;
  let score = 0;
  let fxEnabled = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let orbs = [];
  let bells = [];
  let rings = [];
  let lastTime = performance.now();

  function loadArena(lvl) {
    level = lvl;
    orbs = Array.from({ length: Math.min(4, 1 + Math.floor(lvl / 3)) }, (_, i) => ({
      x: 160 + i * 180,
      y: 230,
      vx: (i % 2 === 0 ? 1 : -1) * (90 + lvl * 8),
      vy: (i % 2 === 0 ? -1 : 1) * (70 + lvl * 6),
      r: 12
    }));
    const bellCount = 3 + lvl;
    bells = Array.from({ length: bellCount }, (_, i) => {
      const angle = (i / bellCount) * Math.PI * 2;
      return {
        x: canvas.width / 2 + Math.cos(angle) * (170 + (i % 2) * 75),
        y: canvas.height / 2 + Math.sin(angle) * (115 + (i % 2) * 35),
        r: 16,
        lit: false
      };
    });
    rings = [];
    updateHUD();
  }

  function emitPulse(x, y) {
    pulses += 1;
    rings.push({ x, y, r: 8, maxR: 190, alpha: 1 });
    orbs.forEach((o) => {
      const dx = o.x - x;
      const dy = o.y - y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1 && dist < 210) {
        const kick = (1 - dist / 210) * 340;
        o.vx += (dx / dist) * kick;
        o.vy += (dy / dist) * kick;
      }
    });
    updateHUD();
  }

  function updateHUD() {
    const left = bells.filter((b) => !b.lit).length;
    levelEl.textContent = `${level} / 10`;
    bellsEl.textContent = `${left}`;
    pulsesEl.textContent = `${pulses}`;
    scoreEl.textContent = `${score}`;
  }

  function update(dt) {
    orbs.forEach((o) => {
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.vx *= Math.pow(0.92, dt);
      o.vy *= Math.pow(0.92, dt);

      if (o.x - o.r < 12) { o.x = 12 + o.r; o.vx = Math.abs(o.vx); }
      if (o.x + o.r > canvas.width - 12) { o.x = canvas.width - 12 - o.r; o.vx = -Math.abs(o.vx); }
      if (o.y - o.r < 12) { o.y = 12 + o.r; o.vy = Math.abs(o.vy); }
      if (o.y + o.r > canvas.height - 12) { o.y = canvas.height - 12 - o.r; o.vy = -Math.abs(o.vy); }

      bells.forEach((b) => {
        if (!b.lit && Math.hypot(o.x - b.x, o.y - b.y) < o.r + b.r) {
          b.lit = true;
          score += 100 * level;
          updateHUD();
        }
      });
    });

    for (let i = rings.length - 1; i >= 0; i -= 1) {
      const r = rings[i];
      r.r += 340 * dt;
      r.alpha = Math.max(0, 1 - r.r / r.maxR);
      if (r.r >= r.maxR) rings.splice(i, 1);
    }

    if (bells.every((b) => b.lit)) {
      loadArena(level >= 10 ? 1 : level + 1);
    }
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (fxEnabled) {
      rings.forEach((r) => {
        ctx.strokeStyle = `rgba(56, 189, 248, ${r.alpha})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.stroke();
      });
    }

    bells.forEach((b) => {
      ctx.fillStyle = b.lit ? '#34d399' : '#f59e0b';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    });

    orbs.forEach((o) => {
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    emitPulse(x, y);
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === ' ') {
      e.preventDefault();
      emitPulse(canvas.width / 2, canvas.height / 2);
    }
    if (e.key === 'Escape') modal.hidden = true;
  });

  fxBtn.textContent = fxEnabled ? 'FX: On' : 'FX: Reduced';
  fxBtn.addEventListener('click', () => {
    fxEnabled = !fxEnabled;
    fxBtn.textContent = fxEnabled ? 'FX: On' : 'FX: Reduced';
  });
  document.getElementById('sb-restart-btn').addEventListener('click', () => loadArena(1));
  document.getElementById('sb-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('sb-close-modal').addEventListener('click', () => { modal.hidden = true; });

  loadArena(1);
  requestAnimationFrame(loop);
})();
