/**
 * Borehole Miner - Subterranean Drill Rig, Heat-Sink & Ore Vein Strategy
 * Features stratified tilemap with dirt, granite, magma pockets, coolant aquifers,
 * rare mineral veins (Quartz, Emerald, Ruby, Diamond), drill-bit heat dynamics,
 * surface cargo sell depot and upgrade shop loop.
 */

class StratifiedTilemap {
  /**
   * Generates a 2D grid of subterranean rock strata based on depth
   */
  static generateWorld(cols = 25, rows = 60) {
    const grid = [];
    for (let r = 0; r < rows; r++) {
      const row = [];
      for (let c = 0; c < cols; c++) {
        if (r === 0) {
          // Surface layer is open air
          row.push({ type: 'AIR', hp: 0, val: 0, heat: 0 });
          continue;
        }

        // Random roll for special pocket
        const rand = Math.random();

        if (rand < 0.05) {
          // Coolant Aquifer
          row.push({ type: 'AQUIFER', hp: 1, val: 0, heat: -40 });
        } else if (r > 15 && rand < 0.12) {
          // Magma Pocket
          row.push({ type: 'MAGMA', hp: 3, val: 0, heat: 60 });
        } else if (rand < 0.22) {
          // Mineral veins depending on depth
          if (r > 40 && Math.random() < 0.3) {
            row.push({ type: 'DIAMOND', hp: 5, val: 120, weight: 3, heat: 15 });
          } else if (r > 25 && Math.random() < 0.4) {
            row.push({ type: 'RUBY', hp: 4, val: 75, weight: 2.5, heat: 12 });
          } else if (r > 10 && Math.random() < 0.5) {
            row.push({ type: 'EMERALD', hp: 3, val: 45, weight: 2, heat: 8 });
          } else {
            row.push({ type: 'QUARTZ', hp: 2, val: 20, weight: 1.5, heat: 5 });
          }
        } else if (r > 20) {
          // Dense basalt / granite
          row.push({ type: 'GRANITE', hp: 3, val: 2, weight: 1, heat: 10 });
        } else {
          // Soft dirt / sandstone
          row.push({ type: 'DIRT', hp: 1, val: 1, weight: 0.5, heat: 3 });
        }
      }
      grid.push(row);
    }
    return grid;
  }
}

class BoreholeMinerGame {
  constructor(canvasWidth = 800, canvasHeight = 540) {
    this.width = canvasWidth;
    this.height = canvasHeight;
    this.cols = 25;
    this.rows = 60;
    this.tileSize = 32;

    this.grid = StratifiedTilemap.generateWorld(this.cols, this.rows);

    // Drill Rig specs & state
    this.rig = {
      c: 12,
      r: 0,
      heat: 0,
      maxHeat: 100,
      coolant: 100,
      maxCoolant: 100,
      fuel: 100,
      maxFuel: 100,
      cargo: 0,
      maxCargo: 25,
      drillPower: 1.0,
      isOverheated: false
    };

    this.credits = 0;
    this.inventory = [];
    this.upgrades = {
      drillBitTier: 1,
      coolantTankTier: 1,
      cargoBayTier: 1
    };

    this.viewportY = 0;
  }

  move(dc, dr) {
    if (this.rig.isOverheated || this.rig.fuel <= 0) return { moved: false };

    const targetC = Math.max(0, Math.min(this.cols - 1, this.rig.c + dc));
    const targetR = Math.max(0, Math.min(this.rows - 1, this.rig.r + dr));

    const tile = this.grid[targetR][targetC];

    // Surface docking: selling cargo and refueling!
    if (targetR === 0) {
      this.rig.c = targetC;
      this.rig.r = targetR;
      this.dockAtSurface();
      return { moved: true, surface: true };
    }

    // Digging through tile
    if (tile.type !== 'AIR') {
      this.rig.fuel = Math.max(0, this.rig.fuel - 0.4);
      this.rig.heat = Math.min(this.rig.maxHeat, this.rig.heat + tile.heat * (1.2 / this.rig.drillPower));

      if (tile.type === 'AQUIFER') {
        // Instant quench and coolant recharge
        this.rig.heat = Math.max(0, this.rig.heat - 50);
        this.rig.coolant = Math.min(this.rig.maxCoolant, this.rig.coolant + 40);
      } else if (tile.val > 0) {
        // Collect ore if cargo space allows
        if (this.rig.cargo + tile.weight <= this.rig.maxCargo) {
          this.rig.cargo += tile.weight;
          this.inventory.push({ type: tile.type, val: tile.val });
        }
      }

      // Tile mined into air tunnel
      tile.type = 'AIR';
      tile.hp = 0;
    } else {
      // Moving through open air tunnel consumes less fuel & naturally cools
      this.rig.fuel = Math.max(0, this.rig.fuel - 0.1);
      this.rig.heat = Math.max(0, this.rig.heat - 1.5);
    }

    this.rig.c = targetC;
    this.rig.r = targetR;

    // Check overheat condition
    if (this.rig.heat >= this.rig.maxHeat) {
      this.rig.isOverheated = true;
    }

    return { moved: true };
  }

  injectCoolant() {
    if (this.rig.coolant >= 15 && this.rig.heat > 0) {
      this.rig.coolant -= 15;
      this.rig.heat = Math.max(0, this.rig.heat - 35);
      if (this.rig.heat < 70) {
        this.rig.isOverheated = false;
      }
      return true;
    }
    return false;
  }

  dockAtSurface() {
    // Sell all inventory
    let totalRevenue = 0;
    this.inventory.forEach(item => {
      totalRevenue += item.val;
    });
    this.credits += totalRevenue;
    this.inventory = [];
    this.rig.cargo = 0;

    // Refuel & cool down
    this.rig.fuel = this.rig.maxFuel;
    this.rig.coolant = this.rig.maxCoolant;
    this.rig.heat = 0;
    this.rig.isOverheated = false;
  }

  buyUpgrade(type) {
    if (type === 'DRILL' && this.credits >= 150) {
      this.credits -= 150;
      this.upgrades.drillBitTier++;
      this.rig.drillPower += 0.5;
      return true;
    } else if (type === 'COOLANT' && this.credits >= 120) {
      this.credits -= 120;
      this.upgrades.coolantTankTier++;
      this.rig.maxCoolant += 50;
      this.rig.coolant = this.rig.maxCoolant;
      return true;
    } else if (type === 'CARGO' && this.credits >= 100) {
      this.credits -= 100;
      this.upgrades.cargoBayTier++;
      this.rig.maxCargo += 25;
      return true;
    }
    return false;
  }
}

// Browser GUI & Canvas Rendering
if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('mine-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const game = new BoreholeMinerGame(canvas.width, canvas.height);

    const depthBadge = document.getElementById('depth-badge');
    const heatBar = document.getElementById('heat-bar');
    const coolantVal = document.getElementById('coolant-val');
    const fuelVal = document.getElementById('fuel-val');
    const cargoVal = document.getElementById('cargo-val');
    const creditsVal = document.getElementById('credits-val');

    const btnCoolant = document.getElementById('btn-coolant');
    const btnShop = document.getElementById('btn-shop');
    const btnCloseShop = document.getElementById('btn-close-shop');
    const shopModal = document.getElementById('shop-modal');
    const btnHelp = document.getElementById('btn-help');
    const btnCloseModal = document.getElementById('btn-close-modal');
    const helpModal = document.getElementById('help-modal');

    const btnBuyDrill = document.getElementById('btn-buy-drill');
    const btnBuyCoolant = document.getElementById('btn-buy-coolant');
    const btnBuyCargo = document.getElementById('btn-buy-cargo');

    function updateHud() {
      if (depthBadge) depthBadge.textContent = `DEPTH: ${game.rig.r * 10} m`;
      if (heatBar) {
        heatBar.style.width = `${(game.rig.heat / game.rig.maxHeat) * 100}%`;
      }
      if (coolantVal) coolantVal.textContent = `${Math.round(game.rig.coolant)} L`;
      if (fuelVal) fuelVal.textContent = `${Math.round(game.rig.fuel)}%`;
      if (cargoVal) cargoVal.textContent = `${game.rig.cargo.toFixed(1)} / ${game.rig.maxCargo} kg`;
      if (creditsVal) creditsVal.textContent = `$${game.credits}`;
    }

    btnCoolant?.addEventListener('click', () => {
      game.injectCoolant();
      updateHud();
      draw();
    });

    btnShop?.addEventListener('click', () => {
      if (shopModal) shopModal.style.display = 'flex';
    });
    btnCloseShop?.addEventListener('click', () => {
      if (shopModal) shopModal.style.display = 'none';
    });

    btnBuyDrill?.addEventListener('click', () => {
      game.buyUpgrade('DRILL');
      updateHud();
    });
    btnBuyCoolant?.addEventListener('click', () => {
      game.buyUpgrade('COOLANT');
      updateHud();
    });
    btnBuyCargo?.addEventListener('click', () => {
      game.buyUpgrade('CARGO');
      updateHud();
    });

    btnHelp?.addEventListener('click', () => {
      if (helpModal) helpModal.style.display = 'flex';
    });
    btnCloseModal?.addEventListener('click', () => {
      if (helpModal) helpModal.style.display = 'none';
    });

    // Keyboard controls
    window.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') {
        game.move(0, -1);
      } else if (e.key === 'ArrowDown' || e.key.toLowerCase() === 's') {
        game.move(0, 1);
      } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') {
        game.move(-1, 0);
      } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') {
        game.move(1, 0);
      } else if (e.key.toLowerCase() === 'c') {
        game.injectCoolant();
      }
      updateHud();
      draw();
    });

    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Camera follows rig vertically
      const tileSize = 32;
      const targetCamY = game.rig.r * tileSize - canvas.height / 2;
      game.viewportY = Math.max(0, Math.min(game.rows * tileSize - canvas.height, targetCamY));

      ctx.save();
      ctx.translate(0, -game.viewportY);

      // Render World Strata
      for (let r = 0; r < game.rows; r++) {
        for (let c = 0; c < game.cols; c++) {
          const tile = game.grid[r][c];
          const x = c * tileSize;
          const y = r * tileSize;

          if (tile.type === 'AIR') {
            ctx.fillStyle = r === 0 ? '#38bdf8' : '#0c0704';
            ctx.fillRect(x, y, tileSize, tileSize);
          } else if (tile.type === 'DIRT') {
            ctx.fillStyle = '#78350f';
            ctx.fillRect(x, y, tileSize, tileSize);
          } else if (tile.type === 'GRANITE') {
            ctx.fillStyle = '#44403c';
            ctx.fillRect(x, y, tileSize, tileSize);
          } else if (tile.type === 'MAGMA') {
            ctx.fillStyle = '#ea580c';
            ctx.fillRect(x, y, tileSize, tileSize);
          } else if (tile.type === 'AQUIFER') {
            ctx.fillStyle = '#0284c7';
            ctx.fillRect(x, y, tileSize, tileSize);
          } else if (tile.type === 'QUARTZ') {
            ctx.fillStyle = '#e2e8f0';
            ctx.fillRect(x, y, tileSize, tileSize);
          } else if (tile.type === 'EMERALD') {
            ctx.fillStyle = '#10b981';
            ctx.fillRect(x, y, tileSize, tileSize);
          } else if (tile.type === 'RUBY') {
            ctx.fillStyle = '#f43f5e';
            ctx.fillRect(x, y, tileSize, tileSize);
          } else if (tile.type === 'DIAMOND') {
            ctx.fillStyle = '#38bdf8';
            ctx.fillRect(x, y, tileSize, tileSize);
          }

          // Subtle grid outline
          ctx.strokeStyle = '#1c1917';
          ctx.lineWidth = 0.5;
          ctx.strokeRect(x, y, tileSize, tileSize);
        }
      }

      // Render Drill Rig
      const rx = game.rig.c * tileSize;
      const ry = game.rig.r * tileSize;

      ctx.fillStyle = game.rig.isOverheated ? '#ef4444' : '#f59e0b';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.fillRect(rx + 4, ry + 4, tileSize - 8, tileSize - 8);
      ctx.strokeRect(rx + 4, ry + 4, tileSize - 8, tileSize - 8);

      // Drill bit tip
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.moveTo(rx + tileSize / 2, ry + tileSize);
      ctx.lineTo(rx + 8, ry + tileSize - 6);
      ctx.lineTo(rx + tileSize - 8, ry + tileSize - 6);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    updateHud();
    draw();
  });
}

// Export for Node testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { StratifiedTilemap, BoreholeMinerGame };
}


/* Unified Mobile Touch/Pointer Controls & Safe-Area HUD (#4630: Borehole Miner) */
(function initMobileTouchController_4630() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const activePointers = new Map();
  const heldKeys = new Set();
  const lastGestureAt = new Map();
  let destroyed = false;
  let hudEl = null;
  let pauseEl = null;
  let hintEl = null;
  let orientationTimer = 0;

  function prefersReducedMotion() {
    return typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function isCoarsePointer() {
    return (typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches) ||
      ("ontouchstart" in window) ||
      (navigator.maxTouchPoints > 0) ||
      (window.innerWidth <= 768);
  }

  function dispatchSyntheticKey(type, key, code) {
    if (destroyed) return;
    try {
      const ev = new KeyboardEvent(type, { key: key, code: code || key, bubbles: true, cancelable: true });
      window.dispatchEvent(ev);
      document.dispatchEvent(ev);
    } catch (_) {}
  }

  function pressKey(key, code) {
    if (heldKeys.has(key)) return;
    heldKeys.add(key);
    dispatchSyntheticKey("keydown", key, code);
  }

  function releaseKey(key, code) {
    if (!heldKeys.has(key)) return;
    heldKeys.delete(key);
    dispatchSyntheticKey("keyup", key, code);
  }

  function releaseAllKeys() {
    heldKeys.forEach(function (k) { dispatchSyntheticKey("keyup", k, k); });
    heldKeys.clear();
  }

  function spawnRipple(clientX, clientY) {
    if (destroyed || prefersReducedMotion() || !Number.isFinite(clientX) || !Number.isFinite(clientY)) return;
    const ripple = document.createElement("span");
    ripple.className = "av-touch-ripple";
    ripple.style.left = Math.round(clientX) + "px";
    ripple.style.top = Math.round(clientY) + "px";
    ripple.setAttribute("aria-hidden", "true");
    document.body.appendChild(ripple);
    window.setTimeout(function () { if (ripple.parentNode) ripple.parentNode.removeChild(ripple); }, 300);
  }

  function canTriggerGesture(name, cooldownMs) {
    const now = Date.now();
    const prev = lastGestureAt.get(name) || 0;
    if (now - prev < cooldownMs) return false;
    lastGestureAt.set(name, now);
    return true;
  }

  function bindVirtualButton(btn, key, code) {
    function onDown(event) {
      event.preventDefault();
      if (!canTriggerGesture(key, 18)) return;
      if (typeof btn.setPointerCapture === "function" && event.pointerId != null) {
        try { btn.setPointerCapture(event.pointerId); } catch (_) {}
      }
      activePointers.set(event.pointerId || key, { btn, key, code });
      btn.classList.add("is-pressed");
      btn.setAttribute("aria-pressed", "true");
      spawnRipple(event.clientX, event.clientY);
      pressKey(key, code);
    }
    function onUp(event) {
      activePointers.delete(event.pointerId || key);
      btn.classList.remove("is-pressed");
      btn.setAttribute("aria-pressed", "false");
      releaseKey(key, code);
    }
    btn.addEventListener("pointerdown", onDown, { passive: false });
    btn.addEventListener("pointerup", onUp, { passive: true });
    btn.addEventListener("pointercancel", onUp, { passive: true });
    btn.addEventListener("lostpointercapture", onUp, { passive: true });
  }

  function makeButton(label, ariaLabel, className, key, code) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "av-touch-btn " + className;
    btn.textContent = label;
    btn.setAttribute("aria-label", ariaLabel);
    btn.setAttribute("aria-pressed", "false");
    bindVirtualButton(btn, key, code);
    return btn;
  }

  function buildHud() {
    if (document.getElementById("av-touch-hud-4630")) return;
    hudEl = document.createElement("div");
    hudEl.id = "av-touch-hud-4630";
    hudEl.className = "av-touch-hud" + (isCoarsePointer() ? " is-visible" : "");
    hudEl.setAttribute("role", "group");
    hudEl.setAttribute("aria-label", "Touch game controls for Borehole Miner");

    const dpad = document.createElement("div");
    dpad.className = "av-dpad";
    dpad.appendChild(makeButton("Up", "Move up", "av-dpad-up", "ArrowUp", "ArrowUp"));
    dpad.appendChild(makeButton("Left", "Move left", "av-dpad-left", "ArrowLeft", "ArrowLeft"));
    dpad.appendChild(makeButton("Right", "Move right", "av-dpad-right", "ArrowRight", "ArrowRight"));
    dpad.appendChild(makeButton("Down", "Move down", "av-dpad-down", "ArrowDown", "ArrowDown"));

    const actions = document.createElement("div");
    actions.className = "av-actions";
    actions.appendChild(makeButton("Act", "Primary action", "av-act-btn", " ", "Space"));
    actions.appendChild(makeButton("Reset", "Reset or secondary action", "av-reset-btn", "r", "KeyR"));

    hudEl.appendChild(dpad);
    hudEl.appendChild(actions);
    document.body.appendChild(hudEl);

    hintEl = document.createElement("div");
    hintEl.className = "av-kbd-hint-bar";
    hintEl.setAttribute("role", "status");
    hintEl.textContent = "Arrows / Space / R";
    document.body.appendChild(hintEl);

    pauseEl = document.createElement("div");
    pauseEl.className = "av-pause-veil";
    pauseEl.setAttribute("role", "alert");
    pauseEl.textContent = "Paused - return to tab to resume";
    document.body.appendChild(pauseEl);
  }

  function syncHudVisibility() {
    if (hudEl) hudEl.classList.toggle("is-visible", isCoarsePointer());
  }

  function onVisibilityChange() {
    if (!pauseEl) return;
    if (document.hidden) { releaseAllKeys(); pauseEl.classList.add("is-open"); }
    else { pauseEl.classList.remove("is-open"); }
  }

  function onOrientationChange() {
    releaseAllKeys();
    if (orientationTimer) clearTimeout(orientationTimer);
    orientationTimer = window.setTimeout(syncHudVisibility, 120);
  }

  function onMessage(event) {
    if (event && event.data && event.data.type === "ARCADEVERSE_TEARDOWN") teardown();
  }

  function teardown() {
    destroyed = true;
    releaseAllKeys();
    activePointers.clear();
    if (orientationTimer) clearTimeout(orientationTimer);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    window.removeEventListener("orientationchange", onOrientationChange);
    window.removeEventListener("resize", syncHudVisibility);
    window.removeEventListener("message", onMessage);
    if (hudEl && hudEl.parentNode) hudEl.parentNode.removeChild(hudEl);
    if (pauseEl && pauseEl.parentNode) pauseEl.parentNode.removeChild(pauseEl);
    if (hintEl && hintEl.parentNode) hintEl.parentNode.removeChild(hintEl);
  }

  function init() {
    if (destroyed) return;
    buildHud();
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("orientationchange", onOrientationChange);
    window.addEventListener("resize", syncHudVisibility, { passive: true });
    window.addEventListener("message", onMessage);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
