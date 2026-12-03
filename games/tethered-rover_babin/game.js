'use strict';

(() => {
  const canvas = document.getElementById('tr-canvas');
  const ctx = canvas.getContext('2d');

  const hudLevel = document.getElementById('hud-level');
  const hudSamples = document.getElementById('hud-samples');
  const hudTension = document.getElementById('hud-tension');
  const banner = document.getElementById('tr-banner');
  const modal = document.getElementById('tr-modal');

  const keys = {};
  let levelIdx = 0;
  let anchors = [];
  let samples = [];
  let rover = { x: 450, y: 120, px: 450, py: 120 };
  let winchL = { anchor: null, len: 140 };
  let winchR = { anchor: null, len: 140 };
  let tensionPct = 0;
  let finished = false;

  function loadLevel(idx) {
    levelIdx = (idx + 8) % 8;
    rover = { x: 450, y: 110, px: 450, py: 110 };
    anchors = [
      { x: 260, y: 70 },
      { x: 640, y: 70 },
      { x: 180, y: 230 },
      { x: 450, y: 210 },
      { x: 720, y: 230 },
      { x: 280, y: 380 },
      { x: 620, y: 380 }
    ];
    winchL = { anchor: anchors[0], len: Math.hypot(rover.x - anchors[0].x, rover.y - anchors[0].y) };
    winchR = { anchor: anchors[1], len: Math.hypot(rover.x - anchors[1].x, rover.y - anchors[1].y) };

    samples = [
      { x: 220 + (levelIdx * 37) % 140, y: 310, collected: false },
      { x: 450, y: 440 + (levelIdx * 13) % 60, collected: false },
      { x: 680 - (levelIdx * 29) % 140, y: 320, collected: false }
    ];
    finished = false;
    banner.classList.add('hidden');
    updateHUD();
  }

  function updateHUD() {
    hudLevel.textContent = `${levelIdx + 1} / 8`;
    const got = samples.filter(s => s.collected).length;
    hudSamples.textContent = `${got} / ${samples.length}`;
    hudTension.textContent = `${Math.round(tensionPct)}%`;
  }

  function update(dt) {
    if (finished) return;

    // Verlet integration
    const vx = (rover.x - rover.px) * 0.992;
    const vy = (rover.y - rover.py) * 0.992;
    rover.px = rover.x;
    rover.py = rover.y;

    let ax = 0;
    const ay = 360; // planetary gravity
    if (keys['KeyA'] || keys['ArrowLeft']) ax -= 240;
    if (keys['KeyD'] || keys['ArrowRight']) ax += 240;

    rover.x += vx + ax * dt * dt;
    rover.y += vy + ay * dt * dt;

    if (keys['KeyW'] || keys['ArrowUp']) {
      if (winchL.anchor) winchL.len = Math.max(40, winchL.len - 130 * dt);
      if (winchR.anchor) winchR.len = Math.max(40, winchR.len - 130 * dt);
    }
    if (keys['KeyS'] || keys['ArrowDown']) {
      if (winchL.anchor) winchL.len = Math.min(420, winchL.len + 130 * dt);
      if (winchR.anchor) winchR.len = Math.min(420, winchR.len + 130 * dt);
    }

    // Dual-rope constraint solver
    let maxStretch = 0;
    for (let iter = 0; iter < 5; iter++) {
      for (const w of [winchL, winchR]) {
        if (!w.anchor) continue;
        const dx = rover.x - w.anchor.x;
        const dy = rover.y - w.anchor.y;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist > w.len) {
          const diff = (dist - w.len) / dist;
          maxStretch = Math.max(maxStretch, dist - w.len);
          rover.x -= dx * diff * 0.6;
          rover.y -= dy * diff * 0.6;
        }
      }
    }
    tensionPct = Math.min(100, maxStretch * 2.4);

    // Bounds
    if (rover.x < 24) rover.x = 24;
    if (rover.x > canvas.width - 24) rover.x = canvas.width - 24;
    if (rover.y > canvas.height + 30) {
      finished = true;
      banner.innerHTML = `<div style="color:#f43f5e">Rover Fell into Abyss!</div><div style="font-size:0.95rem;color:#f8fafc">Press R or Reset</div>`;
      banner.classList.remove('hidden');
    }

    // Collect samples
    for (const s of samples) {
      if (!s.collected && Math.hypot(rover.x - s.x, rover.y - s.y) < 24) {
        s.collected = true;
      }
    }

    if (samples.every(s => s.collected)) {
      finished = true;
      banner.innerHTML = `<div>Crater ${levelIdx + 1} Sampled!</div><div style="font-size:0.95rem;color:#f8fafc">Click Next Crater</div>`;
      banner.classList.remove('hidden');
    }

    updateHUD();
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Crater walls
    ctx.fillStyle = '#1f100b';
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(110, 0); ctx.lineTo(75, 560); ctx.lineTo(0, 560); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(900, 0); ctx.lineTo(790, 0); ctx.lineTo(825, 560); ctx.lineTo(900, 560); ctx.closePath(); ctx.fill();

    // Winch cables
    if (winchL.anchor) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(winchL.anchor.x, winchL.anchor.y); ctx.lineTo(rover.x, rover.y); ctx.stroke();
    }
    if (winchR.anchor) {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(winchR.anchor.x, winchR.anchor.y); ctx.lineTo(rover.x, rover.y); ctx.stroke();
    }

    // Anchors
    for (const a of anchors) {
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath(); ctx.arc(a.x, a.y, 8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 1.5; ctx.stroke();
    }

    // Samples
    for (const s of samples) {
      if (s.collected) continue;
      ctx.fillStyle = '#34d399';
      ctx.beginPath(); ctx.arc(s.x, s.y, 10, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#a7f3d0'; ctx.lineWidth = 2; ctx.stroke();
    }

    // Rover
    ctx.fillStyle = '#fb7185';
    ctx.fillRect(rover.x - 14, rover.y - 10, 28, 20);
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath(); ctx.arc(rover.x - 9, rover.y + 11, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(rover.x + 9, rover.y + 11, 5, 0, Math.PI * 2); ctx.fill();
  }

  function findNearestAnchor(mx, my) {
    let best = null, bestD = 36;
    for (const a of anchors) {
      const d = Math.hypot(mx - a.x, my - a.y);
      if (d < bestD) { bestD = d; best = a; }
    }
    return best;
  }

  canvas.addEventListener('click', e => {
    const rect = canvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const my = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const a = findNearestAnchor(mx, my);
    if (a) {
      winchL.anchor = a;
      winchL.len = Math.hypot(rover.x - a.x, rover.y - a.y);
    }
  });

  canvas.addEventListener('contextmenu', e => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const my = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const a = findNearestAnchor(mx, my);
    if (a) {
      winchR.anchor = a;
      winchR.len = Math.hypot(rover.x - a.x, rover.y - a.y);
    }
  });

  window.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (e.code === 'KeyR') loadLevel(levelIdx);
    if (e.code === 'KeyH') modal.classList.toggle('hidden');
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });

  document.getElementById('btn-prev').addEventListener('click', () => loadLevel(levelIdx - 1));
  document.getElementById('btn-next').addEventListener('click', () => loadLevel(levelIdx + 1));
  document.getElementById('btn-reset').addEventListener('click', () => loadLevel(levelIdx));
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
