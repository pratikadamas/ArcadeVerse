/**
 * R-Tree Spatial Bounding-Box Index & Nearest-Rectangle Query Lab (#2702)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.RTreeSpatialLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function intersects(a, b) {
    return a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
  }

  function unionBox(boxes) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const b of boxes) {
      minX = Math.min(minX, b.minX);
      minY = Math.min(minY, b.minY);
      maxX = Math.max(maxX, b.maxX);
      maxY = Math.max(maxY, b.maxY);
    }
    return { minX, minY, maxX, maxY };
  }

  function boxArea(b) {
    return Math.max(0, b.maxX - b.minX) * Math.max(0, b.maxY - b.minY);
  }

  function createRTree(maxEntries = 4) {
    let root = { leaf: true, children: [], bbox: null };

    function updateBBox(node) {
      if (node.children.length === 0) { node.bbox = null; return; }
      node.bbox = unionBox(node.children.map((c) => (node.leaf ? c : c.bbox)));
    }

    function insertInto(node, item) {
      if (node.leaf) {
        node.children.push(item);
        updateBBox(node);
        if (node.children.length > maxEntries) return splitNode(node);
        return null;
      }
      let best = node.children[0];
      let bestEnlarge = Infinity;
      for (const child of node.children) {
        const u = unionBox([child.bbox, item]);
        const enl = boxArea(u) - boxArea(child.bbox);
        if (enl < bestEnlarge) { bestEnlarge = enl; best = child; }
      }
      const split = insertInto(best, item);
      if (split) node.children.push(split);
      updateBBox(node);
      if (node.children.length > maxEntries) return splitNode(node);
      return null;
    }

    function splitNode(node) {
      const mid = Math.ceil(node.children.length / 2);
      const sorted = node.children.slice().sort((a, b) => {
        const ba = node.leaf ? a : a.bbox;
        const bb = node.leaf ? b : b.bbox;
        return ba.minX - bb.minX;
      });
      node.children = sorted.slice(0, mid);
      const right = { leaf: node.leaf, children: sorted.slice(mid), bbox: null };
      updateBBox(node);
      updateBBox(right);
      return right;
    }

    function insert(rect) {
      const split = insertInto(root, rect);
      if (split) {
        const newRoot = { leaf: false, children: [root, split], bbox: null };
        updateBBox(newRoot);
        root = newRoot;
      }
    }

    function search(queryBox, node = root, out = []) {
      if (!node.bbox || !intersects(node.bbox, queryBox)) return out;
      if (node.leaf) {
        for (const r of node.children) if (intersects(r, queryBox)) out.push(r);
      } else {
        for (const c of node.children) search(queryBox, c, out);
      }
      return out;
    }

    return { insert, search, getRoot: () => root };
  }

  function mountRTreeLab(container) {
    if (typeof document === 'undefined' || !container) return null;
    const rt = createRTree(4);
    for (let i = 0; i < 8; i++) rt.insert({ id: i, minX: i * 10, minY: i * 5, maxX: i * 10 + 8, maxY: i * 5 + 8 });
    const hits = rt.search({ minX: 15, minY: 5, maxX: 45, maxY: 30 });
    container.innerHTML = `<div class="rtl-lab"><h2>R-Tree Spatial Index Lab</h2><p>Window query hits: ${hits.length}</p></div>`;
    return { rt, hits };
  }

  return { intersects, createRTree, mountRTreeLab };
}));
