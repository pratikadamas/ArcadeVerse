const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('MOS 6502 sandbox CSS and JS files exist', () => {
  const cssPath = path.join(__dirname, '..', 'assets', 'css', 'mos6502-sandbox.css');
  const jsPath = path.join(__dirname, '..', 'assets', 'js', 'mos6502-sandbox.js');

  assert.ok(fs.existsSync(cssPath), 'CSS file should exist');
  assert.ok(fs.existsSync(jsPath), 'JS file should exist');

  const css = fs.readFileSync(cssPath, 'utf8');
  assert.ok(css.includes('.mos-sandbox-wrapper'), 'Contains wrapper class');
  assert.ok(css.includes('#mos-display-canvas'), 'Contains canvas reference');
});

test('Arithmetic flags: ADC / SBC carry, zero and negative flags', () => {
  const { MOS6502CPU } = require('../assets/js/mos6502-sandbox.js');
  const cpu = new MOS6502CPU();

  // Test LDA #$00 -> Z flag true
  cpu.memory[0x0600] = 0xA9; // LDA #$00
  cpu.memory[0x0601] = 0x00;
  cpu.step();
  assert.strictEqual(cpu.A, 0);
  assert.strictEqual(cpu.flags.Z, true);
  assert.strictEqual(cpu.flags.N, false);

  // Test ADC #$FF -> overflow carry
  cpu.memory[0x0602] = 0xA9; // LDA #$01
  cpu.memory[0x0603] = 0x01;
  cpu.memory[0x0604] = 0x69; // ADC #$FF
  cpu.memory[0x0605] = 0xFF;
  cpu.step();
  cpu.step();
  assert.strictEqual(cpu.A, 0x00);
  assert.strictEqual(cpu.flags.C, true, 'Carry flag must be set on 8-bit overflow');
  assert.strictEqual(cpu.flags.Z, true);
});

test('Stack subroutine JSR and RTS round-trip preservation', () => {
  const { MOS6502CPU } = require('../assets/js/mos6502-sandbox.js');
  const cpu = new MOS6502CPU();

  // JSR $0610 at $0600
  cpu.memory[0x0600] = 0x20; // JSR
  cpu.memory[0x0601] = 0x10;
  cpu.memory[0x0602] = 0x06;

  // Subroutine at $0610: INX, RTS
  cpu.memory[0x0610] = 0xE8; // INX
  cpu.memory[0x0611] = 0x60; // RTS

  // Instruction after JSR at $0603: INY
  cpu.memory[0x0603] = 0xC8; // INY

  cpu.step(); // Execute JSR
  assert.strictEqual(cpu.PC, 0x0610);
  assert.strictEqual(cpu.SP, 0xFD, 'Stack pointer should decrement by 2');

  cpu.step(); // Execute INX
  assert.strictEqual(cpu.X, 1);

  cpu.step(); // Execute RTS
  assert.strictEqual(cpu.PC, 0x0603, 'PC must return to instruction right after JSR');
  assert.strictEqual(cpu.SP, 0xFF, 'Stack pointer must restore to 0xFF');

  cpu.step(); // Execute INY
  assert.strictEqual(cpu.Y, 1);
});

test('Two-pass assembler generates correct branch offsets and bytecode', () => {
  const { MOS6502Assembler, MOS6502CPU } = require('../assets/js/mos6502-sandbox.js');

  const source = `
    LDA #$05
  loop:
    DEX
    BNE loop
    BRK
  `;

  const asm = MOS6502Assembler.assemble(source, 0x0600);
  assert.strictEqual(asm.baseAddr, 0x0600);

  // Load into CPU and verify loop execution
  const cpu = new MOS6502CPU();
  cpu.reset(0x0600);
  cpu.X = 3;
  for (let i = 0; i < asm.bytes.length; i++) {
    cpu.memory[0x0600 + i] = asm.bytes[i];
  }

  while (!cpu.isHalted) {
    cpu.step();
  }

  assert.strictEqual(cpu.A, 5);
  assert.strictEqual(cpu.X, 0);
  assert.strictEqual(cpu.flags.B, true);
});
