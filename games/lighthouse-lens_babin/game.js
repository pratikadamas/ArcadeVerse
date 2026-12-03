'use strict';

(() => {
  const canvas = document.getElementById('lf-canvas');
  const ctx = canvas.getContext('2d');
  const hudLvl = document.getElementById('hud-lvl');
  const hudGuided = document.getElementById('hud-guided');
  const hudOil = document.getElementById('hud-oil');
  const banner = document.getElementById('lf-banner');
  const modal = document.getElementById('lf-modal');

  const inRpm = document.getElementById('in-rpm');
  const inLamp = document.getElementById('in-lamp');

  let lvlIdx = 0;
  let beamAngle = 0;
  let oil = 100;
  let ships = [];
  let finished = false;

  function loadLevel(idx) {
    lvlIdx = (idx + 12) % 12;
    oil = 100;
    beamAngle = 0;
    finished = false;
    banner.classList.add('hidden');
    const count = 3 + Math.floor(lvlIdx / 4);
    ships = Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2 + 0.5;
      const r = 130 + (i % 2) * 55;
      return { x: 420 + Math.cos(a) * r, y: 240 + Math.sin(a) * r, lit: 0, guided: false };
    });
  }

  function update(dt) {
    if (finished) return;
    const rpm = parseFloat(inRpm.value);
    document.getElementById('val-rpm').textContent = String(rpm);
    beamAngle = (beamAngle + rpm * 0.12 * dt) % (Math.PI * 2);

    const lampOn = inLamp.checked && oil > 0;
    if (lampOn) oil = Math.max(0, oil - 3.5 * dt);

    for (const s of ships) {
      if (s.guided) continue;
      if (lampOn) {
        const ang = Math.atan2(s.y - 240, s.x - 420);
        let diff = Math.abs(ang - beamAngle) % (Math.PI * 2);
        if (diff > Math.PI) diff = Math.PI * 2 - diff;
        if (diff < 0.25) {
          s.lit += dt * 1.4;
          if (s.lit >= 1.0) s.guided = true;
        }
      }
    }

    const guided = ships.filter(s => s.guided).length;
    hudLvl.textContent = `${lvlIdx + 1} / 12`;
    hudGuided.textContent = `${guided} / ${ships.length}`;
    hudOil.textContent = `${Math.round(oil)}%`;

    if (guided === ships.length) {
      finished = true;
      banner.innerHTML = `<div>Night ${lvlIdx + 1} Safe Passage!</div><div style="font-size:0.95rem;color:#f8fafc">Click Next Night</div>`;
      banner.classList.remove('hidden');
    } else if (oil <= 0) {
      finished = true;
      banner.innerHTML = `<div style="color:#f43f5e">Lamp Oil Depleted!</div><div style="font-size:0.95rem;color:#f8fafc">Click Reset</div>`;
      banner.classList.remove('hidden');
    }
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Beam cone
    if (inLamp.checked && oil > 0) {
      ctx.fillStyle = 'rgba(253, 224, 71, 0.22)';
      ctx.beginPath();
      ctx.moveTo(420, 240);
      ctx.arc(420, 240, 260, beamAngle - 0.24, beamAngle + 0.24);
      ctx.closePath();
      ctx.fill();
    }

    // Lighthouse
    ctx.fillStyle = '#fde047';
    ctx.beginPath(); ctx.arc(420, 240, 12, 0, Math.PI * 2); ctx.fill();

    // Ships
    for (const s of ships) {
      ctx.fillStyle = s.guided ? '#22c55e' : '#38bdf8';
      ctx.beginPath(); ctx.arc(s.x, s.y, 9, 0, Math.PI * 2); ctx.fill();
    }
  }

  window.addEventListener('keydown', e => {
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') inRpm.value = Math.max(-30, parseFloat(inRpm.value) - 3);
    if (e.code === 'KeyD' || e.code === 'ArrowRight') inRpm.value = Math.min(30, parseFloat(inRpm.value) + 3);
    if (e.code === 'Space') { inLamp.checked = !inLamp.checked; e.preventDefault(); }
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
