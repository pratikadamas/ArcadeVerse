/**
 * scripts/test-esoteric-tape-vm.js
 * Automated unit test for Brainfuck Esoteric Tape VM
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const BrainfuckVM = require('../assets/js/esoteric-tape-vm.js');

test('BrainfuckVM: Jump table pre-compiler and bracket matching', () => {
  const code = '++[>+<-]';
  const table = BrainfuckVM.buildJumpTable(code);
  assert.equal(table[2], 7);
  assert.equal(table[7], 2);
});

test('BrainfuckVM: Unmatched bracket error trapping', () => {
  assert.throws(() => {
    BrainfuckVM.buildJumpTable('++[');
  }, /Unmatched '\['/);

  assert.throws(() => {
    BrainfuckVM.buildJumpTable('++]');
  }, /Unmatched '\]'/);
});

test('BrainfuckVM: 8-bit cell modular wraparound and heat tracking', () => {
  const vm = new BrainfuckVM.BrainfuckEngine();
  vm.load('-'); // 0 - 1 = 255
  vm.step();
  assert.equal(vm.tape[0], 255);
  assert.equal(vm.writeHeat[0], 1);

  vm.load('+'); // 0 + 1 = 1
  vm.step();
  assert.equal(vm.tape[0], 1);
  assert.equal(vm.writeHeat[0], 1);
});

test('BrainfuckVM: Sample program execution (Countdown 9 to 0)', () => {
  const vm = new BrainfuckVM.BrainfuckEngine();
  vm.load(BrainfuckVM.SAMPLE_PROGRAMS['countdown']);
  const out = vm.run();
  assert.equal(out, '9876543210');
  assert.equal(vm.halted, true);
});

test('BrainfuckVM: Watchdog limit terminates runaway infinite loops', () => {
  const vm = new BrainfuckVM.BrainfuckEngine({ maxSteps: 500 });
  vm.load('+[]'); // infinite loop
  assert.throws(() => {
    vm.run();
  }, /Watchdog timeout/);
});
