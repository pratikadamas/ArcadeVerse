/**
 * Procedural 2D Animated Truchet Arcs & Geometric Weaving Pattern Canvas
 * Quarter-circle arcs, diagonal mazes, cross-over weaves, wave rotation animation, and SVG export.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TruchetTiles = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function generateTileGrid(cols, rows, seed) {
    seed = (seed !== undefined) ? seed : 12345;
    var grid = [];

    for (var r = 0; r < rows; r++) {
      var row = [];
      for (var c = 0; c < cols; c++) {
        var hash = Math.sin(r * 37.1 + c * 59.3 + seed) * 43758.5453;
        var rand = hash - Math.floor(hash);
        var orientation = Math.floor(rand * 4); // 0, 1, 2, 3
        row.push({
          r: r,
          c: c,
          baseOrientation: orientation,
          currentAngle: orientation * (Math.PI / 2)
        });
      }
      grid.push(row);
    }
    return grid;
  }

  function renderQuarterArcsTile(ctx, x, y, size, angle) {
    var half = size / 2;
    var cx = x + half;
    var cy = y + half;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.translate(-half, -half);

    ctx.beginPath();
    // Arc 1: Top-Left
    ctx.arc(0, 0, half, 0, Math.PI / 2);
    // Arc 2: Bottom-Right
    ctx.arc(size, size, half, Math.PI, Math.PI * 1.5);
    ctx.stroke();

    ctx.restore();
  }

  function renderDiagonalMazeTile(ctx, x, y, size, angle) {
    var half = size / 2;
    ctx.save();
    ctx.translate(x + half, y + half);
    ctx.rotate(angle);

    ctx.beginPath();
    ctx.moveTo(-half, -half);
    ctx.lineTo(half, half);
    ctx.stroke();

    ctx.restore();
  }

  function renderWeaveTile(ctx, x, y, size, angle) {
    var half = size / 2;
    ctx.save();
    ctx.translate(x + half, y + half);
    ctx.rotate(angle);

    // Cross weave with under/over gap
    ctx.beginPath();
    ctx.moveTo(-half, 0);
    ctx.lineTo(half, 0);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, -half);
    ctx.lineTo(0, -8);
    ctx.moveTo(0, 8);
    ctx.lineTo(0, half);
    ctx.stroke();

    ctx.restore();
  }

  function exportTruchetSvg(grid, cols, rows, tileSize, variant, strokeColor) {
    strokeColor = strokeColor || '#a855f7';
    var width = cols * tileSize;
    var height = rows * tileSize;
    var half = tileSize / 2;

    var svgLines = [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + width + ' ' + height + '" width="' + width + '" height="' + height + '">',
      '  <rect width="' + width + '" height="' + height + '" fill="#07090e"/>',
      '  <g fill="none" stroke="' + strokeColor + '" stroke-width="4" stroke-linecap="round">'
    ];

    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var tile = grid[r][c];
        var x = c * tileSize;
        var y = r * tileSize;
        var rot = (tile.baseOrientation * 90);

        svgLines.push('    <g transform="translate(' + (x + half) + ',' + (y + half) + ') rotate(' + rot + ') translate(' + (-half) + ',' + (-half) + ')">');

        if (variant === 'diagonal') {
          svgLines.push('      <line x1="0" y1="0" x2="' + tileSize + '" y2="' + tileSize + '"/>');
        } else if (variant === 'weave') {
          svgLines.push('      <line x1="0" y1="' + half + '" x2="' + tileSize + '" y2="' + half + '"/>');
          svgLines.push('      <line x1="' + half + '" y1="0" x2="' + half + '" y2="' + (half - 8) + '"/>');
          svgLines.push('      <line x1="' + half + '" y1="' + (half + 8) + '" x2="' + half + '" y2="' + tileSize + '"/>');
        } else {
          // Quarter Arcs
          svgLines.push('      <path d="M ' + half + ' 0 A ' + half + ' ' + half + ' 0 0 1 0 ' + half + '"/>');
          svgLines.push('      <path d="M ' + tileSize + ' ' + half + ' A ' + half + ' ' + half + ' 0 0 1 ' + half + ' ' + tileSize + '"/>');
        }

        svgLines.push('    </g>');
      }
    }

    svgLines.push('  </g>');
    svgLines.push('</svg>');
    return svgLines.join('\n');
  }

  function TruchetStudio(options) {
    this.options = Object.assign({
      cols: 10,
      rows: 10,
      variant: 'arcs', // arcs, diagonal, weave
      wave: 'ripple',  // ripple, flip, static
      speed: 1.0,
      seed: 4242,
      container: null
    }, options);

    this.grid = generateTileGrid(this.options.cols, this.options.rows, this.options.seed);
    this.time = 0;
    this.isRunning = true;
    this.animationId = null;

    if (this.options.container && typeof document !== 'undefined') {
      this.initDom();
    }
  }

  TruchetStudio.prototype.step = function (dt) {
    dt = dt || 0.016;
    this.time += dt * this.options.speed;

    var cols = this.options.cols;
    var rows = this.options.rows;
    var cx = cols / 2;
    var cy = rows / 2;

    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var tile = this.grid[r][c];

        if (this.options.wave === 'ripple') {
          var dist = Math.sqrt((r - cy) * (r - cy) + (c - cx) * (c - cx));
          var waveOffset = Math.sin(this.time * 2.0 - dist * 0.8);
          tile.currentAngle = tile.baseOrientation * (Math.PI / 2) + waveOffset * (Math.PI / 2);
        } else if (this.options.wave === 'flip') {
          var flipCycle = Math.floor(this.time + (r * 0.3 + c * 0.2));
          tile.currentAngle = (tile.baseOrientation + flipCycle) * (Math.PI / 2);
        } else {
          // Static
          tile.currentAngle = tile.baseOrientation * (Math.PI / 2);
        }
      }
    }
  };

  TruchetStudio.prototype.draw = function () {
    if (!this.ctx || !this.canvas) return;

    var ctx = this.ctx;
    var w = this.canvas.width;
    var h = this.canvas.height;
    var cols = this.options.cols;
    var rows = this.options.rows;
    var tileSize = w / cols;

    ctx.fillStyle = '#07090e';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';

    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var tile = this.grid[r][c];
        var x = c * tileSize;
        var y = r * tileSize;

        if (this.options.variant === 'diagonal') {
          renderDiagonalMazeTile(ctx, x, y, tileSize, tile.currentAngle);
        } else if (this.options.variant === 'weave') {
          renderWeaveTile(ctx, x, y, tileSize, tile.currentAngle);
        } else {
          renderQuarterArcsTile(ctx, x, y, tileSize, tile.currentAngle);
        }
      }
    }
  };

  TruchetStudio.prototype.start = function () {
    this.isRunning = true;
    var self = this;
    function loop() {
      if (self.isRunning) {
        self.step();
        self.draw();
      }
      self.animationId = requestAnimationFrame(loop);
    }
    this.animationId = requestAnimationFrame(loop);
  };

  TruchetStudio.prototype.initDom = function () {
    var c = this.options.container;
    c.innerHTML = [
      '<div class="truchet-container">',
      '  <div class="truchet-header">',
      '    <h2>Animated Truchet Geometric Weaving Studio</h2>',
      '    <span class="truchet-badge">Kinetic Geometry</span>',
      '  </div>',
      '  <div class="truchet-layout">',
      '    <div class="truchet-canvas-wrapper">',
      '      <canvas class="truchet-canvas" width="600" height="600"></canvas>',
      '    </div>',
      '    <div class="truchet-controls">',
      '      <div class="truchet-group">',
      '        <label>Tile Variant</label>',
      '        <div class="variant-grid">',
      '          <button class="variant-btn active" data-variant="arcs">Quarter Arcs</button>',
      '          <button class="variant-btn" data-variant="diagonal">Diagonal Maze</button>',
      '          <button class="variant-btn" data-variant="weave">Cross Weave</button>',
      '        </div>',
      '      </div>',
      '      <div class="truchet-group">',
      '        <label>Animation Wave</label>',
      '        <div class="variant-grid">',
      '          <button class="variant-btn active" data-wave="ripple">Radial Ripple</button>',
      '          <button class="variant-btn" data-wave="flip">Random Flip</button>',
      '          <button class="variant-btn" data-wave="static">Static</button>',
      '        </div>',
      '      </div>',
      '      <div class="truchet-group">',
      '        <label>Animation Speed: <span class="val" id="truchet-val-speed">1.0x</span></label>',
      '        <input type="range" class="truchet-range" id="truchet-input-speed" min="0.2" max="3.0" step="0.1" value="1.0">',
      '      </div>',
      '      <div class="truchet-actions">',
      '        <button class="truchet-btn truchet-btn-primary" id="truchet-btn-toggle">Pause</button>',
      '        <button class="truchet-btn truchet-btn-secondary" id="truchet-btn-mutate">Randomize</button>',
      '        <button class="truchet-btn truchet-btn-export" id="truchet-btn-export">Export SVG</button>',
      '      </div>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join('\n');

    this.canvas = c.querySelector('.truchet-canvas');
    this.ctx = this.canvas.getContext('2d');

    var self = this;
    var btnToggle = c.querySelector('#truchet-btn-toggle');
    var btnMutate = c.querySelector('#truchet-btn-mutate');
    var btnExport = c.querySelector('#truchet-btn-export');
    var inputSpeed = c.querySelector('#truchet-input-speed');
    var valSpeed = c.querySelector('#truchet-val-speed');
    var variantBtns = c.querySelectorAll('[data-variant]');
    var waveBtns = c.querySelectorAll('[data-wave]');

    btnToggle.addEventListener('click', function () {
      self.isRunning = !self.isRunning;
      btnToggle.textContent = self.isRunning ? 'Pause' : 'Play';
    });

    btnMutate.addEventListener('click', function () {
      self.options.seed = Math.floor(Math.random() * 100000);
      self.grid = generateTileGrid(self.options.cols, self.options.rows, self.options.seed);
    });

    inputSpeed.addEventListener('input', function () {
      self.options.speed = parseFloat(inputSpeed.value);
      valSpeed.textContent = self.options.speed.toFixed(1) + 'x';
    });

    btnExport.addEventListener('click', function () {
      var svgStr = exportTruchetSvg(self.grid, self.options.cols, self.options.rows, 60, self.options.variant, '#a855f7');
      var blob = new Blob([svgStr], { type: 'image/svg+xml' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'truchet-pattern.svg';
      a.click();
      URL.revokeObjectURL(url);
    });

    variantBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        variantBtns.forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        self.options.variant = btn.dataset.variant;
      });
    });

    waveBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        waveBtns.forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        self.options.wave = btn.dataset.wave;
      });
    });

    this.start();
  };

  return {
    generateTileGrid: generateTileGrid,
    exportTruchetSvg: exportTruchetSvg,
    TruchetStudio: TruchetStudio
  };
});
