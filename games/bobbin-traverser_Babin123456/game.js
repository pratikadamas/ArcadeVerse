(() => {
  'use strict';

  const canvas = document.getElementById('coilCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const layerEl = document.getElementById('layerDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const pitchSlider = document.getElementById('pitchSlider');
  const pitchVal = document.getElementById('pitchVal');
  const flipBtn = document.getElementById('flipBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  const LEFT_X = 180;
  const RIGHT_X = W - 180;

  let stage = 1;
  let layers = 0;
  let score = 0;
  let guideX = LEFT_X + 10;
  let dir = 1;
  let rafId = null;
  let lastTime = performance.now();

  function updateHud() {
    stageEl.textContent = `${stage} / 10`;
    layerEl.textContent = `${layers} / 4`;
    scoreEl.textContent = String(score);
  }

  function reverseTraverse() {
    const atRight = dir === 1 && guideX >= RIGHT_X - 58;
    const atLeft = dir === -1 && guideX <= LEFT_X + 58;
    if (atRight || atLeft) {
      dir *= -1;
      layers += 1;
      score += 90 + stage * 15;
      if (layers >= 4) {
        layers = 0;
        stage = stage >= 10 ? 1 : stage + 1;
        statusEl.textContent = `Coil complete! Starting HV bobbin ${stage}.`;
      } else {
        statusEl.textContent = `Clean flange reversal! Winding layer ${layers + 1}.`;
      }
    } else {
      dir *= -1;
      score = Math.max(0, score - 15);
      statusEl.textContent = 'Reversed early — wait until the wire guide reaches the green flange!';
    }
    updateHud();
  }

  function step(dt) {
    const pitch = parseInt(pitchSlider.value, 10);
    const speed = 135 + pitch * 1.9 + stage * 14;
    guideX += dir * speed * dt;
    if (guideX > RIGHT_X - 10) {
      guideX = RIGHT_X - 10;
      dir = -1;
      score = Math.max(0, score - 15);
      statusEl.textContent = 'Wire piled up against right flange! Reverse slightly earlier.';
      updateHud();
    } else if (guideX < LEFT_X + 10) {
      guideX = LEFT_X + 10;
      dir = 1;
      score = Math.max(0, score - 15);
      statusEl.textContent = 'Wire piled up against left flange! Reverse slightly earlier.';
      updateHud();
    }
  }

  function render() {
    ctx.clearRect(0, 0, W, H);

    // Bobbin flanges
    ctx.fillStyle = '#475569';
    ctx.fillRect(LEFT_X - 18, 130, 18, 200);
    ctx.fillRect(RIGHT_X, 130, 18, 200);

    // Reversal target bands
    ctx.fillStyle = 'rgba(74, 222, 128, 0.25)';
    ctx.fillRect(LEFT_X, 145, 58, 170);
    ctx.fillRect(RIGHT_X - 58, 145, 58, 170);

    // Wound copper layers
    const layerH = 26 + layers * 22;
    ctx.fillStyle = '#b45309';
    ctx.fillRect(LEFT_X, H / 2 - layerH / 2, RIGHT_X - LEFT_X, layerH);

    // Active traverse wire guide
    ctx.fillStyle = '#facc15';
    ctx.fillRect(guideX - 6, 85, 12, 290);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(guideX, 85);
    ctx.lineTo(guideX, H / 2);
    ctx.stroke();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    step(dt);
    render();
    rafId = requestAnimationFrame(loop);
  }

  pitchSlider.addEventListener('input', () => { pitchVal.textContent = pitchSlider.value; });
  flipBtn.addEventListener('click', reverseTraverse);
  resetBtn.addEventListener('click', () => { stage = 1; layers = 0; score = 0; guideX = LEFT_X + 10; dir = 1; updateHud(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); reverseTraverse(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN' && rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  });

  updateHud();
  rafId = requestAnimationFrame(loop);
})();
