/* ============================================================================
 * ArcadeVerse — Pure-JS YAML Indentation Block-Scalar, Anchor/Alias & AST Lab
 * Pure Vanilla JS/DOM/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.YamlAnchorAstLab = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

  function parseScalar(raw) {
    const s = raw.trim();
    if (s === 'true') return true;
    if (s === 'false') return false;
    if (s === 'null' || s === '~') return null;
    if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
    if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
      return s.slice(1, -1);
    }
    return s;
  }

  function parseYaml(text) {
    const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
    const anchors = Object.create(null);
    const root = Object.create(null);
    const stack = [{ indent: -1, obj: root }];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line.trim() || line.trim().startsWith('#')) continue;

      const indent = line.search(/\S/);
      const trimmed = line.trim();

      while (stack.length > 1 && indent <= stack[stack.length - 1].indent) {
        stack.pop();
      }
      const parent = stack[stack.length - 1].obj;

      const colonIdx = trimmed.indexOf(':');
      if (colonIdx === -1) continue;

      const key = trimmed.slice(0, colonIdx).trim();
      if (FORBIDDEN_KEYS.has(key)) {
        throw new Error(`Forbidden prototype key: ${key}`);
      }

      let rest = trimmed.slice(colonIdx + 1).trim();

      // Anchor definition &name
      let anchorName = null;
      if (rest.startsWith('&')) {
        const sp = rest.indexOf(' ');
        if (sp === -1) {
          anchorName = rest.slice(1);
          rest = '';
        } else {
          anchorName = rest.slice(1, sp);
          rest = rest.slice(sp + 1).trim();
        }
      }

      // Alias reference *name
      if (rest.startsWith('*')) {
        const aliasName = rest.slice(1).trim();
        if (!(aliasName in anchors)) {
          throw new Error(`Unknown YAML alias: *${aliasName}`);
        }
        parent[key] = anchors[aliasName];
        continue;
      }

      // Block scalar | or >
      if (rest === '|' || rest === '>') {
        const mode = rest;
        const blockLines = [];
        let blockIndent = -1;
        while (i + 1 < lines.length) {
          const nextLine = lines[i + 1];
          if (!nextLine.trim()) {
            blockLines.push('');
            i++;
            continue;
          }
          const nextIndent = nextLine.search(/\S/);
          if (nextIndent <= indent) break;
          if (blockIndent === -1) blockIndent = nextIndent;
          blockLines.push(nextLine.slice(blockIndent));
          i++;
        }
        const val = mode === '|'
          ? blockLines.join('\n')
          : blockLines.join(' ').replace(/\s+/g, ' ').trim();
        parent[key] = val;
        if (anchorName) anchors[anchorName] = val;
        continue;
      }

      if (rest === '') {
        const child = Object.create(null);
        parent[key] = child;
        if (anchorName) anchors[anchorName] = child;
        stack.push({ indent, obj: child });
      } else {
        const val = parseScalar(rest);
        parent[key] = val;
        if (anchorName) anchors[anchorName] = val;
      }
    }

    return JSON.parse(JSON.stringify(root));
  }

  function mount(container) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('YamlAnchorAstLab: container not found');

    el.classList.add('av-yaml-lab');
    el.innerHTML = `
      <div class="av-yaml-panes">
        <textarea class="av-yaml-input" rows="8">defaults: &amp;def
  fps: 60
game:
  settings: *def
  bio: |
    Line one
    Line two</textarea>
        <pre class="av-yaml-output"></pre>
      </div>
    `;

    const input = el.querySelector('.av-yaml-input');
    const out = el.querySelector('.av-yaml-output');

    function render() {
      try {
        out.textContent = JSON.stringify(parseYaml(input.value), null, 2);
      } catch (err) {
        out.textContent = `ERROR: ${err.message}`;
      }
    }

    input.addEventListener('input', render);
    render();
    return { render };
  }

  return { parseYaml, mount };
});
