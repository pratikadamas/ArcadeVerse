(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeLambdaCalculusReducer = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function tokenize(src) {
    var tokens = [];
    var i = 0;
    while (i < src.length) {
      var ch = src[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (ch === '\\' || ch === '\u03bb') { tokens.push({ type: 'LAM' }); i++; continue; }
      if (ch === '.') { tokens.push({ type: 'DOT' }); i++; continue; }
      if (ch === '(') { tokens.push({ type: 'LP' }); i++; continue; }
      if (ch === ')') { tokens.push({ type: 'RP' }); i++; continue; }
      if (/[a-zA-Z_]/.test(ch)) {
        var id = '';
        while (i < src.length && /[a-zA-Z0-9_]/.test(src[i])) id += src[i++];
        tokens.push({ type: 'VAR', value: id });
        continue;
      }
      throw new SyntaxError('Unexpected character: ' + ch);
    }
    return tokens;
  }

  function parse(src) {
    var tokens = tokenize(src);
    var pos = 0;

    function peek() { return tokens[pos]; }
    function next() { return tokens[pos++]; }

    function parseAtom() {
      var t = peek();
      if (!t) return null;
      if (t.type === 'VAR') {
        next();
        return { kind: 'Var', name: t.value };
      }
      if (t.type === 'LP') {
        next();
        var inner = parseExpr();
        if (!peek() || peek().type !== 'RP') throw new SyntaxError('Expected )');
        next();
        return inner;
      }
      return null;
    }

    function parseExpr() {
      if (peek() && peek().type === 'LAM') {
        next();
        var param = next();
        if (!param || param.type !== 'VAR') throw new SyntaxError('Expected parameter name');
        if (!peek() || peek().type !== 'DOT') throw new SyntaxError('Expected .');
        next();
        var body = parseExpr();
        return { kind: 'Abs', param: param.value, body: body };
      }
      var left = parseAtom();
      if (!left) throw new SyntaxError('Unexpected end of expression');
      while (peek() && (peek().type === 'VAR' || peek().type === 'LP' || peek().type === 'LAM')) {
        var right = peek().type === 'LAM' ? parseExpr() : parseAtom();
        left = { kind: 'App', fn: left, arg: right };
      }
      return left;
    }

    var ast = parseExpr();
    if (pos < tokens.length) throw new SyntaxError('Unexpected trailing tokens');
    return ast;
  }

  function formatTerm(ast) {
    if (ast.kind === 'Var') return ast.name;
    if (ast.kind === 'Abs') return '(\\' + ast.param + '.' + formatTerm(ast.body) + ')';
    return '(' + formatTerm(ast.fn) + ' ' + formatTerm(ast.arg) + ')';
  }

  function toDeBruijn(ast, env) {
    var ctx = env || [];
    if (ast.kind === 'Var') {
      var idx = ctx.indexOf(ast.name);
      return idx === -1 ? ast.name : String(idx);
    }
    if (ast.kind === 'Abs') {
      return '(\\. ' + toDeBruijn(ast.body, [ast.param].concat(ctx)) + ')';
    }
    return '(' + toDeBruijn(ast.fn, ctx) + ' ' + toDeBruijn(ast.arg, ctx) + ')';
  }

  function freeVars(ast) {
    var set = new Set();
    function walk(node, bound) {
      if (node.kind === 'Var') {
        if (!bound.has(node.name)) set.add(node.name);
      } else if (node.kind === 'Abs') {
        var nextBound = new Set(bound);
        nextBound.add(node.param);
        walk(node.body, nextBound);
      } else {
        walk(node.fn, bound);
        walk(node.arg, bound);
      }
    }
    walk(ast, new Set());
    return set;
  }

  function freshName(base, avoid) {
    var n = 1;
    var cand = base + '_' + n;
    while (avoid.has(cand)) {
      n++;
      cand = base + '_' + n;
    }
    return cand;
  }

  function substitute(term, param, arg) {
    if (term.kind === 'Var') {
      return term.name === param ? arg : term;
    }
    if (term.kind === 'App') {
      return {
        kind: 'App',
        fn: substitute(term.fn, param, arg),
        arg: substitute(term.arg, param, arg)
      };
    }
    if (term.param === param) return term;
    var fvArg = freeVars(arg);
    if (!fvArg.has(term.param)) {
      return { kind: 'Abs', param: term.param, body: substitute(term.body, param, arg) };
    }
    var avoid = new Set(fvArg);
    freeVars(term.body).forEach(function (v) { avoid.add(v); });
    avoid.add(param);
    var renamed = freshName(term.param, avoid);
    var renamedBody = substitute(term.body, term.param, { kind: 'Var', name: renamed });
    return { kind: 'Abs', param: renamed, body: substitute(renamedBody, param, arg) };
  }

  function stepNormalOrder(term) {
    if (term.kind === 'Var') return { reduced: false, term: term };
    if (term.kind === 'Abs') {
      var b = stepNormalOrder(term.body);
      return { reduced: b.reduced, term: { kind: 'Abs', param: term.param, body: b.term } };
    }
    if (term.fn.kind === 'Abs') {
      return { reduced: true, term: substitute(term.fn.body, term.fn.param, term.arg) };
    }
    var fStep = stepNormalOrder(term.fn);
    if (fStep.reduced) {
      return { reduced: true, term: { kind: 'App', fn: fStep.term, arg: term.arg } };
    }
    var aStep = stepNormalOrder(term.arg);
    return { reduced: aStep.reduced, term: { kind: 'App', fn: term.fn, arg: aStep.term } };
  }

  function stepApplicativeOrder(term) {
    if (term.kind === 'Var') return { reduced: false, term: term };
    if (term.kind === 'Abs') {
      var b = stepApplicativeOrder(term.body);
      return { reduced: b.reduced, term: { kind: 'Abs', param: term.param, body: b.term } };
    }
    var fStep = stepApplicativeOrder(term.fn);
    if (fStep.reduced) {
      return { reduced: true, term: { kind: 'App', fn: fStep.term, arg: term.arg } };
    }
    var aStep = stepApplicativeOrder(term.arg);
    if (aStep.reduced) {
      return { reduced: true, term: { kind: 'App', fn: term.fn, arg: aStep.term } };
    }
    if (term.fn.kind === 'Abs') {
      return { reduced: true, term: substitute(term.fn.body, term.fn.param, term.arg) };
    }
    return { reduced: false, term: term };
  }

  function reduce(ast, opts) {
    var options = opts || {};
    var maxSteps = options.maxSteps || 100;
    var stepFn = options.strategy === 'applicative' ? stepApplicativeOrder : stepNormalOrder;
    var cur = ast;
    var steps = 0;

    while (steps < maxSteps) {
      var res = stepFn(cur);
      if (!res.reduced) {
        return { term: cur, steps: steps, halted: true, limitReached: false };
      }
      cur = res.term;
      steps++;
    }
    return { term: cur, steps: steps, halted: false, limitReached: true };
  }

  var modalEl = null;

  function openModal() {
    if (typeof document === 'undefined') return;
    if (modalEl) {
      modalEl.classList.add('is-open');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.className = 'lcr-modal is-open';
    modalEl.innerHTML =
      '<div class="lcr-dialog" role="dialog" aria-modal="true" aria-label="Lambda Calculus Reducer">' +
      '  <div class="lcr-header">' +
      '    <h2>Untyped Lambda Calculus &amp; De Bruijn Indexer</h2>' +
      '    <button type="button" class="lcr-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="lcr-controls">' +
      '    <input type="text" id="lcr-input" value="(\\x.\\y.x) y" aria-label="Lambda expression">' +
      '    <button type="button" id="lcr-run">Reduce</button>' +
      '  </div>' +
      '  <pre id="lcr-out"></pre>' +
      '</div>';

    document.body.appendChild(modalEl);

    var inputEl = modalEl.querySelector('#lcr-input');
    var outEl = modalEl.querySelector('#lcr-out');

    function run() {
      try {
        var ast = parse(inputEl.value);
        var norm = reduce(ast, { strategy: 'normal', maxSteps: 80 });
        outEl.textContent =
          'Parsed:    ' + formatTerm(ast) + '\n' +
          'De Bruijn: ' + toDeBruijn(ast) + '\n' +
          'Normal:    ' + formatTerm(norm.term) + ' (' + norm.steps + ' steps)';
      } catch (err) {
        outEl.textContent = 'Parse Error: ' + err.message;
      }
    }

    modalEl.querySelector('#lcr-run').addEventListener('click', run);
    modalEl.querySelector('.lcr-close').addEventListener('click', closeModal);
    run();
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    parse: parse,
    formatTerm: formatTerm,
    toDeBruijn: toDeBruijn,
    substitute: substitute,
    stepNormalOrder: stepNormalOrder,
    stepApplicativeOrder: stepApplicativeOrder,
    reduce: reduce,
    openModal: openModal,
    closeModal: closeModal
  };
});
