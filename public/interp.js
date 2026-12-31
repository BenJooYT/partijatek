(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PMInterp = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DELAY_MS = 110;
  const LANE_CONTINUOUS = ['x', 'y', 'vx', 'vy', 'target', 'pos'];
  const TOP_CONTINUOUS = ['ringRadius', 'timeLeftMs', 'pos', 'soloProgress', 'gangProgress'];

  function isNum(v) {
    return typeof v === 'number' && Number.isFinite(v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function cloneShallow(v) {
    if (Array.isArray(v)) {
      return v.map((x) => {
        if (Array.isArray(x)) return x.slice();
        if (x && typeof x === 'object') return { ...x };
        return x;
      });
    }
    if (v && typeof v === 'object') return { ...v };
    return v;
  }

  function cloneLane(lane) {
    const out = { ...lane };
    if (Array.isArray(lane.items)) out.items = lane.items.map((x) => ({ ...x }));
    if (Array.isArray(lane.obstacles)) out.obstacles = lane.obstacles.map((x) => ({ ...x }));
    return out;
  }

  function interpEntityList(aList, bList, alpha) {
    if (!Array.isArray(aList) && !Array.isArray(bList)) return aList;
    const a = Array.isArray(aList) ? aList : [];
    const b = Array.isArray(bList) ? bList : [];
    const byId = new Map();
    if (b.some((x) => x && x.id !== undefined)) {
      for (const item of b) {
        if (item && item.id !== undefined) byId.set(item.id, item);
      }
    }
    const sameLen = a.length === b.length;
    return a.map((item, i) => {
      if (!item || typeof item !== 'object') return item;
      let other = null;
      if (item.id !== undefined && byId.has(item.id)) other = byId.get(item.id);
      else if (sameLen && !b.some((x) => x && x.id !== undefined)) other = b[i];
      if (!other) return { ...item };
      const out = { ...item };
      if (isNum(item.x) && isNum(other.x)) out.x = lerp(item.x, other.x, alpha);
      if (isNum(item.y) && isNum(other.y)) out.y = lerp(item.y, other.y, alpha);
      return out;
    });
  }

  function interpolateLane(aLane, bLane, alpha, laterDiscrete) {
    if (!aLane && !bLane) return null;
    if (!aLane) return cloneLane(bLane);
    if (!bLane) return cloneLane(aLane);
    const base = laterDiscrete ? bLane : aLane;
    const out = cloneLane(base);
    for (const key of LANE_CONTINUOUS) {
      if (isNum(aLane[key]) && isNum(bLane[key])) out[key] = lerp(aLane[key], bLane[key], alpha);
    }
    if (Array.isArray(aLane.items) || Array.isArray(bLane.items)) {
      out.items = interpEntityList(aLane.items, bLane.items, alpha);
    }
    if (Array.isArray(aLane.obstacles) || Array.isArray(bLane.obstacles)) {
      out.obstacles = interpEntityList(aLane.obstacles, bLane.obstacles, alpha);
    }
    return out;
  }

  function interpBody(a, b, alpha) {
    const o = { ...b };
    if (isNum(a.x) && isNum(b.x)) o.x = lerp(a.x, b.x, alpha);
    if (isNum(a.y) && isNum(b.y)) o.y = lerp(a.y, b.y, alpha);
    if (isNum(a.angle) && isNum(b.angle)) o.angle = lerp(a.angle, b.angle, alpha);
    if (Array.isArray(b.boxes)) {
      o.boxes = b.boxes.map((c) => (Array.isArray(c) ? c.slice() : c));
    }
    if (Array.isArray(b.localCells)) {
      o.localCells = b.localCells.map((c) => (Array.isArray(c) ? c.slice() : c));
    }
    return o;
  }

  function interpolate(a, b, alpha, laterDiscrete) {
    if (!a) return cloneShallow(b);
    if (!b) return cloneShallow(a);
    const out = {};
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const key of keys) {
      if (key === 'serverNow') {
        const av = a.serverNow;
        const bv = b.serverNow;
        out.serverNow = isNum(av) && isNum(bv) ? lerp(av, bv, Math.max(0, Math.min(1, alpha))) : bv !== undefined ? bv : av;
        continue;
      }
      if (key === 'recvPerf') continue;
      const av = a[key];
      const bv = b[key];
      if (key === 'lanes' && av && bv && typeof av === 'object' && typeof bv === 'object') {
        const lanes = {};
        const ids = new Set([...Object.keys(av), ...Object.keys(bv)]);
        for (const id of ids) lanes[id] = interpolateLane(av[id], bv[id], alpha, laterDiscrete);
        out.lanes = lanes;
        continue;
      }
      if (key === 'tower' && Array.isArray(av) && Array.isArray(bv)) {
        const byId = new Map();
        for (const body of bv) if (body && body.id !== undefined) byId.set(body.id, body);
        const seen = new Set();
        const outTower = [];
        for (const aBody of av) {
          if (!aBody || aBody.id === undefined) continue;
          const bBody = byId.get(aBody.id);
          if (!bBody) {
            outTower.push(interpBody(aBody, aBody, 0));
            continue;
          }
          seen.add(aBody.id);
          outTower.push(interpBody(aBody, bBody, alpha));
        }
        for (const bBody of bv) {
          if (!bBody || bBody.id === undefined) continue;
          if (!seen.has(bBody.id)) outTower.push(interpBody(bBody, bBody, 0));
        }
        out.tower = outTower;
        continue;
      }
      if (key === 'active') {
        if (av && bv && typeof av === 'object' && typeof bv === 'object' && av.turnId === bv.turnId) {
          out[key] = interpBody(av, bv, alpha);
        } else {
          const base = laterDiscrete ? b : a;
          const val = base[key] !== undefined ? base[key] : av !== undefined ? av : bv;
          out[key] = val && typeof val === 'object' ? interpBody(val, val, 0) : val;
        }
        continue;
      }
      if (TOP_CONTINUOUS.includes(key) && isNum(av) && isNum(bv)) {
        out[key] = lerp(av, bv, alpha);
        continue;
      }
      if (key === 'progress' && Array.isArray(av) && Array.isArray(bv) && av.length === bv.length && av.every(isNum) && bv.every(isNum)) {
        out.progress = av.map((v, i) => lerp(v, bv[i], alpha));
        continue;
      }
      const base = laterDiscrete ? b : a;
      const val = base[key] !== undefined ? base[key] : key in a ? av : bv;
      out[key] = cloneShallow(val);
    }
    return out;
  }

  function withRecv(obj) {
    if (obj && typeof obj === 'object') obj.recvPerf = performance.now();
    return obj;
  }

  function createBuffer(opts) {
    opts = opts || {};
    const delayMs = opts.delayMs == null ? DELAY_MS : opts.delayMs;
    const maxExtrapMs = opts.maxExtrapMs == null ? 140 : opts.maxExtrapMs;
    let snaps = [];

    function push(d) {
      if (!d || typeof d !== 'object') return;
      const t = Number(d.serverNow);
      if (!Number.isFinite(t)) return;
      if (snaps.length && snaps[snaps.length - 1].t === t) {
        snaps[snaps.length - 1].data = d;
        return;
      }
      snaps.push({ t, data: d });
      if (snaps.length > 1 && snaps[snaps.length - 2].t > t) snaps.sort((a, b) => a.t - b.t);
      while (snaps.length > 32) snaps.shift();
      const newest = snaps[snaps.length - 1].t;
      while (snaps.length > 2 && newest - snaps[0].t > 2000) snaps.shift();
    }

    function reset() {
      snaps = [];
    }

    function latest() {
      return snaps.length ? snaps[snaps.length - 1].data : null;
    }

    function sample(nowServer) {
      if (!snaps.length) return null;
      if (snaps.length === 1) return withRecv({ ...snaps[0].data });
      const target = nowServer - delayMs;
      if (target <= snaps[0].t) return withRecv(cloneShallow(snaps[0].data));
      const last = snaps[snaps.length - 1];
      if (target >= last.t) {
        const a = snaps[snaps.length - 2];
        const b = last;
        const span = Math.max(1, b.t - a.t);
        const extra = Math.min(maxExtrapMs, target - b.t);
        const alpha = 1 + extra / span;
        return withRecv(interpolate(a.data, b.data, alpha, true));
      }
      let k = 1;
      while (k < snaps.length && snaps[k].t < target) k += 1;
      if (k >= snaps.length) k = snaps.length - 1;
      const a = snaps[k - 1];
      const b = snaps[k];
      const alpha = Math.max(0, Math.min(1, (target - a.t) / Math.max(1, b.t - a.t)));
      return withRecv(interpolate(a.data, b.data, alpha, false));
    }

    return { push, reset, latest, sample, delayMs };
  }

  return { createBuffer, DELAY_MS };
});
