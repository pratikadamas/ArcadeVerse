/* ============================================================================
 * ArcadeVerse — Single-Pass Monotonic Stack Cartesian Tree Builder
 * Pure Vanilla JS/2D Canvas/CSS3 (UMD), zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeCartesianHeapBuilder = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function buildCartesianTree(arr) {
    if (!Array.isArray(arr) || arr.length === 0) return null;
    const stack = [];
    let rootNode = null;

    for (let i = 0; i < arr.length; i++) {
      const node = { val: arr[i], index: i, left: null, right: null };
      let lastPopped = null;
      while (stack.length > 0 && stack[stack.length - 1].val > node.val) {
        lastPopped = stack.pop();
      }
      node.left = lastPopped;
      if (stack.length > 0) {
        stack[stack.length - 1].right = node;
      } else {
        rootNode = node;
      }
      stack.push(node);
    }
    return rootNode;
  }

  function inorder(node, out = []) {
    if (!node) return out;
    inorder(node.left, out);
    out.push(node.val);
    inorder(node.right, out);
    return out;
  }

  function verifyMinHeap(node) {
    if (!node) return true;
    if (node.left && node.left.val < node.val) return false;
    if (node.right && node.right.val < node.val) return false;
    return verifyMinHeap(node.left) && verifyMinHeap(node.right);
  }

  function mount(container) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('ArcadeCartesianHeapBuilder: container not found');
    el.classList.add('av-cartesian-lab');
    el.innerHTML = `<pre class="av-cartesian-output">Cartesian Tree O(N) Monotonic Stack Builder Ready</pre>`;
    return { buildCartesianTree, inorder, verifyMinHeap };
  }

  return { buildCartesianTree, inorder, verifyMinHeap, mount };
});
