(() => {
  const canvas = document.getElementById('bt-canvas');
  const ctx = canvas.getContext('2d');
  const levelEl = document.getElementById('bt-level');
  const tempEl = document.getElementById('bt-temp');
  const progEl = document.getElementById('bt-prog');
  const defectsEl = document.getElementById('bt-defects');
  const modal = document.getElementById('bt-modal');

  let level = 1;
  let temp = 840;
  let progress = 0;
  let defects = 0;
  let hammerFlash = 0;
  let lastTime = performance.now();

  function resetOrder(lvl) {
    level = lvl;
    temp = 860;
    progress = 0;
    defects = 0;
    hammerFlash = 0;
    updateHUD();
  }

  function pumpBellows() {
    temp = Math.min(1150, temp + 95);
    updateHUD();
  }

  function strikeBillet() {
    hammerFlash = 0.18;
    if (temp >= 750 && temp <= 1080) {
      progress = Math.min(100, progress + Math.max(10, 22 - level));
    } else {
      defects += 1;
      progress = Math.min(100, progress + 4);
    }
    updateHUD();
  }

  function quenchOil() {
    if (progress >= 100) {
      resetOrder(level >= 10 ? 1 : level + 1);
    } else {
      temp = Math.max(180, temp - 350);
      updateHUD();
    }
  }

  function updateHUD() {
    levelEl.textContent = `${level} / 10`;
    tempEl.textContent = `${Math.round(temp)} C`;
    progEl.textContent = `${progress}%`;
    defectsEl.textContent = `${defects}`;
  }

  function billetColor(t) {
    if (t > 1000) return '#fef08a';
    if (t > 850) return '#fb923c';
    if (t > 700) return '#dc2626';
    return '#57534e';
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    temp = Math.max(220, temp - (26 + level * 2) * dt);
    hammerFlash = Math.max(0, hammerFlash - dt);
    updateHUD();

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Anvil
    ctx.fillStyle = '#292524';
    ctx.fillRect(260, 230, 380, 70);
    ctx.fillRect(340, 300, 220, 40);

    // Billet
    const width = 180 + progress * 1.4;
    const height = Math.max(22, 46 - progress * 0.2);
    ctx.fillStyle = billetColor(temp);
    ctx.fillRect(450 - width / 2, 230 - height, width, height);

    if (hammerFlash > 0) {
      ctx.fillStyle = 'rgba(254, 240, 138, 0.75)';
      ctx.fillRect(420, 120, 60, 70);
    }

    requestAnimationFrame(loop);
  }

  document.getElementById('bt-bellows-btn').addEventListener('click', pumpBellows);
  document.getElementById('bt-strike-btn').addEventListener('click', strikeBillet);
  document.getElementById('bt-quench-btn').addEventListener('click', quenchOil);
  document.getElementById('bt-restart-btn').addEventListener('click', () => resetOrder(1));
  document.getElementById('bt-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('bt-close-modal').addEventListener('click', () => { modal.hidden = true; });

  window.addEventListener('keydown', (e) => {
    if (e.key === ' ') { e.preventDefault(); strikeBillet(); }
    if (e.key === 'h' || e.key === 'H') pumpBellows();
    if (e.key === 'q' || e.key === 'Q') quenchOil();
    if (e.key === 'Escape') modal.hidden = true;
  });

  resetOrder(1);
  requestAnimationFrame(loop);
})();
