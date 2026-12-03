/**
 * Prism Foundry - Dichroic Beam Splitting & Additive Color Mixing Lab Game
 * Exact 2D ray-segment tracer with RGB channel bitmasks (R=1, G=2, B=4),
 * 45/90-degree mirrors, dichroic splitters, wavelength filters, and 14 puzzle stages.
 */

class OpticalRayTracer {
  /**
   * Traces all light ray paths across grid with infinite-loop prevention
   */
  static traceBeams(sources, components, receivers, cols = 12, rows = 9) {
    const activeSegments = [];
    // Queue of ray segments: { x, y, dx, dy, colorMask, bouncesLeft }
    // colorMask: 1 = Red, 2 = Green, 4 = Blue, 7 = White
    const queue = [];

    sources.forEach(src => {
      queue.push({
        x: src.x,
        y: src.y,
        dx: src.dx,
        dy: src.dy,
        colorMask: src.colorMask,
        bouncesLeft: 30
      });
    });

    receivers.forEach(r => r.energizedColor = 0);

    let maxSteps = 150;
    while (queue.length > 0 && maxSteps-- > 0) {
      const ray = queue.shift();
      if (ray.colorMask === 0 || ray.bouncesLeft <= 0) continue;

      let curX = ray.x;
      let curY = ray.y;
      let nextX = curX + ray.dx * 60;
      let nextY = curY + ray.dy * 60;

      // Check boundary clamp
      if (nextX < 0 || nextX > cols * 60 || nextY < 0 || nextY > rows * 60) {
        activeSegments.push({ x1: curX, y1: curY, x2: nextX, y2: nextY, colorMask: ray.colorMask });
        continue;
      }

      // Check intersection with optical components
      const cellC = Math.floor(nextX / 60);
      const cellR = Math.floor(nextY / 60);
      const comp = components.find(c => c.c === cellC && c.r === cellR);

      // Check receivers
      const receiver = receivers.find(r => r.c === cellC && r.r === cellR);
      if (receiver) {
        receiver.energizedColor |= ray.colorMask;
        activeSegments.push({ x1: curX, y1: curY, x2: nextX, y2: nextY, colorMask: ray.colorMask });
        continue; // Terminate at receiver target
      }

      if (comp) {
        activeSegments.push({ x1: curX, y1: curY, x2: nextX, y2: nextY, colorMask: ray.colorMask });

        if (comp.type === 'MIRROR') {
          // Reflect 90 degrees based on mirror orientation
          let newDx = ray.dx;
          let newDy = ray.dy;
          if (comp.rotation === 0 || comp.rotation === 180) {
            newDx = -ray.dy;
            newDy = -ray.dx;
          } else {
            newDx = ray.dy;
            newDy = ray.dx;
          }
          queue.push({
            x: nextX,
            y: nextY,
            dx: newDx,
            dy: newDy,
            colorMask: ray.colorMask,
            bouncesLeft: ray.bouncesLeft - 1
          });
        } else if (comp.type === 'SPLITTER') {
          // Dichroic Splitter: Transmits Red/Green, Reflects Blue (or splits channels)
          const transMask = ray.colorMask & 3; // R + G
          const reflMask = ray.colorMask & 4;  // B

          if (transMask > 0) {
            queue.push({
              x: nextX,
              y: nextY,
              dx: ray.dx,
              dy: ray.dy,
              colorMask: transMask,
              bouncesLeft: ray.bouncesLeft - 1
            });
          }
          if (reflMask > 0) {
            queue.push({
              x: nextX,
              y: nextY,
              dx: -ray.dy,
              dy: -ray.dx,
              colorMask: reflMask,
              bouncesLeft: ray.bouncesLeft - 1
            });
          }
        } else if (comp.type.startsWith('FILTER_')) {
          let passMask = 7;
          if (comp.type === 'FILTER_RED') passMask = 1;
          if (comp.type === 'FILTER_GREEN') passMask = 2;
          if (comp.type === 'FILTER_BLUE') passMask = 4;

          const filtered = ray.colorMask & passMask;
          if (filtered > 0) {
            queue.push({
              x: nextX,
              y: nextY,
              dx: ray.dx,
              dy: ray.dy,
              colorMask: filtered,
              bouncesLeft: ray.bouncesLeft - 1
            });
          }
        }
      } else {
        activeSegments.push({ x1: curX, y1: curY, x2: nextX, y2: nextY, colorMask: ray.colorMask });
        // Continue straight
        queue.push({
          x: nextX,
          y: nextY,
          dx: ray.dx,
          dy: ray.dy,
          colorMask: ray.colorMask,
          bouncesLeft: ray.bouncesLeft - 1
        });
      }
    }

    return { segments: activeSegments, receivers };
  }
}

const PRISM_STAGES = [
  { id: 1, name: 'First Reflection', sources: [{ x: 30, y: 150, dx: 1, dy: 0, colorMask: 1 }], receivers: [{ c: 5, r: 5, targetMask: 1 }] },
  { id: 2, name: 'Color Pass Filtering', sources: [{ x: 30, y: 150, dx: 1, dy: 0, colorMask: 7 }], receivers: [{ c: 8, r: 2, targetMask: 2 }] },
  { id: 3, name: 'Dichroic Separation', sources: [{ x: 30, y: 210, dx: 1, dy: 0, colorMask: 7 }], receivers: [{ c: 7, r: 3, targetMask: 3 }, { c: 3, r: 6, targetMask: 4 }] },
  { id: 4, name: 'Additive Yellow Synthesis', sources: [{ x: 30, y: 90, dx: 1, dy: 0, colorMask: 1 }, { x: 30, y: 390, dx: 1, dy: 0, colorMask: 2 }], receivers: [{ c: 9, r: 4, targetMask: 3 }] },
  { id: 5, name: 'Cyan Wavelength Crossing', sources: [{ x: 30, y: 150, dx: 1, dy: 0, colorMask: 2 }, { x: 30, y: 330, dx: 1, dy: 0, colorMask: 4 }], receivers: [{ c: 8, r: 4, targetMask: 6 }] },
  { id: 6, name: 'Magenta Prism Weave', sources: [{ x: 30, y: 150, dx: 1, dy: 0, colorMask: 1 }, { x: 30, y: 330, dx: 1, dy: 0, colorMask: 4 }], receivers: [{ c: 8, r: 4, targetMask: 5 }] },
  { id: 7, name: 'Triple Color Routing', sources: [{ x: 30, y: 270, dx: 1, dy: 0, colorMask: 7 }], receivers: [{ c: 9, r: 1, targetMask: 1 }, { c: 9, r: 4, targetMask: 2 }, { c: 9, r: 7, targetMask: 4 }] },
  { id: 8, name: 'Laser Labyrinth', sources: [{ x: 30, y: 210, dx: 1, dy: 0, colorMask: 7 }], receivers: [{ c: 6, r: 2, targetMask: 3 }, { c: 10, r: 6, targetMask: 5 }] },
  { id: 9, name: 'Dual Splitter Matrix', sources: [{ x: 30, y: 270, dx: 1, dy: 0, colorMask: 7 }], receivers: [{ c: 7, r: 2, targetMask: 1 }, { c: 7, r: 4, targetMask: 2 }, { c: 7, r: 6, targetMask: 4 }] },
  { id: 10, name: 'Recombination Chamber', sources: [{ x: 30, y: 90, dx: 1, dy: 0, colorMask: 1 }, { x: 30, y: 270, dx: 1, dy: 0, colorMask: 2 }, { x: 30, y: 450, dx: 1, dy: 0, colorMask: 4 }], receivers: [{ c: 10, r: 4, targetMask: 7 }] },
  { id: 11, name: 'Optomechanical Relay', sources: [{ x: 30, y: 150, dx: 1, dy: 0, colorMask: 7 }], receivers: [{ c: 11, r: 2, targetMask: 5 }, { c: 11, r: 6, targetMask: 6 }] },
  { id: 12, name: 'High-Density Dichroic Core', sources: [{ x: 30, y: 270, dx: 1, dy: 0, colorMask: 7 }], receivers: [{ c: 8, r: 1, targetMask: 3 }, { c: 8, r: 7, targetMask: 6 }] },
  { id: 13, name: 'Full-Spectrum Synthesis', sources: [{ x: 30, y: 150, dx: 1, dy: 0, colorMask: 3 }, { x: 30, y: 390, dx: 1, dy: 0, colorMask: 5 }], receivers: [{ c: 10, r: 4, targetMask: 7 }] },
  { id: 14, name: 'Grand Optical Sovereign', sources: [{ x: 30, y: 270, dx: 1, dy: 0, colorMask: 7 }], receivers: [{ c: 10, r: 1, targetMask: 1 }, { c: 10, r: 4, targetMask: 2 }, { c: 10, r: 7, targetMask: 4 }, { c: 6, r: 4, targetMask: 7 }] }
];

class PrismFoundryGame {
  constructor(canvasWidth = 720, canvasHeight = 520) {
    this.width = canvasWidth;
    this.height = canvasHeight;
    this.cols = 12;
    this.rows = 9;
    this.cellSize = 60;
    this.stageIndex = 0;

    this.selectedTool = 'MIRROR';
    this.components = [];
    this.undoStack = [];
    this.isSolved = false;
    this.tracedBeams = [];

    this.initStage(0);
  }

  initStage(idx) {
    this.stageIndex = idx;
    const st = PRISM_STAGES[idx];
    this.components = [];
    this.undoStack = [];
    this.isSolved = false;

    this.sources = st.sources.map(s => ({ ...s }));
    this.receivers = st.receivers.map(r => ({ ...r, energizedColor: 0 }));

    this.recalculateOptics();
  }

  saveSnapshot() {
    this.undoStack.push(this.components.map(c => ({ ...c })));
    if (this.undoStack.length > 15) this.undoStack.shift();
  }

  undo() {
    if (this.undoStack.length === 0) return false;
    this.components = this.undoStack.pop();
    this.recalculateOptics();
    return true;
  }

  placeOrRotate(c, r) {
    if (c < 1 || c >= this.cols - 1 || r < 0 || r >= this.rows) return;

    this.saveSnapshot();
    const existing = this.components.find(comp => comp.c === c && comp.r === r);

    if (existing) {
      // Rotate existing component 90 degrees
      existing.rotation = (existing.rotation + 90) % 360;
    } else {
      this.components.push({
        c,
        r,
        type: this.selectedTool,
        rotation: 0
      });
    }

    this.recalculateOptics();
  }

  recalculateOptics() {
    const trace = OpticalRayTracer.traceBeams(this.sources, this.components, this.receivers, this.cols, this.rows);
    this.tracedBeams = trace.segments;

    // Check if all receivers match their required color target
    this.isSolved = this.receivers.every(r => (r.energizedColor & r.targetMask) === r.targetMask);
  }
}

// Browser GUI & Canvas Rendering
if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('optics-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const game = new PrismFoundryGame(canvas.width, canvas.height);

    const stageBadge = document.getElementById('stage-badge');
    const receiversVal = document.getElementById('receivers-val');
    const statusVal = document.getElementById('status-val');

    const btnUndo = document.getElementById('btn-undo');
    const btnReset = document.getElementById('btn-reset');
    const btnHelp = document.getElementById('btn-help');
    const btnCloseModal = document.getElementById('btn-close-modal');
    const helpModal = document.getElementById('help-modal');

    const btnPrev = document.getElementById('btn-prev-stage');
    const btnNext = document.getElementById('btn-next-stage');
    const toolCards = document.querySelectorAll('.tool-card');

    function updateHud() {
      const st = PRISM_STAGES[game.stageIndex];
      if (stageBadge) stageBadge.textContent = `STAGE ${st.id} / ${PRISM_STAGES.length} (${st.name})`;

      const energizedCount = game.receivers.filter(r => (r.energizedColor & r.targetMask) === r.targetMask).length;
      if (receiversVal) receiversVal.textContent = `${energizedCount} / ${game.receivers.length}`;

      if (statusVal) {
        statusVal.className = `optics-val ${game.isSolved ? 'solved' : 'pending'}`;
        statusVal.textContent = game.isSolved ? 'ALL RECEIVERS ENERGIZED' : 'ALIGNING OPTICS';
      }
    }

    toolCards.forEach(card => {
      card.addEventListener('click', () => {
        toolCards.forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        game.selectedTool = card.dataset.type;
      });
    });

    canvas.addEventListener('click', (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) * (canvas.width / rect.width);
      const y = (e.clientY - rect.top) * (canvas.height / rect.height);
      const c = Math.floor(x / game.cellSize);
      const r = Math.floor(y / game.cellSize);

      game.placeOrRotate(c, r);
      updateHud();
      draw();
    });

    btnUndo?.addEventListener('click', () => {
      game.undo();
      updateHud();
      draw();
    });

    btnReset?.addEventListener('click', () => {
      game.initStage(game.stageIndex);
      updateHud();
      draw();
    });

    btnPrev?.addEventListener('click', () => {
      if (game.stageIndex > 0) {
        game.initStage(game.stageIndex - 1);
        updateHud();
        draw();
      }
    });

    btnNext?.addEventListener('click', () => {
      if (game.stageIndex < PRISM_STAGES.length - 1) {
        game.initStage(game.stageIndex + 1);
        updateHud();
        draw();
      }
    });

    btnHelp?.addEventListener('click', () => {
      if (helpModal) helpModal.style.display = 'flex';
    });
    btnCloseModal?.addEventListener('click', () => {
      if (helpModal) helpModal.style.display = 'none';
    });

    function colorMaskToHex(mask) {
      if (mask === 1) return '#ef4444'; // Red
      if (mask === 2) return '#22c55e'; // Green
      if (mask === 3) return '#eab308'; // Yellow (R+G)
      if (mask === 4) return '#3b82f6'; // Blue
      if (mask === 5) return '#ec4899'; // Magenta (R+B)
      if (mask === 6) return '#06b6d4'; // Cyan (G+B)
      if (mask >= 7) return '#ffffff'; // White (R+G+B)
      return '#475569';
    }

    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Grid optical breadboard
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      for (let x = 0; x <= canvas.width; x += game.cellSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
      }
      for (let y = 0; y <= canvas.height; y += game.cellSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
      }

      // Draw Laser Beams
      for (const seg of game.tracedBeams) {
        const hex = colorMaskToHex(seg.colorMask);
        ctx.strokeStyle = hex;
        ctx.lineWidth = 2.5;
        ctx.shadowColor = hex;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
        ctx.stroke();
      }
      ctx.shadowBlur = 0;

      // Draw Optical Components
      for (const comp of game.components) {
        const cx = comp.c * game.cellSize + game.cellSize / 2;
        const cy = comp.r * game.cellSize + game.cellSize / 2;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((comp.rotation * Math.PI) / 180);

        if (comp.type === 'MIRROR') {
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(-20, 20);
          ctx.lineTo(20, -20);
          ctx.stroke();
        } else if (comp.type === 'SPLITTER') {
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(-20, 20);
          ctx.lineTo(20, -20);
          ctx.stroke();
          ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
          ctx.fillRect(-15, -15, 30, 30);
        } else if (comp.type.startsWith('FILTER_')) {
          let filtColor = '#ef4444';
          if (comp.type === 'FILTER_GREEN') filtColor = '#22c55e';
          if (comp.type === 'FILTER_BLUE') filtColor = '#3b82f6';

          ctx.fillStyle = filtColor;
          ctx.fillRect(-18, -4, 36, 8);
        }

        ctx.restore();
      }

      // Draw Sources
      for (const s of game.sources) {
        ctx.fillStyle = colorMaskToHex(s.colorMask);
        ctx.fillRect(s.x - 12, s.y - 8, 24, 16);
      }

      // Draw Receivers
      for (const r of game.receivers) {
        const rx = r.c * game.cellSize + game.cellSize / 2;
        const ry = r.r * game.cellSize + game.cellSize / 2;
        const isMatched = (r.energizedColor & r.targetMask) === r.targetMask;

        ctx.fillStyle = isMatched ? colorMaskToHex(r.targetMask) : '#1e293b';
        ctx.strokeStyle = colorMaskToHex(r.targetMask);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(rx, ry, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    updateHud();
    draw();
  });
}

// Export for Node testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { OpticalRayTracer, PrismFoundryGame, PRISM_STAGES };
}
