'use strict';

(() => {
  const canvas = document.getElementById('bb-canvas');
  const ctx = canvas.getContext('2d');
  const hudLvl = document.getElementById('hud-lvl');
  const hudMoored = document.getElementById('hud-moored');
  const hudHull = document.getElementById('hud-hull');
  const banner = document.getElementById('bb-banner');
  const modal = document.getElementById('bb-modal');

  const keys = {};
  let lvlIdx = 0;
  let boat = { x: 100, y: 260, vx: 0, vy: 0, hull: 100 };
  let buoys = [];
  let shoals = [];
  let harbor = { x: 760, y: 180, w: 110, h: 160 };
  let finished = false;

  function currentAt(x, y) {
    return {
      cx: 18 * Math.sin(y * 0.015 + lvlIdx),
      cy: 16 * Math.cos(x * 0.012 + lvlIdx)
    };
  }

  function loadLevel(idx) {
    lvlIdx = (idx + 10) % 10;
    boat = { x: 90, y: 260, vx: 0, vy: 0, hull: 100 };
    buoys = [
      { x: 320, y: 140 + (lvlIdx * 23) % 180, vx: 0, vy: 0, towed: false, moored: false },
      { x: 520, y: 360 - (lvlIdx * 19) % 160, vx: 0, vy: 0, towed: false, moored: false }
    ];
    shoals = [
      { x: 420, y: 250, r: 34 },
      { x: 630, y: 150 + (lvlIdx * 31) % 200, r: 30 }
    ];
    finished = false;
    banner.classList.add('hidden');
  }

  function update(dt) {
    if (finished) return;
    const thrust = 220;
    if (keys['KeyW'] || keys['ArrowUp']) boat.vy -= thrust * dt;
    if (keys['KeyS'] || keys['ArrowDown']) boat.vy += thrust * dt;
    if (keys['KeyA'] || keys['ArrowLeft']) boat.vx -= thrust * dt;
    if (keys['KeyD'] || keys['ArrowRight']) boat.vx += thrust * dt;

    const cur = currentAt(boat.x, boat.y);
    boat.vx = (boat.vx + cur.cx * dt) * Math.exp(-1.8 * dt);
    boat.vy = (boat.vy + cur.cy * dt) * Math.exp(-1.8 * dt);
    boat.x = Math.max(20, Math.min(canvas.width - 20, boat.x + boat.vx * dt));
    boat.y = Math.max(20, Math.min(canvas.height - 20, boat.y + boat.vy * dt));

    for (const s of shoals) {
      if (Math.hypot(boat.x - s.x, boat.y - s.y) < s.r + 12) {
        boat.hull = Math.max(0, boat.hull - 35 * dt);
      }
    }

    for (const b of buoys) {
      if (b.moored) continue;
      if (!b.towed && Math.hypot(boat.x - b.x, boat.y - b.y) < 32) b.towed = true;
      if (b.towed) {
        const dx = boat.x - b.x;
        const dy = boat.y - b.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d > 48) {
          b.vx += (dx / d) * (d - 48) * 14 * dt;
          b.vy += (dy / d) * (d - 48) * 14 * dt;
        }
      }
      b.vx *= Math.exp(-2.2 * dt);
      b.vy *= Math.exp(-2.2 * dt);
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      if (b.x > harbor.x && b.x < harbor.x + harbor.w && b.y > harbor.y && b.y < harbor.y + harbor.h) {
        b.moored = true;
        b.towed = false;
      }
    }

    const moored = buoys.filter(b => b.moored).length;
    hudLvl.textContent = `${lvlIdx + 1} / 10`;
    hudMoored.textContent = `${moored} / ${buoys.length}`;
    hudHull.textContent = `${Math.round(boat.hull)}%`;

    if (boat.hull <= 0) {
      finished = true;
      banner.innerHTML = `<div style="color:#f43f5e">Hull Breached!</div><div style="font-size:0.95rem;color:#e2e8f0">Press R or Reset</div>`;
      banner.classList.remove('hidden');
    } else if (moored === buoys.length) {
      finished = true;
      banner.innerHTML = `<div>Chart ${lvlIdx + 1} Cleared!</div><div style="font-size:0.95rem;color:#e2e8f0">Click Next Chart</div>`;
      banner.classList.remove('hidden');
    }
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Harbor
    ctx.fillStyle = 'rgba(34, 197, 94, 0.16)';
    ctx.fillRect(harbor.x, harbor.y, harbor.w, harbor.h);
    ctx.strokeStyle = '#22c55e';
    ctx.strokeRect(harbor.x, harbor.y, harbor.w, harbor.h);

    // Shoals
    ctx.fillStyle = '#334155';
    for (const s of shoals) {
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    }

    // Buoys & tow lines
    for (const b of buoys) {
      if (b.towed) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(boat.x, boat.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      ctx.fillStyle = b.moored ? '#22c55e' : '#fbbf24';
      ctx.beginPath(); ctx.arc(b.x, b.y, 10, 0, Math.PI * 2); ctx.fill();
    }

    // Boat
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.arc(boat.x, boat.y, 12, 0, Math.PI * 2); ctx.fill();
  }

  window.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (e.code === 'KeyR') loadLevel(lvlIdx);
    if (e.code === 'KeyH') modal.classList.toggle('hidden');
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });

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
