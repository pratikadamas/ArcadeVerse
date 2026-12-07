/**
 * jsonpath-query-lab.js
 * Offline RFC 6901 JSON Pointer and RFC 9535 JSONPath evaluator with a live
 * JSON tree view that highlights matched nodes and their canonical paths.
 *
 * Engine (pure, no DOM, runs in node and browsers):
 * - RFC 6901: parse / evaluate / format. "~1" -> "/" and "~0" -> "~" (decoded in a
 *   single left-to-right pass, which is equivalent to the RFC order "~1" first,
 *   then "~0"). The empty pointer is the whole document. Array indices are "0"
 *   or a digit string without a leading zero; "-" is rejected because it names
 *   the non-existent element after the last one.
 * - JSONPath: root "$", child ".name" / "['name']", wildcard, recursive descent
 *   "..", indices (negative allowed), slices [a:b:c], unions, and filters
 *   ?(@.x > 1) with && || ! parentheses, comparisons, existence tests and the
 *   length() / count() functions. The filter language is parsed by a hand
 *   written recursive-descent parser and walked as an AST: no eval and no
 *   Function constructor anywhere.
 * - Every match carries its normalized path ($['a'][0]) and JSON Pointer.
 * - Results are in document order: for "..", a node is visited before its
 *   descendants, children in array / member order.
 * - Names are only read through own-property checks, so "__proto__" and
 *   "constructor" never resolve to inherited objects.
 * Pure Vanilla JS / CSS3, no external libs.
 */

'use strict';

const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const isArr = v => Array.isArray(v);
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const NOTHING = Symbol('nothing');
const MAX_DEPTH = 64;
const DEFAULT_LIMIT = 50000;

class PointerError extends Error {
  constructor(reason, position) {
    super(reason + ' at position ' + position);
    this.name = 'PointerError';
    this.reason = reason;
    this.position = position;
  }
}

class JsonPathError extends Error {
  constructor(reason, position) {
    super(position === null || position === undefined ? reason : reason + ' at position ' + position);
    this.name = 'JsonPathError';
    this.reason = reason;
    this.position = position === undefined ? null : position;
  }
}

/* ---------- RFC 6901 JSON Pointer ---------- */

function parsePointerDetailed(ptr) {
  if (typeof ptr !== 'string') throw new PointerError('Pointer must be a string', 0);
  if (ptr === '') return { tokens: [], offsets: [] };
  if (ptr[0] !== '/') throw new PointerError('Pointer must be empty or start with "/"', 0);
  const tokens = [];
  const offsets = [];
  let tok = '';
  let tokStart = 0;
  for (let i = 1; i <= ptr.length; i++) {
    const ch = i === ptr.length ? '/' : ptr[i];
    if (ch === '/') {
      tokens.push(tok);
      offsets.push(tokStart);
      tok = '';
      tokStart = i;
    } else if (ch === '~') {
      const next = ptr[i + 1];
      if (next === '0') tok += '~';
      else if (next === '1') tok += '/';
      else throw new PointerError('Invalid escape: "~" must be followed by 0 or 1', i);
      i++;
    } else {
      tok += ch;
    }
  }
  return { tokens, offsets };
}

/** Parse a pointer string into its reference tokens (already unescaped). */
function parsePointer(ptr) {
  return parsePointerDetailed(ptr).tokens;
}

function escapeToken(tok) {
  return String(tok).replace(/~/g, '~0').replace(/\//g, '~1');
}

function unescapeToken(tok) {
  return String(tok).replace(/~1/g, '/').replace(/~0/g, '~');
}

/** Format reference tokens as a pointer string ("~" first, then "/"). */
function formatPointer(tokens) {
  let out = '';
  for (const t of tokens) out += '/' + escapeToken(t);
  return out;
}

const isArrayIndexToken = tok => /^(0|[1-9][0-9]*)$/.test(tok) && Number.isSafeInteger(Number(tok));

function describeType(v) {
  if (v === null) return 'null';
  if (isArr(v)) return 'array';
  return typeof v;
}

/** Resolve a pointer against `doc`. Throws PointerError (with position) if it cannot be resolved. */
function evaluatePointer(doc, ptr) {
  const { tokens, offsets } = parsePointerDetailed(ptr);
  let cur = doc;
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const at = offsets[i];
    if (isArr(cur)) {
      if (tok === '-') throw new PointerError('"-" refers to the element after the last array item, which does not exist', at);
      if (!isArrayIndexToken(tok)) throw new PointerError('Invalid array index "' + tok + '" (digits only, no leading zeros)', at);
      const idx = Number(tok);
      if (idx >= cur.length) throw new PointerError('Array index ' + idx + ' is out of range (length ' + cur.length + ')', at);
      cur = cur[idx];
    } else if (isObj(cur)) {
      if (!hasOwn(cur, tok)) throw new PointerError('Member "' + tok + '" does not exist', at);
      cur = cur[tok];
    } else {
      throw new PointerError('Cannot descend into a ' + describeType(cur) + ' value', at);
    }
  }
  return { value: cur, tokens, pointer: formatPointer(tokens) };
}

/* ---------- Normalized paths ---------- */

function quoteName(name) {
  let out = '';
  for (const ch of name) {
    const c = ch.codePointAt(0);
    if (ch === "'") out += "\\'";
    else if (ch === '\\') out += '\\\\';
    else if (c === 8) out += '\\b';
    else if (c === 12) out += '\\f';
    else if (c === 10) out += '\\n';
    else if (c === 13) out += '\\r';
    else if (c === 9) out += '\\t';
    else if (c < 0x20) out += '\\u' + c.toString(16).padStart(4, '0');
    else out += ch;
  }
  return "'" + out + "'";
}

function normalizedPath(path) {
  let out = '$';
  for (const k of path) out += typeof k === 'number' ? '[' + k + ']' : '[' + quoteName(k) + ']';
  return out;
}

/* ---------- JSONPath parser ---------- */

const isDigitCh = c => c >= '0' && c <= '9';
const isBlank = c => c === ' ' || c === '\t' || c === '\n' || c === '\r';
const isNameStart = c => c !== undefined && ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c === '_' || c.charCodeAt(0) >= 0x80);
const isNameChar = c => isNameStart(c) || (c !== undefined && isDigitCh(c));
const MAX_SAFE = Number.MAX_SAFE_INTEGER;

class Parser {
  constructor(src) {
    this.src = src;
    this.pos = 0;
    this.depth = 0;
  }

  err(msg, at) { return new JsonPathError(msg, at === undefined ? this.pos : at); }
  peek() { return this.src[this.pos]; }
  skipWs() { while (this.pos < this.src.length && isBlank(this.src[this.pos])) this.pos++; }

  parseQuery() {
    const src = this.src;
    if (src.length === 0) throw this.err('Query is empty', 0);
    if (isBlank(src[0])) throw this.err('Leading whitespace is not allowed', 0);
    if (src[0] !== '$') throw this.err('A JSONPath query must start with "$"', 0);
    this.pos = 1;
    const segments = this.parseSegments();
    if (this.pos < src.length) {
      let j = this.pos;
      while (j < src.length && isBlank(src[j])) j++;
      if (j >= src.length) throw this.err('Trailing whitespace is not allowed', this.pos);
      throw this.err('Unexpected character "' + src[this.pos] + '"', this.pos);
    }
    return { type: 'query', root: true, segments };
  }

  parseSegments() {
    const segments = [];
    for (;;) {
      const save = this.pos;
      this.skipWs();
      const c = this.peek();
      if (c === '.' || c === '[') segments.push(this.parseSegment());
      else { this.pos = save; break; }
    }
    return segments;
  }

  parseSegment() {
    const src = this.src;
    if (src.startsWith('..', this.pos)) {
      this.pos += 2;
      const c = this.peek();
      if (c === '[') return { type: 'descendant', selectors: this.parseBracket() };
      if (c === '*') { this.pos++; return { type: 'descendant', selectors: [{ type: 'wildcard' }] }; }
      if (isNameStart(c)) return { type: 'descendant', selectors: [this.parseShorthand()] };
      throw this.err('Expected a member name, "*" or "[" after ".."');
    }
    if (this.peek() === '.') {
      this.pos++;
      const c = this.peek();
      if (c === '*') { this.pos++; return { type: 'child', selectors: [{ type: 'wildcard' }] }; }
      if (isNameStart(c)) return { type: 'child', selectors: [this.parseShorthand()] };
      throw this.err('Expected a member name or "*" after "."');
    }
    return { type: 'child', selectors: this.parseBracket() };
  }

  parseShorthand() {
    const start = this.pos;
    while (isNameChar(this.src[this.pos])) this.pos++;
    return { type: 'name', name: this.src.slice(start, this.pos) };
  }

  parseBracket() {
    this.pos++; // [
    const selectors = [];
    for (;;) {
      this.skipWs();
      selectors.push(this.parseSelector());
      this.skipWs();
      const c = this.peek();
      if (c === ',') { this.pos++; continue; }
      if (c === ']') { this.pos++; break; }
      if (c === undefined) throw this.err('Unterminated "[": expected "," or "]"');
      throw this.err('Expected "," or "]" but found "' + c + '"');
    }
    return selectors;
  }

  parseSelector() {
    const c = this.peek();
    if (c === "'" || c === '"') return { type: 'name', name: this.readString() };
    if (c === '*') { this.pos++; return { type: 'wildcard' }; }
    if (c === '?') {
      this.pos++;
      this.skipWs();
      return { type: 'filter', expr: this.parseOr() };
    }
    if (c === undefined || c === ']') throw this.err('Expected a selector');
    if (c !== ':' && c !== '-' && !isDigitCh(c)) throw this.err('Unexpected character "' + c + '" in selector');
    const start = this.readIntOrNull();
    this.skipWs();
    if (this.peek() !== ':') {
      if (start === null) throw this.err('Expected a selector');
      return { type: 'index', index: start };
    }
    this.pos++;
    this.skipWs();
    const end = this.readIntOrNull();
    this.skipWs();
    let step = null;
    if (this.peek() === ':') {
      this.pos++;
      this.skipWs();
      step = this.readIntOrNull();
    }
    return { type: 'slice', start, end, step: step === null ? 1 : step };
  }

  readIntOrNull() {
    const c = this.peek();
    if (c !== '-' && !isDigitCh(c || '')) return null;
    const start = this.pos;
    if (c === '-') this.pos++;
    const ds = this.pos;
    while (isDigitCh(this.src[this.pos] || '')) this.pos++;
    const digits = this.src.slice(ds, this.pos);
    if (!digits) throw this.err('Expected digits after "-"', this.pos);
    if (digits.length > 1 && digits[0] === '0') throw this.err('Leading zeros are not allowed', ds);
    if (c === '-' && digits === '0') throw this.err('"-0" is not a valid integer', start);
    const n = Number(this.src.slice(start, this.pos));
    if (!Number.isSafeInteger(n) || Math.abs(n) > MAX_SAFE) throw this.err('Integer is out of range', start);
    return n;
  }

  readString() {
    const src = this.src;
    const q = src[this.pos];
    const start = this.pos;
    this.pos++;
    let out = '';
    for (;;) {
      if (this.pos >= src.length) throw this.err('Unterminated string', start);
      const ch = src[this.pos];
      if (ch === q) { this.pos++; return out; }
      if (ch.charCodeAt(0) < 0x20) throw this.err('Control characters must be escaped in strings');
      if (ch !== '\\') { out += ch; this.pos++; continue; }
      const at = this.pos;
      const e = src[this.pos + 1];
      this.pos += 2;
      if (e === 'b') out += '\b';
      else if (e === 'f') out += '\f';
      else if (e === 'n') out += '\n';
      else if (e === 'r') out += '\r';
      else if (e === 't') out += '\t';
      else if (e === '/' || e === '\\' || e === q) out += e;
      else if (e === 'u') out += this.readUnicode(at);
      else throw this.err('Invalid escape sequence', at);
    }
  }

  readHex4() {
    const h = this.src.slice(this.pos, this.pos + 4);
    if (!/^[0-9a-fA-F]{4}$/.test(h)) throw this.err('Expected four hex digits after \\u', this.pos);
    this.pos += 4;
    return parseInt(h, 16);
  }

  readUnicode(at) {
    const hi = this.readHex4();
    if (hi >= 0xdc00 && hi <= 0xdfff) throw this.err('Unpaired low surrogate', at);
    if (hi < 0xd800 || hi > 0xdbff) return String.fromCharCode(hi);
    if (this.src[this.pos] !== '\\' || this.src[this.pos + 1] !== 'u') throw this.err('Unpaired high surrogate', at);
    this.pos += 2;
    const lo = this.readHex4();
    if (lo < 0xdc00 || lo > 0xdfff) throw this.err('Invalid low surrogate', at);
    return String.fromCharCode(hi, lo);
  }

  /* ----- filter expressions ----- */

  enter() {
    if (++this.depth > MAX_DEPTH) throw this.err('Expression is nested too deeply');
  }

  leave() { this.depth--; }

  parseOr() {
    this.enter();
    let left = this.parseAnd();
    for (;;) {
      this.skipWs();
      if (this.src.startsWith('||', this.pos)) {
        this.pos += 2;
        left = { type: 'or', left, right: this.parseAnd() };
      } else break;
    }
    this.leave();
    return left;
  }

  parseAnd() {
    let left = this.parseBasic();
    for (;;) {
      this.skipWs();
      if (this.src.startsWith('&&', this.pos)) {
        this.pos += 2;
        left = { type: 'and', left, right: this.parseBasic() };
      } else break;
    }
    return left;
  }

  parseBasic() {
    this.skipWs();
    const c = this.peek();
    if (c === '!') {
      this.pos++;
      this.enter();
      const inner = this.parseBasic();
      this.leave();
      return { type: 'not', operand: inner };
    }
    if (c === '(') {
      this.pos++;
      const inner = this.parseOr();
      this.skipWs();
      if (this.peek() !== ')') throw this.err('Expected ")"');
      this.pos++;
      return inner;
    }
    const start = this.pos;
    const left = this.parseOperand();
    this.skipWs();
    const m = /^(==|!=|<=|>=|<|>)/.exec(this.src.slice(this.pos, this.pos + 2));
    if (m) {
      this.pos += m[1].length;
      this.skipWs();
      const rStart = this.pos;
      const right = this.parseOperand();
      this.requireComparable(left, start);
      this.requireComparable(right, rStart);
      return { type: 'cmp', op: m[1], left, right };
    }
    if (left.type === 'query') return { type: 'exists', query: left };
    if (left.type === 'func') throw this.err('The result of ' + left.name + '() must be compared with a value', start);
    throw this.err('A literal must be compared with something', start);
  }

  requireComparable(op, at) {
    if (op.type === 'query' && !isSingular(op)) {
      throw this.err('Only singular queries (names and indices) can be compared', at);
    }
  }

  parseOperand() {
    this.skipWs();
    const src = this.src;
    const c = this.peek();
    const start = this.pos;
    if (c === '@' || c === '$') {
      this.pos++;
      return { type: 'query', root: c === '$', segments: this.parseSegments() };
    }
    if (c === "'" || c === '"') return { type: 'literal', value: this.readString() };
    if (c === '-' || isDigitCh(c || '')) return { type: 'literal', value: this.readNumber() };
    if (isNameStart(c)) {
      while (isNameChar(src[this.pos])) this.pos++;
      const word = src.slice(start, this.pos);
      if (word === 'true') return { type: 'literal', value: true };
      if (word === 'false') return { type: 'literal', value: false };
      if (word === 'null') return { type: 'literal', value: null };
      if (src[this.pos] === '(') return this.parseFunction(word, start);
      throw this.err('Unknown identifier "' + word + '"', start);
    }
    if (c === undefined) throw this.err('Unexpected end of query in filter expression');
    throw this.err('Unexpected character "' + c + '" in filter expression');
  }

  readNumber() {
    const m = /-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?/y;
    m.lastIndex = this.pos;
    const r = m.exec(this.src);
    if (!r) throw this.err('Expected a number');
    const next = this.src[this.pos + r[0].length];
    if (isDigitCh(next || '')) throw this.err('Leading zeros are not allowed', this.pos);
    const v = Number(r[0]);
    if (!Number.isFinite(v)) throw this.err('Number is out of range');
    this.pos += r[0].length;
    return v;
  }

  parseFunction(name, start) {
    if (name !== 'length' && name !== 'count') throw this.err('Unknown function "' + name + '"', start);
    this.pos++; // (
    this.skipWs();
    const argStart = this.pos;
    const arg = this.parseOperand();
    this.skipWs();
    if (this.peek() !== ')') throw this.err('Expected ")" after the function argument');
    this.pos++;
    if (name === 'count' && arg.type !== 'query') throw this.err('count() needs a query argument', argStart);
    if (name === 'length') {
      if (arg.type === 'query' && !isSingular(arg)) throw this.err('length() needs a singular query', argStart);
    }
    return { type: 'func', name, arg };
  }
}

function isSingular(q) {
  return q.segments.every(s => s.type === 'child' && s.selectors.length === 1
    && (s.selectors[0].type === 'name' || s.selectors[0].type === 'index'));
}

/** Parse a JSONPath query into an AST. Throws JsonPathError with a character position. */
function parseJsonPath(src) {
  if (typeof src !== 'string') throw new JsonPathError('Query must be a string', 0);
  return new Parser(src).parseQuery();
}

/* ---------- JSONPath evaluator ---------- */

function childrenOf(node) {
  const v = node.value;
  const out = [];
  if (isArr(v)) {
    for (let i = 0; i < v.length; i++) out.push({ value: v[i], path: node.path.concat(i) });
  } else if (isObj(v)) {
    for (const k of Object.keys(v)) out.push({ value: v[k], path: node.path.concat(k) });
  }
  return out;
}

/** Pre-order: a node first, then each child subtree in order (iterative, so deep documents are safe). */
function descendantsOf(node) {
  const out = [];
  const stack = [node];
  while (stack.length) {
    const n = stack.pop();
    out.push(n);
    const kids = childrenOf(n);
    for (let i = kids.length - 1; i >= 0; i--) stack.push(kids[i]);
  }
  return out;
}

function sliceIndices(start, end, step, len) {
  if (step === 0) return [];
  const norm = i => (i >= 0 ? i : len + i);
  const s = norm(start === null ? (step > 0 ? 0 : len - 1) : start);
  const e = norm(end === null ? (step > 0 ? len : -len - 1) : end);
  const out = [];
  if (step > 0) {
    const lower = Math.min(Math.max(s, 0), len);
    const upper = Math.min(Math.max(e, 0), len);
    for (let i = lower; i < upper; i += step) out.push(i);
  } else {
    const upper = Math.min(Math.max(s, -1), len - 1);
    const lower = Math.min(Math.max(e, -1), len - 1);
    for (let i = upper; lower < i; i += step) out.push(i);
  }
  return out;
}

function deepEqual(a, b) {
  if (a === b) return true;
  if (isArr(a)) {
    if (!isArr(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!deepEqual(a[i], b[i])) return false;
    return true;
  }
  if (isObj(a)) {
    if (!isObj(b)) return false;
    const ka = Object.keys(a);
    if (ka.length !== Object.keys(b).length) return false;
    for (const k of ka) if (!hasOwn(b, k) || !deepEqual(a[k], b[k])) return false;
    return true;
  }
  return false;
}

function codePointLess(a, b) {
  const x = Array.from(a);
  const y = Array.from(b);
  const n = Math.min(x.length, y.length);
  for (let i = 0; i < n; i++) {
    const cx = x[i].codePointAt(0);
    const cy = y[i].codePointAt(0);
    if (cx !== cy) return cx < cy;
  }
  return x.length < y.length;
}

function valueEq(a, b) {
  if (a === NOTHING || b === NOTHING) return a === b;
  return deepEqual(a, b);
}

function valueLess(a, b) {
  if (typeof a === 'number' && typeof b === 'number') return a < b;
  if (typeof a === 'string' && typeof b === 'string') return codePointLess(a, b);
  return false;
}

function compare(op, a, b) {
  switch (op) {
    case '==': return valueEq(a, b);
    case '!=': return !valueEq(a, b);
    case '<': return valueLess(a, b);
    case '<=': return valueLess(a, b) || valueEq(a, b);
    case '>': return valueLess(b, a);
    default: return valueLess(b, a) || valueEq(a, b);
  }
}

class Evaluator {
  constructor(root, limit) {
    this.rootNode = { value: root, path: [] };
    this.limit = limit;
    this.count = 0;
  }

  push(out, node) {
    if (++this.count > this.limit) throw new JsonPathError('Result limit of ' + this.limit + ' nodes exceeded', null);
    out.push(node);
  }

  run(query) {
    return this.evalQuery(query, this.rootNode);
  }

  evalQuery(q, current) {
    let nodes = [q.root ? this.rootNode : current];
    for (const seg of q.segments) nodes = this.applySegment(nodes, seg);
    return nodes;
  }

  applySegment(nodes, seg) {
    const out = [];
    for (const node of nodes) {
      const inputs = seg.type === 'child' ? [node] : descendantsOf(node);
      for (const inp of inputs) for (const sel of seg.selectors) this.applySelector(inp, sel, out);
    }
    return out;
  }

  applySelector(node, sel, out) {
    const v = node.value;
    switch (sel.type) {
      case 'name':
        if (isObj(v) && hasOwn(v, sel.name)) this.push(out, { value: v[sel.name], path: node.path.concat(sel.name) });
        break;
      case 'wildcard':
        for (const c of childrenOf(node)) this.push(out, c);
        break;
      case 'index':
        if (isArr(v)) {
          const i = sel.index >= 0 ? sel.index : v.length + sel.index;
          if (i >= 0 && i < v.length) this.push(out, { value: v[i], path: node.path.concat(i) });
        }
        break;
      case 'slice':
        if (isArr(v)) {
          for (const i of sliceIndices(sel.start, sel.end, sel.step, v.length)) {
            this.push(out, { value: v[i], path: node.path.concat(i) });
          }
        }
        break;
      default:
        for (const c of childrenOf(node)) if (this.test(sel.expr, c)) this.push(out, c);
    }
  }

  operand(op, current) {
    if (op.type === 'literal') return op.value;
    if (op.type === 'query') {
      const nodes = this.evalQuery(op, current);
      return nodes.length ? nodes[0].value : NOTHING;
    }
    if (op.name === 'count') return this.evalQuery(op.arg, current).length;
    const v = this.operand(op.arg, current);
    if (typeof v === 'string') return Array.from(v).length;
    if (isArr(v)) return v.length;
    if (isObj(v)) return Object.keys(v).length;
    return NOTHING;
  }

  test(e, current) {
    switch (e.type) {
      case 'or': return this.test(e.left, current) || this.test(e.right, current);
      case 'and': return this.test(e.left, current) && this.test(e.right, current);
      case 'not': return !this.test(e.operand, current);
      case 'exists': return this.evalQuery(e.query, current).length > 0;
      default: return compare(e.op, this.operand(e.left, current), this.operand(e.right, current));
    }
  }
}

/**
 * Run a JSONPath query. Returns { query, nodes } where every node is
 * { value, path, normalizedPath, pointer } in document order.
 */
function queryJsonPath(doc, query, options) {
  const opts = options || {};
  const ast = typeof query === 'string' ? parseJsonPath(query) : query;
  const ev = new Evaluator(doc, opts.limit || DEFAULT_LIMIT);
  const nodes = ev.run(ast).map(n => ({
    value: n.value,
    path: n.path,
    normalizedPath: normalizedPath(n.path),
    pointer: formatPointer(n.path.map(String))
  }));
  return { query: ast, nodes };
}

/* ---------- Unified entry point for the UI ---------- */

/**
 * mode "jsonpath" or "pointer". Never throws for bad queries: returns
 * { ok, nodes, error } where error = { reason, position } or null.
 */
function runQuery(doc, text, mode, options) {
  try {
    if (mode === 'pointer') {
      const r = evaluatePointer(doc, text);
      // Rebuild a typed path (numbers for array steps) for the normalized form.
      const typed = [];
      let cur = doc;
      for (const t of r.tokens) {
        if (isArr(cur)) { typed.push(Number(t)); cur = cur[Number(t)]; } else { typed.push(t); cur = cur[t]; }
      }
      return { ok: true, error: null, nodes: [{ value: r.value, path: typed, normalizedPath: normalizedPath(typed), pointer: r.pointer }] };
    }
    return { ok: true, error: null, nodes: queryJsonPath(doc, text, options).nodes };
  } catch (e) {
    if (e instanceof PointerError || e instanceof JsonPathError) {
      return { ok: false, nodes: [], error: { reason: e.reason, position: e.position } };
    }
    if (e instanceof RangeError) return { ok: false, nodes: [], error: { reason: 'Document or query is too deeply nested', position: null } };
    throw e;
  }
}

/* ---------- Sample data ---------- */

const SAMPLE_DOC = {
  store: {
    book: [
      { category: 'reference', author: 'Nigel Rees', title: 'Sayings of the Century', price: 8.95 },
      { category: 'fiction', author: 'Evelyn Waugh', title: 'Sword of Honour', price: 12.99 },
      { category: 'fiction', author: 'Herman Melville', title: 'Moby Dick', isbn: '0-553-21311-3', price: 8.99 },
      { category: 'fiction', author: 'J. R. R. Tolkien', title: 'The Lord of the Rings', isbn: '0-395-19395-8', price: 22.99 }
    ],
    bicycle: { color: 'red', price: 399 }
  },
  'a/b': 1,
  'm~n': 2
};

const SAMPLES = [
  { label: 'All authors', mode: 'jsonpath', query: '$.store.book[*].author' },
  { label: 'Recursive authors', mode: 'jsonpath', query: '$..author' },
  { label: 'Third book', mode: 'jsonpath', query: '$..book[2]' },
  { label: 'Last book (slice)', mode: 'jsonpath', query: '$..book[-1:]' },
  { label: 'Cheap books (filter)', mode: 'jsonpath', query: '$..book[?(@.price<10)]' },
  { label: 'Every price', mode: 'jsonpath', query: '$.store..price' },
  { label: 'Union', mode: 'jsonpath', query: "$.store.book[0,2]['title','price']" },
  { label: 'Pointer: title', mode: 'pointer', query: '/store/book/0/title' },
  { label: 'Pointer: escaped key', mode: 'pointer', query: '/a~1b' }
];

/* ---------- UI ---------- */

const ROW_CAP = 1500;
const MATCH_CAP = 200;

function preview(v, max) {
  let s;
  if (typeof v === 'string') s = JSON.stringify(v);
  else if (isArr(v)) s = 'array, ' + v.length + (v.length === 1 ? ' item' : ' items');
  else if (isObj(v)) s = 'object, ' + Object.keys(v).length + (Object.keys(v).length === 1 ? ' member' : ' members');
  else s = String(v);
  return s.length > max ? s.slice(0, max - 3) + '...' : s;
}

function flattenDoc(doc) {
  const rows = [];
  const stack = [{ value: doc, tokens: [], key: '$', depth: 0 }];
  while (stack.length && rows.length <= ROW_CAP) {
    const n = stack.pop();
    rows.push(n);
    const v = n.value;
    if (isArr(v)) {
      for (let i = v.length - 1; i >= 0; i--) stack.push({ value: v[i], tokens: n.tokens.concat(String(i)), key: '[' + i + ']', depth: n.depth + 1 });
    } else if (isObj(v)) {
      const ks = Object.keys(v);
      for (let i = ks.length - 1; i >= 0; i--) stack.push({ value: v[ks[i]], tokens: n.tokens.concat(ks[i]), key: ks[i], depth: n.depth + 1 });
    }
  }
  return { rows: rows.slice(0, ROW_CAP), truncated: rows.length > ROW_CAP };
}

class JsonPathQueryLab {
  constructor(container) {
    if (typeof document === 'undefined') return;
    this._container = typeof container === 'string' ? document.getElementById(container) : container;
    if (!this._container) return;
    this._doc = SAMPLE_DOC;
    this._build();
    this._docEl.value = JSON.stringify(SAMPLE_DOC, null, 2);
    this._queryEl.value = SAMPLES[0].query;
    this.refresh();
  }

  _el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  _field(labelText, control, id) {
    const wrap = this._el('div', 'jql-field');
    const label = this._el('label', 'jql-label', labelText);
    control.id = id;
    label.htmlFor = id;
    wrap.append(label, control);
    return wrap;
  }

  _build() {
    const root = this._container;
    root.classList.add('jql-root');
    root.textContent = '';
    const id = n => (root.id || 'jql') + '-' + n;

    root.append(this._el('h2', 'jql-title', 'JSONPath and JSON Pointer Lab'));

    this._docEl = this._el('textarea', 'jql-input jql-mono');
    this._docEl.rows = 10;
    this._docEl.spellcheck = false;
    this._docEl.setAttribute('autocomplete', 'off');
    root.append(this._field('JSON document', this._docEl, id('doc')));
    this._docStatus = this._el('div', 'jql-docstatus');
    this._docStatus.setAttribute('role', 'status');
    this._docStatus.setAttribute('aria-live', 'polite');
    root.append(this._docStatus);

    const docActions = this._el('div', 'jql-actions');
    const fmt = this._el('button', 'jql-btn jql-btn-quiet', 'Format JSON');
    fmt.type = 'button';
    fmt.addEventListener('click', () => {
      try { this._docEl.value = JSON.stringify(JSON.parse(this._docEl.value), null, 2); } catch (e) { /* status already shows the error */ }
      this.refresh();
    });
    const reset = this._el('button', 'jql-btn jql-btn-quiet', 'Reset sample document');
    reset.type = 'button';
    reset.addEventListener('click', () => { this._docEl.value = JSON.stringify(SAMPLE_DOC, null, 2); this.refresh(); });
    docActions.append(fmt, reset);
    root.append(docActions);

    const modes = this._el('fieldset', 'jql-modes');
    modes.append(this._el('legend', 'jql-label', 'Query language'));
    this._modeEls = {};
    [['jsonpath', 'JSONPath (RFC 9535)'], ['pointer', 'JSON Pointer (RFC 6901)']].forEach(([val, text]) => {
      const row = this._el('div', 'jql-check-row');
      const r = this._el('input', 'jql-radio');
      r.type = 'radio';
      r.name = id('mode');
      r.value = val;
      r.id = id('mode-' + val);
      r.checked = val === 'jsonpath';
      const l = this._el('label', 'jql-label', text);
      l.htmlFor = r.id;
      r.addEventListener('change', () => this.refresh());
      this._modeEls[val] = r;
      row.append(r, l);
      modes.append(row);
    });
    root.append(modes);

    this._queryEl = this._el('input', 'jql-input jql-mono');
    this._queryEl.type = 'text';
    this._queryEl.spellcheck = false;
    this._queryEl.setAttribute('autocomplete', 'off');
    this._queryEl.setAttribute('aria-describedby', id('status'));
    root.append(this._field('Query', this._queryEl, id('query')));

    const sampleRow = this._el('div', 'jql-actions');
    sampleRow.setAttribute('role', 'group');
    sampleRow.setAttribute('aria-label', 'Sample queries');
    SAMPLES.forEach(s => {
      const b = this._el('button', 'jql-btn jql-btn-quiet', s.label);
      b.type = 'button';
      b.addEventListener('click', () => { this.setQuery(s.query, s.mode); });
      sampleRow.append(b);
    });
    root.append(sampleRow);

    this._statusEl = this._el('div', 'jql-status');
    this._statusEl.id = id('status');
    this._statusEl.setAttribute('role', 'status');
    this._statusEl.setAttribute('aria-live', 'polite');
    this._statusTitle = this._el('strong', 'jql-status-title');
    this._statusReason = this._el('span', 'jql-status-reason');
    this._statusEl.append(this._statusTitle, document.createTextNode(' '), this._statusReason);
    root.append(this._statusEl);

    const panes = this._el('div', 'jql-panes');
    const treeWrap = this._el('div', 'jql-pane');
    treeWrap.append(this._el('h3', 'jql-sub', 'Document tree'));
    this._treeEl = this._el('div', 'jql-tree');
    this._treeEl.tabIndex = 0;
    this._treeEl.setAttribute('role', 'region');
    this._treeEl.setAttribute('aria-label', 'Document tree with matched nodes highlighted');
    treeWrap.append(this._treeEl);
    const listWrap = this._el('div', 'jql-pane');
    listWrap.append(this._el('h3', 'jql-sub', 'Matches in document order'));
    this._listEl = this._el('ol', 'jql-matches');
    this._listEl.setAttribute('aria-label', 'Matches');
    listWrap.append(this._listEl);
    panes.append(treeWrap, listWrap);
    root.append(panes);

    this._docEl.addEventListener('input', () => this.refresh());
    this._queryEl.addEventListener('input', () => this.refresh());
  }

  get mode() { return this._modeEls.pointer.checked ? 'pointer' : 'jsonpath'; }

  setQuery(query, mode) {
    this._modeEls[mode || 'jsonpath'].checked = true;
    this._queryEl.value = query;
    this.refresh();
  }

  setDocument(text) {
    this._docEl.value = text;
    this.refresh();
  }

  _setStatus(kind, title, reason) {
    this._statusEl.className = 'jql-status jql-status-' + kind;
    this._statusTitle.textContent = title;
    this._statusReason.textContent = reason;
  }

  refresh() {
    let doc;
    let docOk = true;
    try {
      doc = JSON.parse(this._docEl.value);
      this._docStatus.className = 'jql-docstatus jql-docstatus-ok';
      this._docStatus.textContent = 'Document is valid JSON.';
    } catch (e) {
      docOk = false;
      this._docStatus.className = 'jql-docstatus jql-docstatus-bad';
      this._docStatus.textContent = 'Document is not valid JSON: ' + e.message;
    }
    if (!docOk) {
      this._setStatus('error', 'No document', 'Fix the JSON above to run a query.');
      this._treeEl.textContent = '';
      this._listEl.textContent = '';
      return { ok: false, nodes: [], error: { reason: 'Invalid JSON document', position: null } };
    }
    this._doc = doc;
    const text = this._queryEl.value;
    const mode = this.mode;
    const query = mode === 'jsonpath' ? text.trim() : text;
    let res;
    if (mode === 'jsonpath' && query === '') {
      res = { ok: true, nodes: [], error: null, idle: true };
    } else {
      res = runQuery(doc, query, mode);
    }
    if (res.idle) {
      this._setStatus('idle', 'No query', 'Type a JSONPath such as $..author.');
    } else if (!res.ok) {
      const p = res.error.position;
      this._setStatus('error', 'Invalid query', res.error.reason
        + (typeof p === 'number' ? ' (character ' + (p + 1) + (query.slice(p, p + 12) ? ' near "' + query.slice(p, p + 12) + '"' : ', end of query') + ').' : '.'));
    } else {
      const n = res.nodes.length;
      this._setStatus(n ? 'ok' : 'idle', n + (n === 1 ? ' match' : ' matches'),
        n ? 'Highlighted in the tree and listed with canonical paths below.' : 'The query is valid but selects nothing in this document.');
    }
    this._renderTree(doc, res.nodes);
    this._renderList(res.nodes);
    return res;
  }

  _renderTree(doc, nodes) {
    const hits = new Map();
    nodes.forEach(n => hits.set(n.pointer, n));
    const { rows, truncated } = flattenDoc(doc);
    const frag = document.createDocumentFragment();
    rows.forEach(r => {
      const hit = hits.get(formatPointer(r.tokens));
      const row = this._el('div', 'jql-row' + (hit ? ' jql-hit' : ''));
      row.style.paddingLeft = (r.depth * 14 + 6) + 'px';
      row.append(this._el('span', 'jql-key', r.key), this._el('span', 'jql-sep', ': '), this._el('span', 'jql-val', preview(r.value, 80)));
      if (hit) {
        row.append(this._el('span', 'jql-tag', 'match'), this._el('code', 'jql-path', hit.normalizedPath));
      }
      frag.append(row);
    });
    if (truncated) frag.append(this._el('div', 'jql-note', 'Tree truncated at ' + ROW_CAP + ' rows.'));
    this._treeEl.textContent = '';
    this._treeEl.append(frag);
  }

  _renderList(nodes) {
    this._listEl.textContent = '';
    nodes.slice(0, MATCH_CAP).forEach(n => {
      const li = this._el('li', 'jql-match');
      li.append(this._el('code', 'jql-path', n.normalizedPath), this._el('code', 'jql-pointer', n.pointer === '' ? '(whole document)' : n.pointer), this._el('span', 'jql-val', preview(n.value, 120)));
      this._listEl.append(li);
    });
    if (nodes.length > MATCH_CAP) this._listEl.append(this._el('li', 'jql-note', 'Showing the first ' + MATCH_CAP + ' of ' + nodes.length + ' matches.'));
  }
}

function mount(container) {
  return new JsonPathQueryLab(container);
}

const api = {
  PointerError, JsonPathError, parsePointer, formatPointer, escapeToken, unescapeToken, evaluatePointer,
  parseJsonPath, queryJsonPath, normalizedPath, sliceIndices, runQuery, SAMPLE_DOC, SAMPLES,
  JsonPathQueryLab, mount
};

if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') window.JsonPathQueryLab = api;
