const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Tape VM debugger CSS and JS files exist', () => {
  const cssPath = path.join(__dirname, '..', 'assets', 'css', 'tape-vm-debugger.css');
  const jsPath = path.join(__dirname, '..', 'assets', 'js', 'tape-vm-debugger.js');

  assert.ok(fs.existsSync(cssPath), 'CSS file should exist');
  assert.ok(fs.existsSync(jsPath), 'JS file should exist');

  const css = fs.readFileSync(cssPath, 'utf8');
  assert.ok(css.includes('.tape-debugger-wrapper'), 'Contains wrapper class');
  assert.ok(css.includes('.tape-strip'), 'Contains tape cells strip container');
});

test('Unmatched-bracket validation detects mismatched brackets accurately', () => {
  const { TapeVMCompiler } = require('../assets/js/tape-vm-debugger.js');

  const valid = TapeVMCompiler.validate('++[>++<-].');
  assert.strictEqual(valid.valid, true);

  const unclosed = TapeVMCompiler.validate('++[>++<-');
  assert.strictEqual(unclosed.valid, false);
  assert.ok(unclosed.error.includes('Unclosed'));

  const unmatchedClosing = TapeVMCompiler.validate('++>++]<');
  assert.strictEqual(unmatchedClosing.valid, false);
  assert.ok(unmatchedClosing.error.includes('Unmatched'));
});

test('IR optimization parity: optimized and unoptimized output match 100%', () => {
  const { TapeVMCompiler, TapeVM } = require('../assets/js/tape-vm-debugger.js');

  // Simple hello world: prints "A" (ASCII 65)
  const code = '+++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++.';

  const unoptIR = TapeVMCompiler.compileUnoptimized(code);
  const optIR = TapeVMCompiler.compileOptimized(code);

  const vmUnopt = new TapeVM();
  vmUnopt.load(unoptIR);
  const resUnopt = vmUnopt.runAll();

  const vmOpt = new TapeVM();
  vmOpt.load(optIR);
  const resOpt = vmOpt.runAll();

  assert.strictEqual(resUnopt.output, 'A');
  assert.strictEqual(resOpt.output, 'A');

  // Optimized execution must take significantly fewer cycle steps (folded into 1 ADD instead of 65)
  assert.ok(resOpt.cycles < resUnopt.cycles, `Optimized cycles (${resOpt.cycles}) should be less than unoptimized (${resUnopt.cycles})`);
  assert.strictEqual(resOpt.cycles, 2); // 1 ADD + 1 OUT
});

test('Cycle-limit infinite-loop protection prevents freezes', () => {
  const { TapeVMCompiler, TapeVM } = require('../assets/js/tape-vm-debugger.js');

  // Infinite loop: +[]
  const code = '+[]';
  const ir = TapeVMCompiler.compileOptimized(code);

  const vm = new TapeVM(100, 500); // Max 500 cycles cap
  vm.load(ir);
  const res = vm.runAll();

  assert.strictEqual(vm.isHalted, true);
  assert.ok(res.error !== null);
  assert.ok(res.error.includes('Cycle limit exceeded'));
});
