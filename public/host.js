(() => {
  'use strict';

  const COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#a855f7', '#f97316', '#ec4899', '#14b8a6'];
  const ROUND_OPTIONS = [5, 8, 10, 15];
  const BOARD_LEN = 32;

  const $ = (id) => document.getElementById(id);
  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function offsetTransform(dx, dy) {
    return `translate(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px))`;
  }

  const socket = io();
  let state = null;
  let clockOffset = 0;
  let serverPlayUrl = '';

  function serverNow() {
    return Date.now() + clockOffset;
  }

  function syncClock(v) {
    if (typeof v === 'number') clockOffset = v - Date.now();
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
      sessionStorage.setItem('pm_host_code', res.code);
      sessionStorage.setItem('pm_host_token', res.hostToken);
      if (state && state.phase === 'lobby') renderLobby(state);
    });
  }

  function getJoinUrl() {
    return serverPlayUrl || `${location.origin}/play`;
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
  let lastMoveSeq = -1;
  let boardGen = 0;
  let tileEls = new Map();
  const tokenEls = new Map();

  const DICE_ANIM_MS = 2400;
  const MOVE_STEP_MS = 140;
  const DICE_FACES = ['front', 'back', 'right', 'left', 'top', 'bottom'];
  let diceAnimSeq = -1;
  let diceAnimDone = false;
  let diceFaceTimer = null;
  let diceEndTimer = null;

  function stopDiceTimers() {
    if (diceFaceTimer) {
      clearInterval(diceFaceTimer);
      diceFaceTimer = null;
    }
    if (diceEndTimer) {
      clearTimeout(diceEndTimer);
      diceEndTimer = null;
    }
  }

  function diceFaceValues(value) {
    return DICE_FACES.map((_, i) => ((value - 1 + i) % 10) + 1);
  }

  function diceCubeHtml(value, rolling) {
    const vals = diceFaceValues(value);
    const faces = DICE_FACES.map(
      (f, i) => `<div class="dice-face dice-${f}"><span>${rolling ? '?' : vals[i]}</span></div>`
    ).join('');
    return `<div class="dice-scene"><div class="dice-cube ${rolling ? 'rolling' : ''}">${faces}</div></div>`;
  }

  function diceResultHtml(value, moverName) {
    return `${diceCubeHtml(value, false)}<span class="dice-caption">${esc(moverName)} dobott</span>`;
  }

  function startDiceAnimation(lm, moverName) {
    stopDiceTimers();
    diceAnimSeq = lm.seq;
    diceAnimDone = false;
    const el = $('center-dice');
    el.dataset.html = '';
    el.innerHTML = `${diceCubeHtml(lm.dice, true)}<span class="dice-caption">${esc(moverName)} dob…</span>`;
    const cube = el.querySelector('.dice-cube');
    const setFaces = (vals) => {
      if (!cube) return;
      cube.querySelectorAll('.dice-face span').forEach((s, i) => {
        s.textContent = String(vals[i % vals.length]);
      });
    };
    diceFaceTimer = setInterval(() => {
      setFaces(Array.from({ length: DICE_FACES.length }, () => 1 + Math.floor(Math.random() * 10)));
    }, 85);
    diceEndTimer = setTimeout(() => {
      stopDiceTimers();
      diceAnimDone = true;
      if (cube && cube.isConnected) {
        cube.classList.remove('rolling');
        setFaces(diceFaceValues(lm.dice));
      }
      if (state && state.lastMove && state.lastMove.seq === lm.seq) {
        const mover = state.players.find((p) => p.id === lm.playerId);
        setHTML(el, diceResultHtml(lm.dice, mover ? mover.name : ''));
      }
    }, DICE_ANIM_MS);
  }

  function pctForIndex(i) {
    let col;
    let row;
    if (i <= 10) {
      col = i;
      row = 0;
    } else if (i <= 16) {
      col = 10;
      row = i - 10;
    } else if (i <= 26) {
      col = 10 - (i - 16);
      row = 6;
    } else {
      col = 0;
      row = 6 - (i - 26);
    }
    return { left: 6 + col * 8.8, top: 11 + row * 13 };
  }

  function resetBoardLocal() {
    boardGen += 1;
    localPos = {};
    lastMoveSeq = -1;
    stopDiceTimers();
    diceAnimSeq = -1;
    diceAnimDone = false;
    tokenEls.forEach((el) => el.remove());
    tokenEls.clear();
    tileEls.clear();
    $('board-tiles').innerHTML = '';
    $('board-tokens').innerHTML = '';
  }

  function buildTiles(spaces) {
    const wrap = $('board-tiles');
    wrap.innerHTML = '';
    tileEls.clear();
    spaces.forEach((type, i) => {
      const el = document.createElement('div');
      let cls = 'tile';
      let label = '';
      if (type === 'blue') {
        cls += ' tile-blue';
        label = '+3';
      } else if (type === 'red') {
        cls += ' tile-red';
        label = '−2';
      } else if (type === 'chance') {
        cls += ' tile-chance';
        label = '?';
      } else {
        cls += ' tile-start';
        label = 'RAJT';
      }
      el.className = cls;
      el.textContent = label;
      const pct = pctForIndex(i);
      el.style.left = pct.left + '%';
      el.style.top = pct.top + '%';
      wrap.appendChild(el);
      tileEls.set(i, el);
    });
  }

  function renderStar(starIndex) {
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
    $('star-hint').textContent = `${starIndex + 1}. mező`;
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
      const pct = pctForIndex(pos);
      const n = list.length;
      const radius = n <= 1 ? 0 : n <= 4 ? 23 : n <= 6 ? 29 : 34;
      list.forEach((p, k) => {
        let el = tokenEls.get(p.id);
        const initial = (p.name[0] || '?').toUpperCase();
        if (!el) {
          el = document.createElement('div');
          el.className = 'token';
          el.textContent = initial;
          el.style.background = COLORS[p.colorIndex] || '#888';
          layer.appendChild(el);
          tokenEls.set(p.id, el);
        }
        if (el.textContent !== initial) el.textContent = initial;
        const ang = -Math.PI / 2 + (2 * Math.PI * k) / Math.max(1, n);
        const dx = Math.cos(ang) * radius;
        const dy = Math.sin(ang) * radius;
        el.style.left = pct.left + '%';
        el.style.top = pct.top + '%';
        el.style.transform = offsetTransform(dx, dy);
        el.classList.toggle('active', state.phase === 'board' && state.currentPlayerId === p.id);
        el.classList.toggle('offline', !p.connected);
      });
    }
  }

  function animateMove(lm) {
    const gen = boardGen;
    const pid = lm.playerId;
    if (localPos[pid] === undefined) localPos[pid] = lm.from;
    let cur = localPos[pid];
    if (cur === lm.to) return;
    let guard = 0;
    const step = () => {
      if (gen !== boardGen) return;
      if (cur === lm.to || guard++ > 40) {
        localPos[pid] = lm.to;
        renderTokens();
        return;
      }
      cur = (cur + 1) % BOARD_LEN;
      localPos[pid] = cur;
      renderTokens();
      setTimeout(step, MOVE_STEP_MS);
    };
    setTimeout(step, DICE_ANIM_MS + 150);
  }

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
    $('player-count').textContent = `${st.players.length} / 8`;
    const lp = $('lobby-players');
    if (!st.players.length) {
      setHTML(lp, '<div class="lobby-empty">Még nincs játékos. Csatlakozz telefonnal a fenti címen!</div>');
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
    startBtn.textContent =
      active < 2 ? `Legalább 2 játékos kell (${active}/8)` : `Indítás – ${active} játékos`;
  }

  function renderBoard(st) {
    showScreen('board');
    $('board-round').textContent = `${st.round} / ${st.roundsTotal}. kör`;
    $('board-code').textContent = st.code;
    if (tileEls.size !== st.spaces.length) buildTiles(st.spaces);
    renderStar(st.starIndex);
    for (const p of st.players) {
      if (localPos[p.id] === undefined) localPos[p.id] = p.pos;
    }
    renderTokens();

    const cards = st.players
      .map((p) => {
        const active = st.currentPlayerId === p.id;
        return `<div class="pcard ${active ? 'active' : ''} ${p.connected ? '' : 'offline'}">
          <div class="pavatar" style="background:${COLORS[p.colorIndex] || '#888'}">${esc((p.name[0] || '?').toUpperCase())}</div>
          <div class="pname">${esc(p.name)}</div>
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
    if (cur) {
      const dot = `<span class="dot" style="background:${COLORS[cur.colorIndex] || '#888'};width:18px;height:18px"></span>`;
      if (st.step === 'starPrompt') turnHtml = `${dot} ${esc(cur.name)} a csillagon gondolkodik…`;
      else turnHtml = `${dot} ${esc(cur.name)} következik`;
    }
    setHTML($('center-turn'), turnHtml);

    const lm = st.lastMove;
    const diceRolling = lm && diceAnimSeq === lm.seq && !diceAnimDone;
    let diceHtml = '';
    if (lm) {
      const mover = st.players.find((p) => p.id === lm.playerId);
      diceHtml = diceResultHtml(lm.dice, mover ? mover.name : '');
    }
    if (!diceRolling) setHTML($('center-dice'), diceHtml);

    const lastLog = st.logs.length ? st.logs[st.logs.length - 1] : null;
    setHTML($('center-log'), lastLog ? `<span>${esc(lastLog.text)}</span>` : '');
  }

  function renderResults(st) {
    showScreen('results');
    const r = st.results;
    $('results-title').textContent = `Eredmény – ${r.name}`;
    const html = r.rows
      .map((row, i) => {
        const p = st.players.find((x) => x.id === row.playerId);
        if (!p) return '';
        const color = COLORS[p.colorIndex] || '#888';
        const podium = row.place <= 3 ? `p${row.place}` : '';
        return `<div class="res-row ${podium}" style="animation-delay:${i * 60}ms">
          <div class="res-place">${row.place}.</div>
          <div class="res-name"><span class="dot" style="background:${color}"></span><span>${esc(p.name)}</span></div>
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
    nameEl.textContent = winner ? winner.name : '–';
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
  let colorData = null;
  let colorRevealData = null;
  let tiltSnap = null;
  let reactionRound = null;
  let reactionReveal = null;

  function resetMgEvents() {
    mashCounts = {};
    timingStops = {};
    colorData = null;
    colorRevealData = null;
    tiltSnap = null;
    reactionRound = null;
    reactionReveal = null;
  }

  function clearArena() {
    arena = null;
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
    $('mg-intro').classList.add('hidden');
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
    arenaEl.innerHTML = `<div class="timing-rows">${st.players
      .map((p) => {
        const c = COLORS[p.colorIndex] || '#888';
        return `<div class="timing-row" data-pid="${p.id}">
          <div class="timing-who"><span class="dot" style="background:${c}"></span><span>${esc(p.name)}</span></div>
          <div class="timing-track">
            <div class="timing-zone" style="left:${zoneL}%;width:${zoneW}%"></div>
            <div class="timing-marker" style="background:${c};box-shadow:0 0 12px ${c}"></div>
          </div>
          <div class="timing-score">–</div>
        </div>`;
      })
      .join('')}</div>`;
    arena = {
      tick(now) {
        setMGTimer(now, mg.startsAt, mg.startsAt + mg.duration);
        const elapsed = now - mg.startsAt;
        arenaEl.querySelectorAll('.timing-row').forEach((row) => {
          const pid = row.dataset.pid;
          const marker = row.querySelector('.timing-marker');
          if (!marker) return;
          if (timingStops[pid]) {
            marker.style.left = `${timingStops[pid].pos * 100}%`;
            return;
          }
          if (now < mg.startsAt) {
            marker.style.left = '0%';
          } else if (elapsed > mg.duration) {
            marker.style.left = '100%';
          } else {
            marker.style.left = `${triPos(elapsed, mg.period) * 100}%`;
          }
        });
      },
    };
    Object.keys(timingStops).forEach(updateTimingStopVisual);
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
          $('mg-timer-text').textContent = colorRevealData ? 'Következő szín…' : 'Készülj…';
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
    const base = `Helyes válasz: ${colorRevealData.target.name}`;
    el.textContent = names.length ? `${base} – eltalálta: ${names.join(', ')}` : `${base} – senki sem találta el`;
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
    ctx.fillStyle = '#070c22';
    ctx.fillRect(0, 0, W, H);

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
    arena = {
      tick(now) {
        const rr = reactionRound;
        const light = $('reaction-light');
        const txt = $('reaction-light-text');
        const lbl = $('reaction-round-label');
        if (!rr) {
          if (txt) txt.textContent = 'Készülj…';
          if (light) light.className = 'reaction-light';
          setMGTimer(now, mg.startsAt, mg.startsAt);
          return;
        }
        if (lbl) lbl.textContent = `${rr.round} / ${rr.total}. kör`;
        if (now < rr.signalAt) {
          if (light) light.className = 'reaction-light arm';
          if (txt) txt.textContent = 'VÁRJ…';
          setMGTimer(now, rr.signalAt, rr.windowEnd);
        } else if (now <= rr.windowEnd) {
          if (light) light.className = 'reaction-light go';
          if (txt) txt.textContent = 'MOST!';
          setMGTimer(now, rr.signalAt, rr.windowEnd);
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
        <div class="gesture-caption">Ki éri el elsőként a végére? Kövesd a nyilakat a telefonon!</div>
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
    ctx.fillStyle = '#070c22';
    ctx.fillRect(0, 0, W, H);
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
  }

  function renderMinigame(st) {
    const mg = st.minigame;
    $('mg-name').textContent = mg.name;
    if (mg.intro) {
      if (mgKey !== null || arena || arenaEl.firstChild) {
        clearArena();
        mgKey = null;
        resetMgEvents();
      }
      $('mg-intro').classList.remove('hidden');
      $('mg-intro-name').textContent = mg.name;
      $('mg-intro-desc').textContent = mg.desc;
      $('mg-timer-text').textContent = '';
      $('mg-timer-fill').style.width = '0%';
      return;
    }
    $('mg-intro').classList.add('hidden');
    const key = `${mg.type}:${mg.startsAt}`;
    if (mgKey === key) return;
    clearArena();
    resetMgEvents();
    mgKey = key;
    buildArenaFor(st, mg);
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
    if (mgKey && mgKey.startsWith('reaction:')) updateReactionResults();
  });

  socket.on('mg:reactionReveal', (d) => {
    syncClock(d.serverNow);
    reactionReveal = d;
    if (mgKey && mgKey.startsWith('reaction:')) updateReactionResults();
  });

  socket.on('mg:timingStop', (d) => {
    syncClock(d.serverNow);
    timingStops[d.playerId] = { accuracy: d.accuracy, pos: d.pos };
    if (mgKey && mgKey.startsWith('timing:')) updateTimingStopVisual(d.playerId);
  });

  socket.on('mg:colorRound', (d) => {
    syncClock(d.serverNow);
    colorData = d;
    colorRevealData = null;
    if (mgKey && mgKey.startsWith('color:')) updateColorRoundVisual();
  });

  socket.on('mg:colorReveal', (d) => {
    syncClock(d.serverNow);
    colorRevealData = d;
    if (mgKey && mgKey.startsWith('color:')) updateColorRevealVisual();
  });

  socket.on('mg:snapshot', (d) => {
    syncClock(d.serverNow);
    tiltSnap = { ...d, recvPerf: performance.now() };
  });

  socket.on('state', (st) => {
    syncClock(st.serverNow);
    const prevPhase = state ? state.phase : null;
    const prevCode = state ? state.code : null;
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
        startDiceAnimation(st.lastMove, mover ? mover.name : '');
        animateMove(st.lastMove);
      }
    }
    state = st;
    render(st);
  });

  function render(st) {
    if (st.phase === 'lobby') {
      leaveMinigame();
      renderLobby(st);
    } else if (st.phase === 'board') {
      leaveMinigame();
      renderBoard(st);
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
    if (!state) return;
    if (state.phase === 'minigame' && state.minigame) {
      const mg = state.minigame;
      const now = serverNow();
      if (mg.intro) {
        const el = $('mg-intro-count');
        if (el) el.textContent = String(Math.max(1, Math.ceil((mg.introEndsAt - now) / 1000)));
      } else if (arena) {
        arena.tick(now);
      }
    }
  }
  requestAnimationFrame(frame);
})();
