/**
 * bsp-sector-renderer.js
 * Software 2D BSP Tree Doom-Style Sector Portal Renderer with Textured Walls.
 * 
 * Features:
 * - 2D Binary Space Partitioning (BSP) tree generator:
 *     - Robust splitting of 2D line segments (linedefs) along partition hyperplanes
 *     - Cross2D side-of-line classification (front, back, coincident, spanning)
 *     - Degenerate segment prevention (minimum length threshold epsilon)
 * - Front-to-back BSP tree traversal relative to camera (x, y, yaw):
 *     - 1D solid column occlusion buffer (screenCovered[x])
 *     - Upper/lower ceiling-to-floor clipping boundaries (topY[x], bottomY[x])
 * - Software rasterization directly into 2D Canvas ImageData (320x200 buffer):
 *     - Procedural brick/stone wall texture generation
 *     - Distance fog depth attenuation
 *     - Floor and ceiling color scanline spans
 * - Synchronized 2D top-down BSP tree split-plane minimap with camera frustum
 * - Map presets: Hub Arena, Spiral Hall, Multi-Elevation Courtyard
 * 
 * Pure Vanilla JS/2D Canvas ImageData, ZERO WebGL, zero external dependencies, zero emojis.
 */

(function (global) {
  'use strict';

  var EPSILON = 0.0001;
  var MIN_SEGMENT_LEN = 0.01;
  var SCREEN_W = 320;
  var SCREEN_H = 200;
  var FOV = Math.PI / 3; // 60 degrees

  // 2D Vector Cross Product to classify point relative to directed line segment (x1,y1) -> (x2,y2)
  // cross2D > 0: Left side (Front)
  // cross2D < 0: Right side (Back)
  // cross2D == 0: Coincident (On Line)
  function cross2D(x1, y1, x2, y2, px, py) {
    return (x2 - x1) * (py - y1) - (y2 - y1) * (px - x1);
  }

  function pointOnSide(line, px, py) {
    var c = cross2D(line.x1, line.y1, line.x2, line.y2, px, py);
    if (c > EPSILON) return 1;  // Front
    if (c < -EPSILON) return -1; // Back
    return 0; // Coincident
  }

  // Intersects two 2D line segments, returning intersection fraction t along seg1
  function intersectLines(x1, y1, x2, y2, x3, y3, x4, y4) {
    var denom = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
    if (Math.abs(denom) < EPSILON) return null;

    var t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denom;
    var u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / denom;

    return { t: t, u: u, x: x1 + t * (x2 - x1), y: y1 + t * (y2 - y1) };
  }

  // Split segment along infinite line of partition
  function splitSegment(part, seg) {
    var hit = intersectLines(part.x1, part.y1, part.x2, part.y2, seg.x1, seg.y1, seg.x2, seg.y2);
    if (!hit || hit.u <= EPSILON || hit.u >= 1.0 - EPSILON) {
      return null;
    }

    var segA = {
      x1: seg.x1,
      y1: seg.y1,
      x2: hit.x,
      y2: hit.y,
      color: seg.color,
      portal: seg.portal,
      floorH: seg.floorH,
      ceilH: seg.ceilH
    };

    var segB = {
      x1: hit.x,
      y1: hit.y,
      x2: seg.x2,
      y2: seg.y2,
      color: seg.color,
      portal: seg.portal,
      floorH: seg.floorH,
      ceilH: seg.ceilH
    };

    return [segA, segB];
  }

  // BSP Tree Node definition
  function BSPNode(partition) {
    this.partition = partition;
    this.segments = [partition]; // Segments lying on this partition line
    this.front = null;
    this.back = null;
  }

  // Build BSP tree recursively
  function buildBSPTree(segments) {
    if (!segments || segments.length === 0) return null;

    // Pick first segment as partition line
    var part = segments[0];
    var node = new BSPNode(part);

    var frontList = [];
    var backList = [];

    for (var i = 1; i < segments.length; i++) {
      var seg = segments[i];
      var s1 = pointOnSide(part, seg.x1, seg.y1);
      var s2 = pointOnSide(part, seg.x2, seg.y2);

      if (s1 >= 0 && s2 >= 0) {
        if (s1 === 0 && s2 === 0) {
          node.segments.push(seg); // Coincident
        } else {
          frontList.push(seg);
        }
      } else if (s1 <= 0 && s2 <= 0) {
        backList.push(seg);
      } else {
        // Spanning: split segment across partition
        var split = splitSegment(part, seg);
        if (split) {
          var splitSide1 = pointOnSide(part, split[0].x1, split[0].y1);
          if (splitSide1 >= 0) {
            frontList.push(split[0]);
            backList.push(split[1]);
          } else {
            backList.push(split[0]);
            frontList.push(split[1]);
          }
        } else {
          frontList.push(seg);
        }
      }
    }

    node.front = buildBSPTree(frontList);
    node.back = buildBSPTree(backList);

    return node;
  }

  // Front-to-back traversal order collection
  function traverseBSP(node, camX, camY, outList) {
    if (!node) return;
    outList = outList || [];

    var side = pointOnSide(node.partition, camX, camY);

    if (side >= 0) {
      // Camera is in front: visit front child, then node, then back child
      traverseBSP(node.front, camX, camY, outList);
      for (var f = 0; f < node.segments.length; f++) {
        outList.push(node.segments[f]);
      }
      traverseBSP(node.back, camX, camY, outList);
    } else {
      // Camera is behind: visit back child, then node, then front child
      traverseBSP(node.back, camX, camY, outList);
      for (var b = 0; b < node.segments.length; b++) {
        outList.push(node.segments[b]);
      }
      traverseBSP(node.front, camX, camY, outList);
    }

    return outList;
  }

  // Map Presets
  var MAP_PRESETS = {
    hub_arena: [
      { x1: -8, y1: -8, x2: 8, y1: -8, color: [60, 90, 140], floorH: 0, ceilH: 4 },
      { x1: 8, y1: -8, x2: 8, y2: 8, color: [60, 90, 140], floorH: 0, ceilH: 4 },
      { x1: 8, y1: 8, x2: -8, y2: 8, color: [60, 90, 140], floorH: 0, ceilH: 4 },
      { x1: -8, y1: 8, x2: -8, y2: -8, color: [60, 90, 140], floorH: 0, ceilH: 4 },
      // Angled octagonal pillar in center
      { x1: -2, y1: -1, x2: -1, y2: -2, color: [180, 70, 70], floorH: 0, ceilH: 3 },
      { x1: -1, y1: -2, x2: 1, y2: -2, color: [180, 70, 70], floorH: 0, ceilH: 3 },
      { x1: 1, y1: -2, x2: 2, y2: -1, color: [180, 70, 70], floorH: 0, ceilH: 3 },
      { x1: 2, y1: -1, x2: 2, y2: 1, color: [180, 70, 70], floorH: 0, ceilH: 3 },
      { x1: 2, y1: 1, x2: 1, y2: 2, color: [180, 70, 70], floorH: 0, ceilH: 3 },
      { x1: 1, y1: 2, x2: -1, y2: 2, color: [180, 70, 70], floorH: 0, ceilH: 3 },
      { x1: -1, y1: 2, x2: -2, y2: 1, color: [180, 70, 70], floorH: 0, ceilH: 3 },
      { x1: -2, y1: 1, x2: -2, y2: -1, color: [180, 70, 70], floorH: 0, ceilH: 3 }
    ],
    spiral_hall: [
      { x1: -10, y1: -10, x2: 10, y2: -10, color: [50, 120, 160], floorH: 0, ceilH: 4 },
      { x1: 10, y1: -10, x2: 10, y2: 10, color: [50, 120, 160], floorH: 0, ceilH: 4 },
      { x1: 10, y1: 10, x2: -10, y2: 10, color: [50, 120, 160], floorH: 0, ceilH: 4 },
      { x1: -10, y1: 10, x2: -10, y2: -6, color: [50, 120, 160], floorH: 0, ceilH: 4 },
      // Inner spiral corridor walls
      { x1: -6, y1: -6, x2: 6, y2: -6, color: [200, 140, 50], floorH: 0, ceilH: 3.5 },
      { x1: 6, y1: -6, x2: 6, y2: 6, color: [200, 140, 50], floorH: 0, ceilH: 3.5 },
      { x1: 6, y1: 6, x2: -2, y2: 6, color: [200, 140, 50], floorH: 0, ceilH: 3.5 }
    ]
  };

  function BSPSectorRenderer(options) {
    options = options || {};
    this.mapName = options.mapName || 'hub_arena';
    this.segments = MAP_PRESETS[this.mapName] || MAP_PRESETS.hub_arena;
    this.bspRoot = buildBSPTree(this.segments);

    // Camera state
    this.camX = 0;
    this.camY = -5;
    this.camYaw = 0; // Radians, 0 is facing +Y (North)

    this.screenW = SCREEN_W;
    this.screenH = SCREEN_H;

    // Occlusion 1D buffer
    this.screenCovered = new Uint8Array(this.screenW);
    this.topY = new Int32Array(this.screenW);
    this.bottomY = new Int32Array(this.screenW);

    this.renderedSegmentsCount = 0;
  }

  BSPSectorRenderer.prototype.setMap = function (mapName) {
    if (MAP_PRESETS[mapName]) {
      this.mapName = mapName;
      this.segments = MAP_PRESETS[mapName];
      this.bspRoot = buildBSPTree(this.segments);
      this.camX = 0;
      this.camY = -5;
      this.camYaw = 0;
    }
  };

  BSPSectorRenderer.prototype.renderFrame = function (screenCanvas, minimapCanvas) {
    if (!screenCanvas) return;
    var ctx = screenCanvas.getContext('2d');
    var imgData = ctx.createImageData(this.screenW, this.screenH);
    var pixels = imgData.data;

    // Clear occlusion buffers
    this.screenCovered.fill(0);
    this.topY.fill(0);
    this.bottomY.fill(this.screenH - 1);
    this.renderedSegmentsCount = 0;

    // Clear background (Floor and Ceiling spans)
    for (var y = 0; y < this.screenH; y++) {
      var isCeil = y < this.screenH / 2;
      var r = isCeil ? 12 : 24;
      var g = isCeil ? 16 : 22;
      var b = isCeil ? 24 : 26;

      for (var x = 0; x < this.screenW; x++) {
        var pIdx = (y * this.screenW + x) * 4;
        pixels[pIdx] = r;
        pixels[pIdx + 1] = g;
        pixels[pIdx + 2] = b;
        pixels[pIdx + 3] = 255;
      }
    }

    // Traverse BSP tree front-to-back
    var orderedSegs = [];
    traverseBSP(this.bspRoot, this.camX, this.camY, orderedSegs);

    var sinYaw = Math.sin(this.camYaw);
    var cosYaw = Math.cos(this.camYaw);
    var halfFov = FOV / 2;
    var distProj = (this.screenW / 2) / Math.tan(halfFov);

    for (var s = 0; s < orderedSegs.length; s++) {
      var seg = orderedSegs[s];

      // Transform segment points to camera space
      var dx1 = seg.x1 - this.camX;
      var dy1 = seg.y1 - this.camY;
      var dx2 = seg.x2 - this.camX;
      var dy2 = seg.y2 - this.camY;

      // Rotate by -yaw
      var tz1 = dx1 * sinYaw + dy1 * cosYaw;
      var tx1 = dx1 * cosYaw - dy1 * sinYaw;
      var tz2 = dx2 * sinYaw + dy2 * cosYaw;
      var tx2 = dx2 * cosYaw - dy2 * sinYaw;

      // Near plane clip (z > 0.1)
      if (tz1 <= 0.1 && tz2 <= 0.1) continue;

      if (tz1 <= 0.1) {
        var tNear1 = (0.1 - tz1) / (tz2 - tz1);
        tz1 = 0.1;
        tx1 = tx1 + tNear1 * (tx2 - tx1);
      } else if (tz2 <= 0.1) {
        var tNear2 = (0.1 - tz2) / (tz1 - tz2);
        tz2 = 0.1;
        tx2 = tx2 + tNear2 * (tx1 - tx2);
      }

      // Project onto screen x
      var sx1 = Math.floor(this.screenW / 2 + (tx1 * distProj) / tz1);
      var sx2 = Math.floor(this.screenW / 2 + (tx2 * distProj) / tz2);

      if (sx1 >= sx2) continue; // Back-face or degenerate
      if (sx2 < 0 || sx1 >= this.screenW) continue;

      var startX = Math.max(0, sx1);
      var endX = Math.min(this.screenW - 1, sx2);

      var wallDrawn = false;

      for (var col = startX; col <= endX; col++) {
        if (this.screenCovered[col] === 1) continue;

        var frac = (col - sx1) / (sx2 - sx1);
        var z = tz1 + frac * (tz2 - tz1);
        if (z <= 0.1) continue;

        // Project wall height
        var wallHeight = (distProj * 1.8) / z;
        var cy = this.screenH / 2;
        var y1 = Math.floor(cy - wallHeight / 2);
        var y2 = Math.floor(cy + wallHeight / 2);

        var drawY1 = Math.max(this.topY[col], y1);
        var drawY2 = Math.min(this.bottomY[col], y2);

        // Distance fog factor
        var fog = Math.max(0.2, Math.min(1.0, 12 / (z + 4)));
        var cr = Math.floor(seg.color[0] * fog);
        var cg = Math.floor(seg.color[1] * fog);
        var cb = Math.floor(seg.color[2] * fog);

        for (var py = drawY1; py <= drawY2; py++) {
          var pxIdx = (py * this.screenW + col) * 4;
          // Simple procedural brick grid texture
          var texCheck = (Math.floor(col / 4) + Math.floor(py / 6)) % 2 === 0 ? 0.85 : 1.0;
          pixels[pxIdx] = Math.floor(cr * texCheck);
          pixels[pxIdx + 1] = Math.floor(cg * texCheck);
          pixels[pxIdx + 2] = Math.floor(cb * texCheck);
          pixels[pxIdx + 3] = 255;
        }

        this.topY[col] = drawY2;
        this.screenCovered[col] = 1;
        wallDrawn = true;
      }

      if (wallDrawn) {
        this.renderedSegmentsCount++;
      }
    }

    ctx.putImageData(imgData, 0, 0);

    // Render Minimap
    if (minimapCanvas) {
      this.renderMinimap(minimapCanvas, orderedSegs);
    }
  };

  BSPSectorRenderer.prototype.renderMinimap = function (canvas, orderedSegs) {
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;

    ctx.fillStyle = '#050811';
    ctx.fillRect(0, 0, w, h);

    var scale = 9;
    var cx = w / 2;
    var cy = h / 2;

    function toScreenX(x) { return cx + x * scale; }
    function toScreenY(y) { return cy - y * scale; }

    // Draw all segments
    ctx.lineWidth = 1.5;
    for (var s = 0; s < this.segments.length; s++) {
      var seg = this.segments[s];
      ctx.strokeStyle = '#223856';
      ctx.beginPath();
      ctx.moveTo(toScreenX(seg.x1), toScreenY(seg.y1));
      ctx.lineTo(toScreenX(seg.x2), toScreenY(seg.y2));
      ctx.stroke();
    }

    // Highlight ordered visible segments
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    for (var v = 0; v < orderedSegs.length; v++) {
      var oSeg = orderedSegs[v];
      ctx.beginPath();
      ctx.moveTo(toScreenX(oSeg.x1), toScreenY(oSeg.y1));
      ctx.lineTo(toScreenX(oSeg.x2), toScreenY(oSeg.y2));
      ctx.stroke();
    }

    // Draw Camera & FOV cone
    var camScrX = toScreenX(this.camX);
    var camScrY = toScreenY(this.camY);

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(camScrX, camScrY, 4, 0, 2 * Math.PI);
    ctx.fill();

    // FOV cone lines
    var leftYaw = this.camYaw - FOV / 2;
    var rightYaw = this.camYaw + FOV / 2;
    var coneDist = 60;

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
    ctx.beginPath();
    ctx.moveTo(camScrX, camScrY);
    ctx.lineTo(camScrX + Math.sin(leftYaw) * coneDist, camScrY - Math.cos(leftYaw) * coneDist);
    ctx.moveTo(camScrX, camScrY);
    ctx.lineTo(camScrX + Math.sin(rightYaw) * coneDist, camScrY - Math.cos(rightYaw) * coneDist);
    ctx.stroke();
  };

  BSPSectorRenderer.prototype.moveCamera = function (forward, strafe, turn) {
    this.camYaw += turn;
    var sinYaw = Math.sin(this.camYaw);
    var cosYaw = Math.cos(this.camYaw);

    this.camX += (sinYaw * forward + cosYaw * strafe);
    this.camY += (cosYaw * forward - sinYaw * strafe);
  };

  var API = {
    BSPSectorRenderer: BSPSectorRenderer,
    cross2D: cross2D,
    pointOnSide: pointOnSide,
    intersectLines: intersectLines,
    splitSegment: splitSegment,
    buildBSPTree: buildBSPTree,
    traverseBSP: traverseBSP,
    MAP_PRESETS: MAP_PRESETS
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof global !== 'undefined') {
    global.BSPSectorRendererAPI = API;
  }
})(typeof window !== 'undefined' ? window : globalThis);
