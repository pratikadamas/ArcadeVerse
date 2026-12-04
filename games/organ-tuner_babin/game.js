'use strict';

(() => {
  const canvas = document.getElementById('ot-canvas');
  const ctx = canvas.getContext('2d');
  const hudLvl = document.getElementById('hud-lvl');
  const hudWind = document.getElementById('hud-wind');
  const hudBeat = document.getElementById('hud-beat');
  const banner = document.getElementById('ot-banner');
  const modal = document.getElementById('ot-modal');
  const inSleeve = document.getElementById('in-sleeve');

  let lvlIdx = 0;
  let wind = 80;
  let targetOffset = 0;
  let tunedTime = 0;
  let solved = false;
  let phase = 0;

  function loadLevel(idx) {
    lvlIdx = (idx + 10) % 10;
    wind = 80;
    targetOffset = ((lvlIdx * 7) % 36) - 18;
    tunedTime = 0;
    solved = false;
    banner.classList.add('hidden');
  }

  function pump() {
    wind = Math.min(100, wind + 18);
  }

  function update(dt) {
    if (solved) return;
    wind = Math.max(0, wind - 8 * dt);
    const sleeve = parseFloat(inSleeve.value);
    document.getElementById('val-sleeve').textContent = `${sleeve >= 0 ? '+' : ''}${sleeve.toFixed(1)} Hz`;

    const windSag = wind < 60 ? (60 - wind) * 0.25 : 0;
    const beat = Math.abs(sleeve - targetOffset - windSag);

    if (beat < 0.6 && wind >= 60) {
      tunedTime += dt;
      if (tunedTime >= 1.2) {
        solved = true;
        banner.innerHTML = `<div>Rank ${lvlIdx + 1} Tuned!</div><div style="font-size:0.95rem;color:#faf5ff">Click Next Recital</div>`;
        banner.classList.remove('hidden');
      }
    } else {
      tunedTime = 0;
    }

    hudLvl.textContent = `${lvlIdx + 1} / 10`;
    hudWind.textContent = `${Math.round(wind)}%`;
    hudBeat.textContent = `${beat.toFixed(1)} Hz`;
    phase += dt * 4;
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const sleeve = parseFloat(inSleeve.value);
    const beat = Math.abs(sleeve - targetOffset);

    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let x = 0; x < 840; x += 4) {
      const env = Math.cos(x * 0.015 * Math.max(0.2, beat) + phase);
      const y = 220 + Math.sin(x * 0.08 + phase * 3) * 70 * env;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  window.addEventListener('keydown', e => {
    if (e.code === 'Space') { pump(); e.preventDefault(); }
    if (e.code === 'KeyH') modal.classList.toggle('hidden');
  });

  document.getElementById('btn-pump').addEventListener('click', pump);
  document.getElementById('btn-prev').addEventListener('click', () => loadLevel(lvlIdx - 1));
  document.getElementById('btn-next').addEventListener('click', () => loadLevel(lvlIdx + 1));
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
