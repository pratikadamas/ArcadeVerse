(() => {
  const canvas = document.getElementById('harpCanvas');
  const ctx = canvas.getContext('2d');
  const levelEl = document.getElementById('levelDisplay');
  const targetEl = document.getElementById('targetDisplay');
  const buzzEl = document.getElementById('buzzDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const diskSlider = document.getElementById('diskSlider');
  const pinSlider = document.getElementById('pinSlider');
  const diskVal = document.getElementById('diskVal');
  const pinVal = document.getElementById('pinVal');
  const pluckBtn = document.getElementById('pluckBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const FREQS = [261.6, 293.7, 329.6, 349.2, 392.0, 440.0, 493.9, 523.3, 587.3, 659.3];
  let level = 1;
  let score = 0;
  let targetDisk = 8;
  let targetPin = -6;
  let vib = 0;
  let audioCtx = null;

  function setupLevel(lvl) {
    targetDisk = ((lvl * 7) % 35) - 17;
    targetPin = ((lvl * 11) % 35) - 17;
    updateHud();
    draw();
  }

  function getBuzzError() {
    const d = parseInt(diskSlider.value, 10);
    const p = parseInt(pinSlider.value, 10);
    return Math.abs(d - targetDisk) + Math.abs(p - targetPin);
  }

  function updateHud() {
    const err = getBuzzError();
    levelEl.textContent = `${level} / 10`;
    targetEl.textContent = `${FREQS[(level - 1) % FREQS.length].toFixed(1)} Hz`;
    buzzEl.textContent = err <= 3 ? 'Clean' : err <= 10 ? 'Mild Buzz' : 'High Buzz';
    buzzEl.style.color = err <= 3 ? '#4ade80' : '#f87171';
    scoreEl.textContent = `${score}`;
  }

  function playNote(freq, clean) {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = clean ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.95);
    } catch (_) {}
  }

  function draw() {
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    const cx = W / 2;
    const err = getBuzzError();
    const d = parseInt(diskSlider.value, 10);
    const p = parseInt(pinSlider.value, 10);

    // String
    ctx.strokeStyle = err <= 3 ? '#4ade80' : '#facc15';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, 40);
    ctx.quadraticCurveTo(cx + Math.sin(vib * 20) * (vib * 18), H / 2, cx, H - 40);
    ctx.stroke();

    // Brass fork disks
    [[160, d, 'Upper Fork'], [310, p, 'Lower Pin']].forEach(([y, ang, label]) => {
      ctx.save();
      ctx.translate(cx, y);
      ctx.rotate((ang * Math.PI) / 180);
      ctx.fillStyle = '#ca8a04';
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1a1204';
      ctx.fillRect(-16, -4, 10, 8);
      ctx.fillRect(6, -4, 10, 8);
      ctx.restore();
      ctx.fillStyle = '#c9b091';
      ctx.font = '14px system-ui, sans-serif';
      ctx.fillText(label, cx + 45, y + 5);
    });
  }

  function pluck() {
    vib = 1;
    const err = getBuzzError();
    const freq = FREQS[(level - 1) % FREQS.length];
    playNote(freq, err <= 3);
    if (err <= 3) {
      score += 110 + level * 15;
      level = level >= 10 ? 1 : level + 1;
      setupLevel(level);
    }
  }

  function animate() {
    if (vib > 0) {
      vib = Math.max(0, vib - 0.04);
      draw();
    }
    requestAnimationFrame(animate);
  }

  diskSlider.addEventListener('input', () => { diskVal.textContent = diskSlider.value; updateHud(); draw(); });
  pinSlider.addEventListener('input', () => { pinVal.textContent = pinSlider.value; updateHud(); draw(); });
  pluckBtn.addEventListener('click', pluck);
  resetBtn.addEventListener('click', () => { score = 0; level = 1; setupLevel(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); pluck(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  setupLevel(1);
  requestAnimationFrame(animate);
})();

/* ArcadeVerse Lifecycle Teardown & Resize Hygiene (#4434) */
(function () {
  "use strict";
  let resizeTimer = null;
  window.addEventListener("message", function (e) {
    if (!e || !e.data) return;
    if (e.data.type === "ARCADEVERSE_TEARDOWN") {
      clearTimeout(resizeTimer);
      if (typeof window.audioCtx !== "undefined" && window.audioCtx && typeof window.audioCtx.close === "function") {
        try { window.audioCtx.close(); } catch (_) {}
      }
      if (typeof audioCtx !== "undefined" && audioCtx && typeof audioCtx.close === "function") {
        try { audioCtx.close(); } catch (_) {}
      }
    } else if (e.data.type === "AV_RESIZE") {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        window.dispatchEvent(new Event("resize"));
      }, 120);
    }
  });
})();
