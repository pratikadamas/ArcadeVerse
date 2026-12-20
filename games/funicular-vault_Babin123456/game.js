(() => {
  'use strict';

  const canvas = document.getElementById('vaultCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const errEl = document.getElementById('errDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const riseSlider = document.getElementById('riseSlider');
  const weightSlider = document.getElementById('weightSlider');
  const riseVal = document.getElementById('riseVal');
  const weightVal = document.getElementById('weightVal');
  const buildBtn = document.getElementById('buildBtn');
  const invertBtn = document.getElementById('invertBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  const CX = W / 2;
  const SPRING_Y = 310;
  const HALF_SPAN = 260;

  let stage = 1;
  let score = 0;
  let targetRise = 180;
  let targetWeight = 1.0;
  let showHanging = false;

  function setupStage(lvl) {
    stage = lvl;
    targetRise = 115 + ((lvl * 29) % 130);
    targetWeight = +(0.7 + ((lvl * 0.23) % 1.2)).toFixed(1);
    statusEl.textContent = `Dome ${stage}: Align your catenary thrust curve inside the masonry ring.`;
    updateHud();
    render();
  }

  function catenaryY(normX, rise, weight) {
    const k = 1.2 + weight * 1.1;
    const denom = Math.cosh(k) - 1;
    const val = (Math.cosh(k * normX) - 1) / Math.max(0.01, denom);
    return val * rise;
  }

  function computeErrorPct() {
    const rise = parseFloat(riseSlider.value);
    const weight = parseFloat(weightSlider.value);
    let sum = 0;
    const steps = 24;
    for (let i = 0; i <= steps; i++) {
      const nx = -1 + (2 * i) / steps;
      const yt = catenaryY(nx, targetRise, targetWeight);
      const yc = catenaryY(nx, rise, weight);
      sum += Math.abs(yt - yc);
    }
    return +(sum / ((steps + 1) * targetRise) * 100).toFixed(1);
  }

  function updateHud() {
    const err = computeErrorPct();
    stageEl.textContent = `${stage} / 10`;
    errEl.textContent = `${err.toFixed(1)}%`;
    errEl.style.color = err <= 6.0 ? '#4ade80' : '#f87171';
    scoreEl.textContent = `${score}`;
  }

  function render() {
    ctx.clearRect(0, 0, W, H);
    const rise = parseFloat(riseSlider.value);
    const weight = parseFloat(weightSlider.value);
    const err = computeErrorPct();

    // Springing baseline
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(60, SPRING_Y);
    ctx.lineTo(W - 60, SPRING_Y);
    ctx.stroke();

    // Piers
    ctx.fillStyle = '#475569';
    ctx.fillRect(CX - HALF_SPAN - 36, SPRING_Y, 44, 110);
    ctx.fillRect(CX + HALF_SPAN - 8, SPRING_Y, 44, 110);

    // Target brick dome ring
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 28;
    ctx.beginPath();
    for (let i = 0; i <= 48; i++) {
      const nx = -1 + (2 * i) / 48;
      const x = CX + nx * HALF_SPAN;
      const dy = catenaryY(nx, targetRise, targetWeight);
      const y = showHanging ? SPRING_Y + dy * 0.45 : SPRING_Y - (targetRise - dy);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Player inverted catenary curve
    ctx.strokeStyle = err <= 6.0 ? '#4ade80' : '#f59e0b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 0; i <= 48; i++) {
      const nx = -1 + (2 * i) / 48;
      const x = CX + nx * HALF_SPAN;
      const dy = catenaryY(nx, rise, weight);
      const y = showHanging ? SPRING_Y + dy * 0.45 : SPRING_Y - (rise - dy);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  function lockDome() {
    const err = computeErrorPct();
    if (err <= 6.0) {
      score += 120 + Math.round((6.0 - err) * 20);
      setupStage(stage >= 10 ? 1 : stage + 1);
    } else {
      score = Math.max(0, score - 25);
      statusEl.textContent = `Thrust error ${err.toFixed(1)}% is too high — aim for 6.0% or lower.`;
      updateHud();
    }
  }

  riseSlider.addEventListener('input', () => { riseVal.textContent = riseSlider.value; updateHud(); render(); });
  weightSlider.addEventListener('input', () => { weightVal.textContent = parseFloat(weightSlider.value).toFixed(1); updateHud(); render(); });
  buildBtn.addEventListener('click', lockDome);
  invertBtn.addEventListener('click', () => {
    showHanging = !showHanging;
    invertBtn.textContent = showHanging ? 'Show Inverted Dome' : 'Show Hanging Chain';
    render();
  });
  resetBtn.addEventListener('click', () => { score = 0; setupStage(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); lockDome(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') {
      helpModal.classList.add('hidden');
    }
  });

  setupStage(1);
})();
