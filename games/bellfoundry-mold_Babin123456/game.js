(() => {
  const canvas = document.getElementById('foundryCanvas');
  const ctx = canvas.getContext('2d');
  const levelEl = document.getElementById('levelDisplay');
  const targetEl = document.getElementById('targetDisplay');
  const currentEl = document.getElementById('currentDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const tempSlider = document.getElementById('tempSlider');
  const ventSlider = document.getElementById('ventSlider');
  const tempVal = document.getElementById('tempVal');
  const ventVal = document.getElementById('ventVal');
  const pourBtn = document.getElementById('pourBtn');
  const shaveBtn = document.getElementById('shaveBtn');
  const strikeBtn = document.getElementById('strikeBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const TARGETS = [261.6, 293.7, 329.6, 349.2, 392.0, 440.0, 493.9, 523.3, 587.3, 659.3];
  let level = 1;
  let score = 0;
  let castDone = false;
  let integrity = 100;
  let currentHz = 276.0;
  let ringPulse = 0;
  let audioCtx = null;

  function setupLevel(lvl) {
    castDone = false;
    integrity = 100;
    const target = TARGETS[(lvl - 1) % TARGETS.length];
    currentHz = Math.round((target + 12 + (lvl % 4) * 3) * 10) / 10;
    updateHud();
  }

  function playBell(freq, quality) {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const now = audioCtx.currentTime;
      [1, 2, 2.4, 3].forEach((mult, idx) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * mult, now);
        gain.gain.setValueAtTime((0.18 / (idx + 1)) * (quality / 100), now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.4 / (idx + 1));
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 1.5);
      });
    } catch (_) {}
  }

  function updateHud() {
    const target = TARGETS[(level - 1) % TARGETS.length];
    levelEl.textContent = `${level} / 10`;
    targetEl.textContent = `${target.toFixed(1)} Hz`;
    currentEl.textContent = `${currentHz.toFixed(1)} Hz`;
    scoreEl.textContent = `${score}`;
  }

  function pourCast() {
    const temp = parseInt(tempSlider.value, 10);
    const vent = parseInt(ventSlider.value, 10);
    const tempErr = Math.abs(temp - 1120) * 0.25;
    const ventPenalty = Math.max(0, 70 - vent) * 0.6;
    integrity = Math.max(35, Math.round(100 - tempErr - ventPenalty));
    castDone = true;
    ringPulse = 1;
    draw();
  }

  function shaveLip() {
    if (!castDone) return;
    currentHz = Math.max(100, Math.round((currentHz - 2.0) * 10) / 10);
    updateHud();
    draw();
  }

  function strikeBell() {
    if (!castDone) return;
    ringPulse = 1;
    const target = TARGETS[(level - 1) % TARGETS.length];
    playBell(currentHz, integrity);
    if (Math.abs(currentHz - target) <= 2.0) {
      score += integrity * 2;
      level = level >= 10 ? 1 : level + 1;
      setupLevel(level);
    }
    draw();
  }

  function draw() {
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    // Mold pit
    ctx.fillStyle = '#1f150e';
    ctx.fillRect(140, 60, 620, 360);
    ctx.strokeStyle = '#5c4028';
    ctx.lineWidth = 3;
    ctx.strokeRect(140, 60, 620, 360);

    // Bell silhouette
    ctx.save();
    ctx.translate(W / 2, 260);
    ctx.beginPath();
    ctx.moveTo(-110, 110);
    ctx.quadraticCurveTo(-75, 40, -65, -80);
    ctx.quadraticCurveTo(0, -135, 65, -80);
    ctx.quadraticCurveTo(75, 40, 110, 110);
    ctx.closePath();
    ctx.fillStyle = castDone ? '#d97706' : '#3a281a';
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.stroke();

    if (ringPulse > 0) {
      ctx.strokeStyle = `rgba(251, 191, 36, ${ringPulse * 0.6})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 10, 145 + (1 - ringPulse) * 40, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Status text
    ctx.fillStyle = '#fdf3e7';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(castDone ? `Cast Integrity: ${integrity}%` : 'Ready to Pour Bronze (78% Cu / 22% Sn)', 165, 92);
  }

  function animate() {
    if (ringPulse > 0) {
      ringPulse = Math.max(0, ringPulse - 0.03);
      draw();
    }
    requestAnimationFrame(animate);
  }

  tempSlider.addEventListener('input', () => { tempVal.textContent = tempSlider.value; });
  ventSlider.addEventListener('input', () => { ventVal.textContent = ventSlider.value; });
  pourBtn.addEventListener('click', pourCast);
  shaveBtn.addEventListener('click', shaveLip);
  strikeBtn.addEventListener('click', strikeBell);
  resetBtn.addEventListener('click', () => { score = 0; level = 1; setupLevel(1); draw(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));

  setupLevel(1);
  draw();
  requestAnimationFrame(animate);
})();

/* ArcadeVerse Lifecycle Teardown & Resize Hygiene (#4433) */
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
