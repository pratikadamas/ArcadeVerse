/**
 * scripts/test-lmc-assembly-vm.js
 * Automated unit test for Little Man Computer (LMC) Assembler & VM
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const LmcVM = require('../assets/js/lmc-assembly-vm.js');

test('LmcVM: Two-pass assembler forward and backward label resolution', () => {
  const code = `
       LDA VAL
       ADD ONE
       STA VAL
       HLT
VAL    DAT 42
ONE    DAT 1
  `;
  const res = LmcVM.assemble(code);
  assert.equal(res.memory[0], 504); // LDA VAL (mailbox 4)
  assert.equal(res.memory[1], 105); // ADD ONE (mailbox 5)
  assert.equal(res.memory[2], 304); // STA VAL (mailbox 4)
  assert.equal(res.memory[3], 0);   // HLT
  assert.equal(res.memory[4], 42);  // VAL DAT 42
  assert.equal(res.memory[5], 1);   // ONE DAT 1
});

test('LmcVM: Execution of addition and output', () => {
  const code = `
       INP
       ADD FIVE
       OUT
       HLT
FIVE   DAT 5
  `;
  const res = LmcVM.assemble(code);
  const lmc = new LmcVM.LittleManComputer();
  lmc.load(res.memory, [10]);
  const outputs = lmc.run();

  assert.deepEqual(outputs, [15]);
  assert.equal(lmc.halted, true);
});

test('LmcVM: Branching and negative accumulator flag (BRP/BRZ)', () => {
  const code = `
       LDA TEN
       SUB TWENTY
       BRP SHOULD_NOT_JUMP
       LDA ONE
       OUT
       HLT
SHOULD_NOT_JUMP LDA ZERO
       OUT
       HLT
TEN    DAT 10
TWENTY DAT 20
ONE    DAT 1
ZERO   DAT 0
  `;
  const res = LmcVM.assemble(code);
  const lmc = new LmcVM.LittleManComputer();
  lmc.load(res.memory);
  const outputs = lmc.run();

  assert.deepEqual(outputs, [1]);
});

test('LmcVM: Fibonacci generator sample output', () => {
  const code = LmcVM.SAMPLE_PROGRAMS['fibonacci'];
  const res = LmcVM.assemble(code);
  const lmc = new LmcVM.LittleManComputer();
  lmc.load(res.memory);
  const outputs = lmc.run();

  // Outputs should be initial Fibonacci numbers <= 55: 0, 1, 1, 2, 3, 5, 8, 13, 21, 34, 55
  assert.ok(outputs.length >= 8);
  assert.equal(outputs[0], 0);
  assert.equal(outputs[1], 1);
  assert.equal(outputs[2], 1);
  assert.equal(outputs[3], 2);
  assert.equal(outputs[4], 3);
});

test('LmcVM: Syntax error on undefined symbols', () => {
  const code = `
       LDA NON_EXISTENT_LABEL
       HLT
  `;
  assert.throws(() => {
    LmcVM.assemble(code);
  }, /Undefined label/);
});
