(function () {
  'use strict';

  const VOYAGES = [
    { name: 'Lisbon Departure', lat: 38.7, lon: -9.1, drift: 15, rollAmp: 2.0, cloud: 0.1 },
    { name: 'Madeira Crossing', lat: 32.6, lon: -16.9, drift: -20, rollAmp: 2.8, cloud: 0.2 },
    { name: 'Canary Current', lat: 28.1, lon: -15.4, drift: 30, rollAmp: 3.2, cloud: 0.25 },
    { name: 'Cape Verde Reach', lat: 16.9, lon: -24.9, drift: -35, rollAmp: 3.5, cloud: 0.3 },
    { name: 'Mid-Atlantic Doldrums', lat: 12.5, lon: -38.0, drift: 10, rollAmp: 1.5, cloud: 0.4 },
    { name: 'Trade Wind Run', lat: 18.2, lon: -52.4, drift: -45, rollAmp: 4.0, cloud: 0.25 },
    { name: 'Bermuda Triangle Edge', lat: 26.4, lon: -66.8, drift: 55, rollAmp: 4.5, cloud: 0.35 },
    { name: 'Gulf Stream Surge', lat: 35.2, lon: -71.0, drift: -60, rollAmp: 5.0, cloud: 0.3 },
    { name: 'Grand Banks Fog', lat: 44.5, lon: -50.2, drift: 40, rollAmp: 4.2, cloud: 0.5 },
    { name: 'North Atlantic Gale', lat: 51.0, lon: -32.0, drift: -75, rollAmp: 6.0, cloud: 0.45 },
    { name: 'Azores Return', lat: 37.7, lon: -25.6, drift: 25, rollAmp: 3.6, cloud: 0.2 },
    { name: 'Homeward Landfall', lat: 41.1, lon: -8.6, drift: 0, rollAmp: 2.2, cloud: 0.15 }
  ];

  const canvas = document.getElementById('astro-canvas');
  const ctx = canvas.getContext('2d');
  const alidadeSlider = document.getElementById('alidade-slider');
  const driftSlider = document.getElementById('drift-slider');
  const voyageLabel = document.getElementById('voyage-label');
  const targetFix = document.getElementById('target-fix');
  const currentFix = document.getElementById('current-fix');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let voyageIdx = 0;
  let t = 0;

  function loadVoyage(idx) {
    voyageIdx = (idx + VOYAGES.length) % VOYAGES.length;
    const v = VOYAGES[voyageIdx];
    voyageLabel.textContent = 'Voyage ' + (voyageIdx + 1) + ' / ' + VOYAGES.length + ' (' + v.name + ')';
    targetFix.textContent = 'Target: ' + v.lat.toFixed(1) + ' N, ' + Math.abs(v.lon).toFixed(1) + ' W';
    feedbackMsg.textContent = 'Sight Polaris to match latitude ' + v.lat.toFixed(1) + ' deg and drift ' + v.drift + ' deg.';
  }

  function draw() {
    t += 0.03;
    const v = VOYAGES[voyageIdx];
    const roll = Math.sin(t * 1.7) * v.rollAmp;
    const alidade = parseFloat(alidadeSlider.value);
    const effectiveAlt = alidade + roll;
    currentFix.textContent = 'Sighting: ' + effectiveAlt.toFixed(1) + ' deg';

    ctx.fillStyle = '#060b12';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Horizon line tilted by deck roll
    const cx = canvas.width * 0.5;
    const cy = canvas.height * 0.62;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((roll * Math.PI) / 180);
    ctx.strokeStyle = '#1f6feb';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-400, 0);
    ctx.lineTo(400, 0);
    ctx.stroke();

    // Polaris star at target latitude
    const starY = -v.lat * 2.5;
    ctx.fillStyle = '#f4d35e';
    ctx.beginPath();
    ctx.arc(0, starY, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Brass astrolabe ring
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 120, 0, Math.PI * 2);
    ctx.stroke();

    // Alidade pointer
    const rad = (-alidade * Math.PI) / 180;
    ctx.strokeStyle = '#ff7b72';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-Math.cos(rad) * 115, -Math.sin(rad) * 115);
    ctx.lineTo(Math.cos(rad) * 115, Math.sin(rad) * 115);
    ctx.stroke();
    ctx.restore();

    requestAnimationFrame(draw);
  }

  document.getElementById('sight-btn').addEventListener('click', function () {
    const v = VOYAGES[voyageIdx];
    const roll = Math.sin(t * 1.7) * v.rollAmp;
    const sightedLat = parseFloat(alidadeSlider.value) + roll;
    const drift = parseFloat(driftSlider.value);
    const latErr = Math.abs(sightedLat - v.lat);
    const driftErr = Math.abs(drift - v.drift);

    if (latErr <= 2.5 && driftErr <= 15) {
      feedbackMsg.textContent = 'Fix logged! Error: ' + latErr.toFixed(1) + ' deg. Advancing to next voyage.';
      loadVoyage(voyageIdx + 1);
    } else {
      feedbackMsg.textContent = 'Off course (lat err ' + latErr.toFixed(1) + ' deg, drift err ' + driftErr.toFixed(0) + ' deg). Adjust and re-sight.';
    }
  });

  document.getElementById('next-btn').addEventListener('click', function () {
    loadVoyage(voyageIdx + 1);
  });

  document.getElementById('help-btn').addEventListener('click', function () {
    helpModal.classList.remove('hidden');
  });

  document.getElementById('close-help').addEventListener('click', function () {
    helpModal.classList.add('hidden');
  });

  loadVoyage(0);
  draw();
})();

/* Issue #4599: HiDPI DevicePixelRatio Canvas Scaling & Lifecycle Guard */
(function initHiDpiCanvas_4599() {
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
  window.__avHiDpi_4599 = { getDpr, scaleCanvases, scheduleScale };
})();
