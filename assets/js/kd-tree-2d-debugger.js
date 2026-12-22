(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeKdTree2dDebugger = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function distSq(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return dx * dx + dy * dy;
  }

  function buildKdTree(points, depth) {
    if (!Array.isArray(points) || points.length === 0) return null;
    const d = depth || 0;
    const axis = d % 2 === 0 ? "x" : "y";
    const sorted = points.slice().sort(function (a, b) {
      return a[axis] - b[axis];
    });
    const mid = Math.floor(sorted.length / 2);
    return {
      point: sorted[mid],
      axis: axis,
      depth: d,
      left: buildKdTree(sorted.slice(0, mid), d + 1),
      right: buildKdTree(sorted.slice(mid + 1), d + 1)
    };
  }

  function nearestNeighbor(root, target) {
    const state = { best: null, bestDistSq: Infinity, visited: 0 };
    function search(node) {
      if (!node) return;
      state.visited++;
      const dSq = distSq(node.point, target);
      if (dSq < state.bestDistSq) {
        state.bestDistSq = dSq;
        state.best = node.point;
      }
      const axis = node.axis;
      const diff = target[axis] - node.point[axis];
      const near = diff < 0 ? node.left : node.right;
      const far = diff < 0 ? node.right : node.left;
      search(near);
      if (diff * diff < state.bestDistSq) {
        search(far);
      }
    }
    search(root);
    return {
      point: state.best,
      distance: state.best ? Math.sqrt(state.bestDistSq) : Infinity,
      visited: state.visited
    };
  }

  function rangeQuery(root, bounds) {
    const results = [];
    let visited = 0;
    const minX = bounds.minX;
    const maxX = bounds.maxX;
    const minY = bounds.minY;
    const maxY = bounds.maxY;

    function search(node) {
      if (!node) return;
      visited++;
      const p = node.point;
      if (p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY) {
        results.push(p);
      }
      const axis = node.axis;
      const minBound = axis === "x" ? minX : minY;
      const maxBound = axis === "x" ? maxX : maxY;
      if (minBound <= p[axis]) search(node.left);
      if (maxBound >= p[axis]) search(node.right);
    }
    search(root);
    return { points: results, visited: visited };
  }

  function collectPartitions(root, width, height) {
    const lines = [];
    function walk(node, x0, y0, x1, y1) {
      if (!node) return;
      const p = node.point;
      if (node.axis === "x") {
        lines.push({ x1: p.x, y1: y0, x2: p.x, y2: y1, axis: "x", depth: node.depth });
        walk(node.left, x0, y0, p.x, y1);
        walk(node.right, p.x, y0, x1, y1);
      } else {
        lines.push({ x1: x0, y1: p.y, x2: x1, y2: p.y, axis: "y", depth: node.depth });
        walk(node.left, x0, y0, x1, p.y);
        walk(node.right, x0, p.y, x1, y1);
      }
    }
    walk(root, 0, 0, width || 800, height || 500);
    return lines;
  }

  function treeStats(root) {
    let nodes = 0;
    let maxDepth = 0;
    function walk(node) {
      if (!node) return;
      nodes++;
      if (node.depth + 1 > maxDepth) maxDepth = node.depth + 1;
      walk(node.left);
      walk(node.right);
    }
    walk(root);
    return { nodes: nodes, height: maxDepth };
  }

  return {
    distSq: distSq,
    buildKdTree: buildKdTree,
    nearestNeighbor: nearestNeighbor,
    rangeQuery: rangeQuery,
    collectPartitions: collectPartitions,
    treeStats: treeStats
  };
});
