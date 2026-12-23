(() => {
  const canvas = document.getElementById('altCanvas');
  const ctx = canvas.getContext('2d');
  const legEl = document.getElementById('legDisplay');
  const trueAltEl = document.getElementById('trueAltDisplay');
  const indAltEl = document.getElementById('indAltDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const kollsmanSlider = document.getElementById('kollsmanSlider');
  const dampSlider = document.getElementById('dampSlider');
  const kollVal = document.getElementById('kollVal');
  const dampVal = document.getElementById('dampVal');
  const tapBtn = document.getElementById('tapBtn');
  const lockBtn = document.getElementById('lockBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  let leg = 1;
  let score = 0;
  let trueAlt = 4500;
  let localPressure = 29.92;
  let hysteresisLag = 180;

  function setupLeg(lvl) {
    trueAlt = 3000 + lvl * 650;
    localPressure = +(29.10 + ((lvl * 0.17) % 1.4)).toFixed(2);
    hysteresisLag = (lvl % 2 === 0 ? 1 : -1) * (120 + lvl * 18);
    updateHud();
    draw();
  }

  function getIndicatedAlt() {
    const koll = parseFloat(kollsmanSlider.value);
    const trim = parseInt(dampSlider.value, 10);
    const pressureError = (koll - localPressure) * 1000;
    return Math.round(trueAlt + pressureError + hysteresisLag + trim);
  }

  function updateHud() {
    const ind = getIndicatedAlt();
    legEl.textContent = `${leg} / 10`;
    trueAltEl.textContent = `${trueAlt} ft`;
    indAltEl.textContent = `${ind} ft`;
    indAltEl.style.color = Math.abs(ind - trueAlt) <= 45 ? '#4ade80' : '#f87171';
    scoreEl.textContent = `${score}`;
  }

  function draw() {
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    // Altimeter dial
    const cx = 270;
    const cy = H / 2;
    const r = 165;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.stroke();

    for (let i = 0; i < 10; i++) {
      const ang = -Math.PI / 2 + (i / 10) * Math.PI * 2;
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(i), cx + Math.cos(ang) * (r - 26), cy + Math.sin(ang) * (r - 26));
    }

    const ind = getIndicatedAlt();
    const handAng = -Math.PI / 2 + ((ind % 1000) / 1000) * Math.PI * 2;
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(handAng) * (r - 45), cy + Math.sin(handAng) * (r - 45));
    ctx.stroke();

    // Info panel
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '18px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Regional QNH: ${localPressure.toFixed(2)} inHg`, 510, 140);
    ctx.fillText(`Capsule Hysteresis Lag: ${hysteresisLag} ft`, 510, 185);
    ctx.fillStyle = '#93a8cc';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('Tap Bezel to settle jewel bearings, then align Kollsman.', 510, 235);
  }

  function lockCalibration() {
    const err = Math.abs(getIndicatedAlt() - trueAlt);
    if (err <= 45) {
      score += 120 + (45 - err) * 3;
      leg = leg >= 10 ? 1 : leg + 1;
      setupLeg(leg);
    } else {
      score = Math.max(0, score - 20);
      updateHud();
    }
  }

  kollsmanSlider.addEventListener('input', () => { kollVal.textContent = parseFloat(kollsmanSlider.value).toFixed(2); updateHud(); draw(); });
  dampSlider.addEventListener('input', () => { dampVal.textContent = dampSlider.value; updateHud(); draw(); });
  tapBtn.addEventListener('click', () => { hysteresisLag = Math.round(hysteresisLag * 0.25); updateHud(); draw(); });
  lockBtn.addEventListener('click', lockCalibration);
  resetBtn.addEventListener('click', () => { score = 0; leg = 1; setupLeg(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); lockCalibration(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  setupLeg(1);
})();

/* Issue #4541: HiDPI DevicePixelRatio Canvas Scaling & Lifecycle Guard */
(function initHiDpiCanvas_4541() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  let rafId = 0;
  let destroyed = false;
  function getDpr() {
    const raw = Number(window.devicePixelRatio || 1);
    if (!Number.isFinite(raw) || raw < 1) return 1;
    return Math.min(raw, 2);
  }
  function scaleCanvases() {
    if (destroyed) return;
    const dpr = getDpr();
    const list = document.querySelectorAll("canvas");
    for (let i = 0; i < list.length; i += 1) {
      const c = list[i];
      if (!c || typeof c.getBoundingClientRect !== "function") continue;
      const rect = c.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width || c.clientWidth || c.width || 300));
      const h = Math.max(1, Math.round(rect.height || c.clientHeight || c.height || 150));
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
        c.style.width = w + "px";
        c.style.height = h + "px";
      }
      const ctx = typeof c.getContext === "function" ? c.getContext("2d") : null;
      if (ctx && typeof ctx.setTransform === "function") {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    }
  }
  function scheduleScale() {
    if (destroyed || rafId) return;
    const raf = typeof requestAnimationFrame === "function" ? requestAnimationFrame : function (cb) { return setTimeout(cb, 16); };
    rafId = raf(function () {
      rafId = 0;
      scaleCanvases();
    });
  }
  function onMessage(event) {
    const type = event && event.data && event.data.type;
    if (type === "AV_RESIZE") {
      scheduleScale();
    } else if (type === "ARCADEVERSE_TEARDOWN") {
      destroyed = true;
      if (rafId) {
        if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafId);
        else clearTimeout(rafId);
        rafId = 0;
      }
      window.removeEventListener("resize", scheduleScale);
      window.removeEventListener("message", onMessage);
    }
  }
  window.addEventListener("resize", scheduleScale, { passive: true });
  window.addEventListener("message", onMessage);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", scheduleScale, { once: true });
  } else {
    scheduleScale();
  }
  window.__avHiDpi_4541 = { getDpr, scaleCanvases, scheduleScale };
})();
