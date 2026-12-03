/**
 * Interactive SVG Bezier Path & Snap-Grid Vector Icon Workbench
 * Anchor points, cubic Bezier handles (M, C, Z), snap-grid rounding, undo/redo history, clean SVG serialization.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SvgBezierWorkbench = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function snapCoordinate(val, gridSize, snapEnabled) {
    if (!snapEnabled) return Math.round(val * 10) / 10;
    var step = 1; // 1 unit in 24x24 / 32x32 viewbox
    return Math.round(val / step) * step;
  }

  function serializePathD(points, closed) {
    if (!points || points.length === 0) return '';
    var parts = [];

    // First point is Move (M)
    parts.push('M ' + points[0].x.toFixed(1) + ' ' + points[0].y.toFixed(1));

    // Subsequent points are Cubic Beziers (C cp1x cp1y cp2x cp2y x y)
    for (var i = 1; i < points.length; i++) {
      var prev = points[i - 1];
      var curr = points[i];

      var cp1 = prev.cp2 || { x: prev.x, y: prev.y };
      var cp2 = curr.cp1 || { x: curr.x, y: curr.y };

      parts.push(
        'C ' +
        cp1.x.toFixed(1) + ' ' + cp1.y.toFixed(1) + ' ' +
        cp2.x.toFixed(1) + ' ' + cp2.y.toFixed(1) + ' ' +
        curr.x.toFixed(1) + ' ' + curr.y.toFixed(1)
      );
    }

    if (closed && points.length > 2) {
      // Curve closing back to point 0
      var last = points[points.length - 1];
      var first = points[0];
      var lastCp1 = last.cp2 || { x: last.x, y: last.y };
      var firstCp2 = first.cp1 || { x: first.x, y: first.y };

      parts.push(
        'C ' +
        lastCp1.x.toFixed(1) + ' ' + lastCp1.y.toFixed(1) + ' ' +
        firstCp2.x.toFixed(1) + ' ' + firstCp2.y.toFixed(1) + ' ' +
        first.x.toFixed(1) + ' ' + first.y.toFixed(1)
      );
      parts.push('Z');
    }

    return parts.join(' ');
  }

  function generateSvgMarkup(points, closed, viewBoxSize, strokeColor, fillColor) {
    viewBoxSize = viewBoxSize || 24;
    strokeColor = strokeColor || '#38bdf8';
    fillColor = fillColor || 'none';

    var d = serializePathD(points, closed);
    return [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + viewBoxSize + ' ' + viewBoxSize + '" width="' + viewBoxSize + '" height="' + viewBoxSize + '">',
      '  <path d="' + d + '" fill="' + fillColor + '" stroke="' + strokeColor + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
      '</svg>'
    ].join('\n');
  }

  function SvgBezierWorkbench(options) {
    this.options = Object.assign({
      gridSize: 24, // 24x24 or 32x32
      snap: true,
      closed: true,
      strokeColor: '#38bdf8',
      fillColor: 'none',
      container: null
    }, options);

    this.points = [
      { x: 12, y: 3, cp1: { x: 12, y: 3 }, cp2: { x: 18, y: 3 } },
      { x: 21, y: 12, cp1: { x: 21, y: 7 }, cp2: { x: 21, y: 17 } },
      { x: 12, y: 21, cp1: { x: 17, y: 21 }, cp2: { x: 7, y: 21 } },
      { x: 3, y: 12, cp1: { x: 3, y: 17 }, cp2: { x: 3, y: 7 } }
    ];

    this.history = [];
    this.redoStack = [];
    this.selectedNode = null; // { pointIndex, type: 'anchor'|'cp1'|'cp2' }
    this.isDragging = false;

    if (this.options.container && typeof document !== 'undefined') {
      this.initDom();
    }
  }

  SvgBezierWorkbench.prototype.pushHistory = function () {
    this.history.push(JSON.parse(JSON.stringify(this.points)));
    this.redoStack = [];
    if (this.history.length > 50) this.history.shift();
  };

  SvgBezierWorkbench.prototype.undo = function () {
    if (this.history.length > 0) {
      this.redoStack.push(JSON.parse(JSON.stringify(this.points)));
      this.points = this.history.pop();
      this.render();
    }
  };

  SvgBezierWorkbench.prototype.redo = function () {
    if (this.redoStack.length > 0) {
      this.history.push(JSON.parse(JSON.stringify(this.points)));
      this.points = this.redoStack.pop();
      this.render();
    }
  };

  SvgBezierWorkbench.prototype.clear = function () {
    this.pushHistory();
    this.points = [];
    this.selectedNode = null;
    this.render();
  };

  SvgBezierWorkbench.prototype.render = function () {
    var d = serializePathD(this.points, this.options.closed);
    var svgCode = generateSvgMarkup(this.points, this.options.closed, this.options.gridSize, this.options.strokeColor, this.options.fillColor);

    if (this.codeSnippetEl) {
      this.codeSnippetEl.textContent = svgCode;
    }

    if (this.previewSvgEl) {
      this.previewSvgEl.innerHTML = '<path d="' + d + '" fill="' + this.options.fillColor + '" stroke="' + this.options.strokeColor + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>';
    }

    if (this.editorPathEl) {
      this.editorPathEl.setAttribute('d', d);
      this.editorPathEl.setAttribute('stroke', this.options.strokeColor);
      this.editorPathEl.setAttribute('fill', this.options.fillColor);
    }

    this.renderHandles();
  };

  SvgBezierWorkbench.prototype.renderHandles = function () {
    if (!this.handlesGroupEl) return;
    this.handlesGroupEl.innerHTML = '';

    var self = this;
    for (var i = 0; i < this.points.length; i++) {
      var pt = this.points[i];

      // Handle lines from anchor to control points
      if (pt.cp1) {
        var l1 = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        l1.setAttribute('x1', pt.x);
        l1.setAttribute('y1', pt.y);
        l1.setAttribute('x2', pt.cp1.x);
        l1.setAttribute('y2', pt.cp1.y);
        l1.setAttribute('stroke', '#64748b');
        l1.setAttribute('stroke-width', '0.5');
        self.handlesGroupEl.appendChild(l1);

        var c1 = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        c1.setAttribute('cx', pt.cp1.x);
        c1.setAttribute('cy', pt.cp1.y);
        c1.setAttribute('r', '0.8');
        c1.setAttribute('fill', '#f59e0b');
        c1.dataset.idx = i;
        c1.dataset.type = 'cp1';
        self.handlesGroupEl.appendChild(c1);
      }

      if (pt.cp2) {
        var l2 = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        l2.setAttribute('x1', pt.x);
        l2.setAttribute('y1', pt.y);
        l2.setAttribute('x2', pt.cp2.x);
        l2.setAttribute('y2', pt.cp2.y);
        l2.setAttribute('stroke', '#64748b');
        l2.setAttribute('stroke-width', '0.5');
        self.handlesGroupEl.appendChild(l2);

        var c2 = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        c2.setAttribute('cx', pt.cp2.x);
        c2.setAttribute('cy', pt.cp2.y);
        c2.setAttribute('r', '0.8');
        c2.setAttribute('fill', '#f59e0b');
        c2.dataset.idx = i;
        c2.dataset.type = 'cp2';
        self.handlesGroupEl.appendChild(c2);
      }

      // Main Anchor square node
      var rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('x', pt.x - 0.7);
      rect.setAttribute('y', pt.y - 0.7);
      rect.setAttribute('width', '1.4');
      rect.setAttribute('height', '1.4');
      rect.setAttribute('fill', '#38bdf8');
      rect.dataset.idx = i;
      rect.dataset.type = 'anchor';
      self.handlesGroupEl.appendChild(rect);
    }
  };

  SvgBezierWorkbench.prototype.initDom = function () {
    var c = this.options.container;
    var gs = this.options.gridSize;

    c.innerHTML = [
      '<div class="svg-workbench-container">',
      '  <div class="workbench-header">',
      '    <h2>SVG Bezier Path & Vector Icon Workbench</h2>',
      '    <span class="workbench-badge">Precision Vector Studio</span>',
      '  </div>',
      '  <div class="workbench-layout">',
      '    <div class="editor-viewport">',
      '      <svg class="editor-svg" viewBox="0 0 ' + gs + ' ' + gs + '">',
      '        <defs>',
      '          <pattern id="grid-pattern" width="1" height="1" patternUnits="userSpaceOnUse">',
      '            <rect width="1" height="1" fill="none" stroke="#1e293b" stroke-width="0.08"/>',
      '          </pattern>',
      '        </defs>',
      '        <rect width="' + gs + '" height="' + gs + '" fill="url(#grid-pattern)"/>',
      '        <path id="editor-active-path"/>',
      '        <g id="editor-handles-group"></g>',
      '      </svg>',
      '    </div>',
      '    <div class="workbench-sidebar">',
      '      <div class="sidebar-panel">',
      '        <div class="preview-box">',
      '          <div class="preview-svg-wrap">',
      '            <svg class="preview-svg" viewBox="0 0 ' + gs + ' ' + gs + '" id="preview-svg"></svg>',
      '          </div>',
      '          <div class="preview-info">',
      '            <div class="preview-title">1:1 Icon Preview</div>',
      '            <div class="preview-meta">' + gs + 'x' + gs + ' Pixel Grid</div>',
      '          </div>',
      '        </div>',
      '        <div class="code-output-area">',
      '          <label>SVG Markup</label>',
      '          <pre class="code-snippet" id="svg-code-output"></pre>',
      '        </div>',
      '        <div class="workbench-actions">',
      '          <button class="workbench-btn workbench-btn-secondary" id="wb-btn-undo">Undo</button>',
      '          <button class="workbench-btn workbench-btn-secondary" id="wb-btn-redo">Redo</button>',
      '          <button class="workbench-btn workbench-btn-secondary" id="wb-btn-clear">Clear</button>',
      '          <button class="workbench-btn workbench-btn-primary" id="wb-btn-copy">Copy SVG</button>',
      '        </div>',
      '      </div>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join('\n');

    this.editorSvgEl = c.querySelector('.editor-svg');
    this.editorPathEl = c.querySelector('#editor-active-path');
    this.handlesGroupEl = c.querySelector('#editor-handles-group');
    this.previewSvgEl = c.querySelector('#preview-svg');
    this.codeSnippetEl = c.querySelector('#svg-code-output');

    var self = this;
    var btnUndo = c.querySelector('#wb-btn-undo');
    var btnRedo = c.querySelector('#wb-btn-redo');
    var btnClear = c.querySelector('#wb-btn-clear');
    var btnCopy = c.querySelector('#wb-btn-copy');

    btnUndo.addEventListener('click', function () { self.undo(); });
    btnRedo.addEventListener('click', function () { self.redo(); });
    btnClear.addEventListener('click', function () { self.clear(); });
    btnCopy.addEventListener('click', function () {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        navigator.clipboard.writeText(self.codeSnippetEl.textContent);
        btnCopy.textContent = 'Copied!';
        setTimeout(function () { btnCopy.textContent = 'Copy SVG'; }, 1500);
      }
    });

    // Handle mouse dragging and point placement
    this.editorSvgEl.addEventListener('mousedown', function (e) {
      var target = e.target;
      if (target.dataset && target.dataset.type) {
        self.pushHistory();
        self.isDragging = true;
        self.selectedNode = {
          idx: parseInt(target.dataset.idx, 10),
          type: target.dataset.type
        };
      } else {
        // Add new anchor point
        var pt = self.getSvgCoords(e);
        self.pushHistory();
        self.points.push({
          x: pt.x,
          y: pt.y,
          cp1: { x: pt.x - 2, y: pt.y },
          cp2: { x: pt.x + 2, y: pt.y }
        });
        self.render();
      }
    });

    window.addEventListener('mousemove', function (e) {
      if (self.isDragging && self.selectedNode) {
        var pt = self.getSvgCoords(e);
        var p = self.points[self.selectedNode.idx];
        if (!p) return;

        if (self.selectedNode.type === 'anchor') {
          var dx = pt.x - p.x;
          var dy = pt.y - p.y;
          p.x = pt.x;
          p.y = pt.y;
          if (p.cp1) { p.cp1.x += dx; p.cp1.y += dy; }
          if (p.cp2) { p.cp2.x += dx; p.cp2.y += dy; }
        } else if (self.selectedNode.type === 'cp1') {
          p.cp1 = { x: pt.x, y: pt.y };
        } else if (self.selectedNode.type === 'cp2') {
          p.cp2 = { x: pt.x, y: pt.y };
        }

        self.render();
      }
    });

    window.addEventListener('mouseup', function () {
      self.isDragging = false;
      self.selectedNode = null;
    });

    this.render();
  };

  SvgBezierWorkbench.prototype.getSvgCoords = function (e) {
    var rect = this.editorSvgEl.getBoundingClientRect();
    var rawX = ((e.clientX - rect.left) / rect.width) * this.options.gridSize;
    var rawY = ((e.clientY - rect.top) / rect.height) * this.options.gridSize;
    return {
      x: snapCoordinate(rawX, this.options.gridSize, this.options.snap),
      y: snapCoordinate(rawY, this.options.gridSize, this.options.snap)
    };
  };

  return {
    snapCoordinate: snapCoordinate,
    serializePathD: serializePathD,
    generateSvgMarkup: generateSvgMarkup,
    SvgBezierWorkbench: SvgBezierWorkbench
  };
});
