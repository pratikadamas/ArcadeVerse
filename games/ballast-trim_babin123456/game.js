(function () {
  'use strict';

  const MISSIONS = [
    { name: 'Shelf Arch', targetPitch: 5 },
    { name: 'Kelp Canyon', targetPitch: -8 },
    { name: 'Basalt Gate', targetPitch: 12 },
    { name: 'Thermocline', targetPitch: -14 },
    { name: 'Rift Narrows', targetPitch: 9 },
    { name: 'Sunken Arch', targetPitch: -6 },
    { name: 'Coral Tunnel', targetPitch: 15 },
    { name: 'Abyssal Sill', targetPitch: -12 },
    { name: 'Trench Lip', targetPitch: 18 },
    { name: 'Mariana Gate', targetPitch: -16 }
  ];

  const canvas = document.getElementById('trim-canvas');
  const ctx = canvas.getContext('2d');
  const trimSlider = document.getElementById('trim-slider');
  const missionLabel = document.getElementById('mission-label');
  const pitchLabel = document.getElementById('pitch-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;

  function render() {
    const m = MISSIONS[idx];
    const pitch = parseInt(trimSlider.value, 10);
    missionLabel.textContent = 'Trench ' + (idx + 1) + ' / ' + MISSIONS.length + ' (' + m.name + ', Target ' + m.targetPitch + ' deg)';
    pitchLabel.textContent = 'Pitch: ' + pitch + ' deg';

    ctx.fillStyle = '#050f1c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Submarine
    ctx.save();
    ctx.translate(220, 160);
    ctx.rotate((pitch * Math.PI) / 180);
    ctx.fillStyle = '#8b949e';
    ctx.beginPath();
    ctx.ellipse(0, 0, 55, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Target arch
    ctx.save();
    ctx.translate(540, 160);
    ctx.rotate((m.targetPitch * Math.PI) / 180);
    ctx.strokeStyle = '#7ee787';
    ctx.lineWidth = 4;
    ctx.strokeRect(-20, -32, 40, 64);
    ctx.restore();
  }

  trimSlider.addEventListener('input', render);

  document.getElementById('thread-btn').addEventListener('click', function () {
    const m = MISSIONS[idx];
    const pitch = parseInt(trimSlider.value, 10);
    if (Math.abs(pitch - m.targetPitch) <= 3) {
      feedbackMsg.textContent = 'Arch threaded cleanly! Advancing to next trench.';
      idx = (idx + 1) % MISSIONS.length;
      render();
    } else {
      feedbackMsg.textContent = 'Adjust Trim Tank Balance near ' + m.targetPitch + ' deg.';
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

/* Issue #4603: HiDPI DevicePixelRatio Canvas Scaling & Lifecycle Guard */
(function initHiDpiCanvas_4603() {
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
  window.__avHiDpi_4603 = { getDpr, scaleCanvases, scheduleScale };
})();
