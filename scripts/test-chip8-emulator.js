/**
 * scripts/test-chip8-emulator.js
 * Automated unit tests for CHIP-8 Virtual Machine Interpreter & Disassembler
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const Chip8Emulator = require('../assets/js/chip8-emulator.js');

test('Chip8VM: initialization, fontset loading, and reset', () => {
  const vm = new Chip8Emulator.Chip8VM();
  assert.equal(vm.pc, 0x200);
  assert.equal(vm.sp, 0);
  assert.equal(vm.i, 0);
  assert.equal(vm.display.length, 64 * 32);

  // Fontset starts at 0x050: digit 0 starts with 0xF0
  assert.equal(vm.memory[0x050], 0xF0);
});

test('Chip8VM: basic ALU and arithmetic opcodes (6XNN, 7XNN, 8XY4)', () => {
  const vm = new Chip8Emulator.Chip8VM();
  // 6010 -> LD V0, 0x10 (16)
  // 7005 -> ADD V0, 0x05 (5)
  // 61FF -> LD V1, 0xFF (255)
  // 8014 -> ADD V0, V1 (16 + 5 + 255 = 276 -> overflow VF=1, V0=20)
  const rom = [
    0x60, 0x10,
    0x70, 0x05,
    0x61, 0xFF,
    0x80, 0x14
  ];
  vm.loadROM(rom);

  vm.step(); // LD V0, 0x10
  assert.equal(vm.v[0], 0x10);

  vm.step(); // ADD V0, 0x05
  assert.equal(vm.v[0], 0x15);

  vm.step(); // LD V1, 0xFF
  assert.equal(vm.v[1], 0xFF);

  vm.step(); // ADD V0, V1
  assert.equal(vm.v[0], 20); // (21 + 255) & 0xFF
  assert.equal(vm.v[0xF], 1); // carry flag set
});

test('Chip8VM: call stack and subroutine return (2NNN, 00EE)', () => {
  const vm = new Chip8Emulator.Chip8VM();
  // 2206 -> CALL 0x206
  // 0000 -> NOP
  // 0000 -> NOP
  // 00EE -> RET at 0x206
  const rom = [
    0x22, 0x06,
    0x00, 0x00,
    0x00, 0x00,
    0x00, 0xEE
  ];
  vm.loadROM(rom);

  vm.step(); // CALL 0x206
  assert.equal(vm.sp, 1);
  assert.equal(vm.stack[0], 0x202);
  assert.equal(vm.pc, 0x206);

  vm.step(); // RET
  assert.equal(vm.sp, 0);
  assert.equal(vm.pc, 0x202);
});

test('Chip8VM: XOR sprite drawing & collision detection (DXYN)', () => {
  const vm = new Chip8Emulator.Chip8VM();
  // Set I to font digit 0 at 0x050
  // D005 -> DRW V0, V0, 5
  // D005 -> DRW V0, V0, 5 (exact overlap, triggers collision VF=1 and erases)
  const rom = [
    0xA0, 0x50, // LD I, 0x050
    0xD0, 0x05, // DRW V0, V0, 5
    0xD0, 0x05  // DRW V0, V0, 5
  ];
  vm.loadROM(rom);

  vm.step(); // LD I
  vm.step(); // First DRW: no collision
  assert.equal(vm.v[0xF], 0);
  assert.equal(vm.display[0], 1); // 0xF0 top row has pixels

  vm.step(); // Second DRW: collision detected, screen cleared
  assert.equal(vm.v[0xF], 1);
  assert.equal(vm.display[0], 0);
});

test('Chip8VM: BCD decomposition (FX33)', () => {
  const vm = new Chip8Emulator.Chip8VM();
  // LD V2, 237 (0xED)
  // LD I, 0x300
  // LD B, V2
  const rom = [
    0x62, 0xED,
    0xA3, 0x00,
    0xF2, 0x33
  ];
  vm.loadROM(rom);
  vm.step();
  vm.step();
  vm.step();

  assert.equal(vm.memory[0x300], 2);
  assert.equal(vm.memory[0x301], 3);
  assert.equal(vm.memory[0x302], 7);
});

test('Chip8Emulator: Disassembler output', () => {
  assert.equal(Chip8Emulator.disassembleOpcode(0x00E0), 'CLS');
  assert.equal(Chip8Emulator.disassembleOpcode(0x00EE), 'RET');
  assert.equal(Chip8Emulator.disassembleOpcode(0x1250), 'JP 0x250');
  assert.equal(Chip8Emulator.disassembleOpcode(0x6042), 'LD V0, 0x42');
});
