/* ============================================================================
 * ArcadeVerse — Ukkonen O(n) Online Suffix Tree & Longest Repeated Substring
 * Pure Vanilla JS/DOM/CSS3 (UMD), zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeUkkonenSuffixTree = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function buildSuffixTree(text) {
    const s = String(text || '');
    const n = s.length;
    const rootNode = { start: -1, end: { val: -1 }, suffixLink: null, children: Object.create(null) };
    rootNode.suffixLink = rootNode;

    let activeNode = rootNode;
    let activeEdge = -1;
    let activeLength = 0;
    let remaining = 0;
    const endRef = { val: -1 };

    function edgeLen(node) {
      return node.end.val - node.start + 1;
    }

    for (let pos = 0; pos < n; pos++) {
      endRef.val = pos;
      remaining++;
      let lastNew = null;

      while (remaining > 0) {
        if (activeLength === 0) activeEdge = pos;
        const ch = s[activeEdge];
        const next = activeNode.children[ch];

        if (!next) {
          activeNode.children[ch] = { start: pos, end: endRef, suffixLink: rootNode, children: Object.create(null) };
          if (lastNew) {
            lastNew.suffixLink = activeNode;
            lastNew = null;
          }
        } else {
          const len = edgeLen(next);
          if (activeLength >= len) {
            activeEdge += len;
            activeLength -= len;
            activeNode = next;
            continue;
          }
          if (s[next.start + activeLength] === s[pos]) {
            if (lastNew && activeNode !== rootNode) {
              lastNew.suffixLink = activeNode;
              lastNew = null;
            }
            activeLength++;
            break;
          }
          const splitEnd = { val: next.start + activeLength - 1 };
          const split = { start: next.start, end: splitEnd, suffixLink: rootNode, children: Object.create(null) };
          activeNode.children[ch] = split;
          split.children[s[pos]] = { start: pos, end: endRef, suffixLink: rootNode, children: Object.create(null) };
          next.start += activeLength;
          split.children[s[next.start]] = next;
          if (lastNew) lastNew.suffixLink = split;
          lastNew = split;
        }

        remaining--;
        if (activeNode === rootNode && activeLength > 0) {
          activeLength--;
          activeEdge = pos - remaining + 1;
        } else if (activeNode !== rootNode) {
          activeNode = activeNode.suffixLink;
        }
      }
    }
    return { root: rootNode, text: s };
  }

  function containsSuffix(tree, suffix) {
    let node = tree.root;
    let i = 0;
    while (i < suffix.length) {
      const next = node.children[suffix[i]];
      if (!next) return false;
      const len = next.end.val - next.start + 1;
      for (let j = 0; j < len && i < suffix.length; j++, i++) {
        if (tree.text[next.start + j] !== suffix[i]) return false;
      }
      node = next;
    }
    return true;
  }

  function longestRepeatedSubstring(tree) {
    let best = '';
    function dfs(node, depth, path) {
      const keys = Object.keys(node.children);
      if (keys.length === 0) return;
      if (node !== tree.root && depth > best.length) best = path;
      for (const k of keys) {
        const ch = node.children[k];
        const seg = tree.text.slice(ch.start, ch.end.val + 1);
        dfs(ch, depth + seg.length, path + seg);
      }
    }
    dfs(tree.root, 0, '');
    return best;
  }

  function mount(container) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('ArcadeUkkonenSuffixTree: container not found');
    el.classList.add('av-suffix-lab');
    el.innerHTML = `<pre class="av-suffix-output">Ukkonen O(n) Suffix Tree Ready</pre>`;
    return { buildSuffixTree, containsSuffix, longestRepeatedSubstring };
  }

  return { buildSuffixTree, containsSuffix, longestRepeatedSubstring, mount };
});
