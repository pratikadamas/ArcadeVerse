(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Json5CommentsLexer = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function parseJson5(src) {
    let i = 0;
    const len = src.length;

    function skipWsAndComments() {
      while (i < len) {
        const ch = src[i];
        if (/\s/.test(ch)) { i++; continue; }
        if (ch === '/' && src[i + 1] === '/') {
          i += 2;
          while (i < len && src[i] !== '\n') i++;
          continue;
        }
        if (ch === '/' && src[i + 1] === '*') {
          i += 2;
          const end = src.indexOf('*/', i);
          if (end === -1) throw new SyntaxError('Unterminated block comment');
          i = end + 2;
          continue;
        }
        break;
      }
    }

    function parseString(quote) {
      i++;
      let out = '';
      while (i < len) {
        const ch = src[i++];
        if (ch === quote) return out;
        if (ch === '\\') {
          const esc = src[i++];
          if (esc === 'n') out += '\n';
          else if (esc === 't') out += '\t';
          else if (esc === 'r') out += '\r';
          else if (esc === '\n') continue;
          else out += esc;
        } else {
          out += ch;
        }
      }
      throw new SyntaxError('Unterminated string');
    }

    function parseValue() {
      skipWsAndComments();
      if (i >= len) throw new SyntaxError('Unexpected end of input');
      const ch = src[i];
      if (ch === '{') return parseObject();
      if (ch === '[') return parseArray();
      if (ch === '"' || ch === "'") return parseString(ch);
      if (src.startsWith('true', i)) { i += 4; return true; }
      if (src.startsWith('false', i)) { i += 5; return false; }
      if (src.startsWith('null', i)) { i += 4; return null; }
      if (src.startsWith('Infinity', i)) { i += 8; return Infinity; }
      if (src.startsWith('NaN', i)) { i += 3; return NaN; }
      const m = src.slice(i).match(/^[+-]?(0x[0-9a-fA-F]+|\d+(\.\d+)?([eE][+-]?\d+)?|\.\d+)/);
      if (m) {
        i += m[0].length;
        return Number(m[0]);
      }
      throw new SyntaxError(`Unexpected token at ${i}`);
    }

    function parseArray() {
      i++;
      const arr = [];
      while (true) {
        skipWsAndComments();
        if (src[i] === ']') { i++; return arr; }
        arr.push(parseValue());
        skipWsAndComments();
        if (src[i] === ',') { i++; continue; }
        if (src[i] === ']') { i++; return arr; }
        throw new SyntaxError('Expected , or ]');
      }
    }

    function parseObject() {
      i++;
      const obj = {};
      while (true) {
        skipWsAndComments();
        if (src[i] === '}') { i++; return obj; }
        let key;
        if (src[i] === '"' || src[i] === "'") {
          key = parseString(src[i]);
        } else {
          const m = src.slice(i).match(/^[A-Za-z_$][A-Za-z0-9_$]*/);
          if (!m) throw new SyntaxError('Expected object key');
          key = m[0];
          i += key.length;
        }
        skipWsAndComments();
        if (src[i] !== ':') throw new SyntaxError('Expected :');
        i++;
        obj[key] = parseValue();
        skipWsAndComments();
        if (src[i] === ',') { i++; continue; }
        if (src[i] === '}') { i++; return obj; }
        throw new SyntaxError('Expected , or }');
      }
    }

    const res = parseValue();
    skipWsAndComments();
    if (i < len) throw new SyntaxError('Trailing characters');
    return res;
  }

  function toStrictJson(src) {
    return JSON.stringify(parseJson5(src), null, 2);
  }

  var _modal = null;
  function closeModal() {
    if (_modal && _modal.parentNode) _modal.parentNode.removeChild(_modal);
    _modal = null;
  }
  function openModal() {
    if (typeof document === 'undefined' || _modal) return;
    _modal = document.createElement('div');
    _modal.className = 'av-json5-lab-modal';
    _modal.innerHTML = '<div class="av-json5-lab"><div class="av-json5-lab-head"><h2 class="av-json5-lab-title">JSON5 Comments &amp; Trailing-Comma AST Transpiler</h2><button class="av-json5-lab-close" aria-label="Close">x</button></div><div class="av-json5-lab-body"><textarea class="av-json5-lab-input" id="av-j5-in" rows="5">{ /* block */ key: \'ok\', hex: 0x10, list: [1, 2,], }</textarea><pre class="av-json5-lab-out" id="av-j5-out"></pre></div><div class="av-json5-lab-stats"><span>Recursive-Descent JSON5</span><span>RFC 8259 Strict Output</span></div></div>';
    document.body.appendChild(_modal);
    _modal.querySelector('.av-json5-lab-close').addEventListener('click', closeModal);
    var inp = _modal.querySelector('#av-j5-in');
    var out = _modal.querySelector('#av-j5-out');
    function update() {
      try { out.textContent = toStrictJson(inp.value); } catch (e) { out.textContent = 'Syntax Error: ' + e.message; }
    }
    inp.addEventListener('input', update);
    update();
  }

  return { parseJson5, toStrictJson, openModal, closeModal };
}));
