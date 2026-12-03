/**
 * regex-nfa-dfa-lab.js
 * Thompson's Construction (regex -> epsilon-NFA) and
 * Subset Construction (epsilon-NFA -> DFA) implementation.
 * Interactive Canvas state-graph visualization.
 * Supports: literals, '.', '*', '+', '?', '|', '()', character classes [a-z].
 * Pure Vanilla JS / Canvas 2D API — zero external dependencies, zero emojis.
 */

'use strict';

/* ═══════════════════════════════════════════════════════════════════════════
   SECTION 1 — REGEX PARSER (Recursive descent)
   Converts regex string to AST nodes.
═══════════════════════════════════════════════════════════════════════════ */

/**
 * AST node types:
 *   { type: 'Lit',   ch: string }
 *   { type: 'Dot'   }                        (matches any char except newline)
 *   { type: 'Class', chars: Set<string>, negate: boolean }
 *   { type: 'Cat',   left: Node, right: Node }
 *   { type: 'Alt',   left: Node, right: Node }
 *   { type: 'Star',  child: Node }
 *   { type: 'Plus',  child: Node }
 *   { type: 'Quest', child: Node }
 *   { type: 'Eps'   }                        (empty / epsilon)
 */

class RegexParser {
  /**
   * @param {string} pattern - Regex pattern string.
   */
  constructor(pattern) {
    if (typeof pattern !== 'string') throw new TypeError('RegexParser: pattern must be a string');
    this._src = pattern;
    this._pos = 0;
  }

  /** Parse and return root AST node. */
  parse() {
    if (this._src.length === 0) return { type: 'Eps' };
    const node = this._parseAlt();
    if (this._pos < this._src.length) {
      throw new SyntaxError(`RegexParser: unexpected char '${this._src[this._pos]}' at position ${this._pos}`);
    }
    return node;
  }

  _peek()    { return this._src[this._pos]; }
  _consume() { return this._src[this._pos++]; }
  _match(ch) { if (this._peek() === ch) { this._pos++; return true; } return false; }

  _parseAlt() {
    let left = this._parseCat();
    while (this._peek() === '|') {
      this._consume();
      const right = this._parseCat();
      left = { type: 'Alt', left, right };
    }
    return left;
  }

  _parseCat() {
    let left = this._parseQuant();
    while (this._pos < this._src.length && this._peek() !== ')' && this._peek() !== '|') {
      const right = this._parseQuant();
      left = { type: 'Cat', left, right };
    }
    return left;
  }

  _parseQuant() {
    let node = this._parseAtom();
    while (true) {
      if      (this._match('*')) node = { type: 'Star',  child: node };
      else if (this._match('+')) node = { type: 'Plus',  child: node };
      else if (this._match('?')) node = { type: 'Quest', child: node };
      else break;
    }
    return node;
  }

  _parseAtom() {
    const ch = this._peek();

    if (ch === '(') {
      this._consume();
      const inner = this._parseAlt();
      if (!this._match(')')) throw new SyntaxError('RegexParser: missing closing )');
      return inner;
    }

    if (ch === '[') {
      return this._parseClass();
    }

    if (ch === '.') { this._consume(); return { type: 'Dot' }; }
    if (ch === '\\') {
      this._consume();
      const esc = this._consume();
      return { type: 'Lit', ch: RegexParser._unescape(esc) };
    }
    if (ch === undefined || ch === ')' || ch === '|') {
      return { type: 'Eps' };
    }
    this._consume();
    return { type: 'Lit', ch };
  }

  _parseClass() {
    this._consume(); // '['
    const negate = this._match('^');
    const chars  = new Set();
    while (this._pos < this._src.length && this._peek() !== ']') {
      const a = this._consume();
      if (this._peek() === '-' && this._src[this._pos + 1] !== ']') {
        this._consume(); // '-'
        const b = this._consume();
        for (let c = a.charCodeAt(0); c <= b.charCodeAt(0); c++) {
          chars.add(String.fromCharCode(c));
        }
      } else {
        chars.add(a);
      }
    }
    if (!this._match(']')) throw new SyntaxError('RegexParser: missing closing ]');
    return { type: 'Class', chars, negate };
  }

  static _unescape(ch) {
    const map = { 'n': '\n', 't': '\t', 'r': '\r' };
    return map[ch] || ch;
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   SECTION 2 — NFA BUILDER  (Thompson's Construction)
   Builds an epsilon-NFA from an AST node.
   Each fragment is { start: stateId, accept: stateId }.
   States are stored in an array; transitions are adjacency lists.
═══════════════════════════════════════════════════════════════════════════ */

const EPSILON = '\u03B5'; // epsilon symbol for display

class NFABuilder {
  constructor() {
    this._states      = [];   // Array of { id, accepting }
    this._transitions = [];   // Array of { from, label (char|EPSILON), to }
    this._stateCount  = 0;
  }

  /** Create a new state and return its id. */
  _newState(accepting = false) {
    const id = this._stateCount++;
    this._states.push({ id, accepting });
    return id;
  }

  /** Add a transition from -> to with label. */
  _addTransition(from, label, to) {
    this._transitions.push({ from, label, to });
  }

  /**
   * Build NFA from AST.
   * @param {object} ast - AST root node from RegexParser.
   * @returns {{ start: number, accept: number, states: array, transitions: array }}
   */
  build(ast) {
    this._states      = [];
    this._transitions = [];
    this._stateCount  = 0;

    const frag = this._compile(ast);
    this._states[frag.accept].accepting = true;

    return {
      start:       frag.start,
      accept:      frag.accept,
      states:      this._states,
      transitions: this._transitions,
    };
  }

  _compile(node) {
    switch (node.type) {
      case 'Eps':  return this._compileEps();
      case 'Lit':  return this._compileLit(node.ch);
      case 'Dot':  return this._compileDot();
      case 'Class': return this._compileClass(node);
      case 'Cat':  return this._compileCat(node);
      case 'Alt':  return this._compileAlt(node);
      case 'Star': return this._compileStar(node);
      case 'Plus': return this._compilePlus(node);
      case 'Quest':return this._compileQuest(node);
      default:     throw new Error(`NFABuilder: unknown AST type '${node.type}'`);
    }
  }

  _compileEps() {
    const s = this._newState();
    const a = this._newState();
    this._addTransition(s, EPSILON, a);
    return { start: s, accept: a };
  }

  _compileLit(ch) {
    const s = this._newState();
    const a = this._newState();
    this._addTransition(s, ch, a);
    return { start: s, accept: a };
  }

  _compileDot() {
    const s = this._newState();
    const a = this._newState();
    this._addTransition(s, '.', a);    // '.' handled during matching
    return { start: s, accept: a };
  }

  _compileClass(node) {
    const s = this._newState();
    const a = this._newState();
    // Store class info on the transition using special label format
    this._addTransition(s, { type: 'Class', chars: node.chars, negate: node.negate }, a);
    return { start: s, accept: a };
  }

  _compileCat(node) {
    const left  = this._compile(node.left);
    const right = this._compile(node.right);
    this._addTransition(left.accept, EPSILON, right.start);
    return { start: left.start, accept: right.accept };
  }

  _compileAlt(node) {
    const s = this._newState();
    const a = this._newState();
    const left  = this._compile(node.left);
    const right = this._compile(node.right);
    this._addTransition(s,          EPSILON, left.start);
    this._addTransition(s,          EPSILON, right.start);
    this._addTransition(left.accept, EPSILON, a);
    this._addTransition(right.accept, EPSILON, a);
    return { start: s, accept: a };
  }

  _compileStar(node) {
    const s    = this._newState();
    const a    = this._newState();
    const inner = this._compile(node.child);
    this._addTransition(s,            EPSILON, inner.start);
    this._addTransition(s,            EPSILON, a);
    this._addTransition(inner.accept, EPSILON, inner.start);
    this._addTransition(inner.accept, EPSILON, a);
    return { start: s, accept: a };
  }

  _compilePlus(node) {
    // a+ = one mandatory occurrence followed by zero or more
    // Compile the child once; then add a loop epsilon back to start
    const s     = this._newState();
    const a     = this._newState();
    const inner = this._compile(node.child);
    // s -eps-> inner.start (mandatory first match)
    this._addTransition(s, EPSILON, inner.start);
    // inner.accept -eps-> inner.start (repeat)
    this._addTransition(inner.accept, EPSILON, inner.start);
    // inner.accept -eps-> a (exit)
    this._addTransition(inner.accept, EPSILON, a);
    return { start: s, accept: a };
  }

  _compileQuest(node) {
    const s    = this._newState();
    const a    = this._newState();
    const inner = this._compile(node.child);
    this._addTransition(s,            EPSILON, inner.start);
    this._addTransition(s,            EPSILON, a);
    this._addTransition(inner.accept, EPSILON, a);
    return { start: s, accept: a };
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   SECTION 3 — NFA SIMULATOR
   Run the NFA on input, using epsilon-closure and move.
═══════════════════════════════════════════════════════════════════════════ */

class NFASimulator {
  /**
   * @param {{ start: number, accept: number, states: array, transitions: array }} nfa
   */
  constructor(nfa) {
    this._nfa = nfa;
    // Build adjacency: stateId -> [{ label, to }]
    this._adj = {};
    for (const s of nfa.states) this._adj[s.id] = [];
    for (const t of nfa.transitions) {
      this._adj[t.from].push({ label: t.label, to: t.to });
    }
  }

  /**
   * Compute epsilon-closure of a set of states.
   * @param {Set<number>} stateSet
   * @returns {Set<number>}
   */
  epsilonClosure(stateSet) {
    const closure = new Set(stateSet);
    const stack   = [...stateSet];
    while (stack.length) {
      const s = stack.pop();
      for (const { label, to } of (this._adj[s] || [])) {
        if (label === EPSILON && !closure.has(to)) {
          closure.add(to);
          stack.push(to);
        }
      }
    }
    return closure;
  }

  /**
   * Compute move(states, ch): set of states reachable from states via ch.
   * @param {Set<number>} states
   * @param {string} ch
   * @returns {Set<number>}
   */
  move(states, ch) {
    const result = new Set();
    for (const s of states) {
      for (const { label, to } of (this._adj[s] || [])) {
        if (label === ch || label === '.' || NFASimulator._classMatches(label, ch)) {
          result.add(to);
        }
      }
    }
    return result;
  }

  static _classMatches(label, ch) {
    if (!label || typeof label !== 'object' || label.type !== 'Class') return false;
    const has = label.chars.has(ch);
    return label.negate ? !has : has;
  }

  /**
   * Test whether the NFA accepts `input` (full-string match).
   * @param {string} input
   * @returns {boolean}
   */
  accepts(input) {
    let current = this.epsilonClosure(new Set([this._nfa.start]));
    for (const ch of input) {
      current = this.epsilonClosure(this.move(current, ch));
    }
    const acceptSet = new Set(this._nfa.states.filter(s => s.accepting).map(s => s.id));
    for (const s of current) {
      if (acceptSet.has(s)) return true;
    }
    return false;
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   SECTION 4 — DFA CONVERTER  (Subset Construction)
   Converts epsilon-NFA to DFA.
═══════════════════════════════════════════════════════════════════════════ */

class DFAConverter {
  /**
   * @param {{ start: number, accept: number, states: array, transitions: array }} nfa
   * @param {string[]} alphabet - Characters to consider (auto-detected if omitted).
   */
  constructor(nfa, alphabet = null) {
    this._nfa  = nfa;
    this._sim  = new NFASimulator(nfa);
    this._alpha = alphabet || DFAConverter._detectAlphabet(nfa.transitions);
  }

  static _detectAlphabet(transitions) {
    const alpha = new Set();
    for (const t of transitions) {
      if (t.label !== EPSILON) {
        if (typeof t.label === 'string' && t.label !== '.') alpha.add(t.label);
        // For class/dot we skip — user must provide alphabet
      }
    }
    return [...alpha];
  }

  /**
   * Run subset construction.
   * @returns {{ states: Array<{id,nfaStates,accepting}>,
   *             transitions: Array<{from,label,to}>,
   *             start: number,
   *             accepts: Set<number> }}
   */
  convert() {
    const nfaAcceptSet = new Set(this._nfa.states.filter(s => s.accepting).map(s => s.id));
    const dfaStates    = [];   // { id, nfaStates: Set<number>, accepting: bool }
    const dfaTrans     = [];
    const setKey  = (s) => [...s].sort((a,b) => a-b).join(',');
    const setMap  = new Map();  // key -> dfaState id

    const startSet  = this._sim.epsilonClosure(new Set([this._nfa.start]));
    const startKey  = setKey(startSet);
    const startDFA  = { id: 0, nfaStates: startSet, accepting: this._anyAccepting(startSet, nfaAcceptSet) };
    dfaStates.push(startDFA);
    setMap.set(startKey, 0);

    const worklist = [startSet];
    while (worklist.length) {
      const current   = worklist.shift();
      const currentId = setMap.get(setKey(current));

      for (const ch of this._alpha) {
        const moved  = this._sim.move(current, ch);
        const closed = this._sim.epsilonClosure(moved);
        if (closed.size === 0) continue; // dead state (not added)

        const key = setKey(closed);
        if (!setMap.has(key)) {
          const newId  = dfaStates.length;
          const dfaSt  = { id: newId, nfaStates: closed, accepting: this._anyAccepting(closed, nfaAcceptSet) };
          dfaStates.push(dfaSt);
          setMap.set(key, newId);
          worklist.push(closed);
        }
        dfaTrans.push({ from: currentId, label: ch, to: setMap.get(key) });
      }
    }

    const accepts = new Set(dfaStates.filter(s => s.accepting).map(s => s.id));
    return { states: dfaStates, transitions: dfaTrans, start: 0, accepts };
  }

  _anyAccepting(nfaStateSet, acceptSet) {
    for (const s of nfaStateSet) if (acceptSet.has(s)) return true;
    return false;
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   SECTION 5 — CANVAS GRAPH VISUALIZER
═══════════════════════════════════════════════════════════════════════════ */

class RegexGraphCanvas {
  /**
   * @param {HTMLCanvasElement} canvas
   */
  constructor(canvas) {
    if (typeof document === 'undefined') return;
    this._canvas = canvas;
    this._ctx    = canvas.getContext('2d');
  }

  /**
   * Layout and draw an NFA or DFA graph.
   * @param {{ states: Array, transitions: Array, start: number }} graph
   * @param {'nfa'|'dfa'} mode
   */
  draw(graph, mode = 'nfa') {
    const ctx = this._ctx;
    const W   = this._canvas.width;
    const H   = this._canvas.height;

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, W, H);

    const { states, transitions, start } = graph;
    const n = states.length;
    if (n === 0) return;

    // Layout: circular
    const cx = W / 2, cy = H / 2;
    const r  = Math.min(W, H) * 0.38;
    const positions = {};
    states.forEach((s, i) => {
      const angle = (2 * Math.PI * i / n) - Math.PI / 2;
      positions[s.id] = { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
    });

    const radius = 24;

    // Draw transitions
    ctx.save();
    ctx.lineWidth = 1.5;
    for (const t of transitions) {
      const from = positions[t.from];
      const to   = positions[t.to];
      if (!from || !to) continue;

      const label = typeof t.label === 'object' ? '[cls]' : t.label;
      const isSelf = t.from === t.to;

      ctx.strokeStyle = mode === 'nfa' && t.label === EPSILON ? '#3a4a5a' : '#5080a0';
      ctx.fillStyle   = mode === 'nfa' && t.label === EPSILON ? '#3a4a5a' : '#5080a0';

      if (isSelf) {
        RegexGraphCanvas._drawSelfLoop(ctx, from.x, from.y, radius, label);
      } else {
        RegexGraphCanvas._drawArrow(ctx, from, to, radius, label);
      }
    }
    ctx.restore();

    // Draw states
    for (const s of states) {
      const { x, y } = positions[s.id];
      const isStart   = s.id === start;
      const isAccept  = s.accepting || (graph.accepts && graph.accepts.has(s.id));

      ctx.beginPath();
      ctx.arc(x, y, radius, 0, 2 * Math.PI);
      ctx.fillStyle = isAccept ? 'rgba(0,200,100,0.15)' : 'rgba(30,60,100,0.5)';
      ctx.fill();
      ctx.strokeStyle = isStart ? '#ffb347' : (isAccept ? '#00c864' : '#405060');
      ctx.lineWidth   = isStart ? 2.5 : 1.5;
      ctx.stroke();

      if (isAccept) {
        ctx.beginPath();
        ctx.arc(x, y, radius - 4, 0, 2 * Math.PI);
        ctx.strokeStyle = '#00c864';
        ctx.lineWidth   = 1;
        ctx.stroke();
      }

      ctx.fillStyle = '#c5d8e8';
      ctx.font      = '11px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`q${s.id}`, x, y);
    }
  }

  static _drawArrow(ctx, from, to, r, label) {
    // Offset endpoints by radius
    const dx   = to.x - from.x;
    const dy   = to.y - from.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ux   = dx / dist, uy = dy / dist;
    const sx   = from.x + ux * r;
    const sy   = from.y + uy * r;
    const ex   = to.x   - ux * r;
    const ey   = to.y   - uy * r;

    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    // Arrowhead
    const headLen = 9;
    const angle   = Math.atan2(ey - sy, ex - sx);
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - headLen * Math.cos(angle - 0.4), ey - headLen * Math.sin(angle - 0.4));
    ctx.lineTo(ex - headLen * Math.cos(angle + 0.4), ey - headLen * Math.sin(angle + 0.4));
    ctx.closePath();
    ctx.fill();

    // Label at midpoint
    const mx = (sx + ex) / 2;
    const my = (sy + ey) / 2;
    ctx.fillStyle = '#a0c0e0';
    ctx.font = '10px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, mx - uy * 12, my + ux * 12);
  }

  static _drawSelfLoop(ctx, x, y, r, label) {
    // Self-loop above the state
    const loopY = y - r - 20;
    ctx.beginPath();
    ctx.arc(x, loopY, 15, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = '#a0c0e0';
    ctx.font = '10px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, loopY - 20);
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   SECTION 6 — STUDIO  (UI Controller)
═══════════════════════════════════════════════════════════════════════════ */

class RegexNFADFALab {
  /**
   * @param {string} containerId - ID of host <div>.
   */
  constructor(containerId = 'regex-lab') {
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
    if (!this._container) return;

    this._pattern  = 'a*b+';
    this._testStr  = 'aaabb';
    this._mode     = 'nfa';  // 'nfa' | 'dfa'
    this._nfa      = null;
    this._dfa      = null;

    this._buildUI();
    this._compile();
  }

  _buildUI() {
    const c = this._container;
    c.innerHTML = '';
    c.className = 'regex-lab';

    // Pattern input row
    const inputRow  = this._el('div', 'regex-input-row');
    const patLabel  = this._el('label', '');
    patLabel.textContent = 'Pattern: ';
    const patInput  = this._el('input', 'regex-pattern-input');
    patInput.id = 'regex-pattern-input';
    patInput.type = 'text';
    patInput.value = this._pattern;
    patInput.placeholder = 'e.g. a*b+|c';
    patInput.addEventListener('input', (e) => { this._pattern = e.target.value; this._compile(); });
    patLabel.appendChild(patInput);

    const testLabel = this._el('label', '');
    testLabel.textContent = 'Test string: ';
    const testInput = this._el('input', 'regex-test-input');
    testInput.type = 'text'; testInput.value = this._testStr;
    testInput.addEventListener('input', (e) => { this._testStr = e.target.value; this._runTest(); });
    testLabel.appendChild(testInput);

    this._resultSpan = this._el('span', 'regex-result');
    inputRow.appendChild(patLabel);
    inputRow.appendChild(testLabel);
    inputRow.appendChild(this._resultSpan);
    c.appendChild(inputRow);

    // Mode toggle
    const modeBar = this._el('div', 'regex-mode-bar');
    ['nfa', 'dfa'].forEach(m => {
      const btn = this._el('button', 'regex-mode-btn' + (m === this._mode ? ' active' : ''));
      btn.textContent = m === 'nfa' ? 'NFA (Thompson)' : 'DFA (Subset)';
      btn.dataset.mode = m;
      btn.addEventListener('click', () => { this._mode = m; this._draw(); this._updateModeBtns(); });
      modeBar.appendChild(btn);
    });
    c.appendChild(modeBar);

    // Canvas
    this._canvas = this._el('canvas', 'regex-canvas');
    this._canvas.width  = 760;
    this._canvas.height = 440;
    c.appendChild(this._canvas);
    this._graphCanvas = new RegexGraphCanvas(this._canvas);

    // Error display
    this._errorDiv = this._el('div', 'regex-error');
    c.appendChild(this._errorDiv);
  }

  _el(tag, cls) {
    const el = document.createElement(tag);
    if (cls) el.className = cls.trim();
    return el;
  }

  _compile() {
    this._errorDiv && (this._errorDiv.textContent = '');
    try {
      const parser = new RegexParser(this._pattern);
      const ast    = parser.parse();
      const builder = new NFABuilder();
      this._nfa    = builder.build(ast);

      // Extract alphabet from NFA transitions
      const alpha = new Set();
      for (const t of this._nfa.transitions) {
        if (typeof t.label === 'string' && t.label !== EPSILON && t.label !== '.') {
          alpha.add(t.label);
        }
      }
      const converter = new DFAConverter(this._nfa, [...alpha]);
      this._dfa = converter.convert();

      this._draw();
      this._runTest();
    } catch (e) {
      if (this._errorDiv) this._errorDiv.textContent = 'Parse error: ' + e.message;
    }
  }

  _draw() {
    if (!this._nfa || !this._graphCanvas) return;
    if (this._mode === 'nfa') {
      this._graphCanvas.draw(this._nfa, 'nfa');
    } else if (this._dfa) {
      this._graphCanvas.draw(this._dfa, 'dfa');
    }
  }

  _runTest() {
    if (!this._nfa || !this._resultSpan) return;
    try {
      const sim      = new NFASimulator(this._nfa);
      const accepted = sim.accepts(this._testStr);
      this._resultSpan.textContent = accepted ? 'MATCH' : 'NO MATCH';
      this._resultSpan.className   = 'regex-result ' + (accepted ? 'match' : 'no-match');
    } catch (_) {
      this._resultSpan.textContent = '';
    }
  }

  _updateModeBtns() {
    this._container.querySelectorAll('.regex-mode-btn').forEach(btn => {
      btn.className = 'regex-mode-btn' + (btn.dataset.mode === this._mode ? ' active' : '');
    });
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   EXPORTS
═══════════════════════════════════════════════════════════════════════════ */

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    RegexParser,
    NFABuilder,
    NFASimulator,
    DFAConverter,
    RegexGraphCanvas,
    RegexNFADFALab,
    EPSILON,
  };
}

if (typeof window !== 'undefined') {
  window.RegexParser      = RegexParser;
  window.NFABuilder       = NFABuilder;
  window.NFASimulator     = NFASimulator;
  window.DFAConverter     = DFAConverter;
  window.RegexNFADFALab   = RegexNFADFALab;

  document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('regex-lab')) {
      new RegexNFADFALab('regex-lab');
    }
  });
}
