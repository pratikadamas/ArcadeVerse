(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeGreinerHormannClipper = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function polygonSignedArea(poly) {
    var area = 0;
    for (var i = 0; i < poly.length; i++) {
      var a = poly[i];
      var b = poly[(i + 1) % poly.length];
      area += a.x * b.y - b.x * a.y;
    }
    return 0.5 * area;
  }

  function pointInPolygon(pt, poly) {
    var inside = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var xi = poly[i].x, yi = poly[i].y;
      var xj = poly[j].x, yj = poly[j].y;
      var intersect = ((yi > pt.y) !== (yj > pt.y)) &&
        (pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-18) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function buildRing(poly) {
    var nodes = poly.map(function (p, idx) {
      return {
        x: p.x + (idx % 2 === 0 ? 1e-9 : -1e-9),
        y: p.y + (idx % 3 === 0 ? 1e-9 : -1e-9),
        intersect: false,
        entry: false,
        alpha: 0,
        neighbor: null,
        visited: false,
        next: null,
        prev: null
      };
    });
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].next = nodes[(i + 1) % nodes.length];
      nodes[i].prev = nodes[(i - 1 + nodes.length) % nodes.length];
    }
    return nodes[0];
  }

  function segmentIntersect(p1, p2, q1, q2) {
    var dx1 = p2.x - p1.x, dy1 = p2.y - p1.y;
    var dx2 = q2.x - q1.x, dy2 = q2.y - q1.y;
    var denom = dx1 * dy2 - dy1 * dx2;
    if (Math.abs(denom) < 1e-12) return null;
    var t = ((q1.x - p1.x) * dy2 - (q1.y - p1.y) * dx2) / denom;
    var u = ((q1.x - p1.x) * dy1 - (q1.y - p1.y) * dx1) / denom;
    if (t > 1e-9 && t < 1 - 1e-9 && u > 1e-9 && u < 1 - 1e-9) {
      return { x: p1.x + t * dx1, y: p1.y + t * dy1, alphaA: t, alphaB: u };
    }
    return null;
  }

  function insertSorted(startNode, endNode, newNode) {
    var cur = startNode.next;
    while (cur !== endNode && cur.intersect && cur.alpha < newNode.alpha) {
      cur = cur.next;
    }
    newNode.next = cur;
    newNode.prev = cur.prev;
    cur.prev.next = newNode;
    cur.prev = newNode;
  }

  function nextVertex(node) {
    var cur = node.next;
    while (cur.intersect) cur = cur.next;
    return cur;
  }

  function clipPolygons(polyA, polyB, op) {
    if (!polyA.length || !polyB.length) return [];
    var mode = op || 'intersection';
    if (mode === 'xor') {
      return clipPolygons(polyA, polyB, 'difference').concat(clipPolygons(polyB, polyA, 'difference'));
    }

    var headA = buildRing(polyA);
    var headB = buildRing(polyB);
    var hasIntersection = false;

    var curA = headA;
    do {
      var nextA = nextVertex(curA);
      var curB = headB;
      do {
        var nextB = nextVertex(curB);
        var hit = segmentIntersect(curA, nextA, curB, nextB);
        if (hit) {
          hasIntersection = true;
          var iA = { x: hit.x, y: hit.y, intersect: true, entry: false, alpha: hit.alphaA, neighbor: null, visited: false };
          var iB = { x: hit.x, y: hit.y, intersect: true, entry: false, alpha: hit.alphaB, neighbor: null, visited: false };
          iA.neighbor = iB;
          iB.neighbor = iA;
          insertSorted(curA, nextA, iA);
          insertSorted(curB, nextB, iB);
        }
        curB = nextB;
      } while (curB !== headB);
      curA = nextA;
    } while (curA !== headA);

    if (!hasIntersection) {
      var aInB = pointInPolygon(polyA[0], polyB);
      var bInA = pointInPolygon(polyB[0], polyA);
      if (mode === 'intersection') return aInB ? [polyA] : (bInA ? [polyB] : []);
      if (mode === 'union') return aInB ? [polyB] : (bInA ? [polyA] : [polyA, polyB]);
      if (mode === 'difference') return aInB ? [] : [polyA];
      return [];
    }

    function markEntryExit(head, otherPoly, invertStart) {
      var status = pointInPolygon(head, otherPoly);
      if (invertStart) status = !status;
      var cur = head;
      do {
        if (cur.intersect) {
          cur.entry = !status;
          status = !status;
        }
        cur = cur.next;
      } while (cur !== head);
    }

    markEntryExit(headA, polyB, mode === 'union');
    markEntryExit(headB, polyA, mode === 'union' || mode === 'difference');

    var result = [];
    var scan = headA;
    do {
      if (scan.intersect && !scan.visited) {
        var poly = [];
        var cur = scan;
        var forward = cur.entry;
        while (!cur.visited) {
          cur.visited = true;
          if (cur.neighbor) cur.neighbor.visited = true;
          poly.push({ x: cur.x, y: cur.y });
          cur = forward ? cur.next : cur.prev;
          while (!cur.intersect) {
            poly.push({ x: cur.x, y: cur.y });
            cur = forward ? cur.next : cur.prev;
          }
          cur = cur.neighbor;
          forward = cur.entry;
        }
        if (poly.length >= 3) result.push(poly);
      }
      scan = scan.next;
    } while (scan !== headA);

    return result;
  }

  var modalEl = null;

  function drawClipper(canvas, polyA, polyB, op) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    ctx.fillStyle = '#090e1a';
    ctx.fillRect(0, 0, w, h);

    function drawOutline(poly, stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      poly.forEach(function (p, i) {
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      ctx.stroke();
    }

    drawOutline(polyA, 'rgba(56, 189, 248, 0.7)');
    drawOutline(polyB, 'rgba(245, 158, 11, 0.7)');

    var clipped = clipPolygons(polyA, polyB, op);
    clipped.forEach(function (poly) {
      ctx.fillStyle = 'rgba(34, 197, 94, 0.42)';
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      poly.forEach(function (p, i) {
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });
  }

  function openModal() {
    if (typeof document === 'undefined') return;
    if (modalEl) {
      modalEl.classList.add('is-open');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.className = 'ghc-modal is-open';
    modalEl.innerHTML =
      '<div class="ghc-dialog" role="dialog" aria-modal="true" aria-label="Greiner-Hormann Polygon Clipper">' +
      '  <div class="ghc-header">' +
      '    <h2>Greiner-Hormann Polygon Boolean Clipper</h2>' +
      '    <button type="button" class="ghc-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="ghc-controls">' +
      '    <label>Operation: <select id="ghc-op"><option value="intersection">Intersection</option><option value="union">Union</option><option value="difference">Difference (A - B)</option><option value="xor">XOR</option></select></label>' +
      '  </div>' +
      '  <canvas id="ghc-canvas" width="560" height="300"></canvas>' +
      '</div>';

    document.body.appendChild(modalEl);

    var canvas = modalEl.querySelector('#ghc-canvas');
    var opEl = modalEl.querySelector('#ghc-op');
    var polyA = [{ x: 100, y: 70 }, { x: 320, y: 70 }, { x: 280, y: 230 }, { x: 100, y: 230 }];
    var polyB = [{ x: 210, y: 40 }, { x: 430, y: 120 }, { x: 370, y: 260 }, { x: 180, y: 180 }];

    function update() {
      drawClipper(canvas, polyA, polyB, opEl.value);
    }

    opEl.addEventListener('change', update);
    modalEl.querySelector('.ghc-close').addEventListener('click', closeModal);
    update();
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    polygonSignedArea: polygonSignedArea,
    pointInPolygon: pointInPolygon,
    clipPolygons: clipPolygons,
    openModal: openModal,
    closeModal: closeModal
  };
});
