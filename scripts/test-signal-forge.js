import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { LogicSimulator, CircuitBreadboard, SIGNAL_FORGE_LEVELS } = require('../games/signal-forge_your-name/game.js');

describe('Signal Forge Logic Circuit & Timing Engine', () => {
  it('contains at least 12 levels with valid target sequences', () => {
    assert.ok(SIGNAL_FORGE_LEVELS.length >= 12);
    SIGNAL_FORGE_LEVELS.forEach(lvl => {
      assert.ok(lvl.id);
      assert.ok(lvl.name);
      assert.ok(lvl.inputs.length > 0);
      assert.strictEqual(lvl.targetSequence.length, lvl.clockCycles);
    });
  });

  it('evaluates primitive combinational gates correctly', () => {
    assert.strictEqual(LogicSimulator.evaluateGate('NOT', 0).out, 1);
    assert.strictEqual(LogicSimulator.evaluateGate('NOT', 1).out, 0);

    assert.strictEqual(LogicSimulator.evaluateGate('AND', 0, 1).out, 0);
    assert.strictEqual(LogicSimulator.evaluateGate('AND', 1, 1).out, 1);

    assert.strictEqual(LogicSimulator.evaluateGate('OR', 0, 0).out, 0);
    assert.strictEqual(LogicSimulator.evaluateGate('OR', 0, 1).out, 1);

    assert.strictEqual(LogicSimulator.evaluateGate('NAND', 1, 1).out, 0);
    assert.strictEqual(LogicSimulator.evaluateGate('NAND', 1, 0).out, 1);

    assert.strictEqual(LogicSimulator.evaluateGate('XOR', 1, 1).out, 0);
    assert.strictEqual(LogicSimulator.evaluateGate('XOR', 1, 0).out, 1);
  });

  it('evaluates D-Flip-Flop sequential clocked delay', () => {
    // Initial state 0, input 1
    const r1 = LogicSimulator.evaluateGate('DFF', 1, 0, 0);
    assert.strictEqual(r1.out, 0);
    assert.strictEqual(r1.nextState, 1);

    // Next cycle state 1, input 0
    const r2 = LogicSimulator.evaluateGate('DFF', 0, 0, r1.nextState);
    assert.strictEqual(r2.out, 1);
    assert.strictEqual(r2.nextState, 0);
  });

  it('simulates breadboard circuit wiring for Level 1 (Inverter)', () => {
    const board = new CircuitBreadboard();
    board.currentLevelIndex = 0; // Level 1: IN_A -> NOT -> OUT_MAIN

    const notGate = board.addGate('NOT', 200, 200);
    board.addWire('IN_A', 'out', notGate.id, 'in1');
    board.addWire(notGate.id, 'out', 'OUT_MAIN', 'in');

    const matched = board.simulate();
    assert.strictEqual(matched, true);
    assert.deepStrictEqual(board.simulatedSequence, [1, 0, 1, 0]);
  });

  it('fails simulation on incomplete or erroneous wiring', () => {
    const board = new CircuitBreadboard();
    board.currentLevelIndex = 0;

    // No gates placed, simulates zeroes
    const matched = board.simulate();
    assert.strictEqual(matched, false);
    assert.deepStrictEqual(board.simulatedSequence, [0, 0, 0, 0]);
  });
});
