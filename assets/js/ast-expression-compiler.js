/**
 * ast-expression-compiler.js
 * Lexer -> Recursive-Descent Parser (+ - * / ^ (), variables, sin/cos/sqrt)
 * -> AST -> Stack Bytecode VM Compiler & Evaluator.
 * Pure Vanilla JS / Canvas / CSS3 — zero external parser libs, zero emojis.
 */

'use strict';

function tokenize(src) {
  const tokens = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (/[0-9.]/.test(ch)) {
      const start = i;
      while (i < src.length && /[0-9.]/.test(src[i])) i++;
      tokens.push({ type: 'NUM', value: parseFloat(src.slice(start, i)), pos: start });
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      const start = i;
      while (i < src.length && /[a-zA-Z0-9_]/.test(src[i])) i++;
      tokens.push({ type: 'ID', value: src.slice(start, i), pos: start });
      continue;
    }
    if ('+-*/^()'.includes(ch)) {
      tokens.push({ type: ch, value: ch, pos: i });
      i++;
      continue;
    }
    throw new SyntaxError(`Unexpected character '${ch}' at position ${i}`);
  }
  return tokens;
}

class ExprParser {
  constructor(tokens) {
    this.tokens = tokens;
    this.pos = 0;
  }
  peek() { return this.tokens[this.pos]; }
  consume() { return this.tokens[this.pos++]; }

  parse() {
    const node = this._addSub();
    if (this.pos < this.tokens.length) {
      const t = this.peek();
      throw new SyntaxError(`Unexpected token '${t.value}' at position ${t.pos}`);
    }
    return node;
  }

  _addSub() {
    let left = this._mulDiv();
    while (this.peek() && (this.peek().type === '+' || this.peek().type === '-')) {
      const op = this.consume().type;
      left = { type: 'BinOp', op, left, right: this._mulDiv() };
    }
    return left;
  }

  _mulDiv() {
    let left = this._pow();
    while (this.peek() && (this.peek().type === '*' || this.peek().type === '/')) {
      const op = this.consume().type;
      left = { type: 'BinOp', op, left, right: this._pow() };
    }
    return left;
  }

  _pow() {
    const base = this._unary();
    if (this.peek() && this.peek().type === '^') {
      this.consume();
      // Right-associative: 2^3^2 == 2^(3^2) == 512
      return { type: 'BinOp', op: '^', left: base, right: this._pow() };
    }
    return base;
  }

  _unary() {
    if (this.peek() && this.peek().type === '-') {
      this.consume();
      return { type: 'Unary', op: '-', child: this._unary() };
    }
    return this._primary();
  }

  _primary() {
    const t = this.peek();
    if (!t) throw new SyntaxError('Unexpected end of expression');
    if (t.type === 'NUM') { this.consume(); return { type: 'Num', value: t.value }; }
    if (t.type === 'ID') {
      this.consume();
      if (this.peek() && this.peek().type === '(') {
        this.consume();
        const arg = this._addSub();
        if (!this.peek() || this.peek().type !== ')') throw new SyntaxError('Missing closing )');
        this.consume();
        return { type: 'Call', fn: t.value, arg };
      }
      return { type: 'Var', name: t.value };
    }
    if (t.type === '(') {
      this.consume();
      const inner = this._addSub();
      if (!this.peek() || this.peek().type !== ')') throw new SyntaxError('Missing closing )');
      this.consume();
      return inner;
    }
    throw new SyntaxError(`Unexpected token '${t.value}' at position ${t.pos}`);
  }
}

function evalAST(node, env = {}) {
  switch (node.type) {
    case 'Num': return node.value;
    case 'Var': return env[node.name] ?? 0;
    case 'Unary': return -evalAST(node.child, env);
    case 'Call': {
      const x = evalAST(node.arg, env);
      if (node.fn === 'sin') return Math.sin(x);
      if (node.fn === 'cos') return Math.cos(x);
      if (node.fn === 'sqrt') return Math.sqrt(x);
      throw new Error(`Unknown function ${node.fn}`);
    }
    case 'BinOp': {
      const l = evalAST(node.left, env);
      const r = evalAST(node.right, env);
      if (node.op === '+') return l + r;
      if (node.op === '-') return l - r;
      if (node.op === '*') return l * r;
      if (node.op === '/') return l / r;
      if (node.op === '^') return Math.pow(l, r);
    }
  }
}

function compileToBytecode(node, out = []) {
  switch (node.type) {
    case 'Num': out.push(['PUSH', node.value]); break;
    case 'Var': out.push(['LOAD', node.name]); break;
    case 'Unary': compileToBytecode(node.child, out); out.push(['NEG']); break;
    case 'Call': compileToBytecode(node.arg, out); out.push(['CALL', node.fn]); break;
    case 'BinOp':
      compileToBytecode(node.left, out);
      compileToBytecode(node.right, out);
      out.push(['OP', node.op]);
      break;
  }
  return out;
}

function runBytecode(bytecode, env = {}) {
  const stack = [];
  for (const ins of bytecode) {
    if (ins[0] === 'PUSH') stack.push(ins[1]);
    else if (ins[0] === 'LOAD') stack.push(env[ins[1]] ?? 0);
    else if (ins[0] === 'NEG') stack.push(-stack.pop());
    else if (ins[0] === 'CALL') {
      const x = stack.pop();
      stack.push(ins[1] === 'sin' ? Math.sin(x) : ins[1] === 'cos' ? Math.cos(x) : Math.sqrt(x));
    } else if (ins[0] === 'OP') {
      const r = stack.pop(), l = stack.pop();
      if (ins[1] === '+') stack.push(l + r);
      else if (ins[1] === '-') stack.push(l - r);
      else if (ins[1] === '*') stack.push(l * r);
      else if (ins[1] === '/') stack.push(l / r);
      else if (ins[1] === '^') stack.push(Math.pow(l, r));
    }
  }
  return stack[0];
}

class ASTExpressionCompilerLab {
  constructor(containerId = 'ast-expression-compiler') {
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { tokenize, ExprParser, evalAST, compileToBytecode, runBytecode, ASTExpressionCompilerLab };
}
if (typeof window !== 'undefined') {
  window.ASTExpressionCompilerLab = ASTExpressionCompilerLab;
}
