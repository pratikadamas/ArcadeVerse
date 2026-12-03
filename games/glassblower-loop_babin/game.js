'use strict';

(() => {
  const canvas = document.getElementById('gb-canvas');
  const ctx = canvas.getContext('2d');

  const hudLvl = document.getElementById('hud-lvl');
  const hudTemp = document.getElementById('hud-temp');
  const hudIou = document.getElementById('hud-iou');
  const banner = document.getElementById('gb-banner');
  const modal = document.getElementById('gb-modal');

  const SLICES = 28;
  const keys = {};
  let lvlIdx = 0;
  let temp = 1050;
  let profile = [];
  let target = [];
  let annealed = false;
  let dragging = false;
  let mouseX = 0;
  let mouseY = 0;

  function makeBlueprint(idx) {
    const arr = [];
    for (let i = 0; i < SLICES; i++) {
      const t = i / (SLICES - 1);
      let r = 60;
      if (idx % 3 === 0) r = 45 + Math.sin(t * Math.PI) * 75;
      else if (idx % 3 === 1) r = 35 + Math.sin(t * Math.PI * 1.5) * 60 + t * 25;
      else r = 80 - Math.cos(t * Math.PI * 2) * 35;
      arr.push(Math.max(22, Math.min(145, r + (idx * 3) % 18)));
    }
    return arr;
  }

  function loadLevel(idx) {
    lvlIdx = (idx + 10) % 10;
    temp = 1050;
    profile = Array.from({ length: SLICES }, () => 48);
    target = makeBlueprint(lvlIdx);
    annealed = false;
    banner.classList.add('hidden');
  }

  function computeIoU() {
    let inter = 0;
    let union = 0;
    for (let i = 0; i < SLICES; i++) {
      inter += Math.min(profile[i], target[i]);
      union += Math.max(profile[i], target[i]);
    }
    return union > 0 ? Math.round((inter / union) * 100) : 0;
  }

  function update(dt) {
    if (annealed) return;
    temp = Math.max(550, temp - 22 * dt);
    const viscosity = Math.max(0.08, (temp - 550) / 500);

    if (keys['Space']) {
      for (let i = 1; i < SLICES - 1; i++) {
        const bell = Math.sin((i / (SLICES - 1)) * Math.PI);
        profile[i] = Math.min(165, profile[i] + 58 * viscosity * bell * dt);
      }
    }

    if (dragging) {
      const startX = 240;
      const stepX = 460 / (SLICES - 1);
      const sliceIdx = Math.round((mouseX - startX) / stepX);
      if (sliceIdx >= 0 && sliceIdx < SLICES) {
        for (let k = -2; k <= 2; k++) {
          const j = sliceIdx + k;
          if (j >= 0 && j < SLICES) {
            const falloff = 1 - Math.abs(k) * 0.3;
            profile[j] = Math.max(18, profile[j] - 85 * viscosity * falloff * dt);
          }
        }
      }
    }

    hudLvl.textContent = `${lvlIdx + 1} / 10`;
    hudTemp.textContent = `${Math.round(temp)} C`;
    hudIou.textContent = `${computeIoU()}%`;
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const startX = 240;
    const stepX = 460 / (SLICES - 1);
    const cy = 260;

    // Blowpipe
    ctx.fillStyle = '#64748b';
    ctx.fillRect(60, cy - 6, 185, 12);

    // Target Silhouette (dashed)
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.7)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    for (let i = 0; i < SLICES; i++) {
      const x = startX + i * stepX;
      if (i === 0) ctx.moveTo(x, cy - target[i]);
      else ctx.lineTo(x, cy - target[i]);
    }
    for (let i = SLICES - 1; i >= 0; i--) {
      const x = startX + i * stepX;
      ctx.lineTo(x, cy + target[i]);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // Molten Glass Parison
    const heatNorm = Math.max(0, Math.min(1, (temp - 550) / 500));
    const r = Math.round(180 + heatNorm * 75);
    const g = Math.round(60 + heatNorm * 135);
    const b = Math.round(30 + heatNorm * 50);

    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.85)`;
    ctx.beginPath();
    for (let i = 0; i < SLICES; i++) {
      const x = startX + i * stepX;
      if (i === 0) ctx.moveTo(x, cy - profile[i]);
      else ctx.lineTo(x, cy - profile[i]);
    }
    for (let i = SLICES - 1; i >= 0; i--) {
      const x = startX + i * stepX;
      ctx.lineTo(x, cy + profile[i]);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#fed7aa';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function anneal() {
    if (annealed) return;
    annealed = true;
    const iou = computeIoU();
    banner.innerHTML = `<div>Vessel Annealed!</div><div style="font-size:0.95rem;color:#f8fafc">Silhouette Match: ${iou}% — Click Next Blueprint</div>`;
    banner.classList.remove('hidden');
  }

  canvas.addEventListener('mousedown', e => {
    dragging = true;
    const rect = canvas.getBoundingClientRect();
    mouseX = ((e.clientX - rect.left) / rect.width) * canvas.width;
    mouseY = ((e.clientY - rect.top) / rect.height) * canvas.height;
  });
  canvas.addEventListener('mousemove', e => {
    if (!dragging) return;
    const rect = canvas.getBoundingClientRect();
    mouseX = ((e.clientX - rect.left) / rect.width) * canvas.width;
    mouseY = ((e.clientY - rect.top) / rect.height) * canvas.height;
  });
  window.addEventListener('mouseup', () => { dragging = false; });

  window.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (e.code === 'Space') e.preventDefault();
    if (e.code === 'KeyF') temp = 1080;
    if (e.code === 'KeyA') anneal();
    if (e.code === 'KeyH') modal.classList.toggle('hidden');
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });

  document.getElementById('btn-prev').addEventListener('click', () => loadLevel(lvlIdx - 1));
  document.getElementById('btn-next').addEventListener('click', () => loadLevel(lvlIdx + 1));
  document.getElementById('btn-reheat').addEventListener('click', () => { temp = 1080; });
  document.getElementById('btn-anneal').addEventListener('click', anneal);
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
