(() => {
  'use strict';

  const COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#a855f7', '#f97316', '#ec4899', '#14b8a6', '#84cc16', '#06b6d4', '#a16207', '#cbd5e1'];
  const ROUND_OPTIONS = [5, 8, 10, 15];
  const BOARD_LEN = 32;

  const $ = (id) => document.getElementById(id);
  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function offsetTransform(dx, dy) {
    return `translate(calc(-50% + ${dx.toFixed(1)}px), calc(-100% + 18px + ${dy.toFixed(1)}px))`;
  }

  const PAGE_VERSION = (document.querySelector('meta[name="pm-version"]') || {}).content || '';
  const socket = io();
  let versionReloading = false;
  socket.on('server:version', (data) => {
    if (versionReloading || !data || !data.version || !PAGE_VERSION) return;
    if (data.version === PAGE_VERSION) return;
    versionReloading = true;
    try {
      const u = new URL(location.href);
      u.searchParams.set('v', data.version);
      location.replace(u.toString());
    } catch (_) {
      location.reload();
    }
  });
  let state = null;
  let clockOffset = 0;
  let serverPlayUrl = '';
  let serverTrustUrl = null;
  let lastLobbyCount = -1;
  let lastLogSoundId = 0;

  function sfx(name, ...args) {
    try {
      if (window.Sfx && typeof window.Sfx[name] === 'function') window.Sfx[name](...args);
    } catch (_) {
      // ignore
    }
  }

  const fxState = { canvas: null, ctx: null, parts: [], w: 0, h: 0, dpr: 1, last: 0, active: false };

  function ensureFx() {
    if (fxState.canvas) return;
    const c = $('fx-canvas');
    if (!c) return;
    fxState.canvas = c;
    fxState.ctx = c.getContext('2d');
    resizeFx();
  }

  function resizeFx() {
    ensureFx();
    if (!fxState.canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    fxState.dpr = dpr;
    fxState.w = window.innerWidth;
    fxState.h = window.innerHeight;
    fxState.canvas.width = Math.max(1, Math.round(fxState.w * dpr));
    fxState.canvas.height = Math.max(1, Math.round(fxState.h * dpr));
  }
  window.addEventListener('resize', resizeFx);
  document.addEventListener(
    'pointerdown',
    (e) => {
      const b = e.target && e.target.closest ? e.target.closest('button') : null;
      if (b && !b.disabled) sfx('uiTap');
    },
    { capture: true, passive: true }
  );

  function worldFxPos(wx, wy) {
    const vp = $('board-viewport');
    if (!vp || !camState.ready) return null;
    const vw = vp.clientWidth;
    const vh = vp.clientHeight;
    if (!vw || !vh) return null;
    const vr = vp.getBoundingClientRect();
    let cx;
    let cy;
    if (camState.mode === 'full') {
      const rect = fullBoardRect(vw, vh);
      cx = rect.x + rect.w / 2;
      cy = rect.y + rect.h / 2;
    } else {
      cx = vw / 2;
      cy = vh * 0.55;
    }
    return {
      x: vr.left + cx + (wx - camState.x) * camState.zoom,
      y: vr.top + cy + (wy - camState.y) * camState.zoom,
    };
  }

  function spawnFx(x, y, o) {
    o = o || {};
    const spread = o.spread == null ? Math.PI * 2 : o.spread;
    const base = o.angle == null ? 0 : o.angle;
    const ang = base + (Math.random() - 0.5) * spread;
    const sp = (o.speed == null ? 130 : o.speed) * (0.35 + Math.random() * 0.9);
    const life = (o.life || 0.8) * (0.65 + Math.random() * 0.5);
    fxState.parts.push({
      x: o.world ? 0 : x,
      y: o.world ? 0 : y,
      world: !!o.world,
      wx: o.wx || 0,
      wy: o.wy || 0,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp - (o.up || 0),
      g: o.gravity == null ? 240 : o.gravity,
      drag: o.drag == null ? 1.1 : o.drag,
      life,
      max: life,
      size: (o.size || 6) * (0.6 + Math.random() * 0.8),
      color: Array.isArray(o.colors) ? o.colors[Math.floor(Math.random() * o.colors.length)] : o.color || '#ffd75e',
      shape: o.shape || 'spark',
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * (o.spin == null ? 8 : o.spin),
      alpha: o.alpha == null ? 1 : o.alpha,
      fade: o.fade || 0.45,
      glow: o.glow || 0,
    });
  }

  function spawnBurst(o) {
    o = o || {};
    const count = o.count == null ? 16 : o.count;
    for (let i = 0; i < count; i++) spawnFx(o.world ? 0 : o.x, o.world ? 0 : o.y, o);
  }

  function fxAtElement(el, o) {
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    spawnBurst({ ...(o || {}), x: r.left + r.width / 2, y: r.top + r.height / 2 });
  }

  function fxAtTile(tileIdx, o) {
    if (tileIdx === null || tileIdx === undefined) return;
    const vp = $('board-viewport');
    const c = tileCenters[tileIdx];
    if (!vp || !vp.clientWidth || !c) return;
    spawnBurst({ ...(o || {}), world: true, wx: c.x, wy: c.y, x: 0, y: 0 });
  }

  function fxAtPlayer(o, pid) {
    if (!state) return;
    let id = pid;
    if (!id) {
      if (state.prompt && state.prompt.playerId) id = state.prompt.playerId;
      else if (state.lastMove && state.lastMove.playerId) id = state.lastMove.playerId;
      else id = state.currentPlayerId;
    }
    const p = state.players.find((x) => x.id === id);
    if (!p) return;
    const tile = localPos[p.id] !== undefined ? localPos[p.id] : p.pos;
    fxAtTile(tile, o);
  }

  function fxRing(x, y, color, size, life) {
    spawnFx(x, y, { shape: 'ring', color: color || '#ffd75e', size: size || 40, speed: 0, gravity: 0, drag: 0, life: life || 0.65, fade: 0.35, glow: 1 });
  }

  function fxConfetti() {
    ensureFx();
    const w = fxState.w || window.innerWidth;
    const palette = ['#ffd75e', '#ff6b81', '#60a5fa', '#34d399', '#c084fc', '#fb923c', '#ffffff'];
    for (let i = 0; i < 90; i++) {
      fxState.parts.push({
        x: Math.random() * w,
        y: -20 - Math.random() * 120,
        vx: (Math.random() - 0.5) * 140,
        vy: 140 + Math.random() * 240,
        g: 180,
        drag: 0.5,
        life: 2.6 + Math.random() * 0.8,
        max: 3.4,
        size: 5 + Math.random() * 6,
        color: palette[Math.floor(Math.random() * palette.length)],
        shape: 'confetti',
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 12,
        alpha: 0.95,
        fade: 1.1,
        glow: 0,
      });
    }
  }

  function fxFireworks() {
    const w = fxState.w || window.innerWidth;
    const h = fxState.h || window.innerHeight;
    const palette = ['#ffd75e', '#ff6b81', '#60a5fa', '#34d399', '#c084fc', '#fb923c'];
    for (let k = 0; k < 5; k++) {
      setTimeout(() => {
        const x = w * (0.14 + Math.random() * 0.72);
        const y = h * (0.12 + Math.random() * 0.45);
        const col = palette[k % palette.length];
        spawnBurst({ x, y, count: 34, colors: [col, '#fff7d6', '#ffffff'], shape: 'spark', speed: 320, gravity: 170, size: 7, life: 1.15, glow: 1, drag: 1.5 });
        spawnBurst({ x, y, count: 10, colors: [col, '#fff7d6'], shape: 'star', speed: 180, gravity: 130, size: 11, life: 1.2, spin: 4 });
        fxRing(x, y, col, 60, 0.8);
        sfx('firework');
      }, k * 260);
    }
  }

  function drawFxStar(ctx, r) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 ? r * 0.45 : r;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const x = Math.cos(a) * rad;
      const y = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }

  function updateFx(now) {
    ensureFx();
    const ctx = fxState.ctx;
    if (!ctx) return;
    const dt = fxState.last ? Math.min(0.05, Math.max(0.001, (now - fxState.last) / 1000)) : 0.016;
    fxState.last = now;
    if (!fxState.parts.length) {
      if (fxState.active) {
        ctx.setTransform(fxState.dpr, 0, 0, fxState.dpr, 0, 0);
        ctx.clearRect(0, 0, fxState.w, fxState.h);
        fxState.active = false;
      }
      return;
    }
    fxState.active = true;
    ctx.setTransform(fxState.dpr, 0, 0, fxState.dpr, 0, 0);
    ctx.clearRect(0, 0, fxState.w, fxState.h);
    const parts = fxState.parts;
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt;
      if (p.life <= 0) {
        parts.splice(i, 1);
        continue;
      }
      const step = 1 - Math.exp(-p.drag * dt);
      p.vx -= p.vx * step;
      p.vy -= p.vy * step;
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      const t = p.life / p.max;
      const alpha = Math.max(0, Math.min(1, t / p.fade)) * p.alpha;
      let drawX = p.x;
      let drawY = p.y;
      if (p.world) {
        const pos = worldFxPos(p.wx, p.wy);
        if (pos) {
          drawX += pos.x;
          drawY += pos.y;
        } else {
          continue;
        }
      }
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(drawX, drawY);
      ctx.rotate(p.rot);
      if (p.shape === 'ring') {
        const grow = 1 + (1 - t) * 2.6;
        ctx.globalAlpha = alpha * 0.75;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.5, p.size * 0.09);
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * grow, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.shape === 'confetti') {
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size, -p.size * 0.45, p.size * 2, p.size * 0.9);
      } else if (p.shape === 'coin') {
        ctx.fillStyle = p.color;
        ctx.shadowColor = '#ffb62e';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath();
        ctx.arc(-p.size * 0.28, -p.size * 0.28, p.size * 0.3, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'star') {
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 14;
        drawFxStar(ctx, p.size);
      } else if (p.shape === 'smoke') {
        const grow = 1 + (1 - t) * 1.6;
        ctx.globalAlpha = alpha * 0.35;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * grow, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'dust') {
        const grow = 1 + (1 - t) * 0.9;
        ctx.globalAlpha = alpha * 0.55;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * grow, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'dot') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10 + p.size;
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function fxLogBurst(text) {
    const s = String(text || '');
    if (!s) return;
    if (/megvette a csillagot/.test(s)) {
      fxAtPlayer({ count: 42, colors: ['#ffd75e', '#fff3b0', '#ffb62e', '#ffffff'], shape: 'star', speed: 280, gravity: 190, size: 12, life: 1.25, glow: 1, spin: 5 });
      fxAtPlayer({ count: 26, colors: ['#ffd75e', '#ffe08a'], shape: 'coin', speed: 220, gravity: 320, size: 8, life: 1.1 });
      if (state) fxAtTile(state.starIndex, { count: 20, colors: ['#fff3b0', '#ffd75e'], shape: 'spark', speed: 190, gravity: 80, size: 6, life: 0.9, glow: 1 });
      return;
    }
    if (/elhaladt a csillagmezőn|a csillagmezőn áll/.test(s)) {
      if (state) fxAtTile(state.starIndex, { count: 16, colors: ['#ffd75e', '#a78bfa'], shape: 'spark', speed: 120, gravity: 50, size: 5, life: 0.85, glow: 1 });
      return;
    }
    if (/nem vette meg a csillagot/.test(s)) {
      fxAtPlayer({ count: 12, colors: ['#94a3b8', '#cbd5e1'], shape: 'dust', speed: 95, gravity: 80, size: 5, life: 0.7 });
      return;
    }
    if (/\+\d+ érmét kapott|vásárolt a boltban|kiszabadult a csapdából/.test(s)) {
      fxAtPlayer({ count: 16, colors: ['#ffd75e', '#fff0a8', '#ffb62e'], shape: 'coin', speed: 180, gravity: 300, size: 7, life: 0.95 });
      return;
    }
    if (/-\d+ érmét veszített|balszerencse|kevés az érméje/.test(s)) {
      fxAtPlayer({ count: 14, colors: ['#ff6b6b', '#f87171', '#7f1d1d'], shape: 'spark', speed: 150, gravity: 220, size: 5, life: 0.8 });
      return;
    }
    if (/szerencsekártyája|szerencsés mező|eseménykártyát/.test(s)) {
      fxAtPlayer({ count: 24, colors: ['#c084fc', '#35e0ff', '#ffd75e', '#ffffff'], shape: 'spark', speed: 170, gravity: 90, size: 5.5, life: 1.0, glow: 1 });
      return;
    }
    if (/csapdába esett|csapdában ragadt/.test(s)) {
      fxAtPlayer({ count: 14, colors: ['#6b7280', '#9ca3af'], shape: 'smoke', speed: 80, gravity: -40, size: 11, life: 1.0 });
      return;
    }
    if (/cseremezőre lépett/.test(s)) {
      fxAtPlayer({ count: 18, colors: ['#60a5fa', '#f472b6', '#ffffff'], shape: 'spark', speed: 170, gravity: 80, size: 5.5, life: 0.9, glow: 1 });
      return;
    }
    if (/beszállt a csőbe/.test(s)) {
      fxAtPlayer({ count: 20, colors: ['#2dd4bf', '#67e8f9', '#ffffff'], shape: 'dot', speed: 150, gravity: 20, size: 5, life: 0.9 });
      return;
    }
    if (/Párbaj:/.test(s)) {
      fxAtPlayer({ count: 16, colors: ['#fb7185', '#facc15'], shape: 'spark', speed: 150, gravity: 60, size: 5, life: 0.8, glow: 1 });
    }
  }

  function boardLogSound(text) {
    const s = String(text || '');
    if (!s) return;
    if (/^\d+\. kör/.test(s)) return;
    if (/dobott/.test(s)) return;
    if (/megvette a csillagot/.test(s)) {
      sfx('star');
      return;
    }
    if (/nem vette meg a csillagot/.test(s)) {
      sfx('click');
      return;
    }
    if (/szerencsekártyája/.test(s)) {
      sfx('chance');
      return;
    }
    if (/szerencsés mező/.test(s)) {
      sfx('chance');
      return;
    }
    if (/balszerencse/.test(s)) {
      sfx('coinLoss');
      return;
    }
    if (/vásárolt a boltban/.test(s)) {
      sfx('coinBurst');
      return;
    }
    if (/kiszabadult a csapdából/.test(s)) {
      sfx('coinBurst');
      return;
    }
    if (/csapdába esett|csapdában ragadt/.test(s)) {
      sfx('trapSnap');
      return;
    }
    if (/cseremezőre lépett/.test(s)) {
      sfx('swap');
      return;
    }
    if (/beszállt a csőbe/.test(s)) {
      sfx('pipe');
      return;
    }
    if (/eseménykártyát/.test(s)) {
      sfx('chance');
      return;
    }
    if (/elhaladt a csillagmezőn|a csillagmezőn áll/.test(s)) {
      sfx('beep');
      return;
    }
    if (/továbbállt a boltból/.test(s)) {
      sfx('click');
      return;
    }
    if (/Párbaj:/.test(s)) {
      sfx('click');
      return;
    }
    if (/használta:/.test(s)) {
      sfx(/(lopott|Tolvajkesztyű)/.test(s) ? 'coinLoss' : 'click');
      return;
    }
    if (/\+\d+ érmét kapott/.test(s)) {
      sfx('coinBurst');
      return;
    }
    if (/-\d+ érmét veszített/.test(s)) {
      sfx('landBad');
      return;
    }
    if (/kevés az érméje/.test(s)) {
      sfx('landBad');
      return;
    }
    if (/kiesett/.test(s)) {
      sfx('click');
      return;
    }
    sfx('click');
  }

  let mutedUi = false;
  try {
    mutedUi = localStorage.getItem('pm_muted') === '1';
  } catch (_) {
    // ignore
  }
  const muteBtn = $('mute-btn');
  const updateMuteBtn = () => {
    if (muteBtn) muteBtn.textContent = mutedUi ? 'Hang: ki' : 'Hang: be';
  };
  if (muteBtn) {
    updateMuteBtn();
    muteBtn.addEventListener('click', () => {
      if (window.Sfx && typeof window.Sfx.toggleMute === 'function') {
        mutedUi = window.Sfx.toggleMute();
      } else {
        mutedUi = !mutedUi;
      }
      updateMuteBtn();
    });
  }

  function serverNow() {
    return Date.now() + clockOffset;
  }

  let clockBest = null;

  function syncClock(v) {
    if (typeof v !== 'number' || !Number.isFinite(v)) return;
    const sample = v - Date.now();
    if (clockBest === null || sample > clockBest) clockBest = sample;
    const diff = clockBest - clockOffset;
    if (Math.abs(diff) > 400) clockOffset = clockBest;
    else if (Math.abs(diff) > 0.2) clockOffset += diff * 0.25;
    else clockOffset = clockBest;
  }

  function triPos(elapsed, period) {
    const ph = (((elapsed % period) + period) % period) / period;
    return ph < 0.5 ? ph * 2 : 2 - ph * 2;
  }

  function setHTML(el, html) {
    if (el.dataset.html !== html) {
      el.innerHTML = html;
      el.dataset.html = html;
    }
  }

  const screens = {
    lobby: $('screen-lobby'),
    board: $('screen-board'),
    minigame: $('screen-minigame'),
    results: $('screen-results'),
    gameover: $('screen-gameover'),
  };

  function showScreen(name) {
    for (const key of Object.keys(screens)) {
      screens[key].classList.toggle('hidden', key !== name);
    }
  }

  /* ---------- socket lifecycle ---------- */

  function showConn() {
    $('conn-overlay').classList.remove('hidden');
  }

  function hideConn() {
    $('conn-overlay').classList.add('hidden');
  }

  function createRoom() {
    socket.emit('host:create', {}, (res) => {
      if (!res || !res.ok) return;
      if (res.playUrl) serverPlayUrl = res.playUrl;
      if ('trustUrl' in res) serverTrustUrl = res.trustUrl || '';
      sessionStorage.setItem('pm_host_code', res.code);
      sessionStorage.setItem('pm_host_token', res.hostToken);
      if (state && state.phase === 'lobby') renderLobby(state);
    });
  }

  function getJoinUrl() {
    return serverPlayUrl || `${location.origin}/play`;
  }

  function getTrustUrl() {
    if (serverTrustUrl !== null) return serverTrustUrl;
    try {
      const u = new URL(getJoinUrl());
      if (u.protocol !== 'https:') return '';
      u.protocol = 'http:';
      u.port = String(Number(u.port || 443) + 1);
      u.pathname = '/trust';
      u.search = '';
      return u.toString();
    } catch (_) {
      return '';
    }
  }

  socket.on('connect', () => {
    hideConn();
    const code = sessionStorage.getItem('pm_host_code');
    const token = sessionStorage.getItem('pm_host_token');
    if (code && token) {
      socket.emit('host:resume', { code, hostToken: token }, (res) => {
        if (!res || !res.ok) {
          sessionStorage.removeItem('pm_host_code');
          sessionStorage.removeItem('pm_host_token');
          createRoom();
          return;
        }
        if (res.playUrl) serverPlayUrl = res.playUrl;
        if ('trustUrl' in res) serverTrustUrl = res.trustUrl || '';
        if (state && state.phase === 'lobby') renderLobby(state);
      });
    } else {
      createRoom();
    }
  });

  socket.on('disconnect', showConn);
  socket.on('connect_error', showConn);

  /* ---------- lobby controls ---------- */

  $('rounds-buttons').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-rounds]');
    if (!btn || !state || state.phase !== 'lobby') return;
    socket.emit('host:setRounds', { rounds: Number(btn.dataset.rounds) });
  });

  $('start-btn').addEventListener('click', () => {
    if (!state || state.phase !== 'lobby') return;
    socket.emit('host:start');
    if (navigator.wakeLock && navigator.wakeLock.request) {
      navigator.wakeLock.request('screen').catch(() => {});
    }
  });

  $('again-btn').addEventListener('click', () => {
    socket.emit('host:again');
  });

  /* ---------- board local state ---------- */

  let localPos = {};
  const moveTrack = new Map();
  let lastMoveSeq = -1;
  let boardGen = 0;
  let tileEls = new Map();
  const tokenEls = new Map();
  let boardBuilt = false;
  let tileCenters = [];
  let worldW = 0;
  let worldH = 0;
  let pathCurves = [];
  let camTile = -1;
  let camWalkPid = null;
  const CAM_VIEW_SCALE = 1.25;
  const camState = { x: 0, y: 0, zoom: 0.8, tx: 0, ty: 0, tz: 0.8, mode: 'tile', speed: 7, ready: false, last: 0 };
  let boardRevealActive = false;
  let boardRevealTimer = null;
  let moveAnimId = 0;
  let lastBoardPromptSig = '';
  let lastModifierId = null;
  let lastTurnFxPid = null;
  const SPACING = 128;

  const DICE_ANIM_MS = 2400;
  const MOVE_STEP_MS = 140;
  const DICE_STREAM_DELAY_MS = 100;
  let diceAnimSeq = -1;
  let diceAnimDone = false;
  let hostDie = null;
  let hostDieMode = 'none';
  let hostDiceRoll = null;
  let hostDiceStatic = null;
  let hostMapDie = null;
  let hostMapDieState = null;
  let diceStream = { playerId: null, snaps: [], lastRecv: 0, phase: '' };

  function hostMountDie() {
    const el = $('center-dice');
    if (!el) return null;
    let canvas = el.querySelector('canvas.host-d10-canvas');
    if (!canvas) {
      el.innerHTML = `<div class="d10-scene host-d10-scene"><canvas class="d10-canvas host-d10-canvas"></canvas></div>`;
      el.dataset.html = '';
      canvas = el.querySelector('canvas.host-d10-canvas');
    }
    if (!hostDie || hostDie.canvas !== canvas) {
      hostDie = {
        canvas,
        renderer: window.D10 ? window.D10.create(canvas) : null,
      };
    }
    return hostDie;
  }

  function ensureMapDie() {
    if (!window.D10) return null;
    const wrap = $('map-die');
    const canvas = wrap && wrap.querySelector('.map-die-canvas');
    if (!wrap || !canvas) return null;
    if (!hostMapDie || hostMapDie.canvas !== canvas) {
      hostMapDie = { wrap, canvas, renderer: window.D10.create(canvas) };
    }
    return hostMapDie;
  }

  function hideMapDie() {
    hostMapDieState = null;
    if (hostMapDie) hostMapDie.wrap.classList.add('hidden');
    const vp = $('board-viewport');
    if (vp) vp.classList.remove('map-dice-on');
  }

  function setupMapDie(lm, roll) {
    const md = ensureMapDie();
    const vp = $('board-viewport');
    if (!md || !vp) return;
    const vw = vp.clientWidth;
    const vh = vp.clientHeight;
    if (!vw || !vh) return;
    const size = md.wrap.offsetWidth || 120;
    const r = size / 2;
    let sx = vw / 2;
    let sy = vh * 0.58;
    const tok = tokenEls.get(lm.playerId);
    if (tok) {
      const tr = tok.getBoundingClientRect();
      const vr = vp.getBoundingClientRect();
      if (tr.width || tr.height) {
        sx = tr.left + tr.width / 2 - vr.left;
        sy = tr.top + tr.height / 2 - vr.top;
      }
    }
    sx = Math.max(r + 8, Math.min(vw - r - 8, sx));
    sy = Math.max(r + 8, Math.min(vh - r - 8, sy));
    const a = Math.random() * Math.PI * 2;
    const speed = 380 + Math.random() * 180;
    hostMapDieState = {
      x: sx,
      y: sy,
      z: 38,
      vx: Math.cos(a) * speed,
      vy: -Math.abs(Math.sin(a)) * speed - 260,
      vz: 350,
      r,
      vw,
      vh,
      lastT: performance.now(),
      rollSoundAt: 0,
      away: false,
      awayAt: roll.duration - 620,
      awayVX: (sx < vw / 2 ? -1 : 1) * (560 + Math.random() * 180),
      awayVY: -(520 + Math.random() * 160),
    };
    md.wrap.classList.remove('hidden');
    md.wrap.style.opacity = '1';
    vp.classList.add('map-dice-on');
    md.wrap.style.transform = `translate3d(${(sx - r).toFixed(1)}px, ${(sy - r).toFixed(1)}px, 0) scale(1)`;
  }

  function updateMapDie(now, roll, q) {
    const md = hostMapDie;
    const st = hostMapDieState;
    if (!md || !st) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - st.lastT) / 1000));
    st.lastT = now;
    const elapsed = now - roll.startAt;
    if (!st.away && elapsed >= st.awayAt) st.away = true;
    if (st.away) {
      st.x += st.awayVX * dt;
      st.y += st.awayVY * dt;
      st.awayVY += 820 * dt;
      st.z = 0;
    } else {
      st.vy += 900 * dt;
      st.x += st.vx * dt;
      st.y += st.vy * dt;
      if (st.x < st.r) { st.x = st.r; st.vx = Math.abs(st.vx) * 0.72; }
      if (st.x > st.vw - st.r) { st.x = st.vw - st.r; st.vx = -Math.abs(st.vx) * 0.72; }
      if (st.y < st.r) { st.y = st.r; st.vy = Math.abs(st.vy) * 0.72; }
      if (st.y > st.vh - st.r) { st.y = st.vh - st.r; st.vy = -Math.abs(st.vy) * 0.72; }
      st.vz -= 1700 * dt;
      st.z += st.vz * dt;
      if (st.z <= 0) {
        const impact = Math.abs(st.vz);
        st.z = 0;
        if (impact > 130) {
          st.vz = impact * 0.52;
          sfx('diceBounce', Math.min(1, 0.62 + impact / 1350));
        } else {
          st.vz = 0;
        }
      }
    }
    if (st.z <= 0.5 && now >= (st.rollSoundAt || 0)) {
      st.rollSoundAt = now + 78 + Math.random() * 44;
      const fade = st.away ? Math.max(0.3, 1 - Math.max(0, (elapsed - st.awayAt) / 620)) : 1;
      sfx('diceRollTick', fade);
    }
    const awayU = st.away ? Math.min(1, (elapsed - st.awayAt) / 620) : 0;
    const scale = (1 - awayU * 0.35) * (1 + st.z / 900);
    md.wrap.style.opacity = (1 - Math.max(0, (awayU - 0.55) / 0.45)).toFixed(3);
    md.wrap.style.transform = `translate3d(${(st.x - st.r).toFixed(1)}px, ${(st.y - st.r - st.z).toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
    if (q) md.renderer.draw(q);
  }

  function clearHostDie() {
    hostDie = null;
    hostDieMode = 'none';
    hostDiceRoll = null;
    hostDiceStatic = null;
    diceStream = { playerId: null, snaps: [], lastRecv: 0, phase: '' };
    hideMapDie();
    const el = $('center-dice');
    if (el) {
      el.innerHTML = '';
      el.dataset.html = '';
    }
  }

  function resetHostDice() {
    diceAnimSeq = -1;
    diceAnimDone = false;
    clearHostDie();
  }

  function startDiceAnimation(lm, moverName) {
    diceAnimSeq = lm.seq;
    diceAnimDone = false;
    const value = Math.max(1, Math.min(10, Number(lm.dice) || 1));
    const fromQ =
      hostDie && hostDie.renderer && hostDie.renderer.lastQ
        ? hostDie.renderer.lastQ
        : window.D10
          ? window.D10.randomQuat()
          : [1, 0, 0, 0];
    hostDiceRoll = {
      seq: lm.seq,
      playerId: lm.playerId,
      value,
      moverName: moverName || '',
      bonus: lm.bonus || 0,
      startAt: performance.now(),
      duration: DICE_ANIM_MS,
      fallback: window.D10 ? window.D10.makeRoll(fromQ, value, DICE_ANIM_MS) : null,
    };
    hostDieMode = 'roll';
    hostDiceStatic = null;
    hostMountDie();
    setupMapDie(lm, hostDiceRoll);
    if (diceStream.playerId !== lm.playerId) {
      diceStream = { playerId: lm.playerId, snaps: [], lastRecv: 0, phase: '' };
    }
  }

  function finishHostDiceRoll() {
    if (!hostDiceRoll) return;
    const r = hostDiceRoll;
    hostDiceRoll = null;
    diceAnimDone = true;
    hostDieMode = 'static';
    hostDiceStatic = { value: r.value };
    hideMapDie();
    hostMountDie();
    if (hostDie && hostDie.renderer && window.D10) {
      hostDie.renderer.draw(window.D10.targetQuat(r.value), { value: r.value });
    }
    fxAtElement($('center-dice'), { count: 14, colors: ['#dfe6ff', '#9fb0e8', '#ffffff'], shape: 'dust', speed: 130, gravity: 90, size: 5, life: 0.55 });
  }

  function updateHostDice(now) {
    if (!window.D10) return;
    if (hostDieMode === 'roll' && hostDiceRoll) {
      const elapsed = now - hostDiceRoll.startAt;
      if (elapsed >= hostDiceRoll.duration) {
        finishHostDiceRoll();
        return;
      }
      let q = null;
      if (diceStream.playerId === hostDiceRoll.playerId && diceStream.snaps.length && now - diceStream.lastRecv < 700) {
        q = window.D10.interpolate(diceStream.snaps, now - DICE_STREAM_DELAY_MS);
      }
      if (!q && hostDiceRoll.fallback) q = hostDiceRoll.fallback.qAt(elapsed);
      if (hostMapDieState) {
        updateMapDie(now, hostDiceRoll, q);
      } else {
        if (!hostDie || !hostDie.renderer) hostMountDie();
        if (!hostDie || !hostDie.renderer) return;
        if (q) hostDie.renderer.draw(q);
      }
      return;
    }
    if (hostDieMode === 'live') {
      if (!hostDie || !hostDie.renderer) hostMountDie();
      if (!hostDie || !hostDie.renderer) return;
      if (diceStream.snaps.length && now - diceStream.lastRecv < 700) {
        const q = window.D10.interpolate(diceStream.snaps, now - DICE_STREAM_DELAY_MS);
        if (q) hostDie.renderer.draw(q);
      } else {
        clearHostDie();
      }
      return;
    }
    if (hostDieMode === 'static' && hostDiceStatic) {
      if (!hostDie || !hostDie.renderer) hostMountDie();
      if (hostDie && hostDie.renderer) hostDie.renderer.draw(window.D10.targetQuat(hostDiceStatic.value), { value: hostDiceStatic.value });
    }
  }

  function renderHostDiceForState(st, lm, diceRolling) {
    if (diceRolling) return;
    if (lm) {
      hostDieMode = 'static';
      hostDiceStatic = { value: lm.dice };
      hostMountDie();
      if (hostDie && hostDie.renderer && window.D10) {
        hostDie.renderer.draw(window.D10.targetQuat(lm.dice), { value: lm.dice });
      }
      return;
    }
    if (hostDieMode === 'live' && diceStream.snaps.length && performance.now() - diceStream.lastRecv < 700) return;
    if (hostDieMode !== 'none') clearHostDie();
  }

  function tileClassFor(type) {
    if (
      ['blue', 'red', 'chance', 'start', 'lucky', 'badluck', 'shop', 'vs', 'trap', 'swap', 'pipe', 'modifier'].includes(type)
    ) {
      return `tile-${type}`;
    }
    return 'tile-blue';
  }

  function tileLabelFor(type) {
    if (type === 'blue') return '+3';
    if (type === 'red') return '−2';
    if (type === 'chance') return '?';
    if (type === 'start') return 'RAJT';
    if (type === 'lucky') return '☘';
    if (type === 'badluck') return '☠';
    if (type === 'shop') return 'BOLT';
    if (type === 'vs') return 'VS';
    if (type === 'trap') return '⚠';
    if (type === 'swap') return '⇄';
    if (type === 'pipe') return 'CSŐ';
    if (type === 'modifier') return 'KÁRTYA';
    return '?';
  }

  function buildLegend() {
    const el = $('board-legend');
    if (!el || el.childElementCount) return;
    const items = [
      ['#537ca9', 'Kék +3'],
      ['#a86b64', 'Piros −2'],
      ['#b0923f', 'Kártya'],
      ['#6fa882', '☘ +4'],
      ['#9a86b3', '☠ −4'],
      ['#6496ad', 'Bolt'],
      ['#b0747d', 'Párbaj'],
      ['#c68f5e', 'Csapda'],
      ['#b07d95', 'Csere'],
      ['#6da39b', 'Cső'],
      ['#a892bb', 'Esemény'],
    ];
    el.innerHTML = items
      .map(([c, t]) => `<span class="legend-chip"><span class="legend-dot" style="background:${c}"></span>${t}</span>`)
      .join('');
  }

  function buildBoard(board, starIndex) {
    if (!board || !Array.isArray(board.tiles) || !board.tiles.length) return;
    if (!window.PMScene) return;
    const layout = window.PMScene.buildLayout(board, {
      spacing: SPACING,
      pad: Math.round(SPACING * 4.0),
      starHome: starIndex,
    });
    const scene = window.PMScene.scene(layout, { starHome: starIndex });
    worldW = layout.width;
    worldH = layout.height;
    tileCenters = layout.centers.map((c, i) => ({ x: c.x, y: c.y, type: board.tiles[i].type }));
    const world = $('board-world');
    world.style.width = `${worldW}px`;
    world.style.height = `${worldH}px`;
    const svg = $('board-paths');
    svg.setAttribute('width', String(worldW));
    svg.setAttribute('height', String(worldH));
    svg.setAttribute('viewBox', `0 0 ${worldW} ${worldH}`);
    svg.innerHTML = scene.bg;
    const fx = $('board-fx');
    if (fx) {
      fx.setAttribute('width', String(worldW));
      fx.setAttribute('height', String(worldH));
      fx.setAttribute('viewBox', `0 0 ${worldW} ${worldH}`);
      fx.innerHTML = scene.fx;
    }
    pathCurves = layout.chains
      .map((ch, i) => ({
        nodes: ch.nodes,
        branch: ch.branch,
        el: svg.querySelector(`.pm-chain[data-chain="${i}"]`),
      }))
      .filter((c) => c.el);
    const wrap = $('board-tiles');
    wrap.innerHTML = '';
    tileEls.clear();
    board.tiles.forEach((t, i) => {
      const c = tileCenters[i];
      const el = document.createElement('div');
      el.className = `tile ${tileClassFor(t.type)}`;
      el.textContent = tileLabelFor(t.type);
      el.style.left = `${c.x}px`;
      el.style.top = `${c.y}px`;
      wrap.appendChild(el);
      tileEls.set(i, el);
    });
    boardBuilt = true;
    buildLegend();
  }

  function resetBoardLocal() {
    boardGen += 1;
    localPos = {};
    moveTrack.clear();
    lastMoveSeq = -1;
    resetHostDice();
    camTile = -1;
    camWalkPid = null;
    camState.ready = false;
    clearBoardReveal();
    lastBoardPromptSig = '';
    lastModifierId = null;
    lastTurnFxPid = null;
    const badge = $('modifier-badge');
    if (badge) {
      badge.classList.add('hidden');
      badge.innerHTML = '';
    }
    tokenEls.forEach((el) => el.remove());
    tokenEls.clear();
    tileEls.clear();
    pathCurves = [];
    boardBuilt = false;
    tileCenters = [];
    $('board-tiles').innerHTML = '';
    $('board-tokens').innerHTML = '';
    $('board-paths').innerHTML = '';
    const fxEl = $('board-fx');
    if (fxEl) fxEl.innerHTML = '';
    const pr = $('board-prompt');
    if (pr) {
      pr.classList.add('hidden');
      pr.innerHTML = '';
    }
    const world = $('board-world');
    if (world) world.style.transform = '';
  }

  function renderStar(starIndex, starCost) {
    const sfxEl = $('board-fx') && $('board-fx').querySelector('[data-star-fx]');
    if (sfxEl && tileCenters[starIndex]) {
      sfxEl.setAttribute('transform', `translate(${tileCenters[starIndex].x} ${tileCenters[starIndex].y})`);
    }
    for (const [i, el] of tileEls) {
      const isStar = i === starIndex;
      el.classList.toggle('has-star', isStar);
      const existing = el.querySelector('.tile-star-badge');
      if (isStar && !existing) {
        const b = document.createElement('span');
        b.className = 'tile-star-badge';
        b.textContent = '★';
        el.appendChild(b);
      } else if (!isStar && existing) {
        existing.remove();
      }
    }
    const hint = $('star-hint');
    if (hint) hint.textContent = `${starCost || 20} érme`;
  }

  function renderTokens() {
    if (!state) return;
    const layer = $('board-tokens');
    const players = state.players;
    for (const [pid, el] of tokenEls) {
      if (!players.some((p) => p.id === pid)) {
        el.remove();
        tokenEls.delete(pid);
      }
    }
    const groups = new Map();
    for (const p of players) {
      const pos = localPos[p.id] ?? p.pos;
      if (!groups.has(pos)) groups.set(pos, []);
      groups.get(pos).push(p);
    }
    for (const [pos, list] of groups) {
      const c = tileCenters[pos];
      if (!c) continue;
      const n = list.length;
      const radius = n <= 1 ? 0 : n <= 4 ? 22 : n <= 6 ? 27 : 32;
      list.forEach((p, k) => {
        let el = tokenEls.get(p.id);
        const initial = (p.name[0] || '?').toUpperCase();
        if (!el) {
          el = document.createElement('div');
          el.className = 'token';
          el.innerHTML = `<div class="token-shadow"></div><div class="token-figure"><div class="token-head"></div><div class="token-body"></div><div class="token-base"></div><span class="token-initial"></span></div>`;
          el._initial = el.querySelector('.token-initial');
          layer.appendChild(el);
          tokenEls.set(p.id, el);
        }
        el.style.setProperty('--tc', COLORS[p.colorIndex] || '#888');
        if (el._initial.textContent !== initial) el._initial.textContent = initial;
        const ang = -Math.PI / 2 + (2 * Math.PI * k) / Math.max(1, n);
        const dx = Math.cos(ang) * radius;
        const dy = Math.sin(ang) * radius;
        el.style.left = `${c.x}px`;
        el.style.top = `${c.y}px`;
        el.style.transform = offsetTransform(dx, dy);
        el.classList.toggle('active', state.phase === 'board' && state.currentPlayerId === p.id);
        el.classList.toggle('offline', !p.connected);
      });
    }
  }

  function computeZoom() {
    const vp = $('board-viewport');
    if (!vp) return 0.68;
    const vw = vp.clientWidth;
    const vh = vp.clientHeight;
    if (!vw || !vh) return 0.68;
    const z = Math.min(vw / (SPACING * 8.8 * CAM_VIEW_SCALE), vh / (SPACING * 6.0 * CAM_VIEW_SCALE));
    return Math.max(0.34, Math.min(1.2, z));
  }

  function fullBoardRect(vw, vh) {
    const rightInset = vw >= 900 ? Math.min(250, vw * 0.2) : 12;
    const leftInset = 14;
    const topInset = Math.min(58, vh * 0.1);
    const bottomInset = Math.min(146, vh * 0.24);
    return {
      x: leftInset,
      y: topInset,
      w: Math.max(200, vw - leftInset - rightInset),
      h: Math.max(160, vh - topInset - bottomInset),
    };
  }

  function computeFullZoom() {
    const vp = $('board-viewport');
    if (!vp || !worldW || !worldH) return 0.5;
    const vw = vp.clientWidth;
    const vh = vp.clientHeight;
    if (!vw || !vh) return 0.5;
    const rect = fullBoardRect(vw, vh);
    return Math.max(0.12, Math.min(1.5, Math.min(rect.w / worldW, rect.h / worldH) * 0.98));
  }

  function paintCamera() {
    const vp = $('board-viewport');
    const world = $('board-world');
    if (!vp || !world) return;
    const vw = vp.clientWidth;
    const vh = vp.clientHeight;
    if (!vw || !vh) return;
    let tx;
    let ty;
    if (camState.mode === 'full') {
      const rect = fullBoardRect(vw, vh);
      const cx = rect.x + rect.w / 2;
      const cy = rect.y + rect.h / 2;
      tx = cx - camState.x * camState.zoom;
      ty = cy - camState.y * camState.zoom;
    } else {
      tx = vw / 2 - camState.x * camState.zoom;
      ty = vh * 0.55 - camState.y * camState.zoom;
    }
    world.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${camState.zoom.toFixed(4)})`;
  }

  function setCameraTarget(wx, wy, zoom, opts) {
    opts = opts || {};
    camState.tx = wx;
    camState.ty = wy;
    camState.tz = zoom;
    camState.mode = opts.mode || 'tile';
    camState.speed = opts.speed || 7;
    if (!camState.ready || opts.snap) {
      camState.x = wx;
      camState.y = wy;
      camState.zoom = zoom;
      camState.ready = true;
      camState.last = 0;
      paintCamera();
    }
  }

  function updateCamera(now) {
    if (!camState.ready) return;
    const dt = camState.last ? Math.min(0.05, Math.max(0.001, (now - camState.last) / 1000)) : 0.016;
    camState.last = now;
    const kPos = 1 - Math.exp(-dt * camState.speed);
    const kZoom = 1 - Math.exp(-dt * camState.speed * 0.82);
    camState.x += (camState.tx - camState.x) * kPos;
    camState.y += (camState.ty - camState.y) * kPos;
    camState.zoom += (camState.tz - camState.zoom) * kZoom;
    if (Math.abs(camState.x - camState.tx) < 0.05) camState.x = camState.tx;
    if (Math.abs(camState.y - camState.ty) < 0.05) camState.y = camState.ty;
    if (Math.abs(camState.zoom - camState.tz) < 0.0002) camState.zoom = camState.tz;
    paintCamera();
  }

  function focusTile(tileId, mode) {
    const c = tileCenters[tileId];
    if (!c) return;
    if (mode !== 'walk' && camState.mode === 'tile' && camTile === tileId) return;
    const vp = $('board-viewport');
    if (!vp || !vp.clientWidth || !vp.clientHeight) return;
    camTile = tileId;
    setCameraTarget(c.x, c.y, computeZoom(), {
      mode: 'tile',
      speed: mode === 'walk' ? 9 : 6.2,
    });
  }

  function refreshCamera() {
    if (!state || state.phase !== 'board') return;
    if (boardRevealActive) {
      setCameraTarget(worldW / 2, worldH / 2, computeFullZoom(), { mode: 'full', speed: 5, snap: true });
      return;
    }
    if (camTile < 0) return;
    const c = tileCenters[camTile];
    if (c) setCameraTarget(c.x, c.y, computeZoom(), { mode: 'tile', speed: camWalkPid ? 9 : 6.2 });
  }

  function clearBoardReveal() {
    if (boardRevealTimer) {
      clearTimeout(boardRevealTimer);
      boardRevealTimer = null;
    }
    boardRevealActive = false;
    const vp = $('board-viewport');
    if (vp) vp.classList.remove('star-reveal-on');
    const fx = $('star-reveal-fx');
    if (fx) fx.classList.remove('show');
    for (const [, tile] of tileEls) tile.classList.remove('star-flash');
  }

  function startBoardReveal(st) {
    if (!boardBuilt || !tileCenters.length) return;
    clearBoardReveal();
    boardRevealActive = true;
    camTile = -1;
    setCameraTarget(worldW / 2, worldH / 2, computeFullZoom(), { mode: 'full', speed: 5.2, snap: true });
    const vp = $('board-viewport');
    if (vp) vp.classList.add('star-reveal-on');
    const starIdx = st.starIndex;
    const tile = tileEls.get(starIdx);
    if (tile) {
      tile.classList.remove('star-flash');
      void tile.offsetWidth;
      tile.classList.add('star-flash');
    }
    const fx = $('star-reveal-fx');
    const c = tileCenters[starIdx];
    if (fx && c) {
      fx.style.left = `${c.x}px`;
      fx.style.top = `${c.y}px`;
      fx.classList.remove('show');
      void fx.offsetWidth;
      fx.classList.add('show');
    }
    sfx('starFlash');
    fxAtTile(starIdx, { count: 34, colors: ['#ffd75e', '#fff3b0', '#ffb62e', '#ffffff'], shape: 'star', speed: 260, gravity: 170, size: 11, life: 1.25, glow: 1, spin: 5 });
    fxAtTile(starIdx, { count: 22, colors: ['#ffd75e', '#ffbe3d'], shape: 'spark', speed: 190, gravity: 60, size: 6, life: 1.0, glow: 1 });
    boardRevealTimer = setTimeout(() => {
      boardRevealTimer = null;
      if (!boardRevealActive) return;
      clearBoardReveal();
      if (!state || state.phase !== 'board' || camWalkPid) return;
      let focusId = null;
      if (state.prompt && state.prompt.type === 'branch') focusId = state.prompt.tile;
      else if (state.prompt && state.prompt.playerId) {
        const pp = state.players.find((x) => x.id === state.prompt.playerId);
        focusId = pp ? (localPos[pp.id] ?? pp.pos) : null;
      } else if (state.currentPlayerId) {
        const cp = state.players.find((x) => x.id === state.currentPlayerId);
        focusId = cp ? (localPos[cp.id] ?? cp.pos) : null;
      }
      if (focusId !== null) focusTile(focusId, 'settle');
    }, 3200);
  }

  function animateMove(lm) {
    const gen = boardGen;
    const animId = ++moveAnimId;
    const pid = lm.playerId;
    const path = Array.isArray(lm.path) && lm.path.length ? lm.path : [lm.from, lm.to];
    if (localPos[pid] === undefined) localPos[pid] = lm.from;
    const prevTrack = moveTrack.get(pid);
    let idx = -1;
    if (lm.continuation && prevTrack) {
      if (prevTrack.path[prevTrack.idx] === localPos[pid] && path[prevTrack.idx] === localPos[pid]) {
        idx = prevTrack.idx;
      } else {
        idx = prevTrack.path.lastIndexOf(localPos[pid]);
      }
    }
    if (idx < 0) idx = path.indexOf(localPos[pid]);
    if (idx < 0) idx = 0;
    moveTrack.set(pid, { path: path.slice(), idx });
    if (idx >= path.length - 1) {
      localPos[pid] = path[path.length - 1];
      renderTokens();
      return;
    }
    camWalkPid = pid;
    clearBoardReveal();
    focusTile(localPos[pid], 'settle');
    let guard = 0;
    const alive = () => gen === boardGen && animId === moveAnimId;
    const step = () => {
      if (!alive()) {
        if (animId === moveAnimId) camWalkPid = null;
        return;
      }
      if (idx >= path.length - 1 || guard++ > 40) {
        localPos[pid] = path[path.length - 1];
        moveTrack.set(pid, { path: path.slice(), idx: path.length - 1 });
        renderTokens();
        camWalkPid = null;
        focusTile(path[path.length - 1], 'settle');
        return;
      }
      idx += 1;
      localPos[pid] = path[idx];
      moveTrack.set(pid, { path: path.slice(), idx });
      renderTokens();
      focusTile(path[idx], 'walk');
      sfx('step');
      fxAtTile(path[idx], { count: 5, colors: ['#d8c7a4', '#a8946c'], shape: 'dust', speed: 55, gravity: 20, size: 4, life: 0.45 });
      fxAtTile(path[idx], { count: 1, colors: ['#ffffff'], shape: 'ring', speed: 0, gravity: 0, drag: 0, size: 22, life: 0.4 });
      setTimeout(step, MOVE_STEP_MS);
    };
    setTimeout(step, lm.continuation ? 350 : DICE_ANIM_MS + 150);
  }

  function clearBoardPrompt() {
    const el = $('board-prompt');
    if (el) {
      el.classList.add('hidden');
      el.innerHTML = '';
    }
    for (const [, tile] of tileEls) tile.classList.remove('branch-junction', 'branch-option');
    for (const c of pathCurves) c.el.classList.remove('hot');
    lastBoardPromptSig = '';
  }

  function duelChoiceLabel(c) {
    if (c === 'rock') return 'Kő';
    if (c === 'paper') return 'Papír';
    if (c === 'scissors') return 'Olló';
    return '-';
  }

  function renderBoardPrompt(st) {
    const el = $('board-prompt');
    if (!el) return;
    const pr = st.prompt;
    if (!pr) {
      if (!el.classList.contains('hidden') || lastBoardPromptSig) clearBoardPrompt();
      return;
    }
    const sig = `${pr.type}:${pr.token || ''}:${pr.round || ''}:${pr.phase || ''}:${pr.playerId || ''}:${pr.opponentId || ''}`;
    const changed = sig !== lastBoardPromptSig;
    lastBoardPromptSig = sig;
    for (const [, tile] of tileEls) tile.classList.remove('branch-junction', 'branch-option');
    for (const c of pathCurves) c.el.classList.remove('hot');
    let html = '';
    if (pr.type === 'branch') {
      const who = st.players.find((p) => p.id === pr.playerId);
      const opts = pr.options || [];
      const optSet = new Set(opts.map((o) => o.tile));
      for (const [i, tile] of tileEls) {
        if (i === pr.tile) tile.classList.add('branch-junction');
        else if (optSet.has(i)) tile.classList.add('branch-option');
      }
      for (const c of pathCurves) {
        if (c.nodes[0] === pr.tile && c.nodes.length > 1 && optSet.has(c.nodes[1])) c.el.classList.add('hot');
      }
      if (changed) sfx('beep');
      html = `
        <div class="bp-title">${esc(who ? who.name : '?')} választ<span class="bp-dice">dobott: ${pr.dice}${pr.bonus ? ` (+${pr.bonus})` : ''}</span></div>
        <div class="bp-options">${opts
          .map((o) => `<div class="bp-opt"><span class="arrow">${o.arrow}</span><b>${esc(o.label)}</b></div>`)
          .join('')}</div>
        <div class="bp-timer"><b data-until="${pr.endsAt}">18</b> mp</div>`;
    } else if (pr.type === 'shop') {
      const who = st.players.find((p) => p.id === pr.playerId);
      if (changed) sfx('beep');
      html = `
        <div class="bp-title">Bolt, ${esc(who ? who.name : '?')}</div>
        <div class="bp-shop-list">${(pr.offers || [])
          .map((o) => `<div class="bp-shop-chip">${esc(o.name)}<span>${o.price} érme</span></div>`)
          .join('')}</div>
        <div class="bp-timer">${pr.full ? 'Teli tarsoly · ' : ''}<b data-until="${pr.endsAt}">45</b> mp</div>`;
    } else if (pr.type === 'duel') {
      const p = st.players.find((x) => x.id === pr.playerId);
      const o = st.players.find((x) => x.id === pr.opponentId);
      const reveal = pr.phase === 'reveal' ? pr.reveal : null;
      const choices = reveal ? reveal.choices : {};
      const pWin = reveal && reveal.winner === 'player';
      const oWin = reveal && reveal.winner === 'opponent';
      if (changed) sfx(pr.phase === 'reveal' ? 'click' : 'beep');
      const statusFor = (pid) => {
        if (reveal) return '';
        return pr.hasPicked && pr.hasPicked[pid] ? 'Választott' : 'Választ…';
      };
      const choiceHtml = (pid) =>
        reveal
          ? `<div class="bp-duel-choice">${duelChoiceLabel(choices[pid])}</div>`
          : `<div class="bp-duel-status">${statusFor(pid)}</div>`;
      let resultHtml = '';
      if (reveal) {
        if (reveal.winner === 'player') resultHtml = `${esc(p ? p.name : '?')} nyerte a kört`;
        else if (reveal.winner === 'opponent') resultHtml = `${esc(o ? o.name : '?')} nyerte a kört`;
        else resultHtml = 'Döntetlen';
      }
      html = `
        <div class="bp-duel-round">Párbaj · ${pr.round}/${pr.maxRounds}. kör · ${pr.stake} érme</div>
        <div class="bp-duel-players">
          <div class="bp-duel-side ${pWin ? 'win' : ''}">
            <div class="bp-duel-name"><span class="dot" style="background:${COLORS[p?.colorIndex] || '#888'}"></span>${esc(p ? p.name : '?')}</div>
            ${choiceHtml(pr.playerId)}
          </div>
          <div class="bp-duel-vs">VS</div>
          <div class="bp-duel-side ${oWin ? 'win' : ''}">
            <div class="bp-duel-name"><span class="dot" style="background:${COLORS[o?.colorIndex] || '#888'}"></span>${esc(o ? o.name : '?')}</div>
            ${choiceHtml(pr.opponentId)}
          </div>
        </div>
        <div class="bp-duel-score">${pr.wins[pr.playerId] || 0} : ${pr.wins[pr.opponentId] || 0}</div>
        ${reveal ? `<div class="bp-result">${resultHtml}</div>` : `<div class="bp-timer"><b data-until="${pr.deadline}">18</b> mp</div>`}`;
    } else if (pr.type === 'trap') {
      const who = st.players.find((p) => p.id === pr.playerId);
      if (changed) sfx('stun');
      html = `
        <div class="bp-title">⚠ Csapda, ${esc(who ? who.name : '?')}</div>
        <div class="bp-timer">${pr.cost || 5} érme, vagy kihagyja a körét · <b data-until="${pr.endsAt}">27</b> mp</div>`;
    } else if (pr.type === 'modifier') {
      const who = st.players.find((p) => p.id === pr.playerId);
      if (changed) sfx('chance');
      html = `
        <div class="bp-title">Eseménykártya, ${esc(who ? who.name : '?')}</div>
        <div class="bp-cards">${(pr.cards || [])
          .map(
            (c, i) => `<div class="mod-card" style="--mc:${c.color || '#ffcb3d'};animation-delay:${i * 0.12}s">
              <div class="mod-card-icon">${esc(c.icon || '✦')}</div>
              <div class="mod-card-name">${esc(c.name)}</div>
              <div class="mod-card-desc">${esc(c.desc)}</div>
            </div>`
          )
          .join('')}</div>
        <div class="bp-timer"><b data-until="${pr.endsAt}">36</b> mp</div>`;
    } else if (pr.type === 'star') {
      const who = st.players.find((p) => p.id === pr.playerId);
      const where = pr.passed ? 'elhaladt a csillagmezőn' : 'a csillagmezőn';
      html = `<div class="bp-title">★ ${esc(who ? who.name : '?')} ${where} · ${pr.cost} érme${pr.discount ? ' kuponnal' : ''}</div>`;
    }
    if (!html) {
      el.classList.add('hidden');
      el.innerHTML = '';
      return;
    }
    const wasHidden = el.classList.contains('hidden');
    el.innerHTML = html;
    el.classList.remove('hidden');
    if (wasHidden && pr.type === 'star') {
      sfx('beep');
      fxAtTile(st.starIndex, { count: 18, colors: ['#ffd75e', '#fff3b0'], shape: 'spark', speed: 150, gravity: 70, size: 5.5, life: 0.85, glow: 1 });
    } else if (wasHidden && changed) {
      sfx('promptOpen');
    }
  }

  window.addEventListener('resize', refreshCamera);

  /* ---------- phase renderers ---------- */

  function renderLobby(st) {
    showScreen('lobby');
    $('room-code').textContent = st.code;
    const joinUrl = getJoinUrl();
    $('join-url').textContent = joinUrl;
    const qrImg = $('qr-img');
    if (qrImg && qrImg.dataset.url !== joinUrl) {
      qrImg.dataset.url = joinUrl;
      qrImg.src = `/qr.svg?text=${encodeURIComponent(joinUrl)}`;
    }
    const trustUrl = getTrustUrl();
    const trustBlock = $('trust-block');
    const trustImg = $('qr-trust-img');
    const trustLink = $('trust-url');
    if (trustBlock) trustBlock.classList.toggle('hidden', !trustUrl);
    if (trustLink) {
      trustLink.classList.toggle('hidden', !trustUrl);
      if (trustUrl) {
        trustLink.textContent = trustUrl;
        trustLink.href = trustUrl;
      }
    }
    if (trustUrl && trustImg && trustImg.dataset.url !== trustUrl) {
      trustImg.dataset.url = trustUrl;
      trustImg.src = `/qr.svg?text=${encodeURIComponent(trustUrl)}`;
    }
    $('player-count').textContent = `${st.players.length} / ${st.maxPlayers || 12}`;
    const lp = $('lobby-players');
    if (!st.players.length) {
      setHTML(lp, '<div class="lobby-empty">Még nincs játékos.</div>');
    } else {
      setHTML(
        lp,
        st.players
          .map(
            (p) => `
          <div class="lobby-player">
            <div class="lp-avatar" style="background:${COLORS[p.colorIndex] || '#888'}">${esc((p.name[0] || '?').toUpperCase())}</div>
            <div class="lp-name">${esc(p.name)}</div>
          </div>`
          )
          .join('')
      );
    }
    setHTML(
      $('rounds-buttons'),
      ROUND_OPTIONS.map(
        (n) => `<button class="round-btn ${st.roundsTotal === n ? 'active' : ''}" data-rounds="${n}">${n} kör</button>`
      ).join('')
    );
    const active = st.players.filter((p) => p.connected).length;
    const startBtn = $('start-btn');
    startBtn.disabled = active < 2;
    startBtn.textContent = active < 2 ? 'Legalább 2 játékos kell' : 'Indítás';
  }

  function renderBoard(st, revealBoard) {
    showScreen('board');
    $('board-round').textContent = `${st.round} / ${st.roundsTotal}. kör`;
    $('board-code').textContent = st.code;
    if (!boardBuilt || !st.board || tileEls.size !== st.board.tiles.length) {
      buildBoard(st.board, st.starIndex);
    }
    renderStar(st.starIndex, st.starCost);
    const badge = $('modifier-badge');
    if (badge) {
      if (st.modifier) {
        if (lastModifierId !== st.modifier.id) {
          lastModifierId = st.modifier.id;
          badge.innerHTML = `${esc(st.modifier.icon || '✦')} ${esc(st.modifier.name)} <span>${esc(st.modifier.short || st.modifier.desc)}</span>`;
          badge.style.setProperty('--mod', st.modifier.color || '#ffcb3d');
          badge.classList.remove('hidden');
          badge.classList.remove('pop');
          void badge.offsetWidth;
          badge.classList.add('pop');
        }
      } else if (lastModifierId !== null) {
        lastModifierId = null;
        badge.classList.add('hidden');
        badge.innerHTML = '';
      }
    }
    for (const p of st.players) {
      if (localPos[p.id] === undefined) {
        localPos[p.id] = p.pos;
        continue;
      }
      if (camWalkPid === p.id) continue;
      if (st.step === 'moving' && st.lastMove && st.lastMove.playerId === p.id) continue;
      localPos[p.id] = p.pos;
    }
    renderTokens();

    const itemDefs = st.itemDefs || {};
    const cards = st.players
      .map((p) => {
        const active = st.currentPlayerId === p.id;
        const itemsHtml = (p.items || [])
          .map((id) => {
            const def = itemDefs[id];
            return `<span class="pitem-chip" title="${esc(def ? def.desc : '')}">${esc(def ? def.short || def.name : id)}</span>`;
          })
          .join('');
        return `<div class="pcard ${active ? 'active' : ''} ${p.connected ? '' : 'offline'}">
          <div class="pavatar" style="background:${COLORS[p.colorIndex] || '#888'}">${esc((p.name[0] || '?').toUpperCase())}</div>
          <div class="pinfo">
            <div class="pname">${esc(p.name)}</div>
            ${itemsHtml ? `<div class="pitems">${itemsHtml}</div>` : ''}
          </div>
          <div class="pstats">
            <span class="pstat-coins"><span class="coin-ico">É</span>${p.coins}</span>
            <span class="pstat-stars"><span class="star-ico">★</span>${p.stars}</span>
          </div>
        </div>`;
      })
      .join('');
    setHTML($('player-cards'), cards);

    const cur = st.players.find((p) => p.id === st.currentPlayerId);
    let turnHtml = '';
    if (st.step === 'duel' && st.prompt && st.prompt.type === 'duel') {
      const p1 = st.players.find((x) => x.id === st.prompt.playerId);
      const p2 = st.players.find((x) => x.id === st.prompt.opponentId);
      turnHtml = `<span class="dot" style="background:#fb7185;width:18px;height:18px"></span> Párbaj: ${esc(p1 ? p1.name : '?')} vs ${esc(p2 ? p2.name : '?')}`;
    } else if (cur) {
      const dot = `<span class="dot" style="background:${COLORS[cur.colorIndex] || '#888'};width:18px;height:18px"></span>`;
      let txt = 'köre';
      if (st.step === 'branch') txt = 'választ…';
      else if (st.step === 'starPrompt') txt = 'dönt…';
      else if (st.step === 'shopPrompt') txt = 'vásárol…';
      else if (st.step === 'trapPrompt') txt = 'dönt…';
      else if (st.step === 'modifierPrompt') txt = 'választ…';
      else if (st.step === 'moving') txt = 'lép…';
      else if (st.step === 'resolve') txt = 'kör vége';
      turnHtml = `${dot} ${esc(cur.name)} ${txt}`;
    }
    setHTML($('center-turn'), turnHtml);

    if (st.currentPlayerId && st.currentPlayerId !== lastTurnFxPid) {
      lastTurnFxPid = st.currentPlayerId;
      const ap = st.players.find((x) => x.id === st.currentPlayerId);
      if (ap && !revealBoard) {
        const at = localPos[ap.id] ?? ap.pos;
        sfx('turnStart');
        fxAtTile(at, { count: 12, colors: [COLORS[ap.colorIndex] || '#ffd75e', '#ffffff'], shape: 'spark', speed: 130, gravity: 50, size: 4.5, life: 0.75, glow: 1 });
      }
    }

    const lm = st.lastMove;
    const diceRolling = lm && diceAnimSeq === lm.seq && !diceAnimDone;
    renderHostDiceForState(st, lm, diceRolling);

    let shownLog = null;
    for (let i = st.logs.length - 1; i >= 0; i--) {
      const txt = String(st.logs[i].text || '');
      if (/dobott \d+-t/.test(txt)) continue;
      shownLog = st.logs[i];
      break;
    }
    setHTML($('center-log'), shownLog ? `<span>${esc(shownLog.text)}</span>` : '');

    let focusId = null;
    if (st.prompt) {
      if (st.prompt.type === 'branch') focusId = st.prompt.tile;
      else if (st.prompt.playerId) {
        const pp = st.players.find((x) => x.id === st.prompt.playerId);
        focusId = pp ? (localPos[pp.id] ?? pp.pos) : null;
      }
    } else if (st.currentPlayerId) {
      const cp = st.players.find((x) => x.id === st.currentPlayerId);
      focusId = cp ? (localPos[cp.id] ?? cp.pos) : null;
    }
    if (!boardRevealActive && focusId !== null && !camWalkPid) focusTile(focusId, 'settle');
    renderBoardPrompt(st);
    if (revealBoard) startBoardReveal(st);
  }

  function renderResults(st) {
    showScreen('results');
    const r = st.results;
    $('results-title').textContent = `Eredmény: ${r.name}`;
    const sub = $('results-sub');
    if (sub) {
      sub.textContent = r.outcomeText || '';
      sub.classList.toggle('hidden', !r.outcomeText);
    }
    const fmt = r.format && r.format !== 'ffa' ? `fmt-${r.format}` : '';
    const html = r.rows
      .map((row, i) => {
        const p = st.players.find((x) => x.id === row.playerId);
        if (!p) return '';
        const color = COLORS[p.colorIndex] || '#888';
        const podium = row.place <= 3 ? `p${row.place}` : '';
        const tag = row.teamLabel
          ? `<span class="res-team-tag" style="--tc:${row.teamColor || '#888'}">${esc(row.teamLabel)}</span>`
          : '';
        return `<div class="res-row ${podium} ${fmt}" style="animation-delay:${i * 60}ms">
          <div class="res-place">${esc(row.placeLabel || `${row.place}.`)}</div>
          <div class="res-name"><span class="dot" style="background:${color}"></span><span>${esc(p.name)}</span>${tag}</div>
          <div class="res-detail">${esc(row.detail)}</div>
          <div class="res-coins">+${row.coinsAwarded} érme</div>
        </div>`;
      })
      .join('');
    $('results-list').innerHTML = html;
  }

  function renderGameover(st) {
    showScreen('gameover');
    const ranked = [...st.players].sort(
      (a, b) => b.stars - a.stars || b.coins - a.coins
    );
    const winner = st.players.find((p) => p.id === st.winnerId) || ranked[0];
    const nameEl = $('winner-name');
    nameEl.textContent = winner ? winner.name : '-';
    if (winner) {
      const wc = COLORS[winner.colorIndex] || '#ffcb3d';
      nameEl.style.background = `linear-gradient(100deg, #fff3c4, ${wc} 75%)`;
      nameEl.style.webkitBackgroundClip = 'text';
      nameEl.style.backgroundClip = 'text';
      nameEl.style.color = 'transparent';
    }
    $('final-list').innerHTML = ranked
      .map((p, i) => {
        const color = COLORS[p.colorIndex] || '#888';
        return `<div class="final-row ${i === 0 ? 'first' : ''}" style="animation-delay:${i * 50}ms">
          <div class="final-rank">${i + 1}.</div>
          <div class="final-name"><span class="dot" style="background:${color}"></span><span>${esc(p.name)}</span></div>
          <div class="final-stat stars"><span class="star-ico">★</span>${p.stars}</div>
          <div class="final-stat coins">${p.coins} érme</div>
        </div>`;
      })
      .join('');
  }

  /* ---------- minigame hosting ---------- */

  const arenaEl = $('mg-arena');
  let mgKey = null;
  let arena = null;
  let arenaCleanup = [];
  let mashCounts = {};
  let timingStops = {};
  let timingRoundData = null;
  let timingRoundPerfStart = 0;
  let timingRoundMs = 3000;
  let timingRevealData = null;
  let colorData = null;
  let colorRevealData = null;
  let tiltSnap = null;
  let reactionRound = null;
  let reactionReveal = null;
  let flagRoundData = null;
  let flagRevealData = null;
  let potatoData = null;
  let tugData = null;
  let towerSeenCount = -1;
  let towerSeenTopple = false;
  let bulbPunches = [];
  let raceData = null;
  let heistData = null;
  let introSoundCount = null;
  let startSoundCount = null;
  const snapBuf = window.PMInterp ? window.PMInterp.createBuffer({ delayMs: 110, maxExtrapMs: 140 }) : null;
  const tugBuf = window.PMInterp ? window.PMInterp.createBuffer({ delayMs: 80, maxExtrapMs: 80 }) : null;
  const raceBuf = window.PMInterp ? window.PMInterp.createBuffer({ delayMs: 110, maxExtrapMs: 140 }) : null;
  const heistBuf = window.PMInterp ? window.PMInterp.createBuffer({ delayMs: 110, maxExtrapMs: 140 }) : null;

  function resetMgEvents() {
    mashCounts = {};
    timingStops = {};
    timingRoundData = null;
    timingRoundPerfStart = 0;
    timingRoundMs = 3000;
    timingRevealData = null;
    colorData = null;
    colorRevealData = null;
    tiltSnap = null;
    reactionRound = null;
    reactionReveal = null;
    flagRoundData = null;
    flagRevealData = null;
    potatoData = null;
    tugData = null;
    bulbPunches = [];
    raceData = null;
    heistData = null;
    towerSeenCount = -1;
    towerSeenTopple = false;
    introSoundCount = null;
    startSoundCount = null;
    if (snapBuf) snapBuf.reset();
    if (tugBuf) tugBuf.reset();
    if (raceBuf) raceBuf.reset();
    if (heistBuf) heistBuf.reset();
  }

  function clearArena() {
    arena = null;
    introSoundCount = null;
    startSoundCount = null;
    for (const fn of arenaCleanup) {
      try {
        fn();
      } catch (_) {
        // ignore
      }
    }
    arenaCleanup = [];
    arenaEl.innerHTML = '';
  }

  function leaveMinigame() {
    if (mgKey !== null || arena || arenaEl.firstChild) {
      clearArena();
      mgKey = null;
      resetMgEvents();
    }
    const sceneEl = $('mg-scene');
    if (sceneEl) {
      sceneEl.innerHTML = '';
      sceneEl.dataset.scene = '';
    }
    const tutEl = $('mg-tutorial');
    if (tutEl) {
      tutEl.innerHTML = '';
      tutEl.dataset.tut = '';
    }
    $('mg-intro').classList.add('hidden');
  }

  function syncTutorial(mg) {
    const el = $('mg-tutorial');
    if (!el || !mg) return;
    const type = mg.type || '';
    if (el.dataset.tut === type && el.firstChild) return;
    el.innerHTML = window.PMScenes && typeof window.PMScenes.tutorial === 'function' ? window.PMScenes.tutorial(type) : '';
    el.dataset.tut = type;
  }

  function setMGTimer(now, startsAt, endsAt) {
    const fill = $('mg-timer-fill');
    const txt = $('mg-timer-text');
    const total = Math.max(1, endsAt - startsAt);
    if (now < startsAt) {
      txt.textContent = `Készülj… ${Math.max(0, (startsAt - now) / 1000).toFixed(1)}`;
      fill.style.width = '100%';
      fill.style.background = '#facc15';
    } else {
      const left = Math.max(0, endsAt - now);
      txt.textContent = `${(left / 1000).toFixed(1)} mp`;
      fill.style.width = `${Math.max(0, Math.min(100, (left / total) * 100))}%`;
      fill.style.background = left < 3000 ? '#ef4444' : 'linear-gradient(90deg,#22d3ee,#6366f1)';
    }
  }

  function buildMashArena(st, mg) {
    arenaEl.innerHTML = `<div class="mash-grid">${st.players
      .map((p) => {
        const c = COLORS[p.colorIndex] || '#888';
        return `<div class="mash-col" data-pid="${p.id}">
          <div class="mash-name"><span class="dot" style="background:${c};margin-right:6px"></span>${esc(p.name)}</div>
          <div class="mash-bar-wrap"><div class="mash-bar" style="background:linear-gradient(180deg, ${c}, ${c}99)"></div></div>
          <div class="mash-count">0</div>
        </div>`;
      })
      .join('')}</div>`;
    arena = {
      tick(now) {
        setMGTimer(now, mg.startsAt, mg.startsAt + mg.duration);
      },
    };
    updateMashBars();
  }

  function updateMashBars() {
    const cols = arenaEl.querySelectorAll('.mash-col');
    if (!cols.length) return;
    let max = 1;
    const vals = [];
    cols.forEach((col) => {
      const v = mashCounts[col.dataset.pid] || 0;
      vals.push(v);
      if (v > max) max = v;
    });
    cols.forEach((col, i) => {
      const v = vals[i];
      const bar = col.querySelector('.mash-bar');
      const cnt = col.querySelector('.mash-count');
      if (bar) bar.style.height = `${Math.max(2, Math.round((v / max) * 100))}%`;
      if (cnt) cnt.textContent = String(v);
    });
  }

  function buildTimingArena(st, mg) {
    const zoneL = (mg.targetCenter - mg.targetHalf) * 100;
    const zoneW = mg.targetHalf * 200;
    arenaEl.innerHTML = `<div class="timing-round" id="timing-round-label">Készülj…</div><div class="timing-rows">${st.players
      .map((p) => {
        const c = COLORS[p.colorIndex] || '#888';
        return `<div class="timing-row" data-pid="${p.id}">
          <div class="timing-who"><span class="dot" style="background:${c}"></span><span>${esc(p.name)}</span></div>
          <div class="timing-track">
            <div class="timing-zone" style="left:${zoneL}%;width:${zoneW}%"></div>
            <div class="timing-marker" style="background:${c};box-shadow:0 0 12px ${c}"></div>
          </div>
          <div class="timing-score">-</div>
        </div>`;
      })
      .join('')}</div>`;
    arena = {
      tick(now) {
        const d = timingRoundData;
        if (!d) {
          setMGTimer(now, mg.startsAt, mg.startsAt);
          return;
        }
        if (now < d.startsAt) {
          setMGTimer(now, d.startsAt, d.endsAt);
        } else if (now <= d.endsAt) {
          setMGTimer(now, d.startsAt, d.endsAt);
        } else {
          $('mg-timer-text').textContent = 'Eredmény…';
          $('mg-timer-fill').style.width = '0%';
        }
        const elapsed = performance.now() - timingRoundPerfStart;
        arenaEl.querySelectorAll('.timing-row').forEach((row) => {
          const pid = row.dataset.pid;
          const marker = row.querySelector('.timing-marker');
          if (!marker) return;
          if (timingStops[pid]) {
            marker.style.left = `${timingStops[pid].pos * 100}%`;
            return;
          }
          if (elapsed < 0) {
            marker.style.left = '0%';
          } else if (elapsed > timingRoundMs) {
            marker.style.left = '100%';
          } else {
            marker.style.left = `${triPos(elapsed, d.period) * 100}%`;
          }
        });
      },
    };
    updateTimingRoundUi();
  }

  function updateTimingRoundUi() {
    const label = $('timing-round-label');
    if (label) {
      if (timingRoundData) label.textContent = `${timingRoundData.round} / ${timingRoundData.totalRounds}. kör`;
      else label.textContent = 'Készülj…';
    }
    arenaEl.querySelectorAll('.timing-row').forEach((row) => {
      const pid = row.dataset.pid;
      const stop = timingStops[pid];
      const sc = row.querySelector('.timing-score');
      if (!sc) return;
      if (stop) {
        sc.textContent = `${stop.accuracy}%`;
        sc.className = `timing-score ${stop.accuracy >= 80 ? 'good' : stop.accuracy >= 50 ? 'ok' : 'bad'}`;
      } else {
        sc.textContent = '-';
        sc.className = 'timing-score';
        if (timingRoundData) {
          const marker = row.querySelector('.timing-marker');
          if (marker) marker.style.left = '0%';
        }
      }
    });
  }

  function updateTimingStopVisual(pid) {
    const row = arenaEl.querySelector(`.timing-row[data-pid="${pid}"]`);
    if (!row) return;
    const stop = timingStops[pid];
    const marker = row.querySelector('.timing-marker');
    const sc = row.querySelector('.timing-score');
    if (marker) marker.style.left = `${stop.pos * 100}%`;
    if (sc) {
      sc.textContent = `${stop.accuracy}%`;
      sc.className = `timing-score ${stop.accuracy >= 80 ? 'good' : stop.accuracy >= 50 ? 'ok' : 'bad'}`;
    }
  }

  function buildColorArena(st, mg) {
    arenaEl.innerHTML = `
      <div class="color-stage">
        <div id="color-swatch" class="color-swatch">
          <div id="color-name" class="color-name">Készülj…</div>
          <div id="color-round-label" class="color-round-label">${mg.totalRounds} szín</div>
        </div>
        <div id="color-reveal" class="color-reveal"></div>
      </div>`;
    arena = {
      tick(now) {
        if (colorData) {
          if (now <= colorData.endsAt) {
            setMGTimer(now, colorData.startsAt, colorData.endsAt);
          } else {
            $('mg-timer-text').textContent = 'Következő szín…';
            $('mg-timer-fill').style.width = '0%';
            $('mg-timer-fill').style.background = '#facc15';
          }
        } else {
          $('mg-timer-text').textContent = colorRevealData ? 'Következő…' : '';
          $('mg-timer-fill').style.width = '100%';
          $('mg-timer-fill').style.background = '#facc15';
        }
      },
    };
    if (colorData) updateColorRoundVisual();
    if (colorRevealData) updateColorRevealVisual();
  }

  function updateColorRoundVisual() {
    if (!colorData) return;
    const sw = $('color-swatch');
    if (!sw) return;
    sw.style.background = colorData.target.hex;
    $('color-name').textContent = colorData.target.name;
    $('color-round-label').textContent = `${colorData.round} / ${colorData.totalRounds}`;
    const rev = $('color-reveal');
    if (rev) rev.textContent = '';
    sw.classList.remove('flash');
    void sw.offsetWidth;
    sw.classList.add('flash');
  }

  function updateColorRevealVisual() {
    if (!colorRevealData) return;
    const el = $('color-reveal');
    if (!el) return;
    const names = colorRevealData.correctIds
      .map((id) => {
        const p = state && state.players.find((x) => x.id === id);
        return p ? p.name : null;
      })
      .filter(Boolean);
    const base = `Helyes: ${colorRevealData.target.name}`;
    el.textContent = names.length ? `${base} · ${names.join(', ')}` : `${base} · senki`;
  }

  function buildTiltArena(st, mg) {
    arenaEl.innerHTML = '<canvas id="tilt-canvas" class="tilt-canvas"></canvas>';
    const canvas = $('tilt-canvas');
    const ctx = canvas.getContext('2d');
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(320, Math.floor(rect.width * dpr));
      canvas.height = Math.max(200, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);
    arenaCleanup.push(() => window.removeEventListener('resize', resize));
    arena = {
      tick(now) {
        setMGTimer(now, mg.startsAt, mg.startsAt + mg.duration);
        drawTilt(now, ctx, canvas, st, mg);
      },
    };
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function truncateName(name, maxChars) {
    if (name.length <= maxChars) return name;
    return `${name.slice(0, Math.max(1, maxChars - 1))}…`;
  }

  function drawTilt(now, ctx, canvas, st, mg) {
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    if (!W || !H) return;
    const c = mg.constants || {
      playerY: 0.86,
      obsW: 0.16,
      obsH: 0.09,
      dotR: 0.06,
      speed: 0.62,
      maxLives: 3,
    };
    ctx.clearRect(0, 0, W, H);

    const players = st.players;
    const n = Math.max(1, players.length);
    const laneW = W / n;
    const headerH = 64;
    const laneTop = headerH;
    const laneH = H - laneTop;
    const snap = tiltSnap;
    const ageSec = snap ? Math.max(0, Math.min(0.25, (performance.now() - snap.recvPerf) / 1000)) : 0;

    players.forEach((p, i) => {
      const x0 = i * laneW;
      const color = COLORS[p.colorIndex] || '#888';
      const lane = snap && snap.lanes ? snap.lanes[p.id] : null;

      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.015)';
      ctx.fillRect(x0, laneTop, laneW, laneH);
      ctx.strokeStyle = 'rgba(255,255,255,0.09)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x0, 0);
      ctx.lineTo(x0, H);
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x0 + 22, 24, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f4f6ff';
      ctx.font = '800 18px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const maxChars = Math.max(3, Math.floor((laneW - 56) / 10));
      ctx.fillText(truncateName(p.name, maxChars), x0 + 38, 24);
      ctx.fillStyle = '#a4adcf';
      ctx.font = '700 14px system-ui, sans-serif';
      const lives = lane ? lane.lives : c.maxLives;
      const dodged = lane ? lane.dodged : 0;
      ctx.fillText(`Élet: ${lives}  ·  Elkerülve: ${dodged}`, x0 + 14, 48);

      if (!lane) return;
      if (!lane.alive) {
        ctx.fillStyle = 'rgba(0,0,0,0.58)';
        ctx.fillRect(x0 + 1, laneTop, laneW - 2, laneH);
        ctx.fillStyle = '#ff8a8a';
        ctx.font = '900 22px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Kiesett', x0 + laneW / 2, laneTop + laneH / 2);
        return;
      }

      const pad = 10;
      const innerW = laneW - pad * 2;

      for (const o of lane.obstacles) {
        const y = o.y + c.speed * ageSec;
        if (y > 1.15) continue;
        const ow = Math.max(16, c.obsW * innerW);
        const oh = Math.max(14, c.obsH * laneH);
        const cx = x0 + pad + o.x * innerW;
        const cy = laneTop + y * laneH;
        roundRect(ctx, cx - ow / 2, cy, ow, oh, 6);
        ctx.fillStyle = '#ff5252';
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.fillRect(cx - ow / 2 + 4, cy + 3, ow - 8, 3);
      }

      const invuln = snap.invuln ? snap.invuln[p.id] : false;
      const blink = invuln ? 0.35 + 0.55 * Math.abs(Math.sin(performance.now() / 60)) : 1;
      const px = x0 + pad + lane.x * innerW;
      const py = laneTop + c.playerY * laneH;
      const pr = Math.max(9, c.dotR * innerW);
      ctx.globalAlpha = blink;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.globalAlpha = 1;
    });

    if (now < mg.startsAt) {
      ctx.fillStyle = 'rgba(5,8,22,0.55)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#35e0ff';
      ctx.font = '900 64px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(Math.max(1, Math.ceil((mg.startsAt - now) / 1000))), W / 2, H / 2);
    }
  }

  function buildReactionArena(st, mg) {
    arenaEl.innerHTML = `
      <div class="reaction-stage">
        <div class="reaction-round" id="reaction-round-label"></div>
        <div class="reaction-light" id="reaction-light">
          <span class="reaction-light-text" id="reaction-light-text">Készülj…</span>
        </div>
        <div class="reaction-results" id="reaction-results"></div>
      </div>`;
    let goRound = 0;
    let goPlayed = false;
    arena = {
      tick(now) {
        const rr = reactionRound;
        const light = $('reaction-light');
        const txt = $('reaction-light-text');
        const lbl = $('reaction-round-label');
        if (!rr) {
          if (txt) txt.textContent = 'Készülj…';
          if (light) light.className = 'reaction-light';
          goRound = 0;
          goPlayed = false;
          $('mg-timer-text').textContent = '';
          $('mg-timer-fill').style.width = '0%';
          return;
        }
        if (lbl) lbl.textContent = `${rr.round}/${rr.total}. kör`;
        if (rr.round !== goRound) {
          goRound = rr.round;
          goPlayed = false;
        }
        $('mg-timer-text').textContent = '';
        $('mg-timer-fill').style.width = '0%';
        if (now < rr.signalAt) {
          if (light) light.className = 'reaction-light arm';
          if (txt) txt.textContent = 'VÁRJ…';
        } else if (now <= rr.windowEnd) {
          if (light) light.className = 'reaction-light go';
          if (txt) txt.textContent = 'MOST!';
          if (!goPlayed) {
            goPlayed = true;
            sfx('go');
          }
        } else {
          if (light) light.className = 'reaction-light done';
          if (txt) txt.textContent = 'Kör vége';
          $('mg-timer-text').textContent = '';
          $('mg-timer-fill').style.width = '0%';
        }
      },
    };
    updateReactionResults();
  }

  function updateReactionResults() {
    const el = $('reaction-results');
    if (!el) return;
    if (!reactionReveal) {
      setHTML(el, '');
      return;
    }
    const html = reactionReveal.results
      .map((r) => {
        const p = state.players.find((x) => x.id === r.playerId);
        if (!p) return '';
        return `<span class="reaction-result-chip ${r.early ? 'early' : ''}">
          <span class="dot" style="background:${COLORS[p.colorIndex] || '#888'}"></span>
          <span>${esc(p.name)}</span>
          <b>${r.early ? 'KORÁN' : `${r.ms} ms`}</b>
        </span>`;
      })
      .join('');
    setHTML(el, html);
  }

  function buildBeatArena(st, mg) {
    arenaEl.innerHTML = `
      <div class="beat-stage">
        <div class="beat-ring" id="beat-ring"><span id="beat-ring-num">1</span></div>
        <div class="beat-dots" id="beat-dots">${Array.from({ length: mg.beats }, () => '<span class="beat-dot"></span>').join('')}</div>
      </div>`;
    const ring = $('beat-ring');
    const dots = Array.from(arenaEl.querySelectorAll('.beat-dot'));
    const num = $('beat-ring-num');
    let lastBeat = -1;
    arena = {
      tick(now) {
        setMGTimer(now, mg.startsAt, mg.startsAt + mg.duration);
        const elapsed = now - mg.startsAt;
        if (elapsed < 0) {
          if (ring) ring.style.transform = '';
          if (num) num.textContent = '…';
          if (lastBeat !== -1) {
            lastBeat = -1;
            dots.forEach((d) => d.classList.remove('on'));
          }
          return;
        }
        if (elapsed > mg.duration) return;
        const idx = Math.min(mg.beats - 1, Math.floor(elapsed / mg.interval));
        const phase = (elapsed % mg.interval) / mg.interval;
        const pulse = 1 + 0.35 * (1 - phase) * (1 - phase);
        if (ring) ring.style.transform = `scale(${pulse.toFixed(3)})`;
        if (num) num.textContent = String(idx + 1);
        if (idx !== lastBeat) {
          lastBeat = idx;
          dots.forEach((d, i) => d.classList.toggle('on', i <= idx));
          sfx('tick');
        }
      },
    };
  }

  function buildMoleArena(st, mg) {
    arenaEl.innerHTML = `<div class="mash-grid mole-live">${st.players
      .map((p) => {
        const c = COLORS[p.colorIndex] || '#888';
        return `<div class="mash-col" data-pid="${p.id}">
          <div class="mash-name"><span class="dot" style="background:${c};margin-right:6px"></span>${esc(p.name)}</div>
          <div class="mash-bar-wrap"><div class="mash-bar" style="background:linear-gradient(180deg, ${c}, ${c}99)"></div></div>
          <div class="mash-count">0</div>
        </div>`;
      })
      .join('')}</div>`;
    arena = {
      tick(now) {
        setMGTimer(now, mg.startsAt, mg.startsAt + mg.duration);
      },
    };
    updateMashBars();
  }

  function buildGestureArena(st, mg) {
    arenaEl.innerHTML = `
      <div class="gesture-stage">
        <div class="gesture-arrows">
          <span>←</span><span>↑</span><span>↓</span><span>→</span><span>●</span>
        </div>
        <div class="gesture-caption">Kövesd a nyilakat!</div>
      </div>`;
    arena = {
      tick(now) {
        setMGTimer(now, mg.startsAt, mg.startsAt + mg.deadlineMs);
      },
    };
  }

  function buildCatchArena(st, mg) {
    arenaEl.innerHTML = `<canvas id="catch-canvas" class="tilt-canvas"></canvas>`;
    const canvas = $('catch-canvas');
    const ctx = canvas.getContext('2d');
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(300, Math.floor(rect.width * dpr));
      canvas.height = Math.max(200, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);
    arenaCleanup.push(() => window.removeEventListener('resize', resize));
    arena = {
      tick(now) {
        setMGTimer(now, mg.startsAt, mg.startsAt + mg.duration);
        drawCatch(now, ctx, canvas, st, mg);
      },
    };
  }

  function drawStar(ctx, cx, cy, r, points = 5) {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const rad = i % 2 === 0 ? r : r * 0.45;
      const ang = -Math.PI / 2 + (i * Math.PI) / points;
      const x = cx + Math.cos(ang) * rad;
      const y = cy + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function drawCatch(now, ctx, canvas, st, mg) {
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);
    const c = mg.constants || { playerY: 0.86, itemSize: 0.075, catchHalf: 0.14, speed: 0.5 };
    const players = st.players;
    const n = Math.max(1, players.length);
    const laneW = W / n;
    const headerH = 62;
    const laneTop = headerH;
    const laneH = H - laneTop;
    ctx.clearRect(0, 0, W, H);
    const snap = tiltSnap;
    const ageMs = snap ? performance.now() - snap.recvPerf : 0;
    const ageSec = Math.max(0, Math.min(0.25, ageMs / 1000));

    players.forEach((p, i) => {
      const x0 = i * laneW;
      const lane = snap && snap.lanes ? snap.lanes[p.id] : null;
      const color = COLORS[p.colorIndex] || '#888';
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.035)' : 'rgba(255,255,255,0.015)';
      ctx.fillRect(x0, laneTop, laneW, laneH);
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x0, 0);
      ctx.lineTo(x0, H);
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x0 + 22, 22, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f4f6ff';
      ctx.font = '800 18px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const chars = Math.max(3, Math.floor((laneW - 48) / 10));
      const nm = p.name.length > chars ? p.name.slice(0, chars - 1) + '…' : p.name;
      ctx.fillText(nm, x0 + 38, 22);
      ctx.fillStyle = '#ffd75e';
      ctx.font = '800 15px system-ui, sans-serif';
      ctx.fillText(`★ ${lane ? lane.caught : 0} csillag`, x0 + 14, 46);

      if (!lane) return;
      const innerPad = 10;
      const innerW = laneW - innerPad * 2;
      const lx = x0 + innerPad;

      for (const it of lane.items || []) {
        const y = it.y + c.speed * ageSec;
        if (y > 1.15) continue;
        const size = Math.max(12, c.itemSize * innerW);
        const cx = lx + it.x * innerW;
        const cy = laneTop + y * laneH;
        if (it.kind === 'bomb') {
          ctx.fillStyle = '#2a1020';
          ctx.beginPath();
          ctx.arc(cx, cy, size * 0.9, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ff5b6e';
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.fillStyle = '#ff8a96';
          ctx.font = `900 ${Math.round(size)}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('!', cx, cy + 1);
        } else {
          drawStar(ctx, cx, cy, size * 1.15);
          ctx.fillStyle = '#ffd75e';
          ctx.fill();
          ctx.strokeStyle = '#fff3c4';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      const px = lx + lane.x * innerW;
      const py = laneTop + c.playerY * laneH;
      const bw = Math.max(46, c.catchHalf * innerW * 2);
      const bh = Math.max(16, laneH * 0.055);
      if (lane.flash) {
        ctx.save();
        ctx.shadowColor = lane.flash === 'bad' ? '#ff5b6e' : '#ffd75e';
        ctx.shadowBlur = 26;
      }
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(px - bw / 2, py - bh / 2);
      ctx.lineTo(px + bw / 2, py - bh / 2);
      ctx.lineTo(px + bw / 2 - bh * 0.6, py + bh / 2);
      ctx.lineTo(px - bw / 2 + bh * 0.6, py + bh / 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2;
      ctx.stroke();
      if (lane.flash) ctx.restore();
    });

    if (now < mg.startsAt) {
      ctx.fillStyle = 'rgba(5,8,22,0.55)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#35e0ff';
      ctx.font = '900 56px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(Math.max(1, Math.ceil((mg.startsAt - now) / 1000))), W / 2, H / 2);
    }
  }

  function setupCanvasArena(mg, drawFn) {
    arenaEl.innerHTML = '<canvas id="mg-canvas" class="tilt-canvas"></canvas>';
    const canvas = $('mg-canvas');
    const ctx = canvas.getContext('2d');
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(300, Math.floor(rect.width * dpr));
      canvas.height = Math.max(200, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);
    arenaCleanup.push(() => window.removeEventListener('resize', resize));
    arena = {
      tick(now) {
        if (Number.isFinite(mg.duration)) {
          setMGTimer(now, mg.startsAt, mg.startsAt + mg.duration);
        } else {
          const tt = $('mg-timer-text');
          if (tt) tt.textContent = 'Utolsó állva marad';
          const tf = $('mg-timer-fill');
          if (tf) tf.style.width = '100%';
        }
        drawFn(now, ctx, canvas);
      },
    };
  }

  function drawCountdownOverlay(ctx, W, H, now, startsAt) {
    if (now < startsAt) {
      ctx.fillStyle = 'rgba(5,8,22,0.62)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#35e0ff';
      ctx.font = '900 64px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(Math.max(1, Math.ceil((startsAt - now) / 1000))), W / 2, H / 2);
    }
  }

  function buildBumperArena(st, mg) {
    setupCanvasArena(mg, (now, ctx, canvas) => drawBumper(now, ctx, canvas, st, mg));
  }

  function drawBumper(now, ctx, canvas, st, mg) {
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);
    const snap = tiltSnap;
    const c = mg.constants || { ballR: 0.085, ringStart: 1 };
    const cx = W / 2;
    const cy = H / 2 + 4;
    const scale = Math.min(W * 0.43, H * 0.43);
    const ringR = (snap && snap.ringRadius ? snap.ringRadius : c.ringStart) * scale;
    const grad = ctx.createRadialGradient(cx, cy, ringR * 0.05, cx, cy, ringR);
    grad.addColorStop(0, mg.type === 'brawl' ? '#3b2552' : '#222b66');
    grad.addColorStop(0.72, mg.type === 'brawl' ? '#231a44' : '#141c45');
    grad.addColorStop(1, '#0a102c');
    ctx.beginPath();
    ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = mg.type === 'brawl' ? '#ff7aa8' : '#ffd75e';
    ctx.shadowColor = mg.type === 'brawl' ? 'rgba(255,122,168,0.6)' : 'rgba(255,215,94,0.55)';
    ctx.shadowBlur = 22;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(cx, cy, ringR * 0.55, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 2;
    ctx.stroke();

    if (snap && snap.lanes) {
      const ageSec = Math.max(0, Math.min(0.15, (performance.now() - snap.recvPerf) / 1000));
      const R = Math.max(14, c.ballR * scale);
      for (const p of st.players) {
        const l = snap.lanes[p.id];
        if (!l || !l.alive) continue;
        const x = cx + (l.x + l.vx * ageSec) * scale;
        const y = cy + (l.y + l.vy * ageSec) * scale;
        const color = COLORS[p.colorIndex] || '#888';
        ctx.save();
        if (l.boost) {
          ctx.shadowColor = color;
          ctx.shadowBlur = 28;
        }
        ctx.beginPath();
        ctx.arc(x, y, R, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
        ctx.restore();
        ctx.beginPath();
        ctx.arc(x - R * 0.3, y - R * 0.35, R * 0.28, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = `900 ${Math.round(R * 0.95)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText((p.name[0] || '?').toUpperCase(), x, y + 1);
      }
    }
    drawCountdownOverlay(ctx, W, H, now, mg.startsAt);
  }

  function buildTipsyArena(st, mg) {
    setupCanvasArena(mg, (now, ctx, canvas) => drawTipsy(now, ctx, canvas, st, mg));
  }

  function drawTipsy(now, ctx, canvas, st, mg) {
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);
    const snap = tiltSnap;
    const players = st.players;
    const GRID = mg.grid || 5;
    const LAPS = mg.laps || 4;
    const n = Math.max(1, players.length);
    const cols = Math.min(4, n);
    const rows = Math.ceil(n / cols);
    const pad = 14;
    const cellW = (W - pad * (cols + 1)) / cols;
    const cellH = (H - pad * (rows + 1)) / rows;
    const ageSec = snap ? Math.max(0, Math.min(0.04, (performance.now() - snap.recvPerf) / 1000)) : 0;
    players.forEach((p, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const px = pad + col * (cellW + pad);
      const py = pad + row * (cellH + pad);
      const lane = snap && snap.lanes ? snap.lanes[p.id] : null;
      const color = COLORS[p.colorIndex] || '#888';
      roundRect(ctx, px, py, cellW, cellH, 14);
      ctx.fillStyle = 'rgba(255,255,255,0.045)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = lane && lane.done ? '#34d399' : 'rgba(255,255,255,0.12)';
      ctx.stroke();
      const headH = Math.min(34, cellH * 0.13);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(px + 16, py + headH / 2 + 4, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f4f6ff';
      ctx.font = `800 ${Math.max(12, Math.min(18, cellH * 0.07))}px system-ui, sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const maxChars = Math.max(4, Math.floor((cellW - 130) / 10));
      const nm = p.name.length > maxChars ? p.name.slice(0, maxChars - 1) + '…' : p.name;
      ctx.fillText(nm, px + 30, py + headH / 2 + 4);
      ctx.textAlign = 'right';
      ctx.fillStyle = lane && lane.done ? '#34d399' : '#ffd75e';
      const statusTxt = lane
        ? lane.done
          ? `Kész · ${(lane.doneMs / 1000).toFixed(1)} mp`
          : `${Math.min(LAPS, (lane.lap || 0) + 1)}/${LAPS} · ${lane.count}/${GRID * GRID}`
        : `1/${LAPS} · 0/${GRID * GRID}`;
      ctx.fillText(statusTxt, px + cellW - 12, py + headH / 2 + 4);

      const gridTop = py + headH + 10;
      const availW = cellW - 24;
      const availH = cellH - headH - 22;
      const side = Math.max(40, Math.min(availW, availH));
      const gx0 = px + (cellW - side) / 2;
      const gy0 = gridTop + Math.max(0, (availH - side) / 2);
      const cellSize = side / GRID;
      const gap = Math.max(3, cellSize * 0.1);
      const tile = cellSize - gap;
      for (let t = 0; t < GRID * GRID; t++) {
        const tc = t % GRID;
        const tr = Math.floor(t / GRID);
        const tx = gx0 + tc * cellSize + gap / 2;
        const ty = gy0 + tr * cellSize + gap / 2;
        const uncovered = lane && (lane.mask & (1 << t));
        roundRect(ctx, tx, ty, tile, tile, 5);
        if (uncovered) {
          ctx.fillStyle = (tc + tr) % 2 ? '#ffd75e' : '#ffb347';
          ctx.fill();
          ctx.fillStyle = 'rgba(27,33,69,0.75)';
          ctx.beginPath();
          ctx.arc(tx + tile / 2, ty + tile / 2, tile * 0.22, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = '#1b2452';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.08)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,0.16)';
          ctx.font = `800 ${Math.round(tile * 0.45)}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('?', tx + tile / 2, ty + tile / 2 + 1);
        }
      }
      if (lane) {
        const lx = Math.max(-1, Math.min(1, lane.x + (lane.vx || 0) * ageSec));
        const ly = Math.max(-1, Math.min(1, lane.y + (lane.vy || 0) * ageSec));
        const sx = gx0 + ((lx + 1) / 2) * side;
        const sy = gy0 + ((ly + 1) / 2) * side;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(7, tile * 0.26), 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
        if (lane.done) {
          roundRect(ctx, px, py, cellW, cellH, 14);
          ctx.fillStyle = 'rgba(5,8,22,0.5)';
          ctx.fill();
          ctx.fillStyle = '#7dffa0';
          ctx.font = `900 ${Math.max(20, Math.min(34, cellH * 0.14))}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`KÉSZ ${(lane.doneMs / 1000).toFixed(1)} mp`, px + cellW / 2, py + cellH / 2);
        }
      }
    });
    drawCountdownOverlay(ctx, W, H, now, mg.startsAt);
  }

  function buildBagArena(st, mg) {
    setupCanvasArena(mg, (now, ctx, canvas) => drawBag(now, ctx, canvas, st, mg));
  }

  function drawBag(now, ctx, canvas, st, mg) {
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);
    const snap = tiltSnap;
    const c = mg.constants || { arenaR: 0.9, escapeNeed: 3 };
    const cx = W / 2;
    const cy = H / 2;
    const scale = Math.min(W * 0.43, H * 0.43);
    const arenaR = (c.arenaR || 0.9) * scale;
    const grad = ctx.createRadialGradient(cx, cy, arenaR * 0.05, cx, cy, arenaR);
    grad.addColorStop(0, '#2f2359');
    grad.addColorStop(0.75, '#1c1740');
    grad.addColorStop(1, '#0b0d24');
    ctx.beginPath();
    ctx.arc(cx, cy, arenaR, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#b08cff';
    ctx.shadowColor = 'rgba(176,140,255,0.5)';
    ctx.shadowBlur = 18;
    ctx.stroke();
    ctx.shadowBlur = 0;

    if (snap && snap.lanes) {
      const ageSec = Math.max(0, Math.min(0.15, (performance.now() - snap.recvPerf) / 1000));
      const posOf = (l) => ({ x: cx + (l.x + l.vx * ageSec) * scale, y: cy + (l.y + l.vy * ageSec) * scale });
      ctx.save();
      ctx.setLineDash([10, 8]);
      ctx.lineDashOffset = -(performance.now() / 40) % 18;
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#ff7aa8';
      for (const p of st.players) {
        const l = snap.lanes[p.id];
        if (!l || l.grabId === null || l.grabId === undefined) continue;
        const v = snap.lanes[l.grabId];
        if (!v) continue;
        const a = posOf(l);
        const b = posOf(v);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.restore();

      const R = Math.max(16, 0.07 * scale);
      for (const p of st.players) {
        const l = snap.lanes[p.id];
        if (!l) continue;
        const pos = posOf(l);
        const color = COLORS[p.colorIndex] || '#888';
        ctx.save();
        if (l.flash) {
          ctx.shadowColor = '#ffd75e';
          ctx.shadowBlur = 26;
        }
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, R, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
        ctx.restore();
        if (l.grabbedBy) {
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, R + 8, 0, Math.PI * 2);
          ctx.lineWidth = 3;
          ctx.strokeStyle = '#ff5b6e';
          ctx.stroke();
        }
        ctx.fillStyle = '#ffffff';
        ctx.font = `900 ${Math.round(R * 0.95)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText((p.name[0] || '?').toUpperCase(), pos.x, pos.y + 1);
        ctx.font = '800 15px system-ui, sans-serif';
        ctx.fillStyle = '#f4f6ff';
        ctx.fillText(p.name, pos.x, pos.y - R - 16);
        ctx.fillStyle = '#ffd75e';
        ctx.fillText(`${l.coins} érme`, pos.x, pos.y + R + 18);
        if (l.grabbedBy) {
          const need = c.escapeNeed || 3;
          for (let k = 0; k < need; k++) {
            ctx.beginPath();
            ctx.arc(pos.x - ((need - 1) * 12) / 2 + k * 12, pos.y - R - 36, 4.5, 0, Math.PI * 2);
            ctx.fillStyle = k < (l.escape || 0) ? '#ff8a96' : 'rgba(255,255,255,0.22)';
            ctx.fill();
          }
        }
      }
    }
    drawCountdownOverlay(ctx, W, H, now, mg.startsAt);
  }

  function buildBulbArena(st, mg) {
    setupCanvasArena(mg, (now, ctx, canvas) => drawBulb(now, ctx, canvas, st, mg));
  }

  function drawBulb(now, ctx, canvas, st, mg) {
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);
    const snap = tiltSnap;
    const players = st.players;
    const n = Math.max(1, players.length);
    const padTop = 4;
    const laneH = (H - padTop * 2) / n;
    const x0 = W * 0.19;
    const x1 = W * 0.9;
    const attacks = (snap && snap.attacks) || [];
    players.forEach((p, i) => {
      const py = padTop + i * laneH;
      const midY = py + laneH / 2;
      const lane = snap && snap.lanes ? snap.lanes[p.id] : null;
      const color = COLORS[p.colorIndex] || '#888';
      if (i % 2 === 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.025)';
        ctx.fillRect(0, py, W, laneH);
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.07)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(W, py);
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(18, midY - 7, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f4f6ff';
      ctx.font = `800 ${Math.max(12, Math.min(17, laneH * 0.2))}px system-ui, sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const room = x0 - 40;
      const chars = Math.max(3, Math.floor(room / 10));
      const nm = p.name.length > chars ? p.name.slice(0, chars - 1) + '…' : p.name;
      ctx.fillText(nm, 30, midY - 7);
      ctx.fillStyle = '#9aa4c7';
      ctx.font = `700 ${Math.max(10, Math.min(14, laneH * 0.16))}px system-ui, sans-serif`;
      ctx.fillText(lane ? `${Math.round(lane.pos)}% · ${lane.punches} ütés` : '0%', 12, midY + 13);

      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x0, midY);
      ctx.lineTo(x1, midY);
      ctx.stroke();

      ctx.save();
      ctx.shadowColor = 'rgba(255,215,94,0.8)';
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#ffd75e';
      ctx.beginPath();
      ctx.arc(x1, midY, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#9aa4c7';
      ctx.fillRect(x1 - 4, midY + 9, 8, 6);

      const R = Math.max(13, Math.min(21, laneH * 0.3));
      const rx = x0 + (lane ? Math.max(0, Math.min(100, lane.pos)) / 100 : 0) * (x1 - x0);
      if (lane) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x0, midY);
        ctx.lineTo(rx, midY);
        ctx.stroke();
        const shake = lane.stunned ? Math.sin(now / 28) * 3 : 0;
        ctx.save();
        if (lane.stunned) {
          ctx.shadowColor = '#b08cff';
          ctx.shadowBlur = 22;
        }
        ctx.beginPath();
        ctx.arc(rx + shake, midY, R, 0, Math.PI * 2);
        ctx.fillStyle = lane.stunned ? '#6f5bd6' : color;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = '#ffffff';
        ctx.font = `900 ${Math.round(R * 0.95)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(lane.finished ? '✓' : (p.name[0] || '?').toUpperCase(), rx + shake, midY + 1);
        if (lane.finished) {
          ctx.fillStyle = '#7dffa0';
          ctx.font = '800 13px system-ui, sans-serif';
          ctx.fillText('CÉL!', rx, midY - R - 12);
        }
        const atk = attacks.find((a) => a.playerId === p.id);
        if (atk) {
          const left = Math.max(0, atk.endsAt - now);
          const pulse = 1 + 0.18 * Math.sin(now / 70);
          ctx.beginPath();
          ctx.arc(rx + shake, midY, (R + 9) * pulse, 0, Math.PI * 2);
          ctx.lineWidth = 3;
          ctx.strokeStyle = '#ff5b6e';
          ctx.stroke();
          const bx = rx + shake;
          const by = midY - R - 20 + Math.sin(now / 100) * 3;
          ctx.fillStyle = '#f4f6ff';
          ctx.beginPath();
          ctx.arc(bx, by, 11, Math.PI, 0);
          ctx.lineTo(bx + 11, by + 12);
          ctx.lineTo(bx + 6, by + 8);
          ctx.lineTo(bx + 2, by + 12);
          ctx.lineTo(bx - 3, by + 8);
          ctx.lineTo(bx - 7, by + 12);
          ctx.lineTo(bx - 11, by + 8);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#1b1233';
          ctx.beginPath();
          ctx.arc(bx - 4, by - 2, 2.2, 0, Math.PI * 2);
          ctx.arc(bx + 4, by - 2, 2.2, 0, Math.PI * 2);
          ctx.fill();
          if (left < 320) {
            ctx.fillStyle = '#ff8a96';
            ctx.font = '900 14px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('!', bx, by - 18);
          }
        }
      }
      const perfNow = performance.now();
      for (const fx of bulbPunches) {
        if (fx.playerId !== p.id) continue;
        const age = perfNow - fx.perf;
        if (age > 360) continue;
        const alpha = 1 - age / 360;
        ctx.fillStyle = `rgba(255,215,94,${alpha.toFixed(3)})`;
        ctx.font = '900 20px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('PUM!', rx, midY - R - 16 - age * 0.04);
      }
    });
    drawCountdownOverlay(ctx, W, H, now, mg.startsAt);
  }

  function buildTugArena(st, mg) {
    const teams = mg.teams || {};
    const teamNames = mg.teamNames || ['Piros csapat', 'Kék csapat'];
    const teamColors = mg.teamColors || ['#b06a63', '#4f78a8'];
    const chips = (list) =>
      list
        .map(
          (p) =>
            `<div class="tug-chip"><span class="dot" style="background:${COLORS[p.colorIndex] || '#888'}"></span><span>${esc(p.name)}</span></div>`
        )
        .join('');
    const left = st.players.filter((p) => teams[p.id] === 0);
    const right = st.players.filter((p) => teams[p.id] === 1);
    arenaEl.innerHTML = `
      <div class="tug-stage">
        <div class="tug-team tug-left" style="--tc:${teamColors[0]}">
          <div class="tug-team-title" style="color:${teamColors[0]}">${esc(teamNames[0])}</div>
          <div class="tug-members">${chips(left)}</div>
          <div class="tug-pulls" id="tug-left-pulls">0 húzás</div>
        </div>
        <div class="tug-center">
          <div class="tug-rope">
            <div class="tug-center-line"></div>
            <div class="tug-knot" id="tug-knot"></div>
          </div>
          <div class="tug-caption" id="tug-caption"></div>
        </div>
        <div class="tug-team tug-right" style="--tc:${teamColors[1]}">
          <div class="tug-team-title" style="color:${teamColors[1]}">${esc(teamNames[1])}</div>
          <div class="tug-members">${chips(right)}</div>
          <div class="tug-pulls" id="tug-right-pulls">0 húzás</div>
        </div>
      </div>`;
    const knot = $('tug-knot');
    const lp = $('tug-left-pulls');
    const rp = $('tug-right-pulls');
    const leftCard = arenaEl.querySelector('.tug-left');
    const rightCard = arenaEl.querySelector('.tug-right');
    arena = {
      tick(now) {
        setMGTimer(now, mg.startsAt, mg.startsAt + mg.duration);
        const d = tugData;
        const pos = Math.max(-1, Math.min(1, d ? d.pos : 0));
        if (knot) knot.style.left = `${(50 - pos * 36).toFixed(2)}%`;
        if (leftCard) leftCard.classList.toggle('tug-winning', pos > 0.02);
        if (rightCard) rightCard.classList.toggle('tug-winning', pos < -0.02);
        if (lp) lp.textContent = `${d ? d.teamPulls[0] : 0} húzás`;
        if (rp) rp.textContent = `${d ? d.teamPulls[1] : 0} húzás`;
        const cap = $('tug-caption');
        if (cap && d) {
          cap.textContent = `${d.round}/${d.rounds}. kör · ${esc(teamNames[0])} ${d.roundWins[0]} : ${d.roundWins[1]} ${esc(teamNames[1])}`;
        }
      },
    };
  }

  function buildFlagArena(st, mg) {
    arenaEl.innerHTML = `
      <div class="flag-stage">
        <div class="flag-round" id="flag-round-label">Készülj…</div>
        <div class="flag-pole-wrap">
          <div class="flag-pole"></div>
          <div class="flag-cloth" id="flag-cloth"></div>
        </div>
        <div class="flag-caption" id="flag-caption"></div>
        <div class="flag-lives" id="flag-lives"></div>
      </div>`;
    arena = {
      tick(now) {
        const r = flagRoundData;
        if (!r) {
          setMGTimer(now, mg.startsAt, mg.startsAt);
          return;
        }
        if (now <= r.endsAt) {
          setMGTimer(now, r.serverNow, r.endsAt);
        } else {
          $('mg-timer-text').textContent = '';
          $('mg-timer-fill').style.width = '0%';
        }
      },
    };
    updateFlagArena();
  }

  function updateFlagArena() {
    const cloth = $('flag-cloth');
    const roundLbl = $('flag-round-label');
    const caption = $('flag-caption');
    const livesEl = $('flag-lives');
    if (!cloth || !roundLbl || !livesEl) return;
    const r = flagRoundData;
    const rv = flagRevealData;
    if (r) {
      cloth.style.background = r.color.hex;
      roundLbl.textContent = `${r.round}/${r.total}. kör`;
    }
    if (caption) caption.textContent = rv ? rv.color.name.toUpperCase() : '';
    const lives = (rv && rv.lives) || (r && r.lives) || null;
    if (state) {
      const maxLives = (state.minigame && state.minigame.maxLives) || 3;
      const html = state.players
        .map((p) => {
          const lv = lives && lives[p.id] !== undefined ? lives[p.id] : maxLives;
          const pips = Array.from({ length: maxLives }, (_, i) => `<span class="flag-pip ${i < lv ? 'on' : ''}"></span>`).join('');
          return `<span class="flag-life-chip ${lv <= 0 ? 'out' : ''}"><span class="dot" style="background:${COLORS[p.colorIndex] || '#888'}"></span><span>${esc(p.name)}</span><span class="flag-pips">${pips}</span></span>`;
        })
        .join('');
      setHTML(livesEl, html);
    }
  }

  function buildPotatoArena(st, mg) {
    setupCanvasArena(mg, (now, ctx, canvas) => drawPotato(now, ctx, canvas, st, mg));
  }

  function drawPotato(now, ctx, canvas, st, mg) {
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);
    const players = st.players;
    const n = Math.max(1, players.length);
    const cx = W / 2;
    const cy = H / 2;
    const R = Math.min(W * 0.3, H * 0.29);
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.75, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 2;
    ctx.stroke();
    const d = potatoData;
    players.forEach((p, i) => {
      const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n;
      const sx = cx + Math.cos(ang) * R;
      const sy = cy + Math.sin(ang) * R;
      const lv = d && d.lives && d.lives[p.id] !== undefined ? d.lives[p.id] : mg.startLives;
      const out = lv <= 0;
      const color = COLORS[p.colorIndex] || '#888';
      const r = Math.max(24, Math.min(42, R * 0.17));
      ctx.save();
      ctx.globalAlpha = out ? 0.32 : 1;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.round(r * 0.9)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText((p.name[0] || '?').toUpperCase(), sx, sy + 1);
      ctx.fillStyle = '#f4f6ff';
      ctx.font = '800 15px system-ui, sans-serif';
      ctx.fillText(p.name, sx, sy + r + 16);
      const lifeMax = mg.startLives || 5;
      const lifeStep = lifeMax > 1 ? Math.min(14, 70 / (lifeMax - 1)) : 0;
      const lifeR = lifeMax > 5 ? 3.4 : 4.5;
      for (let k = 0; k < lifeMax; k++) {
        ctx.beginPath();
        ctx.arc(sx - ((lifeMax - 1) * lifeStep) / 2 + k * lifeStep, sy + r + 30, lifeR, 0, Math.PI * 2);
        ctx.fillStyle = k < lv ? '#ffd75e' : 'rgba(255,255,255,0.18)';
        ctx.fill();
      }
      ctx.restore();

      if (d && d.holderId === p.id && !d.explosion) {
        const frac = d.fuseEndsAt && d.fuseEndsAt > d.fuseStartAt
          ? Math.max(0, Math.min(1, (d.fuseEndsAt - now) / (d.fuseEndsAt - d.fuseStartAt)))
          : 0;
        const br = r * 0.58 * (1 + 0.05 * Math.sin(now / 90));
        if (frac > 0.5) {
          ctx.beginPath();
          ctx.arc(sx, sy, r + 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
          ctx.lineWidth = 5;
          ctx.strokeStyle = '#ff8a96';
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(sx, sy, br, 0, Math.PI * 2);
        ctx.fillStyle = '#1b1233';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#000000';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(sx - br * 0.3, sy - br * 0.3, br * 0.2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fill();
        const fuseLen = br * 0.9;
        ctx.strokeStyle = '#d9b26a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(sx + br * 0.25, sy - br * 0.85);
        ctx.quadraticCurveTo(sx + br * 0.9, sy - br * 1.3, sx + br * 0.6, sy - br * 1.65);
        ctx.stroke();
        const sparkR = 4 + 2 * Math.abs(Math.sin(now / 45));
        ctx.beginPath();
        ctx.arc(sx + br * 0.6, sy - br * 1.65, sparkR, 0, Math.PI * 2);
        ctx.fillStyle = '#ffb347';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(sx + br * 0.6, sy - br * 1.65, sparkR * 0.5, 0, Math.PI * 2);
        ctx.fillStyle = '#fff3c4';
        ctx.fill();
      }
      if (d && d.explosion && d.explosion.playerId === p.id) {
        const age = now - d.serverNow;
        if (age >= 0 && age < 750) {
          const k = 1 - age / 750;
          ctx.save();
          ctx.globalAlpha = Math.max(0, k);
          ctx.strokeStyle = '#ffd75e';
          ctx.lineWidth = 5;
          for (let ray = 0; ray < 10; ray++) {
            const a2 = (ray / 10) * Math.PI * 2;
            const r1 = r * (1.15 + (1 - k) * 0.9);
            const r2 = r * (1.5 + (1 - k) * 1.4);
            ctx.beginPath();
            ctx.moveTo(sx + Math.cos(a2) * r1, sy + Math.sin(a2) * r1);
            ctx.lineTo(sx + Math.cos(a2) * r2, sy + Math.sin(a2) * r2);
            ctx.stroke();
          }
          ctx.fillStyle = '#ff8a96';
          ctx.font = `900 ${Math.round(r * 0.9)}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('BUMM!', sx, sy);
          ctx.restore();
        }
      }
    });
    if (d && d.gapUntil > 0 && now < d.gapUntil) {
      ctx.fillStyle = '#ffe9a8';
      ctx.font = '800 24px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Bomba készül…', cx, cy);
    }
    drawCountdownOverlay(ctx, W, H, now, mg.startsAt);
  }

  function hostChip(p) {
    return `<span class="race-chip"><span class="dot" style="background:${COLORS[p.colorIndex] || '#888'}"></span><span>${esc(p.name)}</span></span>`;
  }

  function buildRocketArena(st, mg) {
    const teamNames = mg.teamNames || ['Piros csapat', 'Kék csapat'];
    const teamColors = mg.teamColors || ['#b06a63', '#4f78a8'];
    const target = mg.target || 540;
    const members = (team) =>
      st.players
        .filter((p) => mg.teams && mg.teams[p.id] === team)
        .map(hostChip)
        .join('');
    arenaEl.innerHTML = `<div class="race-stage rocket-stage">
      ${[0, 1]
        .map(
          (t) => `<div class="race-team" style="--tc:${teamColors[t]}">
          <div class="race-team-head">
            <span class="race-team-name">${esc(teamNames[t])}</span>
            <span class="race-team-val" id="rocket-val-${t}">0 / ${target}</span>
          </div>
          <div class="rocket-lane">
            <div class="rocket-grid"></div>
            <div class="rocket-fill" id="rocket-fill-${t}"></div>
            <div class="rocket-ship" id="rocket-ship-${t}">🚀</div>
            <div class="rocket-goal">CÉL</div>
          </div>
          <div class="race-members">${members(t)}</div>
        </div>`
        )
        .join('')}
      <div class="race-msg" id="race-center-msg"></div>
    </div>`;
    arena = {
      tick(now) {
        setMGTimer(now, mg.startsAt, mg.startsAt + mg.duration);
        const d = raceData && raceData.game === 'rocket' ? raceData : null;
        const tgt = (d && d.target) || target;
        for (let t = 0; t < 2; t++) {
          const val = d ? d.progress[t] || 0 : 0;
          const pct = Math.max(0, Math.min(100, (val / tgt) * 100));
          const fill = $(`rocket-fill-${t}`);
          const ship = $(`rocket-ship-${t}`);
          const lbl = $(`rocket-val-${t}`);
          if (fill) fill.style.height = `${pct}%`;
          if (ship) ship.style.bottom = `calc(${pct}% - 16px)`;
          if (lbl) lbl.textContent = `${Math.round(val)} / ${tgt}`;
        }
        const msg = $('race-center-msg');
        if (msg) {
          if (now < mg.startsAt) msg.textContent = 'Készüljetek…';
          else if (now > mg.startsAt + mg.duration) msg.textContent = 'Vége';
          else if (!d) msg.textContent = 'Nyomjátok!';
          else if (Math.abs(d.progress[0] - d.progress[1]) < 0.01) msg.textContent = 'Döntetlen állás';
          else msg.textContent = `${teamNames[d.progress[0] > d.progress[1] ? 0 : 1]} vezet`;
        }
      },
    };
  }

  function buildRelayArena(st, mg) {
    const teamNames = mg.teamNames || ['Piros csapat', 'Kék csapat'];
    const teamColors = mg.teamColors || ['#b06a63', '#4f78a8'];
    const target = mg.target || 540;
    const lanes = [0, 1]
      .map((t) => {
        const ids =
          (mg.teamIds && mg.teamIds[t]) ||
          st.players.filter((p) => mg.teams && mg.teams[p.id] === t).map((p) => p.id);
        const chips = ids
          .map((id) => {
            const p = st.players.find((x) => x.id === id);
            if (!p) return '';
            return `<span class="relay-chip" data-relay-chip="${t}:${id}"><span class="dot" style="background:${COLORS[p.colorIndex] || '#888'}"></span><span>${esc(p.name)}</span></span>`;
          })
          .join('');
        return `<div class="relay-lane" style="--tc:${teamColors[t]}">
          <div class="relay-head">
            <span class="relay-team-name">${esc(teamNames[t])}</span>
            <span class="relay-val" id="relay-val-${t}">0 / ${target}</span>
          </div>
          <div class="relay-track">
            <div class="relay-leg-line"></div>
            <div class="relay-runner" id="relay-runner-${t}">
              <span class="relay-runner-name" id="relay-runner-name-${t}"></span>
              <span class="relay-runner-dot"></span>
            </div>
            <div class="relay-finish">CÉL</div>
          </div>
          <div class="relay-members">${chips}</div>
        </div>`;
      })
      .join('');
    arenaEl.innerHTML = `<div class="relay-stage">${lanes}<div class="race-msg" id="race-center-msg">Csak az aktív futó nyomhat a telefonján!</div></div>`;
    arena = {
      tick(now) {
        setMGTimer(now, mg.startsAt, mg.startsAt + mg.duration);
        const d = raceData && raceData.game === 'relay' ? raceData : null;
        const tgt = (d && d.target) || target;
        for (let t = 0; t < 2; t++) {
          const prog = d ? d.progress[t] || 0 : 0;
          const pct = Math.max(0, Math.min(100, (prog / tgt) * 100));
          const val = $(`relay-val-${t}`);
          const runner = $(`relay-runner-${t}`);
          const nameEl = $(`relay-runner-name-${t}`);
          if (val) val.textContent = `${prog} / ${tgt}`;
          if (runner) runner.style.left = `${4 + pct * 0.9}%`;
          const activeId = d && d.active ? d.active[t] : null;
          const activeP = activeId ? st.players.find((p) => p.id === activeId) : null;
          if (nameEl) nameEl.textContent = activeP ? activeP.name : prog >= tgt ? 'CÉL!' : '';
          arenaEl.querySelectorAll(`[data-relay-chip^="${t}:"]`).forEach((el) => {
            el.classList.toggle('active', !!activeId && el.dataset.relayChip === `${t}:${activeId}`);
          });
        }
        const msg = $('race-center-msg');
        if (msg) {
          if (now < mg.startsAt) msg.textContent = 'Készüljetek…';
          else if (now > mg.startsAt + mg.duration) msg.textContent = 'Vége';
          else msg.textContent = 'Csak az aktív futó nyomhat.';
        }
      },
    };
  }

  function buildHeistArena(st, mg) {
    const soloP = st.players.find((p) => p.id === mg.soloId);
    const hunters = st.players.filter((p) => p.id !== mg.soloId);
    const target = mg.target || 560;
    arenaEl.innerHTML = `<div class="heist-stage">
      <div class="heist-side solo" style="--tc:${mg.soloColor || '#c99a5b'}">
        <div class="heist-role">${esc(mg.soloRole || 'Tolvaj')}</div>
        <div class="heist-player">${soloP ? hostChip(soloP) : ''}</div>
        <div class="heist-bar"><div class="heist-fill" id="heist-solo-fill"></div></div>
        <div class="heist-val" id="heist-solo-val">0 / ${target}</div>
      </div>
      <div class="heist-vs">VS</div>
      <div class="heist-side hunters" style="--tc:${mg.hunterColor || '#4f78a8'}">
        <div class="heist-role">${esc(mg.hunterRole || 'Őrök')}</div>
        <div class="heist-player">${hunters.map(hostChip).join('')}</div>
        <div class="heist-bar"><div class="heist-fill" id="heist-gang-fill"></div></div>
        <div class="heist-val" id="heist-gang-val">0 / ${target}</div>
      </div>
      <div class="heist-caption" id="heist-caption">Készülj…</div>
    </div>`;
    arena = {
      tick(now) {
        setMGTimer(now, mg.startsAt, mg.startsAt + mg.duration);
        const d = heistData;
        const tgt = (d && d.target) || target;
        const s = d ? d.soloProgress : 0;
        const g = d ? d.gangProgress : 0;
        const sf = $('heist-solo-fill');
        const gf = $('heist-gang-fill');
        const sv = $('heist-solo-val');
        const gv = $('heist-gang-val');
        if (sf) sf.style.width = `${Math.min(100, (s / tgt) * 100)}%`;
        if (gf) gf.style.width = `${Math.min(100, (g / tgt) * 100)}%`;
        if (sv) sv.textContent = `${Math.floor(s)} / ${tgt}`;
        if (gv) gv.textContent = `${Math.floor(g)} / ${tgt}`;
        const cap = $('heist-caption');
        if (cap) {
          if (now < mg.startsAt) cap.textContent = 'Készüljetek…';
          else if (now > mg.startsAt + mg.duration) cap.textContent = 'Vége!';
          else if (s > g) cap.textContent = 'A Tolvaj jár előrébb!';
          else if (g > s) cap.textContent = 'Az Őrök közelednek a riasztáshoz!';
          else cap.textContent = 'Fej-fej mellett!';
        }
      },
    };
  }

  function buildTowerArena(st, mg) {
    setupCanvasArena(mg, (now, ctx, canvas) => drawTower(now, ctx, canvas, st, mg));
  }

  function drawTower(now, ctx, canvas, st, mg) {
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);
    const snap = tiltSnap;
    if (snap) {
      const cnt = (snap.tower || []).length;
      if (cnt > towerSeenCount && towerSeenCount >= 0) sfx('diceImpact');
      if (cnt !== towerSeenCount) towerSeenCount = cnt;
      if (snap.toppling && !towerSeenTopple) {
        towerSeenTopple = true;
        sfx('boom');
      } else if (!snap.toppling) {
        towerSeenTopple = false;
      }
    }
    const tower = (snap && snap.tower) || [];
    const active = snap && snap.active;
    let maxY = 7;
    for (const p of tower) for (const c of p.cells) if (c[1] + 1 > maxY - 2) maxY = Math.max(maxY, c[1] + 3);
    if (active) {
      for (const [, cy] of active.localCells || []) maxY = Math.max(maxY, active.y + cy + 3);
    }
    const MIN_X = -6;
    const MAX_X = 7;
    const cols = MAX_X - MIN_X;
    const padX = W * 0.09;
    const padTop = H * 0.08;
    const padBottom = H * 0.17;
    const availW = W - padX * 2;
    const availH = H - padTop - padBottom;
    const cellPx = Math.max(10, Math.min(availW / cols, availH / maxY));
    const cx = W / 2;
    const groundY = H - padBottom;
    const gridLeft = cx - (cols * cellPx) / 2;
    const sx = (x) => cx + (x - 0.5) * cellPx;
    const sy = (y) => groundY - (y + 1) * cellPx;

    const bg = ctx.createRadialGradient(cx, groundY - Math.min(maxY, 12) * cellPx * 0.45, 20, cx, groundY, Math.max(W, H) * 0.62);
    bg.addColorStop(0, 'rgba(255,183,77,0.16)');
    bg.addColorStop(0.55, 'rgba(96,165,250,0.06)');
    bg.addColorStop(1, 'rgba(5,8,22,0)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    for (let gx = MIN_X; gx < MAX_X; gx++) {
      const x = cx + (gx - 0.5) * cellPx;
      ctx.beginPath();
      ctx.moveTo(x, padTop);
      ctx.lineTo(x, groundY);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.fillStyle = '#1a2444';
    ctx.strokeStyle = 'rgba(255,215,94,0.55)';
    ctx.lineWidth = 3;
    roundRect(ctx, gridLeft - 10, groundY + 2, cols * cellPx + 20, 16, 8);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    const drawCell = (x, y, color, ghost) => {
      const px = sx(x) + 1.2;
      const py = sy(y) + 1.2;
      const sz = Math.max(4, cellPx - 2.4);
      const r = Math.max(2.5, cellPx * 0.13);
      if (ghost) {
        ctx.save();
        ctx.globalAlpha = 0.2;
        ctx.fillStyle = color;
        roundRect(ctx, px, py, sz, sz, r);
        ctx.fill();
        ctx.restore();
        ctx.save();
        ctx.globalAlpha = 0.65;
        ctx.setLineDash([Math.max(3, cellPx * 0.16), Math.max(2, cellPx * 0.12)]);
        ctx.lineWidth = Math.max(1.5, cellPx * 0.055);
        ctx.strokeStyle = color;
        roundRect(ctx, px, py, sz, sz, r);
        ctx.stroke();
        ctx.restore();
        return;
      }
      ctx.save();
      ctx.fillStyle = color;
      roundRect(ctx, px, py, sz, sz, r);
      ctx.fill();
      ctx.lineWidth = Math.max(1.4, cellPx * 0.055);
      ctx.strokeStyle = 'rgba(8,12,28,0.55)';
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.24)';
      roundRect(ctx, px + sz * 0.1, py + sz * 0.08, sz * 0.8, sz * 0.24, r * 0.6);
      ctx.fill();
      ctx.restore();
    };

    const isToppling = !!(snap && snap.toppling);
    const toppleT = isToppling ? Math.max(0, now - snap.toppledAt) / 1000 : 0;
    const toppleDir = (snap && snap.toppleDir) || 1;
    for (const p of tower) {
      if (!isToppling) {
        for (const [x, y] of p.cells) drawCell(x, y, p.color, false);
        continue;
      }
      let ax = 0;
      let ay = 0;
      for (const [x, y] of p.cells) {
        ax += x + 0.5;
        ay += y + 0.5;
      }
      ax /= Math.max(1, p.cells.length);
      ay /= Math.max(1, p.cells.length);
      const pcx = cx + (ax - 0.5) * cellPx;
      const pcy = groundY - ay * cellPx;
      const ang = toppleDir * (toppleT * 1.15 + toppleT * toppleT * 1.5);
      const dx = toppleDir * cellPx * toppleT * toppleT * 2.4;
      const dy = cellPx * toppleT * toppleT * 1.6;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - Math.max(0, toppleT - 1.05) * 2.4);
      ctx.translate(pcx + dx, pcy + dy);
      ctx.rotate(ang);
      ctx.translate(-pcx, -pcy);
      for (const [x, y] of p.cells) drawCell(x, y, p.color, false);
      ctx.restore();
    }

    if (active && !isToppling) {
      const lc = active.localCells || [];
      const landY = Number.isFinite(active.landY) ? active.landY : active.y;
      if (!active.falling) {
        for (const [lx, ly] of lc) drawCell(active.x + lx, landY + ly, active.color, true);
      }
      for (const [lx, ly] of lc) drawCell(active.x + lx, active.y + ly, active.color, false);
    }

    let cap = '';
    if (now < mg.startsAt) cap = '';
    else if (isToppling) {
      const lo = st.players.find((p) => p.id === snap.loserId);
      cap = `${lo ? lo.name : '?'} ledöntötte a tornyot!`;
    } else if (active) {
      const p = st.players.find((x) => x.id === active.playerId);
      if (p) cap = `${p.name} rak`;
    } else if (now >= mg.startsAt) {
      cap = 'Következő blokk…';
    }
    if (cap) {
      ctx.save();
      ctx.font = '800 25px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tw = ctx.measureText(cap).width;
      ctx.fillStyle = 'rgba(5,8,22,0.62)';
      roundRect(ctx, cx - tw / 2 - 18, groundY + 28, tw + 36, 38, 19);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      if (active && !isToppling) {
        const p = st.players.find((x) => x.id === active.playerId);
        ctx.fillStyle = (p && COLORS[p.colorIndex]) || '#f8fafc';
      }
      ctx.fillText(cap, cx, groundY + 48);
      ctx.restore();
    }
    drawCountdownOverlay(ctx, W, H, now, mg.startsAt);
  }

  function buildArenaFor(st, mg) {
    if (mg.type === 'mash') buildMashArena(st, mg);
    else if (mg.type === 'timing') buildTimingArena(st, mg);
    else if (mg.type === 'color') buildColorArena(st, mg);
    else if (mg.type === 'tilt') buildTiltArena(st, mg);
    else if (mg.type === 'reaction') buildReactionArena(st, mg);
    else if (mg.type === 'beat') buildBeatArena(st, mg);
    else if (mg.type === 'mole') buildMoleArena(st, mg);
    else if (mg.type === 'gesture') buildGestureArena(st, mg);
    else if (mg.type === 'catch') buildCatchArena(st, mg);
    else if (mg.type === 'bumper' || mg.type === 'brawl') buildBumperArena(st, mg);
    else if (mg.type === 'flag') buildFlagArena(st, mg);
    else if (mg.type === 'potato') buildPotatoArena(st, mg);
    else if (mg.type === 'tipsy') buildTipsyArena(st, mg);
    else if (mg.type === 'bag') buildBagArena(st, mg);
    else if (mg.type === 'tug') buildTugArena(st, mg);
    else if (mg.type === 'bulb') buildBulbArena(st, mg);
    else if (mg.type === 'rocket') buildRocketArena(st, mg);
    else if (mg.type === 'relay') buildRelayArena(st, mg);
    else if (mg.type === 'heist') buildHeistArena(st, mg);
    else if (mg.type === 'tower') buildTowerArena(st, mg);
  }

  function renderMinigame(st) {
    const mg = st.minigame;
    const sceneEl = $('mg-scene');
    if (sceneEl && window.PMScenes) window.PMScenes.mount(sceneEl, mg.type);
    syncTutorial(mg);
    $('mg-name').textContent = mg.name;
    const introEl = $('mg-intro');
    if (mg.intro) {
      if (mgKey !== null || arena || arenaEl.firstChild) {
        clearArena();
        mgKey = null;
        resetMgEvents();
      }
      introEl.classList.remove('hidden');
      const il = $('mg-intro-label');
      if (il) il.textContent = mg.formatLabel ? `Következik · ${mg.formatLabel}` : 'Következik';
      $('mg-intro-name').textContent = mg.name;
      $('mg-timer-text').textContent = '';
      $('mg-timer-fill').style.width = '0%';
      return;
    }
    const key = `${mg.type}:${mg.startsAt}`;
    if (mgKey === key) return;
    clearArena();
    resetMgEvents();
    mgKey = key;
    buildArenaFor(st, mg);
    if (mg.startsAt && serverNow() < mg.startsAt) {
      introEl.classList.remove('hidden');
      const il = $('mg-intro-label');
      if (il) il.textContent = 'Készülj!';
      $('mg-intro-name').textContent = mg.name;
    } else {
      introEl.classList.add('hidden');
    }
  }

  /* ---------- socket events ---------- */

  socket.on('mg:progress', (d) => {
    syncClock(d.serverNow);
    mashCounts = d.counts || {};
    if (mgKey && (mgKey.startsWith('mash:') || mgKey.startsWith('mole:'))) updateMashBars();
  });

  socket.on('mg:reactionRound', (d) => {
    syncClock(d.serverNow);
    reactionRound = d;
    reactionReveal = null;
    if (mgKey && mgKey.startsWith('reaction:')) {
      updateReactionResults();
      sfx('beep');
    }
  });

  socket.on('mg:reactionReveal', (d) => {
    syncClock(d.serverNow);
    reactionReveal = d;
    if (mgKey && mgKey.startsWith('reaction:')) {
      updateReactionResults();
      sfx('click');
    }
  });

  socket.on('mg:timingRound', (d) => {
    syncClock(d.serverNow);
    timingRoundData = d;
    timingRoundMs = Math.max(1, (d.endsAt || d.startsAt + 3000) - d.startsAt);
    timingRoundPerfStart = performance.now() - Math.max(0, serverNow() - d.startsAt);
    timingStops = {};
    if (mgKey && mgKey.startsWith('timing:')) updateTimingRoundUi();
  });

  socket.on('mg:timingReveal', (d) => {
    syncClock(d.serverNow);
    timingRevealData = d;
    if (mgKey && mgKey.startsWith('timing:')) {
      for (const r of d.results || []) {
        if (r.stopped) timingStops[r.playerId] = { accuracy: r.accuracy, pos: Number.isFinite(r.pos) ? r.pos : 0.5 };
      }
      updateTimingRoundUi();
      sfx('click');
    }
  });

  socket.on('mg:timingStop', (d) => {
    syncClock(d.serverNow);
    timingStops[d.playerId] = { accuracy: d.accuracy, pos: d.pos };
    if (mgKey && mgKey.startsWith('timing:')) {
      updateTimingStopVisual(d.playerId);
      sfx('click');
    }
  });

  socket.on('mg:colorRound', (d) => {
    syncClock(d.serverNow);
    colorData = d;
    colorRevealData = null;
    if (mgKey && mgKey.startsWith('color:')) {
      updateColorRoundVisual();
      sfx('beep');
    }
  });

  socket.on('mg:colorReveal', (d) => {
    syncClock(d.serverNow);
    colorRevealData = d;
    if (mgKey && mgKey.startsWith('color:')) {
      updateColorRevealVisual();
      sfx('click');
    }
  });

  socket.on('mg:snapshot', (d) => {
    syncClock(d.serverNow);
    if (snapBuf) snapBuf.push(d);
    else tiltSnap = { ...d, recvPerf: performance.now() };
  });

  socket.on('mg:flagRound', (d) => {
    syncClock(d.serverNow);
    flagRoundData = d;
    flagRevealData = null;
    if (mgKey && mgKey.startsWith('flag:')) {
      updateFlagArena();
      sfx('beep');
    }
  });

  socket.on('mg:flagReveal', (d) => {
    syncClock(d.serverNow);
    flagRevealData = d;
    if (mgKey && mgKey.startsWith('flag:')) {
      updateFlagArena();
      sfx('click');
    }
  });

  socket.on('mg:potato', (d) => {
    syncClock(d.serverNow);
    const prev = potatoData;
    potatoData = d;
    if (mgKey && mgKey.startsWith('potato:')) {
      if (prev && d.holderId && d.holderId !== prev.holderId) sfx('click');
      if (d.explosion && (!prev || !prev.explosion || prev.explosion.at !== d.explosion.at)) sfx('boom');
    }
  });

  socket.on('mg:tug', (d) => {
    syncClock(d.serverNow);
    if (tugBuf) tugBuf.push(d);
    else tugData = d;
  });

  socket.on('mg:race', (d) => {
    syncClock(d.serverNow);
    if (raceBuf) raceBuf.push(d);
    else raceData = d;
  });

  socket.on('dice:state', (d) => {
    if (!d || !Array.isArray(d.q) || d.q.length !== 4 || !window.D10) return;
    const q = d.q.map(Number);
    if (!q.every(Number.isFinite)) return;
    syncClock(d.serverNow);
    if (!state || state.phase !== 'board') return;
    const activeId = state.currentPlayerId || (state.lastMove && state.lastMove.playerId);
    if (!activeId || d.playerId !== activeId) return;
    const now = performance.now();
    if (!diceStream.playerId || diceStream.playerId !== d.playerId) {
      diceStream = { playerId: d.playerId, snaps: [], lastRecv: 0, phase: '' };
    }
    diceStream.snaps.push({ t: now, q: window.D10.qNorm(q) });
    if (diceStream.snaps.length > 28) diceStream.snaps.shift();
    while (diceStream.snaps.length > 2 && now - diceStream.snaps[0].t > 520) diceStream.snaps.shift();
    diceStream.lastRecv = now;
    diceStream.phase = d.phase || 'shake';
    if (hostDieMode === 'roll') return;
    if (d.phase === 'done') return;
    if (state.step === 'awaitRoll' && d.playerId === state.currentPlayerId) {
      hostDieMode = 'live';
      const p = state.players.find((x) => x.id === d.playerId);
      hostMountDie();
    }
  });

  socket.on('mg:heist', (d) => {
    syncClock(d.serverNow);
    if (heistBuf) heistBuf.push(d);
    else heistData = d;
  });

  socket.on('mg:bulb', (d) => {
    syncClock(d.serverNow);
    if (!d) return;
    if (d.type === 'attack') sfx('warn');
    else if (d.type === 'punch') {
      bulbPunches.push({ playerId: d.playerId, perf: performance.now() });
      if (bulbPunches.length > 24) bulbPunches.shift();
      sfx('punch');
    } else if (d.type === 'stun') sfx('stun');
  });

  socket.on('state', (st) => {
    syncClock(st.serverNow);
    const prevPhase = state ? state.phase : null;
    const prevCode = state ? state.code : null;
    if (prevCode !== st.code) {
      lastLogSoundId = 0;
      lastLobbyCount = -1;
    }
    if (st.phase === 'lobby') {
      if (prevPhase === 'lobby' && st.players.length > lastLobbyCount) {
        sfx('join');
        fxAtElement($('lobby-players'), { count: 16, colors: ['#60a5fa', '#34d399', '#fbbf24', '#f472b6', '#ffffff'], shape: 'confetti', speed: 180, gravity: 220, size: 5, life: 1.4, spin: 9 });
      }
      lastLobbyCount = st.players.length;
    }
    if (prevPhase !== st.phase) {
      if (st.phase === 'results') {
        sfx('results');
        fxConfetti();
      } else if (st.phase === 'gameover') {
        sfx('fanfare');
        fxFireworks();
      }
    }
    const lastLog = st.logs && st.logs.length ? st.logs[st.logs.length - 1] : null;
    let fxLogTexts = [];
    if (st.phase === 'board' && st.logs && st.logs.length) {
      const fresh = [];
      for (let i = st.logs.length - 1; i >= 0; i--) {
        if (st.logs[i].id <= lastLogSoundId) break;
        fresh.push(st.logs[i]);
      }
      if (fresh.length) {
        lastLogSoundId = fresh[0].id;
        fresh.reverse();
        const play = fresh.length > 3 ? fresh.slice(-3) : fresh;
        for (const lg of play) {
          boardLogSound(lg.text);
          if (!/dobott \d+-t/.test(String(lg.text || ''))) fxLogTexts.push(lg.text);
        }
      }
    }
    if (st.prompt && st.prompt.type === 'star' && !(state && state.prompt)) sfx('beep');
    if (st.phase === 'lobby') {
      if (prevPhase !== 'lobby' || prevCode !== st.code) resetBoardLocal();
    } else if (st.phase === 'board') {
      if (prevPhase !== 'board' || prevCode !== st.code) {
        localPos = {};
        for (const p of st.players) localPos[p.id] = p.pos;
        lastMoveSeq = st.lastMove ? st.lastMove.seq : -1;
      } else if (st.lastMove && st.lastMove.seq !== lastMoveSeq) {
        lastMoveSeq = st.lastMove.seq;
        const mover = st.players.find((p) => p.id === st.lastMove.playerId);
        clearBoardReveal();
        if (!st.lastMove.continuation) startDiceAnimation(st.lastMove, mover ? mover.name : '');
        animateMove(st.lastMove);
      }
    }
    state = st;
    render(st, prevPhase);
    for (const txt of fxLogTexts) fxLogBurst(txt);
  });

  function render(st, prevPhase) {
    if (st.phase === 'lobby') {
      leaveMinigame();
      renderLobby(st);
    } else if (st.phase === 'board') {
      leaveMinigame();
      renderBoard(st, prevPhase === 'results' || prevPhase === 'minigame');
    } else if (st.phase === 'minigame') {
      showScreen('minigame');
      renderMinigame(st);
    } else if (st.phase === 'results') {
      leaveMinigame();
      renderResults(st);
    } else {
      leaveMinigame();
      renderGameover(st);
    }
  }

  function frame() {
    requestAnimationFrame(frame);
    const perfNow = performance.now();
    updateFx(perfNow);
    if (!state) return;
    if (state.phase === 'board') {
      updateCamera(performance.now());
      updateHostDice(performance.now());
      const bp = $('board-prompt');
      if (bp && !bp.classList.contains('hidden')) {
        const now = serverNow();
        bp.querySelectorAll('[data-until]').forEach((el) => {
          const until = Number(el.dataset.until);
          if (!Number.isFinite(until)) return;
          const left = Math.max(1, Math.ceil((until - now) / 1000));
          const txt = String(left);
          if (el.textContent !== txt) el.textContent = txt;
        });
      }
      return;
    }
    if (state.phase === 'minigame' && state.minigame) {
      const mg = state.minigame;
      const now = serverNow();
      const el = $('mg-intro-count');
      const introEl = $('mg-intro');
      if (mg.intro) {
        const n = Math.min(6, Math.max(1, Math.ceil((mg.introEndsAt - now) / 1000)));
        if (el) el.textContent = String(n);
        if (n !== introSoundCount) {
          introSoundCount = n;
          if (n <= 3) sfx('countdown');
        }
      } else if (arena) {
        if (mg.startsAt) {
          const left = mg.startsAt - now;
          if (left > 0) {
            if (introEl) introEl.classList.remove('hidden');
            const n = Math.max(1, Math.ceil(left / 1000));
            if (el && el.textContent !== String(n)) el.textContent = String(n);
            if (n !== startSoundCount) {
              startSoundCount = n;
              if (n <= 2) sfx('countdown');
            }
          } else {
            if (introEl && !introEl.classList.contains('hidden')) introEl.classList.add('hidden');
            if (startSoundCount !== 0) {
              startSoundCount = 0;
              sfx('go');
              const cx = window.innerWidth / 2;
              const cy = window.innerHeight * 0.48;
              spawnBurst({ x: cx, y: cy, count: 26, colors: ['#35e0ff', '#ffd75e', '#ff6b81', '#ffffff'], shape: 'spark', speed: 260, gravity: 80, size: 6, life: 0.9, glow: 1 });
              fxRing(cx, cy, '#35e0ff', 90, 0.75);
            }
          }
        } else if (introEl) {
          introEl.classList.add('hidden');
        }
        if (snapBuf) {
          const s = snapBuf.sample(now);
          if (s) tiltSnap = s;
        }
        if (tugBuf) {
          const s = tugBuf.sample(now);
          if (s) tugData = s;
        }
        if (raceBuf) {
          const s = raceBuf.sample(now);
          if (s) raceData = s;
        }
        if (heistBuf) {
          const s = heistBuf.sample(now);
          if (s) heistData = s;
        }
        arena.tick(now);
      }
    }
  }
  requestAnimationFrame(frame);
})();
