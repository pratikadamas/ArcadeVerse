'use strict';

(() => {
  const canvas = document.getElementById('rc-canvas');
  const ctx = canvas.getContext('2d');
  const hudLvl = document.getElementById('hud-lvl');
  const hudBaffles = document.getElementById('hud-baffles');
  const hudSig = document.getElementById('hud-sig');
  const banner = document.getElementById('rc-banner');
  const modal = document.getElementById('rc-modal');

  let lvlIdx = 0;
  let baffles = [];
  let maxBaffles = 3;
  let emitter = { x: 80, y: 250, dx: 1, dy: 0 };
  let receiver = { x: 760, y: 250, r: 22 };
  let walls = [];
  let solved = false;

  function loadLevel(idx) {
    lvlIdx = (idx + 12) % 12;
    baffles = [];
    maxBaffles = 3 + Math.floor(lvlIdx / 4);
    emitter = { x: 80, y: 120 + (lvlIdx * 30) % 260, dx: 1, dy: 0 };
    receiver = { x: 760, y: 380 - (lvlIdx * 25) % 240, r: 24 };
    walls = [
      { x1: 420, y1: 120, x2: 420, y2: 380 }
    ];
    solved = false;
    banner.classList.add('hidden');
    traceAndDraw();
  }

  function intersectSeg(ox, oy, dx, dy, x1, y1, x2, y2) {
    const rx = dx, ry = dy;
    const sx = x2 - x1, sy = y2 - y1;
    const denom = rx * sy - ry * sx;
    if (Math.abs(denom) < 1e-9) return null;
    const t = ((x1 - ox) * sy - (y1 - oy) * sx) / denom;
    const u = ((x1 - ox) * ry - (y1 - oy) * rx) / denom;
    if (t > 1e-3 && u >= 0 && u <= 1) return { t, x: ox + t * rx, y: oy + t * ry, sx, sy };
    return null;
  }

  function traceAndDraw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Walls
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 8;
    for (const w of walls) {
      ctx.beginPath(); ctx.moveTo(w.x1, w.y1); ctx.lineTo(w.x2, w.y2); ctx.stroke();
    }

    // Ray trace
    let ox = emitter.x, oy = emitter.y, dx = emitter.dx, dy = emitter.dy;
    let hitReceiver = false;
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(ox, oy);

    for (let b = 0; b < 8; b++) {
      let best = null;
      for (const w of walls) {
        const hit = intersectSeg(ox, oy, dx, dy, w.x1, w.y1, w.x2, w.y2);
        if (hit && (!best || hit.t < best.t)) best = { ...hit, type: 'wall' };
      }
      for (const bf of baffles) {
        const x1 = bf.x - Math.cos(bf.ang) * 32, y1 = bf.y - Math.sin(bf.ang) * 32;
        const x2 = bf.x + Math.cos(bf.ang) * 32, y2 = bf.y + Math.sin(bf.ang) * 32;
        const hit = intersectSeg(ox, oy, dx, dy, x1, y1, x2, y2);
        if (hit && (!best || hit.t < best.t)) best = { ...hit, type: 'baffle' };
      }

      // Check receiver circle
      const toRx = receiver.x - ox, toRy = receiver.y - oy;
      const proj = toRx * dx + toRy * dy;
      if (proj > 0 && (!best || proj < best.t)) {
        const dist = Math.hypot(toRx - proj * dx, toRy - proj * dy);
        if (dist <= receiver.r) {
          ctx.lineTo(ox + proj * dx, oy + proj * dy);
          hitReceiver = true;
          break;
        }
      }

      if (!best) {
        ctx.lineTo(ox + dx * 1200, oy + dy * 1200);
        break;
      }
      ctx.lineTo(best.x, best.y);
      if (best.type === 'wall') break;

      const len = Math.hypot(best.sx, best.sy) || 1;
      const nx = -best.sy / len, ny = best.sx / len;
      const dot = dx * nx + dy * ny;
      dx = dx - 2 * dot * nx;
      dy = dy - 2 * dot * ny;
      ox = best.x; oy = best.y;
    }
    ctx.stroke();

    // Baffles
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    for (const bf of baffles) {
      ctx.beginPath();
      ctx.moveTo(bf.x - Math.cos(bf.ang) * 32, bf.y - Math.sin(bf.ang) * 32);
      ctx.lineTo(bf.x + Math.cos(bf.ang) * 32, bf.y + Math.sin(bf.ang) * 32);
      ctx.stroke();
    }

    // Emitter & Receiver
    ctx.fillStyle = '#f97316';
    ctx.beginPath(); ctx.arc(emitter.x, emitter.y, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = hitReceiver ? '#22c55e' : '#06b6d4';
    ctx.beginPath(); ctx.arc(receiver.x, receiver.y, receiver.r, 0, Math.PI * 2); ctx.fill();

    hudLvl.textContent = `${lvlIdx + 1} / 12`;
    hudBaffles.textContent = `${baffles.length} / ${maxBaffles}`;
    hudSig.textContent = hitReceiver ? '100%' : '0%';

    if (hitReceiver && !solved) {
      solved = true;
      banner.innerHTML = `<div>Acoustic Link Established!</div><div style="font-size:0.95rem;color:#f8fafc">Click Next Canyon</div>`;
      banner.classList.remove('hidden');
    }
  }

  canvas.addEventListener('click', e => {
    const rect = canvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const my = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const existing = baffles.find(b => Math.hypot(b.x - mx, b.y - my) < 28);
    if (existing) {
      existing.ang += Math.PI / 12;
    } else if (baffles.length < maxBaffles) {
      baffles.push({ x: mx, y: my, ang: Math.PI / 4 });
    }
    traceAndDraw();
  });

  canvas.addEventListener('contextmenu', e => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const my = ((e.clientY - rect.top) / rect.height) * canvas.height;
    baffles = baffles.filter(b => Math.hypot(b.x - mx, b.y - my) >= 28);
    traceAndDraw();
  });

  document.getElementById('btn-prev').addEventListener('click', () => loadLevel(lvlIdx - 1));
  document.getElementById('btn-next').addEventListener('click', () => loadLevel(lvlIdx + 1));
  document.getElementById('btn-reset').addEventListener('click', () => loadLevel(lvlIdx));
  document.getElementById('btn-help').addEventListener('click', () => modal.classList.remove('hidden'));
  document.getElementById('btn-close-help').addEventListener('click', () => modal.classList.add('hidden'));

  loadLevel(0);
})();
