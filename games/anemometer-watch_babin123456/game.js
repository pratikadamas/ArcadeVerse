(function () {
  'use strict';

  const SHIFTS = [
    { name: 'Morning Breeze', wind: 14, hpa: 1018, flag: 'clear' },
    { name: 'Choppy Sound', wind: 26, hpa: 1008, flag: 'small' },
    { name: 'Channel Squall', wind: 38, hpa: 996, flag: 'gale' },
    { name: 'Equinox Gale', wind: 52, hpa: 982, flag: 'storm' },
    { name: 'Trade Wind', wind: 18, hpa: 1015, flag: 'clear' },
    { name: 'Barometric Drop', wind: 30, hpa: 1004, flag: 'small' },
    { name: 'Northwester', wind: 42, hpa: 992, flag: 'gale' },
    { name: 'Tempest Front', wind: 58, hpa: 976, flag: 'storm' },
    { name: 'Coastal Gust', wind: 28, hpa: 1006, flag: 'small' },
    { name: 'Hurricane Watch', wind: 64, hpa: 968, flag: 'storm' }
  ];

  const canvas = document.getElementById('anemo-canvas');
  const ctx = canvas.getContext('2d');
  const flagSelect = document.getElementById('flag-select');
  const shiftLabel = document.getElementById('shift-label');
  const windLabel = document.getElementById('wind-label');
  const baroLabel = document.getElementById('baro-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;
  let angle = 0;

  function step() {
    const s = SHIFTS[idx];
    angle += s.wind * 0.004;
    shiftLabel.textContent = 'Squall ' + (idx + 1) + ' / ' + SHIFTS.length + ' (' + s.name + ')';
    windLabel.textContent = 'Wind: ' + s.wind + ' kn';
    baroLabel.textContent = 'Barometer: ' + s.hpa + ' hPa';

    ctx.fillStyle = '#06111c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Cup anemometer rotor
    ctx.save();
    ctx.translate(canvas.width * 0.5, canvas.height * 0.5);
    ctx.rotate(angle);
    ctx.strokeStyle = '#8b949e';
    ctx.lineWidth = 4;
    for (let i = 0; i < 3; i++) {
      ctx.rotate((Math.PI * 2) / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(80, 0);
      ctx.stroke();
      ctx.fillStyle = '#58a6ff';
      ctx.beginPath();
      ctx.arc(80, 0, 12, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    requestAnimationFrame(step);
  }

  document.getElementById('hoist-btn').addEventListener('click', function () {
    const s = SHIFTS[idx];
    if (flagSelect.value === s.flag) {
      feedbackMsg.textContent = 'Correct storm signal hoisted! Advancing to next squall.';
      idx = (idx + 1) % SHIFTS.length;
    } else {
      feedbackMsg.textContent = 'Incorrect flag for ' + s.wind + ' kn. Check the wind ranges.';
    }
  });

  document.getElementById('help-btn').addEventListener('click', function () {
    helpModal.classList.remove('hidden');
  });
  document.getElementById('close-help').addEventListener('click', function () {
    helpModal.classList.add('hidden');
  });

  step();
})();

/* Issue #4543: HiDPI DevicePixelRatio Canvas Scaling & Lifecycle Guard */
(function initHiDpiCanvas_4543() {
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
  window.__avHiDpi_4543 = { getDpr, scaleCanvases, scheduleScale };
})();
