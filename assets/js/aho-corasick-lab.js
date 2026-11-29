/**
 * Aho-Corasick Multi-Pattern Automaton Lab
 * Trie, BFS failure links, dictionary-suffix links and a one-character-at-a-time
 * stream matcher drawn as a canvas state graph.
 * Pure Vanilla JS, 2D Canvas, no dependencies.
 */
(function(root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AhoCorasickLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function() {
  'use strict';

  const MAX_PATTERNS = 24;
  const MAX_PATTERN_LENGTH = 24;

  class AhoCorasick {
    constructor(patterns) {
      this.states = [this.createState(0, null, '')];
      this.patterns = [];
      this.buildOrder = [];
      for (const pattern of patterns || []) this.addPattern(pattern);
      this.buildLinks();
    }

    createState(depth, parent, char) {
      return { depth, parent, char, next: new Map(), fail: 0, dictionary: null, output: null };
    }

    addPattern(pattern) {
      if (typeof pattern !== 'string' || !pattern || this.patterns.indexOf(pattern) !== -1) return;
      let current = 0;
      for (const char of pattern) {
        let child = this.states[current].next.get(char);
        if (child === undefined) {
          child = this.states.length;
          this.states.push(this.createState(this.states[current].depth + 1, current, char));
          this.states[current].next.set(char, child);
        }
        current = child;
      }
      this.states[current].output = this.patterns.length;
      this.patterns.push(pattern);
    }

    /** Breadth first, so every shallower failure link exists before it is needed. */
    buildLinks() {
      const queue = [0];
      for (let head = 0; head < queue.length; head += 1) {
        const id = queue[head];
        for (const [char, childId] of this.states[id].next) {
          const child = this.states[childId];
          child.fail = id === 0 ? 0 : this.step(this.states[id].fail, char).state;
          const target = this.states[child.fail];
          child.dictionary = target.output !== null ? child.fail : target.dictionary;
          queue.push(childId);
          this.buildOrder.push(childId);
        }
      }
    }

    /** Follows failure links until the character can be consumed. */
    step(from, char) {
      let state = from;
      const failed = [];
      while (state !== 0 && !this.states[state].next.has(char)) {
        failed.push(state);
        state = this.states[state].fail;
      }
      const next = this.states[state].next.get(char);
      return { state: next === undefined ? 0 : next, failed };
    }

    /** Every pattern ending at this state, longest first, via dictionary links. */
    emissions(stateId, endIndex) {
      const found = [];
      let id = this.states[stateId].output !== null ? stateId : this.states[stateId].dictionary;
      while (id !== null) {
        const pattern = this.patterns[this.states[id].output];
        const length = this.states[id].depth;
        found.push({ pattern, start: endIndex - length + 1, end: endIndex, state: id });
        id = this.states[id].dictionary;
      }
      return found;
    }

    /** Positions count code points, matching how the trie was built. */
    search(text) {
      const matches = [];
      let state = 0;
      let index = 0;
      for (const char of text) {
        state = this.step(state, char).state;
        matches.push(...this.emissions(state, index));
        index += 1;
      }
      return matches;
    }

    prefix(stateId) {
      let text = '';
      for (let id = stateId; id !== 0; id = this.states[id].parent) {
        text = this.states[id].char + text;
      }
      return text;
    }
  }

  /** Reference implementation used to cross-check the automaton. */
  function naiveSearch(patterns, text) {
    const chars = Array.from(text);
    const unique = Array.from(new Set(patterns.filter(Boolean)));
    const matches = [];
    for (let end = 0; end < chars.length; end += 1) {
      for (const pattern of unique) {
        const parts = Array.from(pattern);
        const start = end - parts.length + 1;
        if (start >= 0 && parts.every((char, i) => chars[start + i] === char)) {
          matches.push({ pattern, start, end });
        }
      }
    }
    return matches;
  }

  class StreamMatcher {
    constructor(automaton, text) {
      this.automaton = automaton;
      this.chars = Array.from(text);
      this.reset();
    }

    reset() {
      this.index = 0;
      this.state = 0;
      this.matches = [];
      this.comparisons = 0;
    }

    get done() {
      return this.index >= this.chars.length;
    }

    advance() {
      if (this.done) return null;
      const char = this.chars[this.index];
      const from = this.state;
      const result = this.automaton.step(from, char);
      this.state = result.state;
      const emitted = this.automaton.emissions(this.state, this.index);
      this.matches.push(...emitted);
      this.comparisons += result.failed.length + 1;
      const event = { index: this.index, char, from, to: this.state, failed: result.failed, emitted };
      this.index += 1;
      return event;
    }
  }

  function parsePatterns(value) {
    const words = String(value).split(/[\s,]+/).filter(Boolean)
      .map((word) => Array.from(word).slice(0, MAX_PATTERN_LENGTH).join(''));
    return Array.from(new Set(words)).slice(0, MAX_PATTERNS);
  }

  /** Leaves get consecutive rows, parents sit midway between their children. */
  function layout(automaton) {
    const positions = [];
    let row = 0;
    let depth = 0;
    const place = (id) => {
      const state = automaton.states[id];
      const rows = Array.from(state.next.values()).map(place);
      const y = rows.length ? (rows[0] + rows[rows.length - 1]) / 2 : row++;
      positions[id] = { depth: state.depth, row: y };
      depth = Math.max(depth, state.depth);
      return y;
    };
    place(0);
    return { positions, rows: Math.max(1, row), depth };
  }

  function drawGraph(canvas, automaton, view) {
    const plan = layout(automaton);
    canvas.width = Math.max(900, (plan.depth + 1) * 80);
    canvas.height = Math.max(360, plan.rows * 52 + 40);
    const context = canvas.getContext('2d');
    context.clearRect(0, 0, canvas.width, canvas.height);
    const gapX = (canvas.width - 80) / Math.max(1, plan.depth);
    const gapY = (canvas.height - 60) / plan.rows;
    const point = (id) => ({
      x: 40 + plan.positions[id].depth * gapX,
      y: 30 + (plan.positions[id].row + 0.5) * gapY
    });
    context.font = '13px monospace';
    context.textAlign = 'center';
    context.textBaseline = 'middle';

    automaton.states.forEach((state, id) => {
      for (const [char, childId] of state.next) {
        const a = point(id);
        const b = point(childId);
        context.setLineDash([]);
        context.strokeStyle = '#94a3b8';
        context.lineWidth = 1.5;
        context.beginPath();
        context.moveTo(a.x, a.y);
        context.lineTo(b.x, b.y);
        context.stroke();
        context.fillStyle = '#f8fafc';
        context.fillText(char, (a.x + b.x) / 2, (a.y + b.y) / 2 - 9);
      }
    });

    context.strokeStyle = '#3b82f6';
    automaton.states.forEach((state, id) => {
      if (id === 0) return;
      // Links back to the root are implied, drawing them only adds clutter.
      if (state.fail === 0) return;
      const a = point(id);
      const b = point(state.fail);
      const active = view.failed.indexOf(id) !== -1;
      context.setLineDash([6, 4]);
      context.lineWidth = active ? 3.5 : 1.2;
      context.beginPath();
      context.moveTo(a.x, a.y);
      context.quadraticCurveTo((a.x + b.x) / 2, Math.max(a.y, b.y) + 34, b.x, b.y);
      context.stroke();
    });
    context.setLineDash([]);

    automaton.states.forEach((state, id) => {
      const p = point(id);
      const emitting = view.emitting.indexOf(id) !== -1;
      context.beginPath();
      context.arc(p.x, p.y, 14, 0, Math.PI * 2);
      context.fillStyle = emitting ? '#10b981' : (id === view.state ? '#f59e0b' : '#1e293b');
      context.fill();
      context.lineWidth = state.output !== null ? 3 : 1;
      context.strokeStyle = state.output !== null ? '#34d399' : '#64748b';
      context.stroke();
      context.fillStyle = '#f8fafc';
      context.fillText(String(id), p.x, p.y);
    });
  }

  function createStudio(container) {
    const host = typeof container === 'string' ? document.querySelector(container) : container;
    if (!host) throw new Error('AhoCorasickLab: container not found');
    host.innerHTML = [
      '<section class="acl-studio">',
      '<h2 class="acl-title">Aho-Corasick Automaton Lab</h2>',
      '<label class="acl-field">Patterns (space or comma separated)',
      '<input class="acl-patterns" type="text" value="he she his hers"></label>',
      '<label class="acl-field">Stream text',
      '<input class="acl-text" type="text" maxlength="300" value="ushers say his hershey"></label>',
      '<div class="acl-toolbar">',
      '<button type="button" data-act="build">Build automaton</button>',
      '<button type="button" data-act="step">Step</button>',
      '<button type="button" data-act="play">Play</button>',
      '<button type="button" data-act="finish">Run to end</button>',
      '</div>',
      '<div class="acl-stream" aria-label="Input stream"></div>',
      '<p class="acl-message" role="status"></p>',
      '<div class="acl-viewport"><canvas class="acl-canvas" role="img" aria-label="State graph"></canvas></div>',
      '<p class="acl-legend">Solid: goto edge. Dashed blue: failure link (links to state 0 hidden).',
      ' Green ring: pattern ends here.</p>',
      '<table class="acl-table"><thead><tr><th>Pattern</th><th>Start</th><th>End</th></tr></thead><tbody></tbody></table>',
      '</section>'
    ].join('');

    const pick = (selector) => host.querySelector(selector);
    let automaton;
    let matcher;
    let timer = null;
    let view = { state: 0, failed: [], emitting: [] };

    function stop() {
      if (timer !== null) clearInterval(timer);
      timer = null;
      pick('[data-act="play"]').textContent = 'Play';
    }

    function show(message) {
      drawGraph(pick('.acl-canvas'), automaton, view);
      const stream = pick('.acl-stream');
      stream.innerHTML = '';
      matcher.chars.forEach((char, i) => {
        const cell = document.createElement('span');
        cell.textContent = char === ' ' ? ' ' : char;
        if (matcher.matches.some((m) => i >= m.start && i <= m.end)) cell.classList.add('acl-hit');
        if (i === matcher.index - 1) cell.classList.add('acl-cursor');
        stream.appendChild(cell);
      });
      const body = pick('.acl-table tbody');
      body.innerHTML = '';
      for (const match of matcher.matches) {
        const row = body.insertRow();
        for (const value of [match.pattern, match.start, match.end]) {
          row.insertCell().textContent = value;
        }
      }
      pick('.acl-message').textContent = message;
    }

    function build() {
      stop();
      automaton = new AhoCorasick(parsePatterns(pick('.acl-patterns').value));
      matcher = new StreamMatcher(automaton, pick('.acl-text').value);
      view = { state: 0, failed: [], emitting: [] };
      show(automaton.patterns.length + ' patterns, ' + automaton.states.length + ' states.');
    }

    function advance() {
      const event = matcher.advance();
      if (!event) { stop(); return false; }
      view = { state: event.to, failed: event.failed, emitting: event.emitted.map((m) => m.state) };
      const parts = ['Read "' + event.char + '": state ' + event.from + ' to ' + event.to];
      if (event.failed.length) parts.push('failure links used from ' + event.failed.join(', '));
      if (event.emitted.length) parts.push('matched ' + event.emitted.map((m) => m.pattern).join(', '));
      show(parts.join('. ') + '.');
      return true;
    }

    const actions = {
      build,
      step: () => { stop(); advance(); },
      play: () => {
        if (timer !== null) { stop(); return; }
        if (matcher.done) build();
        pick('[data-act="play"]').textContent = 'Pause';
        timer = setInterval(advance, 600);
      },
      finish: () => {
        stop();
        while (!matcher.done) matcher.advance();
        view = { state: matcher.state, failed: [], emitting: [] };
        show(matcher.matches.length + ' matches in ' + matcher.chars.length + ' characters using ' +
          matcher.comparisons + ' state transitions.');
      }
    };

    const onClick = (event) => {
      const button = event.target.closest('[data-act]');
      if (button) actions[button.dataset.act]();
    };
    host.addEventListener('click', onClick);
    host.addEventListener('change', build);
    build();

    return {
      destroy() {
        stop();
        host.removeEventListener('click', onClick);
        host.removeEventListener('change', build);
        host.innerHTML = '';
      }
    };
  }

  return { AhoCorasick, StreamMatcher, naiveSearch, parsePatterns, layout, createStudio };
}));
