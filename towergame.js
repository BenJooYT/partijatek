'use strict';

const { createWorld, shapeFromCells } = require('./towerphysics.js');

const COUNTDOWN_MS = 2400;
const ARENA_HALF = 6.5;
const TURN_MS = 5000;
const TOPPLE_MS = 1800;
const SOLIDIFY_AT = 5;
const KEEP_RECENT_TURNS = 2;

const SHAPE_DEFS = [
  { name: 'I', color: '#38bdf8', cells: [[0, 0], [1, 0], [2, 0], [3, 0]] },
  { name: 'O', color: '#facc15', cells: [[0, 0], [1, 0], [0, 1], [1, 1]] },
  { name: 'T', color: '#c084fc', cells: [[0, 0], [1, 0], [2, 0], [1, 1]] },
  { name: 'S', color: '#4ade80', cells: [[1, 0], [2, 0], [0, 1], [1, 1]] },
  { name: 'Z', color: '#fb7185', cells: [[0, 0], [1, 0], [1, 1], [2, 1]] },
  { name: 'J', color: '#60a5fa', cells: [[0, 0], [0, 1], [1, 1], [2, 1]] },
  { name: 'L', color: '#fb923c', cells: [[2, 0], [0, 1], [1, 1], [2, 1]] },
  { name: 'I90', color: '#38bdf8', cells: [[0, 0], [0, 1], [0, 2], [0, 3]] },
  { name: 'T180', color: '#c084fc', cells: [[1, 0], [0, 1], [1, 1], [2, 1]] },
  { name: 'Jmirror', color: '#60a5fa', cells: [[0, 0], [1, 0], [1, 1], [1, 2]] },
  { name: 'Lmirror', color: '#fb923c', cells: [[0, 2], [1, 0], [1, 1], [1, 2]] },
];

function rotations(cells) {
  const key = (arr) => arr.map(([x, y]) => `${x},${y}`).sort().join(';');
  const out = [];
  const seen = new Set();
  let cur = cells.map(([x, y]) => [x, y]);
  for (let r = 0; r < 4; r++) {
    const minX = Math.min(...cur.map(([x]) => x));
    const minY = Math.min(...cur.map(([, y]) => y));
    const norm = cur.map(([x, y]) => [x - minX, y - minY]);
    const k = key(norm);
    if (!seen.has(k)) {
      seen.add(k);
      out.push(norm);
    }
    cur = cur.map(([x, y]) => [-y, x]);
  }
  return out;
}

function stableOrientation(def) {
  const rots = rotations(def.cells);
  for (const cells of rots) {
    const bottom = cells.filter(([, y]) => y === 0);
    if (!bottom.length) continue;
    const minX = Math.min(...bottom.map(([x]) => x));
    const maxX = Math.max(...bottom.map(([x]) => x + 1));
    const comX = cells.reduce((sum, [x]) => sum + x + 0.5, 0) / cells.length;
    if (comX >= minX - 0.01 && comX <= maxX + 0.01) return cells;
  }
  return rots[0];
}

const SHAPES = SHAPE_DEFS.map((def) => {
  const cells = stableOrientation(def);
  const info = shapeFromCells(cells);
  return { ...def, cells, ...info };
});

function shuffle(arr) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function r4(v) {
  return Math.round(v * 10000) / 10000;
}

function startTower(room) {
  const now = Date.now();
  const startsAt = now + COUNTDOWN_MS;
  const duration = 180000;
  const endsAt = startsAt + duration;
  const order = shuffle(room.players).map((p) => p.id);
  const world = createWorld();
  let turnIdx = -1;
  let turnSeq = 0;
  let pieceSeq = 0;
  let placementNo = 0;
  let completedTurns = 0;
  let active = null;
  let mode = 'waiting';
  let nextTurnAt = startsAt;
  let currentPlayerId = null;
  let finished = false;
  let toppling = false;
  let toppledAt = 0;
  let loserId = null;
  let lastDropPlayerId = null;
  let baseline = new Map();
  let simStartedAt = 0;
  let lastStepAt = 0;
  let settleSince = 0;
  let lastSnapAt = 0;
  let lastSolidAt = 0;
  let lastSolidIds = [];

  room.publicMinigame = {
    type: 'tower',
    name: 'Toronyépítő',
    desc: 'Rakjátok egymásra a blokkokat. Aki ledönti a tornyot, veszít, a többiek nyernek!',
    format: 'tower',
    formatLabel: 'Túlélőjáték',
    startsAt,
    duration,
    turnMs: TURN_MS,
    solidAt: SOLIDIFY_AT,
    pool: 3,
    arena: { half: ARENA_HALF },
    serverNow: now,
  };

  const clampActiveX = (x, piece) => {
    const min = -ARENA_HALF - piece.left;
    const max = ARENA_HALF - piece.right;
    return Math.max(min, Math.min(max, x));
  };

  const snapshot = (t) => ({
    serverNow: t,
    towerPhysics: true,
    arena: { half: ARENA_HALF },
    phase: toppling ? 'toppling' : active ? 'aim' : mode === 'sim' ? 'falling' : 'waiting',
    tower: world.bodies.map((b) => ({
      id: b.id,
      playerId: b.playerId,
      shape: b.shape,
      color: b.color,
      placementTurn: b.placementTurn || 0,
      solid: !!b.solid,
      x: r4(b.x),
      y: r4(b.y),
      angle: r4(b.angle),
      boxes: b.boxes.map(([bx, by]) => [r4(bx), r4(by)]),
    })),
    active: active
      ? {
          turnId: active.turnId,
          playerId: active.playerId,
          shape: active.shape,
          color: active.color,
          x: r4(active.x),
          y: r4(active.y),
          angle: 0,
          boxes: active.boxes.map(([bx, by]) => [r4(bx), r4(by)]),
          left: r4(active.left),
          right: r4(active.right),
          top: r4(active.top),
          bottom: r4(active.bottom),
          w: active.w,
          h: active.h,
          turnEndsAt: active.turnEndsAt,
        }
      : null,
    currentPlayerId,
    turnNumber: completedTurns,
    solidifiedAt: lastSolidAt,
    solidifiedIds: lastSolidIds,
    toppling,
    toppledAt,
    loserId,
    towerTop: r4(world.maxTop()),
    timeLeftMs: Math.max(0, endsAt - t),
  });

  const emitSnap = (t, minGap = 0) => {
    if (t - lastSnapAt < minGap) return;
    lastSnapAt = t;
    room.emit('mg:snapshot', snapshot(t));
  };

  const finishTower = () => {
    if (finished) return;
    finished = true;
    active = null;
    const scores = {};
    const details = {};
    for (const p of room.players) {
      if (p.id === loserId) {
        scores[p.id] = 0;
        details[p.id] = 'Ledöntötte a tornyot';
      } else {
        scores[p.id] = 3;
        details[p.id] = loserId ? 'Túlélte' : 'A torony állt';
      }
    }
    room.finishMinigame('tower', scores, details, { tower: true, loserId: loserId || null, pool: 3 });
  };

  const startTurn = (t) => {
    turnIdx = (turnIdx + 1) % order.length;
    const pid = order[turnIdx];
    const shape = SHAPES[Math.floor(Math.random() * SHAPES.length)];
    const x = clampActiveX(0, shape);
    const top = world.maxTop();
    const y = Math.max(top + 1.9 - shape.bottom, 3.2 - shape.bottom);
    active = {
      turnId: ++turnSeq,
      playerId: pid,
      shape: shape.name,
      color: shape.color,
      boxes: shape.boxes,
      left: shape.left,
      right: shape.right,
      top: shape.top,
      bottom: shape.bottom,
      w: shape.w,
      h: shape.h,
      x,
      y,
      angle: 0,
      turnEndsAt: t + TURN_MS,
    };
    mode = 'aim';
    currentPlayerId = pid;
    emitSnap(t, 0);
  };

  const dropActive = (t, claimedX) => {
    if (!active || mode !== 'aim' || toppling || finished) return;
    if (Number.isFinite(claimedX)) active.x = clampActiveX(claimedX, active);
    placementNo += 1;
    baseline = new Map();
    for (const b of world.bodies) {
      baseline.set(b.id, { x: b.x, y: b.y, angle: b.angle });
    }
    const piece = active;
    const body = world.addBody({
      id: ++pieceSeq,
      playerId: piece.playerId,
      shape: piece.shape,
      color: piece.color,
      boxes: piece.boxes,
      x: piece.x,
      y: piece.y,
      angle: 0,
      vx: 0,
      vy: 0,
      omega: 0,
    });
    body.placementTurn = placementNo;
    lastDropPlayerId = piece.playerId;
    currentPlayerId = piece.playerId;
    active = null;
    mode = 'sim';
    simStartedAt = t;
    lastStepAt = t;
    settleSince = 0;
    emitSnap(t, 0);
  };

  const checkTopple = () => {
    for (const [id, base] of baseline) {
      const b = world.bodies.find((x) => x.id === id);
      if (!b) continue;
      const move = Math.hypot(b.x - base.x, b.y - base.y);
      let da = b.angle - base.angle;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      if (move > 0.75 || Math.abs(da) > 0.55) return true;
    }
    return false;
  };

  const solidifyOldBlocks = (t) => {
    const keepFrom = placementNo - (KEEP_RECENT_TURNS - 1);
    const ids = [];
    for (const b of world.bodies) {
      if (b.solid) continue;
      if ((b.placementTurn || 0) < keepFrom) {
        world.freezeBody(b);
        ids.push(b.id);
      }
    }
    lastSolidIds = ids;
    lastSolidAt = ids.length ? t : 0;
  };

  const completePlacement = (t) => {
    world.sleepAll();
    completedTurns += 1;
    let solidified = false;
    const nonSolidCount = world.bodies.reduce((n, b) => n + (b.solid ? 0 : 1), 0);
    if (nonSolidCount >= SOLIDIFY_AT) {
      solidifyOldBlocks(t);
      solidified = lastSolidIds.length > 0;
    }
    mode = 'between';
    active = null;
    nextTurnAt = t + (solidified ? 750 : 350);
    emitSnap(t, 0);
  };

  room.mgHandler = {
    event(playerId, kind, payload) {
      const t = Date.now();
      if (finished || toppling) return;
      if (t < startsAt || t > endsAt) return;
      if (!active || active.playerId !== playerId || mode !== 'aim') return;
      if (t > active.turnEndsAt + 350) return;
      if (kind === 'towerMove') {
        const x = Number(payload && payload.x);
        if (Number.isFinite(x)) {
          active.x = clampActiveX(x, active);
          emitSnap(t, 16);
        }
      } else if (kind === 'towerDrop') {
        const x = Number(payload && payload.x);
        dropActive(t, Number.isFinite(x) ? x : null);
      }
    },
  };

  room.every(() => {
    if (finished) return;
    const t = Date.now();
    if (t < startsAt) return;
    if (toppling) {
      const dt = Math.min(0.1, Math.max(0, (t - lastStepAt) / 1000));
      lastStepAt = t;
      world.step(dt);
      if (t - toppledAt >= TOPPLE_MS) {
        finishTower();
        return;
      }
      emitSnap(t, 0);
      return;
    }
    if (t >= endsAt) {
      finishTower();
      return;
    }
    if (mode === 'sim') {
      const dt = Math.min(0.1, Math.max(0, (t - lastStepAt) / 1000));
      lastStepAt = t;
      world.step(dt);
      if (checkTopple()) {
        toppling = true;
        toppledAt = t;
        loserId = lastDropPlayerId;
        mode = 'done';
        emitSnap(t, 0);
        return;
      }
      if (t - simStartedAt > 300 && world.isSettled()) {
        if (!settleSince) settleSince = t;
        if (t - settleSince >= 240) {
          completePlacement(t);
          return;
        }
      } else {
        settleSince = 0;
      }
      if (t - simStartedAt > 4500) {
        completePlacement(t);
        return;
      }
    } else if (mode === 'aim' && active && t >= active.turnEndsAt) {
      dropActive(t, null);
    } else if ((mode === 'waiting' || mode === 'between') && nextTurnAt && t >= nextTurnAt) {
      nextTurnAt = 0;
      startTurn(t);
    }
    emitSnap(t, 0);
  }, 50);

  room.later(() => {
    if (!finished && !toppling) finishTower();
  }, startsAt - now + duration + 80);

  room.broadcast();
}

module.exports = { startTower, SHAPES };
