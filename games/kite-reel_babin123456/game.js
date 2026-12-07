(() => {
  const canvas = document.getElementById('kite-canvas');
  const ctx = canvas.getContext('2d');
  const ANCHOR_X = 90, ANCHOR_Y = 440;

  const LEVELS = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    windKts: 14 + i * 1.5,
    maxTension: 115 - i * 2,
    rings: [
      { x: 240 + (i % 3) * 30, y: 300 - (i % 2) * 35, hit: false },
      { x: 380, y: 200 + (i % 4) * 20, hit: false },
      { x: 520 - (i % 3) * 25, y: 140 + (i % 3) * 25, hit: false },
    ],
  }));

  const state = {
    levelIdx: 0,
    angle: 28,
    line: 180,
    kiteX: 250,
    kiteY: 320,
    tension: 42,
    snapped: false,
    won: false,
  };

  const els = {
    level: document.getElementById('hud-level'),
    tension: document.getElementById('hud-tension'),
    rings: document.getElementById('hud-rings'),
    ctrlAngle: document.getElementById('ctrl-angle'),
    ctrlLine: document.getElementById('ctrl-line'),
    valAngle: document.getElementById('val-angle'),
    valLine: document.getElementById('val-line'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
    status: document.getElementById('status-banner'),
  };

  function loadLevel(idx) {
    state.levelIdx = idx;
    const lv = LEVELS[idx];
    lv.rings.forEach((r) => { r.hit = false; });
    state.snapped = false;
    state.won = false;
    els.btnNext.disabled = true;
    els.status.textContent = `Wind ${lv.windKts.toFixed(0)} kts | Max Tension ${lv.maxTension} N.`;
  }

  els.ctrlAngle.addEventListener('input', () => {
    state.angle = parseInt(els.ctrlAngle.value, 10);
    els.valAngle.textContent = `${state.angle} deg`;
  });
  els.ctrlLine.addEventListener('input', () => {
    state.line = parseInt(els.ctrlLine.value, 10);
    els.valLine.textContent = `${state.line} m`;
  });
  els.btnReset.addEventListener('click', () => loadLevel(state.levelIdx));
  els.btnNext.addEventListener('click', () => {
    if (state.levelIdx < LEVELS.length - 1) loadLevel(state.levelIdx + 1);
  });
  els.btnHelp.addEventListener('click', () => els.helpModal.classList.remove('hidden'));
  els.btnCloseHelp.addEventListener('click', () => els.helpModal.classList.add('hidden'));

  function tick(now) {
    const lv = LEVELS[state.levelIdx];
    const rad = (state.angle * Math.PI) / 180;
    const gust = 1 + 0.08 * Math.sin(now * 0.003);
    const targetX = ANCHOR_X + Math.cos(rad) * state.line * 1.45;
    const targetY = ANCHOR_Y - Math.sin(rad) * state.line * 1.45;

    if (!state.snapped) {
      state.kiteX += (targetX - state.kiteX) * 0.08;
      state.kiteY += (targetY - state.kiteY) * 0.08;
      state.tension = lv.windKts * gust * (0.8 + (state.angle / 45) * 2.1);
      if (state.tension > lv.maxTension) {
        state.snapped = true;
        els.status.textContent = 'Line snapped under excessive tension! Reset to retry.';
      }
      for (const r of lv.rings) {
        if (!r.hit && Math.hypot(state.kiteX - r.x, state.kiteY - r.y) < 28) {
          r.hit = true;
        }
      }
      const hitCount = lv.rings.filter((r) => r.hit).length;
      if (hitCount === lv.rings.length && !state.won) {
        state.won = true;
        els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
        els.status.textContent = 'All aerial rings cleared!';
      }
      els.rings.textContent = `${hitCount} / ${lv.rings.length}`;
    }

    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.tension.textContent = `${Math.round(state.tension)} N`;
    draw(lv);
    requestAnimationFrame(tick);
  }

  function draw(lv) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#071120';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Rings
    for (const r of lv.rings) {
      ctx.strokeStyle = r.hit ? '#34d399' : '#fbbf24';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(r.x, r.y, 20, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Line
    if (!state.snapped) {
      ctx.strokeStyle = '#93acc8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ANCHOR_X, ANCHOR_Y);
      ctx.lineTo(state.kiteX, state.kiteY);
      ctx.stroke();
    }

    // Kite
    ctx.fillStyle = state.snapped ? '#ef4444' : '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(state.kiteX, state.kiteY - 16);
    ctx.lineTo(state.kiteX + 14, state.kiteY);
    ctx.lineTo(state.kiteX, state.kiteY + 18);
    ctx.lineTo(state.kiteX - 14, state.kiteY);
    ctx.closePath();
    ctx.fill();
  }

  loadLevel(0);
  requestAnimationFrame(tick);
})();
