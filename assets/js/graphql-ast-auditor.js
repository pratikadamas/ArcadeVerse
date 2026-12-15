(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeGraphqlAstAuditor = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function tokenize(source) {
    var tokens = [];
    var len = source.length;
    var pos = 0;
    var line = 1;
    var lineStart = 0;

    function col() {
      return pos - lineStart + 1;
    }

    while (pos < len) {
      var ch = source[pos];
      if (ch === ' ' || ch === '\t' || ch === ',' || ch === '\r') {
        pos++;
        continue;
      }
      if (ch === '\n') {
        pos++;
        line++;
        lineStart = pos;
        continue;
      }
      if (ch === '#') {
        while (pos < len && source[pos] !== '\n') pos++;
        continue;
      }

      var start = pos;
      var startCol = col();

      if (source.slice(pos, pos + 3) === '...') {
        pos += 3;
        tokens.push({ kind: '...', value: '...', start: start, end: pos, line: line, column: startCol });
        continue;
      }

      if ('!$():=@[]{}|'.indexOf(ch) !== -1) {
        pos++;
        tokens.push({ kind: ch, value: ch, start: start, end: pos, line: line, column: startCol });
        continue;
      }

      if (ch === '"') {
        if (source.slice(pos, pos + 3) === '"""') {
          pos += 3;
          var bVal = '';
          while (pos < len && source.slice(pos, pos + 3) !== '"""') {
            if (source[pos] === '\n') {
              line++;
              lineStart = pos + 1;
            }
            bVal += source[pos++];
          }
          if (source.slice(pos, pos + 3) !== '"""') {
            throw new SyntaxError('Unterminated block string at line ' + line);
          }
          pos += 3;
          tokens.push({ kind: 'StringValue', value: bVal, start: start, end: pos, line: line, column: startCol });
          continue;
        }
        pos++;
        var sVal = '';
        while (pos < len && source[pos] !== '"') {
          if (source[pos] === '\\' && pos + 1 < len) {
            sVal += source[pos + 1];
            pos += 2;
          } else {
            sVal += source[pos++];
          }
        }
        if (source[pos] !== '"') {
          throw new SyntaxError('Unterminated string at line ' + line);
        }
        pos++;
        tokens.push({ kind: 'StringValue', value: sVal, start: start, end: pos, line: line, column: startCol });
        continue;
      }

      if (/[0-9-]/.test(ch)) {
        var numStr = '';
        if (ch === '-') numStr += source[pos++];
        while (pos < len && /[0-9]/.test(source[pos])) numStr += source[pos++];
        var isFloat = false;
        if (source[pos] === '.') {
          isFloat = true;
          numStr += source[pos++];
          while (pos < len && /[0-9]/.test(source[pos])) numStr += source[pos++];
        }
        tokens.push({
          kind: isFloat ? 'FloatValue' : 'IntValue',
          value: numStr,
          start: start,
          end: pos,
          line: line,
          column: startCol
        });
        continue;
      }

      if (/[_A-Za-z]/.test(ch)) {
        var name = '';
        while (pos < len && /[_A-Za-z0-9]/.test(source[pos])) name += source[pos++];
        tokens.push({ kind: 'Name', value: name, start: start, end: pos, line: line, column: startCol });
        continue;
      }

      throw new SyntaxError('Unexpected character "' + ch + '" at line ' + line + ', column ' + startCol);
    }

    tokens.push({ kind: '<EOF>', value: '', start: pos, end: pos, line: line, column: col() });
    return tokens;
  }

  function parse(source) {
    var tokens = tokenize(source);
    var idx = 0;

    function peek() {
      return tokens[idx];
    }

    function next() {
      return tokens[idx++];
    }

    function expect(kind) {
      var tok = peek();
      if (tok.kind !== kind) {
        throw new SyntaxError('Expected ' + kind + ', found ' + tok.kind + ' at line ' + tok.line);
      }
      return next();
    }

    function parseValue() {
      var tok = peek();
      if (tok.kind === '$') {
        var dollar = next();
        var n = expect('Name');
        return { kind: 'Variable', name: n.value, loc: { start: dollar.start, end: n.end, line: dollar.line, column: dollar.column } };
      }
      if (tok.kind === 'IntValue' || tok.kind === 'FloatValue' || tok.kind === 'StringValue' || tok.kind === 'Name') {
        var t = next();
        return { kind: t.kind, value: t.value, loc: { start: t.start, end: t.end, line: t.line, column: t.column } };
      }
      if (tok.kind === '[') {
        var open = next();
        var vals = [];
        while (peek().kind !== ']') vals.push(parseValue());
        var close = expect(']');
        return { kind: 'ListValue', values: vals, loc: { start: open.start, end: close.end, line: open.line, column: open.column } };
      }
      if (tok.kind === '{') {
        var oOpen = next();
        var fields = [];
        while (peek().kind !== '}') {
          var fn = expect('Name');
          expect(':');
          var fv = parseValue();
          fields.push({ kind: 'ObjectField', name: fn.value, value: fv });
        }
        var oClose = expect('}');
        return { kind: 'ObjectValue', fields: fields, loc: { start: oOpen.start, end: oClose.end, line: oOpen.line, column: oOpen.column } };
      }
      throw new SyntaxError('Unexpected value token ' + tok.kind + ' at line ' + tok.line);
    }

    function parseArguments() {
      if (peek().kind !== '(') return [];
      next();
      var args = [];
      while (peek().kind !== ')') {
        var nameTok = expect('Name');
        expect(':');
        var val = parseValue();
        args.push({
          kind: 'Argument',
          name: nameTok.value,
          value: val,
          loc: { start: nameTok.start, end: val.loc.end, line: nameTok.line, column: nameTok.column }
        });
      }
      expect(')');
      return args;
    }

    function parseDirectives() {
      var dirs = [];
      while (peek().kind === '@') {
        var at = next();
        var name = expect('Name');
        var args = parseArguments();
        dirs.push({
          kind: 'Directive',
          name: name.value,
          arguments: args,
          loc: { start: at.start, end: tokens[idx - 1].end, line: at.line, column: at.column }
        });
      }
      return dirs;
    }

    function parseSelectionSet() {
      var open = expect('{');
      var selections = [];
      while (peek().kind !== '}' && peek().kind !== '<EOF>') {
        if (peek().kind === '...') {
          var spreadTok = next();
          if (peek().kind === 'Name' && peek().value !== 'on') {
            var fragName = next();
            var dirs = parseDirectives();
            selections.push({
              kind: 'FragmentSpread',
              name: fragName.value,
              directives: dirs,
              loc: { start: spreadTok.start, end: tokens[idx - 1].end, line: spreadTok.line, column: spreadTok.column }
            });
          } else {
            var typeCond = null;
            if (peek().kind === 'Name' && peek().value === 'on') {
              next();
              typeCond = expect('Name').value;
            }
            var iDirs = parseDirectives();
            var iSet = parseSelectionSet();
            selections.push({
              kind: 'InlineFragment',
              typeCondition: typeCond,
              directives: iDirs,
              selectionSet: iSet,
              loc: { start: spreadTok.start, end: iSet.loc.end, line: spreadTok.line, column: spreadTok.column }
            });
          }
        } else {
          var first = expect('Name');
          var alias = null;
          var fieldName = first;
          if (peek().kind === ':') {
            next();
            alias = first.value;
            fieldName = expect('Name');
          }
          var fArgs = parseArguments();
          var fDirs = parseDirectives();
          var subSet = peek().kind === '{' ? parseSelectionSet() : null;
          selections.push({
            kind: 'Field',
            alias: alias,
            name: fieldName.value,
            arguments: fArgs,
            directives: fDirs,
            selectionSet: subSet,
            loc: { start: first.start, end: tokens[idx - 1].end, line: first.line, column: first.column }
          });
        }
      }
      var close = expect('}');
      return {
        kind: 'SelectionSet',
        selections: selections,
        loc: { start: open.start, end: close.end, line: open.line, column: open.column }
      };
    }

    function parseTypeRef() {
      if (peek().kind === '[') {
        next();
        var inner = parseTypeRef();
        expect(']');
        if (peek().kind === '!') next();
        return inner;
      }
      var t = expect('Name');
      if (peek().kind === '!') next();
      return t.value;
    }

    function parseDefinition() {
      var tok = peek();
      if (tok.kind === '{') {
        var sSet = parseSelectionSet();
        return { kind: 'OperationDefinition', operation: 'query', name: null, variableDefinitions: [], directives: [], selectionSet: sSet, loc: sSet.loc };
      }
      if (tok.kind === 'Name' && tok.value === 'fragment') {
        var fTok = next();
        var fName = expect('Name');
        expect('Name'); // 'on'
        var typeName = expect('Name');
        var dirs = parseDirectives();
        var fSet = parseSelectionSet();
        return {
          kind: 'FragmentDefinition',
          name: fName.value,
          typeCondition: typeName.value,
          directives: dirs,
          selectionSet: fSet,
          loc: { start: fTok.start, end: fSet.loc.end, line: fTok.line, column: fTok.column }
        };
      }
      if (tok.kind === 'Name' && (tok.value === 'query' || tok.value === 'mutation' || tok.value === 'subscription')) {
        var opTok = next();
        var opName = peek().kind === 'Name' ? next().value : null;
        var varDefs = [];
        if (peek().kind === '(') {
          next();
          while (peek().kind !== ')') {
            expect('$');
            var vn = expect('Name');
            expect(':');
            var vt = parseTypeRef();
            varDefs.push({ kind: 'VariableDefinition', name: vn.value, type: vt });
          }
          expect(')');
        }
        var opDirs = parseDirectives();
        var opSet = parseSelectionSet();
        return {
          kind: 'OperationDefinition',
          operation: opTok.value,
          name: opName,
          variableDefinitions: varDefs,
          directives: opDirs,
          selectionSet: opSet,
          loc: { start: opTok.start, end: opSet.loc.end, line: opTok.line, column: opTok.column }
        };
      }
      throw new SyntaxError('Unexpected definition token ' + tok.kind + ' (' + tok.value + ') at line ' + tok.line);
    }

    var defs = [];
    while (peek().kind !== '<EOF>') {
      defs.push(parseDefinition());
    }
    return { kind: 'Document', definitions: defs };
  }

  function auditQuery(ast, opts) {
    var options = opts || {};
    var maxDepthLimit = options.maxDepthLimit || 5;
    var fragments = {};
    ast.definitions.forEach(function (d) {
      if (d.kind === 'FragmentDefinition') fragments[d.name] = d;
    });

    var cycles = [];
    var maxDepth = 0;
    var breadth = 0;
    var riskyNodes = [];

    function walkSet(selectionSet, depth, stack) {
      if (!selectionSet) return;
      if (depth > maxDepth) maxDepth = depth;
      breadth += selectionSet.selections.length;

      selectionSet.selections.forEach(function (sel) {
        if (sel.kind === 'Field') {
          if (depth > maxDepthLimit) {
            riskyNodes.push({ name: sel.name, depth: depth, loc: sel.loc });
          }
          if (sel.selectionSet) walkSet(sel.selectionSet, depth + 1, stack);
        } else if (sel.kind === 'InlineFragment') {
          walkSet(sel.selectionSet, depth, stack);
        } else if (sel.kind === 'FragmentSpread') {
          if (stack.indexOf(sel.name) !== -1) {
            cycles.push(stack.concat([sel.name]));
            return;
          }
          var frag = fragments[sel.name];
          if (frag) {
            walkSet(frag.selectionSet, depth, stack.concat([sel.name]));
          }
        }
      });
    }

    ast.definitions.forEach(function (d) {
      if (d.kind === 'OperationDefinition') {
        walkSet(d.selectionSet, 1, []);
      }
    });

    return {
      maxDepth: maxDepth,
      breadth: breadth,
      cycles: cycles,
      hasCycle: cycles.length > 0,
      riskyNodes: riskyNodes,
      exceedsLimit: maxDepth > maxDepthLimit
    };
  }

  var modalEl = null;

  function openModal() {
    if (typeof document === 'undefined') return;
    if (modalEl) {
      modalEl.classList.add('is-open');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.className = 'gql-modal is-open';
    modalEl.innerHTML =
      '<div class="gql-dialog" role="dialog" aria-modal="true" aria-label="GraphQL AST and Depth Auditor">' +
      '  <div class="gql-header">' +
      '    <h2>GraphQL Lexer, Typed AST &amp; Depth-Limit Auditor</h2>' +
      '    <button type="button" class="gql-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="gql-body">' +
      '    <textarea id="gql-input" rows="12">query GetPlayer($id: ID!) {\n  player(id: $id) {\n    name\n    inventory {\n      items {\n        title\n      }\n    }\n  }\n}</textarea>' +
      '    <div class="gql-output">' +
      '      <div id="gql-badge" class="gql-badge"></div>' +
      '      <pre id="gql-ast"></pre>' +
      '    </div>' +
      '  </div>' +
      '</div>';

    document.body.appendChild(modalEl);

    var inputEl = modalEl.querySelector('#gql-input');
    var badgeEl = modalEl.querySelector('#gql-badge');
    var astEl = modalEl.querySelector('#gql-ast');

    function update() {
      try {
        var ast = parse(inputEl.value);
        var report = auditQuery(ast, { maxDepthLimit: 3 });
        badgeEl.textContent =
          'Depth: ' + report.maxDepth +
          ' | Breadth: ' + report.breadth +
          (report.hasCycle ? ' | CYCLE DETECTED' : '') +
          (report.exceedsLimit ? ' | EXCEEDS LIMIT (3)' : ' | OK');
        badgeEl.className = 'gql-badge ' + (report.hasCycle || report.exceedsLimit ? 'is-warn' : 'is-ok');
        astEl.textContent = JSON.stringify(ast, null, 2);
      } catch (err) {
        badgeEl.textContent = 'Syntax Error: ' + err.message;
        badgeEl.className = 'gql-badge is-warn';
        astEl.textContent = '';
      }
    }

    inputEl.addEventListener('input', update);
    modalEl.querySelector('.gql-close').addEventListener('click', closeModal);
    update();
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    tokenize: tokenize,
    parse: parse,
    auditQuery: auditQuery,
    openModal: openModal,
    closeModal: closeModal
  };
});
