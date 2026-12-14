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

  var _modal = null;
  function closeModal() {
    if (_modal && _modal.parentNode) _modal.parentNode.removeChild(_modal);
    _modal = null;
  }
  function openModal() {
    if (typeof document === 'undefined' || _modal) return;
    var rootNode = null;
    var trace = [];
    [30, 20, 40, 10, 25, 22].forEach(function (k) { rootNode = insert(rootNode, k, trace); });
    _modal = document.createElement('div');
    _modal.className = 'av-avl-lab-modal';
    _modal.innerHTML = '<div class="av-avl-lab"><div class="av-avl-lab-head"><h2 class="av-avl-lab-title">Height-Balanced AVL Rotation Workbench</h2><button class="av-avl-lab-close" aria-label="Close">x</button></div><div class="av-avl-lab-body"><div class="av-avl-lab-controls"><input type="number" id="av-avl-k" value="15"><button class="av-avl-lab-btn" id="av-avl-ins">Insert Key</button></div><pre class="av-avl-lab-out" id="av-avl-out"></pre></div><div class="av-avl-lab-stats"><span>Strict |bf| &lt;= 1 Invariant</span><span>Single &amp; Double Rotation Log</span></div></div>';
    document.body.appendChild(_modal);
    _modal.querySelector('.av-avl-lab-close').addEventListener('click', closeModal);
    function update() {
      _modal.querySelector('#av-avl-out').textContent = 'Inorder: ' + JSON.stringify(inorder(rootNode)) + '\nBalanced: ' + isBalanced(rootNode) + '\nRotations: ' + JSON.stringify(trace);
    }
    _modal.querySelector('#av-avl-ins').addEventListener('click', function () {
      var val = Number(_modal.querySelector('#av-avl-k').value) || 0;
      rootNode = insert(rootNode, val, trace);
      update();
    });
    update();
  }

  return { insert, remove, inorder, isBalanced, height, bf, openModal, closeModal };
}));
