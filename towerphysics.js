'use strict';

const FIXED_DT = 1 / 120;
const GRAVITY = -22;
const GROUND_Y = 0;
const SLOP = 0.02;
const POS_CORRECT = 0.22;
const VEL_ITER = 30;
const POS_ITER = 1;
const SLEEP_SPEED2 = 0.12;
const SLEEP_OMEGA = 0.22;
const SLEEP_TIME = 0.35;
const RESTITUTION = 0;
const FRICTION = 0.85;

function shapeFromCells(cells) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of cells) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  let comX = 0;
  let comY = 0;
  for (const [x, y] of cells) {
    comX += x + 0.5;
    comY += y + 0.5;
  }
  comX /= cells.length;
  comY /= cells.length;
  const boxes = cells.map(([x, y]) => [x + 0.5 - comX, y + 0.5 - comY]);
  let minBx = Infinity;
  let maxBx = -Infinity;
  let minBy = Infinity;
  let maxBy = -Infinity;
  for (const [bx, by] of boxes) {
    if (bx < minBx) minBx = bx;
    if (bx > maxBx) maxBx = bx;
    if (by < minBy) minBy = by;
    if (by > maxBy) maxBy = by;
  }
  let radius = 0;
  for (const [bx, by] of boxes) {
    const r = Math.hypot(bx, by) + Math.SQRT1_2;
    if (r > radius) radius = r;
  }
  return {
    boxes,
    left: minBx - 0.5,
    right: maxBx + 0.5,
    bottom: minBy - 0.5,
    top: maxBy + 0.5,
    w: maxBx - minBx + 1,
    h: maxBy - minBy + 1,
    radius,
  };
}

function makeBody(opts) {
  const boxes = opts.boxes || shapeFromCells(opts.cells).boxes;
  let inertia = 0;
  let radius = 0;
  for (const [bx, by] of boxes) {
    inertia += bx * bx + by * by + 1 / 6;
    const r = Math.hypot(bx, by) + Math.SQRT1_2;
    if (r > radius) radius = r;
  }
  const mass = boxes.length;
  return {
    id: opts.id,
    playerId: opts.playerId,
    shape: opts.shape,
    color: opts.color,
    boxes,
    x: opts.x,
    y: opts.y,
    angle: opts.angle || 0,
    vx: opts.vx || 0,
    vy: opts.vy || 0,
    omega: opts.omega || 0,
    mass,
    invMass: 1 / mass,
    inertia,
    invInertia: 1 / inertia,
    radius,
    awake: true,
    solid: false,
    _c: 1,
    _s: 0,
  };
}

function createWorld() {
  const bodies = [];
  let acc = 0;
  let sleepTimer = 0;

  function wakeNonSolid() {
    sleepTimer = 0;
    for (const b of bodies) {
      if (b.solid) continue;
      b.awake = true;
    }
  }

  function addBody(opts) {
    const b = makeBody(opts);
    bodies.push(b);
    wakeNonSolid();
    return b;
  }

  function freezeBody(body) {
    if (!body || body.solid) return;
    body.solid = true;
    body.awake = false;
    body.invMass = 0;
    body.invInertia = 0;
    body.vx = 0;
    body.vy = 0;
    body.omega = 0;
  }

  function removeBody(id) {
    const i = bodies.findIndex((b) => b.id === id);
    if (i >= 0) bodies.splice(i, 1);
  }

  function applyImpulse(b, ix, iy, rx, ry) {
    if (!b) return;
    b.vx += ix * b.invMass;
    b.vy += iy * b.invMass;
    b.omega += (rx * iy - ry * ix) * b.invInertia;
  }

  function boxCorners(cx, cy, c, s) {
    return [
      { x: cx + c * 0.5 - s * 0.5, y: cy + s * 0.5 + c * 0.5 },
      { x: cx + c * 0.5 + s * 0.5, y: cy + s * 0.5 - c * 0.5 },
      { x: cx - c * 0.5 + s * 0.5, y: cy - s * 0.5 - c * 0.5 },
      { x: cx - c * 0.5 - s * 0.5, y: cy - s * 0.5 + c * 0.5 },
    ];
  }

  function pointInBox(px, py, cx, cy, c, s) {
    const dx = px - cx;
    const dy = py - cy;
    const lx = dx * c + dy * s;
    const ly = -dx * s + dy * c;
    return Math.abs(lx) <= 0.502 && Math.abs(ly) <= 0.502;
  }

  function supportPoint(cx, cy, c, s, dx, dy) {
    let best = null;
    let bestD = -Infinity;
    for (const p of boxCorners(cx, cy, c, s)) {
      const d = p.x * dx + p.y * dy;
      if (d > bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  function obbContact(a, boxA, b, boxB) {
    const acx = a.x + a._c * boxA[0] - a._s * boxA[1];
    const acy = a.y + a._s * boxA[0] + a._c * boxA[1];
    const bcx = b.x + b._c * boxB[0] - b._s * boxB[1];
    const bcy = b.y + b._s * boxB[0] + b._c * boxB[1];
    const dx = bcx - acx;
    const dy = bcy - acy;
    const axes = [
      [a._c, a._s],
      [-a._s, a._c],
      [b._c, b._s],
      [-b._s, b._c],
    ];
    let minPen = Infinity;
    let nx = 0;
    let ny = 0;
    let refIsA = true;
    for (let ai = 0; ai < 4; ai++) {
      const ux = axes[ai][0];
      const uy = axes[ai][1];
      const rA = 0.5 * Math.abs(a._c * ux + a._s * uy) + 0.5 * Math.abs(-a._s * ux + a._c * uy);
      const rB = 0.5 * Math.abs(b._c * ux + b._s * uy) + 0.5 * Math.abs(-b._s * ux + b._c * uy);
      const dist = dx * ux + dy * uy;
      const pen = rA + rB - Math.abs(dist);
      if (pen <= 0) return null;
      if (pen < minPen) {
        minPen = pen;
        const sign = dist < 0 ? -1 : 1;
        nx = ux * sign;
        ny = uy * sign;
        refIsA = ai < 2;
      }
    }
    const refCx = refIsA ? acx : bcx;
    const refCy = refIsA ? acy : bcy;
    const refC = refIsA ? a._c : b._c;
    const refS = refIsA ? a._s : b._s;
    const incCx = refIsA ? bcx : acx;
    const incCy = refIsA ? bcy : acy;
    const incC = refIsA ? b._c : a._c;
    const incS = refIsA ? b._s : a._s;
    const rnx = refIsA ? nx : -nx;
    const rny = refIsA ? ny : -ny;
    const refFx = refCx + rnx * 0.5;
    const refFy = refCy + rny * 0.5;
    const tanx = -rny;
    const tany = rnx;
    let incNx = incC;
    let incNy = incS;
    let bestDot = incC * rnx + incS * rny;
    const cands = [
      [incC, incS],
      [-incC, -incS],
      [-incS, incC],
      [incS, -incC],
    ];
    for (const [cx, cy] of cands) {
      const d = cx * rnx + cy * rny;
      if (d < bestDot) {
        bestDot = d;
        incNx = cx;
        incNy = cy;
      }
    }
    const incFx = incCx + incNx * 0.5;
    const incFy = incCy + incNy * 0.5;
    const incTx = -incNy;
    const incTy = incNx;
    const p1x = incFx - incTx * 0.5;
    const p1y = incFy - incTy * 0.5;
    const p2x = incFx + incTx * 0.5;
    const p2y = incFy + incTy * 0.5;
    const refMid = refFx * tanx + refFy * tany;
    const lo = refMid - 0.5;
    const hi = refMid + 0.5;
    const d1 = p1x * tanx + p1y * tany;
    const d2 = p2x * tanx + p2y * tany;
    let s0 = 0;
    let s1 = 1;
    const dd = d2 - d1;
    if (Math.abs(dd) < 1e-9) {
      if (d1 < lo - 1e-5 || d1 > hi + 1e-5) return null;
    } else {
      let t0 = (lo - d1) / dd;
      let t1 = (hi - d1) / dd;
      if (t0 > t1) {
        const tmp = t0;
        t0 = t1;
        t1 = tmp;
      }
      s0 = Math.max(0, t0);
      s1 = Math.min(1, t1);
      if (s0 > s1 + 1e-5) return null;
    }
    const outPts = [];
    for (const s of s0 === s1 ? [s0] : [s0, s1]) {
      const px = p1x + (p2x - p1x) * s;
      const py = p1y + (p2y - p1y) * s;
      const pen = (refFx - px) * rnx + (refFy - py) * rny;
      if (pen > 0) outPts.push({ x: px, y: py, pen });
    }
    if (!outPts.length) return null;
    let penVal = 0;
    for (const p of outPts) if (p.pen > penVal) penVal = p.pen;
    if (penVal <= 0) return null;
    return { nx, ny, pen: penVal, points: outPts };
  }

  function substep(dt) {
    let anyAwake = false;
    for (const b of bodies) {
      if (!b.awake || b.solid) {
        b._c = Math.cos(b.angle);
        b._s = Math.sin(b.angle);
        continue;
      }
      anyAwake = true;
      b.vy += GRAVITY * dt;
      b.vx *= 1 - 0.08 * dt;
      b.omega *= Math.exp(-1.8 * dt);
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > 40) {
        b.vx = (b.vx / sp) * 40;
        b.vy = (b.vy / sp) * 40;
      }
      if (Math.abs(b.omega) > 14) b.omega = Math.sign(b.omega) * 14;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += b.omega * dt;
      b._c = Math.cos(b.angle);
      b._s = Math.sin(b.angle);
    }
    if (!anyAwake) return;

    const contacts = [];
    for (const b of bodies) {
      if (!b.awake || b.solid) continue;
      for (const box of b.boxes) {
        const cx = b.x + b._c * box[0] - b._s * box[1];
        const cy = b.y + b._s * box[0] + b._c * box[1];
        const corners = boxCorners(cx, cy, b._c, b._s);
        for (const p of corners) {
          if (p.y < GROUND_Y) {
            contacts.push({
              a: null,
              b,
              px: p.x,
              py: GROUND_Y,
              nx: 0,
              ny: 1,
              pen: GROUND_Y - p.y,
              jn: 0,
              jt: 0,
            });
          }
        }
      }
    }

    const n = bodies.length;
    for (let i = 0; i < n; i++) {
      const a = bodies[i];
      for (let j = i + 1; j < n; j++) {
        const b = bodies[j];
        if (!a.awake && !b.awake) continue;
        const ddx = b.x - a.x;
        const ddy = b.y - a.y;
        const maxDist = a.radius + b.radius + 0.15;
        if (ddx * ddx + ddy * ddy > maxDist * maxDist) continue;
        for (const boxA of a.boxes) {
          for (const boxB of b.boxes) {
            const hit = obbContact(a, boxA, b, boxB);
            if (!hit) continue;
            for (const pt of hit.points) {
              contacts.push({
                a,
                b,
                px: pt.x,
                py: pt.y,
                nx: hit.nx,
                ny: hit.ny,
                pen: Number.isFinite(pt.pen) ? pt.pen : hit.pen,
                jn: 0,
                jt: 0,
              });
            }
          }
        }
      }
    }

    if (!contacts.length) {
      finalizeSleep(dt);
      return;
    }

    for (const c of contacts) {
      const a = c.a;
      const b = c.b;
      const activeA = !!(a && a.awake && !a.solid);
      const activeB = !!(b && b.awake && !b.solid);
      c.rAx = a ? c.px - a.x : 0;
      c.rAy = a ? c.py - a.y : 0;
      c.rBx = b ? c.px - b.x : 0;
      c.rBy = b ? c.py - b.y : 0;
      c.invMassA = activeA ? a.invMass : 0;
      c.invMassB = activeB ? b.invMass : 0;
      c.invIA = activeA ? a.invInertia : 0;
      c.invIB = activeB ? b.invInertia : 0;
    }

    for (let iter = 0; iter < VEL_ITER; iter++) {
      for (const c of contacts) {
        const a = c.a;
        const b = c.b;
        const nx = c.nx;
        const ny = c.ny;
        const tx = -ny;
        const ty = nx;
        const rAx = c.rAx;
        const rAy = c.rAy;
        const rBx = c.rBx;
        const rBy = c.rBy;
        let rvx = 0;
        let rvy = 0;
        if (b) {
          rvx += b.vx - b.omega * rBy;
          rvy += b.vy + b.omega * rBx;
        }
        if (a) {
          rvx -= a.vx - a.omega * rAy;
          rvy -= a.vy + a.omega * rAx;
        }
        const rnA = rAx * ny - rAy * nx;
        const rnB = rBx * ny - rBy * nx;
        const denomN = c.invMassA + c.invMassB + c.invIA * rnA * rnA + c.invIB * rnB * rnB;
        if (denomN > 0) {
          const vn = rvx * nx + rvy * ny;
          const bias = vn < -1 ? RESTITUTION * -vn : 0;
          const lambda = -(vn - bias) / denomN;
          const newJn = Math.max(0, c.jn + lambda);
          const dJn = newJn - c.jn;
          c.jn = newJn;
          if (dJn !== 0) {
            applyImpulse(b, dJn * nx, dJn * ny, rBx, rBy);
            applyImpulse(a, -dJn * nx, -dJn * ny, rAx, rAy);
          }
        }
        let rvtx = 0;
        let rvty = 0;
        if (b) {
          rvtx += b.vx - b.omega * rBy;
          rvty += b.vy + b.omega * rBx;
        }
        if (a) {
          rvtx -= a.vx - a.omega * rAy;
          rvty -= a.vy + a.omega * rAx;
        }
        const rtA = rAx * ty - rAy * tx;
        const rtB = rBx * ty - rBy * tx;
        const denomT = c.invMassA + c.invMassB + c.invIA * rtA * rtA + c.invIB * rtB * rtB;
        if (denomT > 0) {
          const vt = rvtx * tx + rvty * ty;
          const lambdaT = -vt / denomT;
          const maxF = FRICTION * c.jn;
          const newJt = Math.max(-maxF, Math.min(maxF, c.jt + lambdaT));
          const dJt = newJt - c.jt;
          c.jt = newJt;
          if (dJt !== 0) {
            applyImpulse(b, dJt * tx, dJt * ty, rBx, rBy);
            applyImpulse(a, -dJt * tx, -dJt * ty, rAx, rAy);
          }
        }
      }
    }

    for (let iter = 0; iter < POS_ITER; iter++) {
      for (const c of contacts) {
        const corrBase = Math.max(0, c.pen - SLOP) * POS_CORRECT;
        if (corrBase <= 0) continue;
        const a = c.a;
        const b = c.b;
        const nx = c.nx;
        const ny = c.ny;
        const rAx = a ? c.px - a.x : 0;
        const rAy = a ? c.py - a.y : 0;
        const rBx = b ? c.px - b.x : 0;
        const rBy = b ? c.py - b.y : 0;
        const rnA = rAx * ny - rAy * nx;
        const rnB = rBx * ny - rBy * nx;
        const invA = c.invMassA;
        const invB = c.invMassB;
        const invIA = c.invIA;
        const invIB = c.invIB;
        const denom = invA + invB + invIA * rnA * rnA + invIB * rnB * rnB;
        if (denom <= 0) continue;
        const corr = corrBase / denom;
        if (b) {
          b.x += corr * nx * invB;
          b.y += corr * ny * invB;
          b.angle += corr * rnB * invIB;
          b._c = Math.cos(b.angle);
          b._s = Math.sin(b.angle);
        }
        if (a) {
          a.x -= corr * nx * invA;
          a.y -= corr * ny * invA;
          a.angle -= corr * rnA * invIA;
          a._c = Math.cos(a.angle);
          a._s = Math.sin(a.angle);
        }
      }
    }

    finalizeSleep(dt);
  }

  function finalizeSleep(dt) {
    let allSlow = true;
    for (const b of bodies) {
      if (b.solid || !b.awake) continue;
      if (b.vx * b.vx + b.vy * b.vy > SLEEP_SPEED2 || Math.abs(b.omega) > SLEEP_OMEGA) {
        allSlow = false;
        break;
      }
    }
    if (!allSlow) {
      sleepTimer = 0;
      return;
    }
    sleepTimer += dt;
    if (sleepTimer >= SLEEP_TIME) {
      sleepTimer = 0;
      for (const b of bodies) {
        if (b.solid) continue;
        b.awake = false;
        b.vx = 0;
        b.vy = 0;
        b.omega = 0;
      }
    }
  }

  function step(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    acc += Math.min(0.12, dt);
    let steps = 0;
    while (acc >= FIXED_DT && steps < 16) {
      substep(FIXED_DT);
      acc -= FIXED_DT;
      steps += 1;
    }
    if (steps >= 16) acc = 0;
  }

  function sleepAll() {
    for (const b of bodies) {
      b.awake = false;
      b.vx = 0;
      b.vy = 0;
      b.omega = 0;
    }
    sleepTimer = 0;
  }

  function isSettled() {
    for (const b of bodies) {
      if (b.solid || !b.awake) continue;
      if (b.vx * b.vx + b.vy * b.vy > 0.06 || Math.abs(b.omega) > 0.08) return false;
    }
    return true;
  }

  function maxTop() {
    let top = 0;
    for (const b of bodies) {
      const c = Math.cos(b.angle);
      const s = Math.sin(b.angle);
      for (const box of b.boxes) {
        for (const p of boxCorners(b.x + c * box[0] - s * box[1], b.y + s * box[0] + c * box[1], c, s)) {
          if (p.y > top) top = p.y;
        }
      }
    }
    return top;
  }

  return { bodies, addBody, removeBody, freezeBody, wakeNonSolid, step, sleepAll, isSettled, maxTop };
}

module.exports = { createWorld, shapeFromCells, makeBody, FIXED_DT, GRAVITY };
