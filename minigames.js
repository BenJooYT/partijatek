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
  reaction: {
    name: 'Villámreakció',
    desc: 'Amikor zöldre vált, koppints a leggyorsabban! A korai koppintás büntetést ér.',
  },
  beat: {
    name: 'Dobpergés',
    desc: 'Koppints a ritmusra – minden ütésnél a pulzáló kör közepén!',
  },
  mole: {
    name: 'Vakondütés',
    desc: 'Üsd meg a felbukkanó vakondokat, amilyen gyorsan csak tudod!',
  },
  gesture: {
    name: 'Ujjtorna',
    desc: 'Kövesd a nyilakat: húzd az ujjad a jelzett irányba, vagy koppints!',
  },
  catch: {
    name: 'Csillagfogó',
    desc: 'Döntsd a telefont, és kapd el a hulló csillagokat – kerüld a bombákat!',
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

function startReaction(room) {
  const now = Date.now();
  const startsAt = now + COUNTDOWN_MS;
  const totalRounds = 3;
  const roundWindow = 1000;
  const revealMs = 1600;
  const stats = {};
  for (const p of room.players) stats[p.id] = [];
  let current = null;
  let finished = false;

  room.publicMinigame = {
    type: 'reaction',
    name: MINIGAMES.reaction.name,
    desc: MINIGAMES.reaction.desc,
    startsAt,
    totalRounds,
    roundWindow,
    serverNow: now,
  };

  function finishReaction() {
    if (finished) return;
    finished = true;
    const scores = {};
    const details = {};
    for (const p of room.players) {
      const list = stats[p.id] || [];
      let sum = 0;
      for (let i = 0; i < totalRounds; i++) sum += list[i] !== undefined ? list[i] : roundWindow;
      const avg = sum / totalRounds;
      scores[p.id] = Math.max(0, Math.round((roundWindow - avg) * 100));
      details[p.id] = `átlag ${Math.round(avg)} ms`;
    }
    room.finishMinigame('reaction', scores, details);
  }

  function runRound(index, at) {
    const delay = 1800 + Math.floor(Math.random() * 1800);
    const signalAt = at + delay;
    const windowEnd = signalAt + roundWindow;
    current = { index, signalAt, windowEnd, answers: {} };
    room.later(() => {
      if (finished) return;
      const t = Date.now();
      room.emit('mg:reactionRound', {
        round: index + 1,
        total: totalRounds,
        armAt: t,
        signalAt,
        windowEnd,
        serverNow: t,
      });
      room.later(() => {
        if (finished) return;
        const results = [];
        for (const p of room.players) {
          const raw = current.answers[p.id];
          const early = raw === 'early';
          const ms = raw === undefined || early ? roundWindow : raw;
          (stats[p.id] = stats[p.id] || []).push(ms);
          results.push({ playerId: p.id, ms, early });
        }
        room.emit('mg:reactionReveal', { round: index + 1, results, serverNow: Date.now() });
        room.later(() => {
          if (index + 1 < totalRounds) runRound(index + 1, Date.now());
          else finishReaction();
        }, revealMs);
      }, roundWindow);
    }, Math.max(0, at - Date.now()));
  }

  room.mgHandler = {
    event(playerId, kind, payload) {
      if (finished || !current || kind !== 'react') return;
      if (Number(payload && payload.round) !== current.index + 1) return;
      if (playerId in current.answers) return;
      if (!(playerId in stats)) return;
      if (payload && payload.early === true) {
        current.answers[playerId] = 'early';
        return;
      }
      const ms = Number(payload && payload.ms);
      if (!Number.isFinite(ms) || ms < 0) return;
      current.answers[playerId] = Math.min(roundWindow, Math.max(0, Math.round(ms)));
    },
  };

  runRound(0, startsAt);
  room.broadcast();
}

function startBeat(room) {
  const now = Date.now();
  const startsAt = now + COUNTDOWN_MS;
  const beats = 12;
  const interval = 520;
  const maxError = interval / 2;
  const duration = beats * interval;
  const errors = {};
  for (const p of room.players) errors[p.id] = new Array(beats).fill(undefined);
  let finished = false;

  room.publicMinigame = {
    type: 'beat',
    name: MINIGAMES.beat.name,
    desc: MINIGAMES.beat.desc,
    startsAt,
    interval,
    beats,
    maxError,
    duration,
    serverNow: now,
  };

  room.mgHandler = {
    event(playerId, kind, payload) {
      if (finished || kind !== 'beat') return;
      const arr = errors[playerId];
      if (!arr) return;
      const beat = Number(payload && payload.beat);
      if (!Number.isInteger(beat) || beat < 0 || beat >= beats) return;
      if (arr[beat] !== undefined) return;
      const err = Number(payload && payload.errorMs);
      if (!Number.isFinite(err)) return;
      arr[beat] = Math.max(0, Math.min(maxError, Math.round(err)));
    },
  };

  room.later(() => {
    finished = true;
    const scores = {};
    const details = {};
    for (const p of room.players) {
      const arr = errors[p.id] || [];
      let sum = 0;
      for (let i = 0; i < beats; i++) sum += arr[i] !== undefined ? arr[i] : maxError;
      const avg = sum / beats;
      scores[p.id] = Math.max(0, Math.round((maxError - avg) * 100));
      details[p.id] = `átlag ${Math.round(avg)} ms`;
    }
    room.finishMinigame('beat', scores, details);
  }, startsAt - now + duration);

  room.broadcast();
}

function startMole(room) {
  const now = Date.now();
  const startsAt = now + COUNTDOWN_MS;
  const duration = 10000;
  const counts = {};
  for (const p of room.players) counts[p.id] = 0;
  let finished = false;

  room.publicMinigame = {
    type: 'mole',
    name: MINIGAMES.mole.name,
    desc: MINIGAMES.mole.desc,
    startsAt,
    duration,
    serverNow: now,
  };

  room.mgHandler = {
    event(playerId, kind, payload) {
      if (finished || !(playerId in counts)) return;
      if (kind !== 'moleProgress' && kind !== 'moleFinal') return;
      const n = Number(payload && payload.hits);
      if (!Number.isFinite(n)) return;
      const clamped = Math.max(0, Math.min(100, Math.floor(n)));
      counts[playerId] = kind === 'moleFinal' ? clamped : Math.max(counts[playerId], clamped);
      if (kind === 'moleProgress') {
        room.emit('mg:progress', { counts: { ...counts }, serverNow: Date.now() });
      }
    },
  };

  room.every(() => {
    if (finished) return;
    room.emit('mg:progress', { counts: { ...counts }, serverNow: Date.now() });
  }, 200);

  room.later(() => {
    finished = true;
    const scores = {};
    const details = {};
    for (const p of room.players) {
      const c = counts[p.id] || 0;
      scores[p.id] = c;
      details[p.id] = `${c} találat`;
    }
    room.finishMinigame('mole', scores, details);
  }, startsAt - now + duration);

  room.broadcast();
}

function startGesture(room) {
  const now = Date.now();
  const startsAt = now + COUNTDOWN_MS;
  const commands = 12;
  const wrongPenalty = 500;
  const deadlineMs = 25000;
  const results = {};
  let finished = false;

  room.publicMinigame = {
    type: 'gesture',
    name: MINIGAMES.gesture.name,
    desc: MINIGAMES.gesture.desc,
    startsAt,
    commands,
    wrongPenalty,
    deadlineMs,
    serverNow: now,
  };

  function finishGesture() {
    if (finished) return;
    finished = true;
    const scores = {};
    const details = {};
    for (const p of room.players) {
      const t = results[p.id];
      if (t !== undefined) {
        scores[p.id] = Math.max(0, Math.round((deadlineMs - t) / 100));
        details[p.id] = `${(t / 1000).toFixed(1)} mp`;
      } else {
        scores[p.id] = 0;
        details[p.id] = 'nem fejezte be';
      }
    }
    room.finishMinigame('gesture', scores, details);
  }

  room.mgHandler = {
    event(playerId, kind, payload) {
      if (finished || kind !== 'gestureFinal') return;
      if (!room.getPlayer(playerId)) return;
      if (results[playerId] !== undefined) return;
      const t = Number(payload && payload.timeMs);
      if (!Number.isFinite(t) || t < 0) return;
      results[playerId] = Math.max(0, Math.min(deadlineMs, Math.round(t)));
      const active = room.players.filter((p) => p.connected);
      if (active.length > 0 && active.every((p) => results[p.id] !== undefined)) {
        finishGesture();
      }
    },
  };

  room.later(finishGesture, startsAt - now + deadlineMs);
  room.broadcast();
}

function startCatch(room) {
  const now = Date.now();
  const startsAt = now + COUNTDOWN_MS;
  const duration = 15000;
  const SPEED = 0.5;
  const SPAWN_MS = 520;
  const PLAYER_Y = 0.86;
  const ITEM_SIZE = 0.075;
  const CATCH_HALF = 0.14;
  const BOMB_CHANCE = 0.22;
  const lanes = {};
  for (const p of room.players) {
    lanes[p.id] = { x: 0.5, target: 0.5, caught: 0, items: [], nextSpawn: 0, flashUntil: 0, flashKind: null };
  }

  room.publicMinigame = {
    type: 'catch',
    name: MINIGAMES.catch.name,
    desc: MINIGAMES.catch.desc,
    startsAt,
    duration,
    serverNow: now,
    constants: { playerY: PLAYER_Y, itemSize: ITEM_SIZE, catchHalf: CATCH_HALF, speed: SPEED },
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
        scores[p.id] = l.caught;
        details[p.id] = `${l.caught} csillag`;
      }
      room.finishMinigame('catch', scores, details);
      return;
    }

    for (const p of room.players) {
      const l = lanes[p.id];
      if (!p.connected) {
        l.items = [];
        continue;
      }
      l.x += (l.target - l.x) * Math.min(1, dt * 14);
      l.x = Math.max(0.05, Math.min(0.95, l.x));

      if (t >= l.nextSpawn) {
        const isBomb = Math.random() < BOMB_CHANCE;
        l.items.push({ x: 0.12 + Math.random() * 0.76, y: -0.1, kind: isBomb ? 'bomb' : 'star' });
        l.nextSpawn = t + SPAWN_MS + Math.random() * 260;
      }

      const keep = [];
      for (const item of l.items) {
        item.y += SPEED * dt;
        const overlapX = Math.abs(item.x - l.x) < CATCH_HALF;
        const overlapY = item.y + ITEM_SIZE >= PLAYER_Y - 0.04 && item.y <= PLAYER_Y + 0.07;
        if (overlapX && overlapY && item.y > 0) {
          if (item.kind === 'bomb') {
            l.caught = Math.max(0, l.caught - 1);
            l.flashUntil = t + 350;
            l.flashKind = 'bad';
          } else {
            l.caught += 1;
            l.flashUntil = t + 350;
            l.flashKind = 'good';
          }
          continue;
        }
        if (item.y > 1.08) continue;
        keep.push(item);
      }
      l.items = keep;
    }

    if (t - lastSnap >= 100) {
      lastSnap = t;
      const snap = {};
      for (const p of room.players) {
        const l = lanes[p.id];
        snap[p.id] = {
          x: Math.round(l.x * 1000) / 1000,
          caught: l.caught,
          flash: t < l.flashUntil ? l.flashKind || 'good' : null,
          items: l.items.map((it) => ({
            x: Math.round(it.x * 1000) / 1000,
            y: Math.round(it.y * 1000) / 1000,
            kind: it.kind,
          })),
        };
      }
      room.emit('mg:snapshot', {
        lanes: snap,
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
  reaction: startReaction,
  beat: startBeat,
  mole: startMole,
  gesture: startGesture,
  catch: startCatch,
};

module.exports = { MINIGAMES, MINIGAME_START, COLOR_PALETTE };
