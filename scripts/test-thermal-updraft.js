import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { GliderAeroPhysics, ThermalUpdraftGame } = require('../games/thermal-updraft_your-name/game.js');

describe('Thermal Updraft Glider Flight & Atmospheric Physics', () => {
  it('evaluates normal glide state with stable lift and drag', () => {
    const glider = { airspeed: 25, pitch: 0.05 };
    const aero = GliderAeroPhysics.evaluateFlightState(glider, 0, 0.016);

    assert.strictEqual(aero.isStalled, false);
    assert.ok(aero.liftForce > 0);
    assert.ok(aero.dragForce > 0);
  });

  it('triggers aerodynamic stall when airspeed falls below critical threshold', () => {
    const glider = { airspeed: 8.0, pitch: -0.2 }; // Low airspeed, high pitch up
    const aero = GliderAeroPhysics.evaluateFlightState(glider, 0, 0.016);

    assert.strictEqual(aero.isStalled, true);
  });

  it('thermal updraft columns impart positive climb rate', () => {
    const glider = { airspeed: 22, pitch: 0.04 };
    const noLift = GliderAeroPhysics.evaluateFlightState(glider, 0, 0.016);
    const withThermal = GliderAeroPhysics.evaluateFlightState(glider, 4.0, 0.016);

    assert.ok(withThermal.verticalRate > noLift.verticalRate);
    assert.ok(withThermal.verticalRate > 0);
  });

  it('tracks distance and detects terrain collision / outlanding', () => {
    const game = new ThermalUpdraftGame(800, 540);
    const initDist = game.distance;

    game.update({ pitchUp: false, pitchDown: false }, 0.1);
    assert.ok(game.distance > initDist);

    // Force ground contact
    game.glider.altitude = 100;
    game.update({ pitchUp: false, pitchDown: false }, 0.1);
    assert.ok(game.isLanded || game.isCrash);
  });
});
