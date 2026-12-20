'use strict';

const MINIGAMES = {
  mash: {
    name: 'Gombnyomás',
    desc: 'Nyomkodd a gombot, amilyen gyorsan csak tudod!',
  },
  timing: {
    name: 'Időzítés',
    desc: 'Állítsd meg a csúszkát, amikor középen van!',
  },
  color: {
    name: 'Színválasztás',
    desc: 'Válaszd ki a kijelzett színt, amilyen gyorsan tudod!',
  },
  tilt: {
    name: 'Akadálykerülés',
    desc: 'Döntsd a telefont balra-jobbra, és kerüld el a lehulló akadályokat!',
  },
};

const COLOR_PALETTE = [
  { id: 'piros', name: 'Piros', hex: '#e53935' },
  { id: 'kek', name: 'Kék', hex: '#1e88e5' },
  { id: 'zold', name: 'Zöld', hex: '#43a047' },
  { id: 'sarga', name: 'Sárga', hex: '#f9a825' },
  { id: 'lila', name: 'Lila', hex: '#8e24aa' },
  { id: 'narancs', name: 'Narancs', hex: '#fb8c00' },
  { id: 'rozsaszin', name: 'Rózsaszín', hex: '#ec407a' },
  { id: 'barna', name: 'Barna', hex: '#795548' },
];

const COUNTDOWN_MS = 2400;

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function triPos(elapsed, period) {
  const ph = (((elapsed % period) + period) % period) / period;
  return ph < 0.5 ? ph * 2 : 2 - ph * 2;
}

function startMash(room) {
  const now = Date.now();
  const startsAt = now + COUNTDOWN_MS;
  const duration = 8000;
  const counts = {};
  for (const p of room.players) counts[p.id] = 0;
  let finished = false;

  room.publicMinigame = {
    type: 'mash',
    name: MINIGAMES.mash.name,
    desc: MINIGAMES.mash.desc,
    startsAt,
    duration,
    serverNow: now,
  };

  room.mgHandler = {
    tap(playerId) {
      if (finished) return;
      const t = Date.now();
      if (t < startsAt || t > startsAt + duration) return;
      if (playerId in counts) counts[playerId] += 1;
    },
  };

  room.every(() => {
    room.emit('mg:progress', { counts: { ...counts }, serverNow: Date.now() });
  }, 200);

  room.later(() => {
    finished = true;
    const scores = {};
    const details = {};
    for (const p of room.players) {
      const c = counts[p.id] || 0;
      scores[p.id] = c;
      details[p.id] = `${c} nyomás`;
    }
    room.finishMinigame('mash', scores, details);
  }, startsAt - now + duration);

  room.broadcast();
}

function startTiming(room) {
  const now = Date.now();
  const startsAt = now + COUNTDOWN_MS;
  const duration = 8000;
  const GRACE_MS = 500;
  const period = 1500;
  const targetCenter = 0.5;
  const targetHalf = 0.12;
  const stops = {};

  room.publicMinigame = {
    type: 'timing',
    name: MINIGAMES.timing.name,
    desc: MINIGAMES.timing.desc,
    startsAt,
    duration,
    period,
    targetCenter,
    targetHalf,
    serverNow: now,
  };

  room.mgHandler = {
    stop(playerId, payload) {
      const t = Date.now();
      if (t < startsAt || t > startsAt + duration + GRACE_MS) return;
      if (stops[playerId] !== undefined) return;
      const rawPos = Number(payload && payload.pos);
      if (!Number.isFinite(rawPos)) return;
      const pos = Math.max(0, Math.min(1, rawPos));
      const err = Math.abs(pos - targetCenter);
      const accuracy = Math.max(0, Math.min(100, Math.round((1 - err / 0.5) * 100)));
      stops[playerId] = { accuracy, pos };
      room.emit('mg:timingStop', { playerId, accuracy, pos, serverNow: t });
    },
  };

  room.later(() => {
    const scores = {};
    const details = {};
    for (const p of room.players) {
      const s = stops[p.id];
      scores[p.id] = s ? s.accuracy : 0;
      details[p.id] = s ? `${s.accuracy}%` : 'nem állította meg';
    }
    room.finishMinigame('timing', scores, details);
  }, startsAt - now + duration + GRACE_MS);

  room.broadcast();
}

function startColor(room) {
  const now = Date.now();
  const startsAt = now + COUNTDOWN_MS;
  const totalRounds = 6;
  const roundMs = 2400;
  const revealMs = 700;
  const stats = {};
  for (const p of room.players) stats[p.id] = { correct: 0, totalTime: 0, answered: 0 };
  let current = null;
  let finished = false;

  room.publicMinigame = {
    type: 'color',
    name: MINIGAMES.color.name,
    desc: MINIGAMES.color.desc,
    startsAt,
    totalRounds,
    roundMs,
    revealMs,
    serverNow: now,
  };

  function startRound(r) {
    if (finished || room.phase !== 'minigame') return;
    const t = Date.now();
    const target = COLOR_PALETTE[Math.floor(Math.random() * COLOR_PALETTE.length)];
    const others = shuffle(COLOR_PALETTE.filter((c) => c.id !== target.id)).slice(0, 3);
    const options = shuffle([target, ...others]);
    current = { index: r, target, roundStart: t, endsAt: t + roundMs, answered: {} };
    room.emit('mg:colorRound', {
      round: r + 1,
      totalRounds,
      target,
      options,
      startsAt: t,
      endsAt: t + roundMs,
      serverNow: t,
    });
    room.later(() => {
      const correctIds = [];
      for (const [id, v] of Object.entries(current.answered)) {
        if (v.correct) correctIds.push(id);
      }
      room.emit('mg:colorReveal', {
        round: r + 1,
        correctIds,
        target,
        serverNow: Date.now(),
      });
      room.later(() => {
        if (r + 1 < totalRounds) startRound(r + 1);
        else finishColor();
      }, revealMs);
    }, roundMs);
  }

  function finishColor() {
    finished = true;
    const scores = {};
    const details = {};
    for (const p of room.players) {
      const s = stats[p.id];
      const unanswered = Math.max(0, totalRounds - s.answered);
      const avg = (s.totalTime + unanswered * roundMs) / totalRounds;
      scores[p.id] = Math.max(0, Math.round((roundMs - avg) * 100));
      details[p.id] = `${s.correct}/${totalRounds} találat · átlag ${(avg / 1000).toFixed(2)} mp`;
    }
    room.finishMinigame('color', scores, details);
  }

  room.mgHandler = {
    colorChoice(playerId, colorId) {
      if (!current || finished) return;
      const t = Date.now();
      if (t < current.roundStart || t > current.endsAt) return;
      if (current.answered[playerId]) return;
      const s = stats[playerId];
      if (!s) return;
      const correct = colorId === current.target.id;
      const rt = Math.max(0, Math.min(roundMs, t - current.roundStart));
      current.answered[playerId] = { correct, rt };
      s.answered += 1;
      if (correct) {
        s.correct += 1;
        s.totalTime += rt;
      } else {
        s.totalTime += roundMs;
      }
    },
  };

  room.later(() => startRound(0), startsAt - now);
  room.broadcast();
}

function startTilt(room) {
  const now = Date.now();
  const startsAt = now + COUNTDOWN_MS;
  const duration = 15000;
  const SPEED = 0.62;
  const SPAWN_MS = 640;
  const PLAYER_Y = 0.86;
  const OBS_W = 0.16;
  const OBS_H = 0.09;
  const DOT_R = 0.06;
  const HIT_R = 0.135;
  const MAX_LIVES = 3;

  const lanes = {};
  for (const p of room.players) {
    lanes[p.id] = {
      x: 0.5,
      target: 0.5,
      lives: MAX_LIVES,
      dodged: 0,
      alive: true,
      obstacles: [],
      nextSpawn: 0,
      invulnUntil: 0,
      survivedMs: duration,
    };
  }

  room.publicMinigame = {
    type: 'tilt',
    name: MINIGAMES.tilt.name,
    desc: MINIGAMES.tilt.desc,
    startsAt,
    duration,
    serverNow: now,
    constants: {
      playerY: PLAYER_Y,
      obsW: OBS_W,
      obsH: OBS_H,
      dotR: DOT_R,
      speed: SPEED,
      maxLives: MAX_LIVES,
    },
  };

  room.mgHandler = {
    tilt(playerId, value) {
      const l = lanes[playerId];
      if (!l) return;
      const v = Number(value);
      if (!Number.isFinite(v)) return;
      l.target = Math.max(0, Math.min(1, (v + 1) / 2));
    },
  };

  let lastTick = Date.now();
  let lastSnap = 0;
  let finished = false;

  room.every(() => {
    if (finished) return;
    const t = Date.now();
    if (t < startsAt) {
      lastTick = t;
      return;
    }
    const dt = Math.min(0.1, Math.max(0.001, (t - lastTick) / 1000));
    lastTick = t;
    const elapsed = t - startsAt;

    if (elapsed >= duration) {
      finished = true;
      const scores = {};
      const details = {};
      for (const p of room.players) {
        const l = lanes[p.id];
        const survMs = l.alive ? duration : l.survivedMs;
        scores[p.id] = l.dodged * 100 + Math.floor(survMs / 1000);
        details[p.id] = `${l.dodged} akadály elkerülve`;
      }
      room.finishMinigame('tilt', scores, details);
      return;
    }

    for (const p of room.players) {
      const l = lanes[p.id];
      if (!l.alive) continue;
      if (!p.connected) {
        l.alive = false;
        l.obstacles = [];
        l.survivedMs = elapsed;
        continue;
      }
      l.x += (l.target - l.x) * Math.min(1, dt * 14);
      l.x = Math.max(0.05, Math.min(0.95, l.x));

      if (t >= l.nextSpawn) {
        l.obstacles.push({ x: 0.13 + Math.random() * 0.74, y: -0.1 });
        l.nextSpawn = t + SPAWN_MS + Math.random() * 220;
      }

      const keep = [];
      for (const o of l.obstacles) {
        o.y += SPEED * dt;
        const overlapX = Math.abs(o.x - l.x) < HIT_R;
        const overlapY = o.y + OBS_H >= PLAYER_Y - 0.045 && o.y <= PLAYER_Y + 0.055;
        if (overlapX && overlapY && t > l.invulnUntil) {
          l.lives -= 1;
          l.invulnUntil = t + 1300;
          if (l.lives <= 0) {
            l.alive = false;
            l.survivedMs = elapsed;
            break;
          }
          continue;
        }
        if (o.y > 1.08) {
          l.dodged += 1;
          continue;
        }
        keep.push(o);
      }
      l.obstacles = l.alive ? keep : [];
    }

    if (t - lastSnap >= 100) {
      lastSnap = t;
      const snap = {};
      const invuln = {};
      for (const p of room.players) {
        const l = lanes[p.id];
        snap[p.id] = {
          x: Math.round(l.x * 1000) / 1000,
          lives: l.lives,
          dodged: l.dodged,
          alive: l.alive,
          obstacles: l.obstacles.map((o) => ({
            x: Math.round(o.x * 1000) / 1000,
            y: Math.round(o.y * 1000) / 1000,
          })),
        };
        invuln[p.id] = t < l.invulnUntil;
      }
      room.emit('mg:snapshot', {
        lanes: snap,
        invuln,
        timeLeftMs: Math.max(0, duration - elapsed),
        serverNow: t,
      });
    }
  }, 50);

  room.broadcast();
}

const MINIGAME_START = {
  mash: startMash,
  timing: startTiming,
  color: startColor,
  tilt: startTilt,
};

module.exports = { MINIGAMES, MINIGAME_START, COLOR_PALETTE };
