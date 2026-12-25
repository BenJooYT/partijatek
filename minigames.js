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
    desc: 'Koppints a ritmusra, minden ütésnél a pulzáló kör közepén!',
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
    desc: 'Döntsd a telefont, és kapd el a hulló csillagokat, kerüld a bombákat!',
  },
  bumper: {
    name: 'Buborékbunyó',
    desc: 'Lökd ki a többieket a ringből, maradj utolsóként a porondon!',
  },
  brawl: {
    name: 'Pörgős bunyó',
    desc: 'Töltsd fel a lökést, és zúdítsd a többiekre, maradj a ringben!',
  },
  flag: {
    name: 'Zászlóparancs',
    desc: 'Figyeld a tévét, és nyomd meg a zászló színét, aki hibázik vagy elkésik, életet veszít!',
  },
  potato: {
    name: 'Forró krumpli',
    desc: 'Add tovább a bombát, mielőtt rajtad robban!',
  },
  tipsy: {
    name: 'Billegő bajnokság',
    desc: 'Döntsd a keretet, görgesd a teknőst, és fedd fel az összes lapot elsőként!',
  },
  bag: {
    name: 'Zsákmányfogó',
    desc: 'Vedd célba a többieket, lopj érmét, és rázd le, aki megfogott!',
  },
  tug: {
    name: 'Kötélhúzás',
    desc: 'Húzd át a kötelet a saját oldaladra a csapatoddal!',
    format: 'team',
  },
  bulb: {
    name: 'Izzófutás',
    desc: 'Fuss az izzóval a szellemek elől a foglalatig, üss, ha Boo támad!',
  },
  rocket: {
    name: 'Rakétaroham',
    desc: 'Nyomkodd a gombot a csapatodért, töltsétek fel a rakétát elsőként!',
    format: 'team',
  },
  relay: {
    name: 'Csapatstaféta',
    desc: 'Váltott váltásban fussatok: csak az aktív futó nyomhat a telefonján!',
    format: 'team',
  },
  heist: {
    name: 'Bankrabló',
    desc: 'A Tolvaj a zsákmányt tölti, az Őrök a riasztót, ki ér előbb a végére?',
    format: 'solo',
  },
  tower: {
    name: 'Toronyépítő',
    desc: 'Rakjátok egymásra a blokkokat. Aki ledönti a tornyot, veszít, a többiek nyernek!',
    format: 'tower',
  },
};

const TEAM_DEFS = [
  { name: 'Piros csapat', color: '#b06a63' },
  { name: 'Kék csapat', color: '#4f78a8' },
];

function buildTeams(players) {
  const shuffled = shuffle(players);
  const teams = {};
  const teamIds = [[], []];
  shuffled.forEach((p, i) => {
    const team = i % 2;
    teams[p.id] = team;
    teamIds[team].push(p.id);
  });
  return {
    teams,
    teamIds,
    teamNames: TEAM_DEFS.map((d) => d.name),
    teamColors: TEAM_DEFS.map((d) => d.color),
  };
}

function pickSolo(players) {
  const solo = players[Math.floor(Math.random() * players.length)];
  return {
    soloId: solo.id,
    hunters: players.filter((p) => p.id !== solo.id).map((p) => p.id),
  };
}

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
  const duration = 25000;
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
  const totalRounds = 12;
  const roundMs = 3000;
  const revealMs = 2000;
  const period = 1500;
  const targetCenter = 0.5;
  const targetHalf = 0.12;
  const stats = {};
  for (const p of room.players) stats[p.id] = { sum: 0, stopped: 0 };
  let current = null;
  let finished = false;

  room.publicMinigame = {
    type: 'timing',
    name: MINIGAMES.timing.name,
    desc: MINIGAMES.timing.desc,
    startsAt,
    totalRounds,
    roundMs,
    revealMs,
    period,
    targetCenter,
    targetHalf,
    serverNow: now,
  };

  function finishTiming() {
    if (finished) return;
    finished = true;
    const scores = {};
    const details = {};
    for (const p of room.players) {
      const s = stats[p.id] || { sum: 0, stopped: 0 };
      scores[p.id] = Math.round(s.sum / totalRounds);
      details[p.id] = `${scores[p.id]}% átlag · ${s.stopped}/${totalRounds} megállítás`;
    }
    room.finishMinigame('timing', scores, details);
  }

  function startRound(r) {
    if (finished || room.phase !== 'minigame') return;
    const t = Date.now();
    current = { index: r, startAt: t, endsAt: t + roundMs, stops: {} };
    room.emit('mg:timingRound', {
      round: r + 1,
      totalRounds,
      startsAt: t,
      endsAt: t + roundMs,
      period,
      targetCenter,
      targetHalf,
      serverNow: t,
    });
    room.later(() => {
      if (finished || !current) return;
      const results = [];
      for (const p of room.players) {
        const s = current.stops[p.id];
        const st = stats[p.id];
        if (st) {
          st.sum += s ? s.accuracy : 0;
          if (s) st.stopped += 1;
        }
        results.push({
          playerId: p.id,
          accuracy: s ? s.accuracy : 0,
          pos: s ? s.pos : null,
          stopped: !!s,
        });
      }
      room.emit('mg:timingReveal', { round: r + 1, totalRounds, results, serverNow: Date.now() });
      room.later(() => {
        if (finished) return;
        if (r + 1 < totalRounds) startRound(r + 1);
        else finishTiming();
      }, revealMs);
    }, roundMs);
  }

  room.mgHandler = {
    stop(playerId, payload) {
      if (finished || !current) return;
      const t = Date.now();
      if (t < current.startAt || t > current.endsAt + 250) return;
      if (current.stops[playerId] !== undefined) return;
      const rawPos = Number(payload && payload.pos);
      if (!Number.isFinite(rawPos)) return;
      const pos = Math.max(0, Math.min(1, rawPos));
      const err = Math.abs(pos - targetCenter);
      const accuracy = Math.max(0, Math.min(100, Math.round((1 - err / 0.5) * 100)));
      current.stops[playerId] = { accuracy, pos };
      room.emit('mg:timingStop', { playerId, accuracy, pos, round: current.index + 1, serverNow: t });
    },
  };

  room.later(() => startRound(0), startsAt - now);
  room.broadcast();
}

function startColor(room) {
  const now = Date.now();
  const startsAt = now + COUNTDOWN_MS;
  const totalRounds = 15;
  const roundMs = 3000;
  const revealMs = 1200;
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
    }, roundMs + 220);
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
      if (t < current.roundStart || t > current.endsAt + 220) return;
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
  const duration = 55000;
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

  let obsSeq = 0;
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

    const ramp = Math.min(1, elapsed / duration);
    const speedNow = SPEED * (1 + 0.35 * ramp);
    const spawnNow = SPAWN_MS * (1 - 0.25 * ramp);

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
        l.obstacles.push({ id: ++obsSeq, x: 0.13 + Math.random() * 0.74, y: -0.1 });
        l.nextSpawn = t + spawnNow + Math.random() * 220;
      }

      const keep = [];
      for (const o of l.obstacles) {
        o.y += speedNow * dt;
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

    if (t - lastSnap >= 45) {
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
            id: o.id,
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
  const totalRounds = 10;
  const roundWindow = 1000;
  const revealMs = 2600;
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
    room.later(() => {
      if (finished) return;
      const t = Date.now();
      const delay = 2000 + Math.floor(Math.random() * 2001);
      const signalAt = t + delay;
      const windowEnd = signalAt + roundWindow;
      current = { index, signalAt, windowEnd, answers: {} };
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
      }, delay + roundWindow);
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
  const beats = 120;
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
  const duration = 55000;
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
  const commands = 40;
  const wrongPenalty = 500;
  const deadlineMs = 90000;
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
  const duration = 55000;
  const SPEED = 0.5;
  const SPAWN_MS = 520;
  const PLAYER_Y = 0.86;
  const ITEM_SIZE = 0.075;
  const CATCH_HALF = 0.14;
  const BOMB_CHANCE = 0.22;
  let itemSeq = 0;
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

    const ramp = Math.min(1, elapsed / duration);
    const speedNow = SPEED * (1 + 0.4 * ramp);
    const spawnNow = SPAWN_MS * (1 - 0.3 * ramp);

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
        l.items.push({ id: ++itemSeq, x: 0.12 + Math.random() * 0.76, y: -0.1, kind: isBomb ? 'bomb' : 'star' });
        l.nextSpawn = t + spawnNow + Math.random() * 260;
      }

      const keep = [];
      for (const item of l.items) {
        item.y += speedNow * dt;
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

    if (t - lastSnap >= 45) {
      lastSnap = t;
      const snap = {};
      for (const p of room.players) {
        const l = lanes[p.id];
        snap[p.id] = {
          x: Math.round(l.x * 1000) / 1000,
          caught: l.caught,
          flash: t < l.flashUntil ? l.flashKind || 'good' : null,
          items: l.items.map((it) => ({
            id: it.id,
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

const FLAG_COLORS = [
  { id: 'piros', name: 'Piros', hex: '#e53935' },
  { id: 'kek', name: 'Kék', hex: '#1e88e5' },
  { id: 'zold', name: 'Zöld', hex: '#43a047' },
  { id: 'sarga', name: 'Sárga', hex: '#f9a825' },
];

function startBumperGame(room, type) {
  const now = Date.now();
  const startsAt = now + COUNTDOWN_MS;
  const isBrawl = type === 'brawl';
  const duration = isBrawl ? 48000 : 52000;
  const ringStart = isBrawl ? 1.08 : 1;
  const ringEnd = isBrawl ? 0.54 : 0.45;
  const ACCEL = isBrawl ? 4.4 : 4.0;
  const MAX_SPEED = isBrawl ? 1.0 : 0.85;
  const FRICTION = 2.6;
  const RESTITUTION = isBrawl ? 1.35 : 1.15;
  const BALL_R = 0.085;
  const players = room.players;
  const lanes = {};
  const n = Math.max(1, players.length);
  const spawnRadius = isBrawl ? 0.68 : 0.58;
  players.forEach((p, i) => {
    const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    lanes[p.id] = {
      x: Math.cos(ang) * spawnRadius,
      y: Math.sin(ang) * spawnRadius,
      vx: 0,
      vy: 0,
      ix: 0,
      iy: 0,
      inputAt: 0,
      alive: true,
      survMs: duration,
      dashUntil: 0,
      dashNextAt: 0,
    };
  });
  let finished = false;
  let ringRadius = ringStart;

  room.publicMinigame = {
    type,
    name: MINIGAMES[type].name,
    desc: MINIGAMES[type].desc,
    startsAt,
    duration,
    serverNow: now,
    constants: { ballR: BALL_R, ringStart, ringEnd, dash: isBrawl },
  };

  function snapshot(t, elapsed) {
    const snap = {};
    for (const p of players) {
      const l = lanes[p.id];
      snap[p.id] = {
        x: Math.round(l.x * 1000) / 1000,
        y: Math.round(l.y * 1000) / 1000,
        vx: Math.round(l.vx * 1000) / 1000,
        vy: Math.round(l.vy * 1000) / 1000,
        alive: l.alive,
        boost: t < l.dashUntil,
      };
    }
    room.emit('mg:snapshot', {
      lanes: snap,
      ringRadius: Math.round(ringRadius * 1000) / 1000,
      timeLeftMs: Math.max(0, duration - elapsed),
      serverNow: t,
    });
  }

  function finishGame(t, elapsed) {
    if (finished) return;
    finished = true;
    const scores = {};
    const details = {};
    for (const p of players) {
      const l = lanes[p.id];
      if (l.alive) {
        scores[p.id] = elapsed + 2000 + Math.max(0, Math.round((ringRadius - Math.hypot(l.x, l.y)) * 10));
        details[p.id] = `${(elapsed / 1000).toFixed(1)} mp · ringben maradt`;
      } else {
        scores[p.id] = Math.max(0, Math.round(l.survMs));
        details[p.id] = `kiesett ${(l.survMs / 1000).toFixed(1)} mp`;
      }
    }
    room.finishMinigame(type, scores, details);
  }

  room.mgHandler = {
    event(playerId, kind, payload) {
      const l = lanes[playerId];
      if (!l || !l.alive || finished) return;
      const t = Date.now();
      if (t < startsAt) return;
      if (kind === 'move') {
        let x = Number(payload && payload.x);
        let y = Number(payload && payload.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        const m = Math.hypot(x, y);
        if (m > 1) { x /= m; y /= m; }
        l.ix = x; l.iy = y; l.inputAt = t;
      } else if (kind === 'dash' && isBrawl) {
        if (t < l.dashNextAt) return;
        let x = Number(payload && payload.x);
        let y = Number(payload && payload.y);
        if (!Number.isFinite(x) || !Number.isFinite(y) || Math.hypot(x, y) < 0.05) {
          x = l.ix; y = l.iy;
        }
        let m = Math.hypot(x, y);
        if (m < 0.05) { x = 1; y = 0; m = 1; }
        x /= m; y /= m;
        const power = Math.max(0, Math.min(1, Number(payload && payload.power) || 0));
        const impulse = 0.75 + 1.5 * power;
        l.vx += x * impulse;
        l.vy += y * impulse;
        l.dashUntil = t + 320;
        l.dashNextAt = t + 1100;
      }
    },
  };

  let lastTick = Date.now();
  let lastSnap = 0;
  room.every(() => {
    if (finished) return;
    const t = Date.now();
    if (t < startsAt) { lastTick = t; return; }
    const dt = Math.min(0.1, Math.max(0.001, (t - lastTick) / 1000));
    lastTick = t;
    const elapsed = t - startsAt;
    if (elapsed >= duration) { finishGame(t, elapsed); return; }

    const prog = Math.max(0, Math.min(1, (elapsed - 2000) / Math.max(1, duration - 2000)));
    ringRadius = ringStart + (ringEnd - ringStart) * prog;

    for (const p of players) {
      const l = lanes[p.id];
      if (!l.alive) continue;
      const hasInput = t - l.inputAt <= 600;
      const ix = hasInput ? l.ix : 0;
      const iy = hasInput ? l.iy : 0;
      l.vx += ix * ACCEL * dt;
      l.vy += iy * ACCEL * dt;
      const fr = Math.exp(-FRICTION * dt);
      l.vx *= fr; l.vy *= fr;
      const sp = Math.hypot(l.vx, l.vy);
      if (sp > MAX_SPEED) { const k = MAX_SPEED / sp; l.vx *= k; l.vy *= k; }
      l.x += l.vx * dt;
      l.y += l.vy * dt;
    }

    for (let i = 0; i < players.length; i++) {
      for (let j = i + 1; j < players.length; j++) {
        const a = lanes[players[i].id];
        const b = lanes[players[j].id];
        if (!a.alive || !b.alive) continue;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const minD = BALL_R * 2;
        if (d >= minD || d === 0) continue;
        const nx = dx / d;
        const ny = dy / d;
        const overlap = (minD - d) / 2;
        a.x -= nx * overlap; a.y -= ny * overlap;
        b.x += nx * overlap; b.y += ny * overlap;
        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const vn = rvx * nx + rvy * ny;
        if (vn < 0) {
          const jimp = (-(1 + RESTITUTION) * vn) / 2;
          a.vx -= nx * jimp; a.vy -= ny * jimp;
          b.vx += nx * jimp; b.vy += ny * jimp;
        }
      }
    }

    let aliveCount = 0;
    for (const p of players) {
      const l = lanes[p.id];
      if (!l.alive) continue;
      if (Math.hypot(l.x, l.y) > ringRadius) {
        l.alive = false;
        l.survMs = elapsed;
        l.vx = 0; l.vy = 0;
      } else {
        aliveCount += 1;
      }
    }
    if (isBrawl && players.length > 1 && aliveCount <= 1) {
      snapshot(t, elapsed);
      finishGame(t, elapsed);
      return;
    }
    if (t - lastSnap >= 45) {
      lastSnap = t;
      snapshot(t, elapsed);
    }
  }, 50);

  room.broadcast();
}

function startBumper(room) { startBumperGame(room, 'bumper'); }
function startBrawl(room) { startBumperGame(room, 'brawl'); }

function startTipsy(room) {
  const now = Date.now();
  const startsAt = now + COUNTDOWN_MS;
  const duration = 90000;
  const GRID = 5;
  const LAPS = 4;
  const STEP = 2 / GRID;
  const CELL_HALF = STEP / 2;
  const SHELL_R = 0.09;
  const ACCEL = 4.6;
  const MAX_SPEED = 1.0;
  const FRICTION = 2.7;
  const lanes = {};
  for (const p of room.players) {
    lanes[p.id] = { x: 0, y: 0, vx: 0, vy: 0, ix: 0, iy: 0, inputAt: 0, mask: 0, count: 0, lap: 0, done: false, doneMs: duration };
  }
  let finished = false;
  room.publicMinigame = {
    type: 'tipsy',
    name: MINIGAMES.tipsy.name,
    desc: MINIGAMES.tipsy.desc,
    startsAt,
    duration,
    grid: GRID,
    laps: LAPS,
    serverNow: now,
  };

  const tileCenter = (idx) => ({
    x: -1 + ((idx % GRID) + 0.5) * STEP,
    y: -1 + (Math.floor(idx / GRID) + 0.5) * STEP,
  });

  function finishTipsy() {
    if (finished) return;
    finished = true;
    const scores = {};
    const details = {};
    for (const p of room.players) {
      const l = lanes[p.id];
      if (l.done) {
        scores[p.id] = 1000000 - Math.round(l.doneMs);
        details[p.id] = `${LAPS}/${LAPS} kör · ${(l.doneMs / 1000).toFixed(1)} mp`;
      } else {
        scores[p.id] = (l.lap * GRID * GRID + l.count) * 1000;
        details[p.id] = `${l.lap}/${LAPS} kör · ${l.count}/${GRID * GRID}`;
      }
    }
    room.finishMinigame('tipsy', scores, details);
  }

  room.mgHandler = {
    event(playerId, kind, payload) {
      const l = lanes[playerId];
      if (!l || l.done || finished) return;
      if (Date.now() < startsAt) return;
      if (kind === 'move') {
        let x = Number(payload && payload.x);
        let y = Number(payload && payload.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        const m = Math.hypot(x, y);
        if (m > 1) { x /= m; y /= m; }
        l.ix = x; l.iy = y; l.inputAt = Date.now();
      }
    },
  };

  let lastTick = Date.now();
  let lastSnap = 0;
  room.every(() => {
    if (finished) return;
    const t = Date.now();
    if (t < startsAt) { lastTick = t; return; }
    const dt = Math.min(0.1, Math.max(0.001, (t - lastTick) / 1000));
    lastTick = t;
    const elapsed = t - startsAt;
    if (elapsed >= duration) { finishTipsy(); return; }
    let allDone = true;
    for (const p of room.players) {
      const l = lanes[p.id];
      if (l.done) continue;
      allDone = false;
      const hasInput = t - l.inputAt <= 600;
      const ix = hasInput ? l.ix : 0;
      const iy = hasInput ? l.iy : 0;
      l.vx += ix * ACCEL * dt;
      l.vy += iy * ACCEL * dt;
      const fr = Math.exp(-FRICTION * dt);
      l.vx *= fr; l.vy *= fr;
      const sp = Math.hypot(l.vx, l.vy);
      if (sp > MAX_SPEED) { const k = MAX_SPEED / sp; l.vx *= k; l.vy *= k; }
      l.x += l.vx * dt;
      l.y += l.vy * dt;
      const lim = 1 - SHELL_R;
      if (l.x > lim) { l.x = lim; l.vx = -Math.abs(l.vx) * 0.3; }
      if (l.x < -lim) { l.x = -lim; l.vx = Math.abs(l.vx) * 0.3; }
      if (l.y > lim) { l.y = lim; l.vy = -Math.abs(l.vy) * 0.3; }
      if (l.y < -lim) { l.y = -lim; l.vy = Math.abs(l.vy) * 0.3; }
      for (let i = 0; i < GRID * GRID; i++) {
        if (l.mask & (1 << i)) continue;
        const c = tileCenter(i);
        if (Math.abs(l.x - c.x) <= CELL_HALF && Math.abs(l.y - c.y) <= CELL_HALF) {
          l.mask |= (1 << i);
          l.count += 1;
        }
      }
      if (l.count >= GRID * GRID) {
        if (l.lap + 1 >= LAPS) {
          l.done = true;
          l.doneMs = elapsed;
        } else {
          l.lap += 1;
          l.mask = 0;
          l.count = 0;
        }
      }
    }
    if (allDone) { finishTipsy(); return; }
    if (t - lastSnap >= 45) {
      lastSnap = t;
      const snap = {};
      for (const p of room.players) {
        const l = lanes[p.id];
        snap[p.id] = {
          x: Math.round(l.x * 1000) / 1000,
          y: Math.round(l.y * 1000) / 1000,
          vx: Math.round(l.vx * 1000) / 1000,
          vy: Math.round(l.vy * 1000) / 1000,
          mask: l.mask,
          count: l.count,
          lap: l.lap,
          done: l.done,
          doneMs: l.done ? Math.round(l.doneMs) : 0,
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

function startBag(room) {
  const now = Date.now();
  const startsAt = now + COUNTDOWN_MS;
  const duration = 55000;
  const ARENA_R = 0.9;
  const ACCEL = 4.2;
  const MAX_SPEED = 0.92;
  const FRICTION = 3.0;
  const GRAB_RANGE = 0.26;
  const STEAL_MS = 520;
  const MAX_GRAB_MS = 3200;
  const ESCAPE_NEED = 3;
  const players = room.players;
  const n = Math.max(1, players.length);
  const lanes = {};
  players.forEach((p, i) => {
    const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    lanes[p.id] = {
      x: Math.cos(ang) * 0.58,
      y: Math.sin(ang) * 0.58,
      vx: 0,
      vy: 0,
      ix: 0,
      iy: 0,
      inputAt: 0,
      coins: 10,
      steals: 0,
      grabId: null,
      grabbedBy: null,
      grabStart: 0,
      stealAt: 0,
      escapeCount: 0,
      immuneUntil: 0,
      grabCooldownUntil: 0,
      flashUntil: 0,
    };
  });
  let finished = false;

  room.publicMinigame = {
    type: 'bag',
    name: MINIGAMES.bag.name,
    desc: MINIGAMES.bag.desc,
    startsAt,
    duration,
    serverNow: now,
    constants: { arenaR: ARENA_R, grabRange: GRAB_RANGE, escapeNeed: ESCAPE_NEED },
  };

  function releaseGrab(grabberId, knockback) {
    const g = lanes[grabberId];
    if (!g || g.grabId === null) return;
    const vId = g.grabId;
    const victim = lanes[vId];
    g.grabId = null;
    if (victim && victim.grabbedBy === grabberId) {
      victim.grabbedBy = null;
      victim.escapeCount = 0;
      victim.immuneUntil = Date.now() + 800;
    }
    g.grabCooldownUntil = Date.now() + 500;
    if (knockback && victim) {
      const dx = victim.x - g.x;
      const dy = victim.y - g.y;
      const d = Math.hypot(dx, dy) || 1;
      victim.vx += (dx / d) * 0.6; victim.vy += (dy / d) * 0.6;
      g.vx -= (dx / d) * 0.5; g.vy -= (dy / d) * 0.5;
    }
  }

  function finishBag() {
    if (finished) return;
    finished = true;
    const scores = {};
    const details = {};
    for (const p of players) {
      const l = lanes[p.id];
      scores[p.id] = l.coins;
      details[p.id] = `${l.coins} érme · ${l.steals} lopás`;
    }
    room.finishMinigame('bag', scores, details);
  }

  room.mgHandler = {
    event(playerId, kind, payload) {
      if (finished) return;
      const l = lanes[playerId];
      if (!l) return;
      const t = Date.now();
      if (t < startsAt) return;
      if (kind === 'move') {
        if (l.grabbedBy !== null) { l.ix = 0; l.iy = 0; return; }
        let x = Number(payload && payload.x);
        let y = Number(payload && payload.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        const m = Math.hypot(x, y);
        if (m > 1) { x /= m; y /= m; }
        l.ix = x; l.iy = y; l.inputAt = t;
      } else if (kind === 'grab') {
        if (l.grabbedBy !== null || l.grabId !== null || t < l.grabCooldownUntil) return;
        let best = null;
        let bestD = GRAB_RANGE;
        for (const p of players) {
          if (p.id === playerId) continue;
          const o = lanes[p.id];
          if (o.grabbedBy !== null || o.grabId !== null || t < o.immuneUntil) continue;
          const d = Math.hypot(o.x - l.x, o.y - l.y);
          if (d < bestD) { bestD = d; best = p.id; }
        }
        if (best === null) return;
        const victim = lanes[best];
        l.grabId = best;
        l.grabStart = t;
        l.stealAt = t + 420;
        victim.grabbedBy = playerId;
        victim.escapeCount = 0;
        victim.vx = 0; victim.vy = 0;
        l.flashUntil = t + 250;
      } else if (kind === 'escape') {
        if (l.grabbedBy === null) return;
        const gid = l.grabbedBy;
        l.escapeCount += 1;
        if (l.escapeCount >= ESCAPE_NEED && gid) {
          releaseGrab(gid, true);
        }
      }
    },
  };

  let lastTick = Date.now();
  let lastSnap = 0;
  room.every(() => {
    if (finished) return;
    const t = Date.now();
    if (t < startsAt) { lastTick = t; return; }
    const dt = Math.min(0.1, Math.max(0.001, (t - lastTick) / 1000));
    lastTick = t;
    const elapsed = t - startsAt;
    if (elapsed >= duration) { finishBag(); return; }

    for (const p of players) {
      const l = lanes[p.id];
      const grabbed = l.grabbedBy !== null;
      const grabbing = l.grabId !== null;
      const hasInput = t - l.inputAt <= 600;
      const speedMul = grabbed ? 0 : grabbing ? 0.45 : 1;
      const ix = grabbed ? 0 : (hasInput ? l.ix : 0);
      const iy = grabbed ? 0 : (hasInput ? l.iy : 0);
      l.vx += ix * ACCEL * speedMul * dt;
      l.vy += iy * ACCEL * speedMul * dt;
      const fr = Math.exp(-FRICTION * dt);
      l.vx *= fr; l.vy *= fr;
      const sp = Math.hypot(l.vx, l.vy);
      const maxSp = MAX_SPEED * (grabbing ? 0.5 : 1);
      if (sp > maxSp) { const k = maxSp / sp; l.vx *= k; l.vy *= k; }
      l.x += l.vx * dt;
      l.y += l.vy * dt;
      const d = Math.hypot(l.x, l.y);
      const lim = ARENA_R - 0.06;
      if (d > lim) {
        l.x = (l.x / d) * lim;
        l.y = (l.y / d) * lim;
        l.vx *= 0.2; l.vy *= 0.2;
      }
    }

    for (let i = 0; i < players.length; i++) {
      for (let j = i + 1; j < players.length; j++) {
        const a = lanes[players[i].id];
        const b = lanes[players[j].id];
        if (a.grabId === players[j].id || b.grabId === players[i].id) continue;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const minD = 0.13;
        if (d < minD && d > 0) {
          const push = (minD - d) / 2;
          dx /= d; dy /= d;
          a.x -= dx * push; a.y -= dy * push;
          b.x += dx * push; b.y += dy * push;
        }
      }
    }

    for (const p of players) {
      const g = lanes[p.id];
      if (g.grabId === null) continue;
      const v = lanes[g.grabId];
      if (!v || v.grabbedBy !== p.id) { g.grabId = null; continue; }
      if (t - g.grabStart > MAX_GRAB_MS) { releaseGrab(p.id, true); continue; }
      if (t >= g.stealAt) {
        if (v.coins > 0) {
          v.coins -= 1;
          g.coins += 1;
          g.steals += 1;
          g.flashUntil = t + 220;
          v.flashUntil = t + 220;
          g.stealAt = t + STEAL_MS;
          if (v.coins <= 0) releaseGrab(p.id, false);
        } else {
          releaseGrab(p.id, false);
        }
      }
    }

    if (t - lastSnap >= 45) {
      lastSnap = t;
      const snap = {};
      for (const p of players) {
        const l = lanes[p.id];
        snap[p.id] = {
          x: Math.round(l.x * 1000) / 1000,
          y: Math.round(l.y * 1000) / 1000,
          vx: Math.round(l.vx * 1000) / 1000,
          vy: Math.round(l.vy * 1000) / 1000,
          coins: l.coins,
          grabbedBy: l.grabbedBy,
          grabId: l.grabId,
          escape: l.escapeCount,
          flash: t < l.flashUntil,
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

function startFlag(room) {
  const now = Date.now();
  const startsAt = now + COUNTDOWN_MS;
  const totalRounds = 18;
  const maxLives = 3;
  const stats = {};
  for (const p of room.players) stats[p.id] = { lives: maxLives, correct: 0, rtSum: 0 };
  let current = null;
  let finished = false;

  room.publicMinigame = {
    type: 'flag',
    name: MINIGAMES.flag.name,
    desc: MINIGAMES.flag.desc,
    startsAt,
    totalRounds,
    maxLives,
    serverNow: now,
  };

  const livesMap = () => {
    const m = {};
    for (const p of room.players) m[p.id] = stats[p.id].lives;
    return m;
  };

  function finishFlag() {
    if (finished) return;
    finished = true;
    const scores = {};
    const details = {};
    for (const p of room.players) {
      const s = stats[p.id];
      const avg = s.correct > 0 ? s.rtSum / s.correct : 5000;
      scores[p.id] = s.lives * 1000000 + Math.max(0, Math.round((5000 - Math.min(5000, avg)) * 20));
      details[p.id] = `${s.lives} élet · ${s.correct} találat · átlag ${Math.round(avg)} ms`;
    }
    room.finishMinigame('flag', scores, details);
  }

  function runRound(index, at) {
    const roundMs = Math.max(1200, 2300 - index * 70);
    const color = FLAG_COLORS[Math.floor(Math.random() * FLAG_COLORS.length)];
    current = { index, color, startAt: at, endsAt: at + roundMs, answers: {} };
    room.later(() => {
      if (finished) return;
      const t = Date.now();
      current.startAt = t;
      current.endsAt = t + roundMs;
      room.emit('mg:flagRound', {
        round: index + 1,
        total: totalRounds,
        color,
        endsAt: current.endsAt,
        lives: livesMap(),
        serverNow: t,
      });
      room.later(() => {
        if (finished) return;
        const results = [];
        let activeCount = 0;
        for (const p of room.players) {
          const s = stats[p.id];
          if (s.lives <= 0) { results.push({ playerId: p.id, status: 'out', lives: 0 }); continue; }
          const ans = current.answers[p.id];
          let status = 'ok';
          if (ans === undefined) { s.lives -= 1; status = 'late'; }
          else if (ans.correct) { s.correct += 1; s.rtSum += ans.rt; }
          else { s.lives -= 1; status = 'wrong'; }
          results.push({ playerId: p.id, status, lives: Math.max(0, s.lives) });
          if (s.lives > 0) activeCount += 1;
        }
        room.emit('mg:flagReveal', {
          round: index + 1,
          color,
          results,
          lives: livesMap(),
          serverNow: Date.now(),
        });
        const isLast = index + 1 >= totalRounds;
        if (activeCount <= 1 || isLast) {
          room.later(finishFlag, 1800);
        } else {
          room.later(() => { if (!finished) runRound(index + 1, Date.now()); }, 1400);
        }
      }, roundMs);
    }, Math.max(0, at - Date.now()));
  }

  room.mgHandler = {
    event(playerId, kind, payload) {
      if (finished || !current || kind !== 'flag') return;
      const s = stats[playerId];
      if (!s || s.lives <= 0) return;
      if (Number(payload && payload.round) !== current.index + 1) return;
      if (playerId in current.answers) return;
      const t = Date.now();
      if (t > current.endsAt + 300) return;
      const colorId = String(payload && payload.colorId);
      let rt = Number(payload && payload.rtMs);
      if (!Number.isFinite(rt)) rt = Math.max(0, t - current.startAt);
      rt = Math.max(0, Math.min(5000, Math.round(rt)));
      current.answers[playerId] = { correct: colorId === current.color.id, rt };
    },
  };

  runRound(0, startsAt);
  room.broadcast();
}

function startPotato(room) {
  const now = Date.now();
  const startsAt = now + COUNTDOWN_MS;
  const players = room.players;
  const count = players.length;
  const startLives = count <= 2 ? 3 : count === 3 ? 2 : 1;
  const FUSE_MIN = 5000;
  const FUSE_RANGE = 15001;
  const GAP_MS = 2300;
  const FINAL_DELAY_MS = 1800;
  const lives = {};
  const passes = {};
  for (const p of players) { lives[p.id] = startLives; passes[p.id] = 0; }
  let holderId = null;
  let fuseStartAt = 0;
  let fuseEndsAt = 0;
  let gapUntil = 0;
  let explosion = null;
  let finished = false;
  let ending = false;

  room.publicMinigame = {
    type: 'potato',
    name: MINIGAMES.potato.name,
    desc: MINIGAMES.potato.desc,
    startsAt,
    startLives,
    serverNow: now,
  };

  const aliveIds = () => players.filter((p) => lives[p.id] > 0).map((p) => p.id);

  function broadcastPotato(t) {
    room.emit('mg:potato', {
      holderId,
      fuseStartAt,
      fuseEndsAt,
      lives: { ...lives },
      passes: { ...passes },
      explosion,
      gapUntil,
      serverNow: t,
    });
  }

  function pickHolder(excludeId) {
    const alive = aliveIds();
    if (alive.length === 0) return null;
    let pool = alive;
    if (excludeId && alive.length > 1) pool = alive.filter((x) => x !== excludeId);
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function startBomb(t, excludeId) {
    holderId = pickHolder(excludeId);
    fuseStartAt = t;
    fuseEndsAt = t + FUSE_MIN + Math.floor(Math.random() * FUSE_RANGE);
    gapUntil = 0;
    explosion = null;
    broadcastPotato(t);
  }

  function finishPotato() {
    if (finished) return;
    finished = true;
    const scores = {};
    const details = {};
    for (const p of players) {
      const lv = lives[p.id] || 0;
      const ps = passes[p.id] || 0;
      scores[p.id] = lv * 100000 + Math.min(99999, ps * 10);
      details[p.id] = lv > 0 ? `${lv} élet maradt · ${ps} továbbítás` : `kiestél · ${ps} továbbítás`;
    }
    room.finishMinigame('potato', scores, details);
  }

  room.mgHandler = {
    event(playerId, kind, payload) {
      if (finished || kind !== 'potatoPass') return;
      const t = Date.now();
      if (t < startsAt) return;
      if (holderId !== playerId) return;
      if (lives[playerId] <= 0) return;
      passes[playerId] += 1;
      const order = players.map((p) => p.id);
      const startIdx = order.indexOf(playerId);
      for (let step = 1; step <= order.length; step++) {
        const cand = order[(startIdx + step) % order.length];
        if (lives[cand] > 0) { holderId = cand; break; }
      }
      broadcastPotato(t);
    },
  };

  room.every(() => {
    if (finished || ending) return;
    const t = Date.now();
    if (t < startsAt) return;
    if (gapUntil > 0) {
      if (t >= gapUntil) startBomb(t, explosion ? explosion.playerId : null);
      return;
    }
    if (holderId && t >= fuseEndsAt) {
      const victim = holderId;
      lives[victim] = Math.max(0, (lives[victim] || 0) - 1);
      explosion = { playerId: victim, at: t };
      holderId = null;
      fuseStartAt = 0;
      fuseEndsAt = 0;
      const alive = aliveIds();
      if (alive.length > 1) gapUntil = t + GAP_MS;
      broadcastPotato(t);
      if (alive.length <= 1) {
        ending = true;
        room.later(finishPotato, FINAL_DELAY_MS);
      }
    }
  }, 50);

  room.later(() => {
    if (!finished) startBomb(Date.now(), null);
  }, startsAt - now + 1);

  room.broadcast();
}

function startTug(room) {
  const now = Date.now();
  const startsAt = now + COUNTDOWN_MS;
  const ROUNDS = 5;
  const ROUND_MS = 5000;
  const duration = ROUNDS * ROUND_MS;
  const TAP_PULL = 0.12;
  const players = room.players;
  const { teams, teamIds, teamNames, teamColors } = buildTeams(players);
  const teamSize = teamIds.map((t) => Math.max(1, t.length));
  const teamPulls = [0, 0];
  const pulls = {};
  const roundWins = [0, 0];
  for (const p of players) pulls[p.id] = 0;
  let pos = 0;
  let roundIndex = 0;
  let roundEndsAt = startsAt + ROUND_MS;
  let lastEmitAt = 0;
  let finished = false;
  const endsAt = startsAt + duration;

  room.publicMinigame = {
    type: 'tug',
    name: MINIGAMES.tug.name,
    desc: MINIGAMES.tug.desc,
    format: 'team',
    formatLabel: 'Csapat vs csapat',
    startsAt,
    duration,
    rounds: ROUNDS,
    roundMs: ROUND_MS,
    teams,
    teamIds,
    teamNames,
    teamColors,
    serverNow: now,
  };

  function emitTug(t) {
    lastEmitAt = t;
    room.emit('mg:tug', {
      pos: Math.round(pos * 1000) / 1000,
      teamPulls: [...teamPulls],
      round: Math.min(ROUNDS, roundIndex + 1),
      rounds: ROUNDS,
      roundWins: [...roundWins],
      endsAt,
      roundEndsAt,
      serverNow: t,
    });
  }

  function finishTug() {
    if (finished) return;
    finished = true;
    const winnerTeam = roundWins[0] > roundWins[1] ? 0 : roundWins[1] > roundWins[0] ? 1 : null;
    const scores = {};
    const details = {};
    for (const p of players) {
      const myTeam = teams[p.id];
      const won = winnerTeam !== null && myTeam === winnerTeam;
      scores[p.id] = (won ? 1000000 : 0) + (pulls[p.id] || 0);
      details[p.id] = `${pulls[p.id] || 0} húzás · ${roundWins[myTeam]} kör · ${winnerTeam === null ? 'döntetlen' : won ? 'győztes csapat' : 'vesztes csapat'}`;
    }
    room.finishMinigame('tug', scores, details, {
      winnerTeam,
      teamScores: [...roundWins],
      teams,
      teamNames,
      teamColors,
    });
  }

  function closeRound(t) {
    if (roundIndex >= ROUNDS) return;
    if (pos > 0.01) roundWins[0] += 1;
    else if (pos < -0.01) roundWins[1] += 1;
    roundIndex += 1;
    pos = 0;
    if (roundIndex >= ROUNDS) {
      finishTug();
      return;
    }
    roundEndsAt = startsAt + (roundIndex + 1) * ROUND_MS;
    emitTug(t);
  }

  room.mgHandler = {
    event(playerId, kind, payload) {
      if (finished || kind !== 'tugPull') return;
      if (!(playerId in teams)) return;
      const t = Date.now();
      if (t < startsAt || t > endsAt) return;
      if (t >= roundEndsAt) return;
      const team = teams[playerId];
      pulls[playerId] += 1;
      teamPulls[team] += 1;
      pos += (team === 0 ? 1 : -1) * (TAP_PULL / teamSize[team]);
      if (pos > 1) pos = 1;
      if (pos < -1) pos = -1;
      if (t - lastEmitAt >= 45) emitTug(t);
    },
  };

  room.every(() => {
    if (finished) return;
    const t = Date.now();
    if (t < startsAt) return;
    while (t >= roundEndsAt && roundIndex < ROUNDS) {
      closeRound(t);
      if (finished) return;
    }
    if (t >= endsAt) { finishTug(); return; }
    if (t - lastEmitAt >= 45) emitTug(t);
  }, 50);

  room.later(finishTug, endsAt - now);
  room.broadcast();
}

function startBulb(room) {
  const now = Date.now();
  const startsAt = now + COUNTDOWN_MS;
  const duration = 90000;
  const ATTACK_WINDOW = 1200;
  const ATTACK_GRACE = 250;
  const STUN_MS = 1300;
  const RUN_TAP = 0.2;
  const players = room.players;
  const lanes = {};
  for (const p of players) lanes[p.id] = { pos: 0, stunnedUntil: 0, finished: false, finishMs: duration, punches: 0 };
  const attacks = [];
  let attackSeq = 0;
  let finished = false;
  let nextAttackAt = startsAt + 1600;

  room.publicMinigame = {
    type: 'bulb',
    name: MINIGAMES.bulb.name,
    desc: MINIGAMES.bulb.desc,
    startsAt,
    duration,
    attackWindowMs: ATTACK_WINDOW,
    serverNow: now,
  };

  function finishBulb() {
    if (finished) return;
    finished = true;
    const scores = {};
    const details = {};
    for (const p of players) {
      const l = lanes[p.id];
      if (l.finished) {
        scores[p.id] = 1000000 - Math.round(l.finishMs);
        details[p.id] = `célba ért ${(l.finishMs / 1000).toFixed(1)} mp · ${l.punches} ütés`;
      } else {
        scores[p.id] = Math.round(l.pos * 1000);
        details[p.id] = `${Math.round(l.pos)}% · ${l.punches} ütés`;
      }
    }
    room.finishMinigame('bulb', scores, details);
  }

  const hasAttack = (playerId) => attacks.some((a) => a.playerId === playerId);

  room.mgHandler = {
    event(playerId, kind, payload) {
      if (finished) return;
      const l = lanes[playerId];
      if (!l) return;
      const t = Date.now();
      if (t < startsAt) return;
      if (kind === 'run') {
        if (l.finished || t < l.stunnedUntil) return;
        l.pos = Math.min(100, l.pos + RUN_TAP);
        if (l.pos >= 100) {
          l.finished = true;
          l.finishMs = t - startsAt;
          if (players.every((p) => lanes[p.id].finished)) finishBulb();
        }
      } else if (kind === 'punch') {
        const attackId = Number(payload && payload.attackId);
        const idx = attacks.findIndex((a) => a.id === attackId && a.playerId === playerId);
        if (idx < 0) return;
        if (t > attacks[idx].endsAt + ATTACK_GRACE) return;
        attacks.splice(idx, 1);
        l.punches += 1;
        room.emit('mg:bulb', { type: 'punch', playerId, attackId, serverNow: t });
      }
    },
  };

  let lastTick = Date.now();
  let lastSnap = 0;
  room.every(() => {
    if (finished) return;
    const t = Date.now();
    if (t < startsAt) { lastTick = t; return; }
    const elapsed = t - startsAt;
    if (elapsed >= duration) { finishBulb(); return; }

    for (let i = attacks.length - 1; i >= 0; i--) {
      const a = attacks[i];
      if (t >= a.endsAt + ATTACK_GRACE) {
        attacks.splice(i, 1);
        const l = lanes[a.playerId];
        if (l && !l.finished) l.stunnedUntil = t + STUN_MS;
        room.emit('mg:bulb', { type: 'stun', playerId: a.playerId, stunMs: STUN_MS, serverNow: t });
      }
    }

    if (t >= nextAttackAt) {
      const eligible = players.filter((p) => {
        const l = lanes[p.id];
        return p.connected && !l.finished && t >= l.stunnedUntil && !hasAttack(p.id);
      });
      if (eligible.length > 0) {
        const target = eligible[Math.floor(Math.random() * eligible.length)];
        const attack = { id: ++attackSeq, playerId: target.id, endsAt: t + ATTACK_WINDOW };
        attacks.push(attack);
        nextAttackAt = t + 850 + Math.floor(Math.random() * 700);
        room.emit('mg:bulb', {
          type: 'attack',
          attackId: attack.id,
          playerId: target.id,
          endsAt: attack.endsAt,
          serverNow: t,
        });
      } else {
        nextAttackAt = t + 250;
      }
    }

    if (t - lastSnap >= 45) {
      lastSnap = t;
      const snap = {};
      for (const p of players) {
        const l = lanes[p.id];
        snap[p.id] = {
          pos: Math.round(l.pos * 100) / 100,
          stunned: t < l.stunnedUntil,
          finished: l.finished,
          finishMs: l.finished ? Math.round(l.finishMs) : 0,
          punches: l.punches,
        };
      }
      room.emit('mg:snapshot', {
        lanes: snap,
        attacks: attacks.map((a) => ({ id: a.id, playerId: a.playerId, endsAt: a.endsAt })),
        timeLeftMs: Math.max(0, duration - elapsed),
        serverNow: t,
      });
    }
  }, 50);

  room.broadcast();
}

function startRocket(room) {
  const now = Date.now();
  const startsAt = now + COUNTDOWN_MS;
  const duration = 90000;
  const TARGET = 540;
  const players = room.players;
  const { teams, teamIds, teamNames, teamColors } = buildTeams(players);
  const teamSize = teamIds.map((t) => Math.max(1, t.length));
  const progress = [0, 0];
  const taps = {};
  for (const p of players) taps[p.id] = 0;
  let finished = false;
  const endsAt = startsAt + duration;

  room.publicMinigame = {
    type: 'rocket',
    name: MINIGAMES.rocket.name,
    desc: MINIGAMES.rocket.desc,
    format: 'team',
    formatLabel: 'Csapat vs csapat',
    startsAt,
    duration,
    target: TARGET,
    teams,
    teamIds,
    teamNames,
    teamColors,
    serverNow: now,
  };

  function emitRace(t) {
    room.emit('mg:race', {
      game: 'rocket',
      progress: [...progress],
      target: TARGET,
      endsAt,
      teamNames,
      teamColors,
      serverNow: t,
    });
  }

  function finishRocket(winnerTeam) {
    if (finished) return;
    finished = true;
    let w = winnerTeam;
    if (w === undefined) w = progress[0] > progress[1] ? 0 : progress[1] > progress[0] ? 1 : null;
    const scores = {};
    const details = {};
    for (const p of players) {
      const team = teams[p.id];
      scores[p.id] = Math.round(progress[team]) * 100 + Math.min(99, taps[p.id]);
      details[p.id] = `${taps[p.id]} nyomás · csapat ${Math.round(progress[team])}/${TARGET}`;
    }
    room.finishMinigame('rocket', scores, details, {
      winnerTeam: w,
      teamScores: progress.map((v) => Math.round(v * 10) / 10),
      teams,
      teamNames,
      teamColors,
    });
  }

  room.mgHandler = {
    event(playerId, kind) {
      if (finished || kind !== 'rocketTap') return;
      const team = teams[playerId];
      if (team === undefined) return;
      const t = Date.now();
      if (t < startsAt || t > endsAt) return;
      taps[playerId] += 1;
      if (progress[team] < TARGET) progress[team] = Math.min(TARGET, progress[team] + 1 / teamSize[team]);
      if (progress[team] >= TARGET - 1e-9) {
        emitRace(t);
        finishRocket(team);
      }
    },
  };

  room.every(() => {
    if (finished) return;
    const t = Date.now();
    if (t < startsAt) return;
    if (t >= endsAt) {
      emitRace(t);
      finishRocket();
      return;
    }
    emitRace(t);
  }, 80);
  room.later(() => finishRocket(), startsAt - now + duration);
  room.broadcast();
}

function startRelay(room) {
  const now = Date.now();
  const startsAt = now + COUNTDOWN_MS;
  const duration = 90000;
  const TARGET = 540;
  const LEG_TAPS = 45;
  const players = room.players;
  const { teams, teamIds, teamNames, teamColors } = buildTeams(players);
  const progress = [0, 0];
  const taps = {};
  for (const p of players) taps[p.id] = 0;
  let finished = false;
  const endsAt = startsAt + duration;

  room.publicMinigame = {
    type: 'relay',
    name: MINIGAMES.relay.name,
    desc: MINIGAMES.relay.desc,
    format: 'team',
    formatLabel: 'Csapat vs csapat',
    startsAt,
    duration,
    target: TARGET,
    legTaps: LEG_TAPS,
    teams,
    teamIds,
    teamNames,
    teamColors,
    serverNow: now,
  };

  function activeFor(team) {
    if (progress[team] >= TARGET) return null;
    const ids = teamIds[team];
    if (!ids || !ids.length) return null;
    const leg = Math.floor(progress[team] / LEG_TAPS);
    return ids[leg % ids.length];
  }

  function emitRace(t) {
    room.emit('mg:race', {
      game: 'relay',
      progress: [...progress],
      active: [activeFor(0), activeFor(1)],
      target: TARGET,
      legTaps: LEG_TAPS,
      teamIds,
      teamNames,
      teamColors,
      endsAt,
      serverNow: t,
    });
  }

  function finishRelay(winnerTeam) {
    if (finished) return;
    finished = true;
    let w = winnerTeam;
    if (w === undefined) w = progress[0] > progress[1] ? 0 : progress[1] > progress[0] ? 1 : null;
    const scores = {};
    const details = {};
    for (const p of players) {
      const team = teams[p.id];
      scores[p.id] = progress[team] * 1000 + Math.min(999, taps[p.id] * 10);
      details[p.id] = `${taps[p.id]} nyomás · csapat ${progress[team]}/${TARGET}`;
    }
    room.finishMinigame('relay', scores, details, {
      winnerTeam: w,
      teamScores: [...progress],
      teams,
      teamNames,
      teamColors,
    });
  }

  room.mgHandler = {
    event(playerId, kind, payload) {
      if (finished || kind !== 'relayTap') return;
      const team = teams[playerId];
      if (team === undefined) return;
      const t = Date.now();
      if (t < startsAt || t > endsAt) return;
      if (activeFor(team) !== playerId) return;
      taps[playerId] += 1;
      if (progress[team] < TARGET) progress[team] += 1;
      if (progress[team] >= TARGET) {
        emitRace(t);
        finishRelay(team);
      }
    },
  };

  room.every(() => {
    if (finished) return;
    const t = Date.now();
    if (t < startsAt) return;
    if (t >= endsAt) {
      emitRace(t);
      finishRelay();
      return;
    }
    emitRace(t);
  }, 70);
  room.later(() => finishRelay(), startsAt - now + duration);
  room.broadcast();
}

function startHeist(room) {
  const now = Date.now();
  const startsAt = now + COUNTDOWN_MS;
  const duration = 90000;
  const TARGET = 560;
  const players = room.players;
  const { soloId, hunters } = pickSolo(players);
  const hunterCount = Math.max(1, hunters.length);
  const soloRole = 'Tolvaj';
  const hunterRole = 'Őrök';
  const soloColor = '#c99a5b';
  const hunterColor = '#4f78a8';
  const taps = {};
  for (const p of players) taps[p.id] = 0;
  let soloProgress = 0;
  let gangProgress = 0;
  let finished = false;
  const endsAt = startsAt + duration;

  room.publicMinigame = {
    type: 'heist',
    name: MINIGAMES.heist.name,
    desc: MINIGAMES.heist.desc,
    format: 'solo',
    formatLabel: '1 mindenki ellen',
    startsAt,
    duration,
    target: TARGET,
    soloId,
    soloRole,
    hunterRole,
    soloColor,
    hunterColor,
    serverNow: now,
  };

  function emitHeist(t) {
    room.emit('mg:heist', {
      soloProgress: Math.round(soloProgress * 10) / 10,
      gangProgress: Math.round(gangProgress * 10) / 10,
      target: TARGET,
      endsAt,
      serverNow: t,
    });
  }

  function finishHeist(winnerSolo) {
    if (finished) return;
    finished = true;
    const soloWon = winnerSolo === undefined ? soloProgress > gangProgress : winnerSolo;
    const scores = {};
    const details = {};
    for (const p of players) {
      if (p.id === soloId) {
        scores[p.id] = Math.round(soloProgress * 1000);
        details[p.id] = `${Math.round(soloProgress)}/${TARGET} zsákmány · ${taps[p.id]} lopakodás`;
      } else {
        scores[p.id] = Math.round(gangProgress * 1000);
        details[p.id] = `${taps[p.id]} riasztás · csapat ${Math.round(gangProgress)}/${TARGET}`;
      }
    }
    room.finishMinigame('heist', scores, details, {
      soloId,
      hunters,
      soloWon,
      soloRole,
      hunterRole,
      soloScore: Math.round(soloProgress),
      hunterScore: Math.round(gangProgress),
      soloColor,
      hunterColor,
    });
  }

  room.mgHandler = {
    event(playerId, kind) {
      if (finished || kind !== 'heistTap') return;
      if (!(playerId in taps)) return;
      const t = Date.now();
      if (t < startsAt || t > endsAt) return;
      taps[playerId] += 1;
      if (playerId === soloId) {
        if (soloProgress < TARGET) soloProgress = Math.min(TARGET, soloProgress + 1);
        if (soloProgress >= TARGET) {
          emitHeist(t);
          finishHeist(true);
        }
      } else {
        if (gangProgress < TARGET) gangProgress = Math.min(TARGET, gangProgress + 1 / hunterCount);
        if (gangProgress >= TARGET) {
          emitHeist(t);
          finishHeist(false);
        }
      }
    },
  };

  room.every(() => {
    if (finished) return;
    const t = Date.now();
    if (t < startsAt) return;
    if (t >= endsAt) {
      emitHeist(t);
      finishHeist();
      return;
    }
    emitHeist(t);
  }, 80);
  room.later(() => finishHeist(), startsAt - now + duration);
  room.broadcast();
}

const TOWER_SHAPE_DEFS = [
  { name: 'I', color: '#38bdf8', cells: [[0, 0], [1, 0], [2, 0], [3, 0]] },
  { name: 'O', color: '#facc15', cells: [[0, 0], [1, 0], [0, 1], [1, 1]] },
  { name: 'T', color: '#c084fc', cells: [[0, 0], [1, 0], [2, 0], [1, 1]] },
  { name: 'S', color: '#4ade80', cells: [[1, 0], [2, 0], [0, 1], [1, 1]] },
  { name: 'Z', color: '#fb7185', cells: [[0, 0], [1, 0], [1, 1], [2, 1]] },
  { name: 'J', color: '#60a5fa', cells: [[0, 0], [0, 1], [1, 1], [2, 1]] },
  { name: 'L', color: '#fb923c', cells: [[2, 0], [0, 1], [1, 1], [2, 1]] },
];

function towerRotations(cells) {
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

const TOWER_SHAPES = TOWER_SHAPE_DEFS.map((s) => {
  const rots = towerRotations(s.cells);
  let startRot = 0;
  for (let i = 0; i < rots.length; i++) {
    const cells = rots[i];
    const bottom = cells.filter(([, y]) => y === 0);
    if (!bottom.length) continue;
    const minX = Math.min(...bottom.map(([x]) => x));
    const maxX = Math.max(...bottom.map(([x]) => x + 1));
    const com = cells.reduce((sum, [x]) => sum + x + 0.5, 0) / cells.length;
    if (com >= minX - 0.01 && com <= maxX + 0.01) {
      startRot = i;
      break;
    }
  }
  return { ...s, rots, startRot };
});

function startTower(room) {
  const now = Date.now();
  const startsAt = now + COUNTDOWN_MS;
  const duration = 180000;
  const endsAt = startsAt + duration;
  const MIN_COL = -6;
  const MAX_COL = 6;
  const TURN_MS = 5000;
  const DROP_MS = 460;
  const SETTLE_MS = 420;
  const TOPPLE_MS = 1500;
  const order = shuffle(room.players).map((p) => p.id);
  let turnIdx = -1;
  let turnSeq = 0;
  let nextTurnAt = startsAt;
  let active = null;
  let placed = [];
  let pieceSeq = 0;
  let finished = false;
  let toppling = false;
  let toppledAt = 0;
  let loserId = null;
  let toppleDir = 1;
  let lastSnap = 0;
  const colTops = new Map();

  room.publicMinigame = {
    type: 'tower',
    name: MINIGAMES.tower.name,
    desc: MINIGAMES.tower.desc,
    format: MINIGAMES.tower.format,
    formatLabel: 'Túlélőjáték',
    startsAt,
    duration,
    turnMs: TURN_MS,
    pool: 3,
    serverNow: now,
  };

  const towerTop = () => {
    let h = 0;
    for (const v of colTops.values()) if (v > h) h = v;
    return h;
  };

  const clampX = (x, cells) => {
    let minCx = 0;
    let maxCx = 0;
    for (const [cx] of cells) {
      if (cx < minCx) minCx = cx;
      if (cx > maxCx) maxCx = cx;
    }
    return Math.max(MIN_COL - minCx, Math.min(MAX_COL - maxCx, Math.round(x)));
  };

  const computeLandY = (x, cells) => {
    let y = 0;
    for (const [cx, cy] of cells) {
      const top = colTops.get(x + cx) || 0;
      if (top - cy > y) y = top - cy;
    }
    return Math.max(0, y);
  };

  const activeAbsCells = () => {
    if (!active) return [];
    return active.cells.map(([cx, cy]) => [active.x + cx, active.y + cy]);
  };

  const snapshot = (t) => {
    let comX = 0;
    let cellCount = 0;
    let maxY = 0;
    let gMin = Infinity;
    let gMax = -Infinity;
    for (const pc of placed) {
      for (const c of pc.cells) {
        comX += c.x + 0.5;
        cellCount += 1;
        if (c.y + 1 > maxY) maxY = c.y + 1;
        if (c.y === 0) {
          if (c.x < gMin) gMin = c.x;
          if (c.x + 1 > gMax) gMax = c.x + 1;
        }
      }
    }
    if (!Number.isFinite(gMin)) {
      gMin = 0;
      gMax = 0;
    }
    return {
      serverNow: t,
      tower: placed.map((pc) => ({
        id: pc.id,
        playerId: pc.playerId,
        color: pc.color,
        shape: pc.shape,
        cells: pc.cells.map((c) => [c.x, c.y]),
      })),
      active: active
        ? {
            turnId: active.turnId,
            playerId: active.playerId,
            shape: active.shape,
            color: active.color,
            rot: active.rotIndex,
            x: active.x,
            y: active.y,
            localCells: active.cells.map(([cx, cy]) => [cx, cy]),
            cells: activeAbsCells(),
            landY: active.landY,
            falling: !!active.falling,
            turnEndsAt: active.turnEndsAt,
          }
        : null,
      comX: cellCount ? comX / cellCount : 0,
      support: [gMin, gMax],
      maxY,
      toppling,
      toppledAt,
      loserId,
      toppleDir,
      timeLeftMs: Math.max(0, endsAt - t),
    };
  };

  const emitSnap = (t) => room.emit('mg:snapshot', snapshot(t));

  const finishTower = () => {
    if (finished) return;
    finished = true;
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
    const pid = order[turnIdx];
    const shapeIndex = Math.floor(Math.random() * TOWER_SHAPES.length);
    const shape = TOWER_SHAPES[shapeIndex];
    const cells = shape.rots[shape.startRot];
    const x = clampX(0, cells);
    active = {
      turnId: ++turnSeq,
      playerId: pid,
      shape: shape.name,
      shapeIndex,
      rotIndex: shape.startRot,
      color: shape.color,
      cells,
      x,
      y: Math.max(towerTop() + 4, computeLandY(x, cells) + 4),
      landY: computeLandY(x, cells),
      turnStartedAt: t,
      turnEndsAt: t + TURN_MS,
      falling: null,
    };
    emitSnap(t);
  };

  const dropActive = (t) => {
    if (!active || active.falling || toppling) return;
    const toY = computeLandY(active.x, active.cells);
    const fromY = Math.max(toY, active.y);
    active.falling = { startAt: t, fromY, toY, duration: DROP_MS };
    active.y = fromY;
    emitSnap(t);
  };

  const isStable = (absCells) => {
    const support = [];
    for (const c of absCells) {
      if (c.y === 0) {
        support.push(c.x, c.x + 1);
      } else {
        for (const p of placed) {
          if (p.cells.some((pc) => pc.x === c.x && pc.y === c.y - 1)) {
            support.push(c.x, c.x + 1);
            break;
          }
        }
      }
    }
    const pieceCom = absCells.reduce((s, c) => s + c.x + 0.5, 0) / absCells.length;
    if (!support.length) return { ok: false, dir: pieceCom < 0 ? -1 : 1 };
    const sMin = Math.min(...support);
    const sMax = Math.max(...support);
    if (pieceCom < sMin - 0.08 || pieceCom > sMax + 0.08) {
      return { ok: false, dir: pieceCom < (sMin + sMax) / 2 ? -1 : 1 };
    }
    let com = 0;
    let n = 0;
    let gMin = Infinity;
    let gMax = -Infinity;
    for (const p of placed) {
      for (const c of p.cells) {
        com += c.x + 0.5;
        n += 1;
        if (c.y === 0) {
          if (c.x < gMin) gMin = c.x;
          if (c.x + 1 > gMax) gMax = c.x + 1;
        }
      }
    }
    for (const c of absCells) {
      com += c.x + 0.5;
      n += 1;
      if (c.y === 0) {
        if (c.x < gMin) gMin = c.x;
        if (c.x + 1 > gMax) gMax = c.x + 1;
      }
    }
    com /= Math.max(1, n);
    if (!Number.isFinite(gMin)) return { ok: false, dir: com < 0 ? -1 : 1 };
    if (com < gMin + 0.04 || com > gMax - 0.04) {
      return { ok: false, dir: com < (gMin + gMax) / 2 ? -1 : 1 };
    }
    return { ok: true };
  };

  const landActive = (t) => {
    if (!active) return;
    const pc = active;
    const abs = pc.cells.map(([cx, cy]) => ({ x: pc.x + cx, y: Math.round(pc.landY) + cy }));
    const piece = {
      id: ++pieceSeq,
      playerId: pc.playerId,
      color: pc.color,
      shape: pc.shape,
      cells: abs,
    };
    const stability = isStable(abs);
    placed.push(piece);
    for (const c of abs) {
      const prev = colTops.get(c.x) || 0;
      if (c.y + 1 > prev) colTops.set(c.x, c.y + 1);
    }
    active = null;
    if (!stability.ok) {
      toppling = true;
      toppledAt = t;
      loserId = pc.playerId;
      toppleDir = stability.dir || (comXFallback(piece) < 0 ? -1 : 1);
      room.emit('mg:snapshot', snapshot(t));
      return;
    }
    nextTurnAt = t + SETTLE_MS;
    room.emit('mg:snapshot', snapshot(t));
  };

  const comXFallback = (piece) => piece.cells.reduce((s, c) => s + c.x + 0.5, 0) / Math.max(1, piece.cells.length);

  room.mgHandler = {
    event(playerId, kind, payload) {
      const t = Date.now();
      if (finished || toppling) return;
      if (t < startsAt || t > endsAt) return;
      if (!active || active.playerId !== playerId || active.falling) return;
      if (t > active.turnEndsAt + 300) return;
      if (kind === 'towerMove') {
        const claimedX = Number(payload && payload.x);
        if (Number.isFinite(claimedX)) active.x = clampX(Math.round(claimedX), active.cells);
        else if (payload && payload.dir) active.x = clampX(active.x + (payload.dir < 0 ? -1 : 1), active.cells);
        else return;
        active.landY = computeLandY(active.x, active.cells);
        emitSnap(t);
      } else if (kind === 'towerDrop') {
        const claimedX = Number(payload && payload.x);
        if (Number.isFinite(claimedX)) {
          active.x = clampX(Math.round(claimedX), active.cells);
          active.landY = computeLandY(active.x, active.cells);
        }
        dropActive(t);
      }
    },
  };

  room.every(() => {
    if (finished) return;
    const t = Date.now();
    if (t < startsAt) return;
    if (toppling) {
      if (t - toppledAt >= TOPPLE_MS) finishTower();
      else emitSnap(t);
      return;
    }
    if (t >= endsAt) {
      finishTower();
      return;
    }
    if (active && active.falling) {
      const f = active.falling;
      const p = Math.min(1, Math.max(0, (t - f.startAt) / f.duration));
      active.y = f.fromY + (f.toY - f.fromY) * p * p;
      if (p >= 1) {
        active.y = f.toY;
        active.landY = f.toY;
        landActive(t);
      }
    } else if (active && t >= active.turnEndsAt) {
      dropActive(t);
    } else if (!active && nextTurnAt && t >= nextTurnAt) {
      nextTurnAt = 0;
      turnIdx = (turnIdx + 1) % order.length;
      startTurn(t);
    }
    if (t - lastSnap >= 45) {
      lastSnap = t;
      emitSnap(t);
    }
  }, 50);

  room.later(() => {
    if (!toppling) finishTower();
  }, startsAt - now + duration + 80);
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
  bumper: startBumper,
  brawl: startBrawl,
  flag: startFlag,
  potato: startPotato,
  tipsy: startTipsy,
  bag: startBag,
  tug: startTug,
  bulb: startBulb,
  rocket: startRocket,
  relay: startRelay,
  heist: startHeist,
  tower: startTower,
};

module.exports = { MINIGAMES, MINIGAME_START, COLOR_PALETTE };
