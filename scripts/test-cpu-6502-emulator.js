/**
 * test-cpu-6502-emulator.js
 * Unit tests for MOS 6502 Microprocessor Emulator, Two-Pass Assembler & Pixel Bus.
 */

const test = require('node:test');
const assert = require('node:assert');
const {
  CPU6502,
  assemble6502,
  DEMO_PROGRAMS
} = require('../assets/js/cpu-6502-emulator.js');

test('Flag behavior: Zero, Negative, Carry, and Overflow (ADC/SBC)', () => {
  const cpu = new CPU6502();

  // Test Z & N flags on LDA
  cpu.memory[0x0600] = 0xA9; // LDA #$00
  cpu.memory[0x0601] = 0x00;
  cpu.PC = 0x0600;
  cpu.step();
  assert.strictEqual(cpu.A, 0);
  assert.strictEqual(cpu.flagZ, 1, 'Zero flag must be set for LDA #$00');
  assert.strictEqual(cpu.flagN, 0);

  cpu.memory[0x0602] = 0xA9; // LDA #$80
  cpu.memory[0x0603] = 0x80;
  cpu.step();
  assert.strictEqual(cpu.A, 0x80);
  assert.strictEqual(cpu.flagZ, 0);
  assert.strictEqual(cpu.flagN, 1, 'Negative flag must be set when bit 7 is 1');

  // Test Carry and Overflow on ADC: 0x50 (+80) + 0x50 (+80) = 0xA0 (-96 in signed) -> Overflow V = 1!
  cpu.A = 0x50;
  cpu.flagC = 0;
  cpu.memory[0x0604] = 0x69; // ADC #$50
  cpu.memory[0x0605] = 0x50;
  cpu.step();
  assert.strictEqual(cpu.A, 0xA0);
  assert.strictEqual(cpu.flagV, 1, 'Signed overflow V flag must be set (positive + positive = negative)');
  assert.strictEqual(cpu.flagC, 0);

  // Carry flag: 0xFF + 0x02 = 0x01 with Carry = 1
  cpu.A = 0xFF;
  cpu.flagC = 0;
  cpu.memory[0x0606] = 0x69; // ADC #$02
  cpu.memory[0x0607] = 0x02;
  cpu.step();
  assert.strictEqual(cpu.A, 0x01);
  assert.strictEqual(cpu.flagC, 1, 'Carry flag must be set on unsigned 8-bit overflow');
});

test('Stack JSR and RTS return integrity', () => {
  const cpu = new CPU6502();
  cpu.PC = 0x0600;

  // JSR $0800
  cpu.memory[0x0600] = 0x20; // JSR
  cpu.memory[0x0601] = 0x00;
  cpu.memory[0x0602] = 0x08;

  // At $0800: RTS
  cpu.memory[0x0800] = 0x60; // RTS

  // Execute JSR
  cpu.step();
  assert.strictEqual(cpu.PC, 0x0800, 'PC should jump to target $0800');

  // Execute RTS
  cpu.step();
  assert.strictEqual(cpu.PC, 0x0603, 'RTS must return execution to instruction directly after JSR');
});

test('Zero-page wraparound addressing', () => {
  const cpu = new CPU6502();
  cpu.X = 0x05;
  // LDA $FF,X -> Zero Page address is ($FF + 0x05) & 0xFF = 0x04
  cpu.memory[0x0600] = 0xB5; // LDA zp,X
  cpu.memory[0x0601] = 0xFF;
  cpu.memory[0x0004] = 0x42; // Target value in zero page

  cpu.PC = 0x0600;
  cpu.step();
  assert.strictEqual(cpu.A, 0x42, 'Zero-page X indexed addressing must wrap around at 256 bytes');
});

test('Two-pass assembler compiles labels and relative branch offsets', () => {
  const asm = [
    'LDA #$05',
    'loop:',
    'DEX',
    'BNE loop',
    'BRK'
  ].join('\n');

  const compiled = assemble6502(asm, 0x0600);
  assert.strictEqual(compiled.origin, 0x0600);
  assert.strictEqual(compiled.bytes[0], 0xA9); // LDA #
  assert.strictEqual(compiled.bytes[1], 0x05); // 5
  assert.strictEqual(compiled.bytes[2], 0xCA); // DEX
  assert.strictEqual(compiled.bytes[3], 0xD0); // BNE
  // Branch offset from 0x0605 to 0x0602: (0x0602 - 0x0605) = -3 (0xFD in two's complement)
  assert.strictEqual(compiled.bytes[4], 0xFD);
  assert.strictEqual(compiled.bytes[5], 0x00); // BRK
});

test('Preloaded demo assembly compiles without error', () => {
  const sweep = assemble6502(DEMO_PROGRAMS.color_sweep, 0x0600);
  assert.ok(sweep.bytes.length > 10);

  const walker = assemble6502(DEMO_PROGRAMS.walker, 0x0600);
  assert.ok(walker.bytes.length > 5);
});
