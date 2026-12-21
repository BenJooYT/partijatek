'use strict';

const crypto = require('crypto');
const { MINIGAMES, MINIGAME_START } = require('./minigames');

const MAX_PLAYERS = 8;
const STAR_COST = 20;
const START_COINS = 10;
const ITEM_MAX = 3;
const DUEL_STAKE = 5;
const DUEL_PICK_MS = 6000;
const DUEL_REVEAL_MS = 2400;
const DUEL_MAX_ROUNDS = 5;
const BRANCH_PROMPT_MS = 9000;
const SHOP_PROMPT_MS = 15000;
const TRAP_COST = 5;
const TRAP_PROMPT_MS = 9000;
const MODIFIER_PROMPT_MS = 12000;

const PIPE_PAIRS = { 4: 18, 18: 4, 45: 48, 48: 45 };

const MODIFIER_CARDS = [
  { id: 'gold', name: 'Aranyóra', short: 'Kék mezők +5', desc: 'A kék mezők mostantól +5 érmét adnak.', color: '#d9b26f', icon: '☀' },
  { id: 'market', name: 'Vásári láz', short: 'Bolt −3 érme', desc: 'A boltban minden tárgy 3 érmével olcsóbb (min. 1).', color: '#6b98ad', icon: '⌂' },
  { id: 'duel', name: 'Párbajláz', short: 'Párbaj tét 10', desc: 'A párbajok tétje 10 érme lesz.', color: '#b0768d', icon: '⚔' },
  { id: 'lucky', name: 'Szerencsevadászat', short: '☘ +2 érme', desc: 'A szerencsés mezők 2 extra érmét adnak.', color: '#6f9f86', icon: '☘' },
  { id: 'star', name: 'Csillagünnep', short: 'Csillag 15 érme', desc: 'A csillag 15 érmébe kerül (kuponnal 10).', color: '#cbab72', icon: '★' },
  { id: 'calm', name: 'Csendes zóna', short: 'Piros −1 · ☠ −2', desc: 'A piros mezők csak −1, a balszerencse csak −2 érmét vesz el.', color: '#8f82a8', icon: '☮' },
];
const ROUND_OPTIONS = [5, 8, 10, 15];
const INTRO_MS = 6400;
const RESULTS_MS = 14000;
const STAR_PROMPT_MS = 12000;
const DICE_ANIM_MS = 2400;
const MOVE_STEP_MS = 140;

const ITEMS = {
  boost: { id: 'boost', name: 'Szélfúvó', short: 'Szél', desc: '+2 lépés a következő dobásnál', price: 5, usable: true },
  glove: { id: 'glove', name: 'Tolvajkesztyű', short: 'Kesztyű', desc: 'Ellopsz 3 érmét a leggazdagabb ellenféltől', price: 7, usable: true },
  discount: { id: 'discount', name: 'Csillagkupon', short: 'Kupon', desc: 'A következő csillag csak 10 érme', price: 10, usable: false },
};
const ITEM_IDS = Object.keys(ITEMS);

const BOARD_TILES = [
  { x: 3.2, y: 13.6, type: 'start' },
  { x: 4.9, y: 14.1, type: 'blue' },
  { x: 6.7, y: 14.2, type: 'blue' },
  { x: 8.4, y: 13.8, type: 'red' },
  { x: 10.0, y: 13.0, type: 'pipe' },
  { x: 11.6, y: 12.6, type: 'blue' },
  { x: 13.3, y: 12.9, type: 'shop' },
  { x: 15.0, y: 13.5, type: 'swap' },
  { x: 16.8, y: 13.5, type: 'blue' },
  { x: 18.3, y: 12.8, type: 'red' },
  { x: 19.8, y: 11.8, type: 'blue' },
  { x: 21.2, y: 11.0, type: 'blue' },
  { x: 22.2, y: 9.8, type: 'vs' },
  { x: 22.8, y: 8.4, type: 'red' },
  { x: 22.9, y: 6.9, type: 'blue' },
  { x: 22.4, y: 5.5, type: 'modifier' },
  { x: 21.5, y: 4.3, type: 'blue' },
  { x: 20.3, y: 3.3, type: 'lucky' },
  { x: 18.8, y: 2.8, type: 'pipe' },
  { x: 17.2, y: 3.0, type: 'swap' },
  { x: 15.8, y: 2.4, type: 'badluck' },
  { x: 14.3, y: 2.0, type: 'vs' },
  { x: 12.8, y: 2.4, type: 'blue' },
  { x: 11.5, y: 3.2, type: 'red' },
  { x: 10.4, y: 4.2, type: 'blue' },
  { x: 9.1, y: 4.8, type: 'chance' },
  { x: 7.7, y: 4.3, type: 'blue' },
  { x: 6.3, y: 4.0, type: 'chance' },
  { x: 4.9, y: 4.5, type: 'trap' },
  { x: 3.7, y: 5.5, type: 'blue' },
  { x: 2.8, y: 6.8, type: 'modifier' },
  { x: 2.9, y: 8.2, type: 'blue' },
  { x: 2.3, y: 9.6, type: 'blue' },
  { x: 1.8, y: 11.0, type: 'red' },
  { x: 2.4, y: 12.0, type: 'blue' },
  { x: 2.4, y: 12.9, type: 'chance' },
  { x: 12.6, y: 4.0, type: 'blue' },
  { x: 11.8, y: 5.4, type: 'chance' },
  { x: 10.4, y: 6.2, type: 'lucky' },
  { x: 8.7, y: 6.1, type: 'badluck' },
  { x: 7.6, y: 5.4, type: 'red' },
  { x: 3.9, y: 9.8, type: 'trap' },
  { x: 5.3, y: 10.3, type: 'modifier' },
  { x: 6.2, y: 11.3, type: 'lucky' },
  { x: 5.1, y: 12.3, type: 'blue' },
  { x: 3.8, y: 12.4, type: 'pipe' },
  { x: 17.6, y: 12.2, type: 'shop' },
  { x: 18.4, y: 10.9, type: 'vs' },
  { x: 19.6, y: 10.4, type: 'pipe' },
];

const BOARD_LINKS = [
  [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8],
  [8, 9], [8, 46], [9, 10], [46, 47], [47, 48], [48, 10],
  [10, 11], [11, 12], [12, 13], [13, 14], [14, 15], [15, 16], [16, 17], [17, 18],
  [18, 19], [19, 20], [20, 21], [21, 22],
  [22, 23], [22, 36], [23, 24], [24, 25], [25, 26], [36, 37], [37, 38], [38, 39], [39, 40], [40, 26],
  [26, 27], [27, 28], [28, 29], [29, 30], [30, 31], [31, 32],
  [32, 33], [32, 41], [33, 34], [41, 42], [42, 43], [43, 44], [44, 45], [45, 34],
  [34, 35], [35, 0],
];

const BRANCH_LABELS = {
  8: { 9: 'Rövid út', 46: 'Hosszabb út' },
  22: { 23: 'Rövid út', 36: 'Hosszabb út' },
  32: { 33: 'Rövid út', 41: 'Hosszabb út' },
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
    this.prompt = null;
    this.pendingMove = null;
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
          this.logPush(`${p.name} a csapdában ragadt – kimarad a köre.`);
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

  roll(playerId) {
    if (this.phase !== 'board' || this.step !== 'awaitRoll' || this.currentPlayerId !== playerId) return;
    const p = this.getPlayer(playerId);
    if (!p || !p.connected) return;
    const dice = 1 + Math.floor(Math.random() * 10);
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
      const token = ++this.promptSeq;
      const labels = BRANCH_LABELS[seg.junction] || {};
      const options = seg.options.map((tile) => ({
        tile,
        label: labels[tile] || 'Tovább',
        arrow: arrowBetween(BOARD_TILES[seg.junction], BOARD_TILES[tile]),
      }));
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
      return;
    }
    p.pos = pm.pos;
    this.moveSeq += 1;
    const stepsMoved = pm.path.length - 1;
    this.lastMove = {
      seq: this.moveSeq,
      playerId: pm.playerId,
      dice: pm.dice,
      bonus: pm.bonus,
      steps: stepsMoved,
      from: pm.from,
      to: p.pos,
      path: pm.path.slice(),
    };
    this.pendingMove = null;
    this.prompt = null;
    this.logPush(`${p.name} dobott ${pm.dice}-t${pm.bonus ? ` (+${pm.bonus} bónusz)` : ''}.`);
    this.step = 'moving';
    this.broadcast();
    this.later(
      () => this.resolveLanding(pm.playerId),
      DICE_ANIM_MS + 150 + stepsMoved * MOVE_STEP_MS + 300
    );
  }

  handleBranchChoice(playerId, tileId) {
    if (this.phase !== 'board' || this.step !== 'branch' || !this.prompt || this.prompt.type !== 'branch') return;
    if (this.prompt.playerId !== playerId) return;
    const pm = this.pendingMove;
    if (!pm || pm.playerId !== playerId) return;
    const opt = this.prompt.options.find((o) => o.tile === Number(tileId));
    if (!opt) return;
    this.prompt = null;
    pm.pos = opt.tile;
    pm.path.push(opt.tile);
    pm.remaining -= 1;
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
        this.prompt = { type: 'star', playerId, cost, discount: hasCoupon };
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
      this.logPush(`${p.name} csapdába esett – kimarad a következő köre!`);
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
    this.logPush(`${p.name} eseménykártyát húzott: ${card.name} – ${card.desc}`);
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
    this.prompt = null;
    if (buy && p.connected && p.coins >= cost) {
      p.coins -= cost;
      if (usedDiscount) this.removeItem(p, 'discount');
      p.stars += 1;
      this.logPush(`${p.name} megvette a csillagot! (+1 csillag)${usedDiscount ? ' – csillagkuponnal' : ''}`);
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
    if (w && l) {
      const take = Math.min(pr.stake, Math.max(0, l.coins));
      l.coins -= take;
      w.coins += take;
      const sw = pr.wins[w.id] || 0;
      const sl = pr.wins[l.id] || 0;
      this.logPush(`Párbaj: ${w.name} nyert ${sw}:${sl}-ra ${l.name} ellen${take > 0 ? ` és elvett ${take} érmét` : ''}!`);
    } else {
      this.logPush('Párbaj: döntetlen, nincs éremcsere.');
    }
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
      this.logPush(`${p.name} használta: ${def.name} – ${take} érmét lopott ${target.name}-től.`);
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
    this.publicMinigame = null;
    this.prompt = null;
    this.pendingMove = null;
    this.lastMove = null;
    this.currentPlayerId = null;
    this.starIndex = STAR_HOME;
    this.modifier = null;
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
  BOARD_TILES,
  BOARD_LINKS,
  BOARD_NEXT,
  ITEMS,
  MODIFIER_CARDS,
  PIPE_PAIRS,
  STAR_COST,
  START_COINS,
};
