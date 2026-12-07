(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ArcadeSphDamBreakLab = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const PI = Math.PI;

    function poly6Kernel(r, h) {
        if (r < 0 || r >= h) return 0;
        const diff = h * h - r * r;
        const h8 = Math.pow(h, 8);
        return (4 / (PI * h8)) * diff * diff * diff;
    }

    function poly6Grad(dx, dy, r, h) {
        if (r <= 1e-8 || r >= h) return { x: 0, y: 0 };
        const diff = h * h - r * r;
        const h8 = Math.pow(h, 8);
        const coeff = (-24 / (PI * h8)) * diff * diff;
        return { x: coeff * dx, y: coeff * dy };
    }

    function poly6Laplacian(r, h) {
        if (r < 0 || r >= h) return 0;
        const r2 = r * r;
        const h2 = h * h;
        const h8 = Math.pow(h, 8);
        return (-48 / (PI * h8)) * (h2 - r2) * (h2 - 3 * r2);
    }

    function spikyGrad(dx, dy, r, h) {
        if (r <= 1e-8 || r >= h) return { x: 0, y: 0 };
        const diff = h - r;
        const h5 = Math.pow(h, 5);
        const coeff = (-30 / (PI * h5)) * diff * diff / r;
        return { x: coeff * dx, y: coeff * dy };
    }

    function viscosityLaplacian(r, h) {
        if (r < 0 || r >= h) return 0;
        const h5 = Math.pow(h, 5);
        return (40 / (PI * h5)) * (h - r);
    }

    function computeTaitPressure(density, restDensity, stiffness, gamma) {
        const g = gamma != null ? gamma : 7;
        const ratio = density / restDensity;
        if (ratio <= 1) return 0;
        return stiffness * (Math.pow(ratio, g) - 1);
    }

    function createSphSimulation(opts) {
        const options = opts || {};
        const width = options.width != null ? options.width : 8.6;
        const height = options.height != null ? options.height : 5.0;
        const h = options.smoothingRadius != null ? options.smoothingRadius : 0.24;
        const spacing = options.spacing != null ? options.spacing : h * 0.52;
        const restDensity = options.restDensity != null ? options.restDensity : 1000;
        const stiffness = options.stiffness != null ? options.stiffness : 380;
        const viscosity = options.viscosity != null ? options.viscosity : 0.08;
        const surfaceTension = options.surfaceTension != null ? options.surfaceTension : 0.45;
        const gravity = options.gravity != null ? options.gravity : 9.81;
        const gateX = options.gateX != null ? options.gateX : 2.95;

        const particles = [];
        const cols = options.cols != null ? options.cols : 20;
        const rows = options.rows != null ? options.rows : 24;
        const startX = 0.22;
        const startY = height - 0.22 - (rows - 1) * spacing;
        const particleMass = restDensity * spacing * spacing;

        for (let row = 0; row < rows; row++) {
            for (let col = 0; col < cols; col++) {
                const jitter = (row % 2 === 0 ? 0.004 : -0.004);
                const px = startX + col * spacing + jitter;
                const py = startY + row * spacing;
                if (px > gateX - 0.06 || py < 0.2) continue;
                particles.push({
                    x: px,
                    y: py,
                    vx: 0,
                    vy: 0,
                    fx: 0,
                    fy: 0,
                    density: restDensity,
                    pressure: 0,
                    mass: particleMass
                });
            }
        }

        const gridCols = Math.max(1, Math.ceil(width / h));
        const gridRows = Math.max(1, Math.ceil(height / h));

        return {
            width: width,
            height: height,
            h: h,
            spacing: spacing,
            restDensity: restDensity,
            stiffness: stiffness,
            viscosity: viscosity,
            surfaceTension: surfaceTension,
            gravity: gravity,
            gateX: gateX,
            gateOpen: Boolean(options.gateOpen),
            particles: particles,
            gridCols: gridCols,
            gridRows: gridRows,
            gridHead: new Int32Array(gridCols * gridRows),
            gridNext: new Int32Array(Math.max(1, particles.length)),
            lastStats: {
                particleCount: particles.length,
                avgDensity: restDensity,
                maxSpeed: 0
            }
        };
    }

    function rebuildSpatialHash(sim) {
        const head = sim.gridHead;
        const next = sim.gridNext;
        head.fill(-1);

        const invH = 1 / sim.h;
        const cols = sim.gridCols;
        const rows = sim.gridRows;
        const particles = sim.particles;

        for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            let cx = Math.floor(p.x * invH);
            let cy = Math.floor(p.y * invH);
            if (cx < 0) cx = 0;
            else if (cx >= cols) cx = cols - 1;
            if (cy < 0) cy = 0;
            else if (cy >= rows) cy = rows - 1;

            const cellIdx = cy * cols + cx;
            next[i] = head[cellIdx];
            head[cellIdx] = i;
        }
    }

    function stepSph(sim, dt) {
        const particles = sim.particles;
        const n = particles.length;
        if (n === 0) return;

        const h = sim.h;
        const h2 = h * h;
        const h5 = Math.pow(h, 5);
        const h8 = Math.pow(h, 8);
        const poly6Coeff = 4 / (PI * h8);
        const poly6GradCoeff = -24 / (PI * h8);
        const poly6LapCoeff = -48 / (PI * h8);
        const spikyGradCoeff = -30 / (PI * h5);
        const viscLapCoeff = 40 / (PI * h5);

        rebuildSpatialHash(sim);

        const invH = 1 / h;
        const cols = sim.gridCols;
        const rows = sim.gridRows;
        const head = sim.gridHead;
        const next = sim.gridNext;

        // 1. Compute density & Tait EOS pressure
        let densitySum = 0;
        for (let i = 0; i < n; i++) {
            const pi = particles[i];
            let rho = pi.mass * poly6Coeff * Math.pow(h2, 3);

            const cx = Math.max(0, Math.min(cols - 1, Math.floor(pi.x * invH)));
            const cy = Math.max(0, Math.min(rows - 1, Math.floor(pi.y * invH)));

            for (let ny = Math.max(0, cy - 1); ny <= Math.min(rows - 1, cy + 1); ny++) {
                const rowOff = ny * cols;
                for (let nx = Math.max(0, cx - 1); nx <= Math.min(cols - 1, cx + 1); nx++) {
                    let j = head[rowOff + nx];
                    while (j !== -1) {
                        if (j !== i) {
                            const pj = particles[j];
                            const dx = pi.x - pj.x;
                            const dy = pi.y - pj.y;
                            const r2 = dx * dx + dy * dy;
                            if (r2 < h2) {
                                const diff = h2 - r2;
                                rho += pj.mass * poly6Coeff * diff * diff * diff;
                            }
                        }
                        j = next[j];
                    }
                }
            }

            pi.density = Math.max(rho, sim.restDensity * 0.25);
            pi.pressure = computeTaitPressure(pi.density, sim.restDensity, sim.stiffness, 7);
            densitySum += pi.density;
        }

        // 2. Compute pressure, viscosity, and surface-tension forces
        const surfThreshold = 6.0;
        for (let i = 0; i < n; i++) {
            const pi = particles[i];
            let fpx = 0;
            let fpy = 0;
            let fvx = 0;
            let fvy = 0;
            let nxGrad = 0;
            let nyGrad = 0;
            let colorLap = 0;

            const cx = Math.max(0, Math.min(cols - 1, Math.floor(pi.x * invH)));
            const cy = Math.max(0, Math.min(rows - 1, Math.floor(pi.y * invH)));

            for (let ny = Math.max(0, cy - 1); ny <= Math.min(rows - 1, cy + 1); ny++) {
                const rowOff = ny * cols;
                for (let nx = Math.max(0, cx - 1); nx <= Math.min(cols - 1, cx + 1); nx++) {
                    let j = head[rowOff + nx];
                    while (j !== -1) {
                        if (j !== i) {
                            const pj = particles[j];
                            const dx = pi.x - pj.x;
                            const dy = pi.y - pj.y;
                            const r2 = dx * dx + dy * dy;
                            if (r2 < h2 && r2 > 1e-12) {
                                const r = Math.sqrt(r2);
                                const diff = h - r;

                                // Symmetric pressure force
                                const pTerm = -pj.mass * ((pi.pressure + pj.pressure) / (2 * pj.density));
                                const sg = spikyGradCoeff * diff * diff / r;
                                fpx += pTerm * sg * dx;
                                fpy += pTerm * sg * dy;

                                // Viscosity force
                                const vCoeff = sim.viscosity * pj.mass * (1 / pj.density) * viscLapCoeff * diff;
                                fvx += vCoeff * (pj.vx - pi.vx);
                                fvy += vCoeff * (pj.vy - pi.vy);

                                // Surface tension color field gradient & Laplacian
                                const h2mr2 = h2 - r2;
                                const vol = pj.mass / pj.density;
                                const pg = vol * poly6GradCoeff * h2mr2 * h2mr2;
                                nxGrad += pg * dx;
                                nyGrad += pg * dy;
                                colorLap += vol * poly6LapCoeff * h2mr2 * (h2 - 3 * r2);
                            }
                        }
                        j = next[j];
                    }
                }
            }

            let fsx = 0;
            let fsy = 0;
            const nLen = Math.hypot(nxGrad, nyGrad);
            if (nLen > surfThreshold && sim.surfaceTension > 0) {
                const curvature = -colorLap / nLen;
                const scale = sim.surfaceTension * curvature;
                fsx = scale * (nxGrad / nLen) * nLen;
                fsy = scale * (nyGrad / nLen) * nLen;
            }

            pi.fx = fpx + fvx + fsx;
            pi.fy = fpy + fvy + fsy + pi.density * sim.gravity;
        }

        // 3. Symplectic Euler integration & boundary containment
        const wallMargin = 0.06;
        const maxX = sim.gateOpen ? (sim.width - wallMargin) : Math.min(sim.width - wallMargin, sim.gateX - wallMargin);
        const minX = wallMargin;
        const minY = wallMargin;
        const maxY = sim.height - wallMargin;
        const damping = -0.35;
        let maxSpeed = 0;

        for (let i = 0; i < n; i++) {
            const p = particles[i];
            const ax = p.fx / p.density;
            const ay = p.fy / p.density;

            p.vx += ax * dt;
            p.vy += ay * dt;

            // Clamp extreme velocities for numerical stability
            const speed = Math.hypot(p.vx, p.vy);
            if (speed > 18) {
                const s = 18 / speed;
                p.vx *= s;
                p.vy *= s;
            }

            p.x += p.vx * dt;
            p.y += p.vy * dt;

            if (p.x < minX) {
                p.x = minX;
                if (p.vx < 0) p.vx *= damping;
            } else if (p.x > maxX) {
                p.x = maxX;
                if (p.vx > 0) p.vx *= damping;
            }

            if (p.y < minY) {
                p.y = minY;
                if (p.vy < 0) p.vy *= damping;
            } else if (p.y > maxY) {
                p.y = maxY;
                if (p.vy > 0) p.vy *= damping;
            }

            const finalSpeed = Math.hypot(p.vx, p.vy);
            if (finalSpeed > maxSpeed) maxSpeed = finalSpeed;
        }

        sim.lastStats = {
            particleCount: n,
            avgDensity: densitySum / n,
            maxSpeed: maxSpeed
        };
    }

    // --- Interactive Modal Controller ---
    let modalEl = null;
    let rafId = null;
    let activeSim = null;
    let paused = false;

    function renderSph(canvas, sim) {
        const ctx = canvas.getContext('2d');
        const cw = canvas.width;
        const ch = canvas.height;
        const scaleX = cw / sim.width;
        const scaleY = ch / sim.height;

        ctx.fillStyle = '#060a13';
        ctx.fillRect(0, 0, cw, ch);

        // Tank walls
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 2;
        ctx.strokeRect(2, 2, cw - 4, ch - 4);

        // Dam gate
        if (!sim.gateOpen) {
            const gx = sim.gateX * scaleX;
            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(gx, 0);
            ctx.lineTo(gx, ch);
            ctx.stroke();
        } else {
            const gx = sim.gateX * scaleX;
            ctx.strokeStyle = 'rgba(245, 158, 11, 0.25)';
            ctx.setLineDash([6, 6]);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(gx, 0);
            ctx.lineTo(gx, ch);
            ctx.stroke();
            ctx.setLineDash([]);
        }

        // Fluid particles colored by speed & density compression
        const particles = sim.particles;
        const radius = Math.max(3.5, sim.spacing * scaleX * 0.56);
        for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            const px = p.x * scaleX;
            const py = p.y * scaleY;
            const speed = Math.hypot(p.vx, p.vy);
            const t = Math.min(1, speed / 7.5);
            const r = Math.round(14 + t * 190);
            const g = Math.round(165 + t * 80);
            const b = Math.round(233 + t * 22);
            ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
            ctx.beginPath();
            ctx.arc(px, py, radius, 0, PI * 2);
            ctx.fill();
        }
    }

    function openModal() {
        if (typeof document === 'undefined') return;
        if (modalEl) {
            modalEl.style.display = 'flex';
            return;
        }

        modalEl = document.createElement('div');
        modalEl.className = 'sph-modal';
        modalEl.setAttribute('role', 'dialog');
        modalEl.setAttribute('aria-label', '2D SPH Dam-Break & Surface-Tension Lab');

        modalEl.innerHTML = [
            '<div class="sph-panel">',
            '  <div class="sph-header">',
            '    <div>',
            '      <h2 class="sph-title">2D SPH Dam-Break &amp; Surface-Tension Lab</h2>',
            '      <p class="sph-subtitle">Poly6 / Spiky / Viscosity kernels, Tait EOS pressure &amp; spatial-hash neighbors</p>',
            '    </div>',
            '    <button type="button" class="sph-close" aria-label="Close">Close</button>',
            '  </div>',
            '  <div class="sph-controls">',
            '    <label class="sph-control">Rest Density: <span id="sph-rho-val">1000</span>',
            '      <input id="sph-rho" type="range" min="600" max="1500" step="50" value="1000">',
            '    </label>',
            '    <label class="sph-control">Stiffness: <span id="sph-stiff-val">380</span>',
            '      <input id="sph-stiff" type="range" min="100" max="900" step="20" value="380">',
            '    </label>',
            '    <label class="sph-control">Viscosity: <span id="sph-visc-val">0.08</span>',
            '      <input id="sph-visc" type="range" min="0.01" max="0.35" step="0.01" value="0.08">',
            '    </label>',
            '    <label class="sph-control">Surface Tension: <span id="sph-surf-val">0.45</span>',
            '      <input id="sph-surf" type="range" min="0" max="1.5" step="0.05" value="0.45">',
            '    </label>',
            '    <button type="button" id="sph-gate-btn" class="sph-btn sph-btn-accent">Release Dam Gate</button>',
            '    <button type="button" id="sph-pause" class="sph-btn">Pause</button>',
            '    <button type="button" id="sph-reset" class="sph-btn">Reset</button>',
            '  </div>',
            '  <div class="sph-canvas-wrap">',
            '    <canvas id="sph-canvas" width="860" height="500"></canvas>',
            '    <div class="sph-hint">Click Release Dam Gate to unleash the wave | Click canvas to apply a splash impulse</div>',
            '  </div>',
            '  <div class="sph-stats">',
            '    <span>Particles: <strong id="sph-stat-count">0</strong></span>',
            '    <span>Avg Density: <strong id="sph-stat-rho">0</strong> kg/m^2</span>',
            '    <span>Max Speed: <strong id="sph-stat-speed">0.00</strong> m/s</span>',
            '    <span>Gate: <strong id="sph-stat-gate">Closed</strong></span>',
            '  </div>',
            '</div>'
        ].join('\n');

        document.body.appendChild(modalEl);

        const canvas = modalEl.querySelector('#sph-canvas');
        const rhoInput = modalEl.querySelector('#sph-rho');
        const rhoVal = modalEl.querySelector('#sph-rho-val');
        const stiffInput = modalEl.querySelector('#sph-stiff');
        const stiffVal = modalEl.querySelector('#sph-stiff-val');
        const viscInput = modalEl.querySelector('#sph-visc');
        const viscVal = modalEl.querySelector('#sph-visc-val');
        const surfInput = modalEl.querySelector('#sph-surf');
        const surfVal = modalEl.querySelector('#sph-surf-val');
        const gateBtn = modalEl.querySelector('#sph-gate-btn');
        const pauseBtn = modalEl.querySelector('#sph-pause');
        const resetBtn = modalEl.querySelector('#sph-reset');
        const closeBtn = modalEl.querySelector('.sph-close');

        function rebuild() {
            activeSim = createSphSimulation({
                restDensity: parseFloat(rhoInput.value),
                stiffness: parseFloat(stiffInput.value),
                viscosity: parseFloat(viscInput.value),
                surfaceTension: parseFloat(surfInput.value),
                gateOpen: false
            });
            gateBtn.textContent = 'Release Dam Gate';
            modalEl.querySelector('#sph-stat-gate').textContent = 'Closed';
        }

        rebuild();

        rhoInput.addEventListener('input', function () {
            rhoVal.textContent = rhoInput.value;
            if (activeSim) activeSim.restDensity = parseFloat(rhoInput.value);
        });
        stiffInput.addEventListener('input', function () {
            stiffVal.textContent = stiffInput.value;
            if (activeSim) activeSim.stiffness = parseFloat(stiffInput.value);
        });
        viscInput.addEventListener('input', function () {
            const v = parseFloat(viscInput.value);
            viscVal.textContent = v.toFixed(2);
            if (activeSim) activeSim.viscosity = v;
        });
        surfInput.addEventListener('input', function () {
            const s = parseFloat(surfInput.value);
            surfVal.textContent = s.toFixed(2);
            if (activeSim) activeSim.surfaceTension = s;
        });
        gateBtn.addEventListener('click', function () {
            if (!activeSim) return;
            activeSim.gateOpen = !activeSim.gateOpen;
            gateBtn.textContent = activeSim.gateOpen ? 'Close Gate' : 'Release Dam Gate';
            modalEl.querySelector('#sph-stat-gate').textContent = activeSim.gateOpen ? 'Open' : 'Closed';
        });
        pauseBtn.addEventListener('click', function () {
            paused = !paused;
            pauseBtn.textContent = paused ? 'Resume' : 'Pause';
        });
        resetBtn.addEventListener('click', rebuild);
        closeBtn.addEventListener('click', closeModal);

        canvas.addEventListener('click', function (ev) {
            if (!activeSim) return;
            const rect = canvas.getBoundingClientRect();
            const sx = (ev.clientX - rect.left) * (activeSim.width / rect.width);
            const sy = (ev.clientY - rect.top) * (activeSim.height / rect.height);
            for (let i = 0; i < activeSim.particles.length; i++) {
                const p = activeSim.particles[i];
                const dx = p.x - sx;
                const dy = p.y - sy;
                const d = Math.hypot(dx, dy);
                if (d < 0.75 && d > 1e-4) {
                    const strength = (1 - d / 0.75) * 5.0;
                    p.vx += (dx / d) * strength;
                    p.vy += (dy / d) * strength - 1.5;
                }
            }
        });

        function loop() {
            if (!modalEl || modalEl.style.display === 'none') return;
            if (!paused && activeSim) {
                stepSph(activeSim, 0.008);
                stepSph(activeSim, 0.008);
            }
            if (activeSim) {
                renderSph(canvas, activeSim);
                modalEl.querySelector('#sph-stat-count').textContent = String(activeSim.lastStats.particleCount);
                modalEl.querySelector('#sph-stat-rho').textContent = activeSim.lastStats.avgDensity.toFixed(1);
                modalEl.querySelector('#sph-stat-speed').textContent = activeSim.lastStats.maxSpeed.toFixed(2);
            }
            rafId = requestAnimationFrame(loop);
        }

        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(loop);
    }

    function closeModal() {
        if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
        if (modalEl) {
            modalEl.style.display = 'none';
        }
    }

    return {
        poly6Kernel: poly6Kernel,
        poly6Grad: poly6Grad,
        poly6Laplacian: poly6Laplacian,
        spikyGrad: spikyGrad,
        viscosityLaplacian: viscosityLaplacian,
        computeTaitPressure: computeTaitPressure,
        createSphSimulation: createSphSimulation,
        stepSph: stepSph,
        openModal: openModal,
        closeModal: closeModal
    };
}));
