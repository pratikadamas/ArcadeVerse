'use strict';

(() => {
  const canvas = document.getElementById('km-canvas');
  const ctx = canvas.getContext('2d');
  const hudLvl = document.getElementById('hud-lvl');
  const hudMatch = document.getElementById('hud-match');
  const hudWobble = document.getElementById('hud-wobble');
  const banner = document.getElementById('km-banner');
  const modal = document.getElementById('km-modal');

  const SLICES = 24;
  let lvlIdx = 0;
  let profile = [];
  let target = [];
  let wobble = 0;
  let fired = false;
  let dragMode = 0; // 0 none, -1 trim, 1 flare
  let mouseY = 0;

  function loadLevel(idx) {
    lvlIdx = (idx + 12) % 12;
    profile = Array.from({ length: SLICES }, () => 85);
    target = Array.from({ length: SLICES }, (_, i) => {
      const t = i / (SLICES - 1);
      return 60 + Math.sin(t * Math.PI * (1 + (lvlIdx % 3) * 0.5)) * 55 + (lvlIdx * 4) % 20;
    });
    wobble = 0;
    fired = false;
    banner.classList.add('hidden');
  }

  function matchPct() {
    let inter = 0, union = 0;
    for (let i = 0; i < SLICES; i++) {
      inter += Math.min(profile[i], target[i]);
      union += Math.max(profile[i], target[i]);
    }
    return union > 0 ? Math.round((inter / union) * 100) : 0;
  }

  function update(dt) {
    if (fired) return;
    wobble = Math.max(0, wobble - 12 * dt);

    if (dragMode !== 0) {
      const topY = 90, stepY = 320 / (SLICES - 1);
      const idx = Math.round((mouseY - topY) / stepY);
      if (idx >= 0 && idx < SLICES) {
        wobble = Math.min(100, wobble + 18 * dt);
        for (let k = -2; k <= 2; k++) {
          const j = idx + k;
          if (j >= 0 && j < SLICES) {
            const f = 1 - Math.abs(k) * 0.3;
            profile[j] = Math.max(24, Math.min(170, profile[j] + dragMode * 75 * f * dt));
          }
        }
      }
    }

    hudLvl.textContent = `${lvlIdx + 1} / 12`;
    hudMatch.textContent = `${matchPct()}%`;
    hudWobble.textContent = `${Math.round(wobble)}%`;
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const cx = 420, topY = 90, stepY = 320 / (SLICES - 1);

    // Wheel base
    ctx.fillStyle = '#475569';
    ctx.fillRect(cx - 160, 415, 320, 20);

    // Target silhouette
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < SLICES; i++) {
      const y = topY + i * stepY;
      if (i === 0) ctx.moveTo(cx - target[i], y); else ctx.lineTo(cx - target[i], y);
    }
    for (let i = SLICES - 1; i >= 0; i--) {
      const y = topY + i * stepY;
      ctx.lineTo(cx + target[i], y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // Clay body
    const wobX = Math.sin(performance.now() * 0.03) * (wobble * 0.08);
    ctx.fillStyle = fired ? '#d97706' : '#b45309';
    ctx.beginPath();
    for (let i = 0; i < SLICES; i++) {
      const y = topY + i * stepY;
      if (i === 0) ctx.moveTo(cx + wobX - profile[i], y); else ctx.lineTo(cx + wobX - profile[i], y);
    }
    for (let i = SLICES - 1; i >= 0; i--) {
      const y = topY + i * stepY;
      ctx.lineTo(cx + wobX + profile[i], y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function fireKiln() {
    if (fired) return;
    fired = true;
    banner.innerHTML = `<div>Vessel Glazed &amp; Fired!</div><div style="font-size:0.95rem;color:#f8fafc">Silhouette Match: ${matchPct()}% — Click Next</div>`;
    banner.classList.remove('hidden');
  }

  canvas.addEventListener('mousedown', e => {
    dragMode = e.button === 2 ? 1 : -1;
    const rect = canvas.getBoundingClientRect();
    mouseY = ((e.clientY - rect.top) / rect.height) * canvas.height;
  });
  canvas.addEventListener('mousemove', e => {
    if (dragMode === 0) return;
    const rect = canvas.getBoundingClientRect();
    mouseY = ((e.clientY - rect.top) / rect.height) * canvas.height;
  });
  window.addEventListener('mouseup', () => { dragMode = 0; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  window.addEventListener('keydown', e => {
    if (e.code === 'KeyF') fireKiln();
    if (e.code === 'KeyH') modal.classList.toggle('hidden');
  });

  document.getElementById('btn-prev').addEventListener('click', () => loadLevel(lvlIdx - 1));
  document.getElementById('btn-next').addEventListener('click', () => loadLevel(lvlIdx + 1));
  document.getElementById('btn-fire').addEventListener('click', fireKiln);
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
