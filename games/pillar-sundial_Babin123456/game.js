(() => {
  'use strict';

  const canvas = document.getElementById('dialCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const latEl = document.getElementById('latDisplay');
  const errEl = document.getElementById('errDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const gnomonSlider = document.getElementById('gnomonSlider');
  const eotSlider = document.getElementById('eotSlider');
  const gnomonVal = document.getElementById('gnomonVal');
  const eotVal = document.getElementById('eotVal');
  const lockBtn = document.getElementById('lockBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  const CX = W / 2;

  let stage = 1;
  let score = 0;
  let targetLat = 40;
  let targetEoT = 5;

  function setupStage(lvl) {
    stage = lvl;
    targetLat = 20 + ((lvl * 7) % 42);
    targetEoT = ((lvl * 5) % 27) - 13;
    statusEl.textContent = `Site ${stage}: Set Gnomon near ${targetLat} deg N and compensate ${targetEoT >= 0 ? '+' : ''}${targetEoT} min EoT.`;
    updateHud();
    render();
  }

  function isAligned() {
    const latErr = Math.abs(parseInt(gnomonSlider.value, 10) - targetLat);
    const eotErr = Math.abs(parseInt(eotSlider.value, 10) - targetEoT);
    return { ok: latErr <= 2 && eotErr <= 2, latErr, eotErr };
  }

  function updateHud() {
    const { ok, latErr } = isAligned();
    stageEl.textContent = `${stage} / 10`;
    latEl.textContent = `${targetLat} deg N`;
    errEl.textContent = `${latErr.toFixed(1)} deg`;
    errEl.style.color = ok ? '#4ade80' : '#f87171';
    scoreEl.textContent = String(score);
  }

  function render() {
    ctx.clearRect(0, 0, W, H);
    const { ok, eotErr } = isAligned();
    const tilt = (parseInt(gnomonSlider.value, 10) * Math.PI) / 180;

    // Brass cylinder body
    ctx.fillStyle = '#78350f';
    ctx.fillRect(CX - 90, 90, 180, 300);
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 3;
    ctx.strokeRect(CX - 90, 90, 180, 300);

    // Solar noon meridian line
    ctx.strokeStyle = 'rgba(74, 222, 128, 0.5)';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(CX, 90);
    ctx.lineTo(CX, 390);
    ctx.stroke();
    ctx.setLineDash([]);

    // Gnomon arm
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(CX - 90, 140);
    ctx.lineTo(CX - 90 - Math.cos(tilt) * 85, 140 - Math.sin(tilt) * 85);
    ctx.stroke();

    // Shadow cast onto pillar face
    const shadowX = CX + (parseInt(eotSlider.value, 10) - targetEoT) * 8;
    ctx.fillStyle = ok ? '#4ade80' : '#f59e0b';
    ctx.fillRect(shadowX - 5, 140, 10, 220);

    ctx.fillStyle = '#e5e7eb';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText(`Target EoT: ${targetEoT >= 0 ? '+' : ''}${targetEoT} min (Err: ${eotErr} min)`, 40, 50);
  }

  function lockNoon() {
    const { ok } = isAligned();
    if (ok) {
      score += 120 + stage * 15;
      setupStage(stage >= 10 ? 1 : stage + 1);
    } else {
      score = Math.max(0, score - 25);
      statusEl.textContent = 'Shadow off meridian — refine both Gnomon Tilt and EoT Trim.';
      updateHud();
    }
  }

  gnomonSlider.addEventListener('input', () => { gnomonVal.textContent = gnomonSlider.value; updateHud(); render(); });
  eotSlider.addEventListener('input', () => { eotVal.textContent = eotSlider.value; updateHud(); render(); });
  lockBtn.addEventListener('click', lockNoon);
  resetBtn.addEventListener('click', () => { score = 0; setupStage(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); lockNoon(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') helpModal.classList.add('hidden');
  });

  setupStage(1);
})();
