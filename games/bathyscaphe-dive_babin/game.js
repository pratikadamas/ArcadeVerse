'use strict';

(() => {
  const canvas = document.getElementById('bd-canvas');
  const ctx = canvas.getContext('2d');
  const hudLvl = document.getElementById('hud-lvl');
  const hudDepth = document.getElementById('hud-depth');
  const hudBal = document.getElementById('hud-bal');
  const hudSamp = document.getElementById('hud-samp');
  const banner = document.getElementById('bd-banner');
  const modal = document.getElementById('bd-modal');

  const keys = {};
  let lvlIdx = 0;
  let sub = { x: 450, y: 60, vx: 0, vy: 0, ballast: 100 };
  let samples = [];
  let finished = false;

  function loadLevel(idx) {
    lvlIdx = (idx + 10) % 10;
    sub = { x: 450, y: 60, vx: 0, vy: 0, ballast: 100 };
    samples = [
      { x: 200 + (lvlIdx * 43) % 150, y: 340, got: false },
      { x: 450, y: 440, got: false },
      { x: 700 - (lvlIdx * 37) % 150, y: 360, got: false }
    ];
    finished = false;
    banner.classList.add('hidden');
  }

  function dropBallast() {
    if (finished || sub.ballast <= 0) return;
    sub.ballast = Math.max(0, sub.ballast - 10);
    sub.vy -= 55;
  }

  function update(dt) {
    if (finished) return;
    if (keys['KeyA'] || keys['ArrowLeft']) sub.vx -= 140 * dt;
    if (keys['KeyD'] || keys['ArrowRight']) sub.vx += 140 * dt;
    if (keys['KeyS'] || keys['ArrowDown']) sub.vy += 80 * dt;
    if (keys['KeyW'] || keys['ArrowUp']) sub.vy -= 60 * dt;

    // Depth-dependent hull compression increases downward pull slightly
    const buoyancy = (100 - sub.ballast) * 0.45 - 25 - (sub.y / 520) * 12;
    sub.vy -= buoyancy * dt;
    sub.vx *= Math.exp(-2.2 * dt);
    sub.vy *= Math.exp(-1.5 * dt);

    sub.x = Math.max(24, Math.min(canvas.width - 24, sub.x + sub.vx * dt));
    sub.y = Math.max(30, Math.min(canvas.height - 24, sub.y + sub.vy * dt));

    for (const s of samples) {
      if (!s.got && Math.hypot(sub.x - s.x, sub.y - s.y) < 26) s.got = true;
    }

    const got = samples.filter(s => s.got).length;
    hudLvl.textContent = `${lvlIdx + 1} / 10`;
    hudDepth.textContent = `${Math.round(sub.y * 20)} m`;
    hudBal.textContent = `${Math.round(sub.ballast)}%`;
    hudSamp.textContent = `${got} / 3`;

    if (got === 3 && sub.y <= 65) {
      finished = true;
      banner.innerHTML = `<div>Trench ${lvlIdx + 1} Surveyed!</div><div style="font-size:0.95rem;color:#e2e8f0">Click Next Trench</div>`;
      banner.classList.remove('hidden');
    }
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Floodlight cone
    ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
    ctx.beginPath();
    ctx.arc(sub.x, sub.y, 130, 0, Math.PI * 2);
    ctx.fill();

    // Samples
    for (const s of samples) {
      if (s.got) continue;
      ctx.fillStyle = '#4ade80';
      ctx.beginPath(); ctx.arc(s.x, s.y, 9, 0, Math.PI * 2); ctx.fill();
    }

    // Bathyscaphe
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(sub.x - 18, sub.y - 14, 36, 12);
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath(); ctx.arc(sub.x, sub.y + 6, 10, 0, Math.PI * 2); ctx.fill();
  }

  window.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (e.code === 'Space') { dropBallast(); e.preventDefault(); }
    if (e.code === 'KeyR') loadLevel(lvlIdx);
    if (e.code === 'KeyH') modal.classList.toggle('hidden');
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });

  document.getElementById('btn-prev').addEventListener('click', () => loadLevel(lvlIdx - 1));
  document.getElementById('btn-next').addEventListener('click', () => loadLevel(lvlIdx + 1));
  document.getElementById('btn-drop').addEventListener('click', dropBallast);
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
