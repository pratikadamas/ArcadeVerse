'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { tokenize, ExprParser, evalAST, compileToBytecode, runBytecode } = require('../assets/js/ast-expression-compiler.js');

describe('AST Expression Compiler — PEMDAS, right-associativity & VM parity', () => {
  it('evaluates 2^3^2 == 512 (right-associative)', () => {
    const ast = new ExprParser(tokenize('2^3^2')).parse();
    assert.strictEqual(evalAST(ast), 512);
    assert.strictEqual(runBytecode(compileToBytecode(ast)), 512);
  });

  it('matches AST vs Stack VM on complex expression', () => {
    const ast = new ExprParser(tokenize('3 + 4 * 2 / (1 - 5)^2 + sqrt(16)')).parse();
    const astVal = evalAST(ast);
    const vmVal = runBytecode(compileToBytecode(ast));
    assert.ok(Math.abs(astVal - vmVal) < 1e-9);
    assert.ok(Math.abs(astVal - 7.5) < 1e-9);
  });

  it('throws SyntaxError on invalid syntax', () => {
    assert.throws(() => new ExprParser(tokenize('(2 + 3')).parse(), /SyntaxError|Missing/);
  });
});
