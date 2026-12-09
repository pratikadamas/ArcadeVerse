/**
 * Splay Tree Self-Adjusting Zig-Zig / Zig-Zag Rotation Debugger (#2700)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SplayTreeLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function createSplayTree() {
    let root = null;
    const ops = [];

    function rotRight(y) {
      const x = y.left;
      y.left = x.right;
      x.right = y;
      return x;
    }

    function rotLeft(x) {
      const y = x.right;
      x.right = y.left;
      y.left = x;
      return y;
    }

    function splay(node, key) {
      if (!node || node.key === key) return node;
      if (key < node.key) {
        if (!node.left) return node;
        if (key < node.left.key) {
          node.left.left = splay(node.left.left, key);
          node = rotRight(node);
          ops.push('Zig-Zig (R)');
        } else if (key > node.left.key) {
          node.left.right = splay(node.left.right, key);
          if (node.left.right) node.left = rotLeft(node.left);
          ops.push('Zig-Zag (LR)');
        }
        return node.left ? rotRight(node) : node;
      } else {
        if (!node.right) return node;
        if (key > node.right.key) {
          node.right.right = splay(node.right.right, key);
          node = rotLeft(node);
          ops.push('Zig-Zig (L)');
        } else if (key < node.right.key) {
          node.right.left = splay(node.right.left, key);
          if (node.right.left) node.right = rotRight(node.right);
          ops.push('Zig-Zag (RL)');
        }
        return node.right ? rotLeft(node) : node;
      }
    }

    function insert(key) {
      if (!root) { root = { key, left: null, right: null }; return; }
      root = splay(root, key);
      if (root.key === key) return;
      const n = { key, left: null, right: null };
      if (key < root.key) {
        n.right = root;
        n.left = root.left;
        root.left = null;
      } else {
        n.left = root;
        n.right = root.right;
        root.right = null;
      }
      root = n;
    }

    function find(key) {
      ops.length = 0;
      root = splay(root, key);
      return root && root.key === key ? root : null;
    }

    function inorder(node = root, out = []) {
      if (!node) return out;
      inorder(node.left, out);
      out.push(node.key);
      inorder(node.right, out);
      return out;
    }

    return { insert, find, inorder, getRoot: () => root, getOps: () => ops.slice() };
  }

  function mountSplayTreeLab(container) {
    if (typeof document === 'undefined' || !container) return null;
    const st = createSplayTree();
    [10, 20, 30, 40, 50].forEach((k) => st.insert(k));
    st.find(10);
    container.innerHTML = `<div class="stl-lab"><h2>Splay Tree Rotation Debugger</h2><p>Root after find(10): ${st.getRoot().key} | Ops: ${st.getOps().join(', ')}</p></div>`;
    return st;
  }

  return { createSplayTree, mountSplayTreeLab };
}));
