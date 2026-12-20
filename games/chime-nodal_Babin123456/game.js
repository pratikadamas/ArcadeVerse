(() => {
  'use strict';

  const canvas = document.getElementById('chimeCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const sustainEl = document.getElementById('sustainDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const posSlider = document.getElementById('posSlider');
  const posVal = document.getElementById('posVal');
  const strikeBtn = document.getElementById('strikeBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  const FREQS = [261.6, 293.7, 329.6, 349.2, 392.0, 440.0, 493.9, 523.3, 587.3, 659.3];

  let stage = 1;
  let score = 0;
  let vib = 0;
  let audioCtx = null;
  let rafId = null;
  let lastTime = performance.now();

  function getErr() {
    return Math.abs(parseFloat(posSlider.value) - 22.4);
  }

  function updateHud() {
    const err = getErr();
    stageEl.textContent = `${stage} / 10`;
    sustainEl.textContent = err <= 1.2 ? 'Pure Node' : 'Damped';
    sustainEl.style.color = err <= 1.2 ? '#4ade80' : '#f87171';
    scoreEl.textContent = String(score);
  }

  function playChime(freq, pure) {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (pure ? 1.8 : 0.25));
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + (pure ? 1.9 : 0.3));
    } catch (_) {}
  }

  function drillStrike() {
    vib = 1;
    const err = getErr();
    const pure = err <= 1.2;
    playChime(FREQS[(stage - 1) % FREQS.length], pure);
    if (pure) {
      score += 130 + stage * 15;
      stage = stage >= 10 ? 1 : stage + 1;
      statusEl.textContent = `Pure nodal sustain! Advancing to tube ${stage}.`;
    } else {
      score = Math.max(0, score - 20);
      statusEl.textContent = 'Damped tone — drill closer to the 22.4% fundamental node!';
    }
    updateHud();
  }

  function render(dt) {
    if (vib > 0) vib = Math.max(0, vib - dt * 1.6);
    ctx.clearRect(0, 0, W, H);

    const startX = 120;
    const len = 660;
    const cy = H / 2;
    const posPct = parseFloat(posSlider.value) / 100;
    const pinX = startX + len * posPct;
    const nodeX = startX + len * 0.224;

    // Vibrating brass tube
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 22;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const x = startX + t * len;
      const mode = Math.cos((t - 0.5) * Math.PI * 1.5);
      const y = cy + Math.sin(vib * 28) * vib * 16 * mode;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // True nodal guide line
    ctx.strokeStyle = 'rgba(74, 222, 128, 0.55)';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(nodeX, 90);
    ctx.lineTo(nodeX, H - 90);
    ctx.stroke();
    ctx.setLineDash([]);

    // Player drilled suspension pin
    ctx.fillStyle = getErr() <= 1.2 ? '#4ade80' : '#f59e0b';
    ctx.beginPath();
    ctx.arc(pinX, cy, 12, 0, Math.PI * 2);
    ctx.fill();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    render(dt);
    rafId = requestAnimationFrame(loop);
  }

  posSlider.addEventListener('input', () => { posVal.textContent = parseFloat(posSlider.value).toFixed(1); updateHud(); });
  strikeBtn.addEventListener('click', drillStrike);
  resetBtn.addEventListener('click', () => { stage = 1; score = 0; updateHud(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); drillStrike(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') {
      if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
      if (audioCtx) { audioCtx.close().catch(() => {}); audioCtx = null; }
    }
  });

  updateHud();
  rafId = requestAnimationFrame(loop);
})();
