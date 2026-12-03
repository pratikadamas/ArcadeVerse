/**
 * Math AST Compiler & Interactive Evaluator
 * Lexer, Recursive-Descent Parser, AST Evaluator & Matrix Operations
 * ArcadeVerse - Pure Vanilla JavaScript (No eval, No external libs)
 */

(function (global) {
  'use strict';

  // --- TOKEN TYPES ---
  const TokenType = {
    NUMBER: 'NUMBER',
    IDENT: 'IDENT',
    OP: 'OP',
    LPAREN: 'LPAREN',
    RPAREN: 'RPAREN',
    LBRACKET: 'LBRACKET',
    RBRACKET: 'RBRACKET',
    COMMA: 'COMMA',
    SEMI: 'SEMI',
    ASSIGN: 'ASSIGN',
    EOF: 'EOF'
  };

  // --- LEXER ---
  class Lexer {
    constructor(source) {
      this.source = source || '';
      this.pos = 0;
      this.line = 1;
      this.col = 1;
      this.tokens = [];
    }

    tokenize() {
      const src = this.source;
      const len = src.length;

      while (this.pos < len) {
        const ch = src[this.pos];

        if (ch === ' ' || ch === '\t' || ch === '\r') {
          this.advance();
          continue;
        }

        if (ch === '\n') {
          this.line++;
          this.col = 1;
          this.pos++;
          continue;
        }

        const startPos = this.pos;
        const startLine = this.line;
        const startCol = this.col;

        // Numbers (integers or floating point)
        if (this.isDigit(ch) || (ch === '.' && this.isDigit(src[this.pos + 1]))) {
          let numStr = '';
          let hasDot = false;
          while (this.pos < len) {
            const c = src[this.pos];
            if (this.isDigit(c)) {
              numStr += c;
              this.advance();
            } else if (c === '.' && !hasDot) {
              hasDot = true;
              numStr += c;
              this.advance();
            } else {
              break;
            }
          }
          this.tokens.push({
            type: TokenType.NUMBER,
            value: parseFloat(numStr),
            raw: numStr,
            start: startPos,
            end: this.pos,
            line: startLine,
            col: startCol
          });
          continue;
        }

        // Identifiers & Built-in names
        if (this.isAlpha(ch) || ch === '_') {
          let ident = '';
          while (this.pos < len && (this.isAlphaNum(src[this.pos]) || src[this.pos] === '_')) {
            ident += src[this.pos];
            this.advance();
          }
          this.tokens.push({
            type: TokenType.IDENT,
            value: ident,
            start: startPos,
            end: this.pos,
            line: startLine,
            col: startCol
          });
          continue;
        }

        // Single / Multi-char Operators & Delimiters
        if (ch === '=') {
          this.advance();
          this.tokens.push({
            type: TokenType.ASSIGN,
            value: '=',
            start: startPos,
            end: this.pos,
            line: startLine,
            col: startCol
          });
          continue;
        }

        if (ch === '(') {
          this.advance();
          this.tokens.push({ type: TokenType.LPAREN, value: '(', start: startPos, end: this.pos, line: startLine, col: startCol });
          continue;
        }
        if (ch === ')') {
          this.advance();
          this.tokens.push({ type: TokenType.RPAREN, value: ')', start: startPos, end: this.pos, line: startLine, col: startCol });
          continue;
        }
        if (ch === '[') {
          this.advance();
          this.tokens.push({ type: TokenType.LBRACKET, value: '[', start: startPos, end: this.pos, line: startLine, col: startCol });
          continue;
        }
        if (ch === ']') {
          this.advance();
          this.tokens.push({ type: TokenType.RBRACKET, value: ']', start: startPos, end: this.pos, line: startLine, col: startCol });
          continue;
        }
        if (ch === ',') {
          this.advance();
          this.tokens.push({ type: TokenType.COMMA, value: ',', start: startPos, end: this.pos, line: startLine, col: startCol });
          continue;
        }
        if (ch === ';') {
          this.advance();
          this.tokens.push({ type: TokenType.SEMI, value: ';', start: startPos, end: this.pos, line: startLine, col: startCol });
          continue;
        }

        if ('+-*/%^'.indexOf(ch) !== -1) {
          this.advance();
          this.tokens.push({
            type: TokenType.OP,
            value: ch,
            start: startPos,
            end: this.pos,
            line: startLine,
            col: startCol
          });
          continue;
        }

        throw new Error(`Unexpected character '${ch}' at line ${startLine}, col ${startCol} (span [${startPos}, ${startPos + 1}])`);
      }

      this.tokens.push({
        type: TokenType.EOF,
        value: '',
        start: this.pos,
        end: this.pos,
        line: this.line,
        col: this.col
      });
      return this.tokens;
    }

    advance() {
      this.pos++;
      this.col++;
    }

    isDigit(c) {
      return c >= '0' && c <= '9';
    }

    isAlpha(c) {
      return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z');
    }

    isAlphaNum(c) {
      return this.isAlpha(c) || this.isDigit(c);
    }
  }

  // --- PARSER ---
  class Parser {
    constructor(tokens, source) {
      this.tokens = tokens || [];
      this.source = source || '';
      this.idx = 0;
    }

    current() {
      return this.tokens[this.idx] || this.tokens[this.tokens.length - 1];
    }

    peek(offset = 1) {
      return this.tokens[this.idx + offset] || this.tokens[this.tokens.length - 1];
    }

    consume(expectedType, expectedValue) {
      const tok = this.current();
      if (expectedType && tok.type !== expectedType) {
        throw new Error(`Expected token type ${expectedType} but found ${tok.type} ('${tok.value}') at col ${tok.col}`);
      }
      if (expectedValue && tok.value !== expectedValue) {
        throw new Error(`Expected '${expectedValue}' but found '${tok.value}' at col ${tok.col}`);
      }
      this.idx++;
      return tok;
    }

    match(type, value) {
      const tok = this.current();
      if (tok.type !== type) return false;
      if (value !== undefined && tok.value !== value) return false;
      return true;
    }

    parseProgram() {
      const statements = [];
      while (!this.match(TokenType.EOF)) {
        statements.push(this.parseStatement());
        if (this.match(TokenType.SEMI)) {
          this.consume(TokenType.SEMI);
        }
      }
      return {
        type: 'Program',
        body: statements,
        start: statements.length ? statements[0].start : 0,
        end: statements.length ? statements[statements.length - 1].end : 0
      };
    }

    parseStatement() {
      // Check for Assignment: IDENT '=' expr
      if (this.match(TokenType.IDENT) && this.peek(1).type === TokenType.ASSIGN) {
        const idTok = this.consume(TokenType.IDENT);
        this.consume(TokenType.ASSIGN);
        const right = this.parseExpression();
        return {
          type: 'Assignment',
          name: idTok.value,
          value: right,
          start: idTok.start,
          end: right.end
        };
      }
      return this.parseExpression();
    }

    parseExpression() {
      return this.parseAddSub();
    }

    parseAddSub() {
      let left = this.parseMulDiv();
      while (this.match(TokenType.OP, '+') || this.match(TokenType.OP, '-')) {
        const opTok = this.consume(TokenType.OP);
        const right = this.parseMulDiv();
        left = {
          type: 'BinaryOp',
          op: opTok.value,
          left: left,
          right: right,
          start: left.start,
          end: right.end
        };
      }
      return left;
    }

    parseMulDiv() {
      let left = this.parsePower();
      while (this.match(TokenType.OP, '*') || this.match(TokenType.OP, '/') || this.match(TokenType.OP, '%')) {
        const opTok = this.consume(TokenType.OP);
        const right = this.parsePower();
        left = {
          type: 'BinaryOp',
          op: opTok.value,
          left: left,
          right: right,
          start: left.start,
          end: right.end
        };
      }
      return left;
    }

    // Right-associative exponentiation: 2 ^ 3 ^ 2 => 2 ^ (3 ^ 2) = 512
    parsePower() {
      let left = this.parseUnary();
      if (this.match(TokenType.OP, '^')) {
        const opTok = this.consume(TokenType.OP);
        const right = this.parsePower(); // Recursive right-associative
        return {
          type: 'BinaryOp',
          op: opTok.value,
          left: left,
          right: right,
          start: left.start,
          end: right.end
        };
      }
      return left;
    }

    parseUnary() {
      if (this.match(TokenType.OP, '-') || this.match(TokenType.OP, '+')) {
        const opTok = this.consume(TokenType.OP);
        const arg = this.parseUnary();
        return {
          type: 'UnaryOp',
          op: opTok.value,
          argument: arg,
          start: opTok.start,
          end: arg.end
        };
      }
      return this.parsePrimary();
    }

    parsePrimary() {
      const tok = this.current();

      // Number Literal
      if (this.match(TokenType.NUMBER)) {
        this.consume(TokenType.NUMBER);
        return {
          type: 'NumberLiteral',
          value: tok.value,
          start: tok.start,
          end: tok.end
        };
      }

      // Matrix / Vector Literal: [[1, 2], [3, 4]] or [1, 2, 3]
      if (this.match(TokenType.LBRACKET)) {
        return this.parseMatrixLiteral();
      }

      // Parentheses Expression
      if (this.match(TokenType.LPAREN)) {
        this.consume(TokenType.LPAREN);
        const expr = this.parseExpression();
        const endTok = this.consume(TokenType.RPAREN);
        return {
          type: 'Group',
          expression: expr,
          start: tok.start,
          end: endTok.end
        };
      }

      // Identifier or Function Call
      if (this.match(TokenType.IDENT)) {
        const idTok = this.consume(TokenType.IDENT);
        if (this.match(TokenType.LPAREN)) {
          this.consume(TokenType.LPAREN);
          const args = [];
          if (!this.match(TokenType.RPAREN)) {
            while (true) {
              args.push(this.parseExpression());
              if (this.match(TokenType.COMMA)) {
                this.consume(TokenType.COMMA);
              } else {
                break;
              }
            }
          }
          const closeTok = this.consume(TokenType.RPAREN);
          return {
            type: 'CallExpr',
            callee: idTok.value,
            args: args,
            start: idTok.start,
            end: closeTok.end
          };
        }
        return {
          type: 'Identifier',
          name: idTok.value,
          start: idTok.start,
          end: idTok.end
        };
      }

      throw new Error(`Unexpected token '${tok.value}' (${tok.type}) at col ${tok.col}`);
    }

    parseMatrixLiteral() {
      const startTok = this.consume(TokenType.LBRACKET);
      const elements = [];

      if (!this.match(TokenType.RBRACKET)) {
        while (true) {
          elements.push(this.parseExpression());
          if (this.match(TokenType.COMMA)) {
            this.consume(TokenType.COMMA);
          } else {
            break;
          }
        }
      }
      const endTok = this.consume(TokenType.RBRACKET);

      return {
        type: 'MatrixLiteral',
        elements: elements,
        start: startTok.start,
        end: endTok.end
      };
    }
  }

  // --- MATRIX MATH HELPERS ---
  const MatrixMath = {
    isMatrix(val) {
      return Array.isArray(val) && val.length > 0 && Array.isArray(val[0]);
    },
    isVector(val) {
      return Array.isArray(val) && (val.length === 0 || !Array.isArray(val[0]));
    },
    create(rows, cols, fill = 0) {
      const m = [];
      for (let r = 0; r < rows; r++) {
        m.push(new Array(cols).fill(fill));
      }
      return m;
    },
    shape(m) {
      if (!Array.isArray(m)) return [0, 0];
      if (m.length === 0) return [0, 0];
      if (!Array.isArray(m[0])) return [1, m.length];
      return [m.length, m[0].length];
    },
    add(a, b) {
      const [rA, cA] = this.shape(a);
      const [rB, cB] = this.shape(b);
      if (rA !== rB || cA !== cB) {
        throw new Error(`Dimension mismatch in addition: [${rA}x${cA}] + [${rB}x${cB}]`);
      }
      return a.map((row, r) => row.map((val, c) => val + b[r][c]));
    },
    sub(a, b) {
      const [rA, cA] = this.shape(a);
      const [rB, cB] = this.shape(b);
      if (rA !== rB || cA !== cB) {
        throw new Error(`Dimension mismatch in subtraction: [${rA}x${cA}] - [${rB}x${cB}]`);
      }
      return a.map((row, r) => row.map((val, c) => val - b[r][c]));
    },
    scale(m, s) {
      return m.map(row => row.map(v => v * s));
    },
    multiply(a, b) {
      const [rA, cA] = this.shape(a);
      const [rB, cB] = this.shape(b);
      if (cA !== rB) {
        throw new Error(`Matrix multiplication dimension mismatch: [${rA}x${cA}] * [${rB}x${cB}]`);
      }
      const out = this.create(rA, cB, 0);
      for (let i = 0; i < rA; i++) {
        for (let j = 0; j < cB; j++) {
          let sum = 0;
          for (let k = 0; k < cA; k++) {
            sum += a[i][k] * b[k][j];
          }
          out[i][j] = sum;
        }
      }
      return out;
    },
    transpose(m) {
      const [rows, cols] = this.shape(m);
      const out = this.create(cols, rows, 0);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          out[c][r] = m[r][c];
        }
      }
      return out;
    },
    determinant(m) {
      const [r, c] = this.shape(m);
      if (r !== c) {
        throw new Error(`Determinant requires square matrix, got [${r}x${c}]`);
      }
      const n = r;
      if (n === 1) return m[0][0];
      if (n === 2) return m[0][0] * m[1][1] - m[0][1] * m[1][0];

      // Gaussian elimination for NxN determinant
      const mat = m.map(row => [...row]);
      let det = 1;
      for (let i = 0; i < n; i++) {
        let pivot = i;
        for (let j = i + 1; j < n; j++) {
          if (Math.abs(mat[j][i]) > Math.abs(mat[pivot][i])) {
            pivot = j;
          }
        }
        if (Math.abs(mat[pivot][i]) < 1e-12) return 0;
        if (pivot !== i) {
          const tmp = mat[i];
          mat[i] = mat[pivot];
          mat[pivot] = tmp;
          det = -det;
        }
        det *= mat[i][i];
        for (let j = i + 1; j < n; j++) {
          const factor = mat[j][i] / mat[i][i];
          for (let k = i + 1; k < n; k++) {
            mat[j][k] -= factor * mat[i][k];
          }
        }
      }
      return det;
    },
    inverse(m) {
      const [r, c] = this.shape(m);
      if (r !== c) {
        throw new Error(`Inverse requires square matrix, got [${r}x${c}]`);
      }
      const n = r;
      const det = this.determinant(m);
      if (Math.abs(det) < 1e-12) {
        throw new Error('Matrix is singular and cannot be inverted');
      }

      // Gauss-Jordan elimination on [A | I]
      const aug = m.map((row, i) => {
        const idRow = new Array(n).fill(0);
        idRow[i] = 1;
        return [...row, ...idRow];
      });

      for (let i = 0; i < n; i++) {
        let pivot = i;
        for (let j = i + 1; j < n; j++) {
          if (Math.abs(aug[j][i]) > Math.abs(aug[pivot][i])) {
            pivot = j;
          }
        }
        if (Math.abs(aug[pivot][i]) < 1e-12) {
          throw new Error('Matrix is singular during elimination');
        }
        if (pivot !== i) {
          const tmp = aug[i];
          aug[i] = aug[pivot];
          aug[pivot] = tmp;
        }

        const div = aug[i][i];
        for (let k = 0; k < 2 * n; k++) {
          aug[i][k] /= div;
        }

        for (let j = 0; j < n; j++) {
          if (j !== i) {
            const factor = aug[j][i];
            for (let k = 0; k < 2 * n; k++) {
              aug[j][k] -= factor * aug[i][k];
            }
          }
        }
      }

      return aug.map(row => row.slice(n));
    },
    dot(u, v) {
      const uVec = Array.isArray(u[0]) ? u.flat() : u;
      const vVec = Array.isArray(v[0]) ? v.flat() : v;
      if (uVec.length !== vVec.length) {
        throw new Error(`Dot product dimension mismatch: lengths ${uVec.length} and ${vVec.length}`);
      }
      let sum = 0;
      for (let i = 0; i < uVec.length; i++) {
        sum += uVec[i] * vVec[i];
      }
      return sum;
    },
    cross(u, v) {
      const uVec = Array.isArray(u[0]) ? u.flat() : u;
      const vVec = Array.isArray(v[0]) ? v.flat() : v;
      if (uVec.length !== 3 || vVec.length !== 3) {
        throw new Error(`Cross product requires 3D vectors, got lengths ${uVec.length} and ${vVec.length}`);
      }
      return [
        uVec[1] * vVec[2] - uVec[2] * vVec[1],
        uVec[2] * vVec[0] - uVec[0] * vVec[2],
        uVec[0] * vVec[1] - uVec[1] * vVec[0]
      ];
    }
  };

  // --- AST EVALUATOR ---
  class Evaluator {
    constructor(env = {}) {
      this.env = Object.assign({
        pi: Math.PI,
        e: Math.E
      }, env);

      this.builtins = {
        sin: Math.sin,
        cos: Math.cos,
        tan: Math.tan,
        sqrt: Math.sqrt,
        abs: Math.abs,
        floor: Math.floor,
        ceil: Math.ceil,
        round: Math.round,
        clamp: (val, min, max) => Math.max(min, Math.min(max, val)),
        dot: (a, b) => MatrixMath.dot(a, b),
        det: (m) => MatrixMath.determinant(m),
        inv: (m) => MatrixMath.inverse(m),
        transpose: (m) => MatrixMath.transpose(m),
        cross: (a, b) => MatrixMath.cross(a, b)
      };
    }

    evaluate(node) {
      if (!node) return null;

      switch (node.type) {
        case 'Program': {
          let last = null;
          for (const stmt of node.body) {
            last = this.evaluate(stmt);
          }
          node._value = last;
          return last;
        }

        case 'Assignment': {
          const val = this.evaluate(node.value);
          this.env[node.name] = val;
          node._value = val;
          return val;
        }

        case 'NumberLiteral': {
          node._value = node.value;
          return node.value;
        }

        case 'Identifier': {
          if (this.env.hasOwnProperty(node.name)) {
            const val = this.env[node.name];
            node._value = val;
            return val;
          }
          throw new Error(`Undefined variable '${node.name}' (span [${node.start}, ${node.end}])`);
        }

        case 'Group': {
          const val = this.evaluate(node.expression);
          node._value = val;
          return val;
        }

        case 'UnaryOp': {
          const arg = this.evaluate(node.argument);
          let res;
          if (node.op === '-') {
            if (typeof arg === 'number') {
              res = -arg;
            } else if (MatrixMath.isMatrix(arg)) {
              res = MatrixMath.scale(arg, -1);
            } else if (Array.isArray(arg)) {
              res = arg.map(x => -x);
            } else {
              throw new Error(`Invalid operand for unary negation`);
            }
          } else if (node.op === '+') {
            res = arg;
          } else {
            throw new Error(`Unknown unary operator '${node.op}'`);
          }
          node._value = res;
          return res;
        }

        case 'BinaryOp': {
          const left = this.evaluate(node.left);
          const right = this.evaluate(node.right);
          let res;

          const isNum = (x) => typeof x === 'number';
          const isMat = (x) => MatrixMath.isMatrix(x);

          if (isNum(left) && isNum(right)) {
            switch (node.op) {
              case '+': res = left + right; break;
              case '-': res = left - right; break;
              case '*': res = left * right; break;
              case '/':
                if (right === 0) throw new Error('Division by zero');
                res = left / right;
                break;
              case '%': res = left % right; break;
              case '^': res = Math.pow(left, right); break;
              default: throw new Error(`Unknown operator ${node.op}`);
            }
          } else if (isMat(left) && isMat(right)) {
            switch (node.op) {
              case '+': res = MatrixMath.add(left, right); break;
              case '-': res = MatrixMath.sub(left, right); break;
              case '*': res = MatrixMath.multiply(left, right); break;
              default: throw new Error(`Matrix operator '${node.op}' unsupported for two matrices`);
            }
          } else if (isMat(left) && isNum(right)) {
            if (node.op === '*') res = MatrixMath.scale(left, right);
            else if (node.op === '/') res = MatrixMath.scale(left, 1 / right);
            else throw new Error(`Operation [Matrix] ${node.op} [Number] is not supported`);
          } else if (isNum(left) && isMat(right)) {
            if (node.op === '*') res = MatrixMath.scale(right, left);
            else throw new Error(`Operation [Number] ${node.op} [Matrix] is not supported`);
          } else {
            throw new Error(`Unsupported operand types for operator '${node.op}'`);
          }

          node._value = res;
          return res;
        }

        case 'CallExpr': {
          if (!this.builtins.hasOwnProperty(node.callee)) {
            throw new Error(`Unknown function '${node.callee}()'`);
          }
          const fn = this.builtins[node.callee];
          const evaluatedArgs = node.args.map(a => this.evaluate(a));
          const res = fn(...evaluatedArgs);
          node._value = res;
          return res;
        }

        case 'MatrixLiteral': {
          const evaluated = node.elements.map(e => this.evaluate(e));
          node._value = evaluated;
          return evaluated;
        }

        default:
          throw new Error(`Unknown AST node type: ${node.type}`);
      }
    }
  }

  // --- COMPILER ORCHESTRATOR ---
  class MathAstCompiler {
    constructor() {
      this.lastAST = null;
      this.lastTokens = [];
      this.evaluator = new Evaluator();
      this.variables = {};
    }

    compile(source, envOverrides = {}) {
      const lexer = new Lexer(source);
      this.lastTokens = lexer.tokenize();

      const parser = new Parser(this.lastTokens, source);
      this.lastAST = parser.parseProgram();

      this.evaluator = new Evaluator(Object.assign({}, this.variables, envOverrides));
      const result = this.evaluator.evaluate(this.lastAST);

      return {
        ast: this.lastAST,
        tokens: this.lastTokens,
        result: result,
        env: Object.assign({}, this.evaluator.env)
      };
    }

    setVariable(name, value) {
      this.variables[name] = value;
    }

    formatValue(val) {
      if (val === null || val === undefined) return 'null';
      if (typeof val === 'number') {
        return Number.isInteger(val) ? val.toString() : val.toFixed(4).replace(/\.?0+$/, '');
      }
      if (MatrixMath.isMatrix(val)) {
        return '[\n  ' + val.map(row => '[' + row.map(v => typeof v === 'number' ? (Number.isInteger(v) ? v : v.toFixed(3)) : v).join(', ') + ']').join(',\n  ') + '\n]';
      }
      if (Array.isArray(val)) {
        return '[' + val.map(v => typeof v === 'number' ? (Number.isInteger(v) ? v : v.toFixed(3)) : v).join(', ') + ']';
      }
      return String(val);
    }
  }

  // --- CANVAS AST VISUALIZER ---
  class AstCanvasRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas ? canvas.getContext('2d') : null;
      this.scale = 1.0;
      this.panX = 0;
      this.panY = 0;
      this.hoveredNode = null;
    }

    measureTree(node) {
      if (!node) return { width: 0, height: 0, children: [] };

      const children = [];
      if (node.type === 'Program') {
        for (const stmt of node.body) children.push(stmt);
      } else if (node.type === 'Assignment') {
        children.push(node.value);
      } else if (node.type === 'BinaryOp') {
        children.push(node.left, node.right);
      } else if (node.type === 'UnaryOp') {
        children.push(node.argument);
      } else if (node.type === 'Group') {
        children.push(node.expression);
      } else if (node.type === 'CallExpr') {
        for (const arg of node.args) children.push(arg);
      } else if (node.type === 'MatrixLiteral') {
        for (const el of node.elements) children.push(el);
      }

      const measuredChildren = children.map(c => this.measureTree(c));
      const totalChildrenWidth = measuredChildren.reduce((sum, c) => sum + c.width, 0) + Math.max(0, children.length - 1) * 20;
      const width = Math.max(80, totalChildrenWidth);
      const height = 60 + (measuredChildren.length ? Math.max(...measuredChildren.map(c => c.height)) : 0);

      return {
        node,
        width,
        height,
        children: measuredChildren
      };
    }

    render(ast) {
      if (!this.ctx || !ast) return;
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);

      // Grid background
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 30) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += 30) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      const layout = this.measureTree(ast);
      this.drawNode(layout, w / 2, 40, w / 2 - 20);
    }

    drawNode(layoutTree, x, y, availableWidth) {
      if (!layoutTree || !layoutTree.node) return;
      const ctx = this.ctx;
      const node = layoutTree.node;

      // Draw lines to children
      const children = layoutTree.children;
      if (children.length > 0) {
        const step = availableWidth / children.length;
        let childX = x - availableWidth / 2 + step / 2;

        for (const child of children) {
          ctx.beginPath();
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          ctx.moveTo(x, y + 16);
          ctx.lineTo(childX, y + 70 - 16);
          ctx.stroke();

          this.drawNode(child, childX, y + 70, step * 0.9);
          childX += step;
        }
      }

      // Draw Node Box
      let label = node.type;
      let valLabel = node._value !== undefined ? String(node._value) : '';
      if (node.type === 'NumberLiteral') label = String(node.value);
      if (node.type === 'BinaryOp') label = node.op;
      if (node.type === 'UnaryOp') label = node.op;
      if (node.type === 'Identifier') label = node.name;
      if (node.type === 'Assignment') label = `${node.name} =`;
      if (node.type === 'CallExpr') label = `${node.callee}()`;

      const boxW = Math.max(64, label.length * 9 + 16);
      const boxH = 32;

      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(x - boxW / 2, y - boxH / 2, boxW, boxH, 6) : ctx.rect(x - boxW / 2, y - boxH / 2, boxW, boxH);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = '12px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x, y);

      // Intermediate value badge
      if (valLabel && valLabel !== '[object Object]') {
        ctx.fillStyle = '#10b981';
        ctx.font = '10px monospace';
        const displayVal = valLabel.length > 8 ? valLabel.slice(0, 8) + '..' : valLabel;
        ctx.fillText(`= ${displayVal}`, x, y + boxH / 2 + 10);
      }
    }
  }

  // --- EXPORTS ---
  const API = {
    TokenType,
    Lexer,
    Parser,
    Evaluator,
    MatrixMath,
    MathAstCompiler,
    AstCanvasRenderer
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof window !== 'undefined') {
    window.MathAstCompiler = API;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
