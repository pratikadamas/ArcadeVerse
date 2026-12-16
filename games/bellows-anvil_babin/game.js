'use strict';

(() => {
  const canvas = document.getElementById('ba-canvas');
  const ctx = canvas.getContext('2d');

  const hudOrder = document.getElementById('hud-order');
  const hudTemp = document.getElementById('hud-temp');
  const hudHard = document.getElementById('hud-hard');
  const hudFlex = document.getElementById('hud-flex');
  const hudScore = document.getElementById('hud-score');
  const banner = document.getElementById('ba-banner');
  const modal = document.getElementById('ba-modal');

  const ORDERS = [
    { name: 'Short Blade', targetHard: 70, targetFlex: 65 },
    { name: 'Knight Broadsword', targetHard: 80, targetFlex: 75 },
    { name: 'Katana', targetHard: 90, targetFlex: 60 },
    { name: 'Dagger', targetHard: 65, targetFlex: 80 }
  ];

  let audioCtx = null;
  if (typeof window !== 'undefined') {
    window.addEventListener('message', (e) => {
      if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') {
        if (audioCtx && audioCtx.state !== 'closed') {
          try { audioCtx.close(); } catch (_) {}
        }
        audioCtx = null;
      }
    });
  }
  function playClang(pitch = 680) {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const osc2 = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      osc2.type = 'sine';
      osc.frequency.setValueAtTime(pitch, now);
      osc2.frequency.setValueAtTime(pitch * 1.48, now);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.connect(gain);
      osc2.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(); osc2.start();
      osc.stop(now + 0.35); osc2.stop(now + 0.35);
    } catch (_) {}
  }

  let orderIdx = 0;
  let temp = 920;
  let hardness = 20;
  let flex = 20;
  let shapeProgress = 0;
  let score = 0;
  let rhythmPos = 0;
  let rhythmDir = 1;
  let sparks = [];
  let grid = Array.from({ length: 10 }, () => 1.0);
  let quenched = false;

  function resetOrder(idx) {
    orderIdx = idx % ORDERS.length;
    temp = 920;
    hardness = 20;
    flex = 20;
    shapeProgress = 0;
    quenched = false;
    grid = Array.from({ length: 10 }, () => 1.0);
    banner.classList.add('hidden');
    updateHUD();
  }

  function blackbodyColor(t) {
    // 700C dark red -> 950C orange -> 1200C bright yellow-white
    const norm = Math.max(0, Math.min(1, (t - 700) / 500));
    const r = Math.round(140 + norm * 115);
    const g = Math.round(20 + norm * 195);
    const b = Math.round(10 + norm * 110);
    return `rgb(${r},${g},${b})`;
  }

  function pumpBellows() {
    if (quenched) return;
    temp = Math.min(1250, temp + 65);
  }

  function strikeAnvil() {
    if (quenched) return;
    const dist = Math.abs(rhythmPos - 0.5);
    const accuracy = Math.max(0, 1 - dist * 3.5);
    const tempBonus = temp >= 880 && temp <= 1120 ? 1.0 : 0.45;

    shapeProgress = Math.min(100, shapeProgress + (10 + accuracy * 16) * tempBonus);
    hardness = Math.min(100, hardness + accuracy * 12 * tempBonus);
    flex = Math.min(100, flex + accuracy * 10);

    // Deform blade grid
    const idx = Math.floor(Math.random() * grid.length);
    grid[idx] = Math.max(0.45, grid[idx] - 0.12 * accuracy);

    playClang(580 + accuracy * 240);

    for (let i = 0; i < 14; i++) {
      sparks.push({
        x: 450 + (Math.random() - 0.5) * 60,
        y: 260,
        vx: (Math.random() - 0.5) * 260,
        vy: -80 - Math.random() * 180,
        life: 0.7
      });
    }
    updateHUD();
  }

  function quench(medium) {
    if (quenched) return;
    quenched = true;
    if (medium === 'water') {
      hardness = Math.min(100, hardness + 25);
      flex = Math.max(10, flex - 5);
    } else {
      hardness = Math.min(100, hardness + 15);
      flex = Math.min(100, flex + 22);
    }
    temp = 240;
    const ord = ORDERS[orderIdx];
    const err = Math.abs(hardness - ord.targetHard) + Math.abs(flex - ord.targetFlex);
    const pts = Math.max(50, Math.round(300 - err * 2 + shapeProgress));
    score += pts;
    updateHUD();
    banner.innerHTML = `<div>${ord.name} Tempered!</div><div style="font-size:0.95rem;color:#f1f5f9">+${pts} pts — Click to Forge Next Order</div>`;
    banner.classList.remove('hidden');
  }

  function updateHUD() {
    const ord = ORDERS[orderIdx];
    hudOrder.textContent = `${ord.name} (${ord.targetHard}/${ord.targetFlex})`;
    hudTemp.textContent = `${Math.round(temp)} C`;
    hudHard.textContent = `${Math.round(hardness)}%`;
    hudFlex.textContent = `${Math.round(flex)}%`;
    hudScore.textContent = String(score);
  }

  function update(dt) {
    if (!quenched) {
      temp = Math.max(700, temp - 18 * dt);
      rhythmPos += rhythmDir * dt * 1.15;
      if (rhythmPos >= 1) { rhythmPos = 1; rhythmDir = -1; }
      if (rhythmPos <= 0) { rhythmPos = 0; rhythmDir = 1; }
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 420 * dt;
      s.life -= dt;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    updateHUD();
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Anvil body
    ctx.fillStyle = '#334155';
    ctx.fillRect(280, 290, 340, 50);
    ctx.fillRect(380, 340, 140, 80);

    // Glowing blade deformation grid
    const startX = 310;
    const segW = 28;
    ctx.fillStyle = blackbodyColor(temp);
    for (let i = 0; i < grid.length; i++) {
      const h = 24 * grid[i];
      ctx.fillRect(startX + i * segW, 290 - h, segW - 2, h);
    }

    // Rhythm Bar
    const barX = 250, barY = 120, barW = 400, barH = 24;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(barX, barY, barW, barH);
    // Sweet spot
    ctx.fillStyle = 'rgba(34, 197, 94, 0.35)';
    ctx.fillRect(barX + barW * 0.4, barY, barW * 0.2, barH);
    // Marker
    ctx.fillStyle = '#f97316';
    ctx.fillRect(barX + rhythmPos * barW - 4, barY - 4, 8, barH + 8);

    // Sparks
    for (const s of sparks) {
      ctx.fillStyle = `rgba(251, 191, 36, ${s.life})`;
      ctx.fillRect(s.x, s.y, 4, 4);
    }
  }

  banner.addEventListener('click', () => resetOrder(orderIdx + 1));
  document.getElementById('btn-bellows').addEventListener('click', pumpBellows);
  document.getElementById('btn-hammer').addEventListener('click', strikeAnvil);
  document.getElementById('btn-oil').addEventListener('click', () => quench('oil'));
  document.getElementById('btn-water').addEventListener('click', () => quench('water'));
  document.getElementById('btn-help').addEventListener('click', () => modal.classList.remove('hidden'));
  document.getElementById('btn-close-help').addEventListener('click', () => modal.classList.add('hidden'));

  window.addEventListener('keydown', e => {
    if (e.code === 'KeyB') pumpBellows();
    if (e.code === 'Space') { strikeAnvil(); e.preventDefault(); }
    if (e.code === 'KeyQ') quench('oil');
    if (e.code === 'KeyE') quench('water');
    if (e.code === 'KeyH') modal.classList.toggle('hidden');
  });

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  resetOrder(0);
  requestAnimationFrame(loop);
})();
