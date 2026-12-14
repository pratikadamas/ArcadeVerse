(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.XmlTokenizerWellformed = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function decodeEntities(str) {
    return String(str)
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
      .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
  }

  function tokenizeAndValidate(xml) {
    const tokens = [];
    const stack = [];
    const errors = [];
    let i = 0;
    let line = 1;
    const len = xml.length;

    while (i < len) {
      if (xml[i] === '<') {
        if (xml.startsWith('<!--', i)) {
          const end = xml.indexOf('-->', i + 4);
          if (end === -1) { errors.push({ line, message: 'Unterminated comment' }); break; }
          tokens.push({ type: 'COMMENT', value: xml.slice(i + 4, end), line });
          i = end + 3;
        } else if (xml.startsWith('<![CDATA[', i)) {
          const end = xml.indexOf(']]>', i + 9);
          if (end === -1) { errors.push({ line, message: 'Unterminated CDATA' }); break; }
          tokens.push({ type: 'CDATA', value: xml.slice(i + 9, end), line });
          i = end + 3;
        } else if (xml.startsWith('<?', i)) {
          const end = xml.indexOf('?>', i + 2);
          if (end === -1) { errors.push({ line, message: 'Unterminated prolog' }); break; }
          tokens.push({ type: 'PROLOG', value: xml.slice(i + 2, end), line });
          i = end + 2;
        } else if (xml[i + 1] === '/') {
          const end = xml.indexOf('>', i + 2);
          if (end === -1) { errors.push({ line, message: 'Unclosed end tag' }); break; }
          const tag = xml.slice(i + 2, end).trim();
          const top = stack.pop();
          if (top !== tag) {
            errors.push({ line, message: `Mismatched closing tag </${tag}>, expected </${top || 'none'}>` });
          }
          tokens.push({ type: 'CLOSE_TAG', name: tag, line });
          i = end + 1;
        } else {
          const end = xml.indexOf('>', i + 1);
          if (end === -1) { errors.push({ line, message: 'Unclosed start tag' }); break; }
          const inner = xml.slice(i + 1, end);
          const selfClosing = inner.endsWith('/');
          const clean = selfClosing ? inner.slice(0, -1).trim() : inner.trim();
          const parts = clean.split(/\s+/);
          const name = parts[0];
          const seenAttrs = new Set();
          const attrRe = /([A-Za-z_][\w:.-]*)\s*=\s*("[^"]*"|'[^']*')/g;
          let m;
          while ((m = attrRe.exec(clean.slice(name.length))) !== null) {
            if (seenAttrs.has(m[1])) errors.push({ line, message: `Duplicate attribute ${m[1]}` });
            seenAttrs.add(m[1]);
          }
          tokens.push({ type: 'OPEN_TAG', name, selfClosing, line });
          if (!selfClosing) stack.push(name);
          i = end + 1;
        }
      } else {
        const nextTag = xml.indexOf('<', i);
        const raw = nextTag === -1 ? xml.slice(i) : xml.slice(i, nextTag);
        for (let k = 0; k < raw.length; k++) if (raw[k] === '\n') line++;
        if (raw.trim()) tokens.push({ type: 'TEXT', value: decodeEntities(raw), line });
        i = nextTag === -1 ? len : nextTag;
      }
    }

    while (stack.length > 0) {
      errors.push({ line, message: `Unclosed tag <${stack.pop()}>` });
    }
    return { tokens, errors, wellFormed: errors.length === 0 };
  }

  var _modal = null;
  function closeModal() {
    if (_modal && _modal.parentNode) _modal.parentNode.removeChild(_modal);
    _modal = null;
  }
  function openModal() {
    if (typeof document === 'undefined' || _modal) return;
    _modal = document.createElement('div');
    _modal.className = 'av-xml-lab-modal';
    _modal.innerHTML = '<div class="av-xml-lab"><div class="av-xml-lab-head"><h2 class="av-xml-lab-title">XML 1.0 Streaming Tokenizer &amp; Validator</h2><button class="av-xml-lab-close" aria-label="Close">x</button></div><div class="av-xml-lab-body"><textarea class="av-xml-lab-input" id="av-xml-in" rows="4"><arcade id="1"><title>Derrick Rig</title></arcade></textarea><pre class="av-xml-lab-out" id="av-xml-out"></pre></div><div class="av-xml-lab-stats"><span>Tag-Stack Balance Audit</span><span>CDATA &amp; Entity Support</span></div></div>';
    document.body.appendChild(_modal);
    _modal.querySelector('.av-xml-lab-close').addEventListener('click', closeModal);
    var inp = _modal.querySelector('#av-xml-in');
    var out = _modal.querySelector('#av-xml-out');
    function update() {
      var res = tokenizeAndValidate(inp.value);
      out.textContent = 'wellFormed: ' + res.wellFormed + '\ntokens: ' + res.tokens.length + '\nerrors: ' + JSON.stringify(res.errors);
    }
    inp.addEventListener('input', update);
    update();
  }

  return { decodeEntities, tokenizeAndValidate, openModal, closeModal };
}));
