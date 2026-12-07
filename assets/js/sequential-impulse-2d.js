(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ArcadeSequentialImpulse2D = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const DEFAULT_GRAVITY = 15.0;
    const PENETRATION_SLOP = 0.008;
    const BAUMGARTE_FACTOR = 0.2;
    const RESTITUTION_THRESHOLD = 1.2;

    function clamp(val, min, max) {
        return val < min ? min : (val > max ? max : val);
    }

    function dot(ax, ay, bx, by) {
        return ax * bx + ay * by;
    }

    function crossVV(ax, ay, bx, by) {
        return ax * by - ay * bx;
    }

    function createBoxBody(opts) {
        const width = opts.width || 1.2;
        const height = opts.height || 0.8;
        const mass = opts.isStatic ? 0 : (opts.mass != null ? opts.mass : width * height * 1.0);
        const invMass = mass > 0 ? 1 / mass : 0;
        const inertia = mass > 0 ? (mass * (width * width + height * height)) / 12 : 0;
        const invInertia = inertia > 0 ? 1 / inertia : 0;

        return {
            id: opts.id,
            x: opts.x || 0,
            y: opts.y || 0,
            angle: opts.angle || 0,
            vx: opts.vx || 0,
            vy: opts.vy || 0,
            omega: opts.omega || 0,
            width: width,
            height: height,
            hw: width * 0.5,
            hh: height * 0.5,
            mass: mass,
            invMass: invMass,
            inertia: inertia,
            invInertia: invInertia,
            friction: opts.friction != null ? opts.friction : 0.55,
            restitution: opts.restitution != null ? opts.restitution : 0.02,
            isStatic: Boolean(opts.isStatic),
            color: opts.color || '#38bdf8',
            pvx: 0,
            pvy: 0,
            pomega: 0
        };
    }

    function getAxes(body) {
        const c = Math.cos(body.angle);
        const s = Math.sin(body.angle);
        return {
            ux: c, uy: s,
            vx: -s, vy: c
        };
    }

    function getBoxVertices(body, axes) {
        const ax = axes || getAxes(body);
        const hwx = ax.ux * body.hw;
        const hwy = ax.uy * body.hw;
        const hhx = ax.vx * body.hh;
        const hhy = ax.vy * body.hh;
        return [
            { x: body.x - hwx - hhx, y: body.y - hwy - hhy },
            { x: body.x + hwx - hhx, y: body.y + hwy - hhy },
            { x: body.x + hwx + hhx, y: body.y + hwy + hhy },
            { x: body.x - hwx + hhx, y: body.y - hwy + hhy }
        ];
    }

    function clipSegmentToLine(vIn, nx, ny, offset, clipEdgeId) {
        const vOut = [];
        if (vIn.length < 2) return vOut;

        const d0 = nx * vIn[0].x + ny * vIn[0].y - offset;
        const d1 = nx * vIn[1].x + ny * vIn[1].y - offset;

        if (d0 <= 0) vOut.push({ x: vIn[0].x, y: vIn[0].y, id: vIn[0].id });
        if (d1 <= 0) vOut.push({ x: vIn[1].x, y: vIn[1].y, id: vIn[1].id });

        if (d0 * d1 < 0) {
            const interp = d0 / (d0 - d1);
            vOut.push({
                x: vIn[0].x + interp * (vIn[1].x - vIn[0].x),
                y: vIn[0].y + interp * (vIn[1].y - vIn[0].y),
                id: clipEdgeId
            });
        }
        return vOut;
    }

    function computeIncidentFace(incBody, incAxes, refNx, refNy) {
        const normals = [
            { x: incAxes.ux, y: incAxes.uy, edge: 0 },
            { x: incAxes.vx, y: incAxes.vy, edge: 1 },
            { x: -incAxes.ux, y: -incAxes.uy, edge: 2 },
            { x: -incAxes.vx, y: -incAxes.vy, edge: 3 }
        ];

        let minDot = Infinity;
        let bestEdge = 0;
        for (let i = 0; i < 4; i++) {
            const d = dot(normals[i].x, normals[i].y, refNx, refNy);
            if (d < minDot) {
                minDot = d;
                bestEdge = i;
            }
        }

        const verts = getBoxVertices(incBody, incAxes);
        // Edge indices in CCW order:
        // 0 (+u): v1 -> v2, 1 (+v): v2 -> v3, 2 (-u): v3 -> v0, 3 (-v): v0 -> v1
        const edgeVertMap = [
            [1, 2],
            [2, 3],
            [3, 0],
            [0, 1]
        ];
        const pair = edgeVertMap[bestEdge];
        return [
            { x: verts[pair[0]].x, y: verts[pair[0]].y, id: 'inc-' + bestEdge + '-' + pair[0] },
            { x: verts[pair[1]].x, y: verts[pair[1]].y, id: 'inc-' + bestEdge + '-' + pair[1] }
        ];
    }

    function collideBoxes(bodyA, bodyB) {
        if (bodyA.isStatic && bodyB.isStatic) return null;

        const axesA = getAxes(bodyA);
        const axesB = getAxes(bodyB);

        const dpx = bodyB.x - bodyA.x;
        const dpy = bodyB.y - bodyA.y;

        const testAxes = [
            { x: axesA.ux, y: axesA.uy, owner: 'A', idx: 0 },
            { x: axesA.vx, y: axesA.vy, owner: 'A', idx: 1 },
            { x: axesB.ux, y: axesB.uy, owner: 'B', idx: 2 },
            { x: axesB.vx, y: axesB.vy, owner: 'B', idx: 3 }
        ];

        let minPen = Infinity;
        let bestAxis = null;

        for (let i = 0; i < 4; i++) {
            const ax = testAxes[i];
            const dist = Math.abs(dot(dpx, dpy, ax.x, ax.y));
            const rA = bodyA.hw * Math.abs(dot(axesA.ux, axesA.uy, ax.x, ax.y)) +
                       bodyA.hh * Math.abs(dot(axesA.vx, axesA.vy, ax.x, ax.y));
            const rB = bodyB.hw * Math.abs(dot(axesB.ux, axesB.uy, ax.x, ax.y)) +
                       bodyB.hh * Math.abs(dot(axesB.vx, axesB.vy, ax.x, ax.y));
            const pen = rA + rB - dist;

            if (pen <= 0) return null;

            // Slight preference for first axis on exact ties to keep horizontal stacking stable
            if (pen < minPen - 1e-6) {
                minPen = pen;
                bestAxis = ax;
            }
        }

        let nx = bestAxis.x;
        let ny = bestAxis.y;
        if (dot(nx, ny, dpx, dpy) < 0) {
            nx = -nx;
            ny = -ny;
        }

        let refBody, incBody, refAxes, incAxes, refNx, refNy, flipNormal;
        if (bestAxis.owner === 'A') {
            refBody = bodyA;
            incBody = bodyB;
            refAxes = axesA;
            incAxes = axesB;
            refNx = nx;
            refNy = ny;
            flipNormal = false;
        } else {
            refBody = bodyB;
            incBody = bodyA;
            refAxes = axesB;
            incAxes = axesA;
            refNx = -nx;
            refNy = -ny;
            flipNormal = true;
        }

        const isRefU = Math.abs(dot(refNx, refNy, refAxes.ux, refAxes.uy)) >
                       Math.abs(dot(refNx, refNy, refAxes.vx, refAxes.vy));
        const refHalfN = isRefU ? refBody.hw : refBody.hh;
        const refHalfT = isRefU ? refBody.hh : refBody.hw;
        const refTx = isRefU ? refAxes.vx : refAxes.ux;
        const refTy = isRefU ? refAxes.vy : refAxes.uy;

        const faceCenterX = refBody.x + refNx * refHalfN;
        const faceCenterY = refBody.y + refNy * refHalfN;
        const frontOffset = dot(refNx, refNy, faceCenterX, faceCenterY);

        const sideOffsetPos = dot(refTx, refTy, faceCenterX, faceCenterY) + refHalfT;
        const sideOffsetNeg = -dot(refTx, refTy, faceCenterX, faceCenterY) + refHalfT;

        let clipPoints = computeIncidentFace(incBody, incAxes, refNx, refNy);
        clipPoints = clipSegmentToLine(clipPoints, refTx, refTy, sideOffsetPos, 'side-pos-' + bestAxis.idx);
        if (clipPoints.length < 2) return null;

        clipPoints = clipSegmentToLine(clipPoints, -refTx, -refTy, sideOffsetNeg, 'side-neg-' + bestAxis.idx);
        if (clipPoints.length < 2) return null;

        const contacts = [];
        for (let i = 0; i < clipPoints.length; i++) {
            const p = clipPoints[i];
            const separation = dot(refNx, refNy, p.x, p.y) - frontOffset;
            if (separation <= 0) {
                contacts.push({
                    x: p.x,
                    y: p.y,
                    penetration: -separation,
                    featureId: (flipNormal ? 'B' : 'A') + bestAxis.idx + ':' + p.id,
                    Pn: 0,
                    Pt: 0,
                    PnPos: 0,
                    normalMass: 0,
                    tangentMass: 0,
                    velocityBias: 0,
                    posBias: 0
                });
            }
        }

        if (contacts.length === 0) return null;

        return {
            bodyA: bodyA,
            bodyB: bodyB,
            nx: nx,
            ny: ny,
            tx: -ny,
            ty: nx,
            friction: Math.sqrt(bodyA.friction * bodyB.friction),
            restitution: Math.max(bodyA.restitution, bodyB.restitution),
            contacts: contacts
        };
    }

    function createWorld(opts) {
        const options = opts || {};
        return {
            bodies: [],
            manifolds: new Map(),
            gravity: options.gravity != null ? options.gravity : DEFAULT_GRAVITY,
            iterations: options.iterations != null ? options.iterations : 10,
            warmStarting: options.warmStarting != null ? options.warmStarting : true,
            lastStats: {
                contactCount: 0,
                maxPenetration: 0,
                totalKineticEnergy: 0,
                maxSpeed: 0
            }
        };
    }

    function preStepManifold(manifold, dt, warmStarting) {
        const A = manifold.bodyA;
        const B = manifold.bodyB;
        const nx = manifold.nx;
        const ny = manifold.ny;
        const tx = manifold.tx;
        const ty = manifold.ty;

        for (let i = 0; i < manifold.contacts.length; i++) {
            const c = manifold.contacts[i];
            const rAx = c.x - A.x;
            const rAy = c.y - A.y;
            const rBx = c.x - B.x;
            const rBy = c.y - B.y;

            const rAxN = crossVV(rAx, rAy, nx, ny);
            const rBxN = crossVV(rBx, rBy, nx, ny);
            const kNormal = A.invMass + B.invMass +
                            A.invInertia * rAxN * rAxN +
                            B.invInertia * rBxN * rBxN;
            c.normalMass = kNormal > 0 ? 1 / kNormal : 0;

            const rAxT = crossVV(rAx, rAy, tx, ty);
            const rBxT = crossVV(rBx, rBy, tx, ty);
            const kTangent = A.invMass + B.invMass +
                             A.invInertia * rAxT * rAxT +
                             B.invInertia * rBxT * rBxT;
            c.tangentMass = kTangent > 0 ? 1 / kTangent : 0;

            const vAx = A.vx - A.omega * rAy;
            const vAy = A.vy + A.omega * rAx;
            const vBx = B.vx - B.omega * rBy;
            const vBy = B.vy + B.omega * rBx;
            const vn = dot(vBx - vAx, vBy - vAy, nx, ny);

            c.velocityBias = vn < -RESTITUTION_THRESHOLD ? -manifold.restitution * vn : 0;
            c.posBias = (BAUMGARTE_FACTOR / dt) * Math.max(0, c.penetration - PENETRATION_SLOP);
            c.PnPos = 0;

            if (warmStarting) {
                const px = c.Pn * nx + c.Pt * tx;
                const py = c.Pn * ny + c.Pt * ty;
                A.vx -= A.invMass * px;
                A.vy -= A.invMass * py;
                A.omega -= A.invInertia * crossVV(rAx, rAy, px, py);
                B.vx += B.invMass * px;
                B.vy += B.invMass * py;
                B.omega += B.invInertia * crossVV(rBx, rBy, px, py);
            } else {
                c.Pn = 0;
                c.Pt = 0;
            }
        }
    }

    function solveManifoldVelocity(manifold, reverseOrder) {
        const A = manifold.bodyA;
        const B = manifold.bodyB;
        const nx = manifold.nx;
        const ny = manifold.ny;
        const tx = manifold.tx;
        const ty = manifold.ty;
        const mu = manifold.friction;
        const len = manifold.contacts.length;

        for (let idx = 0; idx < len; idx++) {
            const c = manifold.contacts[reverseOrder ? len - 1 - idx : idx];
            const rAx = c.x - A.x;
            const rAy = c.y - A.y;
            const rBx = c.x - B.x;
            const rBy = c.y - B.y;

            // 1. Non-penetration normal impulse
            let dvx = (B.vx - B.omega * rBy) - (A.vx - A.omega * rAy);
            let dvy = (B.vy + B.omega * rBx) - (A.vy + A.omega * rAx);
            const vn = dot(dvx, dvy, nx, ny);
            let dPn = c.normalMass * (-vn + c.velocityBias);
            const oldPn = c.Pn;
            c.Pn = Math.max(oldPn + dPn, 0);
            dPn = c.Pn - oldPn;

            const pnx = dPn * nx;
            const pny = dPn * ny;
            A.vx -= A.invMass * pnx;
            A.vy -= A.invMass * pny;
            A.omega -= A.invInertia * crossVV(rAx, rAy, pnx, pny);
            B.vx += B.invMass * pnx;
            B.vy += B.invMass * pny;
            B.omega += B.invInertia * crossVV(rBx, rBy, pnx, pny);

            // 2. Coulomb friction along tangent
            dvx = (B.vx - B.omega * rBy) - (A.vx - A.omega * rAy);
            dvy = (B.vy + B.omega * rBx) - (A.vy + A.omega * rAx);
            const vt = dot(dvx, dvy, tx, ty);
            let dPt = -vt * c.tangentMass;
            const maxPt = mu * c.Pn;
            const oldPt = c.Pt;
            c.Pt = clamp(oldPt + dPt, -maxPt, maxPt);
            dPt = c.Pt - oldPt;

            const ptx = dPt * tx;
            const pty = dPt * ty;
            A.vx -= A.invMass * ptx;
            A.vy -= A.invMass * pty;
            A.omega -= A.invInertia * crossVV(rAx, rAy, ptx, pty);
            B.vx += B.invMass * ptx;
            B.vy += B.invMass * pty;
            B.omega += B.invInertia * crossVV(rBx, rBy, ptx, pty);
        }
    }

    function solveManifoldPosition(manifold, reverseOrder) {
        const A = manifold.bodyA;
        const B = manifold.bodyB;
        const nx = manifold.nx;
        const ny = manifold.ny;
        const len = manifold.contacts.length;

        for (let idx = 0; idx < len; idx++) {
            const c = manifold.contacts[reverseOrder ? len - 1 - idx : idx];
            if (c.posBias <= 0) continue;

            const rAx = c.x - A.x;
            const rAy = c.y - A.y;
            const rBx = c.x - B.x;
            const rBy = c.y - B.y;

            const dvx = (B.pvx - B.pomega * rBy) - (A.pvx - A.pomega * rAy);
            const dvy = (B.pvy + B.pomega * rBx) - (A.pvy + A.pomega * rAx);
            const vn = dot(dvx, dvy, nx, ny);

            let dPn = c.normalMass * (-vn + c.posBias);
            const oldPn = c.PnPos;
            c.PnPos = Math.max(oldPn + dPn, 0);
            dPn = c.PnPos - oldPn;

            const pnx = dPn * nx;
            const pny = dPn * ny;
            A.pvx -= A.invMass * pnx;
            A.pvy -= A.invMass * pny;
            A.pomega -= A.invInertia * crossVV(rAx, rAy, pnx, pny);
            B.pvx += B.invMass * pnx;
            B.pvy += B.invMass * pny;
            B.pomega += B.invInertia * crossVV(rBx, rBy, pnx, pny);
        }
    }

    function stepWorld(world, dt) {
        const bodies = world.bodies;
        const n = bodies.length;

        // 1. Integrate forces (gravity) into velocities and reset pseudo-velocities
        for (let i = 0; i < n; i++) {
            const b = bodies[i];
            b.pvx = 0;
            b.pvy = 0;
            b.pomega = 0;
            if (b.isStatic) continue;
            b.vy += world.gravity * dt;
        }

        // 2. Broad-phase + narrow-phase collision detection & manifold warm-start matching
        const nextManifolds = new Map();
        let contactCount = 0;
        let maxPen = 0;

        for (let i = 0; i < n; i++) {
            for (let j = i + 1; j < n; j++) {
                const bA = bodies[i];
                const bB = bodies[j];
                if (bA.isStatic && bB.isStatic) continue;

                const manifold = collideBoxes(bA, bB);
                if (!manifold) continue;

                const key = bA.id < bB.id ? bA.id + ':' + bB.id : bB.id + ':' + bA.id;
                const prev = world.manifolds.get(key);
                if (prev && world.warmStarting) {
                    for (let k = 0; k < manifold.contacts.length; k++) {
                        const cNew = manifold.contacts[k];
                        for (let p = 0; p < prev.contacts.length; p++) {
                            const cOld = prev.contacts[p];
                            if (cNew.featureId === cOld.featureId) {
                                cNew.Pn = cOld.Pn;
                                cNew.Pt = cOld.Pt;
                                break;
                            }
                        }
                    }
                }

                for (let k = 0; k < manifold.contacts.length; k++) {
                    contactCount++;
                    if (manifold.contacts[k].penetration > maxPen) {
                        maxPen = manifold.contacts[k].penetration;
                    }
                }
                nextManifolds.set(key, manifold);
            }
        }
        world.manifolds = nextManifolds;

        // 3. Pre-step & warm-start
        for (const manifold of world.manifolds.values()) {
            preStepManifold(manifold, dt, world.warmStarting);
        }

        // 4. Sequential-Impulse PGS iterations (velocity + split-impulse position)
        const manifoldList = Array.from(world.manifolds.values());
        for (let iter = 0; iter < world.iterations; iter++) {
            const rev = (iter & 1) === 1;
            for (let m = 0; m < manifoldList.length; m++) {
                solveManifoldVelocity(manifoldList[m], rev);
            }
        }
        const posIters = Math.max(3, Math.ceil(world.iterations * 0.5));
        for (let iter = 0; iter < posIters; iter++) {
            const rev = (iter & 1) === 1;
            for (let m = 0; m < manifoldList.length; m++) {
                solveManifoldPosition(manifoldList[m], rev);
            }
        }

        // 5. Integrate velocities into positions & gather telemetry
        let totalKE = 0;
        let maxSpeed = 0;
        for (let i = 0; i < n; i++) {
            const b = bodies[i];
            if (b.isStatic) continue;
            b.x += (b.vx + b.pvx) * dt;
            b.y += (b.vy + b.pvy) * dt;
            b.angle += (b.omega + b.pomega) * dt;

            const speedSq = b.vx * b.vx + b.vy * b.vy;
            const speed = Math.sqrt(speedSq);
            if (speed > maxSpeed) maxSpeed = speed;
            totalKE += 0.5 * b.mass * speedSq + 0.5 * b.inertia * b.omega * b.omega;
        }

        world.lastStats = {
            contactCount: contactCount,
            maxPenetration: maxPen,
            totalKineticEnergy: totalKE,
            maxSpeed: maxSpeed
        };
    }

    function createStackScene(stackHeight, opts) {
        const options = opts || {};
        const world = createWorld(options);
        const groundY = options.groundY != null ? options.groundY : 10.5;
        const boxW = options.boxWidth != null ? options.boxWidth : 1.25;
        const boxH = options.boxHeight != null ? options.boxHeight : 0.72;
        const friction = options.friction != null ? options.friction : 0.6;
        const palette = ['#38bdf8', '#22d3ee', '#34d399', '#a78bfa', '#f472b6', '#fbbf24'];

        world.bodies.push(createBoxBody({
            id: 'ground',
            x: 0,
            y: groundY,
            width: 24,
            height: 1.4,
            isStatic: true,
            friction: friction,
            color: '#1e293b'
        }));

        const groundTop = groundY - 0.7;
        for (let i = 0; i < stackHeight; i++) {
            world.bodies.push(createBoxBody({
                id: 'box-' + i,
                x: 0,
                y: groundTop - (i + 0.5) * boxH,
                width: boxW,
                height: boxH,
                friction: friction,
                restitution: 0.0,
                color: palette[i % palette.length]
            }));
        }
        return world;
    }

    function createPyramidScene(baseCount, opts) {
        const options = opts || {};
        const world = createWorld(options);
        const groundY = options.groundY != null ? options.groundY : 10.5;
        const boxW = 1.05;
        const boxH = 0.68;
        const gap = 0.04;
        const friction = options.friction != null ? options.friction : 0.65;
        const palette = ['#38bdf8', '#22d3ee', '#34d399', '#a78bfa', '#f472b6'];

        world.bodies.push(createBoxBody({
            id: 'ground',
            x: 0,
            y: groundY,
            width: 24,
            height: 1.4,
            isStatic: true,
            friction: friction,
            color: '#1e293b'
        }));

        const groundTop = groundY - 0.7;
        let idx = 0;
        for (let row = 0; row < baseCount; row++) {
            const count = baseCount - row;
            const rowWidth = count * boxW + (count - 1) * gap;
            const startX = -rowWidth * 0.5 + boxW * 0.5;
            const y = groundTop - (row + 0.5) * boxH;
            for (let col = 0; col < count; col++) {
                world.bodies.push(createBoxBody({
                    id: 'pyr-' + idx,
                    x: startX + col * (boxW + gap),
                    y: y,
                    width: boxW,
                    height: boxH,
                    friction: friction,
                    restitution: 0.0,
                    color: palette[row % palette.length]
                }));
                idx++;
            }
        }
        return world;
    }

    // --- Interactive Modal Controller ---
    let modalEl = null;
    let rafId = null;
    let activeWorld = null;
    let paused = false;
    let showContacts = true;
    let showNormals = true;
    let currentScene = 'stack';
    let nextDropId = 1;

    function buildScene(sceneName, warmStart, iterations, friction) {
        const opts = {
            warmStarting: warmStart,
            iterations: iterations,
            friction: friction
        };
        if (sceneName === 'pyramid') {
            return createPyramidScene(6, opts);
        }
        return createStackScene(9, opts);
    }

    function renderWorld(canvas, world) {
        const ctx = canvas.getContext('2d');
        const w = canvas.width;
        const h = canvas.height;
        const pxPerMeter = 42;
        const originX = w * 0.5;
        const originY = 46;

        ctx.fillStyle = '#070b14';
        ctx.fillRect(0, 0, w, h);

        // Subtle grid
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
        ctx.lineWidth = 1;
        for (let gx = (originX % pxPerMeter); gx < w; gx += pxPerMeter) {
            ctx.beginPath();
            ctx.moveTo(gx, 0);
            ctx.lineTo(gx, h);
            ctx.stroke();
        }
        for (let gy = (originY % pxPerMeter); gy < h; gy += pxPerMeter) {
            ctx.beginPath();
            ctx.moveTo(0, gy);
            ctx.lineTo(w, gy);
            ctx.stroke();
        }

        // Draw bodies
        for (let i = 0; i < world.bodies.length; i++) {
            const b = world.bodies[i];
            ctx.save();
            ctx.translate(originX + b.x * pxPerMeter, originY + b.y * pxPerMeter);
            ctx.rotate(b.angle);

            const pw = b.width * pxPerMeter;
            const ph = b.height * pxPerMeter;
            if (b.isStatic) {
                ctx.fillStyle = '#1e293b';
                ctx.strokeStyle = '#475569';
            } else {
                ctx.fillStyle = b.color + '33';
                ctx.strokeStyle = b.color;
            }
            ctx.lineWidth = 1.6;
            ctx.fillRect(-pw * 0.5, -ph * 0.5, pw, ph);
            ctx.strokeRect(-pw * 0.5, -ph * 0.5, pw, ph);

            if (!b.isStatic) {
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.lineTo(pw * 0.38, 0);
                ctx.strokeStyle = 'rgba(248, 250, 252, 0.45)';
                ctx.lineWidth = 1.1;
                ctx.stroke();
            }
            ctx.restore();
        }

        // Draw contact points & impulse normals
        if (showContacts) {
            for (const m of world.manifolds.values()) {
                for (let i = 0; i < m.contacts.length; i++) {
                    const c = m.contacts[i];
                    const cx = originX + c.x * pxPerMeter;
                    const cy = originY + c.y * pxPerMeter;

                    if (showNormals) {
                        const len = clamp(c.Pn * 8, 8, 34);
                        ctx.beginPath();
                        ctx.moveTo(cx, cy);
                        ctx.lineTo(cx + m.nx * len, cy + m.ny * len);
                        ctx.strokeStyle = '#facc15';
                        ctx.lineWidth = 1.5;
                        ctx.stroke();
                    }

                    ctx.beginPath();
                    ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
                    ctx.fillStyle = '#f43f5e';
                    ctx.fill();
                }
            }
        }
    }

    function openModal() {
        if (typeof document === 'undefined') return;
        if (modalEl) {
            modalEl.style.display = 'flex';
            return;
        }

        modalEl = document.createElement('div');
        modalEl.className = 'si2d-modal';
        modalEl.setAttribute('role', 'dialog');
        modalEl.setAttribute('aria-label', 'Sequential-Impulse 2D Rigid-Body Lab');

        modalEl.innerHTML = [
            '<div class="si2d-panel">',
            '  <div class="si2d-header">',
            '    <div>',
            '      <h2 class="si2d-title">Sequential-Impulse 2D Rigid-Body &amp; Friction Lab</h2>',
            '      <p class="si2d-subtitle">Projected Gauss-Seidel solver with SAT clipping, Coulomb friction &amp; warm-starting</p>',
            '    </div>',
            '    <button type="button" class="si2d-close" aria-label="Close">Close</button>',
            '  </div>',
            '  <div class="si2d-controls">',
            '    <label class="si2d-control">Scene',
            '      <select id="si2d-scene">',
            '        <option value="stack">9-Box Tower</option>',
            '        <option value="pyramid">6-Row Pyramid</option>',
            '      </select>',
            '    </label>',
            '    <label class="si2d-control">PGS Iterations: <span id="si2d-iter-val">10</span>',
            '      <input id="si2d-iter" type="range" min="2" max="24" step="1" value="10">',
            '    </label>',
            '    <label class="si2d-control">Friction: <span id="si2d-fric-val">0.60</span>',
            '      <input id="si2d-fric" type="range" min="0" max="1.2" step="0.05" value="0.60">',
            '    </label>',
            '    <label class="si2d-toggle"><input id="si2d-warm" type="checkbox" checked> Warm-Starting</label>',
            '    <label class="si2d-toggle"><input id="si2d-contacts" type="checkbox" checked> Contacts</label>',
            '    <button type="button" id="si2d-pause" class="si2d-btn">Pause</button>',
            '    <button type="button" id="si2d-reset" class="si2d-btn">Reset</button>',
            '  </div>',
            '  <div class="si2d-canvas-wrap">',
            '    <canvas id="si2d-canvas" width="880" height="520"></canvas>',
            '    <div class="si2d-hint">Click canvas to drop a box | Toggle Warm-Starting off at 4-6 iterations to observe stack sag</div>',
            '  </div>',
            '  <div class="si2d-stats">',
            '    <span>Bodies: <strong id="si2d-stat-bodies">0</strong></span>',
            '    <span>Contacts: <strong id="si2d-stat-contacts">0</strong></span>',
            '    <span>Max Penetration: <strong id="si2d-stat-pen">0.0000</strong> m</span>',
            '    <span>Kinetic Energy: <strong id="si2d-stat-ke">0.00</strong> J</span>',
            '  </div>',
            '</div>'
        ].join('\n');

        document.body.appendChild(modalEl);

        const canvas = modalEl.querySelector('#si2d-canvas');
        const sceneSel = modalEl.querySelector('#si2d-scene');
        const iterInput = modalEl.querySelector('#si2d-iter');
        const iterVal = modalEl.querySelector('#si2d-iter-val');
        const fricInput = modalEl.querySelector('#si2d-fric');
        const fricVal = modalEl.querySelector('#si2d-fric-val');
        const warmInput = modalEl.querySelector('#si2d-warm');
        const contactsInput = modalEl.querySelector('#si2d-contacts');
        const pauseBtn = modalEl.querySelector('#si2d-pause');
        const resetBtn = modalEl.querySelector('#si2d-reset');
        const closeBtn = modalEl.querySelector('.si2d-close');

        function rebuild() {
            currentScene = sceneSel.value;
            activeWorld = buildScene(
                currentScene,
                warmInput.checked,
                parseInt(iterInput.value, 10),
                parseFloat(fricInput.value)
            );
        }

        rebuild();

        sceneSel.addEventListener('change', rebuild);
        resetBtn.addEventListener('click', rebuild);
        warmInput.addEventListener('change', function () {
            if (activeWorld) activeWorld.warmStarting = warmInput.checked;
        });
        contactsInput.addEventListener('change', function () {
            showContacts = contactsInput.checked;
        });
        iterInput.addEventListener('input', function () {
            iterVal.textContent = iterInput.value;
            if (activeWorld) activeWorld.iterations = parseInt(iterInput.value, 10);
        });
        fricInput.addEventListener('input', function () {
            const f = parseFloat(fricInput.value);
            fricVal.textContent = f.toFixed(2);
            if (activeWorld) {
                for (let i = 0; i < activeWorld.bodies.length; i++) {
                    activeWorld.bodies[i].friction = f;
                }
            }
        });
        pauseBtn.addEventListener('click', function () {
            paused = !paused;
            pauseBtn.textContent = paused ? 'Resume' : 'Pause';
        });
        closeBtn.addEventListener('click', closeModal);

        canvas.addEventListener('click', function (ev) {
            if (!activeWorld) return;
            const rect = canvas.getBoundingClientRect();
            const sx = (ev.clientX - rect.left) * (canvas.width / rect.width);
            const sy = (ev.clientY - rect.top) * (canvas.height / rect.height);
            const wx = (sx - canvas.width * 0.5) / 42;
            const wy = (sy - 46) / 42;
            activeWorld.bodies.push(createBoxBody({
                id: 'drop-' + (nextDropId++),
                x: wx,
                y: wy,
                width: 1.1,
                height: 0.75,
                friction: parseFloat(fricInput.value),
                restitution: 0.05,
                color: '#fb923c'
            }));
        });

        function loop() {
            if (!modalEl || modalEl.style.display === 'none') return;
            if (!paused && activeWorld) {
                stepWorld(activeWorld, 1 / 60);
            }
            if (activeWorld) {
                renderWorld(canvas, activeWorld);
                modalEl.querySelector('#si2d-stat-bodies').textContent = String(activeWorld.bodies.length - 1);
                modalEl.querySelector('#si2d-stat-contacts').textContent = String(activeWorld.lastStats.contactCount);
                modalEl.querySelector('#si2d-stat-pen').textContent = activeWorld.lastStats.maxPenetration.toFixed(4);
                modalEl.querySelector('#si2d-stat-ke').textContent = activeWorld.lastStats.totalKineticEnergy.toFixed(2);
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
        createBoxBody: createBoxBody,
        collideBoxes: collideBoxes,
        createWorld: createWorld,
        stepWorld: stepWorld,
        createStackScene: createStackScene,
        createPyramidScene: createPyramidScene,
        openModal: openModal,
        closeModal: closeModal
    };
}));
