'use strict';

const crypto = require('crypto');
const { MINIGAMES, MINIGAME_START } = require('./minigames');

const MAX_PLAYERS = 8;
const BOARD_LEN = 32;
const STAR_COST = 20;
const START_COINS = 10;
const STAR_HOME = 12;
const ROUND_OPTIONS = [5, 8, 10, 15];
const INTRO_MS = 6400;
const RESULTS_MS = 14000;
const STAR_PROMPT_MS = 12000;
const DICE_ANIM_MS = 2400;
const MOVE_STEP_MS = 140;

const BOARD_SPACES = [
  'start', 'blue', 'blue', 'red', 'chance', 'blue', 'blue', 'red',
  'blue', 'chance', 'blue', 'red', 'blue', 'blue', 'red', 'chance',
  'blue', 'blue', 'red', 'blue', 'chance', 'blue', 'red', 'blue',
  'blue', 'chance', 'red', 'blue', 'blue', 'red', 'chance', 'blue',
];

const CHANCE_CARDS = [
  { text: '+5 érme!', apply: (r, p) => { p.coins += 5; } },
  { text: '+10 érme! Micsoda szerencse!', apply: (r, p) => { p.coins += 10; } },
  { text: '-3 érme...', apply: (r, p) => { p.coins = Math.max(0, p.coins - 3); } },
  { text: '-5 érme! Ejnye.', apply: (r, p) => { p.coins = Math.max(0, p.coins - 5); } },
  { text: '+1 csillag hullott az öledbe!', apply: (r, p) => { p.stars += 1; } },
  {
    text: 'Kicserélted az érméidet egy véletlen játékossal!',
    apply: (r, p) => {
      const others = r.players.filter((o) => o.id !== p.id);
      if (!others.length) return;
      const o = others[Math.floor(Math.random() * others.length)];
      const tmp = p.coins;
      p.coins = o.coins;
      o.coins = tmp;
    },
  },
  {
    text: 'Adóbeszedés: mindenki 2 érmét ad neked!',
    apply: (r, p) => {
      for (const o of r.players) {
        if (o.id === p.id) continue;
        const take = Math.min(2, o.coins);
        o.coins -= take;
        p.coins += take;
      }
    },
  },
  { text: '+4 érme.', apply: (r, p) => { p.coins += 4; } },
  { text: '+7 érme!', apply: (r, p) => { p.coins += 7; } },
  { text: 'Ajándék a banktól: +3 érme.', apply: (r, p) => { p.coins += 3; } },
];

const AWARDS = {
  2: [10, 0],
  3: [10, 5, 0],
  4: [10, 6, 3, 0],
  5: [10, 8, 6, 3, 0],
  6: [10, 8, 6, 4, 2, 0],
  7: [10, 9, 7, 5, 3, 1, 0],
  8: [10, 8, 6, 5, 4, 3, 1, 0],
};

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

class Room {
  constructor({ code, hostToken, io, rounds }) {
    this.code = code;
    this.hostToken = hostToken;
    this.io = io;
    this.roomName = `room:${code}`;
    this.hostSocketId = null;
    this.hostConnected = false;
    this.cleanupTimer = null;
    this.players = [];
    this.joinSeq = 0;
    this.phase = 'lobby';
    this.step = null;
    this.roundsTotal = ROUND_OPTIONS.includes(Number(rounds)) ? Number(rounds) : 10;
    this.round = 0;
    this.spaces = [...BOARD_SPACES];
    this.starIndex = STAR_HOME;
    this.logs = [];
    this.logSeq = 0;
    this.currentPlayerId = null;
    this.lastMove = null;
    this.prompt = null;
    this.results = null;
    this.winnerId = null;
    this.publicMinigame = null;
    this.mgHandler = null;
    this.mgBag = null;
    this.lastMgType = null;
    this.moveSeq = 0;
    this.turnOrder = [];
    this.turnIndex = -1;
    this.timeouts = [];
    this.intervals = [];
  }

  getPlayer(id) {
    return this.players.find((p) => p.id === id) || null;
  }

  later(fn, ms) {
    const id = setTimeout(fn, ms);
    this.timeouts.push(id);
    return id;
  }

  every(fn, ms) {
    const id = setInterval(fn, ms);
    this.intervals.push(id);
    return id;
  }

  clearTimers() {
    for (const id of this.timeouts) clearTimeout(id);
    for (const id of this.intervals) clearInterval(id);
    this.timeouts = [];
    this.intervals = [];
  }

  destroy() {
    this.clearTimers();
    if (this.cleanupTimer) clearTimeout(this.cleanupTimer);
    this.io.to(this.roomName).emit('room:closed');
  }

  emit(event, data) {
    this.io.to(this.roomName).emit(event, data);
  }

  broadcast() {
    this.emit('state', this.getState());
  }

  getState() {
    return {
      code: this.code,
      phase: this.phase,
      step: this.step,
      roundsTotal: this.roundsTotal,
      round: this.round,
      serverNow: Date.now(),
      spaces: this.spaces,
      starIndex: this.starIndex,
      starCost: STAR_COST,
      maxPlayers: MAX_PLAYERS,
      players: this.players.map((p) => ({
        id: p.id,
        name: p.name,
        colorIndex: p.colorIndex,
        coins: p.coins,
        stars: p.stars,
        pos: p.pos,
        connected: p.connected,
      })),
      currentPlayerId: this.currentPlayerId,
      logs: this.logs,
      prompt: this.prompt,
      lastMove: this.lastMove,
      minigame: this.publicMinigame,
      results: this.results,
      winnerId: this.winnerId,
      hostConnected: this.hostConnected,
    };
  }

  logPush(text) {
    this.logSeq += 1;
    this.logs.push({ id: this.logSeq, text });
    if (this.logs.length > 3) this.logs.shift();
  }

  addPlayer({ name, colorIndex, playerId, socketId }) {
    if (playerId) {
      const existing = this.getPlayer(String(playerId));
      if (existing) {
        existing.connected = true;
        existing.socketId = socketId;
        return { ok: true, player: existing };
      }
    }
    if (this.phase !== 'lobby') {
      return { ok: false, error: 'A játék már elkezdődött, most nem lehet csatlakozni.' };
    }
    if (this.players.length >= MAX_PLAYERS) {
      return { ok: false, error: 'A szoba megtelt (legfeljebb 8 játékos).' };
    }
    const nm = String(name ?? '').trim().slice(0, 14);
    if (nm.length < 1) {
      return { ok: false, error: 'Adj meg egy nevet!' };
    }
    if (this.players.some((p) => p.name.toLowerCase() === nm.toLowerCase())) {
      return { ok: false, error: 'Ezt a nevet már használja valaki.' };
    }
    const usedColors = new Set(this.players.map((p) => p.colorIndex));
    const wants = Number(colorIndex);
    let ci;
    if (Number.isInteger(wants) && wants >= 0 && wants < 8 && !usedColors.has(wants)) {
      ci = wants;
    } else {
      ci = [...Array(8).keys()].find((i) => !usedColors.has(i));
    }
    const player = {
      id: crypto.randomBytes(5).toString('hex'),
      name: nm,
      colorIndex: ci,
      coins: START_COINS,
      stars: 0,
      pos: 0,
      connected: true,
      socketId,
      joinIndex: this.joinSeq++,
    };
    this.players.push(player);
    return { ok: true, player };
  }

  onHostConnect(socketId) {
    this.hostSocketId = socketId;
    this.hostConnected = true;
    if (this.cleanupTimer) {
      clearTimeout(this.cleanupTimer);
      this.cleanupTimer = null;
    }
    this.broadcast();
  }

  onHostDisconnect(socketId) {
    if (this.hostSocketId !== socketId) return;
    this.hostConnected = false;
    this.hostSocketId = null;
    this.broadcast();
  }

  onPlayerDisconnect(playerId, socketId) {
    const p = this.getPlayer(playerId);
    if (!p || p.socketId !== socketId) return;
    p.connected = false;
    p.socketId = null;
    this.broadcast();
    if (this.phase === 'board') {
      if (this.prompt && this.prompt.type === 'star' && this.prompt.playerId === playerId) {
        this.later(() => this.handleStarChoice(playerId, false), 700);
      } else if (this.step === 'awaitRoll' && this.currentPlayerId === playerId) {
        this.logPush(`${p.name} kiesett – a köre kimarad.`);
        this.step = 'resolve';
        this.broadcast();
        this.later(() => this.nextTurn(), 1200);
      }
    }
  }

  setRounds(rounds) {
    if (this.phase !== 'lobby') return;
    const r = Number(rounds);
    if (!ROUND_OPTIONS.includes(r)) return;
    this.roundsTotal = r;
    this.broadcast();
  }

  startGame() {
    if (this.phase !== 'lobby') return;
    const active = this.players.filter((p) => p.connected);
    if (active.length < 2) return;
    this.clearTimers();
    for (const p of this.players) {
      p.coins = START_COINS;
      p.stars = 0;
      p.pos = 0;
    }
    this.round = 0;
    this.starIndex = STAR_HOME;
    this.logs = [];
    this.results = null;
    this.winnerId = null;
    this.prompt = null;
    this.lastMove = null;
    this.publicMinigame = null;
    this.mgBag = null;
    this.lastMgType = null;
    this.startNextRound();
  }

  startNextRound() {
    this.clearTimers();
    this.round += 1;
    if (this.round > this.roundsTotal) {
      this.gameOver();
      return;
    }
    this.startRound();
  }

  startRound() {
    const n = this.players.length;
    const offset = (this.round - 1) % n;
    this.turnOrder = [
      ...this.players.slice(offset),
      ...this.players.slice(0, offset),
    ].map((p) => p.id);
    this.turnIndex = -1;
    this.phase = 'board';
    this.step = 'awaitRoll';
    this.currentPlayerId = null;
    this.prompt = null;
    this.lastMove = null;
    this.publicMinigame = null;
    this.results = null;
    this.logs = [];
    this.logPush(`${this.round}. kör (${this.roundsTotal}-ből)`);
    this.nextTurn();
  }

  nextTurn() {
    if (this.phase !== 'board') return;
    for (;;) {
      this.turnIndex += 1;
      if (this.turnIndex >= this.turnOrder.length) {
        this.startMinigamePhase();
        return;
      }
      const p = this.getPlayer(this.turnOrder[this.turnIndex]);
      if (p && p.connected) {
        this.currentPlayerId = p.id;
        this.step = 'awaitRoll';
        this.broadcast();
        return;
      }
    }
  }

  roll(playerId) {
    if (this.phase !== 'board' || this.step !== 'awaitRoll' || this.currentPlayerId !== playerId) return;
    const p = this.getPlayer(playerId);
    if (!p || !p.connected) return;
    const dice = 1 + Math.floor(Math.random() * 10);
    const from = p.pos;
    p.pos = (p.pos + dice) % BOARD_LEN;
    this.moveSeq += 1;
    this.lastMove = { seq: this.moveSeq, playerId, dice, from, to: p.pos };
    this.logPush(`${p.name} dobott ${dice}-t.`);
    this.step = 'moving';
    this.broadcast();
    this.later(() => this.resolveLanding(playerId), DICE_ANIM_MS + 150 + dice * MOVE_STEP_MS + 300);
  }

  resolveLanding(playerId) {
    if (this.phase !== 'board') return;
    const p = this.getPlayer(playerId);
    if (!p) {
      this.nextTurn();
      return;
    }
    if (p.pos === this.starIndex) {
      if (p.coins >= STAR_COST) {
        this.step = 'starPrompt';
        this.prompt = { type: 'star', playerId, cost: STAR_COST };
        this.broadcast();
        this.later(() => this.handleStarChoice(playerId, false), STAR_PROMPT_MS);
        return;
      }
      this.logPush(`${p.name} a csillagmezőn áll, de kevés az érméje (${STAR_COST} érme kell).`);
      this.afterResolve(3000);
      return;
    }
    const type = this.spaces[p.pos];
    if (type === 'blue' || type === 'start') {
      p.coins += 3;
      this.logPush(`${p.name} +3 érmét kapott.`);
      this.afterResolve(2800);
    } else if (type === 'red') {
      p.coins = Math.max(0, p.coins - 2);
      this.logPush(`${p.name} -2 érmét veszített.`);
      this.afterResolve(2800);
    } else if (type === 'chance') {
      const card = CHANCE_CARDS[Math.floor(Math.random() * CHANCE_CARDS.length)];
      card.apply(this, p);
      this.logPush(`${p.name} szerencsekártyája: ${card.text}`);
      this.afterResolve(4200);
    } else {
      this.afterResolve(2000);
    }
  }

  afterResolve(ms) {
    this.step = 'resolve';
    this.broadcast();
    this.later(() => {
      if (this.phase !== 'board') return;
      this.prompt = null;
      this.nextTurn();
    }, ms);
  }

  handleStarChoice(playerId, buy) {
    if (this.phase !== 'board' || !this.prompt || this.prompt.type !== 'star') return;
    if (this.prompt.playerId !== playerId) return;
    const p = this.getPlayer(playerId);
    if (!p) return;
    this.prompt = null;
    if (buy && p.connected && p.coins >= STAR_COST) {
      p.coins -= STAR_COST;
      p.stars += 1;
      this.logPush(`${p.name} megvette a csillagot! (+1 csillag)`);
      const options = this.spaces
        .map((t, i) => (t === 'blue' && i !== p.pos && i !== this.starIndex ? i : -1))
        .filter((i) => i >= 0);
      if (options.length) {
        this.starIndex = options[Math.floor(Math.random() * options.length)];
      }
    } else {
      this.logPush(`${p.name} nem vette meg a csillagot.`);
    }
    this.afterResolve(3400);
  }

  pickMinigame() {
    const keys = Object.keys(MINIGAMES);
    if (!this.mgBag || this.mgBag.length === 0) {
      const bag = shuffle(keys);
      if (bag[0] === this.lastMgType && bag.length > 1) bag.push(bag.shift());
      this.mgBag = bag;
    }
    const type = this.mgBag.shift();
    this.lastMgType = type;
    return type;
  }

  startMinigamePhase() {
    this.clearTimers();
    this.currentPlayerId = null;
    this.prompt = null;
    this.phase = 'minigame';
    this.step = 'intro';
    const type = this.pickMinigame();
    const meta = MINIGAMES[type];
    this.publicMinigame = {
      type,
      name: meta.name,
      desc: meta.desc,
      intro: true,
      introEndsAt: Date.now() + INTRO_MS,
      serverNow: Date.now(),
    };
    this.broadcast();
    this.later(() => {
      if (this.phase !== 'minigame') return;
      this.step = 'play';
      MINIGAME_START[type](this);
    }, INTRO_MS);
  }

  finishMinigame(type, scores, details) {
    if (this.phase !== 'minigame') return;
    this.clearTimers();
    this.mgHandler = null;
    this.publicMinigame = null;
    const meta = MINIGAMES[type];
    const sorted = [...this.players].sort(
      (a, b) => (scores[b.id] || 0) - (scores[a.id] || 0) || a.joinIndex - b.joinIndex
    );
    const awards = AWARDS[sorted.length] || [10, 0];
    const rows = [];
    let prevScore = null;
    let prevPlace = 0;
    sorted.forEach((p, i) => {
      const s = scores[p.id] || 0;
      const place = prevScore !== null && s === prevScore ? prevPlace : i + 1;
      prevScore = s;
      prevPlace = place;
      const coinsAwarded = awards[Math.min(place - 1, awards.length - 1)] || 0;
      p.coins += coinsAwarded;
      rows.push({
        playerId: p.id,
        place,
        score: s,
        detail: details[p.id] || '',
        coinsAwarded,
      });
    });
    this.phase = 'results';
    this.step = 'results';
    this.results = {
      type,
      name: meta.name,
      rows,
      endsAt: Date.now() + RESULTS_MS,
      serverNow: Date.now(),
    };
    this.broadcast();
    this.later(() => {
      if (this.phase !== 'results') return;
      this.results = null;
      this.startNextRound();
    }, RESULTS_MS);
  }

  rankPlayers() {
    return [...this.players].sort(
      (a, b) => b.stars - a.stars || b.coins - a.coins || a.joinIndex - b.joinIndex
    );
  }

  gameOver() {
    this.clearTimers();
    this.phase = 'gameover';
    this.step = 'gameover';
    this.currentPlayerId = null;
    this.results = null;
    this.publicMinigame = null;
    this.prompt = null;
    const ranked = this.rankPlayers();
    this.winnerId = ranked.length ? ranked[0].id : null;
    this.broadcast();
  }

  backToLobby() {
    if (this.phase !== 'gameover' && this.phase !== 'lobby') return;
    this.clearTimers();
    this.players = this.players.filter((p) => p.connected);
    for (const p of this.players) {
      p.coins = START_COINS;
      p.stars = 0;
      p.pos = 0;
    }
    this.phase = 'lobby';
    this.step = null;
    this.round = 0;
    this.results = null;
    this.winnerId = null;
    this.publicMinigame = null;
    this.prompt = null;
    this.lastMove = null;
    this.currentPlayerId = null;
    this.starIndex = STAR_HOME;
    this.logs = [];
    this.broadcast();
  }

  handleMgEvent(playerId, kind, payload) {
    if (this.phase !== 'minigame' || this.step !== 'play' || !this.mgHandler) return;
    const p = this.getPlayer(playerId);
    if (!p || !p.connected) return;
    if (this.mgHandler.event) {
      this.mgHandler.event(playerId, kind, payload);
      return;
    }
    if (kind === 'tap') this.mgHandler.tap?.(playerId);
    else if (kind === 'stop') this.mgHandler.stop?.(playerId, payload);
    else if (kind === 'color') this.mgHandler.colorChoice?.(playerId, String(payload ?? ''));
    else if (kind === 'tilt') this.mgHandler.tilt?.(playerId, payload);
  }
}

module.exports = {
  Room,
  MAX_PLAYERS,
  ROUND_OPTIONS,
  BOARD_SPACES,
  STAR_COST,
  START_COINS,
};
