'use strict';

(() => {
  const canvas = document.getElementById('ct-canvas');
  const ctx = canvas.getContext('2d');
  const hudLvl = document.getElementById('hud-lvl');
  const hudHull = document.getElementById('hud-hull');
  const hudGate = document.getElementById('hud-gate');
  const banner = document.getElementById('ct-banner');
  const modal = document.getElementById('ct-modal');

  const keys = {};
  let lvlIdx = 0;
  let barge = { x: 100, y: 240, vx: 0, vy: 0, ang: 0, angV: 0, hull: 100 };
  let gateOpen = false;
  let finished = false;
  const dock = { x: 780, y: 190, w: 90, h: 100 };

  function loadLevel(idx) {
    lvlIdx = (idx + 10) % 10;
    barge = { x: 100, y: 240, vx: 0, vy: 0, ang: 0, angV: 0, hull: 100 };
    gateOpen = false;
    finished = false;
    banner.classList.add('hidden');
  }

  function update(dt) {
    if (finished) return;

    const hx = Math.cos(barge.ang);
    const hy = Math.sin(barge.ang);

    if (keys['KeyW'] || keys['ArrowUp']) { barge.vx += hx * 110 * dt; barge.vy += hy * 110 * dt; }
    if (keys['KeyS'] || keys['ArrowDown']) { barge.vx -= hx * 70 * dt; barge.vy -= hy * 70 * dt; }
    if (keys['KeyA'] || keys['ArrowLeft']) barge.angV -= 1.8 * dt;
    if (keys['KeyD'] || keys['ArrowRight']) barge.angV += 1.8 * dt;

    // Anisotropic hull drag
    const fwd = barge.vx * hx + barge.vy * hy;
    const lat = -barge.vx * hy + barge.vy * hx;
    const nFwd = fwd * Math.exp(-0.9 * dt);
    const nLat = lat * Math.exp(-4.2 * dt);

    barge.vx = hx * nFwd - hy * nLat;
    barge.vy = hy * nFwd + hx * nLat;
    barge.ang += barge.angV * dt;
    barge.angV *= Math.exp(-3.5 * dt);

    barge.x += barge.vx * dt;
    barge.y += barge.vy * dt;

    // Canal walls
    const chTop = 140 + (lvlIdx % 3) * 10;
    const chBot = 340 - (lvlIdx % 3) * 10;
    if (barge.y < chTop + 14) { barge.y = chTop + 14; barge.vy *= -0.3; barge.hull = Math.max(0, barge.hull - 15); }
    if (barge.y > chBot - 14) { barge.y = chBot - 14; barge.vy *= -0.3; barge.hull = Math.max(0, barge.hull - 15); }

    // Lock gate at x=450
    if (!gateOpen && Math.abs(barge.x - 450) < 26) {
      barge.x = barge.x < 450 ? 424 : 476;
      barge.vx *= -0.3;
      barge.hull = Math.max(0, barge.hull - 12);
    }

    if (barge.hull <= 0) {
      finished = true;
      banner.innerHTML = `<div style="color:#f43f5e">Barge Damaged!</div><div style="font-size:0.95rem;color:#e2e8f0">Press R or Reset</div>`;
      banner.classList.remove('hidden');
    } else if (barge.x > dock.x && barge.x < dock.x + dock.w && barge.y > dock.y && barge.y < dock.y + dock.h) {
      finished = true;
      banner.innerHTML = `<div>Lock ${lvlIdx + 1} Docked!</div><div style="font-size:0.95rem;color:#e2e8f0">Hull: ${Math.round(barge.hull)}% — Click Next</div>`;
      banner.classList.remove('hidden');
    }

    hudLvl.textContent = `${lvlIdx + 1} / 10`;
    hudHull.textContent = `${Math.round(barge.hull)}%`;
    hudGate.textContent = gateOpen ? 'OPEN' : 'CLOSED';
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const chTop = 140 + (lvlIdx % 3) * 10;
    const chBot = 340 - (lvlIdx % 3) * 10;

    // Canal walls
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, canvas.width, chTop);
    ctx.fillRect(0, chBot, canvas.width, canvas.height - chBot);

    // Lock gate
    ctx.strokeStyle = gateOpen ? 'rgba(34,197,94,0.3)' : '#f59e0b';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(450, chTop);
    ctx.lineTo(450, chBot);
    ctx.stroke();

    // Dock
    ctx.fillStyle = 'rgba(34, 197, 94, 0.16)';
    ctx.fillRect(dock.x, dock.y, dock.w, dock.h);
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 2;
    ctx.strokeRect(dock.x, dock.y, dock.w, dock.h);

    // Barge
    ctx.save();
    ctx.translate(barge.x, barge.y);
    ctx.rotate(barge.ang);
    ctx.fillStyle = '#06b6d4';
    ctx.fillRect(-26, -12, 52, 24);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2;
    ctx.strokeRect(-26, -12, 52, 24);
    ctx.restore();
  }

  window.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (e.code === 'KeyG') gateOpen = !gateOpen;
    if (e.code === 'KeyR') loadLevel(lvlIdx);
    if (e.code === 'KeyH') modal.classList.toggle('hidden');
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });

  document.getElementById('btn-prev').addEventListener('click', () => loadLevel(lvlIdx - 1));
  document.getElementById('btn-next').addEventListener('click', () => loadLevel(lvlIdx + 1));
  document.getElementById('btn-gate').addEventListener('click', () => { gateOpen = !gateOpen; });
  document.getElementById('btn-reset').addEventListener('click', () => loadLevel(lvlIdx));
  document.getElementById('btn-help').addEventListener('click', () => modal.classList.remove('hidden'));
  document.getElementById('btn-close-help').addEventListener('click', () => modal.classList.add('hidden'));

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  loadLevel(0);
  requestAnimationFrame(loop);
})();


/* Unified Pause Controller, Focus Trap & How-to-Play Overlay (#4644: Canal Tug) */
(function initPauseController_4644() {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  let paused = false;
  let helpOpen = false;
  let muted = false;
  let lastFocused = null;
  let destroyed = false;

  let hudBtn = null;
  let pauseBackdrop = null;
  let helpBackdrop = null;

  function getFocusable(container) {
    if (!container) return [];
    return Array.from(container.querySelectorAll("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])"))
      .filter(function (el) { return !el.disabled && el.offsetParent !== null; });
  }

  function openPause(source) {
    if (destroyed || paused) return;
    paused = true;
    lastFocused = document.activeElement;
    if (pauseBackdrop) pauseBackdrop.classList.add("is-open");
    if (hudBtn) {
      hudBtn.textContent = "Resume";
      hudBtn.setAttribute("aria-pressed", "true");
    }
    const first = getFocusable(pauseBackdrop)[0];
    if (first && typeof first.focus === "function") first.focus();
    window.dispatchEvent(new CustomEvent("arcadeverse:pause", { detail: { source: source || "user" } }));
  }

  function closeHelp() {
    helpOpen = false;
    if (helpBackdrop) helpBackdrop.classList.remove("is-open");
    const first = getFocusable(pauseBackdrop)[0];
    if (first && typeof first.focus === "function") first.focus();
  }

  function openHelp() {
    helpOpen = true;
    if (helpBackdrop) helpBackdrop.classList.add("is-open");
    const first = getFocusable(helpBackdrop)[0];
    if (first && typeof first.focus === "function") first.focus();
  }

  function resume() {
    if (!paused) return;
    paused = false;
    helpOpen = false;
    if (helpBackdrop) helpBackdrop.classList.remove("is-open");
    if (pauseBackdrop) pauseBackdrop.classList.remove("is-open");
    if (hudBtn) {
      hudBtn.textContent = "Pause";
      hudBtn.setAttribute("aria-pressed", "false");
    }
    if (lastFocused && typeof lastFocused.focus === "function") {
      try { lastFocused.focus(); } catch (_) {}
    }
    window.dispatchEvent(new CustomEvent("arcadeverse:resume"));
  }

  function togglePause() {
    if (helpOpen) {
      closeHelp();
      return;
    }
    if (paused) resume();
    else openPause("keyboard");
  }

  function trapFocus(event, container) {
    const list = getFocusable(container);
    if (list.length === 0) return;
    const first = list[0];
    const last = list[list.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function onKeyDown(event) {
    if (destroyed) return;
    const tag = event.target && event.target.tagName ? event.target.tagName.toLowerCase() : "";
    if (tag === "input" || tag === "textarea" || tag === "select") return;

    if (event.key === "Escape") {
      event.preventDefault();
      if (helpOpen) closeHelp();
      else if (paused) resume();
      else openPause("escape");
      return;
    }

    if (event.key === "p" || event.key === "P") {
      event.preventDefault();
      togglePause();
      return;
    }

    if (event.key === "Tab" && paused) {
      trapFocus(event, helpOpen ? helpBackdrop : pauseBackdrop);
      return;
    }

    if (paused && (event.key === "ArrowUp" || event.key === "ArrowDown" || event.key === "ArrowLeft" || event.key === "ArrowRight" || event.key === " ")) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  function makeBtn(text, cls, onClick) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "av-overlay-btn" + (cls ? " " + cls : "");
    b.textContent = text;
    b.addEventListener("click", onClick);
    return b;
  }

  function buildUi() {
    if (document.getElementById("av-pause-btn-4644")) return;

    hudBtn = document.createElement("button");
    hudBtn.id = "av-pause-btn-4644";
    hudBtn.type = "button";
    hudBtn.className = "av-pause-hud-btn";
    hudBtn.textContent = "Pause";
    hudBtn.setAttribute("aria-label", "Pause or resume Canal Tug");
    hudBtn.setAttribute("aria-pressed", "false");
    hudBtn.addEventListener("click", togglePause);
    document.body.appendChild(hudBtn);

    pauseBackdrop = document.createElement("div");
    pauseBackdrop.className = "av-overlay-backdrop";
    pauseBackdrop.setAttribute("role", "dialog");
    pauseBackdrop.setAttribute("aria-modal", "true");
    pauseBackdrop.setAttribute("aria-label", "Canal Tug paused");

    const card = document.createElement("div");
    card.className = "av-overlay-card";
    card.innerHTML =
      '<h2 class="av-overlay-title">Canal Tug Paused</h2>' +
      '<p class="av-overlay-sub">Press <strong>P</strong> or <strong>Esc</strong> to toggle pause. Active inputs are held cleanly while paused.</p>';

    const actions = document.createElement("div");
    actions.className = "av-overlay-actions";
    actions.appendChild(makeBtn("Resume", "is-primary", resume));
    actions.appendChild(makeBtn("How to Play", "", openHelp));
    actions.appendChild(makeBtn("Restart", "", function () { window.location.reload(); }));
    const muteBtn = makeBtn("Sound: On", "", function () {
      muted = !muted;
      muteBtn.textContent = muted ? "Sound: Off" : "Sound: On";
      window.dispatchEvent(new CustomEvent("arcadeverse:mute", { detail: { muted: muted } }));
    });
    actions.appendChild(muteBtn);
    card.appendChild(actions);
    pauseBackdrop.appendChild(card);
    document.body.appendChild(pauseBackdrop);

    helpBackdrop = document.createElement("div");
    helpBackdrop.className = "av-overlay-backdrop";
    helpBackdrop.setAttribute("role", "dialog");
    helpBackdrop.setAttribute("aria-modal", "true");
    helpBackdrop.setAttribute("aria-label", "How to play Canal Tug");
    const hCard = document.createElement("div");
    hCard.className = "av-overlay-card";
    hCard.innerHTML =
      '<h2 class="av-overlay-title">How to Play - Canal Tug</h2>' +
      '<p class="av-overlay-sub">Use keyboard or touch controls to complete the objective and achieve the highest score.</p>' +
      '<ul class="av-shortcut-list">' +
      '<li><strong>Arrows / WASD</strong> - Move or steer</li>' +
      '<li><strong>Space / Enter</strong> - Primary action</li>' +
      '<li><strong>P / Esc</strong> - Pause or close overlay</li>' +
      '</ul>';
    const hActions = document.createElement("div");
    hActions.className = "av-overlay-actions";
    hActions.appendChild(makeBtn("Back to Pause", "is-primary", closeHelp));
    hCard.appendChild(hActions);
    helpBackdrop.appendChild(hCard);
    document.body.appendChild(helpBackdrop);
  }

  function onVisibilityChange() {
    if (document.hidden && !paused) openPause("visibilitychange");
  }

  function onMessage(event) {
    if (event && event.data && event.data.type === "ARCADEVERSE_TEARDOWN") teardown();
  }

  function teardown() {
    destroyed = true;
    document.removeEventListener("keydown", onKeyDown, true);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    window.removeEventListener("message", onMessage);
    if (hudBtn && hudBtn.parentNode) hudBtn.parentNode.removeChild(hudBtn);
    if (pauseBackdrop && pauseBackdrop.parentNode) pauseBackdrop.parentNode.removeChild(pauseBackdrop);
    if (helpBackdrop && helpBackdrop.parentNode) helpBackdrop.parentNode.removeChild(helpBackdrop);
  }

  function init() {
    if (destroyed) return;
    buildUi();
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("message", onMessage);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }

  window.__avPauseController_4644 = {
    isPaused: function () { return paused; },
    pause: openPause,
    resume: resume,
    toggle: togglePause,
    openHelp: openHelp,
    closeHelp: closeHelp,
    teardown: teardown,
  };
})();
