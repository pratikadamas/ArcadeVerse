(() => {
  const canvas = document.getElementById('af-canvas');
  const ctx = canvas.getContext('2d');
  const freqInput = document.getElementById('af-freq');
  const levelEl = document.getElementById('af-level');
  const refEl = document.getElementById('af-ref');
  const curEl = document.getElementById('af-cur');
  const beatEl = document.getElementById('af-beat');
  const lockBtn = document.getElementById('af-lock-btn');
  const modal = document.getElementById('af-modal');

  const pitches = [440, 261.6, 329.6, 392.0, 523.3, 293.7, 349.2, 493.9, 587.3, 659.3];
  let idx = 0;
  let phase = 0;
  let audioCtx = null;
  if (typeof window !== 'undefined') {
    window.addEventListener('message', (e) => {
      if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') {
        if (audioCtx && audioCtx.state !== 'closed') {
          try { audioCtx.close(); } catch (_) {}
        }
        audioCtx = null;
      }
    });
  }

  function strikeAudio() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const now = audioCtx.currentTime;
    const refFreq = pitches[idx];
    const curFreq = Number(freqInput.value);

    [refFreq, curFreq].forEach((f) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 1.45);
    });
  }

  function updateHUD() {
    const refFreq = pitches[idx];
    const curFreq = Number(freqInput.value);
    const beat = Math.abs(refFreq - curFreq);
    levelEl.textContent = `${idx + 1} / 10`;
    refEl.textContent = `${refFreq.toFixed(1)} Hz`;
    curEl.textContent = `${curFreq.toFixed(1)} Hz`;
    beatEl.textContent = `${beat.toFixed(1)} Hz`;
    lockBtn.disabled = beat > 0.5;
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const refFreq = pitches[idx];
    const curFreq = Number(freqInput.value);
    const beat = Math.abs(refFreq - curFreq);
    const midY = canvas.height / 2;

    ctx.strokeStyle = beat <= 0.5 ? '#34d399' : '#818cf8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let x = 0; x <= canvas.width; x += 3) {
      const t = (x / canvas.width) * Math.PI * 10 + phase;
      const env = Math.cos((x / canvas.width) * Math.PI * Math.max(0.2, beat * 0.6) + phase * 0.5);
      const y = midY + Math.sin(t) * env * 115;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    phase += 0.06;
    requestAnimationFrame(draw);
  }

  freqInput.addEventListener('input', updateHUD);
  document.getElementById('af-strike-btn').addEventListener('click', strikeAudio);
  lockBtn.addEventListener('click', () => {
    idx = (idx + 1) % pitches.length;
    freqInput.value = Math.max(220, Math.min(660, Math.round(pitches[idx] - 12)));
    updateHUD();
  });
  document.getElementById('af-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('af-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

  updateHUD();
  requestAnimationFrame(draw);
})();
