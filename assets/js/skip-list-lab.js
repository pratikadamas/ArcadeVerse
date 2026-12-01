/**
 * skip-list-lab.js
 * Seeded Skip List (insert, search, delete) with configurable promotion probability p,
 * step-by-step horizontal-then-drop search path, and comparison counter.
 * Pure Vanilla JS / Canvas / CSS3 — zero external dependencies, zero emojis.
 */

'use strict';

class SkipNode {
  constructor(key, level) {
    this.key = key;
    this.forward = new Array(level + 1).fill(null);
  }
}

class SkipList {
  constructor(maxLevel = 12, p = 0.5, seed = 42) {
    this.maxLevel = maxLevel;
    this.p = p;
    this.level = 0;
    this.head = new SkipNode(-Infinity, maxLevel);
    this._rngState = seed >>> 0;
  }

  _rand() {
    this._rngState = (1664525 * this._rngState + 1013904223) >>> 0;
    return this._rngState / 4294967296;
  }

  _randomLevel() {
    let lvl = 0;
    while (this._rand() < this.p && lvl < this.maxLevel) lvl++;
    return lvl;
  }

  search(key) {
    let cur = this.head;
    let comparisons = 0;
    const path = [];
    for (let i = this.level; i >= 0; i--) {
      while (cur.forward[i] && cur.forward[i].key < key) {
        comparisons++;
        cur = cur.forward[i];
        path.push({ level: i, key: cur.key, action: 'forward' });
      }
      if (cur.forward[i]) comparisons++;
      path.push({ level: i, key: cur.key, action: 'drop' });
    }
    cur = cur.forward[0];
    const found = Boolean(cur && cur.key === key);
    return { found, comparisons, path };
  }

  insert(key) {
    const update = new Array(this.maxLevel + 1).fill(null);
    let cur = this.head;
    for (let i = this.level; i >= 0; i--) {
      while (cur.forward[i] && cur.forward[i].key < key) cur = cur.forward[i];
      update[i] = cur;
    }
    cur = cur.forward[0];
    if (cur && cur.key === key) return false;

    const rLevel = this._randomLevel();
    if (rLevel > this.level) {
      for (let i = this.level + 1; i <= rLevel; i++) update[i] = this.head;
      this.level = rLevel;
    }
    const newNode = new SkipNode(key, rLevel);
    for (let i = 0; i <= rLevel; i++) {
      newNode.forward[i] = update[i].forward[i];
      update[i].forward[i] = newNode;
    }
    return true;
  }

  delete(key) {
    const update = new Array(this.maxLevel + 1).fill(null);
    let cur = this.head;
    for (let i = this.level; i >= 0; i--) {
      while (cur.forward[i] && cur.forward[i].key < key) cur = cur.forward[i];
      update[i] = cur;
    }
    cur = cur.forward[0];
    if (!cur || cur.key !== key) return false;

    for (let i = 0; i <= this.level; i++) {
      if (update[i].forward[i] !== cur) break;
      update[i].forward[i] = cur.forward[i];
    }
    while (this.level > 0 && this.head.forward[this.level] === null) this.level--;
    return true;
  }

  toArray() {
    const out = [];
    let cur = this.head.forward[0];
    while (cur) { out.push(cur.key); cur = cur.forward[0]; }
    return out;
  }
}

class SkipListLab {
  constructor(containerId = 'skip-list-lab') {
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
    if (!this._container) return;
    this.list = new SkipList(8, 0.5, 123);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { SkipNode, SkipList, SkipListLab };
}
if (typeof window !== 'undefined') {
  window.SkipList = SkipList;
  window.SkipListLab = SkipListLab;
}
