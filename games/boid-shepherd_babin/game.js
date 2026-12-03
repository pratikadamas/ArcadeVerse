'use strict';

(() => {
  const canvas = document.getElementById('bs-canvas');
  const ctx = canvas.getContext('2d');

  const hudLvl = document.getElementById('hud-lvl');
  const hudPenned = document.getElementById('hud-penned');
  const hudAlive = document.getElementById('hud-alive');
  const banner = document.getElementById('bs-banner');
  const modal = document.getElementById('bs-modal');

  let lvlIdx = 0;
  let boids = [];
  let wolves = [];
  let walls = [];
  let pen = { x: 760, y: 200, w: 120, h: 140 };
  let whistle = { active: false, mode: 'repel', x: 0, y: 0 };
  let finished = false;

  function loadLevel(idx) {
    lvlIdx = (idx + 10) % 10;
    boids = Array.from({ length: 80 }, () => ({
      x: 80 + Math.random() * 140,
      y: 160 + Math.random() * 220,
      vx: (Math.random() - 0.5) * 40,
      vy: (Math.random() - 0.5) * 40,
      penned: false,
      dead: false
    }));

    walls = [
      { x: 420, y: 0, w: 28, h: 180 + (lvlIdx % 3) * 20 },
      { x: 420, y: 340 - (lvlIdx % 3) * 20, w: 28, h: 220 }
    ];

    const wolfCount = 1 + Math.floor(lvlIdx / 3);
    wolves = Array.from({ length: wolfCount }, (_, i) => ({
      x: 560 + i * 70,
      y: 120 + i * 150,
      vx: 0,
      vy: 0
    }));

    finished = false;
    banner.classList.add('hidden');
  }

  function update(dt) {
    if (finished) return;

    for (const b of boids) {
      if (b.dead || b.penned) continue;

      let sx = 0, sy = 0, ax = 0, ay = 0, cx = 0, cy = 0, count = 0;
      for (const o of boids) {
        if (o === b || o.dead || o.penned) continue;
        const dx = o.x - b.x;
        const dy = o.y - b.y;
        const d = Math.hypot(dx, dy);
        if (d < 46 && d > 0) {
          count++;
          ax += o.vx; ay += o.vy;
          cx += o.x; cy += o.y;
          if (d < 18) {
            sx -= dx / d;
            sy -= dy / d;
          }
        }
      }

      if (count > 0) {
        b.vx += ((ax / count - b.vx) * 0.6 + (cx / count - b.x) * 0.4 + sx * 45) * dt;
        b.vy += ((ay / count - b.vy) * 0.6 + (cy / count - b.y) * 0.4 + sy * 45) * dt;
      }

      // Whistle force
      if (whistle.active) {
        const dx = b.x - whistle.x;
        const dy = b.y - whistle.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d < 170) {
          const dir = whistle.mode === 'repel' ? 1 : -1;
          b.vx += (dx / d) * dir * 240 * dt;
          b.vy += (dy / d) * dir * 240 * dt;
        }
      }

      // Clamp speed
      const sp = Math.hypot(b.vx, b.vy) || 1;
      const maxSp = 115;
      if (sp > maxSp) {
        b.vx = (b.vx / sp) * maxSp;
        b.vy = (b.vy / sp) * maxSp;
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;

      if (b.x < 12) { b.x = 12; b.vx *= -1; }
      if (b.x > canvas.width - 12) { b.x = canvas.width - 12; b.vx *= -1; }
      if (b.y < 12) { b.y = 12; b.vy *= -1; }
      if (b.y > canvas.height - 12) { b.y = canvas.height - 12; b.vy *= -1; }

      for (const w of walls) {
        if (b.x > w.x && b.x < w.x + w.w && b.y > w.y && b.y < w.y + w.h) {
          b.vx *= -1;
          b.x += b.vx * dt * 2;
        }
      }

      if (b.x > pen.x && b.x < pen.x + pen.w && b.y > pen.y && b.y < pen.y + pen.h) {
        b.penned = true;
      }
    }

    // Wolves
    for (const wf of wolves) {
      let target = null, bestD = 9999;
      for (const b of boids) {
        if (b.dead || b.penned) continue;
        const d = Math.hypot(b.x - wf.x, b.y - wf.y);
        if (d < bestD) { bestD = d; target = b; }
      }
      if (target) {
        const dx = target.x - wf.x;
        const dy = target.y - wf.y;
        const d = Math.hypot(dx, dy) || 1;
        wf.vx = (dx / d) * 62;
        wf.vy = (dy / d) * 62;
        if (d < 12) target.dead = true;
      }
      if (whistle.active && whistle.mode === 'repel') {
        const dx = wf.x - whistle.x;
        const dy = wf.y - whistle.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d < 150) {
          wf.vx += (dx / d) * 180;
          wf.vy += (dy / d) * 180;
        }
      }
      wf.x = Math.max(20, Math.min(canvas.width - 20, wf.x + wf.vx * dt));
      wf.y = Math.max(20, Math.min(canvas.height - 20, wf.y + wf.vy * dt));
    }

    const penned = boids.filter(b => b.penned).length;
    const alive = boids.filter(b => !b.dead).length;
    hudLvl.textContent = `${lvlIdx + 1} / 10`;
    hudPenned.textContent = `${penned} / ${alive}`;
    hudAlive.textContent = String(alive);

    if (penned > 0 && penned === alive) {
      finished = true;
      banner.innerHTML = `<div>Pasture ${lvlIdx + 1} Complete!</div><div style="font-size:0.95rem;color:#ecfdf5">Flock Saved: ${alive}/80 — Click Next</div>`;
      banner.classList.remove('hidden');
    }
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Pen
    ctx.fillStyle = 'rgba(74, 222, 128, 0.14)';
    ctx.fillRect(pen.x, pen.y, pen.w, pen.h);
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 2;
    ctx.strokeRect(pen.x, pen.y, pen.w, pen.h);

    // Walls
    ctx.fillStyle = '#334155';
    for (const w of walls) ctx.fillRect(w.x, w.y, w.w, w.h);

    // Whistle ripple
    if (whistle.active) {
      ctx.strokeStyle = whistle.mode === 'repel' ? 'rgba(251, 191, 36, 0.6)' : 'rgba(56, 189, 248, 0.6)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(whistle.x, whistle.y, 45 + (performance.now() * 0.15) % 90, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Boids
    for (const b of boids) {
      if (b.dead) continue;
      ctx.fillStyle = b.penned ? '#4ade80' : '#f8fafc';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Wolves
    ctx.fillStyle = '#f43f5e';
    for (const wf of wolves) {
      ctx.beginPath();
      ctx.arc(wf.x, wf.y, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function setWhistle(e, active, mode) {
    const rect = canvas.getBoundingClientRect();
    whistle.x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    whistle.y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    whistle.active = active;
    if (mode) whistle.mode = mode;
  }

  canvas.addEventListener('mousedown', e => setWhistle(e, true, e.button === 2 ? 'attract' : 'repel'));
  canvas.addEventListener('mousemove', e => { if (whistle.active) setWhistle(e, true); });
  window.addEventListener('mouseup', () => { whistle.active = false; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  window.addEventListener('keydown', e => {
    if (e.code === 'KeyR') loadLevel(lvlIdx);
    if (e.code === 'KeyH') modal.classList.toggle('hidden');
  });

  document.getElementById('btn-prev').addEventListener('click', () => loadLevel(lvlIdx - 1));
  document.getElementById('btn-next').addEventListener('click', () => loadLevel(lvlIdx + 1));
  document.getElementById('btn-reset').addEventListener('click', () => loadLevel(lvlIdx));
  document.getElementById('btn-help').addEventListener('click', () => modal.classList.remove('hidden'));
  document.getElementById('btn-close-help').addEventListener('click', () => modal.classList.add('hidden'));

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  loadLevel(0);
  requestAnimationFrame(loop);
})();
