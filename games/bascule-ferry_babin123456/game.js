(function () {
  'use strict';

  const SCHEDULES = [
    { name: 'Slack Tide', target: 40 },
    { name: 'Morning Ebb', target: 55 },
    { name: 'Flood Surge', target: 70 },
    { name: 'Spring Current', target: 80 },
    { name: 'Neap Drift', target: 35 },
    { name: 'Mid-Day Rush', target: 65 },
    { name: 'Evening Tide', target: 50 },
    { name: 'Gale Crossing', target: 85 },
    { name: 'Storm Ebb', target: 90 },
    { name: 'Grand Ferry', target: 75 }
  ];

  const canvas = document.getElementById('bascule-canvas');
  const ctx = canvas.getContext('2d');
  const tensionSlider = document.getElementById('tension-slider');
  const schedLabel = document.getElementById('sched-label');
  const tensionLabel = document.getElementById('tension-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;

  function render() {
    const s = SCHEDULES[idx];
    const ten = parseFloat(tensionSlider.value);
    schedLabel.textContent = 'Schedule ' + (idx + 1) + ' / ' + SCHEDULES.length + ' (' + s.name + ', Target ' + s.target + '%)';
    tensionLabel.textContent = 'Chain Tension: ' + ten + '%';

    ctx.fillStyle = '#06111c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Catenary guide chain
    const sag = (100 - ten) * 0.8;
    ctx.strokeStyle = '#d29922';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(60, 180);
    ctx.quadraticCurveTo(380, 180 + sag, 700, 180);
    ctx.stroke();

    // Ferry
    ctx.fillStyle = '#58a6ff';
    ctx.fillRect(350, 165 + sag * 0.5, 60, 22);
  }

  tensionSlider.addEventListener('input', render);

  document.getElementById('cross-btn').addEventListener('click', function () {
    const s = SCHEDULES[idx];
    const ten = parseFloat(tensionSlider.value);
    if (Math.abs(ten - s.target) <= 8) {
      feedbackMsg.textContent = 'Ferry docked cleanly! Advancing to next schedule.';
      idx = (idx + 1) % SCHEDULES.length;
      render();
    } else {
      feedbackMsg.textContent = 'Adjust chain tension near ' + s.target + '%.';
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

/* Issue #4607: HiDPI DevicePixelRatio Canvas Scaling & Lifecycle Guard */
(function initHiDpiCanvas_4607() {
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
  window.__avHiDpi_4607 = { getDpr, scaleCanvases, scheduleScale };
})();
