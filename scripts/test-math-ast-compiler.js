const test = require('node:test');
const assert = require('node:assert');
const { Lexer, Parser, Evaluator, MatrixMath, MathAstCompiler } = require('../assets/js/math-ast-compiler.js');

test('Lexer tokenizes expressions with spans correctly', () => {
  const lexer = new Lexer('x = 2 * (3 + 4)');
  const tokens = lexer.tokenize();
  // tokens: 'x', '=', '2', '*', '(', '3', '+', '4', ')', EOF => length 10
  assert.strictEqual(tokens.length, 10);
  assert.strictEqual(tokens[0].type, 'IDENT');
  assert.strictEqual(tokens[0].value, 'x');
  assert.strictEqual(tokens[1].type, 'ASSIGN');
  assert.strictEqual(tokens[2].type, 'NUMBER');
  assert.strictEqual(tokens[2].value, 2);
  assert.strictEqual(tokens[3].type, 'OP');
  assert.strictEqual(tokens[3].value, '*');
  assert.strictEqual(tokens[tokens.length - 1].type, 'EOF');
});

test('Parser respects PEMDAS and right-associative exponentiation 2^3^2 === 512', () => {
  const compiler = new MathAstCompiler();
  const res = compiler.compile('2 ^ 3 ^ 2');
  assert.strictEqual(res.result, 512); // 2 ^ (3 ^ 2) = 2 ^ 9 = 512
});

test('Parser and Evaluator handle arithmetic precedence correctly', () => {
  const compiler = new MathAstCompiler();
  const res = compiler.compile('10 + 2 * 6 / (3 - 1)');
  assert.strictEqual(res.result, 16);
});

test('Unary negation and built-in functions work', () => {
  const compiler = new MathAstCompiler();
  const res1 = compiler.compile('-5 + 10');
  assert.strictEqual(res1.result, 5);

  const res2 = compiler.compile('sqrt(16) + abs(-7)');
  assert.strictEqual(res2.result, 11);
});

test('Matrix literals and arithmetic (multiplication and addition)', () => {
  const compiler = new MathAstCompiler();
  const expr = 'A = [[1, 2], [3, 4]]; B = [[2, 0], [1, 2]]; A * B';
  const res = compiler.compile(expr);
  // [1*2+2*1, 1*0+2*2] = [4, 4]
  // [3*2+4*1, 3*0+4*2] = [10, 8]
  assert.deepStrictEqual(res.result, [
    [4, 4],
    [10, 8]
  ]);
});

test('Matrix determinant and inverse calculation', () => {
  const compiler = new MathAstCompiler();
  const detRes = compiler.compile('det([[1, 2], [3, 4]])');
  assert.strictEqual(detRes.result, -2);

  const invRes = compiler.compile('inv([[4, 7], [2, 6]])');
  // det = 24 - 14 = 10. Inv = [[0.6, -0.7], [-0.2, 0.4]]
  assert.strictEqual(Math.abs(invRes.result[0][0] - 0.6) < 1e-6, true);
  assert.strictEqual(Math.abs(invRes.result[0][1] - (-0.7)) < 1e-6, true);
  assert.strictEqual(Math.abs(invRes.result[1][0] - (-0.2)) < 1e-6, true);
  assert.strictEqual(Math.abs(invRes.result[1][1] - 0.4) < 1e-6, true);
});

test('Vector dot and cross product', () => {
  const compiler = new MathAstCompiler();
  const dotRes = compiler.compile('dot([1, 2, 3], [4, -5, 6])');
  assert.strictEqual(dotRes.result, 12); // 4 - 10 + 18 = 12

  const crossRes = compiler.compile('cross([1, 0, 0], [0, 1, 0])');
  assert.deepStrictEqual(crossRes.result, [0, 0, 1]);
});

test('Variables and environment assignment persistence', () => {
  const compiler = new MathAstCompiler();
  compiler.setVariable('base', 5);
  const res = compiler.compile('x = base * 2; y = x + 3; y');
  assert.strictEqual(res.result, 13);
  assert.strictEqual(res.env.x, 10);
  assert.strictEqual(res.env.y, 13);
});

test('Syntax error reporting with line and column span', () => {
  const compiler = new MathAstCompiler();
  assert.throws(() => {
    compiler.compile('2 + * 3');
  }, /Unexpected token '\*' \(OP\) at col 5/);
});

test('Singular matrix error handling on inverse', () => {
  const compiler = new MathAstCompiler();
  assert.throws(() => {
    compiler.compile('inv([[1, 2], [2, 4]])');
  }, /Matrix is singular/);
});
