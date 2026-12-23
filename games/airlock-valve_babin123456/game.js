(function () {
  'use strict';

  const EVAS = [
    { name: 'Vacuum Depressurize', target: 0 },
    { name: 'Suit Pre-breathe', target: 30 },
    { name: 'Module Dock', target: 100 },
    { name: 'Cargo Transfer', target: 50 },
    { name: 'Hull Patch', target: 0 },
    { name: 'Lab Equalize', target: 85 },
    { name: 'Solar Array', target: 0 },
    { name: 'Cupola Seal', target: 100 },
    { name: 'Thruster EVA', target: 25 },
    { name: 'Grand Station', target: 100 }
  ];

  const canvas = document.getElementById('airlock-canvas');
  const ctx = canvas.getContext('2d');
  const pressSlider = document.getElementById('press-slider');
  const evaLabel = document.getElementById('eva-label');
  const pressLabel = document.getElementById('press-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;

  function render() {
    const e = EVAS[idx];
    const p = parseInt(pressSlider.value, 10);
    evaLabel.textContent = 'EVA ' + (idx + 1) + ' / ' + EVAS.length + ' (' + e.name + ', Target ' + e.target + ' kPa)';
    pressLabel.textContent = 'Chamber: ' + p + ' kPa';

    ctx.fillStyle = '#060a10';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#8b949e';
    ctx.lineWidth = 4;
    ctx.strokeRect(220, 70, 320, 180);

    ctx.fillStyle = 'rgba(88, 166, 255, ' + (p / 120) + ')';
    ctx.fillRect(224, 74, 312, 172);
  }

  pressSlider.addEventListener('input', render);

  document.getElementById('cycle-btn').addEventListener('click', function () {
    const e = EVAS[idx];
    const p = parseInt(pressSlider.value, 10);
    if (Math.abs(p - e.target) <= 5) {
      feedbackMsg.textContent = 'Airlock cycled safely! Advancing to next EVA.';
      idx = (idx + 1) % EVAS.length;
      render();
    } else {
      feedbackMsg.textContent = 'Match target pressure ' + e.target + ' kPa (+/- 5 kPa).';
    }
  });

  document.getElementById('help-btn').addEventListener('click', function () {
    helpModal.classList.remove('hidden');
  });
  document.getElementById('close-help').addEventListener('click', function () {
    helpModal.classList.add('hidden');
  });

  render();
})();

/* Issue #4539: HiDPI DevicePixelRatio Canvas Scaling & Lifecycle Guard */
(function initHiDpiCanvas_4539() {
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
  window.__avHiDpi_4539 = { getDpr, scaleCanvases, scheduleScale };
})();
