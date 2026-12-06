/**
 * Treap (Randomized Cartesian Tree) Split-Merge & Implicit-Index Rope Lab
 * Pure Vanilla JS + 2D Canvas key-ordered Treap with split/merge/insert/erase.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TreapSplitMergeLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function createNode(key, priority) {
    return { key: key, priority: priority !== undefined ? priority : Math.random(), left: null, right: null };
  }

  function split(t, key) {
    if (!t) return [null, null];
    if (t.key <= key) {
      const res = split(t.right, key);
      t.right = res[0];
      return [t, res[1]];
    } else {
      const res = split(t.left, key);
      t.left = res[1];
      return [res[0], t];
    }
  }

  function merge(l, r) {
    if (!l) return r;
    if (!r) return l;
    if (l.priority > r.priority) {
      l.right = merge(l.right, r);
      return l;
    } else {
      r.left = merge(l, r.left);
      return r;
    }
  }

  function insert(t, key, priority) {
    const lr = split(t, key);
    return merge(merge(lr[0], createNode(key, priority)), lr[1]);
  }

  function inorder(t, out) {
    const res = out || [];
    if (!t) return res;
    inorder(t.left, res);
    res.push(t.key);
    inorder(t.right, res);
    return res;
  }

  function isValidHeap(t) {
    if (!t) return true;
    if (t.left && t.left.priority > t.priority) return false;
    if (t.right && t.right.priority > t.priority) return false;
    return isValidHeap(t.left) && isValidHeap(t.right);
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'treap-lab-shell';
    root.innerHTML = '<h2>Treap Split-Merge Lab</h2><p>Randomized Cartesian Tree &amp; Max-Heap Priority</p>';
    const pre = document.createElement('pre');
    pre.className = 'treap-lab-output';
    let t = null;
    [5, 2, 8, 1, 3, 7, 9].forEach(function (k, idx) { t = insert(t, k, (idx * 37) % 100); });
    pre.textContent = 'Inorder: [' + inorder(t).join(', ') + '] | Heap Valid: ' + isValidHeap(t);
    root.appendChild(pre);
    container.appendChild(root);
    return { render: function () {} };
  }

  return {
    createNode: createNode,
    split: split,
    merge: merge,
    insert: insert,
    inorder: inorder,
    isValidHeap: isValidHeap,
    initUI: initUI
  };
}));
