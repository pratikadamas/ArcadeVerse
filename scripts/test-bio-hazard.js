import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { BioHazardSim } = require('../games/bio-hazard_babin/game.js');

describe('Bio Hazard Strategy Engine', () => {
  it('initializes default state and vascular flow field', () => {
    const sim = new BioHazardSim(800, 540);
    assert.strictEqual(sim.stage, 1);
    assert.strictEqual(sim.infection, 0);
    assert.strictEqual(sim.atp, 120);
    assert.strictEqual(sim.activeAntibody, 'SPIKE');
    assert.strictEqual(sim.organs.length, 2);

    const flow = sim.getFlowAt(100, 100);
    assert.ok(flow.vx !== undefined && flow.vy !== undefined);
  });

  it('switches antibody selector cleanly', () => {
    const sim = new BioHazardSim(800, 540);
    assert.strictEqual(sim.setAntibody('CAPSID'), true);
    assert.strictEqual(sim.activeAntibody, 'CAPSID');
    assert.strictEqual(sim.setAntibody('LIPID'), true);
    assert.strictEqual(sim.activeAntibody, 'LIPID');
    assert.strictEqual(sim.setAntibody('INVALID'), false);
    assert.strictEqual(sim.activeAntibody, 'LIPID');
  });

  it('spawns defenders and deducts ATP', () => {
    const sim = new BioHazardSim(800, 540);
    const startAtp = sim.atp;
    const ok = sim.spawnDefender('DENDRITIC', 200, 200);
    assert.strictEqual(ok, true);
    assert.strictEqual(sim.atp, startAtp - 40);
    assert.strictEqual(sim.defenders.length, 1);

    const bcellOk = sim.spawnDefender('BCELL', 300, 200);
    assert.strictEqual(bcellOk, true);
    assert.strictEqual(sim.atp, startAtp - 40 - 60);
    assert.strictEqual(sim.defenders.length, 2);
  });

  it('triggers fever burst consuming ATP and setting cooldown', () => {
    const sim = new BioHazardSim(800, 540);
    const startAtp = sim.atp;
    const feverOk = sim.triggerFever();
    assert.strictEqual(feverOk, true);
    assert.strictEqual(sim.feverActive, true);
    assert.strictEqual(sim.atp, startAtp - 30);
    assert.ok(sim.feverCooldown > 0);

    // Cannot retrigger during cooldown
    assert.strictEqual(sim.triggerFever(), false);
  });

  it('macrophage engulfs matching pathogen on contact', () => {
    const sim = new BioHazardSim(800, 540);
    sim.pathogens.push({
      x: sim.macrophage.x + 5,
      y: sim.macrophage.y + 5,
      radius: 10,
      type: 'SPIKE',
      speed: 1,
      hp: 1,
      boundAntibody: null,
      slowed: false
    });
    sim.activeAntibody = 'SPIKE';

    sim.update(1);
    assert.strictEqual(sim.pathogens.length, 0);
    assert.strictEqual(sim.macrophage.engulfCount, 1);
  });

  it('pathogen damaging organ increases infection', () => {
    const sim = new BioHazardSim(800, 540);
    const organ = sim.organs[0];
    sim.pathogens.push({
      x: organ.x,
      y: organ.y,
      radius: 10,
      type: 'CAPSID',
      speed: 1,
      hp: 1,
      boundAntibody: null,
      slowed: false
    });

    const initHealth = organ.health;
    const initInfection = sim.infection;
    sim.update(1);

    assert.ok(organ.health < initHealth);
    assert.ok(sim.infection > initInfection);
  });
});
