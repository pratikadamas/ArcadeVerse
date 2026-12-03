import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PinTumblerPhysics, VaultCrackerGame, VAULT_TIERS } = require('../games/vault-cracker_your-name/game.js');

describe('Vault Cracker Acoustic Lockpicking Challenge', () => {
  it('contains at least 10 progressive lock security tiers', () => {
    assert.ok(VAULT_TIERS.length >= 10);
    VAULT_TIERS.forEach(t => {
      assert.ok(t.tier);
      assert.ok(t.name);
      assert.ok(t.pins >= 4);
      assert.ok(t.time > 0);
    });
  });

  it('generates lock chamber with valid binding order', () => {
    const lock = PinTumblerPhysics.generateLockChamber(5, 1);
    assert.strictEqual(lock.pins.length, 5);
    assert.strictEqual(lock.bindingOrder.length, 5);

    // Exactly one pin is marked binding initially
    const bindingCount = lock.pins.filter(p => p.isBinding).length;
    assert.strictEqual(bindingCount, 1);
  });

  it('sets binding pin when lifted into shear line alignment', () => {
    const game = new VaultCrackerGame(800, 480);
    // Find binding pin
    const bindingPinIdx = game.lock.pins.findIndex(p => p.isBinding);
    game.selectedPinIndex = bindingPinIdx;

    // Lift pin to shear line (~65)
    game.liftPick(65);
    const pin = game.lock.pins[bindingPinIdx];
    assert.strictEqual(pin.isSet, true);
  });

  it('accumulates pick stress when pushing against non-binding pins', () => {
    const game = new VaultCrackerGame(800, 480);
    // Find non-binding pin
    const nonBindingIdx = game.lock.pins.findIndex(p => !p.isBinding);
    game.selectedPinIndex = nonBindingIdx;

    const initStress = game.pickStress;
    game.liftPick(20);
    assert.ok(game.pickStress > initStress);
  });

  it('timer step counts down and marks time expiration', () => {
    const game = new VaultCrackerGame(800, 480);
    game.timeRemaining = 2;
    game.stepTimer(1);
    assert.strictEqual(game.timeRemaining, 1);
    assert.strictEqual(game.isTimeExpired, false);

    game.stepTimer(1);
    assert.strictEqual(game.timeRemaining, 0);
    assert.strictEqual(game.isTimeExpired, true);
  });
});
