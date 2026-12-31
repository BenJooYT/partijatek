'use strict';

const crypto = require('crypto');
const { MINIGAMES, MINIGAME_START, buildTeams } = require('./minigames');

const MAX_PLAYERS = 12;
const STAR_COST = 20;
const START_COINS = 10;
const ITEM_MAX = 3;
const DUEL_STAKE = 5;
const DUEL_PICK_MS = 18000;
const DUEL_REVEAL_MS = 2400;
const DUEL_MAX_ROUNDS = 5;
const BRANCH_PROMPT_MS = 18000;
const SHOP_PROMPT_MS = 45000;
const TRAP_COST = 5;
const TRAP_PROMPT_MS = 27000;
const MODIFIER_PROMPT_MS = 36000;

const MODIFIER_CARDS = [
  { id: 'gold', name: 'Aranyóra', short: 'Kék mezők +5', desc: 'A kék mezők mostantól +5 érmét adnak.', color: '#d9b26f', icon: '☀' },
  { id: 'market', name: 'Vásári láz', short: 'Bolt −3 érme', desc: 'A boltban minden tárgy 3 érmével olcsóbb (min. 1).', color: '#6b98ad', icon: '⌂' },
  { id: 'duel', name: 'Párbajláz', short: 'Párbaj tét 10', desc: 'A párbajok tétje 10 érme lesz.', color: '#b0768d', icon: '⚔' },
  { id: 'lucky', name: 'Szerencsevadászat', short: '☘ +2 érme', desc: 'A szerencsés mezők 2 extra érmét adnak.', color: '#6f9f86', icon: '☘' },
  { id: 'star', name: 'Csillagünnep', short: 'Csillag 15 érme', desc: 'A csillag 15 érmébe kerül (kuponnal 10).', color: '#cbab72', icon: '★' },
  { id: 'calm', name: 'Csendes zóna', short: 'Piros −1 · ☠ −2', desc: 'A piros mezők csak −1, a balszerencse csak −2 érmét vesz el.', color: '#8f82a8', icon: '☮' },
];
const ROUND_OPTIONS = [5, 8, 10, 15];
const STAR_GOAL_OPTIONS = [5, 10, 15, 20, 30];
const DEFAULT_STAR_GOAL = 15;
const INTRO_MS = 6400;
const RESULTS_MS = 14000;
const STAR_PROMPT_MS = 36000;
const DICE_ANIM_MS = 2400;
const MOVE_STEP_MS = 140;

const ITEMS = {
  boost: { id: 'boost', name: 'Szélfúvó', short: 'Szél', desc: '+2 lépés a következő dobásnál', price: 5, usable: true },
  glove: { id: 'glove', name: 'Tolvajkesztyű', short: 'Kesztyű', desc: 'Ellopsz 3 érmét a leggazdagabb ellenféltől', price: 7, usable: true },
  discount: { id: 'discount', name: 'Csillagkupon', short: 'Kupon', desc: 'A következő csillag csak 10 érme', price: 5, usable: false },
};
const ITEM_IDS = Object.keys(ITEMS);

/* ---------- Fagyos csúcs board graph ----------
   36-mezős főkör + három hosszú, kifelé nyúló elágazó hegyi ösvény. */

const DEG = Math.PI / 180;
const RING_RX = 9.2;
const RING_RY = 7.2;
const RING_OFFSET = -20;

const RING_TYPES = [
  'start', 'blue', 'blue', 'red', 'pipe', 'blue', 'shop', 'swap', 'blue',
  'red', 'blue',
  'blue', 'vs', 'red', 'blue', 'modifier', 'blue', 'lucky', 'pipe', 'swap', 'badluck', 'vs', 'blue',
  'red', 'blue', 'chance', 'blue',
  'chance', 'trap', 'blue', 'modifier', 'blue', 'blue',
  'red', 'blue', 'chance',
];

const DETOURS = [
  {
    key: 'C',
    junction: 8,
    rejoin: 10,
    directFirst: 9,
    height: 9.0,
    width: 6.1,
    types: ['blue', 'chance', 'blue', 'shop', 'red', 'trap', 'blue', 'lucky', 'swap', 'blue', 'modifier', 'badluck', 'blue', 'vs', 'lucky', 'blue', 'red', 'chance', 'trap', 'blue', 'lucky', 'blue'],
  },
  {
    key: 'A',
    junction: 22,
    rejoin: 26,
    directFirst: 23,
    height: 10.4,
    width: 6.9,
    types: ['blue', 'chance', 'blue', 'lucky', 'red', 'trap', 'blue', 'modifier', 'blue', 'badluck', 'vs', 'blue', 'lucky', 'blue', 'pipe', 'blue', 'red', 'chance', 'swap', 'blue', 'lucky', 'trap', 'blue', 'vs', 'blue'],
  },
  {
    key: 'B',
    junction: 32,
    rejoin: 34,
    directFirst: 33,
    height: 9.9,
    width: 6.6,
    types: ['blue', 'chance', 'lucky', 'blue', 'red', 'trap', 'blue', 'vs', 'modifier', 'blue', 'chance', 'lucky', 'blue', 'swap', 'pipe', 'blue', 'badluck', 'blue', 'red', 'trap', 'blue', 'lucky', 'chance', 'blue'],
  },
];

function ringRadius(theta) {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const base = 1 / Math.sqrt((c * c) / (RING_RX * RING_RX) + (s * s) / (RING_RY * RING_RY));
  const wobble = 1 + 0.052 * Math.sin(3 * theta + 0.7) + 0.03 * Math.cos(5 * theta + 2.1);
  return base * wobble;
}

function ringAngle(i) {
  return (RING_OFFSET + i * 10) * DEG;
}

function polarPoint(theta, radius) {
  return { x: Number((radius * Math.cos(theta)).toFixed(2)), y: Number((radius * Math.sin(theta)).toFixed(2)) };
}

function ringPoint(i) {
  const a = ringAngle(i);
  return polarPoint(a, ringRadius(a));
}

function crInterp(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

function resamplePetal(ctrl, segments) {
  const dense = [];
  for (let s = 0; s < ctrl.length - 1; s++) {
    const p0 = ctrl[s - 1] || ctrl[s];
    const p1 = ctrl[s];
    const p2 = ctrl[s + 1];
    const p3 = ctrl[s + 2] || p2;
    for (let k = 0; k < 40; k++) dense.push(crInterp(p0, p1, p2, p3, k / 40));
  }
  dense.push(ctrl[ctrl.length - 1]);
  const lens = [0];
  for (let i = 1; i < dense.length; i++) {
    lens.push(lens[i - 1] + Math.hypot(dense[i].x - dense[i - 1].x, dense[i].y - dense[i - 1].y));
  }
  const total = lens[lens.length - 1];
  const out = [];
  let j = 0;
  for (let s = 1; s < segments; s++) {
    const target = (total * s) / segments;
    while (j < lens.length - 2 && lens[j + 1] < target) j++;
    const span = lens[j + 1] - lens[j] || 1;
    const f = (target - lens[j]) / span;
    out.push({
      x: Number((dense[j].x + (dense[j + 1].x - dense[j].x) * f).toFixed(2)),
      y: Number((dense[j].y + (dense[j + 1].y - dense[j].y) * f).toFixed(2)),
    });
  }
  return out;
}

function buildDetourPoints(detour) {
  const jP = ringPoint(detour.junction);
  const rP = ringPoint(detour.rejoin);
  const mx = (jP.x + rP.x) / 2;
  const my = (jP.y + rP.y) / 2;
  const mr = Math.hypot(mx, my) || 1;
  const ux = mx / mr;
  const uy = my / mr;
  let vx = rP.x - jP.x;
  let vy = rP.y - jP.y;
  const w = Math.hypot(vx, vy) || 1;
  vx /= w;
  vy /= w;
  if (Math.abs(ux * vx + uy * vy) > 0.5) {
    vx = -uy;
    vy = ux;
    if ((rP.x - jP.x) * vx + (rP.y - jP.y) * vy < 0) {
      vx = -vx;
      vy = -vy;
    }
  }
  const h = detour.height;
  const L = detour.width;
  const local = [
    [0, -w / 2],
    [0.36 * h, -w / 2 - 0.08 * L],
    [0.72 * h, -0.78 * L],
    [h, 0],
    [0.72 * h, 0.78 * L],
    [0.36 * h, w / 2 + 0.08 * L],
    [0, w / 2],
  ];
  const ctrl = local.map(([lx, ly]) => ({ x: mx + ux * lx + vx * ly, y: my + uy * lx + vy * ly }));
  ctrl[0] = jP;
  ctrl[ctrl.length - 1] = rP;
  return resamplePetal(ctrl, detour.types.length + 1);
}

function buildBoard() {
  const tiles = [];
  const links = [];
  for (let i = 0; i < RING_TYPES.length; i++) {
    const p = ringPoint(i);
    tiles.push({ x: p.x, y: p.y, type: RING_TYPES[i] });
  }
  for (let i = 0; i < RING_TYPES.length; i++) links.push([i, (i + 1) % RING_TYPES.length]);
  const detourInfo = {};
  for (const detour of DETOURS) {
    const firstId = tiles.length;
    const pts = buildDetourPoints(detour);
    const ids = [];
    for (let k = 0; k < detour.types.length; k++) {
      ids.push(tiles.length);
      tiles.push({ x: pts[k].x, y: pts[k].y, type: detour.types[k] });
    }
    links.push([detour.junction, ids[0]]);
    for (let k = 0; k < ids.length - 1; k++) links.push([ids[k], ids[k + 1]]);
    links.push([ids[ids.length - 1], detour.rejoin]);
    detourInfo[detour.key] = ids;
  }
  return { tiles, links, detourInfo };
}

const BOARD_BUILT = buildBoard();
const BOARD_TILES = BOARD_BUILT.tiles;
const BOARD_LINKS = BOARD_BUILT.links;
const DETOUR_IDS = BOARD_BUILT.detourInfo;

const PIPE_PAIRS = { 4: 18, 18: 4, 72: 97, 97: 72 };

const BRANCH_LABELS = {
  8: { 9: 'Rövid út', [DETOUR_IDS.C[0]]: 'Hosszú hegyi út' },
  22: { 23: 'Rövid út', [DETOUR_IDS.A[0]]: 'Hosszú hegyi út' },
  32: { 33: 'Rövid út', [DETOUR_IDS.B[0]]: 'Hosszú hegyi út' },
};

const BOARD_LEN = BOARD_TILES.length;
const BOARD_SPACES = BOARD_TILES.map((t) => t.type);
const BOARD_NEXT = BOARD_TILES.map(() => []);
for (const [a, b] of BOARD_LINKS) BOARD_NEXT[a].push(b);

const STAR_HOME = 24;

function arrowBetween(a, b) {
  const dx = Math.sign(b.x - a.x);
  const dy = Math.sign(b.y - a.y);
  if (dx === 0 && dy < 0) return '↑';
  if (dx === 0 && dy > 0) return '↓';
  if (dx < 0 && dy === 0) return '←';
  if (dx > 0 && dy === 0) return '→';
  if (dx > 0 && dy < 0) return '↗';
  if (dx > 0 && dy > 0) return '↘';
  if (dx < 0 && dy < 0) return '↖';
  if (dx < 0 && dy > 0) return '↙';
  return '•';
}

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

const FORMAT_LABELS = {
  ffa: 'Mindenki mindenki ellen',
  team: 'Csapat vs csapat',
  solo: '1 mindenki ellen',
  tower: 'Túlélőjáték',
};

const AWARDS = {};
for (let n = 1; n <= 12; n++) {
  if (n === 1) AWARDS[n] = [6];
  else if (n === 2) AWARDS[n] = [6, 3];
  else if (n === 3) AWARDS[n] = [6, 3, 2];
  else AWARDS[n] = Array.from({ length: n }, (_, i) => (i < 6 ? 6 - i : 0));
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

class Room {
  constructor({ code, hostToken, io, rounds, starGoal }) {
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
    this.starGoal = STAR_GOAL_OPTIONS.includes(Number(starGoal)) ? Number(starGoal) : DEFAULT_STAR_GOAL;
    this.endMode = 'rounds';
    this.endReason = null;
    this.minigameTeams = null;
    this.round = 0;
    this.spaces = [...BOARD_SPACES];
    this.starIndex = STAR_HOME;
    this.logs = [];
    this.logSeq = 0;
    this.currentPlayerId = null;
    this.lastMove = null;
    this.lastDuel = null;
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
    this.pendingMove = null;
    this.promptSeq = 0;
    this.modifier = null;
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
      starGoal: this.starGoal,
      endMode: this.endMode,
      endReason: this.endReason,
      round: this.round,
      serverNow: Date.now(),
      spaces: this.spaces,
      board: { tiles: BOARD_TILES, links: BOARD_LINKS },
      itemDefs: ITEMS,
      modifier: this.modifier ? { ...this.modifier } : null,
      starIndex: this.starIndex,
      starCost: this.starBaseCost(),
      maxPlayers: MAX_PLAYERS,
      players: this.players.map((p) => ({
        id: p.id,
        name: p.name,
        colorIndex: p.colorIndex,
        coins: p.coins,
        stars: p.stars,
        pos: p.pos,
        items: [...(p.items || [])],
        bonusSteps: p.bonusSteps || 0,
        skipTurn: !!p.skipTurn,
        connected: p.connected,
      })),
      currentPlayerId: this.currentPlayerId,
      logs: this.logs,
      prompt: this.publicPrompt(),
      lastMove: this.lastMove,
      lastDuel: this.lastDuel,
      minigame: this.publicMinigame,
      results: this.results,
      winnerId: this.winnerId,
      hostConnected: this.hostConnected,
    };
  }

  publicPrompt() {
    const pr = this.prompt;
    if (!pr) return null;
    if (pr.type !== 'duel') return { ...pr };
    const out = {
      type: 'duel',
      playerId: pr.playerId,
      opponentId: pr.opponentId,
      round: pr.round,
      maxRounds: pr.maxRounds,
      wins: { ...pr.wins },
      phase: pr.phase,
      deadline: pr.deadline,
      hasPicked: { ...pr.hasPicked },
      stake: pr.stake,
      token: pr.token,
    };
    if (pr.phase === 'reveal' && pr.reveal) out.reveal = { ...pr.reveal, choices: { ...pr.reveal.choices } };
    return out;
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
      return { ok: false, error: 'A szoba megtelt (legfeljebb 12 játékos).' };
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
    if (Number.isInteger(wants) && wants >= 0 && wants < MAX_PLAYERS) {
      if (usedColors.has(wants)) {
        return {
          ok: false,
          error: 'Ez a szín már foglalt, válassz másikat!',
          code: 'COLOR_TAKEN',
          takenColors: [...usedColors],
        };
      }
      ci = wants;
    } else {
      ci = [...Array(MAX_PLAYERS).keys()].find((i) => !usedColors.has(i));
    }
    const player = {
      id: crypto.randomBytes(5).toString('hex'),
      name: nm,
      colorIndex: ci,
      coins: START_COINS,
      stars: 0,
      pos: 0,
      items: [],
      bonusSteps: 0,
      skipTurn: false,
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
      const pr = this.prompt;
      if (pr && pr.type === 'star' && pr.playerId === playerId) {
        this.later(() => this.handleStarChoice(playerId, false), 700);
      } else if (pr && pr.type === 'shop' && pr.playerId === playerId) {
        this.later(() => this.handleShopSkip(playerId), 700);
      } else if (pr && pr.type === 'trap' && pr.playerId === playerId) {
        this.later(() => this.handleTrapChoice(playerId, false), 700);
      } else if (pr && pr.type === 'modifier' && pr.playerId === playerId) {
        const first = pr.cards && pr.cards[0];
        if (first) this.later(() => this.handleModifierPick(playerId, first.id), 700);
      } else if (pr && pr.type === 'branch' && pr.playerId === playerId) {
        const opt = pr.options && pr.options[0];
        if (opt) this.handleBranchChoice(playerId, opt.tile);
      } else if (pr && pr.type === 'duel' && (pr.playerId === playerId || pr.opponentId === playerId)) {
        const otherId = pr.playerId === playerId ? pr.opponentId : pr.playerId;
        if (pr.phase === 'choosing') {
          pr.wins[otherId] = Math.max(2, pr.wins[otherId] || 0);
          this.finishDuel();
        } else {
          pr.forfeitId = playerId;
        }
      } else if (this.step === 'awaitRoll' && this.currentPlayerId === playerId) {
        p.bonusSteps = 0;
        this.logPush(`${p.name} kiesett, a köre kimarad.`);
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
    this.endMode = 'rounds';
    this.broadcast();
  }

  setStarGoal(starGoal) {
    if (this.phase !== 'lobby') return;
    const s = Number(starGoal);
    if (!STAR_GOAL_OPTIONS.includes(s)) return;
    this.starGoal = s;
    this.endMode = 'stars';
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
      p.items = [];
      p.bonusSteps = 0;
      p.skipTurn = false;
    }
    this.round = 0;
    this.starIndex = STAR_HOME;
    this.modifier = null;
    this.logs = [];
    this.results = null;
    this.winnerId = null;
    this.endReason = null;
    this.minigameTeams = null;
    this.prompt = null;
    this.pendingMove = null;
    this.lastMove = null;
    this.lastDuel = null;
    this.publicMinigame = null;
    this.mgBag = null;
    this.lastMgType = null;
    this.startNextRound();
  }

  startNextRound() {
    this.clearTimers();
    if (this.endMode === 'stars' && this.starGoalReached()) {
      this.gameOver('stars');
      return;
    }
    this.round += 1;
    if (this.endMode === 'rounds' && this.round > this.roundsTotal) {
      this.gameOver('rounds');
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
    this.pendingMove = null;
    this.lastMove = null;
    this.publicMinigame = null;
    this.results = null;
    this.logs = [];
    this.logPush(`${this.round}. kör (${this.roundsTotal}-ből)`);
    this.nextTurn();
  }

  nextTurn() {
    if (this.phase !== 'board') return;
    this.lastDuel = null;
    if (this.endMode === 'stars' && this.starGoalReached()) {
      this.gameOver('stars');
      return;
    }
    for (;;) {
      this.turnIndex += 1;
      if (this.turnIndex >= this.turnOrder.length) {
        this.startMinigamePhase();
        return;
      }
      const p = this.getPlayer(this.turnOrder[this.turnIndex]);
      if (p && p.connected) {
        if (p.skipTurn) {
          p.skipTurn = false;
          p.bonusSteps = 0;
          this.currentPlayerId = p.id;
          this.step = 'resolve';
          this.prompt = null;
          this.pendingMove = null;
          this.lastMove = null;
          this.logPush(`${p.name} a csapdában ragadt, kimarad a köre.`);
          this.broadcast();
          this.later(() => this.nextTurn(), 2200);
          return;
        }
        this.currentPlayerId = p.id;
        this.step = 'awaitRoll';
        this.prompt = null;
        this.pendingMove = null;
        this.lastMove = null;
        p.bonusSteps = 0;
        this.broadcast();
        return;
      }
      if (p && !p.connected) p.skipTurn = false;
    }
  }

  walkSegments(startPos, remaining) {
    const path = [startPos];
    let cur = startPos;
    let rem = remaining;
    while (rem > 0) {
      const nxt = BOARD_NEXT[cur];
      if (!nxt || !nxt.length) break;
      if (nxt.length > 1) {
        return { path, junction: cur, options: nxt, remaining: rem };
      }
      cur = nxt[0];
      path.push(cur);
      rem -= 1;
    }
    return { path, junction: null, options: [], remaining: 0 };
  }

  roll(playerId, clientValue) {
    if (this.phase !== 'board' || this.step !== 'awaitRoll' || this.currentPlayerId !== playerId) return;
    const p = this.getPlayer(playerId);
    if (!p || !p.connected) return;
    const cv = Number(clientValue);
    const dice = Number.isInteger(cv) && cv >= 1 && cv <= 10 ? cv : 1 + Math.floor(Math.random() * 10);
    const bonus = p.bonusSteps || 0;
    p.bonusSteps = 0;
    this.lastMove = null;
    this.prompt = null;
    this.pendingMove = {
      playerId,
      dice,
      bonus,
      from: p.pos,
      pos: p.pos,
      remaining: dice + bonus,
      path: [p.pos],
    };
    this.continueMove();
  }

  handleStarArrival(pm, p, stepsThisLeg) {
    p.pos = pm.pos;
    const wasContinuation = !!pm.continued;
    const stepsMoved = pm.path.length - 1;
    this.lastMove = {
      seq: ++this.moveSeq,
      playerId: pm.playerId,
      dice: pm.dice,
      bonus: pm.bonus,
      steps: stepsMoved,
      from: pm.from,
      to: p.pos,
      path: pm.path.slice(),
      continuation: wasContinuation,
    };
    pm.continued = true;
    const cost = this.starCostFor(p);
    const hasCoupon = (p.items || []).includes('discount');
    if (p.connected && p.coins >= cost) {
      const token = ++this.promptSeq;
      this.step = 'moving';
      this.prompt = null;
      this.broadcast();
      const delay = (wasContinuation ? 350 : DICE_ANIM_MS + 150) + (stepsThisLeg || 0) * MOVE_STEP_MS + 300;
      this.later(() => {
        if (this.phase !== 'board' || this.pendingMove !== pm || this.step !== 'moving') return;
        this.step = 'starPrompt';
        this.prompt = {
          type: 'star',
          playerId: pm.playerId,
          cost,
          discount: hasCoupon,
          passed: pm.remaining > 0,
          token,
          endsAt: Date.now() + STAR_PROMPT_MS,
        };
        this.broadcast();
        this.later(() => this.handleStarChoice(pm.playerId, false), STAR_PROMPT_MS);
      }, delay);
      return;
    }
    if (p.connected) {
      if (pm.remaining > 0) {
        this.logPush(`${p.name} elhaladt a csillagmezőn, de kevés az érméje (${cost} érme kell).`);
      } else {
        this.logPush(`${p.name} a csillagmezőn áll, de kevés az érméje (${cost} érme kell).`);
      }
    }
    if (pm.remaining > 0) {
      this.continueMove();
    } else {
      this.pendingMove = null;
      this.afterResolve(3000);
    }
  }

  continueMove() {
    const pm = this.pendingMove;
    if (!pm) return;
    const p = this.getPlayer(pm.playerId);
    if (!p) {
      this.pendingMove = null;
      this.nextTurn();
      return;
    }
    const seg = this.walkSegments(pm.pos, pm.remaining);
    if (p.connected) {
      let starAt = -1;
      for (let i = 1; i < seg.path.length; i++) {
        if (seg.path[i] === this.starIndex) {
          starAt = i;
          break;
        }
      }
      if (starAt > 0) {
        for (let i = 1; i <= starAt; i++) pm.path.push(seg.path[i]);
        pm.pos = this.starIndex;
        pm.remaining -= starAt;
        this.handleStarArrival(pm, p, starAt);
        return;
      }
    }
    const beforePathLen = pm.path.length;
    for (let i = 1; i < seg.path.length; i++) pm.path.push(seg.path[i]);
    pm.pos = seg.path[seg.path.length - 1];
    pm.remaining = seg.remaining;
    if (seg.junction !== null) {
      if (!p.connected) {
        const first = seg.options[0];
        pm.pos = first;
        pm.path.push(first);
        pm.remaining -= 1;
        this.continueMove();
        return;
      }
      p.pos = pm.pos;
      const token = ++this.promptSeq;
      const labels = BRANCH_LABELS[seg.junction] || {};
      const options = seg.options.map((tile) => ({
        tile,
        label: labels[tile] || 'Tovább',
        arrow: arrowBetween(BOARD_TILES[seg.junction], BOARD_TILES[tile]),
      }));
      const wasContinuation = !!pm.continued;
      const stepsMoved = pm.path.length - 1;
      const stepsThisLeg = pm.path.length - beforePathLen;
      this.lastMove = {
        seq: ++this.moveSeq,
        playerId: pm.playerId,
        dice: pm.dice,
        bonus: pm.bonus,
        steps: stepsMoved,
        from: pm.from,
        to: p.pos,
        path: pm.path.slice(),
        continuation: wasContinuation,
      };
      pm.continued = true;
      this.step = 'moving';
      this.prompt = null;
      this.broadcast();
      const delay = (wasContinuation ? 350 : DICE_ANIM_MS + 150) + stepsThisLeg * MOVE_STEP_MS + 300;
      this.later(() => {
        if (this.phase !== 'board' || this.pendingMove !== pm || this.step !== 'moving') return;
        this.step = 'branch';
        this.prompt = {
          type: 'branch',
          playerId: pm.playerId,
          tile: seg.junction,
          options,
          dice: pm.dice,
          bonus: pm.bonus,
          endsAt: Date.now() + BRANCH_PROMPT_MS,
          token,
        };
        this.broadcast();
        this.later(() => {
          if (this.phase !== 'board' || this.step !== 'branch' || !this.prompt || this.prompt.type !== 'branch' || this.prompt.token !== token) return;
          this.handleBranchChoice(pm.playerId, options[0].tile);
        }, BRANCH_PROMPT_MS);
      }, delay);
      return;
    }
    p.pos = pm.pos;
    this.moveSeq += 1;
    const wasContinuation = !!pm.continued;
    const stepsMoved = pm.path.length - 1;
    const stepsThisLeg = pm.path.length - beforePathLen;
    this.lastMove = {
      seq: this.moveSeq,
      playerId: pm.playerId,
      dice: pm.dice,
      bonus: pm.bonus,
      steps: stepsMoved,
      from: pm.from,
      to: p.pos,
      path: pm.path.slice(),
      continuation: wasContinuation,
    };
    this.pendingMove = null;
    this.prompt = null;
    this.logPush(`${p.name} dobott ${pm.dice}-t${pm.bonus ? ` (+${pm.bonus} bónusz)` : ''}.`);
    this.step = 'moving';
    this.broadcast();
    this.later(
      () => this.resolveLanding(pm.playerId),
      (wasContinuation ? 350 : DICE_ANIM_MS + 150) + stepsThisLeg * MOVE_STEP_MS + 300
    );
  }

  handleBranchChoice(playerId, tileId) {
    if (this.phase !== 'board' || this.step !== 'branch' || !this.prompt || this.prompt.type !== 'branch') return;
    if (this.prompt.playerId !== playerId) return;
    const pm = this.pendingMove;
    if (!pm || pm.playerId !== playerId) return;
    const opt = this.prompt.options.find((o) => o.tile === Number(tileId));
    if (!opt) return;
    const p = this.getPlayer(playerId);
    this.prompt = null;
    pm.pos = opt.tile;
    pm.path.push(opt.tile);
    pm.remaining -= 1;
    if (p && pm.pos === this.starIndex) {
      this.handleStarArrival(pm, p, 1);
      return;
    }
    this.continueMove();
  }

  starBaseCost() {
    return this.modifier && this.modifier.id === 'star' ? 15 : STAR_COST;
  }

  starCostFor(p) {
    const base = this.starBaseCost();
    return (p.items || []).includes('discount') ? Math.min(10, base) : base;
  }

  shopPriceFor(item) {
    return this.modifier && this.modifier.id === 'market' ? Math.max(1, item.price - 3) : item.price;
  }

  removeItem(p, itemId) {
    if (!p.items) return false;
    const idx = p.items.indexOf(itemId);
    if (idx < 0) return false;
    p.items.splice(idx, 1);
    return true;
  }

  resolveLanding(playerId) {
    if (this.phase !== 'board') return;
    const p = this.getPlayer(playerId);
    if (!p) {
      this.nextTurn();
      return;
    }
    if (p.pos === this.starIndex) {
      const cost = this.starCostFor(p);
      const hasCoupon = (p.items || []).includes('discount');
      if (p.coins >= cost) {
        this.step = 'starPrompt';
        this.prompt = { type: 'star', playerId, cost, discount: hasCoupon, passed: false };
        this.broadcast();
        this.later(() => this.handleStarChoice(playerId, false), STAR_PROMPT_MS);
        return;
      }
      this.logPush(`${p.name} a csillagmezőn áll, de kevés az érméje (${cost} érme kell).`);
      this.afterResolve(3000);
      return;
    }
    const type = BOARD_TILES[p.pos].type;
    if (type === 'blue' || type === 'start') {
      const gain = this.modifier && this.modifier.id === 'gold' ? 5 : 3;
      p.coins += gain;
      this.logPush(`${p.name} +${gain} érmét kapott.`);
      this.afterResolve(2800);
    } else if (type === 'red') {
      const lossBase = this.modifier && this.modifier.id === 'calm' ? 1 : 2;
      p.coins = Math.max(0, p.coins - lossBase);
      this.logPush(`${p.name} -${lossBase} érmét veszített.`);
      this.afterResolve(2800);
    } else if (type === 'chance') {
      const card = CHANCE_CARDS[Math.floor(Math.random() * CHANCE_CARDS.length)];
      card.apply(this, p);
      this.logPush(`${p.name} szerencsekártyája: ${card.text}`);
      this.afterResolve(4200);
    } else if (type === 'lucky') {
      const bonusCoins = this.modifier && this.modifier.id === 'lucky' ? 6 : 4;
      p.coins += bonusCoins;
      if (!p.items) p.items = [];
      if (p.items.length < ITEM_MAX) {
        const itemId = ITEM_IDS[Math.floor(Math.random() * ITEM_IDS.length)];
        p.items.push(itemId);
        this.logPush(`${p.name} szerencsés mező: +${bonusCoins} érme és ${ITEMS[itemId].name}!`);
      } else {
        this.logPush(`${p.name} szerencsés mező: +${bonusCoins} érme (a tarsoly tele van).`);
      }
      this.afterResolve(3600);
    } else if (type === 'badluck') {
      const badBase = this.modifier && this.modifier.id === 'calm' ? 2 : 4;
      const loss = Math.min(badBase, p.coins);
      p.coins -= loss;
      if (loss > 0) this.logPush(`${p.name} balszerencse mező: -${loss} érme.`);
      else this.logPush(`${p.name} balszerencse mezőn állt, de nem volt mit veszítenie.`);
      this.afterResolve(3000);
    } else if (type === 'shop') {
      this.startShop(p);
    } else if (type === 'vs') {
      this.startDuel(p);
    } else if (type === 'trap') {
      this.startTrap(p);
    } else if (type === 'swap') {
      this.handleSwapTile(p);
    } else if (type === 'pipe') {
      this.handlePipeTile(p);
    } else if (type === 'modifier') {
      this.startModifier(p);
    } else {
      this.afterResolve(2000);
    }
  }

  startTrap(p) {
    const token = ++this.promptSeq;
    this.step = 'trapPrompt';
    this.prompt = {
      type: 'trap',
      playerId: p.id,
      cost: TRAP_COST,
      endsAt: Date.now() + TRAP_PROMPT_MS,
      token,
    };
    this.broadcast();
    this.later(() => {
      if (this.phase !== 'board' || this.step !== 'trapPrompt' || !this.prompt || this.prompt.type !== 'trap' || this.prompt.token !== token) return;
      const cur = this.getPlayer(p.id);
      const pay = !!(cur && cur.connected && cur.coins >= TRAP_COST);
      this.handleTrapChoice(p.id, pay);
    }, TRAP_PROMPT_MS);
  }

  handleTrapChoice(playerId, pay) {
    if (this.phase !== 'board' || this.step !== 'trapPrompt' || !this.prompt || this.prompt.type !== 'trap') return;
    if (this.prompt.playerId !== playerId) return;
    const p = this.getPlayer(playerId);
    if (!p) return;
    const cost = this.prompt.cost || TRAP_COST;
    this.prompt = null;
    if (pay && p.connected && p.coins >= cost) {
      p.coins -= cost;
      this.logPush(`${p.name} fizetett ${cost} érmét és kiszabadult a csapdából.`);
    } else {
      p.skipTurn = true;
      this.logPush(`${p.name} csapdába esett, kimarad a következő köre!`);
    }
    this.afterResolve(3000);
  }

  handleSwapTile(p) {
    const connected = this.players.filter((o) => o.id !== p.id && o.connected);
    const pool = connected.length ? connected : this.players.filter((o) => o.id !== p.id);
    if (!pool.length) {
      this.logPush(`${p.name} cseremezőre lépett, de nincs kivel helyet cserélnie.`);
      this.afterResolve(2600);
      return;
    }
    const o = pool[Math.floor(Math.random() * pool.length)];
    const tmp = p.pos;
    p.pos = o.pos;
    o.pos = tmp;
    this.logPush(`${p.name} cseremezőre lépett: helyet cserélt ${o.name}-nel!`);
    this.afterResolve(3600);
  }

  handlePipeTile(p) {
    const dest = PIPE_PAIRS[p.pos];
    if (dest === undefined || dest === p.pos) {
      this.afterResolve(2000);
      return;
    }
    p.pos = dest;
    this.logPush(`${p.name} beszállt a csőbe, és a másik kijáraton bukkant fel!`);
    this.afterResolve(3400);
  }

  startModifier(p) {
    const pool = MODIFIER_CARDS.filter((c) => !this.modifier || c.id !== this.modifier.id);
    const offers = shuffle(pool).slice(0, 3).map((c) => ({ ...c }));
    const token = ++this.promptSeq;
    this.step = 'modifierPrompt';
    this.prompt = {
      type: 'modifier',
      playerId: p.id,
      cards: offers,
      endsAt: Date.now() + MODIFIER_PROMPT_MS,
      token,
    };
    this.broadcast();
    this.later(() => {
      if (this.phase !== 'board' || this.step !== 'modifierPrompt' || !this.prompt || this.prompt.type !== 'modifier' || this.prompt.token !== token) return;
      if (offers[0]) this.handleModifierPick(p.id, offers[0].id);
    }, MODIFIER_PROMPT_MS);
  }

  handleModifierPick(playerId, cardId) {
    if (this.phase !== 'board' || this.step !== 'modifierPrompt' || !this.prompt || this.prompt.type !== 'modifier') return;
    if (this.prompt.playerId !== playerId) return;
    const p = this.getPlayer(playerId);
    if (!p) return;
    const card = (this.prompt.cards || []).find((c) => c.id === cardId);
    if (!card) return;
    this.prompt = null;
    this.modifier = { ...card, chosenBy: p.name };
    this.logPush(`${p.name} eseménykártyát húzott: ${card.name}, ${card.desc}`);
    this.afterResolve(4200);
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
    const cost = this.prompt.cost;
    const usedDiscount = !!this.prompt.discount;
    const pm = this.pendingMove && this.pendingMove.playerId === playerId ? this.pendingMove : null;
    this.prompt = null;
    if (buy && p.connected && p.coins >= cost) {
      p.coins -= cost;
      if (usedDiscount) this.removeItem(p, 'discount');
      p.stars += 1;
      this.logPush(`${p.name} megvette a csillagot! (+1 csillag)${usedDiscount ? ', csillagkuponnal' : ''}`);
      let options = BOARD_TILES
        .map((t, i) => (t.type === 'blue' && i !== this.starIndex && !this.players.some((pl) => pl.pos === i) ? i : -1))
        .filter((i) => i >= 0);
      if (!options.length) {
        options = BOARD_TILES.map((t, i) => (t.type === 'blue' && i !== this.starIndex ? i : -1)).filter((i) => i >= 0);
      }
      if (options.length) {
        this.starIndex = options[Math.floor(Math.random() * options.length)];
      }
    } else {
      this.logPush(`${p.name} nem vette meg a csillagot.`);
    }
    if (pm && pm.remaining > 0) {
      this.continueMove();
      return;
    }
    if (pm) this.pendingMove = null;
    this.afterResolve(3400);
  }

  startShop(p) {
    const token = ++this.promptSeq;
    this.step = 'shopPrompt';
    this.prompt = {
      type: 'shop',
      playerId: p.id,
      offers: ITEM_IDS.map((id) => ({ ...ITEMS[id], price: this.shopPriceFor(ITEMS[id]) })),
      endsAt: Date.now() + SHOP_PROMPT_MS,
      full: (p.items || []).length >= ITEM_MAX,
      token,
    };
    this.broadcast();
    this.later(() => {
      if (this.phase !== 'board' || this.step !== 'shopPrompt' || !this.prompt || this.prompt.type !== 'shop' || this.prompt.token !== token) return;
      this.handleShopSkip(p.id);
    }, SHOP_PROMPT_MS);
  }

  handleShopBuy(playerId, itemId) {
    if (this.phase !== 'board' || this.step !== 'shopPrompt' || !this.prompt || this.prompt.type !== 'shop') return;
    if (this.prompt.playerId !== playerId) return;
    const p = this.getPlayer(playerId);
    if (!p || !p.connected) return;
    const offer = this.prompt.offers.find((o) => o.id === itemId);
    if (!offer) return;
    if ((p.items || []).length >= ITEM_MAX) return;
    if (p.coins < offer.price) return;
    p.coins -= offer.price;
    p.items.push(offer.id);
    this.prompt = null;
    this.logPush(`${p.name} vásárolt a boltban: ${offer.name} (−${offer.price} érme).`);
    this.afterResolve(3000);
  }

  handleShopSkip(playerId) {
    if (this.phase !== 'board' || this.step !== 'shopPrompt' || !this.prompt || this.prompt.type !== 'shop') return;
    if (this.prompt.playerId !== playerId) return;
    const p = this.getPlayer(playerId);
    this.prompt = null;
    this.logPush(`${p ? p.name : '?'} továbbállt a boltból.`);
    this.afterResolve(1800);
  }

  startDuel(p) {
    const connectedOpponents = this.players.filter((o) => o.id !== p.id && o.connected);
    const pool = connectedOpponents.length ? connectedOpponents : this.players.filter((o) => o.id !== p.id);
    if (!pool.length) {
      this.logPush(`${p.name} párbajmezőre ért, de nincs ellenfél.`);
      this.afterResolve(2400);
      return;
    }
    const opp = pool[Math.floor(Math.random() * pool.length)];
    const token = ++this.promptSeq;
    const stake = this.modifier && this.modifier.id === 'duel' ? 10 : DUEL_STAKE;
    this.step = 'duel';
    this.prompt = {
      type: 'duel',
      playerId: p.id,
      opponentId: opp.id,
      round: 1,
      maxRounds: DUEL_MAX_ROUNDS,
      wins: { [p.id]: 0, [opp.id]: 0 },
      phase: 'choosing',
      deadline: Date.now() + DUEL_PICK_MS,
      hasPicked: { [p.id]: false, [opp.id]: false },
      picks: {},
      stake,
      token,
    };
    this.logPush(`Párbaj! ${p.name} kihívta ${opp.name}-t (Kő-Papír-Olló, ${stake} érme a tét).`);
    this.broadcast();
    this.scheduleDuelTimeout(token, 1);
  }

  scheduleDuelTimeout(token, roundNum) {
    this.later(() => {
      const pr = this.prompt;
      if (this.phase !== 'board' || this.step !== 'duel' || !pr || pr.type !== 'duel' || pr.token !== token || pr.round !== roundNum || pr.phase !== 'choosing') return;
      this.revealDuelRound();
    }, DUEL_PICK_MS);
  }

  handleDuelChoice(playerId, choice) {
    const pr = this.prompt;
    if (this.phase !== 'board' || this.step !== 'duel' || !pr || pr.type !== 'duel' || pr.phase !== 'choosing') return;
    if (playerId !== pr.playerId && playerId !== pr.opponentId) return;
    if (pr.picks[playerId]) return;
    const p = this.getPlayer(playerId);
    if (!p || !p.connected) return;
    if (!['rock', 'paper', 'scissors'].includes(choice)) return;
    pr.picks[playerId] = choice;
    pr.hasPicked[playerId] = true;
    if (pr.picks[pr.playerId] && pr.picks[pr.opponentId]) {
      this.revealDuelRound();
      return;
    }
    this.broadcast();
  }

  revealDuelRound() {
    const pr = this.prompt;
    if (this.phase !== 'board' || this.step !== 'duel' || !pr || pr.type !== 'duel' || pr.phase !== 'choosing') return;
    const a = pr.picks[pr.playerId] || null;
    const b = pr.picks[pr.opponentId] || null;
    let winner = 'tie';
    if (a || b) {
      if (!a) winner = 'opponent';
      else if (!b) winner = 'player';
      else if (a === b) winner = 'tie';
      else if (
        (a === 'rock' && b === 'scissors') ||
        (a === 'paper' && b === 'rock') ||
        (a === 'scissors' && b === 'paper')
      ) {
        winner = 'player';
      } else {
        winner = 'opponent';
      }
    }
    if (winner === 'player') pr.wins[pr.playerId] += 1;
    else if (winner === 'opponent') pr.wins[pr.opponentId] += 1;
    pr.reveal = {
      round: pr.round,
      choices: { [pr.playerId]: a, [pr.opponentId]: b },
      winner,
    };
    pr.phase = 'reveal';
    this.broadcast();
    const token = pr.token;
    const roundNum = pr.round;
    this.later(() => {
      const q = this.prompt;
      if (this.phase !== 'board' || this.step !== 'duel' || !q || q.type !== 'duel' || q.token !== token || q.round !== roundNum || q.phase !== 'reveal') return;
      if (q.forfeitId) {
        const otherId = q.playerId === q.forfeitId ? q.opponentId : q.playerId;
        q.wins[otherId] = Math.max(2, q.wins[otherId] || 0);
        this.finishDuel();
        return;
      }
      if (q.wins[q.playerId] >= 2 || q.wins[q.opponentId] >= 2 || q.round >= q.maxRounds) {
        this.finishDuel();
        return;
      }
      q.round += 1;
      q.phase = 'choosing';
      q.picks = {};
      q.hasPicked = { [q.playerId]: false, [q.opponentId]: false };
      q.deadline = Date.now() + DUEL_PICK_MS;
      delete q.reveal;
      this.broadcast();
      this.scheduleDuelTimeout(token, q.round);
    }, DUEL_REVEAL_MS);
  }

  finishDuel() {
    const pr = this.prompt;
    if (!pr || pr.type !== 'duel') return;
    const p = this.getPlayer(pr.playerId);
    const o = this.getPlayer(pr.opponentId);
    this.prompt = null;
    if (!p || !o) {
      this.lastDuel = null;
      this.afterResolve(2200);
      return;
    }
    const pw = pr.wins[p.id] || 0;
    const ow = pr.wins[o.id] || 0;
    let w = null;
    let l = null;
    if (pw > ow) {
      w = p;
      l = o;
    } else if (ow > pw) {
      w = o;
      l = p;
    }
    let take = 0;
    if (w && l) {
      take = Math.min(pr.stake, Math.max(0, l.coins));
      l.coins -= take;
      w.coins += take;
      const sw = pr.wins[w.id] || 0;
      const sl = pr.wins[l.id] || 0;
      this.logPush(`Párbaj: ${w.name} nyert ${sw}:${sl}-ra ${l.name} ellen${take > 0 ? ` és elvett ${take} érmét` : ''}!`);
    } else {
      this.logPush('Párbaj: döntetlen, nincs éremcsere.');
    }
    this.lastDuel = {
      playerId: p.id,
      opponentId: o.id,
      winnerId: w ? w.id : null,
      loserId: l ? l.id : null,
      wins: { [p.id]: pw, [o.id]: ow },
      stake: pr.stake,
      take,
      at: Date.now(),
    };
    this.afterResolve(3200);
  }

  handleUseItem(playerId, itemId) {
    if (this.phase !== 'board' || this.step !== 'awaitRoll' || this.currentPlayerId !== playerId) return;
    const p = this.getPlayer(playerId);
    if (!p || !p.connected) return;
    const def = ITEMS[itemId];
    if (!def || !def.usable) return;
    if (!p.items || !p.items.includes(itemId)) return;
    if (itemId === 'boost') {
      this.removeItem(p, 'boost');
      p.bonusSteps = (p.bonusSteps || 0) + 2;
      this.logPush(`${p.name} használta: ${def.name} (+2 lépés a dobáshoz).`);
      this.broadcast();
    } else if (itemId === 'glove') {
      const others = this.players.filter((o) => o.id !== p.id && o.coins > 0);
      if (!others.length) {
        this.logPush(`${p.name} használná a ${def.name}-t, de senkinél nincs érme.`);
        this.broadcast();
        return;
      }
      const maxCoins = Math.max(...others.map((o) => o.coins));
      const rich = others.filter((o) => o.coins === maxCoins);
      const target = rich[Math.floor(Math.random() * rich.length)];
      const take = Math.min(3, target.coins);
      target.coins -= take;
      p.coins += take;
      this.removeItem(p, 'glove');
      this.logPush(`${p.name} használta: ${def.name}, ${take} érmét lopott ${target.name}-től.`);
      this.broadcast();
    }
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
    this.pendingMove = null;
    this.phase = 'minigame';
    this.step = 'intro';
    const type = this.pickMinigame();
    const meta = MINIGAMES[type];
    const format = meta.format || 'ffa';
    const teamSetup = format === 'team' ? buildTeams(this.players) : null;
    this.minigameTeams = teamSetup;
    this.publicMinigame = {
      type,
      name: meta.name,
      desc: meta.desc,
      format,
      formatLabel: FORMAT_LABELS[format] || FORMAT_LABELS.ffa,
      ...(teamSetup
        ? {
            teams: teamSetup.teams,
            teamIds: teamSetup.teamIds,
            teamNames: teamSetup.teamNames,
            teamColors: teamSetup.teamColors,
          }
        : {}),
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

  finishMinigame(type, scores, details, outcome) {
    if (this.phase !== 'minigame') return;
    this.clearTimers();
    this.mgHandler = null;
    this.publicMinigame = null;
    this.minigameTeams = null;
    const meta = MINIGAMES[type];
    const format = meta.format || 'ffa';
    const formatLabel = FORMAT_LABELS[format] || FORMAT_LABELS.ffa;
    const rows = [];
    let outcomeText = '';
    let teamResults = null;

    if (format === 'tower') {
      const loser = outcome && outcome.loserId ? this.getPlayer(outcome.loserId) : null;
      const ordered = [...this.players].sort((a, b) => {
        const la = loser && a.id === loser.id ? 1 : 0;
        const lb = loser && b.id === loser.id ? 1 : 0;
        return la - lb || a.joinIndex - b.joinIndex;
      });
      ordered.forEach((p) => {
        const won = !loser || p.id !== loser.id;
        const coinsAwarded = won ? 3 : 0;
        p.coins += coinsAwarded;
        rows.push({
          playerId: p.id,
          place: won ? 1 : 2,
          placeLabel: won ? 'Győztes' : 'Vesztes',
          resultLabel: won ? 'Győzelem' : 'Vereség',
          won,
          teamLabel: null,
          teamColor: null,
          score: scores[p.id] || 0,
          detail: details[p.id] || '',
          coinsAwarded,
        });
      });
      outcomeText = loser
        ? `${loser.name} ledöntötte a tornyot! Mindenki más +3 érme.`
        : 'A torony állt! Mindenki +3 érme.';
      teamResults = null;
    } else if (format === 'team' && outcome && outcome.teams) {
      const teams = outcome.teams;
      const teamNames = outcome.teamNames || ['Piros csapat', 'Kék csapat'];
      const teamColors = outcome.teamColors || ['#b06a63', '#4f78a8'];
      const winnerTeam = outcome.winnerTeam === 0 || outcome.winnerTeam === 1 ? outcome.winnerTeam : null;
      const teamScores = outcome.teamScores || [0, 0];
      const tied = winnerTeam === null;
      const ordered = [...this.players].sort((a, b) => {
        const ta = teams[a.id] === 0 ? 0 : 1;
        const tb = teams[b.id] === 0 ? 0 : 1;
        if (!tied) {
          const wa = ta === winnerTeam ? 0 : 1;
          const wb = tb === winnerTeam ? 0 : 1;
          if (wa !== wb) return wa - wb;
        }
        if (ta !== tb) return ta - tb;
        return a.joinIndex - b.joinIndex;
      });
      ordered.forEach((p) => {
        const team = teams[p.id] === 0 ? 0 : 1;
        const won = !tied && team === winnerTeam;
        const coinsAwarded = tied ? 5 : won ? 10 : 0;
        p.coins += coinsAwarded;
        rows.push({
          playerId: p.id,
          place: tied ? 1 : won ? 1 : 2,
          placeLabel: tied ? 'Döntetlen' : won ? 'Győztes' : 'Vesztes',
          resultLabel: tied ? 'Döntetlen' : won ? 'Győzelem' : 'Vereség',
          won,
          team,
          teamLabel: teamNames[team],
          teamColor: teamColors[team],
          score: scores[p.id] || 0,
          detail: details[p.id] || '',
          coinsAwarded,
        });
      });
      outcomeText = tied
        ? 'Döntetlen! Mindkét csapat +5 érme.'
        : `A ${teamNames[winnerTeam]} nyert! Minden tag +10 érme.`;
      teamResults = [0, 1].map((team) => ({
        team,
        name: teamNames[team],
        color: teamColors[team],
        score: teamScores[team] || 0,
        winner: tied ? null : winnerTeam === team,
        coinsAwarded: tied ? 5 : winnerTeam === team ? 10 : 0,
        memberIds: this.players.filter((p) => (teams[p.id] === 0 ? 0 : 1) === team).map((p) => p.id),
      }));
    } else if (format === 'solo' && outcome && outcome.soloId) {
      const soloId = outcome.soloId;
      const soloP = this.getPlayer(soloId);
      const hunters = (outcome.hunters || this.players.filter((p) => p.id !== soloId).map((p) => p.id)).filter((id) =>
        this.getPlayer(id)
      );
      const soloWon = !!outcome.soloWon;
      const soloRole = outcome.soloRole || 'Magányos';
      const hunterRole = outcome.hunterRole || 'Vadászok';
      const soloColor = outcome.soloColor || '#b07d95';
      const hunterColor = outcome.hunterColor || '#5f8a7a';
      const hunterCoins = hunters.length <= 1 ? 10 : 5;
      const ordered = [];
      if (soloWon) {
        if (soloP) ordered.push(soloP);
        for (const id of hunters) ordered.push(this.getPlayer(id));
      } else {
        for (const id of hunters) ordered.push(this.getPlayer(id));
        if (soloP) ordered.push(soloP);
      }
      const soloCoins = soloWon ? 10 : 0;
      const perHunter = soloWon ? 0 : hunterCoins;
      ordered.forEach((p) => {
        const isSolo = p.id === soloId;
        const won = isSolo ? soloWon : !soloWon;
        const coinsAwarded = isSolo ? soloCoins : perHunter;
        p.coins += coinsAwarded;
        rows.push({
          playerId: p.id,
          place: won ? 1 : 2,
          placeLabel: won ? 'Győztes' : 'Vesztes',
          resultLabel: won ? 'Győzelem' : 'Vereség',
          won,
          teamLabel: isSolo ? soloRole : hunterRole,
          teamColor: isSolo ? soloColor : hunterColor,
          score: scores[p.id] || 0,
          detail: details[p.id] || '',
          coinsAwarded,
        });
      });
      const singleHunter = !soloWon && hunters.length === 1 ? this.getPlayer(hunters[0]) : null;
      if (soloWon) outcomeText = `${soloP ? soloP.name : soloRole} (${soloRole}) győzött! +10 érme.`;
      else if (singleHunter) outcomeText = `${singleHunter.name} győzött! +10 érme.`;
      else outcomeText = `A ${hunterRole} győztek! Mindenki +${hunterCoins} érme.`;
      teamResults = [
        {
          team: 'solo',
          name: soloRole,
          color: soloColor,
          score: outcome.soloScore ?? 0,
          winner: soloWon,
          coinsAwarded: soloCoins,
          memberIds: [soloId],
        },
        {
          team: 'hunters',
          name: hunterRole,
          color: hunterColor,
          score: outcome.hunterScore ?? 0,
          winner: !soloWon,
          coinsAwarded: perHunter,
          memberIds: hunters,
        },
      ];
    } else {
      const sorted = [...this.players].sort(
        (a, b) => (scores[b.id] || 0) - (scores[a.id] || 0) || a.joinIndex - b.joinIndex
      );
      const awards = AWARDS[sorted.length] || [6, 0];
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
          placeLabel: `${place}.`,
          resultLabel: place === 1 ? 'Győzelem' : 'Vereség',
          won: place === 1,
          teamLabel: null,
          teamColor: null,
          score: s,
          detail: details[p.id] || '',
          coinsAwarded,
        });
      });
    }

    this.phase = 'results';
    this.step = 'results';
    this.results = {
      type,
      name: meta.name,
      format,
      formatLabel,
      outcomeText,
      teamResults,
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

  starGoalReached() {
    return !!this.starGoal && this.players.some((p) => (p.stars || 0) >= this.starGoal);
  }

  rankPlayers() {
    return [...this.players].sort(
      (a, b) => b.stars - a.stars || b.coins - a.coins || a.joinIndex - b.joinIndex
    );
  }

  gameOver(reason) {
    this.clearTimers();
    this.phase = 'gameover';
    this.step = 'gameover';
    this.endReason = reason || null;
    this.minigameTeams = null;
    this.currentPlayerId = null;
    this.results = null;
    this.publicMinigame = null;
    this.prompt = null;
    this.pendingMove = null;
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
      p.items = [];
      p.bonusSteps = 0;
      p.skipTurn = false;
    }
    this.phase = 'lobby';
    this.step = null;
    this.round = 0;
    this.results = null;
    this.winnerId = null;
    this.endReason = null;
    this.minigameTeams = null;
    this.publicMinigame = null;
    this.prompt = null;
    this.pendingMove = null;
    this.lastMove = null;
    this.lastDuel = null;
    this.currentPlayerId = null;
    this.starIndex = STAR_HOME;
    this.modifier = null;
    this.logs = [];
    this.broadcast();
  }

  relayDiceState(playerId, data) {
    if (this.phase !== 'board') return;
    const p = this.getPlayer(playerId);
    if (!p || !p.connected) return;
    const current = this.currentPlayerId || (this.lastMove && this.lastMove.playerId);
    if (playerId !== current) return;
    if (this.step !== 'awaitRoll' && this.step !== 'moving') return;
    const q = Array.isArray(data && data.q) ? data.q.slice(0, 4).map(Number) : null;
    if (!q || q.length !== 4 || !q.every(Number.isFinite)) return;
    const now = Date.now();
    this.diceRelayAt = this.diceRelayAt || {};
    if (now - (this.diceRelayAt[playerId] || 0) < 22) return;
    this.diceRelayAt[playerId] = now;
    const packet = {
      playerId,
      phase: String((data && data.phase) || 'shake'),
      q,
      serverNow: now,
    };
    if (Number.isInteger(data && data.value)) packet.value = data.value;
    this.emit('dice:state', packet);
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
  BOARD_TILES,
  BOARD_LINKS,
  BOARD_NEXT,
  ITEMS,
  MODIFIER_CARDS,
  PIPE_PAIRS,
  STAR_COST,
  START_COINS,
};
