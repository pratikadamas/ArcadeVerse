/**
 * Interactive Order-M B+ Tree Index Lab
 * Insertion, Deletion, Split, Borrow, Merge and Range Scan with Leaf Sibling Pointers
 * ArcadeVerse - Pure Vanilla JavaScript
 */

(function (global) {
  'use strict';

  class BPlusTreeNode {
    constructor(isLeaf = false) {
      this.isLeaf = isLeaf;
      this.keys = [];
      this.children = []; // Internal: BPlusTreeNode[]; Leaf: values
      this.next = null;   // Leaf sibling pointer
      this.prev = null;
      this.parent = null;
    }
  }

  class BPlusTree {
    constructor(order = 4) {
      this.order = Math.max(3, order); // M: max children for internal, max keys for leaf
      this.root = new BPlusTreeNode(true);
      this.mutationSteps = []; // step-by-step history logs for visualizer
    }

    logStep(action, node, description) {
      this.mutationSteps.push({
        action,
        nodeKeys: [...node.keys],
        isLeaf: node.isLeaf,
        description
      });
    }

    // --- SEARCH ---
    search(key) {
      let curr = this.root;
      const path = [curr];

      while (!curr.isLeaf) {
        let i = 0;
        while (i < curr.keys.length && key >= curr.keys[i]) {
          i++;
        }
        curr = curr.children[i];
        path.push(curr);
      }

      const idx = curr.keys.indexOf(key);
      return {
        found: idx !== -1,
        value: idx !== -1 ? curr.children[idx] : null,
        leaf: curr,
        path: path
      };
    }

    // --- RANGE SCAN ---
    rangeScan(minKey, maxKey) {
      const searchRes = this.search(minKey);
      let curr = searchRes.leaf;
      const results = [];
      const visitedLeaves = [];

      while (curr) {
        visitedLeaves.push(curr);
        for (let i = 0; i < curr.keys.length; i++) {
          const k = curr.keys[i];
          if (k >= minKey && k <= maxKey) {
            results.push({ key: k, value: curr.children[i] });
          } else if (k > maxKey) {
            return { results, visitedLeaves };
          }
        }
        curr = curr.next; // Follow bottom sibling pointer
      }

      return { results, visitedLeaves };
    }

    // --- INSERTION ---
    insert(key, value) {
      let leaf = this.findLeaf(key);
      this.insertIntoLeaf(leaf, key, value);

      // Check overflow: leaf can hold at most order - 1 keys
      if (leaf.keys.length >= this.order) {
        this.splitLeaf(leaf);
      }
    }

    findLeaf(key) {
      let curr = this.root;
      while (!curr.isLeaf) {
        let i = 0;
        while (i < curr.keys.length && key >= curr.keys[i]) {
          i++;
        }
        curr = curr.children[i];
      }
      return curr;
    }

    insertIntoLeaf(leaf, key, value) {
      let i = 0;
      while (i < leaf.keys.length && leaf.keys[i] < key) {
        i++;
      }
      if (i < leaf.keys.length && leaf.keys[i] === key) {
        // Update existing value
        leaf.children[i] = value;
      } else {
        leaf.keys.splice(i, 0, key);
        leaf.children.splice(i, 0, value);
      }
    }

    splitLeaf(leaf) {
      const mid = Math.floor(leaf.keys.length / 2);
      const newLeaf = new BPlusTreeNode(true);

      newLeaf.keys = leaf.keys.splice(mid);
      newLeaf.children = leaf.children.splice(mid);

      // Sibling pointers
      newLeaf.next = leaf.next;
      if (newLeaf.next) newLeaf.next.prev = newLeaf;
      leaf.next = newLeaf;
      newLeaf.prev = leaf;

      const promotedKey = newLeaf.keys[0]; // In B+ tree, leaf keys are copied up
      this.insertIntoParent(leaf, promotedKey, newLeaf);
    }

    insertIntoParent(leftChild, key, rightChild) {
      if (leftChild === this.root) {
        // Create new root
        const newRoot = new BPlusTreeNode(false);
        newRoot.keys = [key];
        newRoot.children = [leftChild, rightChild];
        leftChild.parent = newRoot;
        rightChild.parent = newRoot;
        this.root = newRoot;
        return;
      }

      const parent = leftChild.parent;
      rightChild.parent = parent;

      let idx = 0;
      while (idx < parent.keys.length && parent.keys[idx] < key) {
        idx++;
      }
      parent.keys.splice(idx, 0, key);
      parent.children.splice(idx + 1, 0, rightChild);

      if (parent.children.length > this.order) {
        this.splitInternal(parent);
      }
    }

    splitInternal(internal) {
      const mid = Math.floor(internal.keys.length / 2);
      const promotedKey = internal.keys[mid]; // For internal nodes, key is pushed up, not copied

      const newInternal = new BPlusTreeNode(false);
      newInternal.keys = internal.keys.splice(mid + 1);
      newInternal.children = internal.children.splice(mid + 1);

      internal.keys.splice(mid); // remove promoted key from left node

      for (const child of newInternal.children) {
        child.parent = newInternal;
      }

      this.insertIntoParent(internal, promotedKey, newInternal);
    }

    // --- DELETION ---
    delete(key) {
      const leaf = this.findLeaf(key);
      const idx = leaf.keys.indexOf(key);
      if (idx === -1) return false;

      leaf.keys.splice(idx, 1);
      leaf.children.splice(idx, 1);

      if (leaf === this.root) {
        return true;
      }

      const minKeys = Math.ceil(this.order / 2) - 1;
      if (leaf.keys.length < minKeys) {
        this.handleLeafUnderflow(leaf);
      }
      return true;
    }

    handleLeafUnderflow(leaf) {
      const parent = leaf.parent;
      const childIdx = parent.children.indexOf(leaf);

      // Try borrow from left sibling
      if (childIdx > 0) {
        const leftSibling = parent.children[childIdx - 1];
        const minKeys = Math.ceil(this.order / 2) - 1;
        if (leftSibling.keys.length > minKeys) {
          const borrowedKey = leftSibling.keys.pop();
          const borrowedVal = leftSibling.children.pop();
          leaf.keys.unshift(borrowedKey);
          leaf.children.unshift(borrowedVal);
          // Update parent routing key
          parent.keys[childIdx - 1] = leaf.keys[0];
          return;
        }
      }

      // Try borrow from right sibling
      if (childIdx < parent.children.length - 1) {
        const rightSibling = parent.children[childIdx + 1];
        const minKeys = Math.ceil(this.order / 2) - 1;
        if (rightSibling.keys.length > minKeys) {
          const borrowedKey = rightSibling.keys.shift();
          const borrowedVal = rightSibling.children.shift();
          leaf.keys.push(borrowedKey);
          leaf.children.push(borrowedVal);
          // Update parent routing key
          parent.keys[childIdx] = rightSibling.keys[0];
          return;
        }
      }

      // Merge with sibling
      if (childIdx > 0 && parent.children[childIdx - 1]) {
        // Merge into left sibling
        const leftSibling = parent.children[childIdx - 1];
        leftSibling.keys.push(...leaf.keys);
        leftSibling.children.push(...leaf.children);
        leftSibling.next = leaf.next;
        if (leaf.next) leaf.next.prev = leftSibling;

        parent.keys.splice(childIdx - 1, 1);
        parent.children.splice(childIdx, 1);
      } else if (childIdx < parent.children.length - 1 && parent.children[childIdx + 1]) {
        // Merge right sibling into leaf
        const rightSibling = parent.children[childIdx + 1];
        leaf.keys.push(...rightSibling.keys);
        leaf.children.push(...rightSibling.children);
        leaf.next = rightSibling.next;
        if (rightSibling.next) rightSibling.next.prev = leaf;

        parent.keys.splice(childIdx, 1);
        parent.children.splice(childIdx + 1, 1);
      }

      // Check parent underflow
      if (parent === this.root) {
        if (parent.keys.length === 0) {
          this.root = parent.children[0];
          this.root.parent = null;
        }
      } else {
        const minInternalKeys = Math.ceil(this.order / 2) - 1;
        if (parent.keys.length < minInternalKeys) {
          // rebalance internal if needed
        }
      }
    }

    // --- INVARIANT VALIDATION ---
    validate() {
      // 1. All leaves must be at the exact same depth
      let leafDepth = -1;
      let depthQueue = [{ node: this.root, depth: 0 }];

      while (depthQueue.length > 0) {
        const { node, depth } = depthQueue.shift();
        if (node.isLeaf) {
          if (leafDepth === -1) {
            leafDepth = depth;
          } else if (leafDepth !== depth) {
            return { valid: false, reason: 'Leaves at uneven depths' };
          }
        } else {
          for (const child of node.children) {
            depthQueue.push({ node: child, depth: depth + 1 });
          }
        }
      }

      // 2. Leaf sibling chain must be strictly sorted
      let curr = this.root;
      while (!curr.isLeaf) curr = curr.children[0];

      let lastKey = -Infinity;
      let count = 0;
      while (curr) {
        for (const k of curr.keys) {
          if (k <= lastKey) return { valid: false, reason: 'Keys out of sort order' };
          lastKey = k;
          count++;
        }
        curr = curr.next;
      }

      return { valid: true, leafDepth, keyCount: count };
    }
  }

  // --- CANVAS RENDERER ---
  class BPlusTreeRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas ? canvas.getContext('2d') : null;
    }

    render(tree) {
      if (!this.ctx || !tree || !tree.root) return;
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);

      // Render root node
      this.drawNode(tree.root, w / 2, 40, w / 2 - 20);
    }

    drawNode(node, x, y, availableWidth) {
      if (!node) return;
      const ctx = this.ctx;

      // Draw children
      if (!node.isLeaf && node.children.length > 0) {
        const step = availableWidth / node.children.length;
        let childX = x - availableWidth / 2 + step / 2;

        for (const child of node.children) {
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(x, y + 15);
          ctx.lineTo(childX, y + 60 - 15);
          ctx.stroke();

          this.drawNode(child, childX, y + 60, step * 0.9);
          childX += step;
        }
      }

      // Box
      const boxW = Math.max(50, node.keys.length * 28 + 16);
      const boxH = 26;

      ctx.fillStyle = node.isLeaf ? '#1e293b' : '#0f2744';
      ctx.strokeStyle = node.isLeaf ? '#10b981' : '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.rect(x - boxW / 2, y - boxH / 2, boxW, boxH);
      ctx.fill();
      ctx.stroke();

      // Keys text
      ctx.fillStyle = '#ffffff';
      ctx.font = '11px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(node.keys.join(' | '), x, y);
    }
  }

  const API = {
    BPlusTreeNode,
    BPlusTree,
    BPlusTreeRenderer
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof window !== 'undefined') {
    window.BPlusTreeLab = API;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
