/**
 * Position-Based Dynamics Tearable Cloth Wind Tunnel
 * Verlet prediction, Gauss-Seidel distance constraints (structural, shear and
 * bending), pin anchors, mouse slicing, gusting wind and aerodynamic drag.
 * Pure Vanilla JS, 2D Canvas, no dependencies.
 */
(function(root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PBDClothMesh = factory();
  }
}(typeof self !== 'undefined' ? self : this, function() {
  'use strict';

  const DEFAULTS = {
    columns: 30,
    rows: 20,
    spacing: 18,
    originX: 160,
    originY: 40,
    gravity: 600,
    wind: 220,
    gust: 0.5,
    drag: 1.5,
    damping: 0.995,
    iterations: 5,
    tearRatio: 2.4
  };

  const STIFFNESS = { structural: 1, shear: 0.12, bend: 0.05 };

  /** Distance between segments ab and cd crossing: true when they intersect. */
  function segmentsIntersect(a, b, c, d) {
    const side = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    const first = side(a, b, c);
    const second = side(a, b, d);
    const third = side(c, d, a);
    const fourth = side(c, d, b);
    return first * second < 0 && third * fourth < 0;
  }

  class Cloth {
    constructor(options) {
      this.options = Object.assign({}, DEFAULTS, options);
      this.reset();
    }

    reset() {
      const { columns, rows, spacing, originX, originY } = this.options;
      this.points = [];
      this.links = [];
      this.time = 0;
      this.torn = 0;
      for (let row = 0; row < rows; row += 1) {
        for (let column = 0; column < columns; column += 1) {
          const x = originX + column * spacing;
          const y = originY + row * spacing;
          this.points.push({ x, y, px: x, py: y, pinned: false });
        }
      }
      const link = (a, b, type) => {
        const length = Math.hypot(this.points[b].x - this.points[a].x, this.points[b].y - this.points[a].y);
        this.links.push({ a, b, type, length, stress: 1, broken: false });
      };
      for (let row = 0; row < rows; row += 1) {
        for (let column = 0; column < columns; column += 1) {
          const id = this.index(column, row);
          if (column + 1 < columns) link(id, id + 1, 'structural');
          if (row + 1 < rows) link(id, id + columns, 'structural');
          if (column + 1 < columns && row + 1 < rows) {
            link(id, id + columns + 1, 'shear');
            link(id + 1, id + columns, 'shear');
          }
          if (column + 2 < columns) link(id, id + 2, 'bend');
          if (row + 2 < rows) link(id, id + 2 * columns, 'bend');
        }
      }
      // Anchor every fourth point of the top edge plus the right-hand corner.
      for (let column = 0; column < columns; column += 4) this.points[this.index(column, 0)].pinned = true;
      this.points[this.index(columns - 1, 0)].pinned = true;
    }

    index(column, row) {
      return row * this.options.columns + column;
    }

    /** Wind speed varies over time and across the sheet, so gusts ripple. */
    windAt(x, y) {
      const { wind, gust } = this.options;
      const wave = Math.sin(this.time * 2.3 + y * 0.02) * Math.sin(this.time * 0.9 + x * 0.011);
      return {
        x: wind * (1 + gust * wave),
        y: wind * gust * 0.25 * Math.sin(this.time * 3.1 + x * 0.03)
      };
    }

    step(dt) {
      if (!(dt > 0)) return;
      const { gravity, damping, drag, iterations } = this.options;
      const delta = Math.min(dt, 1 / 30);
      this.time += delta;
      for (const point of this.points) {
        if (point.pinned) {
          point.px = point.x;
          point.py = point.y;
          continue;
        }
        const vx = (point.x - point.px) * damping;
        const vy = (point.y - point.py) * damping;
        const air = this.windAt(point.x, point.y);
        // Drag pulls the point velocity towards the local air velocity.
        const blend = Math.min(1, drag * delta);
        point.px = point.x;
        point.py = point.y;
        point.x += vx + (air.x * delta - vx) * blend;
        point.y += vy + (air.y * delta - vy) * blend + gravity * delta * delta;
      }
      for (let pass = 0; pass < iterations; pass += 1) this.solve();
      this.tearOverstretched();
    }

    /** One Gauss-Seidel sweep: each correction is visible to the next link. */
    solve() {
      for (const link of this.links) {
        if (link.broken) continue;
        const a = this.points[link.a];
        const b = this.points[link.b];
        const weightA = a.pinned ? 0 : 1;
        const weightB = b.pinned ? 0 : 1;
        const total = weightA + weightB;
        if (!total) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distance = Math.hypot(dx, dy);
        if (distance < 1e-9) continue;
        const correction = ((distance - link.length) / distance) * STIFFNESS[link.type] / total;
        a.x += dx * correction * weightA;
        a.y += dy * correction * weightA;
        b.x -= dx * correction * weightB;
        b.y -= dy * correction * weightB;
      }
    }

    stretch(link) {
      const a = this.points[link.a];
      const b = this.points[link.b];
      return Math.hypot(b.x - a.x, b.y - a.y) / link.length;
    }

    tearOverstretched() {
      let count = 0;
      for (const link of this.links) {
        if (link.broken) continue;
        link.stress = this.stretch(link);
        if (link.stress > this.options.tearRatio) {
          this.breakLink(link);
          count += 1;
        }
      }
      if (count) this.dropOrphans();
      return count;
    }

    breakLink(link) {
      if (link.broken) return;
      link.broken = true;
      this.torn += 1;
    }

    /**
     * Shear and bending links must not bridge a tear, so drop any whose
     * supporting structural edges are gone.
     */
    dropOrphans() {
      const { columns } = this.options;
      const alive = new Set();
      const key = (a, b) => (a < b ? a + ':' + b : b + ':' + a);
      for (const link of this.links) {
        if (!link.broken && link.type === 'structural') alive.add(key(link.a, link.b));
      }
      const has = (a, b) => alive.has(key(a, b));
      for (const link of this.links) {
        if (link.broken || link.type === 'structural') continue;
        const ax = link.a % columns;
        const bx = link.b % columns;
        const ay = Math.floor(link.a / columns);
        const by = Math.floor(link.b / columns);
        let supported;
        if (link.type === 'bend') {
          const middle = (link.a + link.b) / 2;
          supported = has(link.a, middle) && has(middle, link.b);
        } else {
          const corner = ay * columns + bx;
          const other = by * columns + ax;
          supported = (has(link.a, corner) && has(corner, link.b)) ||
            (has(link.a, other) && has(other, link.b));
        }
        if (!supported) this.breakLink(link);
      }
    }

    /** Breaks every link crossed by the segment the pointer just travelled. */
    cut(from, to) {
      let count = 0;
      for (const link of this.links) {
        if (link.broken) continue;
        if (segmentsIntersect(from, to, this.points[link.a], this.points[link.b])) {
          this.breakLink(link);
          count += 1;
        }
      }
      if (count) this.dropOrphans();
      return count;
    }

    nearest(x, y, radius) {
      let found = -1;
      let best = radius;
      this.points.forEach((point, id) => {
        const distance = Math.hypot(point.x - x, point.y - y);
        if (distance <= best) {
          best = distance;
          found = id;
        }
      });
      return found;
    }

    togglePin(id) {
      const point = this.points[id];
      if (!point) return false;
      point.pinned = !point.pinned;
      point.px = point.x;
      point.py = point.y;
      return point.pinned;
    }

    move(id, x, y) {
      const point = this.points[id];
      if (!point) return;
      point.x = x;
      point.y = y;
    }

    activeLinks() {
      return this.links.filter((link) => !link.broken);
    }

    /** Average relative error of the structural links against rest length. */
    strain() {
      let sum = 0;
      let count = 0;
      for (const link of this.links) {
        if (link.broken || link.type !== 'structural') continue;
        sum += Math.abs(this.stretch(link) - 1);
        count += 1;
      }
      return count ? sum / count : 0;
    }
  }

  /** Blue when relaxed, through yellow, to red close to the tearing point. */
  function stressColor(stress, tearRatio) {
    const level = Math.max(0, Math.min(1, (stress - 1) / Math.max(0.01, tearRatio - 1)));
    const hue = Math.round(210 * (1 - level));
    return 'hsl(' + hue + ', 90%, 62%)';
  }

  function drawCloth(canvas, cloth) {
    const context = canvas.getContext('2d');
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.lineWidth = 1.2;
    for (const link of cloth.links) {
      if (link.broken || link.type !== 'structural') continue;
      const a = cloth.points[link.a];
      const b = cloth.points[link.b];
      context.strokeStyle = stressColor(link.stress, cloth.options.tearRatio);
      context.beginPath();
      context.moveTo(a.x, a.y);
      context.lineTo(b.x, b.y);
      context.stroke();
    }
    context.fillStyle = '#f8fafc';
    for (const point of cloth.points) {
      if (!point.pinned) continue;
      context.beginPath();
      context.arc(point.x, point.y, 4, 0, Math.PI * 2);
      context.fill();
    }
  }

  function createStudio(container) {
    const host = typeof container === 'string' ? document.querySelector(container) : container;
    if (!host) throw new Error('PBDClothMesh: container not found');
    const slider = (name, label, min, max, step) =>
      '<label>' + label + ' <input type="range" data-option="' + name + '" min="' + min +
      '" max="' + max + '" step="' + step + '" value="' + DEFAULTS[name] + '"></label>';
    host.innerHTML = [
      '<section class="pbd-studio">',
      '<h2 class="pbd-title">Cloth Wind Tunnel</h2>',
      '<div class="pbd-toolbar" role="radiogroup" aria-label="Pointer tool">',
      '<button type="button" data-tool="drag" role="radio" aria-checked="true">Drag</button>',
      '<button type="button" data-tool="cut" role="radio" aria-checked="false">Cut</button>',
      '<button type="button" data-tool="pin" role="radio" aria-checked="false">Pin</button>',
      '<button type="button" data-act="pause">Pause</button>',
      '<button type="button" data-act="reset">Reset cloth</button>',
      '</div>',
      '<div class="pbd-sliders">',
      slider('wind', 'Wind', -900, 900, 10),
      slider('gust', 'Gusts', 0, 1.5, 0.05),
      slider('drag', 'Drag', 0, 4, 0.1),
      slider('gravity', 'Gravity', 0, 1500, 20),
      slider('iterations', 'Solver passes', 1, 24, 1),
      slider('tearRatio', 'Tear threshold', 1.3, 5, 0.1),
      '</div>',
      '<canvas class="pbd-canvas" width="860" height="540" role="img" aria-label="Simulated cloth"></canvas>',
      '<p class="pbd-stats" role="status"></p>',
      '</section>'
    ].join('');

    const canvas = host.querySelector('.pbd-canvas');
    const stats = host.querySelector('.pbd-stats');
    const settings = {};
    let cloth = new Cloth(settings);
    let tool = 'drag';
    let paused = false;
    let held = -1;
    let heldPinned = false;
    let previous = null;
    let frame = null;
    let last = null;

    function position(event) {
      const box = canvas.getBoundingClientRect();
      return {
        x: (event.clientX - box.left) * (canvas.width / (box.width || canvas.width)),
        y: (event.clientY - box.top) * (canvas.height / (box.height || canvas.height))
      };
    }

    function render() {
      drawCloth(canvas, cloth);
      stats.textContent = 'Links ' + cloth.activeLinks().length + ', torn ' + cloth.torn +
        ', mean strain ' + (cloth.strain() * 100).toFixed(1) + '%';
    }

    function release() {
      if (held >= 0) cloth.points[held].pinned = heldPinned;
      held = -1;
      previous = null;
    }

    const onDown = (event) => {
      const at = position(event);
      previous = at;
      if (canvas.setPointerCapture) canvas.setPointerCapture(event.pointerId);
      if (tool === 'pin') {
        cloth.togglePin(cloth.nearest(at.x, at.y, 20));
        previous = null;
      } else if (tool === 'drag') {
        held = cloth.nearest(at.x, at.y, 30);
        if (held >= 0) {
          heldPinned = cloth.points[held].pinned;
          cloth.points[held].pinned = true;
        }
      }
      if (paused) render();
    };
    const onMove = (event) => {
      if (!previous) return;
      const at = position(event);
      if (tool === 'cut') cloth.cut(previous, at);
      else if (held >= 0) cloth.move(held, at.x, at.y);
      previous = at;
      if (paused) render();
    };

    const onClick = (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.dataset.tool) {
        release();
        tool = button.dataset.tool;
        host.querySelectorAll('[data-tool]').forEach((other) => {
          other.setAttribute('aria-checked', String(other === button));
        });
      } else if (button.dataset.act === 'pause') {
        paused = !paused;
        button.textContent = paused ? 'Resume' : 'Pause';
      } else if (button.dataset.act === 'reset') {
        release();
        cloth = new Cloth(settings);
        render();
      }
    };
    const onInput = (event) => {
      const name = event.target.dataset.option;
      if (!name) return;
      settings[name] = Number(event.target.value);
      cloth.options[name] = settings[name];
    };

    function tick(now) {
      const delta = last === null ? 1 / 60 : (now - last) / 1000;
      last = now;
      if (!paused) {
        cloth.step(delta);
        render();
      }
      frame = requestAnimationFrame(tick);
    }

    host.addEventListener('click', onClick);
    host.addEventListener('input', onInput);
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    render();
    if (typeof requestAnimationFrame === 'function') frame = requestAnimationFrame(tick);

    return {
      get cloth() { return cloth; },
      destroy() {
        if (frame !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
        host.removeEventListener('click', onClick);
        host.removeEventListener('input', onInput);
        host.innerHTML = '';
      }
    };
  }

  return { DEFAULTS, STIFFNESS, Cloth, segmentsIntersect, stressColor, createStudio };
}));
