(() => {
  'use strict';

  const COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#a855f7', '#f97316', '#ec4899', '#14b8a6', '#84cc16', '#06b6d4', '#a16207', '#cbd5e1'];
  const ROUND_OPTIONS = [5, 8, 10, 15];
  const STAR_GOAL_OPTIONS = [5, 10, 15, 20, 30];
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

  $('star-goal-buttons').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-star-goal]');
    if (!btn || !state || state.phase !== 'lobby') return;
    socket.emit('host:setStarGoal', { starGoal: Number(btn.dataset.starGoal) });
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
      el.innerHTML = `<div class="d10-scene host-d10-scene"><canvas class="d10-canvas host-d10-canvas"></canvas></div><span class="center-dice-label hidden" id="center-dice-label"></span>`;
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

  function setCenterDiceLabel(text) {
    const el = $('center-dice-label');
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('hidden', !text);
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
    setCenterDiceLabel('');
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
    setCenterDiceLabel('');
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
    setCenterDiceLabel(`Dobott: ${r.value}${r.bonus ? ` +${r.bonus}` : ''}`);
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
      setCenterDiceLabel(`Dobott: ${lm.dice}${lm.bonus ? ` +${lm.bonus}` : ''}`);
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
    const starMode = st.endMode === 'stars';
    setHTML(
      $('rounds-buttons'),
      ROUND_OPTIONS.map(
        (n) => `<button class="round-btn ${!starMode && st.roundsTotal === n ? 'active' : ''} ${starMode ? 'inactive-mode' : ''}" data-rounds="${n}">${n} kör</button>`
      ).join('')
    );
    setHTML(
      $('star-goal-buttons'),
      STAR_GOAL_OPTIONS.map(
        (n) => `<button class="round-btn star-goal-btn ${starMode && st.starGoal === n ? 'active' : ''} ${starMode ? '' : 'inactive-mode'}" data-star-goal="${n}">★ ${n}</button>`
      ).join('')
    );
    const active = st.players.filter((p) => p.connected).length;
    const startBtn = $('start-btn');
    startBtn.disabled = active < 2;
    startBtn.textContent = active < 2 ? 'Legalább 2 játékos kell' : 'Indítás';
  }

  function renderBoard(st, revealBoard) {
    showScreen('board');
    const leaderStars = Math.max(0, ...st.players.map((p) => p.stars || 0));
    $('board-round').textContent = st.endMode === 'stars'
      ? `${st.round}. kör · ★ ${leaderStars} / ${st.starGoal}`
      : `${st.round} / ${st.roundsTotal}. kör`;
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
    const reasonEl = $('winner-reason');
    if (reasonEl) {
      const reason = st.endReason === 'stars'
        ? `Csillagcél teljesítve: ★ ${st.starGoal}`
        : st.endReason === 'rounds'
          ? `${st.roundsTotal} kör vége`
          : '';
      reasonEl.textContent = reason;
      reasonEl.classList.toggle('hidden', !reason);
    }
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
    const mem = { disp: {}, prev: {}, dust: [], phase: {} };
    setupCanvasArena(mg, (now, ctx, canvas) => drawMash(now, ctx, canvas, st, mg, mem));
  }

  function drawMash(now, ctx, canvas, st, mg, mem) {
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);
    const players = st.players;
    const n = Math.max(1, players.length);
    const cols = n <= 4 ? 1 : 2;
    const rows = Math.ceil(n / cols);
    const gap = 12;
    const padX = 16;
    const padY = 10;
    const laneW = (W - padX * 2 - gap * (cols - 1)) / cols;
    let laneH = (H - padY * 2 - gap * (rows - 1)) / rows;
    let offsetY = padY;
    if (rows <= 2 && laneH > 200) {
      laneH = 200;
      offsetY = (H - (rows * laneH + gap * (rows - 1))) / 2;
    }
    let maxCount = 1;
    for (const p of players) maxCount = Math.max(maxCount, mashCounts[p.id] || 0);
    const denom = Math.max(90, maxCount * 1.08);
    const live = now >= mg.startsAt && now <= mg.startsAt + mg.duration;
    const dt = mem.lastNow ? Math.min(0.25, Math.max(0, (now - mem.lastNow) / 1000)) : 0.016;
    mem.lastNow = now;
    const smoothK = 1 - Math.exp(-dt * 11);

    players.forEach((p, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x0 = padX + col * (laneW + gap);
      const y0 = offsetY + row * (laneH + gap);
      const color = COLORS[p.colorIndex] || '#888';
      const count = mashCounts[p.id] || 0;
      const target = live ? Math.min(1, count / denom) : 0;
      if (mem.disp[p.id] === undefined) mem.disp[p.id] = target;
      mem.disp[p.id] += (target - mem.disp[p.id]) * smoothK;
      if (Math.abs(target - mem.disp[p.id]) < 0.001) mem.disp[p.id] = target;
      const prev = mem.prev[p.id];
      const runnerX = x0 + 132 + mem.disp[p.id] * (laneW - 210);
      if (prev !== undefined && count > prev && live) {
        for (let k = 0; k < 5; k++) {
          mem.dust.push({
            x: runnerX - 12 + (Math.random() - 0.5) * 14,
            y: y0 + laneH * 0.62,
            vx: -30 - Math.random() * 50,
            vy: -20 - Math.random() * 30,
            born: now,
            life: 380 + Math.random() * 240,
            size: 3 + Math.random() * 4,
            color,
          });
        }
      }
      mem.prev[p.id] = count;

      ctx.save();
      roundRect(ctx, x0, y0, laneW, laneH, 18);
      ctx.fillStyle = 'rgba(8,13,32,0.72)';
      ctx.fill();
      const lg = ctx.createLinearGradient(x0, y0, x0 + laneW, y0);
      lg.addColorStop(0, `${color}26`);
      lg.addColorStop(1, `${color}0d`);
      ctx.fillStyle = lg;
      ctx.fill();
      ctx.strokeStyle = `${color}88`;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      const trackY = y0 + laneH * 0.6;
      const trackX0 = x0 + 118;
      const trackX1 = x0 + laneW - 46;
      const trackW = Math.max(40, trackX1 - trackX0);
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = Math.max(6, laneH * 0.06);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(trackX0, trackY + 14);
      ctx.lineTo(trackX1, trackY + 14);
      ctx.stroke();
      ctx.setLineDash([10, 14]);
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(trackX0, trackY + 14);
      ctx.lineTo(trackX1, trackY + 14);
      ctx.stroke();
      ctx.restore();

      const finW = 18;
      const finH = Math.max(34, laneH * 0.42);
      const fx = trackX1 + 10;
      for (let cy = 0; cy < 9; cy++) {
        for (let cx = 0; cx < 2; cx++) {
          ctx.fillStyle = (cx + cy) % 2 ? '#f8fafc' : '#0f172a';
          ctx.fillRect(fx + cx * (finW / 2), trackY + 14 - finH + cy * (finH / 9), finW / 2, finH / 9);
        }
      }

      ctx.save();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x0 + 24, y0 + 23, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      drawPill(ctx, truncateName(p.name, Math.max(4, Math.floor((laneW - 200) / 9))), x0 + 36, y0 + 23, {
        bg: 'rgba(5,8,22,0.55)',
        font: '800 16px system-ui, sans-serif',
        h: 28,
      });
      drawPill(ctx, String(count), x0 + laneW - 12, y0 + 23, {
        align: 'right',
        bg: `${color}33`,
        border: color,
        fg: '#ffffff',
        font: '900 20px system-ui, sans-serif',
        h: 32,
        padX: 14,
      });

      const r = Math.min(25, Math.max(13, laneH * 0.19));
      const phase = (now / 1000) * (7 + Math.min(17, (count / Math.max(1, maxCount)) * 16));
      const speed = target - mem.disp[p.id];
      const bob = Math.abs(Math.sin(phase)) * 2.4 - Math.min(8, Math.abs(speed) * 50);
      const rx = runnerX;
      const ry = trackY - r * 0.18;
      for (let s = 0; s < 3; s++) {
        ctx.strokeStyle = `rgba(255,255,255,${0.26 - s * 0.06})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(rx - r * (1.6 + s * 0.5), ry - r * (0.45 - s * 0.25));
        ctx.lineTo(rx - r * (2.6 + s * 0.6), ry - r * (0.45 - s * 0.25));
        ctx.stroke();
      }
      const isLeader = count > 0 && count >= maxCount;
      drawBean(ctx, rx, ry + bob, r, color, {
        phase,
        run: true,
        look: 1,
        arms: 'wide',
        squash: 0.05 + Math.min(0.08, Math.abs(speed) * 2),
        sweat: true,
        crown: isLeader,
      });
      if (live && isLeader) {
        const pulse = 0.5 + 0.5 * Math.sin(now / 140);
        ctx.save();
        ctx.globalAlpha = 0.35 + pulse * 0.35;
        ctx.strokeStyle = '#ffd75e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(rx, trackY + 14, r * 1.25, r * 0.35, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    });

    mem.dust = mem.dust.filter((d) => now - d.born < d.life);
    for (const d of mem.dust) {
      const k = 1 - (now - d.born) / d.life;
      const dt = (now - d.born) / 1000;
      ctx.save();
      ctx.globalAlpha = Math.max(0, k) * 0.65;
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.arc(d.x + d.vx * dt, d.y + d.vy * dt + 40 * dt * dt, d.size * (0.6 + (1 - k) * 0.8), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    drawCountdownOverlay(ctx, W, H, now, mg.startsAt);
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
    const mem = { prev: {}, bursts: {} };
    setupRawCanvas((now, ctx, canvas) => {
      const d = timingRoundData;
      if (!d) {
        setMGTimer(now, mg.startsAt, mg.startsAt);
      } else if (now <= d.endsAt) {
        setMGTimer(now, d.startsAt, d.endsAt);
      } else {
        $('mg-timer-text').textContent = 'Eredmény…';
        $('mg-timer-fill').style.width = '0%';
      }
      drawTiming(now, ctx, canvas, st, mg, d, mem);
    });
  }

  function drawTiming(now, ctx, canvas, st, mg, d, mem) {
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);
    const players = st.players;
    const n = Math.max(1, players.length);
    const cols = n <= 4 ? 1 : 2;
    const rows = Math.ceil(n / cols);
    const gap = 12;
    const padX = 18;
    const padTop = 54;
    const padBottom = 12;
    const rowW = (W - padX * 2 - gap * (cols - 1)) / cols;
    const rowH = (H - padTop - padBottom - gap * (rows - 1)) / rows;
    const elapsed = performance.now() - timingRoundPerfStart;
    const period = (d && d.period) || 1800;
    if (d) {
      drawPill(ctx, `${d.round} / ${d.totalRounds}. kör`, W / 2, 26, {
        align: 'center',
        bg: 'rgba(5,8,22,0.72)',
        border: 'rgba(255,215,94,0.55)',
        fg: '#ffd75e',
        font: '900 17px system-ui, sans-serif',
        h: 32,
        padX: 16,
      });
    }

    players.forEach((p, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x0 = padX + col * (rowW + gap);
      const y0 = padTop + row * (rowH + gap);
      const color = COLORS[p.colorIndex] || '#888';
      const stop = timingStops[p.id];
      const hasRound = !!d;
      let pos = 0;
      if (stop) pos = stop.pos;
      else if (hasRound) {
        if (elapsed < 0) pos = 0;
        else if (elapsed > timingRoundMs) pos = 1;
        else pos = triPos(elapsed, period);
      }
      const key = stop && d ? `${d.round}:${stop.pos}:${stop.accuracy}` : '';
      if (stop && key !== mem.prev[p.id]) {
        mem.prev[p.id] = key;
        mem.bursts[p.id] = { born: now, accuracy: stop.accuracy };
      } else if (!stop && mem.prev[p.id] !== '') {
        mem.prev[p.id] = '';
        delete mem.bursts[p.id];
      }

      ctx.save();
      roundRect(ctx, x0, y0, rowW, rowH, 18);
      const bg = ctx.createLinearGradient(x0, y0, x0 + rowW, y0 + rowH);
      bg.addColorStop(0, 'rgba(15,23,48,0.88)');
      bg.addColorStop(1, 'rgba(8,13,32,0.84)');
      ctx.fillStyle = bg;
      ctx.fill();
      const acc = stop ? stop.accuracy : null;
      ctx.strokeStyle = stop ? (acc >= 80 ? '#34d399' : acc >= 50 ? '#ffd75e' : '#ff6b81') : `${color}77`;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.restore();

      const r = Math.min(25, Math.max(13, rowH * 0.21));
      drawBean(ctx, x0 + 40, y0 + rowH * 0.5, r, color, {
        happy: maybeStoppedHappy(stop),
        dizzy: !!(stop && stop.accuracy < 45),
        look: 1,
        arms: stop ? 'up' : 'wide',
        phase: now / 130,
        bob: stop ? Math.sin(now / 180) * 2 : 0,
      });
      const maxChars = Math.max(4, Math.floor((rowW * 0.28) / 9));
      drawPill(ctx, truncateName(p.name, maxChars), x0 + 70, y0 + 26, {
        bg: `${color}33`,
        fg: '#f8fafc',
        font: '800 16px system-ui, sans-serif',
        h: 28,
      });

      const trackX0 = x0 + 76;
      const trackX1 = x0 + rowW - 86;
      const trackW = Math.max(60, trackX1 - trackX0);
      const trackY = y0 + rowH * 0.62;
      const zoneL = trackX0 + (mg.targetCenter - mg.targetHalf) * trackW;
      const zoneW = mg.targetHalf * 2 * trackW;

      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = Math.max(8, rowH * 0.08);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(trackX0, trackY);
      ctx.lineTo(trackX1, trackY);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 2;
      for (let k = 0; k <= 10; k++) {
        const tx = trackX0 + (trackW * k) / 10;
        ctx.beginPath();
        ctx.moveTo(tx, trackY - 9);
        ctx.lineTo(tx, trackY + 9);
        ctx.stroke();
      }
      const pulse = 0.5 + 0.5 * Math.sin(now / 180);
      ctx.save();
      ctx.shadowColor = 'rgba(255,215,94,0.75)';
      ctx.shadowBlur = 14 + pulse * 10;
      const zg = ctx.createLinearGradient(zoneL, 0, zoneL + zoneW, 0);
      zg.addColorStop(0, 'rgba(255,215,94,0.28)');
      zg.addColorStop(0.5, 'rgba(255,215,94,0.5)');
      zg.addColorStop(1, 'rgba(255,215,94,0.28)');
      ctx.fillStyle = zg;
      roundRect(ctx, zoneL, trackY - 18, zoneW, 36, 12);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = `rgba(255,215,94,${0.7 + pulse * 0.3})`;
      ctx.lineWidth = 2.4;
      roundRect(ctx, zoneL, trackY - 18, zoneW, 36, 12);
      ctx.stroke();
      ctx.fillStyle = '#ffd75e';
      ctx.beginPath();
      ctx.arc(trackX0 + zoneL - trackX0 + zoneW / 2, trackY, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const mx = trackX0 + Math.max(0, Math.min(1, pos)) * trackW;
      const my = trackY - 12;
      if (hasRound) {
        if (!stop) {
          for (let s = 0; s < 2; s++) {
            ctx.strokeStyle = `rgba(255,255,255,${0.3 - s * 0.1})`;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(mx - r * (1.2 + s * 0.4), my - r * 0.3);
            ctx.lineTo(mx - r * (2.2 + s * 0.5), my - r * 0.3);
            ctx.stroke();
          }
        }
        drawBean(ctx, mx, my, r * 0.92, color, {
          phase: now / 90,
          run: !stop,
          look: 1,
          happy: maybeStoppedHappy(stop),
          dizzy: !!(stop && stop.accuracy < 45),
          panic: !stop && elapsed > timingRoundMs * 0.75,
          bob: stop ? 0 : Math.abs(Math.sin(now / 100)) * 2,
        });
      }

      const burst = mem.bursts[p.id];
      if (stop && burst) {
        const age = now - burst.born;
        if (age < 650) {
          const k = age / 650;
          ctx.save();
          ctx.globalAlpha = 1 - k;
          ctx.strokeStyle = burst.accuracy >= 80 ? '#34d399' : burst.accuracy >= 50 ? '#ffd75e' : '#ff6b81';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(mx, my, r * (1.3 + k * 2.2), 0, Math.PI * 2);
          ctx.stroke();
          for (let s = 0; s < 8; s++) {
            const a = (s / 8) * Math.PI * 2 + burst.born;
            const rad = r * (1.5 + k * 2.6);
            ctx.fillStyle = s % 2 ? '#ffd75e' : '#ffffff';
            ctx.beginPath();
            ctx.arc(mx + Math.cos(a) * rad, my + Math.sin(a) * rad, 3.2 * (1 - k), 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      if (stop) {
        const good = stop.accuracy >= 80;
        const ok = stop.accuracy >= 50;
        const col = good ? '#34d399' : ok ? '#ffd75e' : '#ff6b81';
        drawPill(ctx, `${stop.accuracy}%`, x0 + rowW - 14, y0 + 28, {
          align: 'right',
          bg: `${col}26`,
          border: col,
          fg: col,
          font: '900 20px system-ui, sans-serif',
          h: 34,
          padX: 14,
        });
        if (good) {
          for (let s = 0; s < 3; s++) {
            const tw = 0.5 + 0.5 * Math.sin(now / 160 + s * 2);
            ctx.save();
            ctx.globalAlpha = 0.5 + tw * 0.5;
            ctx.fillStyle = '#ffd75e';
            drawStar(ctx, x0 + 56 + s * 16, y0 + rowH - 20, 5 + tw * 2, 4);
            ctx.fill();
            ctx.restore();
          }
        }
      } else if (hasRound) {
        drawPill(ctx, '…', x0 + rowW - 14, y0 + 28, {
          align: 'right',
          bg: 'rgba(255,255,255,0.08)',
          fg: '#94a3c8',
          font: '900 18px system-ui, sans-serif',
          h: 30,
          padX: 14,
        });
      }
    });
    drawCountdownOverlay(ctx, W, H, now, mg.startsAt);
  }

  function maybeStoppedHappy(stop) {
    return !!(stop && stop.accuracy >= 50);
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
        <div class="color-splashes" id="color-splashes" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
        <div id="color-swatch" class="color-swatch">
          <div class="color-swatch-shine"></div>
          <div id="color-name" class="color-name">Készülj…</div>
          <div id="color-round-label" class="color-round-label">${mg.totalRounds} szín</div>
          <div class="color-drips" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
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
    sw.style.setProperty('--c', colorData.target.hex);
    const splashes = $('color-splashes');
    if (splashes) splashes.style.setProperty('--c', colorData.target.hex);
    $('color-name').textContent = colorData.target.name;
    $('color-round-label').textContent = `${colorData.round} / ${colorData.totalRounds}`;
    const rev = $('color-reveal');
    if (rev) rev.innerHTML = '';
    sw.classList.remove('flash');
    void sw.offsetWidth;
    sw.classList.add('flash');
  }

  function updateColorRevealVisual() {
    if (!colorRevealData) return;
    const el = $('color-reveal');
    if (!el) return;
    const chips = (colorRevealData.correctIds || [])
      .map((id) => {
        const p = state && state.players.find((x) => x.id === id);
        if (!p) return '';
        const c = COLORS[p.colorIndex] || '#888';
        return `<span class="color-answer-chip"><span class="dot" style="background:${c}"></span>${esc(p.name)}</span>`;
      })
      .filter(Boolean)
      .join('');
    el.innerHTML = `<span class="color-reveal-label">Helyes: ${esc(colorRevealData.target.name)}</span><span class="color-answer-chips">${chips || '<span class="color-answer-chip muted">senki</span>'}</span>`;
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

  function hash01(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  function drawPill(ctx, text, x, y, opts) {
    opts = opts || {};
    const font = opts.font || '800 15px system-ui, sans-serif';
    ctx.save();
    ctx.font = font;
    const padX = opts.padX == null ? 11 : opts.padX;
    const h = opts.h || 27;
    const w = opts.w || ctx.measureText(text).width + padX * 2;
    const bx = opts.align === 'center' ? x - w / 2 : opts.align === 'right' ? x - w : x;
    ctx.fillStyle = opts.bg || 'rgba(5,8,22,0.72)';
    roundRect(ctx, bx, y - h / 2, w, h, h / 2);
    ctx.fill();
    if (opts.border) {
      ctx.strokeStyle = opts.border;
      ctx.lineWidth = opts.borderW || 1.6;
      ctx.stroke();
    }
    ctx.fillStyle = opts.fg || '#f4f6ff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + w / 2, y + 1);
    ctx.restore();
    return w;
  }

  function drawHeart(ctx, x, y, r, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(0, r * 0.85);
    ctx.bezierCurveTo(-r * 1.35, -r * 0.1, -r * 0.62, -r * 1.08, 0, -r * 0.32);
    ctx.bezierCurveTo(r * 0.62, -r * 1.08, r * 1.35, -r * 0.1, 0, r * 0.85);
    ctx.closePath();
    ctx.fillStyle = color || '#ff5b6e';
    ctx.fill();
    ctx.restore();
  }

  function drawBean(ctx, x, y, r, color, opts) {
    opts = opts || {};
    const bob = opts.bob || 0;
    const look = opts.look || 0;
    const phase = opts.phase || 0;
    const squash = opts.squash || 0;
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.save();
    ctx.globalAlpha *= 0.28;
    ctx.fillStyle = '#020617';
    ctx.beginPath();
    ctx.ellipse(0, r * 1.12, r * 0.84, r * 0.25, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (!opts.noLegs) {
      ctx.strokeStyle = opts.legColor || '#dbe4ff';
      ctx.lineWidth = Math.max(2.4, r * 0.18);
      ctx.lineCap = 'round';
      const swing = Math.sin(phase) * r * (opts.run ? 0.42 : 0.18);
      ctx.beginPath();
      ctx.moveTo(-r * 0.32, r * 0.7);
      ctx.lineTo(-r * 0.32 + swing, r * 1.08);
      ctx.moveTo(r * 0.32, r * 0.7);
      ctx.lineTo(r * 0.32 - swing, r * 1.08);
      ctx.stroke();
    }
    if (opts.arms) {
      ctx.strokeStyle = opts.armColor || color;
      ctx.lineWidth = Math.max(2.4, r * 0.18);
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (opts.arms === 'up') {
        ctx.moveTo(-r * 0.82, 0);
        ctx.lineTo(-r * 1.08, -r * 0.82);
        ctx.moveTo(r * 0.82, 0);
        ctx.lineTo(r * 1.08, -r * 0.82);
      } else if (opts.arms === 'wide') {
        ctx.moveTo(-r * 0.84, r * 0.08);
        ctx.lineTo(-r * 1.42, r * 0.22 - Math.sin(phase) * r * 0.12);
        ctx.moveTo(r * 0.84, r * 0.08);
        ctx.lineTo(r * 1.42, r * 0.22 + Math.sin(phase) * r * 0.12);
      } else {
        ctx.moveTo(-r * 0.84, r * 0.06);
        ctx.lineTo(-r * 1.26, r * 0.3);
        ctx.moveTo(r * 0.84, r * 0.06);
        ctx.lineTo(r * 1.26, r * 0.3);
      }
      ctx.stroke();
    }
    ctx.save();
    ctx.scale(1 - squash * 0.12, 1 + squash * 0.1);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.clip();
    const shade = ctx.createLinearGradient(0, -r, 0, r);
    shade.addColorStop(0.45, 'rgba(255,255,255,0)');
    shade.addColorStop(1, 'rgba(2,6,23,0.38)');
    ctx.fillStyle = shade;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.34, -r * 0.42, r * 0.3, r * 0.18, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = opts.outline || 'rgba(255,255,255,0.85)';
    ctx.lineWidth = Math.max(2, r * 0.1);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    if (opts.mask) {
      ctx.fillStyle = '#0f172a';
      roundRect(ctx, -r * 0.9, -r * 0.36, r * 1.8, r * 0.52, r * 0.22);
      ctx.fill();
    }
    const eyeY = -r * 0.12;
    const eyeX = r * 0.33;
    const er = r * 0.21;
    for (const side of [-1, 1]) {
      const cx = side * eyeX + look * r * 0.08;
      if (opts.dizzy) {
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = Math.max(2, r * 0.09);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - er * 0.7, eyeY - er * 0.7);
        ctx.lineTo(cx + er * 0.7, eyeY + er * 0.7);
        ctx.moveTo(cx + er * 0.7, eyeY - er * 0.7);
        ctx.lineTo(cx - er * 0.7, eyeY + er * 0.7);
        ctx.stroke();
      } else if (opts.happy) {
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = Math.max(2, r * 0.09);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cx, eyeY + er * 0.2, er * 0.75, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(cx, eyeY, er, er * 1.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(cx + look * er * 0.35, eyeY + er * 0.15, er * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx + look * er * 0.35 - er * 0.18, eyeY - er * 0.05, er * 0.18, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (opts.sweat) {
      ctx.fillStyle = '#93c5fd';
      ctx.beginPath();
      ctx.ellipse(r * 0.78, -r * 0.58, r * 0.11, r * 0.19, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = Math.max(1.8, r * 0.075);
    ctx.lineCap = 'round';
    if (opts.panic) {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.4, r * 0.17, r * 0.23, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (opts.grin) {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(0, r * 0.22, r * 0.3, 0, Math.PI);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, r * 0.27, r * 0.15, 0, Math.PI);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, r * 0.22, r * 0.24, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
    if (opts.hat) {
      ctx.fillStyle = opts.hat;
      roundRect(ctx, -r * 0.7, -r * 1.08, r * 1.4, r * 0.38, r * 0.17);
      ctx.fill();
      roundRect(ctx, -r * 0.86, -r * 0.82, r * 1.72, r * 0.18, r * 0.09);
      ctx.fill();
    }
    if (opts.crown) {
      ctx.fillStyle = '#ffd75e';
      ctx.beginPath();
      ctx.moveTo(-r * 0.5, -r * 0.95);
      ctx.lineTo(-r * 0.55, -r * 1.45);
      ctx.lineTo(-r * 0.25, -r * 1.16);
      ctx.lineTo(0, -r * 1.56);
      ctx.lineTo(r * 0.25, -r * 1.16);
      ctx.lineTo(r * 0.55, -r * 1.45);
      ctx.lineTo(r * 0.5, -r * 0.95);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  }

  function drawTurtle(ctx, x, y, r, color, opts) {
    opts = opts || {};
    const tilt = opts.tilt || 0;
    const bob = opts.bob || 0;
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.rotate(tilt);
    ctx.fillStyle = 'rgba(2,6,23,0.28)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.55, r * 1.15, r * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#86efac';
    for (const [fx, fy, rot] of [
      [-r * 0.68, -r * 0.08, 0.5],
      [-r * 0.52, r * 0.42, 0.5],
      [r * 0.68, -r * 0.08, -0.5],
      [r * 0.52, r * 0.42, -0.5],
    ]) {
      ctx.beginPath();
      ctx.ellipse(fx, fy, r * 0.27, r * 0.15, rot, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = Math.max(2, r * 0.1);
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 0.82, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = 'rgba(15,23,42,0.32)';
    ctx.lineWidth = Math.max(1.5, r * 0.07);
    ctx.beginPath();
    ctx.moveTo(-r * 0.52, -r * 0.26);
    ctx.lineTo(0, 0);
    ctx.lineTo(r * 0.52, -r * 0.26);
    ctx.moveTo(0, 0);
    ctx.lineTo(0, r * 0.62);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.24)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.3, -r * 0.35, r * 0.3, r * 0.16, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    const hx = r * 1.02;
    const hy = -r * 0.1;
    ctx.fillStyle = '#86efac';
    ctx.beginPath();
    ctx.arc(hx, hy, r * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = Math.max(1.5, r * 0.07);
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(hx + r * 0.1, hy - r * 0.08, r * 0.07, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(hx - r * 0.06, hy - r * 0.08, r * 0.055, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = Math.max(1.2, r * 0.05);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(hx + r * 0.08, hy + r * 0.06, r * 0.12, 0.1 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
    ctx.restore();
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
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#f4f6ff';
      ctx.font = '800 18px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const maxChars = Math.max(3, Math.floor((laneW - 56) / 10));
      ctx.fillText(truncateName(p.name, maxChars), x0 + 38, 24);
      const lives = lane ? lane.lives : c.maxLives;
      const dodged = lane ? lane.dodged : 0;
      const maxLives = c.maxLives || 3;
      for (let k = 0; k < maxLives; k++) {
        drawHeart(ctx, x0 + 22 + k * 20, 49, 7.5, k < lives ? '#ff5b6e' : 'rgba(255,255,255,0.16)');
      }
      drawPill(ctx, `✦ ${dodged}`, x0 + 30 + maxLives * 20, 48, {
        bg: 'rgba(255,255,255,0.08)',
        fg: '#ffd75e',
        font: '800 13px system-ui, sans-serif',
        h: 23,
        padX: 9,
      });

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
        const ow = Math.max(24, c.obsW * innerW * 0.9);
        const cx = x0 + pad + o.x * innerW;
        const cy = laneTop + y * laneH + ow * 0.45;
        ctx.save();
        const tail = ctx.createLinearGradient(cx, cy - ow * 2.4, cx, cy);
        tail.addColorStop(0, 'rgba(255,90,80,0)');
        tail.addColorStop(1, 'rgba(255,90,80,0.45)');
        ctx.fillStyle = tail;
        ctx.beginPath();
        ctx.moveTo(cx - ow * 0.22, cy - ow * 0.12);
        ctx.lineTo(cx, cy - ow * 2.6);
        ctx.lineTo(cx + ow * 0.22, cy - ow * 0.12);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ff9a5c';
        for (let s = 0; s < 8; s++) {
          const a = (s / 8) * Math.PI * 2 + now / 520;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * ow * 0.34, cy + Math.sin(a) * ow * 0.34);
          ctx.lineTo(cx + Math.cos(a + 0.24) * ow * 0.58, cy + Math.sin(a + 0.24) * ow * 0.58);
          ctx.lineTo(cx + Math.cos(a + 0.48) * ow * 0.34, cy + Math.sin(a + 0.48) * ow * 0.34);
          ctx.closePath();
          ctx.fill();
        }
        const gr = ctx.createRadialGradient(cx - ow * 0.12, cy - ow * 0.14, 2, cx, cy, ow * 0.4);
        gr.addColorStop(0, '#ffe0b8');
        gr.addColorStop(0.42, '#ff6b4a');
        gr.addColorStop(1, '#7f1d1d');
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.arc(cx, cy, ow * 0.38, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(cx - ow * 0.13, cy - ow * 0.04, ow * 0.085, 0, Math.PI * 2);
        ctx.arc(cx + ow * 0.13, cy - ow * 0.04, ow * 0.085, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1b1233';
        ctx.beginPath();
        ctx.arc(cx - ow * 0.13, cy - ow * 0.02, ow * 0.042, 0, Math.PI * 2);
        ctx.arc(cx + ow * 0.13, cy - ow * 0.02, ow * 0.042, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#1b1233';
        ctx.lineWidth = Math.max(2, ow * 0.04);
        ctx.beginPath();
        ctx.moveTo(cx - ow * 0.2, cy - ow * 0.17);
        ctx.lineTo(cx - ow * 0.06, cy - ow * 0.1);
        ctx.moveTo(cx + ow * 0.2, cy - ow * 0.17);
        ctx.lineTo(cx + ow * 0.06, cy - ow * 0.1);
        ctx.stroke();
        ctx.restore();
      }

      const invuln = snap.invuln ? snap.invuln[p.id] : false;
      const blink = invuln ? 0.45 + 0.5 * Math.abs(Math.sin(now / 60)) : 1;
      const px = x0 + pad + lane.x * innerW;
      const py = laneTop + c.playerY * laneH;
      const pr = Math.max(10, c.dotR * innerW);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate((lane.x - 0.5) * 0.32);
      const fl = 0.75 + 0.25 * Math.sin(now / 45);
      const flame = ctx.createLinearGradient(0, pr * 0.7, 0, pr * 2.4);
      flame.addColorStop(0, 'rgba(255,215,94,0.95)');
      flame.addColorStop(0.5, 'rgba(255,122,168,0.75)');
      flame.addColorStop(1, 'rgba(53,224,255,0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-pr * 0.38, pr * 0.65);
      ctx.quadraticCurveTo(-pr * 0.12, pr * 1.5 * fl, 0, pr * 2.2 * fl);
      ctx.quadraticCurveTo(pr * 0.12, pr * 1.5 * fl, pr * 0.38, pr * 0.65);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#334155';
      roundRect(ctx, -pr * 0.55, pr * 0.03, pr * 1.1, pr * 0.62, pr * 0.22);
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.globalAlpha = blink;
      drawBean(ctx, 0, 0, pr, color, {
        phase: now / 95,
        arms: 'up',
        panic: true,
        look: 0,
        outline: invuln ? '#ffd75e' : 'rgba(255,255,255,0.9)',
      });
      ctx.restore();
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
    const mem = { goRound: 0, goBorn: 0 };
    setupRawCanvas((now, ctx, canvas) => {
      const tt = $('mg-timer-text');
      if (tt) tt.textContent = '';
      const tf = $('mg-timer-fill');
      if (tf) tf.style.width = '0%';
      drawReaction(now, ctx, canvas, st, mg, mem);
    });
  }

  function drawReaction(now, ctx, canvas, st, mg, mem) {
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);
    const rr = reactionRound;
    const rv = reactionReveal;
    const total = (rr && rr.total) || mg.totalRounds || 10;
    let phase = 'prep';
    if (rr) {
      if (now < rr.signalAt) phase = 'wait';
      else if (now <= rr.windowEnd) phase = 'go';
      else phase = 'done';
    }
    if (phase === 'go' && mem.goRound !== rr.round) {
      mem.goRound = rr.round;
      mem.goBorn = now;
      sfx('go');
    }
    if (!rr || phase !== 'go') {
      if (!rr) mem.goRound = 0;
    }
    const cx = W / 2;
    const cy = H * 0.42;
    const R = Math.min(W * 0.18, H * 0.25);

    if (phase === 'go') {
      const glow = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, Math.max(W, H) * 0.75);
      glow.addColorStop(0, 'rgba(52,211,153,0.34)');
      glow.addColorStop(0.45, 'rgba(52,211,153,0.1)');
      glow.addColorStop(1, 'rgba(52,211,153,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);
      const spins = now / 900;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(spins);
      for (let i = 0; i < 16; i++) {
        ctx.rotate((Math.PI * 2) / 16);
        ctx.fillStyle = `rgba(125,255,196,${i % 2 ? 0.16 : 0.09})`;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(R * 4.2, -R * 0.22);
        ctx.lineTo(R * 4.2, R * 0.22);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    } else if (phase === 'wait') {
      const pulse = 0.5 + 0.5 * Math.sin(now / 180);
      const glow = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * 3.2);
      glow.addColorStop(0, `rgba(255,183,77,${0.18 + pulse * 0.12})`);
      glow.addColorStop(1, 'rgba(255,183,77,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);
    }

    if (rr) {
      drawPill(ctx, `${rr.round} / ${total}. kör`, W / 2, 26, {
        align: 'center',
        bg: 'rgba(5,8,22,0.72)',
        border: 'rgba(255,255,255,0.18)',
        fg: '#f4f6ff',
        font: '900 17px system-ui, sans-serif',
        h: 32,
        padX: 16,
      });
    }

    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#0b1228';
    ctx.beginPath();
    ctx.arc(0, 0, R * 1.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = phase === 'go' ? '#7dffc4' : phase === 'wait' ? '#ffb347' : '#64748b';
    ctx.lineWidth = 10;
    if (phase === 'go') {
      ctx.shadowColor = '#34d399';
      ctx.shadowBlur = 42;
    } else if (phase === 'wait') {
      ctx.shadowColor = '#ffb347';
      ctx.shadowBlur = 24;
    }
    ctx.beginPath();
    ctx.arc(0, 0, R * 1.12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    roundRect(ctx, -R * 0.38, -R * 1.5, R * 0.76, R * 0.42, R * 0.12);
    ctx.fillStyle = '#1e293b';
    ctx.fill();
    const lamp = ctx.createRadialGradient(-R * 0.25, -R * 0.3, R * 0.1, 0, 0, R);
    if (phase === 'go') {
      lamp.addColorStop(0, '#f0fff7');
      lamp.addColorStop(0.35, '#7dffc4');
      lamp.addColorStop(1, '#15803d');
    } else if (phase === 'wait') {
      const p = 0.5 + 0.5 * Math.sin(now / 180);
      lamp.addColorStop(0, '#fff3d6');
      lamp.addColorStop(0.35 + p * 0.2, '#ffc857');
      lamp.addColorStop(1, '#9a4a08');
    } else {
      lamp.addColorStop(0, '#e2e8f0');
      lamp.addColorStop(1, '#475569');
    }
    ctx.fillStyle = lamp;
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.88, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.ellipse(-R * 0.28, -R * 0.34, R * 0.26, R * 0.16, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#64748b';
    ctx.beginPath();
    ctx.moveTo(-R * 0.7, -R * 0.6);
    ctx.quadraticCurveTo(-R * 0.82, 0, -R * 0.7, R * 0.6);
    ctx.moveTo(R * 0.7, -R * 0.6);
    ctx.quadraticCurveTo(R * 0.82, 0, R * 0.7, R * 0.6);
    ctx.stroke();
    ctx.globalAlpha = 1;

    const label = phase === 'go' ? 'MOST!' : phase === 'wait' ? 'VÁRJ…' : phase === 'done' ? 'Kör vége' : 'Készülj…';
    ctx.font = `900 ${Math.round(Math.min(R * 0.58, 60))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const scale = phase === 'go' ? 1 + 0.06 * Math.sin(now / 60) : 1;
    ctx.save();
    ctx.scale(scale, scale);
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(5,8,22,0.65)';
    ctx.strokeText(label, 0, 2);
    ctx.fillStyle = phase === 'go' ? '#052e1b' : phase === 'wait' ? '#3b1a02' : '#f8fafc';
    ctx.fillText(label, 0, 2);
    ctx.restore();
    if (phase === 'go') {
      const age = Math.max(0, now - mem.goBorn);
      for (let k = 0; k < 2; k++) {
        const rr2 = age - k * 180;
        if (rr2 > 0 && rr2 < 900) {
          const prog = rr2 / 900;
          ctx.globalAlpha = 1 - prog;
          ctx.strokeStyle = '#b9ffe0';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(0, 0, R * (1.2 + prog * 2.4), 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      for (let b = 0; b < 8; b++) {
        const a = (b / 8) * Math.PI * 2 + now / 500;
        const rad = R * (1.32 + 0.1 * Math.sin(now / 70 + b));
        ctx.fillStyle = b % 2 ? '#ffd75e' : '#7dffc4';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * rad, Math.sin(a) * rad, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (phase === 'wait') {
      const p = 0.5 + 0.5 * Math.sin(now / 220);
      ctx.strokeStyle = `rgba(255,183,77,${0.35 + p * 0.45})`;
      ctx.lineWidth = 3;
      for (let b = 0; b < 3; b++) {
        const a = (b / 3) * Math.PI * 2 + now / 700;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * R * 1.06, Math.sin(a) * R * 1.06, 6, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();

    const players = st.players;
    const n = Math.max(1, players.length);
    const cols = Math.min(n, 6);
    const rows = Math.ceil(n / cols);
    const areaTop = Math.max(cy + R * 1.5, H * 0.64);
    const areaH = Math.max(60, H - areaTop - 10);
    const cellW = W / cols;
    const cellH = areaH / rows;
    const results = (rv && rv.results) || null;
    let fastest = null;
    if (results) {
      for (const r of results) {
        if (r.early) continue;
        if (!fastest || r.ms < fastest.ms) fastest = r;
      }
    }
    players.forEach((p, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const px = col * cellW + cellW / 2;
      const py = areaTop + row * cellH + cellH * 0.46;
      const color = COLORS[p.colorIndex] || '#888';
      const res = results ? results.find((r) => r.playerId === p.id) : null;
      const r = Math.min(22, Math.max(11, cellH * 0.27));
      const isFastest = !!(res && fastest && res.playerId === fastest.playerId && !res.early);
      const bob = phase === 'go' && !res ? Math.abs(Math.sin(now / 100 + i)) * 4 : 0;
      drawBean(ctx, px - r * 0.9, py, r, color, {
        happy: !!(res && !res.early),
        dizzy: !!(res && res.early),
        panic: !res && phase === 'go',
        look: 0,
        arms: phase === 'go' || isFastest ? 'up' : 'side',
        crown: isFastest,
        bob,
        phase: now / 140 + i,
      });
      const nameX = px + r * 0.4;
      drawPill(ctx, truncateName(p.name, 10), nameX, py - r * 0.5, {
        bg: `${color}2e`,
        fg: '#f8fafc',
        font: `800 ${Math.max(12, Math.min(15, cellW * 0.07))}px system-ui, sans-serif`,
        h: 24,
        padX: 8,
      });
      if (res) {
        const col2 = res.early ? '#ff6b81' : isFastest ? '#ffd75e' : '#cbd5e1';
        drawPill(ctx, res.early ? 'KORÁN' : `${res.ms} ms`, nameX, py + r * 1.15, {
          bg: `${col2}24`,
          border: col2,
          fg: col2,
          font: `900 ${Math.max(12, Math.min(15, cellW * 0.07))}px system-ui, sans-serif`,
          h: 24,
          padX: 8,
        });
      }
    });
    drawCountdownOverlay(ctx, W, H, now, mg.startsAt);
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
    const mem = { lastBeat: -1 };
    setupCanvasArena(mg, (now, ctx, canvas) => drawBeat(now, ctx, canvas, st, mg, mem));
  }

  function drawBeat(now, ctx, canvas, st, mg, mem) {
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);
    const beats = Math.max(1, mg.beats || 120);
    const interval = Math.max(80, mg.interval || 520);
    const elapsed = now - mg.startsAt;
    let idx = -1;
    let phase = 0;
    let pulse = 0;
    if (elapsed >= 0) {
      idx = Math.min(beats - 1, Math.floor(elapsed / interval));
      phase = (elapsed % interval) / interval;
      pulse = Math.pow(1 - phase, 2);
      if (idx !== mem.lastBeat) {
        mem.lastBeat = idx;
        sfx('tick');
      }
    } else {
      mem.lastBeat = -1;
    }
    const cx = W / 2;
    const cy = H * 0.44;
    const R = Math.min(W * 0.2, H * 0.3);
    const beatBorn = elapsed >= 0 ? (phase * interval) / 1000 : 0;

    for (let b = 0; b < 3; b++) {
      const bw = W * 0.16;
      const bx = cx + (b - 1) * W * 0.34;
      const g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, b === 1 ? 'rgba(255,215,94,0.12)' : 'rgba(125,211,252,0.09)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(cx, -10);
      ctx.lineTo(bx + bw, H);
      ctx.lineTo(bx, H);
      ctx.closePath();
      ctx.fill();
    }

    for (let n = 0; n < 5; n++) {
      const t = (now / 2600 + n * 0.23) % 1;
      const nx = W * (0.12 + hash01(n * 7.3) * 0.76) + Math.sin(now / 800 + n) * 24;
      const ny = H * 0.72 - t * H * 0.58;
      ctx.save();
      ctx.globalAlpha = Math.sin(Math.PI * t) * 0.55;
      ctx.fillStyle = ['#ffd75e', '#7dd3fc', '#f9a8d4'][n % 3];
      ctx.font = `${24 + (n % 2) * 8}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('♪', nx, ny);
      ctx.restore();
    }

    ctx.save();
    ctx.translate(cx, cy);
    const squash = 1 + pulse * 0.09;
    ctx.scale(1 + pulse * 0.05, squash);
    const side = ctx.createLinearGradient(0, 0, 0, R * 1.2);
    side.addColorStop(0, '#7c2d12');
    side.addColorStop(0.5, '#3b130a');
    side.addColorStop(1, '#1f0a06');
    ctx.fillStyle = side;
    ctx.beginPath();
    ctx.ellipse(0, R * 0.42, R * 1.02, R * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 6;
    ctx.stroke();
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * R * 0.96, R * 0.42 + Math.sin(a) * R * 0.76, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    const skin = ctx.createRadialGradient(-R * 0.25, -R * 0.3, R * 0.1, 0, 0, R);
    skin.addColorStop(0, '#fff7e6');
    skin.addColorStop(0.6, '#f3d5a3');
    skin.addColorStop(1, '#c58b4a');
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8a4b1f';
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(120,53,15,0.4)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.84, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = pulse > 0.6 ? '#b91c1c' : '#7f1d1d';
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffd75e';
    ctx.lineWidth = 5;
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + Math.PI;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * R * 0.12, Math.sin(a) * R * 0.12, R * 0.13, a, a + Math.PI * 1.1);
      ctx.stroke();
    }
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    const stickAngle = 0.95 - (1 - pulse) * 0.38;
    for (const side2 of [-1, 1]) {
      ctx.save();
      ctx.translate(side2 * R * 1.18, -R * 0.72);
      ctx.rotate(side2 * -stickAngle);
      ctx.strokeStyle = '#d9a05b';
      ctx.lineWidth = Math.max(7, R * 0.07);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-side2 * R * 0.52, R * 1.16);
      ctx.stroke();
      ctx.fillStyle = '#fff7e6';
      ctx.beginPath();
      ctx.arc(-side2 * R * 0.52, R * 1.16, Math.max(7, R * 0.06), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (elapsed >= 0) {
      const ringAge = beatBorn;
      if (ringAge < 0.55) {
        const k = ringAge / 0.55;
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = '#ffd75e';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(0, 0, R * (1.08 + k * 0.55), 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();

    if (elapsed >= 0) {
      drawPill(ctx, `${idx + 1} / ${beats}`, cx, cy + R * 0.42 + R * 0.9, {
        align: 'center',
        bg: 'rgba(5,8,22,0.62)',
        border: 'rgba(255,215,94,0.45)',
        fg: '#ffd75e',
        font: '900 17px system-ui, sans-serif',
        h: 30,
        padX: 14,
      });
    }

    const progW = Math.min(W * 0.6, 560);
    const progX = cx - progW / 2;
    const progY = H - 24;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    roundRect(ctx, progX, progY - 4, progW, 8, 4);
    ctx.fill();
    if (elapsed >= 0) {
      const pct = Math.min(1, (idx + phase) / beats);
      ctx.fillStyle = '#ffd75e';
      roundRect(ctx, progX, progY - 4, Math.max(8, progW * pct), 8, 4);
      ctx.fill();
      for (let k = 0; k < Math.min(24, beats); k++) {
        const on = k / 24 <= pct;
        ctx.fillStyle = on ? '#fff3c4' : 'rgba(255,255,255,0.22)';
        ctx.beginPath();
        ctx.arc(progX + (progW * (k + 0.5)) / Math.min(24, beats), progY, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const players = st.players;
    const n = Math.max(1, players.length);
    const perRow = Math.min(n, 8);
    const rows = Math.ceil(n / perRow);
    players.forEach((p, i) => {
      const row = Math.floor(i / perRow);
      const col = i % perRow;
      const rowCount = Math.min(perRow, n - row * perRow);
      const cellW = W / rowCount;
      const px = col * cellW + cellW / 2 + (rowCount < perRow ? (W - rowCount * cellW) / 2 : 0);
      const py = H - 40 - (rows - 1 - row) * 52;
      const color = COLORS[p.colorIndex] || '#888';
      const r = 16;
      const bob = -pulse * 7 - Math.abs(Math.sin(now / 140 + i)) * 2;
      drawBean(ctx, px, py - 22 + bob, r, color, {
        happy: pulse > 0.45,
        arms: 'up',
        phase: now / 110 + i,
        look: 0,
      });
      drawPill(ctx, truncateName(p.name, 8), px, py + 4, {
        align: 'center',
        bg: `${color}2a`,
        fg: '#f4f6ff',
        font: '800 12px system-ui, sans-serif',
        h: 20,
        padX: 7,
      });
    });
    drawCountdownOverlay(ctx, W, H, now, mg.startsAt);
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
    const duration = mg.deadlineMs > mg.startsAt ? mg.deadlineMs - mg.startsAt : mg.deadlineMs || mg.duration || 90000;
    const endsAt = mg.startsAt + duration;
    const mem = { lastIdx: -1 };
    setupRawCanvas((now, ctx, canvas) => {
      setMGTimer(now, mg.startsAt, endsAt);
      drawGesture(now, ctx, canvas, st, mg, mem);
    });
  }

  function drawGestureSymbol(ctx, kind, cx, cy, size, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (kind === 'tap') {
      ctx.lineWidth = Math.max(4, size * 0.12);
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.18, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const ang = kind === 'right' ? 0 : kind === 'down' ? Math.PI / 2 : kind === 'left' ? Math.PI : -Math.PI / 2;
      ctx.rotate(ang);
      const s = size * 0.46;
      ctx.beginPath();
      ctx.moveTo(-s, -s * 0.22);
      ctx.lineTo(0, -s * 0.22);
      ctx.lineTo(0, -s * 0.58);
      ctx.lineTo(s, 0);
      ctx.lineTo(0, s * 0.58);
      ctx.lineTo(0, s * 0.22);
      ctx.lineTo(-s, s * 0.22);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawGesture(now, ctx, canvas, st, mg, mem) {
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);
    const elapsed = now - mg.startsAt;
    const kinds = ['left', 'up', 'down', 'right', 'tap'];
    const stepMs = 850;
    const step = Math.max(0, Math.floor(elapsed / stepMs));
    const localT = elapsed >= 0 ? (elapsed % stepMs) / stepMs : 0;
    const activeIdx = step % kinds.length;
    if (activeIdx !== mem.lastIdx && elapsed >= 0) {
      mem.lastIdx = activeIdx;
      sfx('click');
    }
    const cx = W / 2;
    const tile = Math.min(112, W * 0.105, H * 0.2);
    const gap = tile * 0.2;
    const totalW = kinds.length * tile + (kinds.length - 1) * gap;
    const startX = cx - totalW / 2 + tile / 2;
    const rowY = H * 0.4;
    const accent = '#35e0ff';

    const halo = ctx.createRadialGradient(cx, rowY, tile * 0.2, cx, rowY, Math.max(W, H) * 0.55);
    halo.addColorStop(0, 'rgba(53,224,255,0.12)');
    halo.addColorStop(0.55, 'rgba(255,215,94,0.05)');
    halo.addColorStop(1, 'rgba(53,224,255,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);

    kinds.forEach((kind, i) => {
      const tx = startX + i * (tile + gap);
      const isActive = elapsed >= 0 && i === activeIdx;
      const isNext = elapsed >= 0 && i === (activeIdx + 1) % kinds.length;
      const done = elapsed >= 0 && i < activeIdx;
      let scale = 1;
      if (isActive) scale = localT < 0.28 ? 1.16 - localT * 0.35 : 1.06 + 0.035 * Math.sin(now / 150);
      else if (isNext) scale = 0.92;
      else scale = 0.82;
      ctx.save();
      ctx.translate(tx, rowY);
      ctx.scale(scale, scale);
      ctx.globalAlpha = isActive ? 1 : done ? 0.45 : isNext ? 0.8 : 0.55;
      roundRect(ctx, -tile / 2, -tile / 2, tile, tile, tile * 0.22);
      const tg = ctx.createLinearGradient(-tile / 2, -tile / 2, tile / 2, tile / 2);
      if (isActive) {
        tg.addColorStop(0, '#1d3557');
        tg.addColorStop(1, '#0b1736');
      } else {
        tg.addColorStop(0, 'rgba(20,31,68,0.92)');
        tg.addColorStop(1, 'rgba(8,13,34,0.88)');
      }
      ctx.fillStyle = tg;
      ctx.fill();
      if (isActive) {
        ctx.shadowColor = accent;
        ctx.shadowBlur = 26;
      }
      ctx.strokeStyle = isActive ? accent : done ? '#34d399' : 'rgba(255,255,255,0.18)';
      ctx.lineWidth = isActive ? 4 : 2;
      ctx.stroke();
      ctx.shadowBlur = 0;
      const symColor = isActive ? '#ffd75e' : done ? '#34d399' : '#8ea2d8';
      drawGestureSymbol(ctx, kind, 0, 0, tile * 0.62, symColor);
      if (done) {
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = Math.max(3, tile * 0.055);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tile * 0.2, tile * 0.34);
        ctx.lineTo(tile * 0.31, tile * 0.45);
        ctx.lineTo(tile * 0.48, tile * 0.24);
        ctx.stroke();
      }
      ctx.restore();
      if (isActive) {
        const p = 0.5 + 0.5 * Math.sin(now / 180);
        ctx.save();
        ctx.globalAlpha = 0.35 + p * 0.3;
        ctx.strokeStyle = accent;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(tx, rowY, tile * (0.78 + p * 0.1), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    });

    if (elapsed >= 0) {
      const fromIdx = (activeIdx + kinds.length - 1) % kinds.length;
      const handX = startX + (fromIdx + (activeIdx - fromIdx) * Math.min(1, localT * 2.2)) * (tile + gap);
      const handY = rowY + tile * 0.96;
      ctx.save();
      ctx.translate(handX, handY);
      ctx.fillStyle = '#fcd9b6';
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2.5;
      roundRect(ctx, -tile * 0.16, -tile * 0.02, tile * 0.34, tile * 0.36, tile * 0.12);
      ctx.fill();
      ctx.stroke();
      roundRect(ctx, -tile * 0.17, -tile * 0.42, tile * 0.13, tile * 0.46, tile * 0.07);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-tile * 0.1, -tile * 0.42, tile * 0.035, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawPill(ctx, 'Kövesd a nyilakat!', cx, H * 0.66, {
      align: 'center',
      bg: 'rgba(5,8,22,0.68)',
      border: 'rgba(53,224,255,0.5)',
      fg: '#f8fafc',
      font: '900 22px system-ui, sans-serif',
      h: 40,
      padX: 22,
    });

    const players = st.players;
    const n = Math.max(1, players.length);
    const perRow = Math.min(n, 8);
    const rows = Math.ceil(n / perRow);
    players.forEach((p, i) => {
      const row = Math.floor(i / perRow);
      const col = i % perRow;
      const rowCount = Math.min(perRow, n - row * perRow);
      const cellW = W / rowCount;
      const px = (W - rowCount * cellW) / 2 + col * cellW + cellW / 2;
      const py = H - 38 - (rows - 1 - row) * 50;
      const color = COLORS[p.colorIndex] || '#888';
      const bob = Math.abs(Math.sin(now / 150 + i * 0.8)) * 4;
      drawBean(ctx, px, py - 20 - bob, 16, color, {
        happy: true,
        arms: 'up',
        phase: now / 110 + i,
        look: 0,
      });
      drawPill(ctx, truncateName(p.name, 8), px, py + 4, {
        align: 'center',
        bg: `${color}2a`,
        fg: '#f8fafc',
        font: '800 12px system-ui, sans-serif',
        h: 20,
        padX: 7,
      });
    });
    drawCountdownOverlay(ctx, W, H, now, mg.startsAt);
  }

  function buildCatchArena(st, mg) {
    const mem = { prevFlash: {}, bursts: [] };
    setupCanvasArena(mg, (now, ctx, canvas) => drawCatch(now, ctx, canvas, st, mg, mem));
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

  function drawCatch(now, ctx, canvas, st, mg, mem) {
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
      drawStar(ctx, x0 + 22, 46, 8);
      ctx.fillStyle = '#ffd75e';
      ctx.fill();
      drawPill(ctx, `${lane ? lane.caught : 0} csillag`, x0 + 36, 46, {
        bg: 'rgba(255,215,94,0.14)',
        border: 'rgba(255,215,94,0.4)',
        fg: '#ffd75e',
        font: '800 14px system-ui, sans-serif',
        h: 24,
        padX: 9,
      });

      if (!lane) return;
      const innerPad = 10;
      const innerW = laneW - innerPad * 2;
      const lx = x0 + innerPad;

      for (const it of lane.items || []) {
        const y = it.y + c.speed * ageSec;
        if (y > 1.15) continue;
        const size = Math.max(15, c.itemSize * innerW);
        const cx = lx + it.x * innerW;
        const cy = laneTop + y * laneH;
        if (it.kind === 'bomb') {
          ctx.save();
          ctx.strokeStyle = '#d9b26a';
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(cx + size * 0.4, cy - size * 0.7);
          ctx.quadraticCurveTo(cx + size * 1.15, cy - size * 1.25, cx + size * 0.85, cy - size * 1.6);
          ctx.stroke();
          const sp = 3 + Math.abs(Math.sin(now / 70)) * 3;
          ctx.fillStyle = '#ffd75e';
          ctx.beginPath();
          ctx.arc(cx + size * 0.85, cy - size * 1.6, sp, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ff8a5c';
          ctx.beginPath();
          ctx.arc(cx + size * 0.85, cy - size * 1.6, sp * 0.5, 0, Math.PI * 2);
          ctx.fill();
          const bg = ctx.createRadialGradient(cx - size * 0.3, cy - size * 0.35, 2, cx, cy, size);
          bg.addColorStop(0, '#64748b');
          bg.addColorStop(0.45, '#1e293b');
          bg.addColorStop(1, '#0f172a');
          ctx.fillStyle = bg;
          ctx.beginPath();
          ctx.arc(cx, cy, size * 0.86, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ff5b6e';
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.fillStyle = '#ff5b6e';
          ctx.font = `900 ${Math.round(size * 0.85)}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('!', cx, cy + 1);
          ctx.restore();
        } else {
          ctx.save();
          ctx.shadowColor = 'rgba(255,215,94,0.8)';
          ctx.shadowBlur = 14;
          const tw = 1 + 0.12 * Math.sin(now / 160 + it.x * 20);
          drawStar(ctx, cx, cy, size * 1.12 * tw);
          ctx.fillStyle = '#ffd75e';
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.strokeStyle = '#fff3c4';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = '#fff7d6';
          ctx.beginPath();
          ctx.arc(cx - size * 0.28, cy - size * 0.3, size * 0.12, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      const px = lx + lane.x * innerW;
      const py = laneTop + c.playerY * laneH;
      const bw = Math.max(46, c.catchHalf * innerW * 2);
      const bh = Math.max(18, laneH * 0.06);
      const flashKey = lane.flash || '';
      if (lane.flash && mem.prevFlash[p.id] !== flashKey + Math.floor(now / 300)) {
        if (mem.prevFlash[p.id] !== flashKey) mem.bursts.push({ pid: p.id, x: px, y: py, born: now, good: lane.flash !== 'bad' });
      }
      mem.prevFlash[p.id] = flashKey;
      const cr = Math.min(22, Math.max(13, laneW * 0.075));
      const happy = lane.flash === 'good';
      const panic = lane.flash === 'bad';
      drawBean(ctx, px, py - bh * 2.1 + Math.sin(now / 160 + i) * 2, cr, color, {
        look: 0,
        phase: now / 140 + i,
        arms: 'up',
        happy,
        panic,
        sweat: true,
      });
      ctx.save();
      if (lane.flash) {
        ctx.shadowColor = lane.flash === 'bad' ? '#ff5b6e' : '#ffd75e';
        ctx.shadowBlur = 24;
      }
      const basket = ctx.createLinearGradient(px, py - bh, px, py + bh);
      basket.addColorStop(0, `${color}`);
      basket.addColorStop(1, '#3b2a1a');
      ctx.fillStyle = basket;
      ctx.beginPath();
      ctx.moveTo(px - bw / 2, py - bh * 0.9);
      ctx.lineTo(px + bw / 2, py - bh * 0.9);
      ctx.lineTo(px + bw / 2 - bh * 0.55, py + bh * 0.9);
      ctx.lineTo(px - bw / 2 + bh * 0.55, py + bh * 0.9);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.24)';
      ctx.lineWidth = 1.6;
      for (let wx = -bw / 2 + 16; wx < bw / 2 - 8; wx += 16) {
        ctx.beginPath();
        ctx.moveTo(px + wx, py - bh * 0.8);
        ctx.lineTo(px + wx * 0.82, py + bh * 0.82);
        ctx.stroke();
      }
      ctx.fillStyle = '#ffd75e';
      roundRect(ctx, px - bw / 2 - 2, py - bh * 0.98, bw + 4, Math.max(5, bh * 0.3), 4);
      ctx.fill();
      ctx.restore();
      const burst = mem.bursts.find((b) => b.pid === p.id && now - b.born < 520);
      if (burst) {
        const k = (now - burst.born) / 520;
        ctx.save();
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = burst.good ? '#ffd75e' : '#ff5b6e';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(burst.x, burst.y, 12 + k * 46, 0, Math.PI * 2);
        ctx.stroke();
        for (let s = 0; s < 7; s++) {
          const a = (s / 7) * Math.PI * 2 + burst.born;
          const rr = 18 + k * 44;
          ctx.fillStyle = burst.good ? '#fff3c4' : '#ff8a96';
          ctx.beginPath();
          ctx.arc(burst.x + Math.cos(a) * rr, burst.y + Math.sin(a) * rr, 3.5 * (1 - k), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      if (lane.flash) {
        ctx.save();
        ctx.globalAlpha = 0.45;
        ctx.strokeStyle = lane.flash === 'bad' ? '#ff5b6e' : '#ffd75e';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(px, py, bw * 0.62, bh * 1.6, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    });
    mem.bursts = mem.bursts.filter((b) => now - b.born < 600);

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

  function setupRawCanvas(tickFn) {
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
        tickFn(now, ctx, canvas);
      },
    };
    return { canvas, ctx };
  }

  function setupCanvasArena(mg, drawFn) {
    setupRawCanvas((now, ctx, canvas) => {
      if (Number.isFinite(mg.duration)) {
        setMGTimer(now, mg.startsAt, mg.startsAt + mg.duration);
      } else {
        const tt = $('mg-timer-text');
        if (tt) tt.textContent = 'Utolsó állva marad';
        const tf = $('mg-timer-fill');
        if (tf) tf.style.width = '100%';
      }
      drawFn(now, ctx, canvas);
    });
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
      const R = Math.max(17, c.ballR * scale * 1.12);
      for (const p of st.players) {
        const l = snap.lanes[p.id];
        if (!l || !l.alive) continue;
        const x = cx + (l.x + l.vx * ageSec) * scale;
        const y = cy + (l.y + l.vy * ageSec) * scale;
        const color = COLORS[p.colorIndex] || '#888';
        const speed = Math.hypot(l.vx || 0, l.vy || 0);
        const vxDir = (l.vx || 0) >= 0 ? 1 : -1;
        for (let s = 1; s <= 3; s++) {
          const tx = x - (l.vx || 0) * scale * s * 0.12;
          const ty = y - (l.vy || 0) * scale * s * 0.12;
          ctx.save();
          ctx.globalAlpha = 0.22 - s * 0.055;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(tx, ty, R * (1 - s * 0.14), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.save();
        if (l.boost) {
          ctx.shadowColor = color;
          ctx.shadowBlur = 30;
        }
        if (speed > 0.25) {
          const p2 = 0.5 + 0.5 * Math.sin(performance.now() / 90);
          ctx.strokeStyle = `rgba(255,255,255,${0.25 + p2 * 0.3})`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(x, y, R + 9, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
        drawBean(ctx, x, y, R, color, {
          look: vxDir,
          phase: performance.now() / 90 + p.colorIndex,
          grin: l.boost || speed > 0.45,
          panic: speed < 0.12,
          sweat: speed > 0.35,
          arms: l.boost ? 'up' : 'side',
          crown: l.boost,
          squash: Math.min(0.15, speed * 0.16),
          outline: 'rgba(255,255,255,0.92)',
        });
        drawPill(ctx, truncateName(p.name, 8), x, y + R + 16, {
          align: 'center',
          bg: 'rgba(5,8,22,0.68)',
          fg: '#f8fafc',
          font: '800 12px system-ui, sans-serif',
          h: 21,
          padX: 8,
        });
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
      const pond = ctx.createLinearGradient(0, gy0 - 6, 0, gy0 + side + 6);
      pond.addColorStop(0, 'rgba(8,47,73,0.55)');
      pond.addColorStop(1, 'rgba(12,74,110,0.38)');
      ctx.fillStyle = pond;
      roundRect(ctx, gx0 - 5, gy0 - 5, side + 10, side + 10, 14);
      ctx.fill();
      ctx.strokeStyle = 'rgba(103,232,249,0.2)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      for (let rp = 0; rp < 2; rp++) {
        const rw = side * (0.35 + rp * 0.22);
        const rx = gx0 + side * 0.5 + Math.cos(now / 1100 + i * 1.7 + rp) * side * 0.25;
        const ry = gy0 + side * 0.5 + Math.sin(now / 1300 + i + rp * 2) * side * 0.25;
        ctx.strokeStyle = `rgba(125,211,252,${0.14 - rp * 0.04})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(rx, ry, rw * 0.32, rw * 0.14, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (let t = 0; t < GRID * GRID; t++) {
        const tc = t % GRID;
        const tr = Math.floor(t / GRID);
        const tx = gx0 + tc * cellSize + gap / 2;
        const ty = gy0 + tr * cellSize + gap / 2;
        const uncovered = lane && (lane.mask & (1 << t));
        if (uncovered) {
          const glow = 0.5 + 0.5 * Math.sin(now / 220 + t);
          ctx.save();
          ctx.shadowColor = 'rgba(255,215,94,0.8)';
          ctx.shadowBlur = 10 + glow * 8;
          roundRect(ctx, tx, ty, tile, tile, 8);
          const sg = ctx.createLinearGradient(tx, ty, tx + tile, ty + tile);
          sg.addColorStop(0, '#fff3c4');
          sg.addColorStop(1, '#fbbf24');
          ctx.fillStyle = sg;
          ctx.fill();
          ctx.restore();
          drawStar(ctx, tx + tile / 2, ty + tile / 2, tile * 0.3);
          ctx.fillStyle = '#b45309';
          ctx.fill();
          ctx.fillStyle = '#ffd75e';
          ctx.beginPath();
          ctx.arc(tx + tile * 0.28, ty + tile * 0.25, Math.max(1.5, tile * 0.06), 0, Math.PI * 2);
          ctx.fill();
        } else {
          const sway = Math.sin(now / 700 + t * 0.7) * 1.2;
          ctx.save();
          ctx.translate(0, sway);
          roundRect(ctx, tx, ty, tile, tile, 9);
          const lg = ctx.createLinearGradient(tx, ty, tx, ty + tile);
          lg.addColorStop(0, '#1e6f5c');
          lg.addColorStop(1, '#123f4a');
          ctx.fillStyle = lg;
          ctx.fill();
          ctx.strokeStyle = 'rgba(190,242,100,0.22)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.fillStyle = 'rgba(134,239,172,0.28)';
          ctx.beginPath();
          ctx.ellipse(tx + tile * 0.5, ty + tile * 0.45, tile * 0.3, tile * 0.2, -0.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(15,23,42,0.4)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(tx + tile * 0.5, ty + tile * 0.5);
          ctx.lineTo(tx + tile * 0.86, ty + tile * 0.34);
          ctx.stroke();
          ctx.restore();
        }
      }
      if (lane) {
        const lx = Math.max(-1, Math.min(1, lane.x + (lane.vx || 0) * ageSec));
        const ly = Math.max(-1, Math.min(1, lane.y + (lane.vy || 0) * ageSec));
        const sx = gx0 + ((lx + 1) / 2) * side;
        const sy = gy0 + ((ly + 1) / 2) * side;
        const tr = Math.max(11, Math.min(tile * 0.6, 26));
        const tilt = Math.max(-0.32, Math.min(0.32, (lane.vx || 0) * 0.7 + (lane.vy || 0) * 0.2 + Math.sin(now / 300 + i) * 0.08));
        ctx.save();
        ctx.strokeStyle = 'rgba(125,211,252,0.42)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(sx, sy + tr * 0.4, tr * 1.35, tr * 0.38, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        drawTurtle(ctx, sx - tr * 0.35, sy + Math.sin(now / 170 + i) * 2, tr, color, { tilt });
        if (lane.done) {
          roundRect(ctx, px, py, cellW, cellH, 14);
          ctx.fillStyle = 'rgba(5,8,22,0.38)';
          ctx.fill();
          const cyMid = py + cellH / 2;
          const pulse = 0.5 + 0.5 * Math.sin(now / 180);
          ctx.save();
          ctx.shadowColor = '#34d399';
          ctx.shadowBlur = 12 + pulse * 8;
          drawStar(ctx, px + cellW / 2, cyMid - Math.max(22, cellH * 0.1), Math.min(25, Math.max(13, cellH * 0.045)));
          ctx.fillStyle = '#ffd75e';
          ctx.fill();
          ctx.restore();
          ctx.fillStyle = '#7dffa0';
          ctx.font = `900 ${Math.max(20, Math.min(34, cellH * 0.14))}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`KÉSZ ${(lane.doneMs / 1000).toFixed(1)} mp`, px + cellW / 2, cyMid + Math.max(16, cellH * 0.07));
        }
      }
    });
    drawCountdownOverlay(ctx, W, H, now, mg.startsAt);
  }

  function buildBagArena(st, mg) {
    const mem = { bursts: [], prevFlash: {} };
    setupCanvasArena(mg, (now, ctx, canvas) => drawBag(now, ctx, canvas, st, mg, mem));
  }

  function drawBag(now, ctx, canvas, st, mg, mem) {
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

      const R = Math.max(18, 0.076 * scale);
      st.players.forEach((p, pi) => {
        const l = snap.lanes[p.id];
        if (!l) return;
        const pos = posOf(l);
        const color = COLORS[p.colorIndex] || '#888';
        if (l.flash && mem.prevFlash[p.id] !== true) mem.bursts.push({ x: pos.x, y: pos.y, born: now, color });
        mem.prevFlash[p.id] = !!l.flash;
        for (let s = 1; s <= 2; s++) {
          ctx.save();
          ctx.globalAlpha = 0.2 - s * 0.06;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(pos.x - (l.vx || 0) * scale * s * 0.1, pos.y - (l.vy || 0) * scale * s * 0.1, R * (1 - s * 0.16), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        if (l.grabbedBy) {
          const p2 = 0.5 + 0.5 * Math.sin(now / 140);
          ctx.save();
          ctx.strokeStyle = `rgba(255,91,110,${0.55 + p2 * 0.4})`;
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, R + 10 + p2 * 3, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        ctx.save();
        if (l.flash) {
          ctx.shadowColor = '#ffd75e';
          ctx.shadowBlur = 26;
        }
        drawBean(ctx, pos.x, pos.y, R, color, {
          mask: true,
          look: (l.vx || 0) >= 0 ? 1 : -1,
          phase: now / 110 + pi * 1.6,
          run: true,
          arms: 'side',
          grin: true,
          panic: !!(l.grabbedBy && (l.escape || 0) >= 1),
          sweat: true,
          outline: l.grabbedBy ? '#ff5b6e' : 'rgba(255,255,255,0.88)',
        });
        ctx.restore();
        ctx.save();
        ctx.fillStyle = '#8b5a2b';
        ctx.beginPath();
        ctx.ellipse(pos.x + R * 1.12, pos.y + R * 0.28, R * 0.46, R * 0.52, 0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#f1c27d';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#ffd75e';
        ctx.beginPath();
        ctx.arc(pos.x + R * 1.12, pos.y + R * 0.18, R * 0.16, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        drawPill(ctx, truncateName(p.name, 10), pos.x, pos.y - R - 24, {
          align: 'center',
          bg: 'rgba(5,8,22,0.68)',
          fg: '#f8fafc',
          font: '800 13px system-ui, sans-serif',
          h: 23,
          padX: 8,
        });
        drawPill(ctx, `${l.coins} érme`, pos.x, pos.y + R + 26, {
          align: 'center',
          bg: 'rgba(255,215,94,0.16)',
          border: 'rgba(255,215,94,0.5)',
          fg: '#ffd75e',
          font: '800 13px system-ui, sans-serif',
          h: 23,
          padX: 9,
        });
        if (l.grabbedBy) {
          const need = c.escapeNeed || 3;
          for (let k = 0; k < need; k++) {
            const cx = pos.x - ((need - 1) * 16) / 2 + k * 16;
            const cy = pos.y - R - 46;
            ctx.fillStyle = k < (l.escape || 0) ? '#ffd75e' : 'rgba(255,255,255,0.2)';
            ctx.beginPath();
            ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.5)';
            ctx.lineWidth = 1.2;
            ctx.stroke();
          }
        }
      });
      mem.bursts = mem.bursts.filter((b) => now - b.born < 500);
      for (const b of mem.bursts) {
        const k = (now - b.born) / 500;
        ctx.save();
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = b.color || '#ffd75e';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(b.x, b.y, R + 8 + k * 28, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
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
        ctx.translate(rx + shake, midY);
        const Br = Math.max(R, 15);
        const bx = Br * 1.28;
        const by = -Br * 0.62;
        const glow = ctx.createRadialGradient(bx, by, 1, bx, by, Br * 1.15);
        glow.addColorStop(0, 'rgba(255,247,214,0.95)');
        glow.addColorStop(0.4, 'rgba(255,215,94,0.5)');
        glow.addColorStop(1, 'rgba(255,215,94,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(bx, by, Br * 1.15, 0, Math.PI * 2);
        ctx.fill();
        drawBean(ctx, 0, 0, Br * 1.05, color, {
          phase: now / 90 + i,
          run: !lane.finished && !lane.stunned,
          look: 1,
          happy: lane.finished,
          dizzy: lane.stunned,
          panic: !lane.finished && !lane.stunned,
          arms: lane.finished ? 'up' : 'side',
          crown: lane.finished,
          outline: lane.stunned ? '#b08cff' : 'rgba(255,255,255,0.9)',
          look: 1,
        });
        ctx.fillStyle = '#ffd75e';
        ctx.beginPath();
        ctx.arc(bx, by, Br * 0.32, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff7d6';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#64748b';
        roundRect(ctx, bx - Br * 0.14, by + Br * 0.28, Br * 0.28, Br * 0.17, 2);
        ctx.fill();
        if (lane.stunned) {
          for (let s = 0; s < 3; s++) {
            const a = now / 220 + s * 2.1;
            drawStar(ctx, Math.cos(a) * Br * 1.2, -Br * 0.75 + Math.sin(a) * Br * 0.3, Br * 0.22, 4);
            ctx.fillStyle = '#c4b5fd';
            ctx.fill();
          }
        }
        ctx.restore();
        if (lane.finished) {
          drawPill(ctx, 'CÉL!', rx, midY - R - 22, {
            align: 'center',
            bg: '#7dffa0',
            fg: '#052e1b',
            font: '900 13px system-ui, sans-serif',
            h: 24,
            padX: 9,
          });
        }
        const atk = attacks.find((a) => a.playerId === p.id);
        if (atk) {
          const left = Math.max(0, atk.endsAt - now);
          const pulse = 1 + 0.18 * Math.sin(now / 70);
          ctx.beginPath();
          ctx.arc(rx + shake, midY, (R + 10) * pulse, 0, Math.PI * 2);
          ctx.lineWidth = 3;
          ctx.strokeStyle = '#ff5b6e';
          ctx.stroke();
          const gx = rx + shake + Math.sin(now / 180) * 4;
          const gy = midY - R - 26 + Math.sin(now / 100) * 3;
          const gr = Math.max(12, R * 0.85);
          ctx.save();
          ctx.shadowColor = 'rgba(167,139,250,0.7)';
          ctx.shadowBlur = 16;
          ctx.fillStyle = '#f4f6ff';
          ctx.beginPath();
          ctx.arc(gx, gy, gr, Math.PI, 0);
          ctx.lineTo(gx + gr, gy + gr * 1.15);
          for (let w = 0; w < 4; w++) {
            const wx = gx + gr - (w * 2 + 1) * (gr / 4);
            ctx.quadraticCurveTo(wx - gr * 0.05, gy + gr * (w % 2 ? 1.3 : 0.92), wx - gr / 4, gy + gr * 1.15);
          }
          ctx.closePath();
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.strokeStyle = '#a78bfa';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = '#1b1233';
          ctx.beginPath();
          ctx.ellipse(gx - gr * 0.34, gy - gr * 0.1, gr * 0.16, gr * 0.24, 0, 0, Math.PI * 2);
          ctx.ellipse(gx + gr * 0.34, gy - gr * 0.1, gr * 0.16, gr * 0.24, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.ellipse(gx, gy + gr * 0.22, gr * 0.2, gr * 0.3, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          if (left < 320) {
            drawPill(ctx, '!', gx, gy - gr - 12, {
              align: 'center',
              bg: '#ff5b6e',
              fg: '#ffffff',
              font: '900 14px system-ui, sans-serif',
              h: 22,
              w: 22,
              padX: 0,
            });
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
    setupCanvasArena(mg, (now, ctx, canvas) => drawTug(now, ctx, canvas, st, mg));
  }

  function drawTug(now, ctx, canvas, st, mg) {
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);
    const teams = mg.teams || {};
    const teamNames = mg.teamNames || ['Piros csapat', 'Kék csapat'];
    const teamColors = mg.teamColors || ['#b06a63', '#4f78a8'];
    const d = tugData;
    const pos = Math.max(-1, Math.min(1, d ? d.pos : 0));
    const rounds = (d && d.rounds) || mg.rounds || 5;
    const round = (d && d.round) || 1;
    const wins = (d && d.roundWins) || [0, 0];
    const pulls = (d && d.teamPulls) || [0, 0];
    const ropeY = H * 0.57;

    const floor = ctx.createLinearGradient(0, ropeY - 40, 0, ropeY + 170);
    floor.addColorStop(0, 'rgba(116,72,36,0.34)');
    floor.addColorStop(1, 'rgba(41,24,12,0.2)');
    ctx.fillStyle = floor;
    roundRect(ctx, 34, ropeY - 30, W - 68, 190, 26);
    ctx.fill();
    ctx.strokeStyle = 'rgba(245,200,120,0.22)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 2;
    for (let x = 80; x < W - 60; x += 84) {
      ctx.beginPath();
      ctx.moveTo(x, ropeY - 24);
      ctx.lineTo(x - 14, ropeY + 150);
      ctx.stroke();
    }

    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.34)';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.moveTo(W / 2, ropeY - 96);
    ctx.lineTo(W / 2, ropeY + 112);
    ctx.stroke();
    ctx.restore();

    const shift = -pos * W * 0.12;
    const knotX = W / 2 + -pos * W * 0.28;
    ctx.save();
    ctx.strokeStyle = '#d9a05b';
    ctx.lineWidth = Math.max(10, H * 0.016);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(20, ropeY + 8);
    ctx.quadraticCurveTo(knotX, ropeY - 16 - Math.sin(now / 160) * 3, W - 20, ropeY + 8);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(94,52,20,0.45)';
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 18]);
    ctx.lineDashOffset = -(now / 50) % 32;
    ctx.beginPath();
    ctx.moveTo(20, ropeY + 8);
    ctx.quadraticCurveTo(knotX, ropeY - 16 - Math.sin(now / 160) * 3, W - 20, ropeY + 8);
    ctx.stroke();
    ctx.restore();

    for (const t of [0, 1]) {
      const side = t === 0 ? -1 : 1;
      const color = teamColors[t] || '#888';
      const cardW = W / 2 - 102;
      const x0 = t === 0 ? 22 : W - 22 - cardW;
      const winning = t === 0 ? pos > 0.02 : pos < -0.02;
      ctx.save();
      roundRect(ctx, x0, 16, cardW, 74, 20);
      ctx.fillStyle = winning ? `${color}38` : 'rgba(8,13,32,0.74)';
      ctx.fill();
      ctx.strokeStyle = winning ? color : `${color}88`;
      ctx.lineWidth = winning ? 3 : 2;
      ctx.stroke();
      ctx.restore();
      drawPill(ctx, teamNames[t], x0 + 16, 41, {
        bg: `${color}2e`,
        border: color,
        fg: '#f8fafc',
        font: '900 20px system-ui, sans-serif',
        h: 34,
        padX: 15,
      });
      drawPill(ctx, `${pulls[t]} húzás`, x0 + cardW - 16, 41, {
        align: 'right',
        bg: 'rgba(5,8,22,0.55)',
        fg: '#e2e8f0',
        font: '800 16px system-ui, sans-serif',
        h: 30,
        padX: 12,
      });
      const pipX = t === 0 ? x0 + 22 : x0 + cardW - 22;
      const dir = t === 0 ? 1 : -1;
      for (let k = 0; k < rounds; k++) {
        const won = k < wins[t];
        drawStar(ctx, pipX + dir * k * 24, 73, 8.5);
        ctx.fillStyle = won ? '#ffd75e' : 'rgba(255,255,255,0.16)';
        ctx.fill();
        if (won) {
          ctx.strokeStyle = '#fff3c4';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
      if (winning) {
        const p = 0.5 + 0.5 * Math.sin(now / 150);
        ctx.save();
        ctx.globalAlpha = 0.5 + p * 0.4;
        ctx.fillStyle = color;
        drawStar(ctx, x0 + 22 + dir * rounds * 24, 73, 6, 4);
        ctx.fill();
        ctx.restore();
      }
    }
    drawPill(ctx, `${round} / ${rounds}. kör`, W / 2, 32, {
      align: 'center',
      bg: 'rgba(5,8,22,0.78)',
      border: 'rgba(255,255,255,0.2)',
      fg: '#f8fafc',
      font: '900 17px system-ui, sans-serif',
      h: 32,
      padX: 16,
    });
    drawPill(ctx, `${wins[0]} : ${wins[1]}`, W / 2, 68, {
      align: 'center',
      bg: 'rgba(5,8,22,0.55)',
      fg: '#ffd75e',
      font: '900 18px system-ui, sans-serif',
      h: 30,
      padX: 16,
    });

    for (const t of [0, 1]) {
      const side = t === 0 ? -1 : 1;
      const color = teamColors[t] || '#888';
      const winning = t === 0 ? pos > 0.02 : pos < -0.02;
      const members = st.players.filter((p) => teams[p.id] === t);
      const count = Math.max(1, members.length);
      const shown = members.slice(0, 6);
      shown.forEach((p, i) => {
        const baseX = t === 0 ? W * 0.11 + i * ((W * 0.29) / count) : W * 0.89 - i * ((W * 0.29) / count);
        const px = baseX + shift + Math.sin(now / 130 + i * 1.4 + t) * 2.2;
        const r = Math.min(27, Math.max(16, H * 0.058));
        const py = ropeY - r * 0.62 + Math.sin(now / 150 + i) * 2;
        if (winning) {
          ctx.save();
          ctx.globalAlpha = 0.4 + 0.25 * Math.sin(now / 140);
          ctx.strokeStyle = '#ffd75e';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(px, ropeY + 4, r * 1.35, r * 0.42, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        ctx.save();
        ctx.translate(px, ropeY + 2);
        ctx.rotate(side * -0.14 + Math.sin(now / 160 + i * 1.7) * 0.035);
        ctx.translate(-px, -(ropeY + 2));
        drawBean(ctx, px, py, r, COLORS[p.colorIndex] || '#888', {
          phase: now / 130 + i * 1.3,
          run: true,
          look: side,
          arms: 'wide',
          sweat: true,
          grin: winning,
          panic: !winning && Math.abs(pos) > 0.02,
          bob: Math.sin(now / 130 + i) * 1.5,
        });
        ctx.restore();
        drawPill(ctx, truncateName(p.name, 9), px, ropeY - r * 1.55, {
          align: 'center',
          bg: 'rgba(5,8,22,0.62)',
          border: `${color}99`,
          fg: '#f8fafc',
          font: '800 12px system-ui, sans-serif',
          h: 21,
          padX: 8,
        });
      });
      if (members.length > shown.length) {
        drawPill(ctx, `+${members.length - shown.length}`, t === 0 ? 30 : W - 30, ropeY + 52, {
          align: t === 0 ? 'left' : 'right',
          bg: `${color}44`,
          fg: '#fff',
          font: '800 14px system-ui, sans-serif',
          h: 24,
          padX: 9,
        });
      }
    }

    ctx.save();
    if (Math.abs(pos) > 0.02) {
      ctx.shadowColor = pos > 0 ? teamColors[0] : teamColors[1];
      ctx.shadowBlur = 22;
    }
    ctx.fillStyle = '#ffd75e';
    ctx.beginPath();
    ctx.arc(knotX, ropeY - 4 - Math.sin(now / 160) * 2, Math.max(13, H * 0.022), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#b45309';
    ctx.beginPath();
    ctx.arc(knotX - 4, ropeY - 8 - Math.sin(now / 160) * 2, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const cap = d
      ? `${teamNames[0]} ${wins[0]} : ${wins[1]} ${teamNames[1]}`
      : 'Készüljetek…';
    drawPill(ctx, cap, W / 2, H - 30, {
      align: 'center',
      bg: 'rgba(5,8,22,0.68)',
      border: 'rgba(255,255,255,0.16)',
      fg: '#f4f6ff',
      font: '800 16px system-ui, sans-serif',
      h: 32,
      padX: 16,
    });
    drawCountdownOverlay(ctx, W, H, now, mg.startsAt);
  }

  function buildFlagArena(st, mg) {
    const mem = { roundKey: '', burstAt: 0, burstColor: '#fff', results: {} };
    setupRawCanvas((now, ctx, canvas) => {
      const r = flagRoundData;
      if (!r) {
        setMGTimer(now, mg.startsAt, mg.startsAt);
      } else if (now <= r.endsAt) {
        setMGTimer(now, r.serverNow, r.endsAt);
      } else {
        const tt = $('mg-timer-text');
        if (tt) tt.textContent = '';
        const tf = $('mg-timer-fill');
        if (tf) tf.style.width = '0%';
      }
      drawFlag(now, ctx, canvas, st, mg, mem);
    });
  }

  function updateFlagArena() {}

  function drawFlag(now, ctx, canvas, st, mg, mem) {
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);
    const r = flagRoundData;
    const rv = flagRevealData;
    const total = (r && r.total) || mg.totalRounds || 18;
    const flagHex = (r && r.color && r.color.hex) || '#ef4444';
    const flagName = (rv && rv.color && rv.color.name) || (r && r.color && r.color.name) || '';
    if (r && mem.roundKey !== `${r.round}:${flagHex}`) {
      mem.roundKey = `${r.round}:${flagHex}`;
      mem.burstAt = now;
      mem.burstColor = flagHex;
    }
    const cx = W / 2;
    const poleTop = H * 0.13;
    const poleBottom = H * 0.71;
    const wave = (x, phase) => Math.sin(x * 6.4 - now / 220 + phase) * 12 * Math.min(1, x * 1.2);

    if (r) {
      drawPill(ctx, `${r.round} / ${total}. kör`, cx, 26, {
        align: 'center',
        bg: 'rgba(5,8,22,0.72)',
        border: 'rgba(255,255,255,0.18)',
        fg: '#f8fafc',
        font: '900 17px system-ui, sans-serif',
        h: 32,
        padX: 16,
      });
    }

    ctx.save();
    const poleGrad = ctx.createLinearGradient(cx - 8, 0, cx + 8, 0);
    poleGrad.addColorStop(0, '#475569');
    poleGrad.addColorStop(0.45, '#e2e8f0');
    poleGrad.addColorStop(1, '#64748b');
    ctx.fillStyle = poleGrad;
    roundRect(ctx, cx - 6, poleTop, 12, poleBottom - poleTop, 5);
    ctx.fill();
    ctx.fillStyle = '#ffd75e';
    ctx.beginPath();
    ctx.arc(cx, poleTop - 4, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff7d6';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    const fw = Math.min(W * 0.34, 440);
    const fh = Math.min(H * 0.25, 190);
    const fx0 = cx + 6;
    const fy0 = poleTop + 8;
    ctx.save();
    ctx.shadowColor = `${flagHex}aa`;
    ctx.shadowBlur = 26;
    ctx.beginPath();
    for (let s = 0; s <= 24; s++) {
      const k = s / 24;
      const x = fx0 + fw * k;
      const y = fy0 + wave(k * 1.55, 0);
      if (s === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let s = 24; s >= 0; s--) {
      const k = s / 24;
      const x = fx0 + fw * k;
      const y = fy0 + fh + wave(k * 1.55, 0.6);
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    const fg = ctx.createLinearGradient(fx0, fy0, fx0 + fw, fy0 + fh);
    fg.addColorStop(0, '#ffffff');
    fg.addColorStop(0.16, flagHex);
    fg.addColorStop(0.72, flagHex);
    fg.addColorStop(1, '#00000055');
    ctx.fillStyle = flagHex;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(fx0 + 2, fy0 + 4);
    for (let s = 0; s <= 24; s++) {
      const k = s / 24;
      ctx.lineTo(fx0 + fw * k, fy0 + wave(k * 1.55, 0) + 4);
    }
    for (let s = 24; s >= 0; s--) {
      const k = s / 24;
      ctx.lineTo(fx0 + fw * k, fy0 + wave(k * 1.55, 0) + 4 + fh * 0.26);
    }
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();

    const emblemX = fx0 + fw * 0.5;
    const emblemY = fy0 + fh * 0.5 + wave(0.5 * 1.55, 0);
    ctx.save();
    ctx.translate(emblemX, emblemY);
    ctx.globalAlpha = 0.92;
    drawStar(ctx, 0, 0, Math.min(fh * 0.26, 46));
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();

    if (now - mem.burstAt < 700) {
      const k = (now - mem.burstAt) / 700;
      ctx.save();
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = flagHex;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(cx, fy0 + fh * 0.5, fw * (0.35 + k * 0.65), 0, Math.PI * 2);
      ctx.stroke();
      for (let p = 0; p < 12; p++) {
        const a = (p / 12) * Math.PI * 2 + mem.burstAt;
        const rad = fw * (0.3 + k * 0.75);
        ctx.fillStyle = p % 2 ? '#ffffff' : flagHex;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * rad, fy0 + fh * 0.5 + Math.sin(a) * rad * 0.62, 5 * (1 - k), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (rv && flagName) {
      drawPill(ctx, flagName.toUpperCase(), cx, poleBottom + 12, {
        align: 'center',
        bg: 'rgba(5,8,22,0.72)',
        border: flagHex,
        fg: '#f8fafc',
        font: '900 20px system-ui, sans-serif',
        h: 36,
        padX: 18,
      });
    }

    const players = st.players;
    const n = Math.max(1, players.length);
    const cols = Math.min(n, 6);
    const rows = Math.ceil(n / cols);
    const areaTop = Math.max(H * 0.76, poleBottom + (rv ? 54 : 26));
    const areaH = Math.max(50, H - areaTop - 8);
    const cellW = W / cols;
    const cellH = areaH / rows;
    const lives = (rv && rv.lives) || (r && r.lives) || null;
    const maxLives = mg.maxLives || 3;
    const results = (rv && rv.results) || null;
    players.forEach((p, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const px = col * cellW + cellW / 2;
      const py = areaTop + row * cellH + cellH * 0.42;
      const color = COLORS[p.colorIndex] || '#888';
      const lv = lives && lives[p.id] !== undefined ? lives[p.id] : maxLives;
      const res = results ? results.find((x) => x.playerId === p.id) : null;
      const status = res ? res.status : null;
      const r2 = Math.min(21, Math.max(11, cellH * 0.26));
      const happy = status === 'ok';
      const bad = status === 'wrong' || status === 'late';
      const out = lv <= 0 || status === 'out';
      const bob = happy ? -Math.abs(Math.sin(now / 140 + i)) * 5 : 0;
      drawBean(ctx, px, py + bob, r2, color, {
        happy,
        dizzy: out || bad,
        panic: !res && !!r && now < r.endsAt,
        look: out || bad ? 0 : 1,
        arms: happy ? 'up' : 'side',
        phase: now / 140 + i,
        sweat: !res && !!r && now > r.endsAt - 700,
        crown: happy,
      });
      drawPill(ctx, truncateName(p.name, 9), px, py - r2 - 18, {
        align: 'center',
        bg: `${color}2c`,
        border: out ? 'rgba(255,255,255,0.14)' : `${color}88`,
        fg: '#f8fafc',
        font: '800 12px system-ui, sans-serif',
        h: 22,
        padX: 8,
      });
      for (let k = 0; k < maxLives; k++) {
        drawHeart(ctx, px - ((maxLives - 1) * 15) / 2 + k * 15, py + r2 + 13, 5.2, k < lv ? '#ff5b6e' : 'rgba(255,255,255,0.18)');
      }
      if (bad) {
        drawPill(ctx, status === 'late' ? 'KÉSŐ' : 'ROSSZ', px, py + r2 + 34, {
          align: 'center',
          bg: 'rgba(255,91,110,0.22)',
          border: '#ff6b81',
          fg: '#ff9aa8',
          font: '900 11px system-ui, sans-serif',
          h: 20,
          padX: 8,
        });
      }
    });
    drawCountdownOverlay(ctx, W, H, now, mg.startsAt);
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
      const r = Math.max(24, Math.min(40, R * 0.17));
      const holding = !!(d && d.holderId === p.id && !d.explosion);
      ctx.save();
      ctx.globalAlpha = out ? 0.3 : 1;
      drawBean(ctx, sx, sy, r, color, {
        dizzy: out,
        panic: holding,
        happy: !holding && !out && Math.sin(now / 300 + i) > -0.5,
        look: holding ? 0 : (cx - sx) / (Math.abs(cx - sx) + 80),
        phase: now / 120 + i,
        arms: holding ? 'up' : 'side',
        sweat: holding,
        bob: holding ? Math.sin(now / 70) * 2 : Math.sin(now / 220 + i) * 1.5,
        outline: holding ? '#ff8a96' : 'rgba(255,255,255,0.88)',
      });
      drawPill(ctx, truncateName(p.name, 10), sx, sy + r + 24, {
        align: 'center',
        bg: 'rgba(5,8,22,0.66)',
        border: holding ? '#ff5b6e' : 'rgba(255,255,255,0.14)',
        fg: '#f8fafc',
        font: '800 13px system-ui, sans-serif',
        h: 23,
        padX: 8,
      });
      const lifeMax = mg.startLives || 5;
      const lifeStep = lifeMax > 1 ? Math.min(18, 80 / (lifeMax - 1)) : 0;
      const lifeR = lifeMax > 5 ? 3.4 : 5.2;
      for (let k = 0; k < lifeMax; k++) {
        drawHeart(ctx, sx - ((lifeMax - 1) * lifeStep) / 2 + k * lifeStep, sy + r + 45, lifeR, k < lv ? '#ff5b6e' : 'rgba(255,255,255,0.18)');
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
    const mem = { disp: [0, 0], prevProg: [0, 0], active: [null, null] };
    setupCanvasArena(mg, (now, ctx, canvas) => drawRelay(now, ctx, canvas, st, mg, mem));
  }

  function drawRelay(now, ctx, canvas, st, mg, mem) {
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);
    const teamNames = mg.teamNames || ['Piros csapat', 'Kék csapat'];
    const teamColors = mg.teamColors || ['#b06a63', '#4f78a8'];
    const target = mg.target || 540;
    const legTaps = mg.legTaps || 45;
    const d = raceData && raceData.game === 'relay' ? raceData : null;
    const tgt = (d && d.target) || target;

    const trackX0 = 104;
    const trackX1 = W - 92;
    const trackW = Math.max(120, trackX1 - trackX0);
    const laneYs = [H * 0.42, H * 0.67];

    for (let t = 0; t < 2; t++) {
      const color = teamColors[t] || '#888';
      const prog = d ? Math.max(0, d.progress[t] || 0) : 0;
      mem.disp[t] = (prog / tgt) * trackW;

      const cardW = W / 2 - 34;
      const cardX = t === 0 ? 22 : W / 2 + 12;
      ctx.save();
      roundRect(ctx, cardX, 14, cardW, 72, 20);
      ctx.fillStyle = 'rgba(8,13,32,0.78)';
      ctx.fill();
      ctx.strokeStyle = `${color}aa`;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();
      drawPill(ctx, teamNames[t], cardX + 14, 38, {
        bg: `${color}2e`,
        border: color,
        fg: '#f8fafc',
        font: '900 19px system-ui, sans-serif',
        h: 32,
        padX: 14,
      });
      drawPill(ctx, `${Math.round(prog)} / ${tgt}`, cardX + cardW - 14, 38, {
        align: 'right',
        bg: `${color}2a`,
        border: color,
        fg: '#f8fafc',
        font: '900 18px system-ui, sans-serif',
        h: 32,
        padX: 13,
      });
      const ids =
        (mg.teamIds && mg.teamIds[t]) ||
        st.players.filter((p) => mg.teams && mg.teams[p.id] === t).map((p) => p.id);
      const activeId = d && d.active ? d.active[t] : null;
      ids.slice(0, 6).forEach((id, i) => {
        const p = st.players.find((x) => x.id === id);
        if (!p) return;
        const px = cardX + 26 + i * 24;
        const py = 68;
        const act = id === activeId && prog < tgt;
        if (act) {
          ctx.save();
          ctx.globalAlpha = 0.5 + 0.3 * Math.sin(now / 140);
          ctx.fillStyle = '#ffd75e';
          ctx.beginPath();
          ctx.arc(px, py, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = COLORS[p.colorIndex] || '#888';
        ctx.beginPath();
        ctx.arc(px, py, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = act ? '#0f172a' : 'rgba(255,255,255,0.55)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      });
      if (ids.length > 6) {
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '800 12px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`+${ids.length - 6}`, cardX + 26 + 6 * 24, 68);
      }
    }

    for (let t = 0; t < 2; t++) {
      const color = teamColors[t] || '#888';
      const ly = laneYs[t];
      const prog = d ? Math.max(0, d.progress[t] || 0) : 0;
      ctx.save();
      roundRect(ctx, 40, ly - 46, W - 80, 92, 24);
      ctx.fillStyle = 'rgba(10,14,30,0.5)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.1)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      const stripe = ctx.createLinearGradient(trackX0, 0, trackX1, 0);
      stripe.addColorStop(0, `${color}25`);
      stripe.addColorStop(1, `${color}44`);
      ctx.fillStyle = stripe;
      roundRect(ctx, trackX0 - 12, ly - 10, trackW + 24, 20, 10);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.lineWidth = 2;
      ctx.setLineDash([9, 13]);
      ctx.beginPath();
      ctx.moveTo(trackX0, ly + 26);
      ctx.lineTo(trackX1, ly + 26);
      ctx.stroke();
      ctx.setLineDash([]);

      const legs = Math.ceil(tgt / legTaps);
      for (let k = 1; k < legs; k++) {
        const mx = trackX0 + (k * legTaps * trackW) / tgt;
        ctx.save();
        ctx.translate(mx, ly - 26);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = 'rgba(255,215,94,0.55)';
        ctx.fillRect(-4, -4, 8, 8);
        ctx.restore();
      }

      const fx = trackX1 + 8;
      for (let cy = 0; cy < 8; cy++) {
        for (let cx = 0; cx < 2; cx++) {
          ctx.fillStyle = (cx + cy) % 2 ? '#f8fafc' : '#0f172a';
          ctx.fillRect(fx + cx * 10, ly - 36 + cy * 9, 10, 9);
        }
      }
      drawPill(ctx, 'CÉL', trackX1 + 20, ly - 56, {
        align: 'center',
        bg: 'rgba(5,8,22,0.65)',
        fg: '#ffd75e',
        font: '900 13px system-ui, sans-serif',
        h: 22,
        padX: 8,
      });

      const started = now >= mg.startsAt;
      if (started) {
        const rx = trackX0 + mem.disp[t];
        const r = Math.min(26, Math.max(16, H * 0.055));
        const running = d && prog > 0 && prog < tgt;
        const activeId = d && d.active ? d.active[t] : null;
        const activeP = activeId ? st.players.find((p) => p.id === activeId) : null;
        const activeColor = activeP ? COLORS[activeP.colorIndex] || color : color;
        for (let s = 0; s < 3; s++) {
          ctx.strokeStyle = `rgba(255,255,255,${0.3 - s * 0.07})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(rx - r * (1.35 + s * 0.45), ly - 6 - s * 7);
          ctx.lineTo(rx - r * (2.3 + s * 0.5), ly - 6 - s * 7);
          ctx.stroke();
        }
        const isActive = !!activeP;
        if (isActive) {
          ctx.save();
          ctx.globalAlpha = 0.45 + 0.3 * Math.sin(now / 150);
          ctx.strokeStyle = '#ffd75e';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(rx, ly + 22, r * 1.35, r * 0.4, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        drawBean(ctx, rx, ly - r * 0.15 + Math.abs(Math.sin(now / 85 + t)) * -3, r, activeColor, {
          phase: now / 75 + t,
          run: running || isActive,
          look: 1,
          arms: 'wide',
          sweat: isActive,
          happy: prog >= tgt,
          crown: prog >= tgt,
          bob: Math.sin(now / 85 + t) * 2,
        });
        ctx.save();
        ctx.strokeStyle = '#ffd75e';
        ctx.lineWidth = Math.max(4, r * 0.18);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(rx + r * 0.7, ly + r * 0.1);
        ctx.lineTo(rx + r * 1.45, ly - r * 0.38);
        ctx.stroke();
        ctx.restore();
        const nameText = activeP ? activeP.name : prog >= tgt ? 'CÉL!' : '';
        if (nameText) {
          drawPill(ctx, truncateName(nameText, 10), rx, ly - r * 1.85, {
            align: 'center',
            bg: isActive ? 'rgba(255,215,94,0.9)' : 'rgba(5,8,22,0.7)',
            fg: isActive ? '#1b1233' : '#f8fafc',
            font: '900 13px system-ui, sans-serif',
            h: 24,
            padX: 9,
          });
        }
        if (isActive && running) {
          const p = 0.5 + 0.5 * Math.sin(now / 130);
          drawPill(ctx, 'MOST!', rx, ly - r * 1.85 - 26, {
            align: 'center',
            bg: '#ffd75e',
            fg: '#1b1233',
            font: '900 12px system-ui, sans-serif',
            h: 21,
            padX: 9,
            border: `rgba(255,255,255,${0.4 + p * 0.5})`,
          });
        }
      }
    }

    const msg = !d || now < mg.startsAt ? 'Készüljetek…' : now > mg.startsAt + mg.duration ? 'Vége' : 'Csak az aktív futó nyomhat.';
    drawPill(ctx, msg, W / 2, H - 28, {
      align: 'center',
      bg: 'rgba(5,8,22,0.68)',
      border: 'rgba(255,255,255,0.16)',
      fg: '#f4f6ff',
      font: '800 16px system-ui, sans-serif',
      h: 32,
      padX: 16,
    });
    drawCountdownOverlay(ctx, W, H, now, mg.startsAt);
  }

  function buildHeistArena(st, mg) {
    const mem = { prevS: null, prevG: null, coins: [] };
    setupCanvasArena(mg, (now, ctx, canvas) => drawHeist(now, ctx, canvas, st, mg, mem));
  }

  function drawHeist(now, ctx, canvas, st, mg, mem) {
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);
    const soloP = st.players.find((p) => p.id === mg.soloId);
    const hunters = st.players.filter((p) => p.id !== mg.soloId);
    const soloColor = mg.soloColor || '#c99a5b';
    const hunterColor = mg.hunterColor || '#4f78a8';
    const target = mg.target || 560;
    const d = heistData;
    const tgt = (d && d.target) || target;
    const s = d ? Math.max(0, d.soloProgress) : 0;
    const g = d ? Math.max(0, d.gangProgress) : 0;
    const pctS = Math.min(1, s / tgt);
    const pctG = Math.min(1, g / tgt);
    const vx = W * 0.5;
    const vy = H * 0.44;
    const Rv = Math.min(W * 0.115, H * 0.18);
    const floorY = H * 0.74;

    if (mem.prevS !== null && s > mem.prevS) {
      for (let k = 0; k < 3; k++) {
        mem.coins.push({ born: now, sx: vx - Rv * 0.4, sy: vy, tx: W * 0.16 + pctS * W * 0.15, ty: floorY - 24, off: k * 90 });
      }
    }
    if (mem.prevG !== null && g > mem.prevG) {
      mem.coins.push({ born: now, sx: vx + Rv * 0.4, sy: vy, tx: W * 0.84, ty: floorY - 24, off: 0, alarm: true });
    }
    mem.prevS = s;
    mem.prevG = g;

    const floor = ctx.createLinearGradient(0, floorY - 30, 0, H);
    floor.addColorStop(0, 'rgba(30,41,80,0.15)');
    floor.addColorStop(1, 'rgba(5,8,22,0.55)');
    ctx.fillStyle = floor;
    ctx.fillRect(0, floorY - 20, W, H - floorY + 20);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(20, floorY + 14);
    ctx.lineTo(W - 20, floorY + 14);
    ctx.stroke();

    const cardW = W / 2 - 34;
    for (let t = 0; t < 2; t++) {
      const color = t === 0 ? soloColor : hunterColor;
      const x0 = t === 0 ? 22 : W / 2 + 12;
      ctx.save();
      roundRect(ctx, x0, 14, cardW, 78, 20);
      ctx.fillStyle = 'rgba(8,13,32,0.8)';
      ctx.fill();
      ctx.strokeStyle = `${color}aa`;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();
      drawPill(ctx, t === 0 ? mg.soloRole || 'Tolvaj' : mg.hunterRole || 'Őrök', x0 + 14, 38, {
        bg: `${color}33`,
        border: color,
        fg: '#f8fafc',
        font: '900 18px system-ui, sans-serif',
        h: 31,
        padX: 13,
      });
      const val = t === 0 ? s : g;
      drawPill(ctx, `${Math.floor(val)} / ${tgt}`, x0 + cardW - 14, 38, {
        align: 'right',
        bg: `${color}2a`,
        border: color,
        fg: '#f8fafc',
        font: '900 18px system-ui, sans-serif',
        h: 31,
        padX: 13,
      });
      if (t === 0) {
        if (soloP) {
          ctx.fillStyle = COLORS[soloP.colorIndex] || '#888';
          ctx.beginPath();
          ctx.arc(x0 + 24, 70, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#e2e8f0';
          ctx.font = '800 14px system-ui, sans-serif';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(truncateName(soloP.name, 18), x0 + 38, 70);
        }
      } else {
        hunters.slice(0, 6).forEach((p, i) => {
          ctx.fillStyle = COLORS[p.colorIndex] || '#888';
          ctx.beginPath();
          ctx.arc(x0 + 24 + i * 22, 70, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.4)';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        });
        if (hunters.length) {
          ctx.fillStyle = '#e2e8f0';
          ctx.font = '800 13px system-ui, sans-serif';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(truncateName(hunters[0].name, 13) + (hunters.length > 1 ? ` +${hunters.length - 1}` : ''), x0 + 24 + Math.min(6, hunters.length) * 22 + 6, 70);
        }
      }
    }

    ctx.save();
    const beamA = now / (900 - pctG * 550);
    for (let b = 0; b < 2; b++) {
      const a = beamA + b * Math.PI;
      const grad = ctx.createLinearGradient(vx, vy - Rv - 26, vx + Math.cos(a) * Rv * 3.6, vy - Rv - 26 + Math.sin(a) * Rv * 3.6);
      const col = b === 0 ? '255,91,110' : '96,165,250';
      grad.addColorStop(0, `rgba(${col},${0.16 + pctG * 0.28})`);
      grad.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(vx, vy - Rv - 26);
      ctx.lineTo(vx + Math.cos(a - 0.16) * Rv * 4, vy - Rv - 26 + Math.sin(a - 0.16) * Rv * 4);
      ctx.lineTo(vx + Math.cos(a + 0.16) * Rv * 4, vy - Rv - 26 + Math.sin(a + 0.16) * Rv * 4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.translate(vx, vy);
    const outer = ctx.createRadialGradient(0, 0, Rv * 0.2, 0, 0, Rv * 1.28);
    outer.addColorStop(0, '#334155');
    outer.addColorStop(1, '#0f172a');
    ctx.fillStyle = outer;
    ctx.beginPath();
    ctx.arc(0, 0, Rv * 1.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(0, 0, Rv * 1.13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = hunterColor;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(0, 0, Rv * 1.13, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pctG);
    ctx.stroke();
    ctx.strokeStyle = soloColor;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 0, Rv * 1.0, Math.PI / 2, Math.PI / 2 + Math.PI * 2 * pctS);
    ctx.stroke();
    const openGlow = ctx.createRadialGradient(0, 0, Rv * 0.05, 0, 0, Rv);
    openGlow.addColorStop(0, `rgba(255,215,94,${0.12 + pctS * 0.45})`);
    openGlow.addColorStop(1, '#1e293b');
    const door = ctx.createRadialGradient(-Rv * 0.25, -Rv * 0.3, Rv * 0.1, 0, 0, Rv * 0.9);
    door.addColorStop(0, '#d7deea');
    door.addColorStop(0.45, '#7c8aa5');
    door.addColorStop(1, '#334155');
    ctx.fillStyle = pctS > 0.75 ? openGlow : door;
    ctx.beginPath();
    ctx.arc(0, 0, Rv * 0.86, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 5;
    ctx.stroke();
    if (pctS <= 0.75) {
      ctx.save();
      ctx.rotate(now / 3200 + pctG * 2.4);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      for (let k = 0; k < 4; k++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, -Rv * 0.12);
        ctx.lineTo(0, -Rv * 0.68);
        ctx.stroke();
      }
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(0, 0, Rv * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      const cg = ctx.createRadialGradient(0, 0, 4, 0, 0, Rv * 0.85);
      cg.addColorStop(0, 'rgba(255,247,214,0.95)');
      cg.addColorStop(0.45, 'rgba(255,215,94,0.7)');
      cg.addColorStop(1, 'rgba(255,183,77,0.05)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, Rv * 0.82, 0, Math.PI * 2);
      ctx.fill();
      for (let k = 0; k < 5; k++) {
        const a = k * 1.3 + now / 800;
        const rr = Rv * (0.25 + 0.12 * (k % 3));
        ctx.fillStyle = '#ffd75e';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    ctx.save();
    ctx.fillStyle = '#1e293b';
    roundRect(ctx, vx - Rv * 0.32, vy - Rv * 1.42, Rv * 0.64, Rv * 0.36, Rv * 0.1);
    ctx.fill();
    const beaconOn = pctG > 0.12;
    const beaconPulse = 0.5 + 0.5 * Math.sin(now / 120);
    ctx.fillStyle = beaconOn ? (Math.floor(now / 160) % 2 ? '#ff5b6e' : '#60a5fa') : '#475569';
    if (beaconOn) {
      ctx.shadowColor = ctx.fillStyle;
      ctx.shadowBlur = 18 + beaconPulse * 16;
    }
    ctx.beginPath();
    ctx.arc(vx, vy - Rv * 1.42, Rv * 0.2, Math.PI, 0);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.restore();

    const thrX = W * 0.13 + pctS * W * 0.15;
    const thrR = Math.min(25, Math.max(16, H * 0.052));
    const thrBob = Math.abs(Math.sin(now / 260)) * 2;
    ctx.save();
    ctx.translate(thrX, floorY);
    const bagR = thrR * (0.9 + pctS * 0.45);
    ctx.fillStyle = '#8b5a2b';
    ctx.beginPath();
    ctx.ellipse(-bagR * 0.75, -bagR * 0.95, bagR * 0.72, bagR * 0.8, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f1c27d';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#ffd75e';
    ctx.font = `900 ${Math.round(bagR * 0.72)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('$', -bagR * 0.75, -bagR * 0.98);
    ctx.restore();
    if (soloP) {
      drawBean(ctx, thrX, floorY - thrR - 6 - thrBob, thrR, COLORS[soloP.colorIndex] || soloColor, {
        mask: true,
        phase: now / 260,
        look: 1,
        arms: 'side',
        grin: true,
        sweat: pctS < 1,
        bob: 0,
      });
      drawPill(ctx, truncateName(soloP.name, 10), thrX, floorY - thrR * 2.4, {
        align: 'center',
        bg: 'rgba(5,8,22,0.68)',
        border: soloColor,
        fg: '#f8fafc',
        font: '800 12px system-ui, sans-serif',
        h: 22,
        padX: 8,
      });
    }

    hunters.slice(0, 5).forEach((p, i) => {
      const hx = W * 0.72 + i * Math.min(62, W * 0.052) - pctG * W * 0.13;
      const hr = Math.min(21, Math.max(12, H * 0.042));
      const hy = floorY - hr - 4 - (i % 2) * 8;
      const running = g > 0;
      drawBean(ctx, hx, hy + Math.sin(now / 120 + i) * 2.5, hr, COLORS[p.colorIndex] || hunterColor, {
        hat: '#1e3a8a',
        phase: now / 110 + i * 1.4,
        run: running,
        look: -1,
        arms: 'wide',
        panic: pctG > 0.6,
        sweat: true,
      });
      drawPill(ctx, truncateName(p.name, 8), hx, hy - hr * 1.65, {
        align: 'center',
        bg: 'rgba(5,8,22,0.62)',
        fg: '#e2e8f0',
        font: '800 11px system-ui, sans-serif',
        h: 20,
        padX: 7,
      });
    });

    mem.coins = mem.coins.filter((c) => now - c.born < 620 + c.off);
    for (const c of mem.coins) {
      const age = now - c.born - c.off;
      if (age < 0) continue;
      const k = Math.min(1, age / 520);
      if (k >= 1) continue;
      const x = c.sx + (c.tx - c.sx) * k;
      const y = c.sy + (c.ty - c.sy) * k - Math.sin(Math.PI * k) * 60;
      ctx.save();
      ctx.globalAlpha = Math.min(1, (1 - k) * 2.5);
      ctx.fillStyle = c.alarm ? '#ff5b6e' : '#ffd75e';
      ctx.beginPath();
      ctx.arc(x, y, c.alarm ? 6 : 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff3c4';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    let cap = 'Készülj…';
    if (now >= mg.startsAt && now <= mg.startsAt + mg.duration) {
      if (s > g) cap = 'A Tolvaj jár előrébb!';
      else if (g > s) cap = 'Az Őrök közelednek a riasztáshoz!';
      else cap = 'Fej-fej mellett!';
    } else if (now > mg.startsAt + mg.duration) cap = 'Vége!';
    drawPill(ctx, cap, W / 2, H - 28, {
      align: 'center',
      bg: 'rgba(5,8,22,0.68)',
      border: 'rgba(255,255,255,0.16)',
      fg: '#f4f6ff',
      font: '800 16px system-ui, sans-serif',
      h: 32,
      padX: 16,
    });
    drawCountdownOverlay(ctx, W, H, now, mg.startsAt);
  }

  function buildTowerArena(st, mg) {
    const mem = { solidSeen: new Set(), flashIds: new Set(), flashUntil: 0, bodyFlashAt: 0 };
    setupCanvasArena(mg, (now, ctx, canvas) => drawTower(now, ctx, canvas, st, mg, mem));
  }

  function drawTowerPiece(ctx, body, scale, cx, groundY, opts) {
    opts = opts || {};
    const solid = !!body.solid;
    const px = cx + body.x * scale;
    const py = groundY - body.y * scale;
    const size = Math.max(5, scale - Math.max(2, scale * 0.045));
    const rad = Math.max(2, size * 0.12);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-(body.angle || 0));
    if (opts.glow || opts.flash) {
      let maxR = 0;
      for (const [bx, by] of body.boxes || []) maxR = Math.max(maxR, Math.hypot(bx, by) * scale + scale * 0.7);
      ctx.save();
      ctx.globalAlpha = opts.flash ? 0.55 + 0.35 * Math.sin(performance.now() / 70) : 0.35 + 0.2 * Math.sin(performance.now() / 220);
      ctx.strokeStyle = opts.flash ? '#fff7d6' : (body.color || '#fff');
      ctx.lineWidth = opts.flash ? 5 : 3;
      ctx.shadowColor = opts.flash ? '#fff7d6' : (body.color || '#fff');
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(0, 0, maxR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    for (const [bx, by] of body.boxes || []) {
      const sx = bx * scale - size / 2;
      const sy = -by * scale - size / 2;
      ctx.save();
      if (solid) {
        ctx.shadowColor = 'rgba(226,232,240,0.5)';
        ctx.shadowBlur = 6;
      }
      ctx.fillStyle = body.color;
      roundRect(ctx, sx, sy, size, size, rad);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = solid ? Math.max(2.4, size * 0.08) : Math.max(1.4, scale * 0.04);
      ctx.strokeStyle = solid ? 'rgba(241,245,249,0.92)' : 'rgba(8,12,28,0.55)';
      ctx.stroke();
      ctx.fillStyle = solid ? 'rgba(255,255,255,0.34)' : 'rgba(255,255,255,0.24)';
      roundRect(ctx, sx + size * 0.1, sy + size * 0.08, size * 0.8, size * 0.22, rad * 0.6);
      ctx.fill();
      ctx.restore();
    }
    if (solid) {
      const lr = Math.max(5, Math.min(11, scale * 0.21));
      ctx.save();
      ctx.translate(0, 0);
      ctx.fillStyle = 'rgba(8,13,32,0.78)';
      ctx.beginPath();
      ctx.arc(0, 0, lr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = Math.max(1.6, lr * 0.22);
      ctx.beginPath();
      ctx.arc(0, -lr * 0.16, lr * 0.34, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      roundRect(ctx, -lr * 0.46, -lr * 0.08, lr * 0.92, lr * 0.68, lr * 0.16);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawTower(now, ctx, canvas, st, mg, mem) {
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
      for (const b of snap.tower || []) {
        if (b.solid && !mem.solidSeen.has(b.id)) {
          mem.solidSeen.add(b.id);
          mem.flashIds.add(b.id);
          mem.flashUntil = now + 1400;
          mem.bodyFlashAt = now;
        }
      }
      if (now > mem.flashUntil && mem.flashIds.size) mem.flashIds.clear();
    }
    const tower = (snap && snap.tower) || [];
    const active = snap && snap.active;
    const half = (snap && snap.arena && snap.arena.half) || (mg.arena && mg.arena.half) || 6.5;
    let maxTop = 6.2;
    for (const b of tower) {
      let r = 0.5;
      for (const [bx, by] of b.boxes || []) r = Math.max(r, Math.hypot(bx, by) + 0.65);
      maxTop = Math.max(maxTop, b.y + r);
    }
    if (active) {
      let r = 0.5;
      for (const [bx, by] of active.boxes || []) r = Math.max(r, Math.hypot(bx, by) + 0.65);
      maxTop = Math.max(maxTop, active.y + r);
    }
    const padTop = 16;
    const groundY = H - 62;
    const availH = groundY - padTop;
    const scale = Math.max(12, Math.min((W - 52) / (half * 2 + 1), availH / (maxTop + 0.9)));
    const cx = W / 2;

    const bg = ctx.createRadialGradient(cx, groundY - Math.min(maxTop, 12) * scale * 0.45, 20, cx, groundY, Math.max(W, H) * 0.62);
    bg.addColorStop(0, 'rgba(255,183,77,0.16)');
    bg.addColorStop(0.55, 'rgba(96,165,250,0.06)');
    bg.addColorStop(1, 'rgba(5,8,22,0)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const platformW = half * 2 * scale + 48;
    ctx.save();
    ctx.fillStyle = 'rgba(12,19,45,0.82)';
    ctx.strokeStyle = 'rgba(255,215,94,0.55)';
    ctx.lineWidth = 3;
    ctx.shadowColor = 'rgba(255,215,94,0.25)';
    ctx.shadowBlur = 16;
    roundRect(ctx, cx - platformW / 2, groundY + 2, platformW, 16, 8);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.stroke();
    ctx.restore();

    if (snap) {
      if (active) {
        const ax = cx + active.x * scale;
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.25)';
        ctx.setLineDash([5, 10]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ax, groundY - 4);
        ctx.lineTo(ax, groundY - active.y * scale);
        ctx.stroke();
        ctx.restore();
      }
      for (const b of tower) {
        const flash = mem.flashIds.has(b.id);
        drawTowerPiece(ctx, b, scale, cx, groundY, { flash });
      }
      if (active) {
        drawTowerPiece(ctx, active, scale, cx, groundY, { glow: true });
      }
    } else {
      drawPill(ctx, 'Készülj…', cx, groundY - 24, {
        align: 'center',
        bg: 'rgba(5,8,22,0.65)',
        fg: '#f8fafc',
        font: '900 22px system-ui, sans-serif',
        h: 38,
        padX: 18,
      });
    }

    let cap = '';
    if (now < mg.startsAt) cap = '';
    else if (snap && snap.toppling) {
      const lo = st.players.find((p) => p.id === snap.loserId);
      cap = `${lo ? lo.name : '?'} ledöntötte a tornyot!`;
    } else if (active) {
      const p = st.players.find((x) => x.id === active.playerId);
      if (p) cap = `${p.name} rak`;
    } else if (snap && snap.phase === 'falling') {
      cap = 'Zuhan…';
    } else if (now >= mg.startsAt) {
      cap = 'Következő blokk…';
    }
    if (cap) {
      ctx.save();
      ctx.font = '800 24px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tw = ctx.measureText(cap).width;
      ctx.fillStyle = 'rgba(5,8,22,0.68)';
      roundRect(ctx, cx - tw / 2 - 18, groundY + 28, tw + 36, 36, 18);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      if (active && !(snap && snap.toppling)) {
        const p = st.players.find((x) => x.id === active.playerId);
        ctx.fillStyle = (p && COLORS[p.colorIndex]) || '#f8fafc';
      }
      ctx.fillText(cap, cx, groundY + 47);
      ctx.restore();
    }
    if (mem.flashIds.size && now < mem.flashUntil) {
      drawPill(ctx, 'Blokkok rögzítve!', cx, 26, {
        align: 'center',
        bg: 'rgba(226,232,240,0.18)',
        border: '#e2e8f0',
        fg: '#f8fafc',
        font: '900 16px system-ui, sans-serif',
        h: 30,
        padX: 14,
      });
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
    else if (mg.type === 'brawl') buildBumperArena(st, mg);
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
