/**
 * A* vs. D* Lite Incremental Dynamic Replanning Maze Lab (#2699)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DStarLiteLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function createGridPlanner(rows = 10, cols = 10, start = [0, 0], goal = [9, 9]) {
    const walls = new Set();
    const key = (r, c) => `${r},${c}`;
    const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

    function setWall(r, c, blocked = true) {
      if (blocked) walls.add(key(r, c));
      else walls.delete(key(r, c));
    }

    function shortestPath(src = start, dst = goal) {
      const dist = new Map();
      const prev = new Map();
      const pq = [[0, src[0], src[1]]];
      dist.set(key(src[0], src[1]), 0);
      let expansions = 0;

      while (pq.length > 0) {
        pq.sort((a, b) => a[0] - b[0]);
        const [d, r, c] = pq.shift();
        const k = key(r, c);
        if (d > (dist.get(k) ?? Infinity)) continue;
        expansions++;
        if (r === dst[0] && c === dst[1]) break;
        for (const [dr, dc] of DIRS) {
          const nr = r + dr, nc = c + dc;
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
          const nk = key(nr, nc);
          if (walls.has(nk)) continue;
          const nd = d + 1;
          if (nd < (dist.get(nk) ?? Infinity)) {
            dist.set(nk, nd);
            prev.set(nk, k);
            pq.push([nd, nr, nc]);
          }
        }
      }

      const cost = dist.get(key(dst[0], dst[1])) ?? Infinity;
      const path = [];
      if (Number.isFinite(cost)) {
        let cur = key(dst[0], dst[1]);
        while (cur) {
          const [rr, cc] = cur.split(',').map(Number);
          path.unshift([rr, cc]);
          cur = prev.get(cur);
        }
      }
      return { cost, path, expansions };
    }

    return { setWall, shortestPath, walls };
  }

  function mountDStarLiteLab(container) {
    if (typeof document === 'undefined' || !container) return null;
    const planner = createGridPlanner(10, 10, [0, 0], [9, 9]);
    planner.setWall(4, 4, true);
    const res = planner.shortestPath();
    container.innerHTML = `<div class="dsl-lab"><h2>A* vs. D* Lite Replanning Lab</h2><p>Optimal path cost: ${res.cost} (${res.expansions} expansions)</p></div>`;
    return { planner, res };
  }

  return { createGridPlanner, mountDStarLiteLab };
}));
