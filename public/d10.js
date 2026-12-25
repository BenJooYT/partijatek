(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.D10 = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DEG = Math.PI / 180;
  const COS36 = Math.cos(36 * DEG);
  const Z1 = 0.135;
  const H = Z1 * ((1 + COS36) / (1 - COS36));

  function add(a, b) {
    return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  }
  function sub(a, b) {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  }
  function scale(a, s) {
    return [a[0] * s, a[1] * s, a[2] * s];
  }
  function dot(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  }
  function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function length(a) {
    return Math.hypot(a[0], a[1], a[2]);
  }
  function norm3(a) {
    const l = length(a) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  }

  function qNorm(q) {
    const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
    return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
  }
  function qMul(a, b) {
    return [
      a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
      a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
      a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
      a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0],
    ];
  }
  function qConj(q) {
    return [q[0], -q[1], -q[2], -q[3]];
  }
  function qFromAxisAngle(axis, angle) {
    const a = norm3(axis);
    const s = Math.sin(angle / 2);
    return [Math.cos(angle / 2), a[0] * s, a[1] * s, a[2] * s];
  }
  function qRotate(q, v) {
    const u = [q[1], q[2], q[3]];
    const uv = cross(u, v);
    const uuv = cross(u, uv);
    return [
      v[0] + 2 * (q[0] * uv[0] + uuv[0]),
      v[1] + 2 * (q[0] * uv[1] + uuv[1]),
      v[2] + 2 * (q[0] * uv[2] + uuv[2]),
    ];
  }
  function qSlerp(a, b, t) {
    let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    let bb = b;
    if (d < 0) {
      d = -d;
      bb = [-b[0], -b[1], -b[2], -b[3]];
    }
    if (d > 0.9995) {
      return qNorm([
        a[0] + (bb[0] - a[0]) * t,
        a[1] + (bb[1] - a[1]) * t,
        a[2] + (bb[2] - a[2]) * t,
        a[3] + (bb[3] - a[3]) * t,
      ]);
    }
    const th0 = Math.acos(Math.min(1, Math.max(-1, d)));
    const th = th0 * t;
    const s0 = Math.sin(th0);
    const sA = Math.sin(th0 - th) / s0;
    const sB = Math.sin(th) / s0;
    return [
      a[0] * sA + bb[0] * sB,
      a[1] * sA + bb[1] * sB,
      a[2] * sA + bb[2] * sB,
      a[3] * sA + bb[3] * sB,
    ];
  }
  function qFromTo(a, b) {
    const aa = norm3(a);
    const bb = norm3(b);
    const d = dot(aa, bb);
    if (d > 0.99999) return [1, 0, 0, 0];
    if (d < -0.99999) {
      let ax = cross(aa, [1, 0, 0]);
      if (length(ax) < 0.01) ax = cross(aa, [0, 1, 0]);
      return qFromAxisAngle(ax, Math.PI);
    }
    const c = cross(aa, bb);
    return qNorm([1 + d, c[0], c[1], c[2]]);
  }
  function qFromMatrix(R) {
    const m00 = R[0][0],
      m01 = R[0][1],
      m02 = R[0][2],
      m10 = R[1][0],
      m11 = R[1][1],
      m12 = R[1][2],
      m20 = R[2][0],
      m21 = R[2][1],
      m22 = R[2][2];
    const tr = m00 + m11 + m22;
    let q;
    if (tr > 0) {
      const s = Math.sqrt(tr + 1) * 2;
      q = [(s / 4), (m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s];
    } else if (m00 > m11 && m00 > m22) {
      const s = Math.sqrt(1 + m00 - m11 - m22) * 2;
      q = [(m21 - m12) / s, (s / 4), (m01 + m10) / s, (m02 + m20) / s];
    } else if (m11 > m22) {
      const s = Math.sqrt(1 + m11 - m00 - m22) * 2;
      q = [(m02 - m20) / s, (m01 + m10) / s, (s / 4), (m12 + m21) / s];
    } else {
      const s = Math.sqrt(1 + m22 - m00 - m11) * 2;
      q = [(m10 - m01) / s, (m02 + m20) / s, (m12 + m21) / s, (s / 4)];
    }
    return qNorm(q);
  }

  /* Pentagonal trapezohedron (d10) geometry */
  const verts = [];
  verts[0] = [0, 0, H];
  verts[1] = [0, 0, -H];
  for (let i = 0; i < 5; i++) {
    const a = (36 + i * 72) * DEG;
    verts[2 + i] = [Math.cos(a), Math.sin(a), Z1];
  }
  for (let i = 0; i < 5; i++) {
    const a = i * 72 * DEG;
    verts[7 + i] = [Math.cos(a), Math.sin(a), -Z1];
  }
  const Ti = (i) => 2 + (((i % 5) + 5) % 5);
  const Si = (i) => 7 + (((i % 5) + 5) % 5);
  const faces = [];
  for (let i = 0; i < 5; i++) {
    faces.push({ value: i + 1, idx: [0, Ti(i), Si(i), Ti(i - 1)], apex: 0 });
    faces.push({ value: 6 + i, idx: [1, Si(i), Ti(i), Si(i + 1)], apex: 1 });
  }

  const TILT = norm3([0.15, -0.18, 0.97]);
  for (const f of faces) {
    const p = f.idx.map((i) => verts[i]);
    const c = scale(p.reduce((a, v) => add(a, v), [0, 0, 0]), 0.25);
    let n = norm3(cross(sub(p[2], p[0]), sub(p[3], p[1])));
    if (dot(n, c) < 0) n = scale(n, -1);
    let up = sub(verts[f.apex], c);
    up = norm3(sub(up, scale(n, dot(up, n))));
    f.c = c;
    f.n = n;
    f.up = up;
    f.right = norm3(cross(n, up));
  }

  function fitSquareOnFace(f) {
    const right = norm3(cross(f.up, f.n));
    const pts = f.idx.map((i) => {
      const d = sub(verts[i], f.c);
      return [dot(d, right), dot(d, f.up)];
    });
    let hMax = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      let nx = -(b[1] - a[1]);
      let ny = b[0] - a[0];
      const nl = Math.hypot(nx, ny) || 1;
      nx /= nl;
      ny /= nl;
      if (nx * -a[0] + ny * -a[1] < 0) {
        nx = -nx;
        ny = -ny;
      }
      const d = nx * a[0] + ny * a[1];
      if (d < 0) {
        const denom = Math.abs(nx) + Math.abs(ny);
        if (denom > 1e-9) hMax = Math.min(hMax, -d / denom);
      }
    }
    return { right, h: (isFinite(hMax) ? hMax : 0.25) * 0.88 };
  }

  for (const f of faces) {
    const fit = fitSquareOnFace(f);
    f.texRight = fit.right;
    f.texHalf = fit.h;
  }

  function targetQuatFor(value) {
    const f = faces.find((x) => x.value === value) || faces[0];
    const tUp = norm3(sub([0, 1, 0], scale(TILT, TILT[1])));
    const tRight = norm3(cross(TILT, tUp));
    const L = [
      [f.up[0], f.right[0], f.n[0]],
      [f.up[1], f.right[1], f.n[1]],
      [f.up[2], f.right[2], f.n[2]],
    ];
    const T = [
      [tUp[0], tRight[0], TILT[0]],
      [tUp[1], tRight[1], TILT[1]],
      [tUp[2], tRight[2], TILT[2]],
    ];
    const R = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        R[r][c] = T[r][0] * L[c][0] + T[r][1] * L[c][1] + T[r][2] * L[c][2];
      }
    }
    return qFromMatrix(R);
  }

  const targets = {};
  for (let v = 1; v <= 10; v++) targets[v] = targetQuatFor(v);

  function randomUnitAxis() {
    while (true) {
      const x = Math.random() * 2 - 1;
      const y = Math.random() * 2 - 1;
      const z = Math.random() * 2 - 1;
      const l = Math.hypot(x, y, z);
      if (l > 0.15 && l <= 1) return [x / l, y / l, z / l];
    }
  }
  function randomQuat() {
    return qFromAxisAngle(randomUnitAxis(), Math.random() * Math.PI * 2);
  }

  function makeRoll(fromQ, value, duration) {
    const qFrom = qNorm(fromQ || randomQuat());
    const v = Math.max(1, Math.min(10, Math.round(value)));
    const qT = targets[v];
    let rel = qNorm(qMul(qT, qConj(qFrom)));
    if (rel[0] < 0) rel = rel.map((x) => -x);
    const w = Math.min(1, Math.max(-1, rel[0]));
    const angle = 2 * Math.acos(w);
    let axis;
    const s = Math.sqrt(Math.max(0, 1 - w * w));
    if (s < 1e-4) axis = randomUnitAxis();
    else axis = [rel[1] / s, rel[2] / s, rel[3] / s];
    const turns = 2;
    const total = angle + Math.PI * 2 * turns;
    return {
      value: v,
      duration,
      fromQ: qFrom,
      targetQ: qT,
      endQ: qT,
      qAt(elapsed) {
        const u = Math.max(0, Math.min(1, elapsed / duration));
        const e = 1 - Math.pow(1 - u, 3);
        return qNorm(qMul(qFromAxisAngle(axis, total * e), qFrom));
      },
    };
  }

  function integrateQuat(q, omega, dt) {
    const speed = Math.hypot(omega[0], omega[1], omega[2]);
    if (speed < 1e-5) return q;
    return qNorm(qMul(qFromAxisAngle([omega[0] / speed, omega[1] / speed, omega[2] / speed], speed * dt), q));
  }

  function interpolateSnapshots(snaps, targetT) {
    if (!snaps || !snaps.length) return null;
    if (snaps.length === 1 || targetT <= snaps[0].t) return snaps[0].q;
    const last = snaps[snaps.length - 1];
    if (targetT >= last.t) return last.q;
    for (let i = 1; i < snaps.length; i++) {
      const a = snaps[i - 1];
      const b = snaps[i];
      if (targetT <= b.t) {
        const span = b.t - a.t || 1;
        const f = Math.max(0, Math.min(1, (targetT - a.t) / span));
        return qSlerp(a.q, b.q, f);
      }
    }
    return last.q;
  }

  const TEX_SIZE = 256;
  const TEX_GRID = 8;
  const TEX_CELL = TEX_SIZE / TEX_GRID;
  const FONT_STACK = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  let digitTextures = null;

  function buildDigitTexture(value) {
    if (typeof document === 'undefined') return null;
    const size = TEX_SIZE;
    const tex = document.createElement('canvas');
    tex.width = size;
    tex.height = size;
    const g = tex.getContext('2d');
    if (!g) return null;
    const text = String(value);
    let fontPx = size * 0.78;
    const setFont = () => {
      g.font = `900 ${fontPx.toFixed(1)}px ${FONT_STACK}`;
    };
    setFont();
    let m = g.measureText(text);
    const measureHeight = (mm) =>
      typeof mm.actualBoundingBoxAscent === 'number'
        ? mm.actualBoundingBoxAscent + mm.actualBoundingBoxDescent
        : fontPx * 0.72;
    let gw = Math.max(1, m.width);
    let gh = Math.max(1, measureHeight(m));
    const fit = Math.min(1, (size * 0.74) / gw, (size * 0.74) / gh);
    if (fit < 1) {
      fontPx *= fit;
      setFont();
      m = g.measureText(text);
      gw = Math.max(1, m.width);
      gh = Math.max(1, measureHeight(m));
    }
    const asc = typeof m.actualBoundingBoxAscent === 'number' ? m.actualBoundingBoxAscent : gh * 0.75;
    const desc = typeof m.actualBoundingBoxDescent === 'number' ? m.actualBoundingBoxDescent : gh * 0.25;
    const ty = size / 2 + (asc - desc) / 2;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.fillStyle = '#2a1709';
    g.fillText(text, size / 2, ty);
    const active = [];
    const img = g.getImageData(0, 0, size, size).data;
    for (let j = 0; j < TEX_GRID; j++) {
      for (let i = 0; i < TEX_GRID; i++) {
        const x0 = Math.floor(i * TEX_CELL);
        const x1 = Math.ceil((i + 1) * TEX_CELL);
        const y0 = Math.floor(j * TEX_CELL);
        const y1 = Math.ceil((j + 1) * TEX_CELL);
        let hit = false;
        for (let y = y0; y < y1 && !hit; y += 2) {
          for (let x = x0; x < x1; x += 2) {
            if (img[(y * size + x) * 4 + 3] > 6) {
              hit = true;
              break;
            }
          }
        }
        if (hit) active.push([i, j]);
      }
    }
    return { canvas: tex, active };
  }

  function getDigitTextures() {
    if (!digitTextures) {
      digitTextures = {};
      for (let v = 1; v <= 10; v++) {
        const tex = buildDigitTexture(v);
        if (tex) digitTextures[v] = tex;
      }
    }
    return digitTextures;
  }

  function create(canvas) {
    const ctx = canvas.getContext('2d');
    const textures = getDigitTextures();
    const renderer = {
      canvas,
      ctx,
      lastQ: null,
      draw(q, opts) {
        opts = opts || {};
        const w = canvas.clientWidth || canvas.width || 120;
        const h = canvas.clientHeight || canvas.height || 120;
        if (!w || !h) return;
        const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
        const pw = Math.round(w * dpr);
        const ph = Math.round(h * dpr);
        if (canvas.width !== pw || canvas.height !== ph) {
          canvas.width = pw;
          canvas.height = ph;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        renderer.lastQ = q;
        const cx = w / 2;
        const cy = h / 2;
        const camZ = 4.6;
        const sc = Math.min(w, h) * 0.31;
        ctx.save();
        const grad = ctx.createRadialGradient(cx, h * 0.84, 1, cx, h * 0.84, w * 0.26);
        grad.addColorStop(0, 'rgba(0,0,0,.42)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(cx, h * 0.84, w * 0.24, h * 0.055, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        const P = verts.map((v) => {
          const rv = qRotate(q, v);
          const persp = camZ / (camZ - rv[2]);
          return { x: cx + rv[0] * persp * sc, y: cy - rv[1] * persp * sc, z: rv[2], rv };
        });
        const vis = [];
        for (const f of faces) {
          const rn = qRotate(q, f.n);
          const rc = qRotate(q, f.c);
          const view = [-rc[0], -rc[1], camZ - rc[2]];
          if (dot(rn, view) <= 0.015) continue;
          vis.push({ f, rn, rc, z: rc[2] });
        }
        vis.sort((a, b) => a.z - b.z);
        const light = norm3([-0.35, 0.55, 0.72]);
        const edge = Math.max(1, Math.min(w, h) * 0.011);
        const minDim = Math.min(w, h);
        for (const item of vis) {
          const f = item.f;
          const pts = f.idx.map((i) => P[i]);
          const lam = Math.max(0, dot(item.rn, light));
          const bright = 0.5 + 0.5 * lam;
          const rC = Math.round(244 * bright + 42 * (1 - bright));
          const gC = Math.round(231 * bright + 47 * (1 - bright));
          const bC = Math.round(199 * bright + 86 * (1 - bright));
          ctx.beginPath();
          pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
          ctx.closePath();
          ctx.fillStyle = `rgb(${rC},${gC},${bC})`;
          ctx.fill();
          ctx.lineWidth = edge;
          ctx.lineJoin = 'round';
          ctx.strokeStyle = 'rgba(42,28,16,.6)';
          ctx.stroke();

          const tex = textures[f.value];
          if (!tex) continue;
          const vx = -item.rc[0];
          const vy = -item.rc[1];
          const vz = camZ - item.rc[2];
          const facing = dot(item.rn, [vx, vy, vz]) / (Math.hypot(vx, vy, vz) || 1);
          if (facing < 0.06) continue;
          let area = 0;
          for (let i = 0; i < pts.length; i++) {
            const a = pts[i];
            const b = pts[(i + 1) % pts.length];
            area += a.x * b.y - b.x * a.y;
          }
          if (Math.abs(area) * 0.5 < minDim * minDim * 0.006) continue;
          const rRight = qRotate(q, f.texRight);
          const rUp = qRotate(q, f.up);
          const span = f.texHalf * 2;
          const projectLocal = (u, v) => {
            const rx = item.rc[0] + rRight[0] * u + rUp[0] * v;
            const ry = item.rc[1] + rRight[1] * u + rUp[1] * v;
            const rz = item.rc[2] + rRight[2] * u + rUp[2] * v;
            const persp = camZ / (camZ - rz);
            return [cx + rx * persp * sc, cy - ry * persp * sc];
          };
          ctx.save();
          ctx.globalAlpha = opts.dim ? 0.5 : 0.94;
          for (const cellIdx of tex.active) {
            const gi = cellIdx[0];
            const gj = cellIdx[1];
            const s0 = gi / TEX_GRID;
            const s1 = (gi + 1) / TEX_GRID;
            const t0 = gj / TEX_GRID;
            const t1 = (gj + 1) / TEX_GRID;
            const u0 = (s0 - 0.5) * span;
            const u1 = (s1 - 0.5) * span;
            const v0 = (0.5 - t0) * span;
            const v1 = (0.5 - t1) * span;
            const A = projectLocal(u0, v0);
            const B = projectLocal(u1, v0);
            const C = projectLocal(u0, v1);
            const sx0 = gi * TEX_CELL;
            const sy0 = gj * TEX_CELL;
            const ea = (B[0] - A[0]) / TEX_CELL;
            const eb = (B[1] - A[1]) / TEX_CELL;
            const ec = (C[0] - A[0]) / TEX_CELL;
            const ed = (C[1] - A[1]) / TEX_CELL;
            const ee = A[0] - ea * sx0 - ec * sy0;
            const ef = A[1] - eb * sx0 - ed * sy0;
            ctx.transform(ea, eb, ec, ed, ee, ef);
            ctx.drawImage(tex.canvas, sx0, sy0, TEX_CELL, TEX_CELL, sx0, sy0, TEX_CELL, TEX_CELL);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          }
          ctx.restore();
        }
      },
    };
    canvas._d10 = renderer;
    return renderer;
  }

  return {
    create,
    targetQuat: (v) => targets[Math.max(1, Math.min(10, Math.round(v)))],
    randomQuat,
    makeRoll,
    integrate: integrateQuat,
    interpolateSnapshots,
    interpolate: interpolateSnapshots,
    qNorm,
    qMul,
    qConj,
    qFromAxisAngle,
    qSlerp,
    qRotate,
    faces,
    vertices: verts,
  };
});
