(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeArchimedesHullStability = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function clipPolygonBelowWater(poly, waterY) {
    var out = [];
    for (var i = 0; i < poly.length; i += 1) {
      var a = poly[i];
      var b = poly[(i + 1) % poly.length];
      var aIn = a[1] <= waterY;
      var bIn = b[1] <= waterY;
      if (aIn && bIn) {
        out.push(b);
      } else if (aIn && !bIn) {
        var t1 = (waterY - a[1]) / (b[1] - a[1]);
        out.push([a[0] + t1 * (b[0] - a[0]), waterY]);
      } else if (!aIn && bIn) {
        var t2 = (waterY - a[1]) / (b[1] - a[1]);
        out.push([a[0] + t2 * (b[0] - a[0]), waterY]);
        out.push(b);
      }
    }
    return out;
  }

  function polygonAreaAndCentroid(poly) {
    if (poly.length < 3) return { area: 0, cx: 0, cy: 0 };
    var area = 0;
    var cx = 0;
    var cy = 0;
    for (var i = 0; i < poly.length; i += 1) {
      var p1 = poly[i];
      var p2 = poly[(i + 1) % poly.length];
      var cross = p1[0] * p2[1] - p2[0] * p1[1];
      area += cross;
      cx += (p1[0] + p2[0]) * cross;
      cy += (p1[1] + p2[1]) * cross;
    }
    area *= 0.5;
    if (Math.abs(area) < 1e-8) return { area: 0, cx: 0, cy: 0 };
    return {
      area: Math.abs(area),
      cx: cx / (6 * area),
      cy: cy / (6 * area)
    };
  }

  function computeRightingArm(hull, heelRad, waterY) {
    var c = Math.cos(heelRad);
    var s = Math.sin(heelRad);
    var rotated = hull.map(function (p) {
      return [p[0] * c - p[1] * s, p[0] * s + p[1] * c];
    });
    var sub = clipPolygonBelowWater(rotated, waterY);
    var info = polygonAreaAndCentroid(sub);
    return { submergedArea: info.area, bx: info.cx, by: info.cy, gz: -info.cx };
  }

  function mountHullLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'av-ahs-shell';
    var canvas = document.createElement('canvas');
    canvas.className = 'av-ahs-canvas';
    canvas.width = 640;
    canvas.height = 320;
    wrap.appendChild(canvas);
    container.appendChild(wrap);
    return { canvas: canvas };
  }

  return {
    clipPolygonBelowWater: clipPolygonBelowWater,
    polygonAreaAndCentroid: polygonAreaAndCentroid,
    computeRightingArm: computeRightingArm,
    mountHullLab: mountHullLab
  };
}));
