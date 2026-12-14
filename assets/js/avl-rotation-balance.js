(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AvlRotationBalance = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function height(n) { return n ? n.h : 0; }
  function bf(n) { return n ? height(n.left) - height(n.right) : 0; }
  function update(n) { n.h = 1 + Math.max(height(n.left), height(n.right)); return n; }

  function rotateRight(y) {
    const x = y.left;
    const t2 = x.right;
    x.right = y;
    y.left = t2;
    update(y);
    return update(x);
  }

  function rotateLeft(x) {
    const y = x.right;
    const t2 = y.left;
    y.left = x;
    x.right = t2;
    update(x);
    return update(y);
  }

  function rebalance(node, trace) {
    update(node);
    const balance = bf(node);
    if (balance > 1) {
      if (bf(node.left) < 0) {
        if (trace) trace.push('LR');
        node.left = rotateLeft(node.left);
      } else if (trace) {
        trace.push('LL');
      }
      return rotateRight(node);
    }
    if (balance < -1) {
      if (bf(node.right) > 0) {
        if (trace) trace.push('RL');
        node.right = rotateRight(node.right);
      } else if (trace) {
        trace.push('RR');
      }
      return rotateLeft(node);
    }
    return node;
  }

  function insert(node, key, trace = []) {
    if (!node) return { key, left: null, right: null, h: 1 };
    if (key < node.key) node.left = insert(node.left, key, trace);
    else if (key > node.key) node.right = insert(node.right, key, trace);
    else return node;
    return rebalance(node, trace);
  }

  function minNode(node) {
    let cur = node;
    while (cur.left) cur = cur.left;
    return cur;
  }

  function remove(node, key, trace = []) {
    if (!node) return null;
    if (key < node.key) node.left = remove(node.left, key, trace);
    else if (key > node.key) node.right = remove(node.right, key, trace);
    else {
      if (!node.left || !node.right) return node.left || node.right;
      const succ = minNode(node.right);
      node.key = succ.key;
      node.right = remove(node.right, succ.key, trace);
    }
    return rebalance(node, trace);
  }

  function inorder(node, out = []) {
    if (!node) return out;
    inorder(node.left, out);
    out.push(node.key);
    inorder(node.right, out);
    return out;
  }

  function isBalanced(node) {
    if (!node) return true;
    return Math.abs(bf(node)) <= 1 && isBalanced(node.left) && isBalanced(node.right);
  }

  return { insert, remove, inorder, isBalanced, height, bf };
}));
