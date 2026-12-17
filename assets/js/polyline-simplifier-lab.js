(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadePolylineSimplifierLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function perpDist(pt, a, b) {
    var dx = b[0] - a[0];
    var dy = b[1] - a[1];
    var lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(pt[0] - a[0], pt[1] - a[1]);
    var num = Math.abs(dy * pt[0] - dx * pt[1] + b[0] * a[1] - b[1] * a[0]);
    return num / Math.sqrt(lenSq);
  }

  function douglasPeucker(points, epsilon) {
    if (!Array.isArray(points) || points.length <= 2) return (points || []).slice();
    var maxD = 0;
    var index = 0;
    var end = points.length - 1;
    for (var i = 1; i < end; i += 1) {
      var d = perpDist(points[i], points[0], points[end]);
      if (d > maxD) {
        maxD = d;
        index = i;
      }
    }
    if (maxD > epsilon) {
      var left = douglasPeucker(points.slice(0, index + 1), epsilon);
      var right = douglasPeucker(points.slice(index), epsilon);
      return left.slice(0, left.length - 1).concat(right);
    }
    return [points[0], points[end]];
  }

  function triangleArea(a, b, c) {
    return Math.abs((a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1])) * 0.5);
  }

  function visvalingamWhyatt(points, minArea) {
    if (!Array.isArray(points) || points.length <= 2) return (points || []).slice();
    var pts = points.slice();
    while (pts.length > 2) {
      var minIdx = -1;
      var smallest = Infinity;
      for (var i = 1; i < pts.length - 1; i += 1) {
        var area = triangleArea(pts[i - 1], pts[i], pts[i + 1]);
        if (area < smallest) {
          smallest = area;
          minIdx = i;
        }
      }
      if (minIdx === -1 || smallest >= minArea) break;
      pts.splice(minIdx, 1);
    }
    return pts;
  }

  function mountSimplifierLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'av-psl-shell';
    var canvas = document.createElement('canvas');
    canvas.className = 'av-psl-canvas';
    canvas.width = 640;
    canvas.height = 300;
    wrap.appendChild(canvas);
    container.appendChild(wrap);
    return { canvas: canvas };
  }

  return {
    douglasPeucker: douglasPeucker,
    visvalingamWhyatt: visvalingamWhyatt,
    mountSimplifierLab: mountSimplifierLab
  };
}));
