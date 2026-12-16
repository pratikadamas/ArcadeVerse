/**
 * Vault Cracker - Acoustic Pin-Tumbler & Stethoscope Lockpicking Challenge
 * Features pin-tumbler cylinder physics, binding-order simulation,
 * pick stress management, and synthesized Web Audio acoustic clicks.
 */

class PinTumblerPhysics {
  /**
   * Initializes a set of spring-loaded pins with specific shear heights and binding order
   */
  static generateLockChamber(numPins = 5, securityTier = 1) {
    const pins = [];
    // Random binding order permutation (e.g. [2, 0, 4, 1, 3])
    const indices = Array.from({ length: numPins }, (_, i) => i);
    const bindingOrder = [];
    while (indices.length > 0) {
      const pickIdx = Math.floor(Math.random() * indices.length);
      bindingOrder.push(indices.splice(pickIdx, 1)[0]);
    }

    for (let i = 0; i < numPins; i++) {
      // Pin types: STANDARD, SPOOL, SERRATED
      let type = 'STANDARD';
      if (securityTier >= 4 && i % 2 === 1) type = 'SPOOL';
      if (securityTier >= 7 && i % 3 === 2) type = 'SERRATED';

      pins.push({
        id: i,
        type,
        keyPinLength: 40 + Math.random() * 30, // Key pin height
        driverPinLength: 50,
        currentLift: 0,
        shearHeight: 65, // Exact lift needed to align shear line
        tolerance: 4.5,  // Margin around shear line
        isSet: false,
        isBinding: false
      });
    }

    // Mark first binding pin
    pins[bindingOrder[0]].isBinding = true;

    return { pins, bindingOrder, currentBindingStep: 0 };
  }
}

const VAULT_TIERS = [
  { tier: 1, name: 'Practice Brass Padlock', pins: 4, time: 60 },
  { tier: 2, name: 'Standard Deadbolt', pins: 5, time: 55 },
  { tier: 3, name: 'Commercial Mortise', pins: 5, time: 50 },
  { tier: 4, name: 'High-Security Spool Lock', pins: 5, time: 45 },
  { tier: 5, name: 'Bank Deposit Cylinder', pins: 6, time: 40 },
  { tier: 6, name: 'Serrated Armored Rim', pins: 6, time: 38 },
  { tier: 7, name: 'Dual-Shear Security Core', pins: 6, time: 35 },
  { tier: 8, name: 'Titanium Vault Cylinder', pins: 7, time: 32 },
  { tier: 9, name: 'Sovereign Bullion Tumbler', pins: 7, time: 28 },
  { tier: 10, name: 'Federal Reserve Master Lock', pins: 7, time: 25 }
];

class VaultCrackerGame {
  constructor(canvasWidth = 800, canvasHeight = 480) {
    this.width = canvasWidth;
    this.height = canvasHeight;
    this.tierIndex = 0;

    this.selectedPinIndex = 0;
    this.pickPosition = { x: 180, y: 380 };
    this.pickStress = 0;
    this.maxPickStress = 100;
    this.tensionLevel = 0.55; // 0.1 to 1.0

    this.timeRemaining = 60;
    this.isUnlocked = false;
    this.isPickBroken = false;
    this.isTimeExpired = false;

    this.initTier(0);
  }

  initTier(tierIdx) {
    this.tierIndex = tierIdx;
    const tierConfig = VAULT_TIERS[tierIdx];
    this.timeRemaining = tierConfig.time;
    this.selectedPinIndex = 0;
    this.pickStress = 0;
    this.isUnlocked = false;
    this.isPickBroken = false;
    this.isTimeExpired = false;

    this.lock = PinTumblerPhysics.generateLockChamber(tierConfig.pins, tierConfig.tier);
    this.updateBindingPins();
  }

  updateBindingPins() {
    // Unset all bindings
    this.lock.pins.forEach(p => p.isBinding = false);
    // Find first unset pin in binding order
    for (const pinIdx of this.lock.bindingOrder) {
      if (!this.lock.pins[pinIdx].isSet) {
        this.lock.pins[pinIdx].isBinding = true;
        break;
      }
    }
  }

  movePick(delta) {
    if (this.isUnlocked || this.isPickBroken || this.isTimeExpired) return;
    this.selectedPinIndex = Math.max(0, Math.min(this.lock.pins.length - 1, this.selectedPinIndex + delta));
  }

  liftPick(amount) {
    if (this.isUnlocked || this.isPickBroken || this.isTimeExpired) return;
    const pin = this.lock.pins[this.selectedPinIndex];
    pin.currentLift = Math.max(0, Math.min(85, pin.currentLift + amount));

    // Stress buildup if pushing hard against non-binding or already set pin
    if (!pin.isBinding && pin.currentLift > 10) {
      this.pickStress = Math.min(this.maxPickStress, this.pickStress + 3.5);
    } else {
      this.pickStress = Math.max(0, this.pickStress - 1.0);
    }

    if (this.pickStress >= this.maxPickStress) {
      this.isPickBroken = true;
      return { snapped: true };
    }

    // Check shear line alignment
    if (pin.isBinding && !pin.isSet) {
      const diff = Math.abs(pin.currentLift - pin.shearHeight);
      if (diff <= pin.tolerance) {
        pin.isSet = true;
        pin.isBinding = false;
        this.updateBindingPins();

        // Check if all pins are set
        this.isUnlocked = this.lock.pins.every(p => p.isSet);
        return { set: true, pinId: pin.id, unlocked: this.isUnlocked };
      }
    }

    return { lifted: true };
  }

  stepTimer(dt = 1) {
    if (this.isUnlocked || this.isPickBroken || this.isTimeExpired) return;
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);
    if (this.timeRemaining <= 0) {
      this.isTimeExpired = true;
    }
  }
}

// Browser GUI, Web Audio Acoustic Clicks & Canvas Rendering
if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('lock-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const game = new VaultCrackerGame(canvas.width, canvas.height);

    const tierBadge = document.getElementById('tier-badge');
    const tensionVal = document.getElementById('tension-val');
    const stressBar = document.getElementById('stress-bar');
    const pinsSetVal = document.getElementById('pins-set-val');
    const timerVal = document.getElementById('timer-val');

    const btnReset = document.getElementById('btn-reset');
    const btnHelp = document.getElementById('btn-help');
    const btnCloseModal = document.getElementById('btn-close-modal');
    const helpModal = document.getElementById('help-modal');

    const overlayScreen = document.getElementById('overlay-screen');
    const overlayTitle = document.getElementById('overlay-title');
    const overlayMsg = document.getElementById('overlay-msg');
    const btnNextTier = document.getElementById('btn-next-tier');
    const btnRetry = document.getElementById('btn-retry');

    // Web Audio Acoustic Cues (Short synthesized clicks and scrapes)
    let audioCtx = null;
    function playAcousticClick(isSet = false) {
      if (!audioCtx) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();
      }
      if (audioCtx.state === 'suspended') audioCtx.resume();

      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = isSet ? 'triangle' : 'square';
      osc.frequency.setValueAtTime(isSet ? 880 : 320, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(isSet ? 220 : 80, audioCtx.currentTime + 0.05);

      gain.gain.setValueAtTime(isSet ? 0.25 : 0.08, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.05);

      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.06);
    }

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

    function updateHud() {
      const tierConfig = VAULT_TIERS[game.tierIndex];
      if (tierBadge) tierBadge.textContent = `TIER ${tierConfig.tier} / ${VAULT_TIERS.length} (${tierConfig.name})`;
      if (tensionVal) tensionVal.textContent = `MEDIUM (${Math.round(game.tensionLevel * 100)}%)`;

      if (stressBar) {
        stressBar.style.width = `${game.pickStress}%`;
        stressBar.style.background = game.pickStress > 70 ? '#ef4444' : (game.pickStress > 40 ? '#f59e0b' : '#22c55e');
      }

      const setCount = game.lock.pins.filter(p => p.isSet).length;
      if (pinsSetVal) pinsSetVal.textContent = `${setCount} / ${game.lock.pins.length}`;
      if (timerVal) timerVal.textContent = `${Math.ceil(game.timeRemaining)}s`;

      if (game.isUnlocked) {
        overlayScreen.style.display = 'flex';
        overlayTitle.textContent = 'VAULT UNLOCKED';
        overlayMsg.textContent = `${tierConfig.name} cracked with ${Math.ceil(game.timeRemaining)}s remaining!`;
        btnNextTier.style.display = 'block';
      } else if (game.isPickBroken) {
        overlayScreen.style.display = 'flex';
        overlayTitle.textContent = 'LOCKPICK SNAPPED';
        overlayMsg.textContent = 'Excessive tension broke the pick shaft!';
        btnNextTier.style.display = 'none';
      } else if (game.isTimeExpired) {
        overlayScreen.style.display = 'flex';
        overlayTitle.textContent = 'ALARM TRIGGERED';
        overlayMsg.textContent = 'Time expired before cylinder alignment!';
        btnNextTier.style.display = 'none';
      }
    }

    // Keyboard controls
    window.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') {
        game.movePick(-1);
        playAcousticClick(false);
        updateHud();
      } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') {
        game.movePick(1);
        playAcousticClick(false);
        updateHud();
      } else if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') {
        const res = game.liftPick(8);
        if (res && res.set) playAcousticClick(true);
        updateHud();
      } else if (e.key === 'ArrowDown' || e.key.toLowerCase() === 's') {
        game.liftPick(-8);
        updateHud();
      }
    });

    btnReset?.addEventListener('click', () => {
      game.initTier(game.tierIndex);
      overlayScreen.style.display = 'none';
      updateHud();
    });

    btnNextTier?.addEventListener('click', () => {
      overlayScreen.style.display = 'none';
      if (game.tierIndex < VAULT_TIERS.length - 1) {
        game.initTier(game.tierIndex + 1);
      } else {
        game.initTier(0);
      }
      updateHud();
    });

    btnRetry?.addEventListener('click', () => {
      btnReset.click();
    });

    btnHelp?.addEventListener('click', () => {
      if (helpModal) helpModal.style.display = 'flex';
    });
    btnCloseModal?.addEventListener('click', () => {
      if (helpModal) helpModal.style.display = 'none';
    });

    // 1-second interval timer
    setInterval(() => {
      game.stepTimer(1);
      updateHud();
    }, 1000);

    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Cutaway Cylinder Body (Brass Yellow / Bronze)
      const numPins = game.lock.pins.length;
      const startX = 140;
      const chamberSpacing = 75;
      const shearY = 240;

      // Cylinder shear-line demarcation
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(startX - 40, shearY);
      ctx.lineTo(startX + numPins * chamberSpacing + 20, shearY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#f59e0b';
      ctx.font = '10px monospace';
      ctx.fillText('SHEAR LINE', startX - 35, shearY - 6);

      // Draw Chambers, Springs, Driver Pins and Key Pins
      game.lock.pins.forEach((pin, idx) => {
        const cx = startX + idx * chamberSpacing;
        const isSelected = idx === game.selectedPinIndex;

        // Chamber hole
        ctx.fillStyle = '#0f121d';
        ctx.fillRect(cx - 16, 80, 32, 280);
        ctx.strokeStyle = isSelected ? '#fbbf24' : '#23283a';
        ctx.lineWidth = 2;
        ctx.strokeRect(cx - 16, 80, 32, 280);

        // Spring atop driver pin
        const pinTop = 80 + (pin.isSet ? 30 : 60) - pin.currentLift * 0.7;
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let sy = 85; sy < pinTop; sy += 6) {
          ctx.lineTo(cx + (sy % 12 === 0 ? 8 : -8), sy);
        }
        ctx.stroke();

        // Upper Driver Pin (Silver steel)
        ctx.fillStyle = pin.isBinding ? '#93c5fd' : '#cbd5e1';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.fillRect(cx - 14, pinTop, 28, 45);
        ctx.strokeRect(cx - 14, pinTop, 28, 45);

        // Lower Key Pin (Brass Gold)
        const keyPinTop = pinTop + 45;
        ctx.fillStyle = pin.isSet ? '#22c55e' : (pin.isBinding ? '#d97706' : '#b45309');
        ctx.fillRect(cx - 14, keyPinTop, 28, 45);
        ctx.strokeRect(cx - 14, keyPinTop, 28, 45);

        // Pin label & status
        ctx.fillStyle = '#94a3b8';
        ctx.font = '11px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`#${idx + 1}`, cx, 385);
        if (pin.isSet) {
          ctx.fillStyle = '#22c55e';
          ctx.fillText('SET', cx, 402);
        } else if (pin.isBinding) {
          ctx.fillStyle = '#38bdf8';
          ctx.fillText('BINDING', cx, 402);
        }
      });

      // Draw Lockpick Shaft & Tip
      const pickX = startX + game.selectedPinIndex * chamberSpacing;
      const pickY = 320 - game.lock.pins[game.selectedPinIndex].currentLift * 0.7;

      ctx.strokeStyle = game.pickStress > 70 ? '#ef4444' : '#94a3b8';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';

      ctx.beginPath();
      ctx.moveTo(40, 420);
      ctx.lineTo(pickX - 25, 410);
      ctx.lineTo(pickX, pickY + 45);
      ctx.stroke();

      // Pick handle
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(10, 410, 60, 20);
    }

    function loop() {
      draw();
      requestAnimationFrame(loop);
    }

    requestAnimationFrame(loop);
  });
}

// Export for Node testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { PinTumblerPhysics, VaultCrackerGame, VAULT_TIERS };
}
