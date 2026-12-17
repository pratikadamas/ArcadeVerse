(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeEarClippingTriangulator = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function signedArea(poly) {
    var area = 0;
    for (var i = 0; i < poly.length; i += 1) {
      var p1 = poly[i];
      var p2 = poly[(i + 1) % poly.length];
      area += (p1[0] * p2[1] - p2[0] * p1[1]);
    }
    return area * 0.5;
  }

  function pointInTriangle(p, a, b, c) {
    function cross(o, u, v) {
      return (u[0] - o[0]) * (v[1] - o[1]) - (u[1] - o[1]) * (v[0] - o[0]);
    }
    return cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
  }

  function triangulatePolygon(outer) {
    var pts = outer.slice();
    if (signedArea(pts) < 0) pts.reverse();
    var tris = [];
    var guard = 0;
    while (pts.length > 3 && guard < 1000) {
      guard += 1;
      var clipped = false;
      for (var i = 0; i < pts.length; i += 1) {
        var prev = pts[(i - 1 + pts.length) % pts.length];
        var curr = pts[i];
        var next = pts[(i + 1) % pts.length];
        var area = (curr[0] - prev[0]) * (next[1] - prev[1]) - (curr[1] - prev[1]) * (next[0] - prev[0]);
        if (area <= 1e-8) continue;
        var hasInside = false;
        for (var j = 0; j < pts.length; j += 1) {
          if (pts[j] === prev || pts[j] === curr || pts[j] === next) continue;
          if (pointInTriangle(pts[j], prev, curr, next)) {
            hasInside = true;
            break;
          }
        }
        if (!hasInside) {
          tris.push([prev, curr, next]);
          pts.splice(i, 1);
          clipped = true;
          break;
        }
      }
      if (!clipped) break;
    }
    if (pts.length === 3) tris.push([pts[0], pts[1], pts[2]]);
    return tris;
  }

  function mountEarClippingLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'av-ect-shell';
    var canvas = document.createElement('canvas');
    canvas.className = 'av-ect-canvas';
    canvas.width = 640;
    canvas.height = 300;
    wrap.appendChild(canvas);
    container.appendChild(wrap);
    return { canvas: canvas };
  }

  return {
    signedArea: signedArea,
    triangulatePolygon: triangulatePolygon,
    mountEarClippingLab: mountEarClippingLab
  };
}));
