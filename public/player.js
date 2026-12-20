(() => {
  'use strict';

  const COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#a855f7', '#f97316', '#ec4899', '#14b8a6'];
  const COLOR_NAMES = ['Piros', 'Kék', 'Zöld', 'Sárga', 'Lila', 'Narancs', 'Rózsaszín', 'Türkiz'];

  const $ = (id) => document.getElementById(id);
  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function triPos(elapsed, period) {
    const ph = (((elapsed % period) + period) % period) / period;
    return ph < 0.5 ? ph * 2 : 2 - ph * 2;
  }

  const DICE_ANIM_MS = 2400;
  const DICE_FACES = ['front', 'back', 'right', 'left', 'top', 'bottom'];
  let phoneDiceSeq = -1;
  let phoneDiceStartedAt = 0;
  let phoneDiceDoneSeq = -1;
  let phoneDiceTick = null;
  let phoneDiceTimer = null;

  function stopPhoneDiceTimers() {
    if (phoneDiceTick) {
      clearInterval(phoneDiceTick);
      phoneDiceTick = null;
    }
    if (phoneDiceTimer) {
      clearTimeout(phoneDiceTimer);
      phoneDiceTimer = null;
    }
  }

  function phoneDiceFaceValues(value) {
    return DICE_FACES.map((_, i) => ((value - 1 + i) % 10) + 1);
  }

  function phoneDiceHtml(value, rolling) {
    const vals = phoneDiceFaceValues(value);
    const faces = DICE_FACES.map(
      (f, i) => `<div class="pdice-face pdice-${f}"><span>${rolling ? '?' : vals[i]}</span></div>`
    ).join('');
    return `<div class="pdice-scene"><div class="pdice-cube ${rolling ? 'rolling' : ''}">${faces}</div></div>`;
  }

  const socket = io();
  let state = null;
  let meId = null;
  let joined = false;
  let clockOffset = 0;
  let selectedColor = 0;

  function serverNow() {
    return Date.now() + clockOffset;
  }

  function syncClock(v) {
    if (typeof v === 'number') clockOffset = v - Date.now();
  }

  const views = {
    join: $('view-join'),
    lobby: $('view-lobby'),
    game: $('view-game'),
  };

  function showView(name) {
    for (const key of Object.keys(views)) {
      views[key].classList.toggle('hidden', key !== name);
    }
  }

  /* ---------- join screen ---------- */

  function buildColorPicker() {
    const wrap = $('color-picker');
    wrap.innerHTML = COLORS.map(
      (c, i) =>
        `<button type="button" class="color-swatch-btn ${i === selectedColor ? 'selected' : ''}" data-color="${i}" style="background:${c};color:${c}" aria-label="${COLOR_NAMES[i]}"></button>`
    ).join('');
  }
  buildColorPicker();

  $('color-picker').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-color]');
    if (!btn) return;
    selectedColor = Number(btn.dataset.color);
    buildColorPicker();
  });

  const codeInput = $('inp-code');
  codeInput.addEventListener('input', () => {
    codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  });

  const queryCode = new URLSearchParams(location.search).get('code');
  if (queryCode) codeInput.value = queryCode.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);

  $('join-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const code = codeInput.value.trim().toUpperCase();
    const name = $('inp-name').value.trim();
    const err = $('join-error');
    err.textContent = '';
    if (code.length !== 4) {
      err.textContent = 'Írd be a 4 betűs szobakódot!';
      return;
    }
    if (!name) {
      err.textContent = 'Adj meg egy nevet!';
      return;
    }
    const btn = $('join-btn');
    btn.disabled = true;
    btn.textContent = 'Csatlakozás…';
    socket.emit('player:join', { code, name, colorIndex: selectedColor }, (res) => {
      btn.disabled = false;
      btn.textContent = 'Csatlakozás';
      if (!res || !res.ok) {
        err.textContent = (res && res.error) || 'Nem sikerült csatlakozni.';
        return;
      }
      joined = true;
      meId = res.playerId;
      selectedColor = res.colorIndex;
      sessionStorage.setItem('pm_room', res.code);
      sessionStorage.setItem('pm_player', res.playerId);
      if (state) render();
    });
  });

  function clearSession() {
    sessionStorage.removeItem('pm_room');
    sessionStorage.removeItem('pm_player');
  }

  function bailToJoin() {
    clearSession();
    joined = false;
    meId = null;
    state = null;
    resetPlayUI();
    showView('join');
  }

  /* ---------- socket lifecycle ---------- */

  socket.on('connect', () => {
    $('conn-overlay').classList.add('hidden');
    const code = sessionStorage.getItem('pm_room');
    const pid = sessionStorage.getItem('pm_player');
    if (!code || !pid) return;
    socket.emit('player:join', { code, playerId: pid }, (res) => {
      if (res && res.ok) {
        joined = true;
        meId = res.playerId;
        selectedColor = res.colorIndex;
        if (state) render();
      } else {
        bailToJoin();
        $('join-error').textContent = 'A kapcsolat megszakadt. Csatlakozz újra!';
      }
    });
  });

  socket.on('disconnect', () => $('conn-overlay').classList.remove('hidden'));
  socket.on('connect_error', () => $('conn-overlay').classList.remove('hidden'));
  socket.on('room:closed', () => {
    bailToJoin();
    $('join-error').textContent = 'A szoba bezárult. Kérj új kódot a tévéről!';
  });

  socket.on('state', (st) => {
    syncClock(st.serverNow);
    state = st;
    if (!joined) return;
    const me = st.players.find((p) => p.id === meId);
    if (!me) {
      bailToJoin();
      return;
    }
    render();
  });

  /* ---------- local UI lifecycle ---------- */

  let playKey = null;
  let cleanupFns = [];
  let tickFn = null;
  let timingUi = null;
  let colorUi = null;
  let lastColorRound = null;
  let tiltSnapPhone = null;

  function addCleanup(fn) {
    cleanupFns.push(fn);
  }

  function resetPlayUI() {
    stopPhoneDiceTimers();
    for (const fn of cleanupFns) {
      try {
        fn();
      } catch (_) {
        // ignore
      }
    }
    cleanupFns = [];
    tickFn = null;
    timingUi = null;
    colorUi = null;
    lastColorRound = null;
    tiltSnapPhone = null;
    playKey = null;
    const gm = $('game-main');
    gm.classList.remove('fixed');
    gm.innerHTML = '';
  }

  function showHeader(show) {
    $('game-head').classList.toggle('hidden', !show);
  }

  function renderHeader(st, me) {
    $('gh-round').textContent = st.round ? `${st.round} / ${st.roundsTotal}. kör` : '';
    $('gh-coins').textContent = String(me.coins);
    $('gh-stars').textContent = String(me.stars);
  }

  /* ---------- phase renderers ---------- */

  function render() {
    const st = state;
    if (!st) return;
    const me = st.players.find((p) => p.id === meId);
    if (!me) {
      bailToJoin();
      return;
    }
    if (st.phase === 'lobby') {
      resetPlayUI();
      showView('lobby');
      renderLobby(st, me);
    } else if (st.phase === 'board') {
      resetPlayUI();
      showView('game');
      showHeader(true);
      renderHeader(st, me);
      renderBoardPhone(st, me);
    } else if (st.phase === 'minigame') {
      showView('game');
      showHeader(false);
      renderMinigamePhone(st, me);
    } else if (st.phase === 'results') {
      resetPlayUI();
      showView('game');
      showHeader(true);
      renderHeader(st, me);
      renderResultsPhone(st, me);
    } else {
      resetPlayUI();
      showView('game');
      showHeader(true);
      renderHeader(st, me);
      renderGameoverPhone(st, me);
    }
  }

  function renderLobby(st, me) {
    $('lob-name').textContent = me.name;
    $('lob-code').textContent = st.code;
    const av = $('lob-avatar');
    av.textContent = (me.name[0] || '?').toUpperCase();
    av.style.background = COLORS[me.colorIndex] || '#888';
    $('lob-rounds').textContent = `${st.roundsTotal} kör · 2–8 játékos`;
    $('lob-players').innerHTML = st.players
      .map(
        (p) => `<div class="lob-player ${p.id === meId ? 'me' : ''}">
          <span class="dot" style="background:${COLORS[p.colorIndex] || '#888'}"></span>
          <span>${esc(p.name)}${p.id === meId ? ' (te)' : ''}</span>
        </div>`
      )
      .join('');
  }

  function renderBoardPhone(st, me) {
    const cur = st.players.find((p) => p.id === st.currentPlayerId);
    const logs = st.logs || [];
    const lastLog = logs.length ? logs[logs.length - 1].text : '';
    const isMyTurn = st.step === 'awaitRoll' && st.currentPlayerId === me.id;
    const myPrompt = st.prompt && st.prompt.type === 'star' && st.prompt.playerId === me.id;
    const anyPrompt = st.prompt && st.prompt.type === 'star';

    let mainHtml = '';
    if (myPrompt) {
      mainHtml = `
        <div class="prompt-card">
          <div class="prompt-star">★</div>
          <h2>Csillag érkezett!</h2>
          <p>Megveszed <b>${st.prompt.cost} érméért</b>?</p>
          <div class="prompt-coins">Neked ${me.coins} érméd van</div>
          <button id="btn-star-yes" class="btn btn-gold btn-big">Megveszem!</button>
          <button id="btn-star-no" class="btn btn-ghost btn-big">Nem kérem</button>
        </div>`;
    } else if (anyPrompt) {
      const who = st.players.find((p) => p.id === st.prompt.playerId);
      mainHtml = `
        <div class="wait-card">
          <div class="wait-who"><span class="dot" style="background:${COLORS[who?.colorIndex] || '#888'}"></span>${esc(who ? who.name : '?')} a csillagon gondolkodik…</div>
          <div class="wait-log">${esc(lastLog)}</div>
        </div>`;
    } else if (isMyTurn) {
      mainHtml = `
        <div class="turn-card">
          <div class="turn-label">Te jössz!</div>
          <button id="btn-roll" class="dice-btn"><span class="dice-face">?</span><span>DOBJ!</span></button>
          <div class="turn-hint">Nyomd meg, és dobj a kockával!</div>
        </div>`;
    } else {
      const lm = st.lastMove;
      let rollHtml = '';
      if (lm) {
        const mover = st.players.find((p) => p.id === lm.playerId);
        const rolling = lm.seq !== phoneDiceDoneSeq;
        rollHtml = `<div class="roll-result">${phoneDiceHtml(lm.dice, rolling)}<div>${esc(mover ? mover.name : '')} dobott</div></div>`;
      }
      mainHtml = `
        <div class="wait-card">
          <div class="wait-who">${cur ? `<span class="dot" style="background:${COLORS[cur.colorIndex] || '#888'}"></span>${esc(cur.name)} következik` : 'Következik…'}</div>
          ${rollHtml}
          <div class="wait-log">${esc(lastLog)}</div>
        </div>`;
    }

    const standings = st.players
      .map(
        (p) => `<div class="standing-row ${p.id === st.currentPlayerId ? 'active' : ''} ${p.id === me.id ? 'me' : ''}">
          <span class="dot" style="background:${COLORS[p.colorIndex] || '#888'}"></span>
          <span class="standing-name">${esc(p.name)}</span>
          <span class="standing-stats"><span>★ ${p.stars}</span><span>${p.coins} érme</span></span>
        </div>`
      )
      .join('');

    const gm = $('game-main');
    gm.innerHTML = `<div class="board-status">${mainHtml}<div class="standings">${standings}</div></div>`;

    stopPhoneDiceTimers();
    const lmNow = st.lastMove;
    if (lmNow && lmNow.seq !== phoneDiceDoneSeq) {
      if (phoneDiceSeq !== lmNow.seq) {
        phoneDiceSeq = lmNow.seq;
        phoneDiceStartedAt = Date.now();
      }
      const remaining = Math.max(0, DICE_ANIM_MS - (Date.now() - phoneDiceStartedAt));
      const setFaces = (vals) => {
        document.querySelectorAll('.pdice-cube .pdice-face span').forEach((el, i) => {
          el.textContent = String(vals[i % vals.length]);
        });
      };
      const finishDice = () => {
        stopPhoneDiceTimers();
        phoneDiceDoneSeq = lmNow.seq;
        const cube = document.querySelector('.pdice-cube');
        if (cube) {
          cube.classList.remove('rolling');
          setFaces(phoneDiceFaceValues(lmNow.dice));
        }
      };
      if (remaining <= 0) {
        finishDice();
      } else {
        phoneDiceTick = setInterval(() => {
          setFaces(Array.from({ length: DICE_FACES.length }, () => 1 + Math.floor(Math.random() * 10)));
        }, 85);
        phoneDiceTimer = setTimeout(finishDice, remaining);
      }
    }

    const rollBtn = $('btn-roll');
    if (rollBtn) {
      rollBtn.addEventListener('click', () => {
        if (rollBtn.disabled) return;
        rollBtn.disabled = true;
        const face = rollBtn.querySelector('.dice-face');
        const anim = setInterval(() => {
          if (face) face.textContent = String(1 + Math.floor(Math.random() * 10));
        }, 60);
        socket.emit('player:roll');
        setTimeout(() => clearInterval(anim), 1400);
      });
    }
    const yes = $('btn-star-yes');
    const no = $('btn-star-no');
    if (yes && no) {
      yes.addEventListener('click', () => {
        yes.disabled = true;
        no.disabled = true;
        socket.emit('player:starChoice', { buy: true });
      });
      no.addEventListener('click', () => {
        yes.disabled = true;
        no.disabled = true;
        socket.emit('player:starChoice', { buy: false });
      });
    }
  }

  /* ---------- minigames ---------- */

  function renderMinigamePhone(st, me) {
    const mg = st.minigame;
    if (!mg) return;
    if (mg.intro) {
      resetPlayUI();
      $('game-main').innerHTML = `
        <div class="mg-intro-phone">
          <div class="mg-intro-kicker">Minijáték</div>
          <h2 class="mg-p-name">${esc(mg.name)}</h2>
          <p class="mg-p-desc">${esc(mg.desc)}</p>
          <div class="mg-big-count" data-until="${mg.introEndsAt}">3</div>
          <div class="mg-intro-note">Nézz a tévére!</div>
        </div>`;
      return;
    }
    const key = `${mg.type}:${mg.startsAt}`;
    if (playKey === key) return;
    resetPlayUI();
    playKey = key;
    $('game-main').classList.add('fixed');
    if (mg.type === 'mash') buildMashPhone(mg, me);
    else if (mg.type === 'timing') buildTimingPhone(mg, me);
    else if (mg.type === 'color') buildColorPhone(mg, me);
    else if (mg.type === 'tilt') buildTiltPhone(mg, me);
  }

  function buildMashPhone(mg, me) {
    $('game-main').innerHTML = `
      <div class="play-wrap mash-wrap">
        <div class="play-title">${esc(mg.name)}</div>
        <button id="mash-btn" class="mash-btn" disabled>NYOMD!</button>
        <div class="play-count"><b id="mash-count">0</b> nyomás</div>
        <div class="play-sub" id="mash-sub">Készülj…</div>
      </div>`;
    const btn = $('mash-btn');
    const sub = $('mash-sub');
    let count = 0;
    let ended = false;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const t = serverNow();
      if (t < mg.startsAt || t > mg.startsAt + mg.duration || ended) return;
      count += 1;
      $('mash-count').textContent = String(count);
      socket.emit('mg:tap');
    });
    tickFn = () => {
      const t = serverNow();
      if (t < mg.startsAt) {
        sub.textContent = `Készülj… ${((mg.startsAt - t) / 1000).toFixed(1)}`;
      } else if (t <= mg.startsAt + mg.duration) {
        if (btn.disabled) {
          btn.disabled = false;
          sub.textContent = 'Hajrá, nyomkodd!';
        }
      } else if (!ended) {
        ended = true;
        btn.disabled = true;
        sub.textContent = 'Vége! Várd az eredményt…';
      }
    };
  }

  function buildTimingPhone(mg, me) {
    const zoneL = (mg.targetCenter - mg.targetHalf) * 100;
    const zoneW = mg.targetHalf * 200;
    $('game-main').innerHTML = `
      <div class="play-wrap timing-wrap">
        <div class="play-title">${esc(mg.name)}</div>
        <div class="pt-headline" id="pt-headline">Készülj…</div>
        <div class="pt-track">
          <div class="pt-zone" style="left:${zoneL}%;width:${zoneW}%"></div>
          <div class="pt-marker" id="pt-marker"></div>
        </div>
        <div class="pt-result" id="pt-result"></div>
        <button id="pt-stop" class="btn btn-primary btn-big pt-stop">MEGÁLLÍT!</button>
      </div>`;
    const marker = $('pt-marker');
    const headline = $('pt-headline');
    const result = $('pt-result');
    const stopBtn = $('pt-stop');
    let stopped = false;
    let lastPos = 0;

    const stop = (e) => {
      if (e && e.preventDefault) e.preventDefault();
      if (stopped) return;
      const t = serverNow();
      if (t < mg.startsAt || t > mg.startsAt + mg.duration) return;
      stopped = true;
      stopBtn.disabled = true;
      stopBtn.textContent = 'Megállítva';
      const pos = triPos(t - mg.startsAt, mg.period);
      lastPos = pos;
      marker.style.left = `${pos * 100}%`;
      headline.textContent = 'Várj az eredményre…';
      socket.emit('mg:stop', { pos });
    };
    stopBtn.addEventListener('pointerdown', stop);

    timingUi = {
      setStopped(d) {
        stopped = true;
        stopBtn.disabled = true;
        stopBtn.textContent = 'Megállítva';
        marker.style.left = `${d.pos * 100}%`;
        headline.textContent = 'Megállítva!';
        result.textContent = `${d.accuracy}%`;
        result.className = `pt-result ${d.accuracy >= 80 ? 'good' : d.accuracy >= 50 ? 'ok' : 'bad'}`;
      },
    };

    tickFn = () => {
      const t = serverNow();
      if (stopped) return;
      if (t < mg.startsAt) {
        marker.style.left = '0%';
        headline.textContent = `Készülj… ${((mg.startsAt - t) / 1000).toFixed(1)}`;
      } else if (t <= mg.startsAt + mg.duration) {
        lastPos = triPos(t - mg.startsAt, mg.period);
        marker.style.left = `${lastPos * 100}%`;
        headline.textContent = 'Állítsd meg középen!';
      } else {
        stopBtn.disabled = true;
        headline.textContent = 'Lejárt az idő!';
      }
    };
  }

  function buildColorPhone(mg, me) {
    $('game-main').innerHTML = `
      <div class="play-wrap color-wrap">
        <div class="pc-prompt">Válaszd ki:<b id="pc-target">Készülj…</b></div>
        <div id="pc-grid" class="pc-grid"></div>
        <div id="pc-status" class="pc-status">Készülj…</div>
        <div id="pc-score" class="pc-score">Találat: 0</div>
      </div>`;
    colorUi = { answered: false, chosen: null, correct: 0 };
    if (lastColorRound) applyColorRound(lastColorRound);
  }

  function applyColorRound(d) {
    if (!colorUi) return;
    colorUi.answered = false;
    colorUi.chosen = null;
    const promptEl = $('pc-target');
    const grid = $('pc-grid');
    const status = $('pc-status');
    if (!promptEl || !grid) return;
    promptEl.textContent = d.target.name;
    grid.innerHTML = d.options
      .map((c) => `<button class="pc-btn" data-id="${c.id}" style="background:${c.hex}" aria-label="${esc(c.name)}"></button>`)
      .join('');
    grid.querySelectorAll('.pc-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (colorUi.answered) return;
        const t = serverNow();
        if (t < d.startsAt || t > d.endsAt) return;
        colorUi.answered = true;
        colorUi.chosen = btn.dataset.id;
        btn.classList.add('chosen');
        grid.querySelectorAll('.pc-btn').forEach((b) => {
          if (b !== btn) b.classList.add('dim');
        });
        socket.emit('mg:color', { colorId: btn.dataset.id });
      });
    });
    if (status) {
      status.textContent = 'Válassz!';
      status.className = 'pc-status';
    }
  }

  function applyColorReveal(d) {
    if (!colorUi) return;
    const grid = $('pc-grid');
    const status = $('pc-status');
    if (!grid || !status) return;
    const correctBtn = grid.querySelector(`.pc-btn[data-id="${d.target.id}"]`);
    if (correctBtn) correctBtn.classList.add('correct');
    grid.querySelectorAll('.pc-btn').forEach((b) => {
      b.classList.remove('dim');
      b.disabled = true;
    });
    if (colorUi.chosen === d.target.id) {
      colorUi.correct += 1;
      status.textContent = 'Helyes!';
      status.className = 'pc-status good';
    } else if (colorUi.chosen) {
      status.textContent = `Nem talált! A helyes: ${d.target.name}`;
      status.className = 'pc-status bad';
    } else {
      status.textContent = `Lejárt az idő! A helyes: ${d.target.name}`;
      status.className = 'pc-status bad';
    }
    const sc = $('pc-score');
    if (sc) sc.textContent = `Találat: ${colorUi.correct}`;
    colorUi.answered = true;
  }

  function buildTiltPhone(mg, me) {
    $('game-main').innerHTML = `
      <div class="play-wrap tilt-wrap" id="tilt-wrap">
        <div class="play-title">${esc(mg.name)}</div>
        <div class="tilt-info"><span>Élet: <b id="tilt-lives">3</b></span><span>Elkerülve: <b id="tilt-dodged">0</b></span></div>
        <div class="tilt-meter"><div class="tilt-meter-center"></div><div class="tilt-dot" id="tilt-dot"></div></div>
        <div class="tilt-pad" id="tilt-pad"><span class="tilt-pad-label">Húzd ide az ujjad</span><div class="tilt-knob" id="tilt-knob"></div></div>
        <div class="tilt-hint" id="tilt-hint">Tartsd a telefont magad elé, és döntsd balra-jobbra! Vagy húzd az ujjad a sávon.</div>
      </div>`;

    const pad = $('tilt-pad');
    const knob = $('tilt-knob');
    const dot = $('tilt-dot');
    const hint = $('tilt-hint');
    const livesEl = $('tilt-lives');
    const dodgedEl = $('tilt-dodged');
    const wrap = $('tilt-wrap');

    let baseline = null;
    let baseSum = 0;
    let baseN = 0;
    let gyroVal = 0;
    let gyroSeen = false;
    let touchVal = null;
    let activePointer = null;
    let lastSent = 0;

    const onOrient = (e) => {
      const g = e.gamma;
      if (g === null || g === undefined || !Number.isFinite(g) || Math.abs(g) > 100) return;
      if (baseline === null) {
        baseSum += g;
        baseN += 1;
        if (baseN >= 6) baseline = baseSum / baseN;
        return;
      }
      gyroSeen = true;
      gyroVal = Math.max(-1, Math.min(1, (g - baseline) / 24));
    };
    window.addEventListener('deviceorientation', onOrient);
    addCleanup(() => window.removeEventListener('deviceorientation', onOrient));
    if (window.DeviceOrientationEvent && typeof window.DeviceOrientationEvent.requestPermission === 'function') {
      try {
        window.DeviceOrientationEvent.requestPermission().catch(() => {});
      } catch (_) {
        // ignore
      }
    }

    const setFromPointer = (e) => {
      const rect = pad.getBoundingClientRect();
      const rel = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      touchVal = rel * 2 - 1;
    };
    pad.addEventListener('pointerdown', (e) => {
      activePointer = e.pointerId;
      try {
        pad.setPointerCapture(e.pointerId);
      } catch (_) {
        // ignore
      }
      setFromPointer(e);
      e.preventDefault();
    });
    pad.addEventListener('pointermove', (e) => {
      if (activePointer !== e.pointerId) return;
      setFromPointer(e);
      e.preventDefault();
    });
    const endPointer = (e) => {
      if (activePointer !== e.pointerId) return;
      activePointer = null;
      touchVal = null;
    };
    pad.addEventListener('pointerup', endPointer);
    pad.addEventListener('pointercancel', endPointer);

    tickFn = (now) => {
      const tilt = touchVal !== null ? touchVal : gyroSeen ? gyroVal : 0;
      const pct = ((tilt + 1) / 2) * 100;
      dot.style.left = `${pct}%`;
      knob.style.left = `${pct}%`;

      if (tiltSnapPhone && tiltSnapPhone.lanes) {
        const lane = tiltSnapPhone.lanes[me.id];
        if (lane) {
          livesEl.textContent = String(lane.lives);
          dodgedEl.textContent = String(lane.dodged);
          if (!lane.alive) {
            wrap.classList.add('out');
            hint.textContent = 'Kiestél! Várd meg a kör végét.';
          }
        }
      }

      if (now < mg.startsAt) {
        hint.textContent = 'Készülj… tartsd egyenesen a telefont!';
      } else if (now <= mg.startsAt + mg.duration) {
        if (!tiltSnapPhone) {
          hint.textContent = gyroSeen ? 'Döntsd a telefont balra-jobbra!' : 'Döntsd a telefont, vagy húzd az ujjad a sávon!';
        }
        if (now - lastSent >= 50) {
          lastSent = now;
          socket.emit('mg:tilt', { value: tilt });
        }
      }
    };
  }

  /* ---------- results / gameover ---------- */

  function renderResultsPhone(st, me) {
    const r = st.results;
    const myRow = r.rows.find((x) => x.playerId === me.id) || { place: '-', detail: '', coinsAwarded: 0 };
    const items = r.rows
      .map((row) => {
        const p = st.players.find((x) => x.id === row.playerId);
        if (!p) return '';
        return `<div class="res-item ${p.id === me.id ? 'me' : ''}">
          <div class="res-item-place">${row.place}.</div>
          <div class="res-item-name"><span class="dot" style="background:${COLORS[p.colorIndex] || '#888'}"></span><span>${esc(p.name)}</span></div>
          <div class="res-item-coins">+${row.coinsAwarded}</div>
        </div>`;
      })
      .join('');
    $('game-main').innerHTML = `
      <div class="res-wrap">
        <div class="res-kicker">${esc(r.name)} – vége</div>
        <div class="res-place-big">${myRow.place}. hely</div>
        <div class="res-detail-big">${esc(myRow.detail)}</div>
        <div class="res-coins-big">+${myRow.coinsAwarded} érme</div>
        <div class="res-list">${items}</div>
        <div class="res-next">Következő kör hamarosan…</div>
      </div>`;
  }

  function renderGameoverPhone(st, me) {
    const ranked = [...st.players].sort((a, b) => b.stars - a.stars || b.coins - a.coins);
    const myPlace = ranked.findIndex((p) => p.id === me.id) + 1;
    const winner = st.players.find((p) => p.id === st.winnerId) || ranked[0];
    const items = ranked
      .map(
        (p, i) => `<div class="res-item ${p.id === me.id ? 'me' : ''}">
          <div class="res-item-place">${i + 1}.</div>
          <div class="res-item-name"><span class="dot" style="background:${COLORS[p.colorIndex] || '#888'}"></span><span>${esc(p.name)}</span></div>
          <div class="res-item-coins">★ ${p.stars} · ${p.coins}</div>
        </div>`
      )
      .join('');
    $('game-main').innerHTML = `
      <div class="res-wrap">
        <div class="over-kicker">Játék vége!</div>
        <div class="over-winner-label">A győztes</div>
        <div class="over-winner">${esc(winner ? winner.name : '–')}</div>
        <div class="over-you">Te: ${myPlace}. hely · ★ ${me.stars} · ${me.coins} érme</div>
        <div class="res-list">${items}</div>
        <div class="res-next">Várj a házigazdára…</div>
      </div>`;
  }

  /* ---------- minigame socket events ---------- */

  socket.on('mg:timingStop', (d) => {
    syncClock(d.serverNow);
    if (d.playerId === meId && timingUi) timingUi.setStopped(d);
  });

  socket.on('mg:colorRound', (d) => {
    syncClock(d.serverNow);
    lastColorRound = d;
    if (colorUi) applyColorRound(d);
  });

  socket.on('mg:colorReveal', (d) => {
    syncClock(d.serverNow);
    if (colorUi) applyColorReveal(d);
  });

  socket.on('mg:snapshot', (d) => {
    syncClock(d.serverNow);
    tiltSnapPhone = d;
  });

  /* ---------- frame loop ---------- */

  function frame() {
    requestAnimationFrame(frame);
    const now = serverNow();
    document.querySelectorAll('[data-until]').forEach((el) => {
      const until = Number(el.dataset.until);
      if (!Number.isFinite(until)) return;
      const left = Math.max(1, Math.ceil((until - now) / 1000));
      const txt = String(left);
      if (el.textContent !== txt) el.textContent = txt;
    });
    if (tickFn) {
      try {
        tickFn(now);
      } catch (_) {
        // ignore
      }
    }
  }
  requestAnimationFrame(frame);

  showView('join');
})();
