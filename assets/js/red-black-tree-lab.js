/**
 * Red-Black Tree Rotator Lab
 * Insert and delete with a recorded snapshot after every recolour and rotation,
 * so each fix-up case can be replayed on a canvas.
 * Pure Vanilla JS, 2D Canvas, no dependencies.
 */
(function(root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.RedBlackTreeLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function() {
  'use strict';

  const RED = 'red';
  const BLACK = 'black';

  class RedBlackTree {
    constructor() {
      // One shared sentinel stands for every NIL leaf.
      this.nil = { key: null, color: BLACK };
      this.nil.left = this.nil.right = this.nil.parent = this.nil;
      this.root = this.nil;
      this.size = 0;
      this.steps = [];
    }

    /** Stores what happened together with a copy of the tree at that moment. */
    record(message, keys) {
      this.steps.push({ message, keys: keys || [], tree: this.snapshot() });
    }

    snapshot(node) {
      const current = node === undefined ? this.root : node;
      if (current === this.nil) return null;
      return {
        key: current.key,
        color: current.color,
        left: this.snapshot(current.left),
        right: this.snapshot(current.right)
      };
    }

    find(key) {
      let node = this.root;
      while (node !== this.nil && node.key !== key) {
        node = key < node.key ? node.left : node.right;
      }
      return node;
    }

    contains(key) {
      return this.find(key) !== this.nil;
    }

    minimum(node) {
      let current = node;
      while (current.left !== this.nil) current = current.left;
      return current;
    }

    /** side is the direction the node x moves down: 'left' or 'right'. */
    rotate(x, side) {
      const other = side === 'left' ? 'right' : 'left';
      const y = x[other];
      x[other] = y[side];
      if (y[side] !== this.nil) y[side].parent = x;
      y.parent = x.parent;
      if (x.parent === this.nil) this.root = y;
      else if (x === x.parent.left) x.parent.left = y;
      else x.parent.right = y;
      y[side] = x;
      x.parent = y;
      this.record('Rotate ' + side + ' at ' + x.key, [x.key, y.key]);
    }

    leftRotate(x) {
      this.rotate(x, 'left');
    }

    rightRotate(x) {
      this.rotate(x, 'right');
    }

    insert(key) {
      if (!Number.isFinite(key)) return false;
      let parent = this.nil;
      let node = this.root;
      while (node !== this.nil) {
        parent = node;
        if (key === node.key) return false;
        node = key < node.key ? node.left : node.right;
      }
      const added = { key, color: RED, left: this.nil, right: this.nil, parent };
      if (parent === this.nil) this.root = added;
      else if (key < parent.key) parent.left = added;
      else parent.right = added;
      this.size += 1;
      this.record('Insert ' + key + ' as a red leaf', [key]);
      this.fixInsert(added);
      return true;
    }

    fixInsert(start) {
      let z = start;
      while (z.parent.color === RED) {
        const grand = z.parent.parent;
        const side = z.parent === grand.left ? 'left' : 'right';
        const other = side === 'left' ? 'right' : 'left';
        const uncle = grand[other];
        if (uncle.color === RED) {
          z.parent.color = BLACK;
          uncle.color = BLACK;
          grand.color = RED;
          this.record('Uncle Red: recolour parent and uncle black, grandparent ' + grand.key + ' red',
            [z.parent.key, uncle.key, grand.key]);
          z = grand;
        } else {
          if (z === z.parent[other]) {
            z = z.parent;
            this.record('Triangle ' + side + '-' + other + ': straighten into a line', [z.key]);
            this.rotate(z, side);
          }
          z.parent.color = BLACK;
          z.parent.parent.color = RED;
          this.record('Line rotation: swap colours of parent and grandparent',
            [z.parent.key, z.parent.parent.key]);
          this.rotate(z.parent.parent, other);
        }
      }
      if (this.root.color === RED) {
        this.root.color = BLACK;
        this.record('Root is always black', [this.root.key]);
      }
    }

    transplant(from, to) {
      if (from.parent === this.nil) this.root = to;
      else if (from === from.parent.left) from.parent.left = to;
      else from.parent.right = to;
      // The sentinel's parent is set on purpose: fixDelete walks up from it.
      to.parent = from.parent;
    }

    delete(key) {
      const target = this.find(key);
      if (target === this.nil) return false;
      let removed = target;
      let removedColor = removed.color;
      let replacement;
      if (target.left === this.nil) {
        replacement = target.right;
        this.transplant(target, target.right);
      } else if (target.right === this.nil) {
        replacement = target.left;
        this.transplant(target, target.left);
      } else {
        removed = this.minimum(target.right);
        removedColor = removed.color;
        replacement = removed.right;
        if (removed.parent === target) {
          replacement.parent = removed;
        } else {
          this.transplant(removed, removed.right);
          removed.right = target.right;
          removed.right.parent = removed;
        }
        this.transplant(target, removed);
        removed.left = target.left;
        removed.left.parent = removed;
        removed.color = target.color;
      }
      this.size -= 1;
      this.record('Delete ' + key, removed === target ? [] : [removed.key]);
      if (removedColor === BLACK) this.fixDelete(replacement);
      this.nil.parent = this.nil;
      return true;
    }

    fixDelete(start) {
      let x = start;
      while (x !== this.root && x.color === BLACK) {
        const side = x === x.parent.left ? 'left' : 'right';
        const other = side === 'left' ? 'right' : 'left';
        let sibling = x.parent[other];
        if (sibling.color === RED) {
          sibling.color = BLACK;
          x.parent.color = RED;
          this.record('Sibling Red: recolour, then rotate it above the parent', [sibling.key]);
          this.rotate(x.parent, side);
          sibling = x.parent[other];
        }
        if (sibling.left.color === BLACK && sibling.right.color === BLACK) {
          sibling.color = RED;
          this.record('Sibling has black children: recolour it red and move up', [sibling.key]);
          x = x.parent;
        } else {
          if (sibling[other].color === BLACK) {
            sibling[side].color = BLACK;
            sibling.color = RED;
            this.record('Near nephew red: rotate the sibling first', [sibling.key]);
            this.rotate(sibling, other);
            sibling = x.parent[other];
          }
          sibling.color = x.parent.color;
          x.parent.color = BLACK;
          sibling[other].color = BLACK;
          this.record('Far nephew red: final rotation removes the extra black', [sibling.key]);
          this.rotate(x.parent, side);
          x = this.root;
        }
      }
      if (x.color === RED) {
        x.color = BLACK;
        this.record('Paint ' + x.key + ' black', [x.key]);
      }
    }

    /** Checks every red-black rule plus search ordering and parent links. */
    validate() {
      const errors = [];
      if (this.root.color !== BLACK) errors.push('root is not black');
      if (this.nil.color !== BLACK) errors.push('NIL is not black');
      let count = 0;
      const walk = (node, low, high) => {
        if (node === this.nil) return 1;
        count += 1;
        if (node.color !== RED && node.color !== BLACK) errors.push('node ' + node.key + ' has no colour');
        if (node.key <= low || node.key >= high) errors.push('order broken at ' + node.key);
        for (const child of [node.left, node.right]) {
          if (child !== this.nil && child.parent !== node) errors.push('parent link broken at ' + child.key);
          if (node.color === RED && child.color === RED) errors.push('red parent and child at ' + node.key);
        }
        const left = walk(node.left, low, node.key);
        const right = walk(node.right, node.key, high);
        if (left !== right) errors.push('black height differs under ' + node.key);
        return left + (node.color === BLACK ? 1 : 0);
      };
      const blackHeight = walk(this.root, -Infinity, Infinity);
      if (count !== this.size) errors.push('size does not match node count');
      return { valid: errors.length === 0, blackHeight, errors };
    }

    keys() {
      const out = [];
      const walk = (node) => {
        if (node === this.nil) return;
        walk(node.left);
        out.push(node.key);
        walk(node.right);
      };
      walk(this.root);
      return out;
    }
  }

  /** In-order position gives x, depth gives y, so nodes never overlap. */
  function layout(tree) {
    const nodes = [];
    let column = 0;
    let depth = 0;
    const walk = (node, level, parent) => {
      if (!node) return;
      const placed = { key: node.key, color: node.color, level, parent, column: 0 };
      walk(node.left, level + 1, placed);
      placed.column = column++;
      nodes.push(placed);
      depth = Math.max(depth, level);
      walk(node.right, level + 1, placed);
    };
    walk(tree, 0, null);
    return { nodes, columns: column, depth };
  }

  function drawTree(canvas, tree, highlighted) {
    const context = canvas.getContext('2d');
    context.clearRect(0, 0, canvas.width, canvas.height);
    const plan = layout(tree);
    if (!plan.columns) return;
    const gapX = canvas.width / (plan.columns + 1);
    const gapY = Math.min(70, (canvas.height - 40) / (plan.depth + 1));
    const radius = Math.max(8, Math.min(18, gapX * 0.45));
    const x = (node) => (node.column + 1) * gapX;
    const y = (node) => 30 + node.level * gapY;

    context.strokeStyle = '#475569';
    context.lineWidth = 1.5;
    for (const node of plan.nodes) {
      if (!node.parent) continue;
      context.beginPath();
      context.moveTo(x(node.parent), y(node.parent));
      context.lineTo(x(node), y(node));
      context.stroke();
    }
    context.font = Math.round(radius * 0.8) + 'px monospace';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    for (const node of plan.nodes) {
      context.beginPath();
      context.arc(x(node), y(node), radius, 0, Math.PI * 2);
      context.fillStyle = node.color === RED ? '#e11d48' : '#111827';
      context.fill();
      const marked = highlighted.indexOf(node.key) !== -1;
      context.strokeStyle = marked ? '#facc15' : '#94a3b8';
      context.lineWidth = marked ? 3.5 : 1;
      context.stroke();
      context.fillStyle = '#f8fafc';
      context.fillText(String(node.key), x(node), y(node));
    }
  }

  function createStudio(container) {
    const host = typeof container === 'string' ? document.querySelector(container) : container;
    if (!host) throw new Error('RedBlackTreeLab: container not found');
    host.innerHTML = [
      '<section class="rbt-studio">',
      '<h2 class="rbt-title">Red-Black Tree Rotator Lab</h2>',
      '<div class="rbt-toolbar">',
      '<label>Key <input class="rbt-key" type="number" value="42" min="-999" max="999"></label>',
      '<button type="button" data-act="insert">Insert</button>',
      '<button type="button" data-act="delete">Delete</button>',
      '<button type="button" data-act="random">Insert 7 random</button>',
      '<button type="button" data-act="clear">Clear</button>',
      '</div>',
      '<div class="rbt-toolbar">',
      '<button type="button" data-act="prev">Previous step</button>',
      '<button type="button" data-act="next">Next step</button>',
      '<button type="button" data-act="play">Play</button>',
      '<span class="rbt-position"></span>',
      '</div>',
      '<canvas class="rbt-canvas" width="900" height="420" role="img" aria-label="Red-black tree"></canvas>',
      '<p class="rbt-message" role="status">Insert a key to begin.</p>',
      '<div class="rbt-status"><span class="rbt-badge"></span><span class="rbt-height"></span></div>',
      '<ol class="rbt-log" aria-label="Steps of the last operation"></ol>',
      '</section>'
    ].join('');

    const pick = (selector) => host.querySelector(selector);
    const canvas = pick('.rbt-canvas');
    const input = pick('.rbt-key');
    const log = pick('.rbt-log');
    let tree = new RedBlackTree();
    let cursor = 0;
    let timer = null;

    function stop() {
      if (timer !== null) clearInterval(timer);
      timer = null;
      pick('[data-act="play"]').textContent = 'Play';
    }

    function show() {
      const step = tree.steps[cursor];
      drawTree(canvas, step ? step.tree : tree.snapshot(), step ? step.keys : []);
      if (step) pick('.rbt-message').textContent = step.message;
      pick('.rbt-position').textContent = tree.steps.length
        ? 'Step ' + (cursor + 1) + ' of ' + tree.steps.length : '';
      const report = tree.validate();
      pick('.rbt-badge').textContent = report.valid ? 'Invariants hold' : report.errors[0];
      pick('.rbt-badge').classList.toggle('rbt-bad', !report.valid);
      pick('.rbt-height').textContent = 'Black height ' + report.blackHeight + ', ' + tree.size + ' keys';
      Array.from(log.children).forEach((item, index) => {
        item.classList.toggle('rbt-current', index === cursor);
      });
    }

    function run(operation, failure) {
      stop();
      tree.steps = [];
      const changed = operation();
      cursor = 0;
      log.innerHTML = '';
      for (const step of tree.steps) {
        const item = document.createElement('li');
        item.textContent = step.message;
        log.appendChild(item);
      }
      show();
      if (!changed) pick('.rbt-message').textContent = failure;
    }

    const actions = {
      insert: () => {
        const key = Number.parseInt(input.value, 10);
        run(() => tree.insert(key), 'That key is missing or already in the tree.');
      },
      delete: () => {
        const key = Number.parseInt(input.value, 10);
        run(() => tree.delete(key), 'That key is not in the tree.');
      },
      random: () => run(() => {
        let added = 0;
        for (let tries = 0; added < 7 && tries < 200; tries += 1) {
          if (tree.insert(Math.floor(Math.random() * 200))) added += 1;
        }
        return added > 0;
      }, 'No free keys left in the random range.'),
      clear: () => {
        stop();
        tree = new RedBlackTree();
        cursor = 0;
        log.innerHTML = '';
        pick('.rbt-message').textContent = 'Tree cleared.';
        show();
      },
      prev: () => { stop(); cursor = Math.max(0, cursor - 1); show(); },
      next: () => { stop(); cursor = Math.min(Math.max(0, tree.steps.length - 1), cursor + 1); show(); },
      play: () => {
        if (timer !== null) { stop(); return; }
        if (cursor >= tree.steps.length - 1) cursor = 0;
        pick('[data-act="play"]').textContent = 'Pause';
        show();
        timer = setInterval(() => {
          if (cursor >= tree.steps.length - 1) { stop(); return; }
          cursor += 1;
          show();
        }, 800);
      }
    };

    const onClick = (event) => {
      const button = event.target.closest('[data-act]');
      if (button) actions[button.dataset.act]();
    };
    host.addEventListener('click', onClick);
    show();

    return {
      get tree() { return tree; },
      destroy() {
        stop();
        host.removeEventListener('click', onClick);
        host.innerHTML = '';
      }
    };
  }

  return { RED, BLACK, RedBlackTree, layout, createStudio };
}));
