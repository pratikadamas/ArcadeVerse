const test = require('node:test');
const assert = require('node:assert');
const UiTickSfx = require('../assets/js/ui-tick-sfx.js');

test('UiTickSfx exports expected constants and classes', () => {
  assert.strictEqual(UiTickSfx.STORAGE_KEY, 'arcadeverse_ui_tick_sfx');
  assert.strictEqual(UiTickSfx.MIN_COOLDOWN_MS, 40);
  assert.ok(typeof UiTickSfx.canTriggerTick === 'function');
  assert.ok(UiTickSfx.UiTickSoundEngine);
});

test('canTriggerTick honors opt-in, mute state, and cooldown debounce', () => {
  // Enabled + unmuted + after cooldown -> true
  assert.strictEqual(UiTickSfx.canTriggerTick(100, 50, false, true, 40), true);

  // Rapid spam (< 40ms cooldown) -> false
  assert.strictEqual(UiTickSfx.canTriggerTick(60, 50, false, true, 40), false);

  // Muted -> false
  assert.strictEqual(UiTickSfx.canTriggerTick(200, 50, true, true, 40), false);

  // Disabled in settings -> false
  assert.strictEqual(UiTickSfx.canTriggerTick(200, 50, false, false, 40), false);
});

test('UiTickSoundEngine persists preference in storage', () => {
  const store = {};
  const mockStorage = {
    getItem: (k) => store[k] || null,
    setItem: (k, v) => { store[k] = String(v); }
  };

  const engine = new UiTickSfx.UiTickSoundEngine({ storage: mockStorage });
  assert.strictEqual(engine.isEnabled, false); // Opt-in by default

  engine.setPreference(true);
  assert.strictEqual(engine.isEnabled, true);
  assert.strictEqual(store[UiTickSfx.STORAGE_KEY], 'true');

  engine.setPreference(false);
  assert.strictEqual(engine.isEnabled, false);
  assert.strictEqual(store[UiTickSfx.STORAGE_KEY], 'false');
});

test('playTick executes safely in headless environment without AudioContext', () => {
  const engine = new UiTickSfx.UiTickSoundEngine();
  engine.isEnabled = true;
  engine.isMuted = false;

  // First trigger should pass cooldown
  const fired1 = engine.playTick(100);
  assert.strictEqual(fired1, true);

  // Immediate second trigger within 10ms should be debounced
  const fired2 = engine.playTick(110);
  assert.strictEqual(fired2, false);

  // Trigger after 50ms should succeed
  const fired3 = engine.playTick(160);
  assert.strictEqual(fired3, true);
});
