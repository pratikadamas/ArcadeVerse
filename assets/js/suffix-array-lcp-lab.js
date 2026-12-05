/**
 * Suffix Array + Kasai LCP Lab
 * Prefix-doubling suffix array construction with a step-by-step rank table,
 * Kasai's O(n) LCP array, and binary-search pattern matching.
 * ArcadeVerse - Pure Vanilla JavaScript, no external libraries.
 *
 * Layers (kept apart so the engine is testable under node):
 *   buildSuffixArray / kasaiLCP / findPattern - pure algorithms, no DOM
 *   RankTableRenderer                          - 2D canvas drawing
 *   mount                                      - controls, keyboard, aria-live log
 */

(function (global) {
  'use strict';

  // ---------------------------------------------------------------- engine

  const MAX_LEN = 48;

  /**
   * Prefix doubling. Round r sorts every suffix by its first 2^r characters.
   * Each round records the order (partial suffix array) and the dense rank
   * (bucket id) of each suffix, ending when every bucket holds one suffix.
   * Returns { sa, rank, rounds } where rounds[r] = { k, order, rank, buckets }.
   */
  function buildSuffixArray(text) {
    const s = String(text);
    const n = s.length;
    if (n === 0) {
      return { sa: [], rank: [], rounds: [{ k: 1, order: [], rank: [], buckets: 0 }] };
    }
    const codes = [];
    for (let i = 0; i < n; i++) codes.push(s.charCodeAt(i));

    const order = Array.from({ length: n }, (_, i) => i);
    order.sort((a, b) => codes[a] - codes[b] || a - b);
    let rank = new Array(n);
    let buckets = 0;
    for (let i = 0; i < n; i++) {
      if (i > 0 && codes[order[i]] !== codes[order[i - 1]]) buckets++;
      rank[order[i]] = buckets;
    }
    buckets++;
    const rounds = [{ k: 1, order: order.slice(), rank: rank.slice(), buckets: buckets }];

    for (let k = 1; buckets < n && k < n; k *= 2) {
      const key2 = (i) => (i + k < n ? rank[i + k] : -1);
      order.sort((a, b) => rank[a] - rank[b] || key2(a) - key2(b) || a - b);
      const next = new Array(n);
      let b = 0;
      next[order[0]] = 0;
      for (let i = 1; i < n; i++) {
        const p = order[i - 1];
        const q = order[i];
        if (rank[p] !== rank[q] || key2(p) !== key2(q)) b++;
        next[q] = b;
      }
      rank = next;
      buckets = b + 1;
      rounds.push({ k: k * 2, order: order.slice(), rank: rank.slice(), buckets: buckets });
    }
    return { sa: order.slice(), rank: rank, rounds: rounds };
  }

  /**
   * Kasai: lcp[i] is the longest common prefix of suffixes sa[i-1] and sa[i]
   * (lcp[0] = 0). The running length h drops by at most one per step, which is
   * what bounds the total character comparisons by 2n.
   * Returns { lcp, inverse, steps, comparisons } where steps[] records
   * { i, rank, prev, h } for each suffix in text order.
   */
  function kasaiLCP(text, sa) {
    const s = String(text);
    const n = s.length;
    const inverse = new Array(n);
    for (let i = 0; i < n; i++) inverse[sa[i]] = i;
    const lcp = new Array(n).fill(0);
    const steps = [];
    let h = 0;
    let comparisons = 0;
    for (let i = 0; i < n; i++) {
      const r = inverse[i];
      if (r > 0) {
        const j = sa[r - 1];
        while (i + h < n && j + h < n) {
          comparisons++;
          if (s[i + h] !== s[j + h]) break;
          h++;
        }
        lcp[r] = h;
        steps.push({ i: i, rank: r, prev: j, h: h });
        if (h > 0) h--;
      } else {
        steps.push({ i: i, rank: 0, prev: -1, h: 0 });
        h = 0;
      }
    }
    return { lcp: lcp, inverse: inverse, steps: steps, comparisons: comparisons };
  }

  /** Compare the first |p| characters of the suffix at pos with p: -1, 0 or 1. */
  function comparePrefix(s, pos, p) {
    for (let k = 0; k < p.length; k++) {
      if (pos + k >= s.length) return -1;
      const a = s.charCodeAt(pos + k);
      const b = p.charCodeAt(k);
      if (a !== b) return a < b ? -1 : 1;
    }
    return 0;
  }

  /**
   * Binary-search pattern matcher over the suffix array. Two searches find the
   * half-open range [lo, hi) of suffixes that start with the pattern.
   * Returns { lo, hi, count, positions, probes } (positions sorted ascending).
   */
  function findPattern(text, sa, pattern) {
    const s = String(text);
    const p = String(pattern);
    const probes = [];
    let lo = 0;
    let hi = sa.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const c = comparePrefix(s, sa[mid], p);
      probes.push({ index: mid, pos: sa[mid], cmp: c, phase: 'lower' });
      if (c < 0) lo = mid + 1;
      else hi = mid;
    }
    const first = lo;
    hi = sa.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const c = comparePrefix(s, sa[mid], p);
      probes.push({ index: mid, pos: sa[mid], cmp: c, phase: 'upper' });
      if (c <= 0) lo = mid + 1;
      else hi = mid;
    }
    const positions = sa.slice(first, lo).sort((a, b) => a - b);
    return { lo: first, hi: lo, count: lo - first, positions: positions, probes: probes };
  }

  /** Small deterministic PRNG so the random-string button is reproducible. */
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function randomText(rand, length, alphabet) {
    let out = '';
    for (let i = 0; i < length; i++) out += alphabet[Math.floor(rand() * alphabet.length)];
    return out;
  }

  // -------------------------------------------------------------- renderer

  const FALLBACK = {
    bg: '#0b1220', panel: '#111a2e', text: '#e2e8f0', muted: '#a8b3c7', edge: '#334155',
    match: '#34d399', probe: '#fbbf24', lcp: '#38bdf8'
  };

  /** Hue for a bucket id, spread with the golden angle so neighbours differ. */
  function bucketColor(id) {
    return 'hsl(' + ((id * 137.508) % 360).toFixed(1) + ', 55%, 30%)';
  }

  class RankTableRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.rowH = 24;
      this.headH = 30;
      this.dpr = 1;
      this.cssW = canvas.width;
      this.cssH = canvas.height;
      this.model = null;
    }

    heightFor(rows) {
      return this.headH + Math.max(1, rows) * this.rowH + 12;
    }

    resize(rows) {
      const h = this.heightFor(rows);
      this.canvas.style.height = h + 'px';
      const rect = this.canvas.getBoundingClientRect();
      const w = Math.max(240, Math.round(rect.width || this.canvas.width));
      this.dpr = Math.max(1, Math.min(2, global.devicePixelRatio || 1));
      this.canvas.width = Math.round(w * this.dpr);
      this.canvas.height = Math.round(h * this.dpr);
      this.cssW = w;
      this.cssH = h;
      this.draw();
    }

    setModel(model) {
      this.model = model;
      this.draw();
    }

    palette() {
      const out = Object.assign({}, FALLBACK);
      try {
        const cs = getComputedStyle(this.canvas);
        for (const k of Object.keys(FALLBACK)) {
          const v = cs.getPropertyValue('--sal-' + k).trim();
          if (v) out[k] = v;
        }
      } catch (e) { /* computed style unavailable */ }
      return out;
    }

    draw() {
      const ctx = this.ctx;
      const W = this.cssW;
      const H = this.cssH;
      const pal = this.palette();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, W, H);
      const m = this.model;
      if (!m) return;
      const n = m.order.length;
      ctx.font = '600 12px ui-monospace, Consolas, monospace';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = pal.muted;
      ctx.fillText(m.title, 10, this.headH / 2);
      if (n === 0) {
        ctx.fillText('Empty string: no suffixes.', 10, this.headH + this.rowH / 2);
        return;
      }
      const colRank = 10;
      const colIdx = 52;
      const colSuf = 100;
      const lcpW = m.lcp ? Math.min(120, W * 0.28) : 0;
      const charW = 7.4;
      const maxChars = Math.max(4, Math.floor((W - colSuf - lcpW - 14) / charW));
      for (let row = 0; row < n; row++) {
        const y = this.headH + row * this.rowH;
        const mid = y + this.rowH / 2;
        const pos = m.order[row];
        ctx.fillStyle = bucketColor(m.rank[pos]);
        ctx.fillRect(4, y + 1, W - 8, this.rowH - 2);
        if (m.match && row >= m.match.lo && row < m.match.hi) {
          ctx.lineWidth = 2;
          ctx.strokeStyle = pal.match;
          ctx.strokeRect(4, y + 1, W - 8, this.rowH - 2);
        }
        if (m.probe === row) {
          ctx.lineWidth = 2;
          ctx.strokeStyle = pal.probe;
          ctx.strokeRect(5, y + 2, W - 10, this.rowH - 4);
        }
        ctx.fillStyle = pal.text;
        ctx.fillText('b' + m.rank[pos], colRank, mid);
        ctx.fillText('[' + pos + ']', colIdx, mid);
        // The first k characters are the sort key for this round; the rest is dimmed.
        const full = m.text.slice(pos);
        const head = full.slice(0, Math.max(1, m.k));
        const clipped = head.length > maxChars ? head.slice(0, maxChars - 1) + '~' : head;
        ctx.fillText(clipped, colSuf, mid);
        const room = maxChars - head.length;
        if (clipped === head && full.length > head.length && room > 0) {
          const rest = full.slice(head.length);
          ctx.fillStyle = pal.muted;
          ctx.fillText(rest.length > room ? rest.slice(0, room - 1) + '~' : rest, colSuf + head.length * charW, mid);
        }
        if (m.lcp) {
          const v = m.lcp[row];
          const bw = (lcpW - 36) * (v / Math.max(1, m.lcpMax));
          ctx.fillStyle = pal.lcp;
          ctx.fillRect(W - lcpW - 4, y + 5, Math.max(v > 0 ? 2 : 0, bw), this.rowH - 10);
          ctx.fillStyle = pal.text;
          ctx.textAlign = 'right';
          ctx.fillText(String(v), W - 10, mid);
          ctx.textAlign = 'left';
        }
      }
    }
  }

  // ------------------------------------------------------------ lab (DOM)

  const DEFAULT_TEXT = 'banana';

  function el(tag, attrs, text) {
    const e = document.createElement(tag);
    if (attrs) for (const k of Object.keys(attrs)) e.setAttribute(k, attrs[k]);
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function mount(container, options) {
    const opts = options || {};
    const rand = mulberry32(opts.seed || 2402);

    const state = {
      text: opts.text !== undefined ? String(opts.text) : DEFAULT_TEXT,
      sa: null,
      kasai: null,
      round: 0,
      showLcp: false,
      match: null,
      probe: -1,
      opCount: 0
    };

    container.classList.add('sal-lab');
    container.textContent = '';

    const title = el('h2', { class: 'sal-title' }, 'Suffix array and Kasai LCP');
    const intro = el('p', { class: 'sal-intro' },
      'Prefix doubling sorts suffixes by their first 1, 2, 4, 8 ... characters. Rows with the same colour and b-number share a rank ' +
      'bucket. Step through the rounds until every bucket holds a single suffix, then reveal the LCP array and search for a pattern.');

    const form = el('form', { class: 'sal-controls', 'aria-label': 'Suffix array controls' });
    const textWrap = el('label', { class: 'sal-field sal-wide', for: 'sal-text' });
    textWrap.appendChild(el('span', null, 'Text (up to ' + MAX_LEN + ' characters)'));
    const textIn = el('input', { id: 'sal-text', type: 'text', maxlength: String(MAX_LEN), value: state.text, autocomplete: 'off', spellcheck: 'false' });
    textWrap.appendChild(textIn);
    const patWrap = el('label', { class: 'sal-field sal-wide', for: 'sal-pattern' });
    patWrap.appendChild(el('span', null, 'Pattern'));
    const patIn = el('input', { id: 'sal-pattern', type: 'text', maxlength: String(MAX_LEN), value: 'ana', autocomplete: 'off', spellcheck: 'false' });
    patWrap.appendChild(patIn);
    const mkBtn = (txt, id) => el('button', { type: 'button', class: 'sal-btn', id: id }, txt);
    const bBuild = mkBtn('Build', 'sal-build');
    const bBack = mkBtn('Previous round', 'sal-back');
    const bNext = mkBtn('Next round', 'sal-next');
    const bFinal = mkBtn('Jump to final', 'sal-final');
    const bLcp = mkBtn('Show LCP (Kasai)', 'sal-lcp');
    const bSearch = mkBtn('Search pattern', 'sal-search');
    const bRandom = mkBtn('Random string', 'sal-random');
    [textWrap, bBuild, bRandom, bBack, bNext, bFinal, bLcp, patWrap, bSearch].forEach((c) => form.appendChild(c));

    const help = el('p', { class: 'sal-help', id: 'sal-help' },
      'Canvas keys: Right or N next round, Left or P previous round, End or F final round, L toggles the LCP column, ' +
      'S runs the pattern search, R random string, Home returns to round 0.');

    const status = el('p', { class: 'sal-status', role: 'status' });
    const canvas = el('canvas', {
      class: 'sal-canvas', tabindex: '0', role: 'application', width: '720', height: '260',
      'aria-label': 'Rank table of sorted suffixes, one row per suffix, coloured by rank bucket',
      'aria-describedby': 'sal-help'
    });
    const stats = el('div', { class: 'sal-stats' });
    const logTitle = el('h3', { class: 'sal-log-title' }, 'Step log');
    const log = el('ol', { class: 'sal-log', 'aria-live': 'polite', 'aria-label': 'Step log', role: 'log' });
    [title, intro, form, help, status, canvas, stats, logTitle, log].forEach((c) => container.appendChild(c));

    const renderer = new RankTableRenderer(canvas);

    function say(msg) {
      log.appendChild(el('li', null, '#' + (++state.opCount) + ' ' + msg));
      while (log.children.length > 60) log.removeChild(log.firstChild);
      log.scrollTop = log.scrollHeight;
    }

    function lastRound() {
      return state.sa.rounds.length - 1;
    }

    function refresh() {
      const r = state.sa.rounds[state.round];
      const final = state.round === lastRound();
      const lcpOn = state.showLcp && final && state.text.length > 0;
      renderer.setModel({
        text: state.text,
        order: r.order,
        rank: r.rank,
        k: r.k,
        title: 'Round ' + state.round + ': first ' + r.k + ' char' + (r.k === 1 ? '' : 's') +
          ', ' + r.buckets + ' bucket' + (r.buckets === 1 ? '' : 's') + (final ? ' (final)' : ''),
        lcp: lcpOn ? state.kasai.lcp : null,
        lcpMax: lcpOn ? Math.max.apply(null, state.kasai.lcp) : 0,
        match: final ? state.match : null,
        probe: final ? state.probe : -1
      });
      status.textContent = 'Round ' + state.round + ' of ' + lastRound() + ': prefix length ' + r.k + ', ' +
        r.buckets + ' of ' + state.text.length + ' buckets distinct' + (final ? '. Suffix array is final.' : '.');
      stats.textContent = '';
      [
        'text: "' + state.text + '" (length ' + state.text.length + ')',
        'doubling rounds: ' + state.sa.rounds.length + ' (bound ceil(log2 n) + 1)',
        'suffix array: [' + state.sa.sa.join(', ') + ']',
        'LCP array: ' + (state.showLcp ? '[' + state.kasai.lcp.join(', ') + ']' : 'hidden until shown'),
        'Kasai comparisons: ' + (state.showLcp ? state.kasai.comparisons + ' (at most 2n = ' + 2 * state.text.length + ')' : 'not shown yet')
      ].forEach((l) => stats.appendChild(el('div', { class: 'sal-stat' }, l)));
    }

    function rebuild(text) {
      state.text = text.slice(0, MAX_LEN);
      textIn.value = state.text;
      state.sa = buildSuffixArray(state.text);
      state.kasai = kasaiLCP(state.text, state.sa.sa);
      state.round = 0;
      state.showLcp = false;
      state.match = null;
      state.probe = -1;
      renderer.resize(state.text.length);
      refresh();
      say('built "' + state.text + '": ' + state.sa.rounds.length + ' round(s), round 0 has ' +
        state.sa.rounds[0].buckets + ' bucket(s).');
    }

    function goto(round) {
      const next = Math.max(0, Math.min(lastRound(), round));
      if (next === state.round) {
        say(next === 0 ? 'already at round 0.' : 'already at the final round.');
        return;
      }
      state.round = next;
      state.match = null;
      state.probe = -1;
      const r = state.sa.rounds[next];
      refresh();
      say('round ' + next + ': first ' + r.k + ' char(s) sorted, ' + r.buckets + ' bucket(s).' +
        (next === lastRound() ? ' Every suffix now has its own rank: suffix array [' + state.sa.sa.join(', ') + '].' : ''));
    }

    function toggleLcp() {
      if (state.round !== lastRound()) {
        state.round = lastRound();
        say('jumped to the final round so Kasai can run.');
      }
      state.showLcp = !state.showLcp;
      refresh();
      say(state.showLcp
        ? 'Kasai LCP [' + state.kasai.lcp.join(', ') + '] using ' + state.kasai.comparisons + ' character comparisons.'
        : 'LCP column hidden.');
    }

    function search() {
      state.round = lastRound();
      const p = patIn.value;
      const res = findPattern(state.text, state.sa.sa, p);
      state.match = res.count ? res : null;
      state.probe = res.probes.length ? res.probes[res.probes.length - 1].index : -1;
      refresh();
      say('search "' + p + '": ' + res.count + ' match(es)' +
        (res.count ? ' at position(s) ' + res.positions.join(', ') + ' (rows ' + res.lo + ' to ' + (res.hi - 1) + ')' : '') +
        ' after ' + res.probes.length + ' binary-search probe(s).');
    }

    const randomize = () => rebuild(randomText(rand, 8 + Math.floor(rand() * 10), 'abc'));

    bBuild.addEventListener('click', () => rebuild(textIn.value));
    bBack.addEventListener('click', () => goto(state.round - 1));
    bNext.addEventListener('click', () => goto(state.round + 1));
    bFinal.addEventListener('click', () => goto(lastRound()));
    bLcp.addEventListener('click', toggleLcp);
    bSearch.addEventListener('click', search);
    bRandom.addEventListener('click', randomize);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      rebuild(textIn.value);
    });

    canvas.addEventListener('keydown', (e) => {
      const k = e.key;
      if (k === 'ArrowRight' || k === 'n' || k === 'N') goto(state.round + 1);
      else if (k === 'ArrowLeft' || k === 'p' || k === 'P') goto(state.round - 1);
      else if (k === 'Home') goto(0);
      else if (k === 'End' || k === 'f' || k === 'F') goto(lastRound());
      else if (k === 'l' || k === 'L') toggleLcp();
      else if (k === 's' || k === 'S') search();
      else if (k === 'r' || k === 'R') randomize();
      else return;
      e.preventDefault();
    });

    let resizeTimer = 0;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => renderer.resize(state.text.length), 60);
    };
    global.addEventListener('resize', onResize);

    rebuild(state.text);
    say('ready. Press Next round to watch the rank buckets split.');

    return {
      state: state,
      renderer: renderer,
      rebuild: rebuild,
      goto: goto,
      toggleLcp: toggleLcp,
      search: search,
      destroy: function () {
        global.removeEventListener('resize', onResize);
        clearTimeout(resizeTimer);
      }
    };
  }

  const API = {
    MAX_LEN, buildSuffixArray, kasaiLCP, findPattern, comparePrefix, mulberry32, randomText,
    bucketColor, RankTableRenderer, mount
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof window !== 'undefined') {
    window.SuffixArrayLCPLab = API;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
