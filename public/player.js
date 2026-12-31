(() => {
  'use strict';

  const COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#a855f7', '#f97316', '#ec4899', '#14b8a6', '#84cc16', '#06b6d4', '#a16207', '#cbd5e1'];
  const COLOR_NAMES = ['Piros', 'Kék', 'Zöld', 'Sárga', 'Lila', 'Narancs', 'Rózsaszín', 'Türkiz', 'Lime', 'Cián', 'Barna', 'Ezüst'];
  const FLAG_COLORS_PHONE = [
    { id: 'piros', name: 'Piros', hex: '#e53935' },
    { id: 'kek', name: 'Kék', hex: '#1e88e5' },
    { id: 'zold', name: 'Zöld', hex: '#43a047' },
    { id: 'sarga', name: 'Sárga', hex: '#f9a825' },
  ];

  const $ = (id) => document.getElementById(id);
  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  if (!window.isSecureContext) {
    const warn = document.createElement('div');
    warn.className = 'insecure-banner';
    warn.textContent = 'A giroszkóphoz és a rázáshoz megbízható HTTPS kell. Olvasd be a tanúsítvány QR-kódját a TV-n.';
    document.body.insertBefore(warn, document.body.firstChild);
  }

  function triPos(elapsed, period) {
    const ph = (((elapsed % period) + period) % period) / period;
    return ph < 0.5 ? ph * 2 : 2 - ph * 2;
  }

  const DICE_ANIM_MS = 2400;
  let turnDice = null;
  let phoneRollSim = null;
  let phoneDiceStreamTimer = null;
  let turnShakeStreamTimer = null;

  function sendDiceState(phase, q, extra) {
    const qq = [q[0], q[1], q[2], q[3]].map((v) => Math.round(v * 10000) / 10000);
    socket.emit('player:diceState', Object.assign({ phase, q: qq }, extra || {}));
  }

  function stopPhoneDiceStream() {
    if (phoneDiceStreamTimer) {
      clearInterval(phoneDiceStreamTimer);
      phoneDiceStreamTimer = null;
    }
  }

  function startPhoneRollStream(sim) {
    stopPhoneDiceStream();
    sendDiceState('roll', sim.sim.qAt(0));
    phoneDiceStreamTimer = setInterval(() => {
      const elapsed = performance.now() - sim.startAt;
      if (elapsed >= sim.duration) {
        stopPhoneDiceStream();
        sim.finished = true;
        sendDiceState('done', sim.sim.endQ, { value: sim.value });
      } else {
        sendDiceState('roll', sim.sim.qAt(elapsed));
      }
    }, 50);
  }

  function phoneDiceHtml() {
    return `<div class="pdice-scene d10-scene"><canvas class="d10-canvas phone-roll-canvas"></canvas></div>`;
  }

  function normThrowDir(dx, dy) {
    let x = Number(dx) || 0;
    let y = Number(dy) || 0;
    if (Math.abs(x) + Math.abs(y) < 0.05) {
      const a = Math.random() * Math.PI * 2;
      x = Math.cos(a);
      y = Math.sin(a) - 0.5;
    }
    const len = Math.hypot(x, y) || 1;
    return [x / len, y / len];
  }

  function startPhoneRollOverlay(sim) {
    if (!window.D10 || !sim) return;
    const old = document.getElementById('dice-roll-overlay');
    if (old) old.remove();
    const ov = document.createElement('div');
    ov.id = 'dice-roll-overlay';
    ov.className = 'pdice-overlay';
    ov.innerHTML = `<div class="pdice-overlay-inner">
      <div class="pdice-overlay-die"><canvas class="d10-canvas pdice-overlay-canvas"></canvas></div>
      <div class="pdice-overlay-result" id="pdice-overlay-result"></div>
    </div>`;
    document.body.appendChild(ov);
    const dieEl = ov.querySelector('.pdice-overlay-die');
    const canvas = ov.querySelector('canvas');
    const resultEl = ov.querySelector('.pdice-overlay-result');
    const renderer = window.D10.create(canvas);
    const duration = Math.max(400, sim.duration || DICE_ANIM_MS);
    const size = () => Math.min(230, Math.max(150, (window.innerWidth || 390) * 0.46));
    const maxX = () => Math.max(18, (window.innerWidth || 390) / 2 - size() / 2 - 10);
    const maxY = () => Math.max(34, (window.innerHeight || 800) / 2 - size() / 2 - 86);
    const phys = {
      x: 0,
      y: 0,
      z: 36,
      vx: (Math.random() < 0.5 ? -1 : 1) * (95 + Math.random() * 75),
      vy: -190 - Math.random() * 60,
      vz: 320,
      last: 0,
      rollSoundAt: 0,
    };
    const started = performance.now();
    function tickOverlay() {
      const el = performance.now() - started;
      if (!document.body.contains(ov)) return;
      if (el < duration) {
        const dt = Math.min(0.05, Math.max(0, (el - phys.last) / 1000));
        phys.last = el;
        if (dt > 0) {
          phys.vy += 880 * dt;
          phys.x += phys.vx * dt;
          phys.y += phys.vy * dt;
          if (phys.x < -maxX()) { phys.x = -maxX(); phys.vx = Math.abs(phys.vx) * 0.68; }
          if (phys.x > maxX()) { phys.x = maxX(); phys.vx = -Math.abs(phys.vx) * 0.68; }
          if (phys.y < -maxY()) { phys.y = -maxY(); phys.vy = Math.abs(phys.vy) * 0.68; }
          if (phys.y > maxY()) { phys.y = maxY(); phys.vy = -Math.abs(phys.vy) * 0.68; }
          phys.vz -= 1680 * dt;
          phys.z += phys.vz * dt;
          if (phys.z <= 0) {
            const impact = Math.abs(phys.vz);
            phys.z = 0;
            if (impact > 130) {
              phys.vz = impact * 0.5;
              phoneSfx('diceBounce', Math.min(1, 0.62 + impact / 1400));
              phoneVibrate(Math.max(12, Math.min(40, Math.round(impact / 14))));
            } else {
              phys.vz = 0;
            }
          }
          if (phys.z <= 0.5 && performance.now() >= phys.rollSoundAt) {
            phys.rollSoundAt = performance.now() + 82 + Math.random() * 42;
            phoneSfx('diceRollTick', 1);
          }
        }
        renderer.draw(sim.sim.qAt(el));
        const u = el / duration;
        const settle = Math.max(0, (u - 0.86) / 0.14);
        const ease = 1 - Math.pow(1 - settle, 3);
        const x = phys.x * (1 - ease);
        const y = (phys.y - phys.z) * (1 - ease);
        const scale = (1 + phys.z / 900) * (1 - ease) + ease;
        dieEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
        requestAnimationFrame(tickOverlay);
        return;
      }
      renderer.draw(sim.sim.endQ, { value: sim.value });
      dieEl.style.transform = 'translate3d(0, 0, 0) scale(1)';
      resultEl.innerHTML = `Dobott: <b>${sim.value}</b>`;
      resultEl.classList.add('show');
      setTimeout(() => ov.classList.add('hide'), 1050);
      setTimeout(() => {
        if (ov.parentNode) ov.parentNode.removeChild(ov);
      }, 1500);
    }
    requestAnimationFrame(tickOverlay);
  }

  function stopTurnShakeStream() {
    if (turnShakeStreamTimer) {
      clearInterval(turnShakeStreamTimer);
      turnShakeStreamTimer = null;
    }
  }

  function startTurnShakeStream() {
    if (turnShakeStreamTimer) return;
    turnShakeStreamTimer = setInterval(() => {
      if (!turnDice || !turnDice.streaming || turnDice.locked) {
        stopTurnShakeStream();
        return;
      }
      const t = performance.now();
      if (!turnDice.dragging && t - turnDice.lastImpulseAt > 450) {
        turnDice.streaming = false;
        stopTurnShakeStream();
        return;
      }
      sendDiceState('shake', turnDice.q);
    }, 50);
  }

  function impulseTurnDice(dx, dy, dz, now) {
    if (!turnDice || turnDice.locked) return;
    const omega = turnDice.omega;
    omega[0] += (dy || 0) * 0.82;
    omega[1] += (dx || 0) * 0.82;
    omega[2] += ((Math.abs(dx || 0) + Math.abs(dy || 0)) * 0.32 + 0.5) * (Math.random() > 0.5 ? 1 : -1);
    const speed = Math.hypot(omega[0], omega[1], omega[2]);
    if (speed > 24) {
      const k = 24 / speed;
      omega[0] *= k;
      omega[1] *= k;
      omega[2] *= k;
    }
    turnDice.lastImpulseAt = now || performance.now();
    turnDice.streaming = true;
    startTurnShakeStream();
  }

  function startPhoneRoll(source, rawDx, rawDy) {
    if (!turnDice || shake.locked || !window.D10) return;
    shake.locked = true;
    shake.active = false;
    stopShakeSound();
    const fromQ = turnDice.q;
    const value = 1 + Math.floor(Math.random() * 10);
    const sim = window.D10.makeRoll(fromQ, value, DICE_ANIM_MS);
    const dir = source === 'swipe'
      ? normThrowDir(rawDx, rawDy)
      : normThrowDir((Math.random() - 0.5) * 1.6, -0.7 - Math.random() * 0.5);
    phoneRollSim = {
      local: true,
      key: null,
      value,
      startAt: performance.now(),
      duration: DICE_ANIM_MS,
      sim,
      dirX: dir[0],
      dirY: dir[1],
      finished: false,
    };
    turnDice.locked = true;
    turnDice.streaming = false;
    stopTurnShakeStream();
    const label = $('shake-label');
    if (label) label.textContent = 'Dobás…';
    const hint = $('swipe-hint');
    if (hint) hint.classList.add('hidden');
    if (source === 'shake') {
      if (navigator.vibrate) {
        try {
          navigator.vibrate([28, 24, 46]);
        } catch (_) {
          // ignore
        }
      }
    } else {
      if (navigator.vibrate) {
        try {
          navigator.vibrate(28);
        } catch (_) {
          // ignore
        }
      }
    }
    socket.emit('player:roll', { value });
    startPhoneRollStream(phoneRollSim);
    startPhoneRollOverlay(phoneRollSim);
  }

  function bindPhoneResultDie(lm) {
    const canvas = document.querySelector('#game-main .phone-roll-canvas');
    if (!canvas || !window.D10 || !lm) return;
    const renderer = window.D10.create(canvas);
    renderer.draw(window.D10.targetQuat(lm.dice), { value: lm.dice });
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
  let meId = null;
  let joined = false;
  let turnFlashTimer = null;
  let lastMyTurnKey = null;
  let clockOffset = 0;
  let clockBest = null;
  let selectedColor = 0;
  let takenColors = new Set();

  function serverNow() {
    return Date.now() + clockOffset;
  }

  function syncClock(v) {
    if (typeof v !== 'number' || !Number.isFinite(v)) return;
    const sample = v - Date.now();
    if (clockBest === null || sample > clockBest) clockBest = sample;
    const diff = clockBest - clockOffset;
    if (Math.abs(diff) > 400) clockOffset = clockBest;
    else if (Math.abs(diff) > 0.2) clockOffset += diff * 0.25;
    else clockOffset = clockBest;
  }

  /* ---------- phone dice shake ---------- */

  const SHAKE_NEED_MS = 500;
  const SHAKE_THRESHOLD = 2.4;
  const shake = {
    active: false,
    locked: false,
    progress: 0,
    lastSampleAt: 0,
    lastStrongAt: 0,
    lastVibAt: 0,
    soundOn: false,
    stopTimer: null,
    lastTickAt: 0,
    gravity: null,
    granted: typeof window.DeviceMotionEvent !== 'undefined' && typeof window.DeviceMotionEvent.requestPermission !== 'function',
    denied: false,
    asked: false,
  };
  let shakeSubmit = null;
  let orientationPerm = 'unknown';
  let orientationPermPromise = null;

  function orientationNeedsPermission() {
    return typeof window.DeviceOrientationEvent !== 'undefined' && typeof window.DeviceOrientationEvent.requestPermission === 'function' && orientationPerm !== 'granted';
  }

  function requestOrientationPermission() {
    return new Promise((resolve) => {
      if (typeof window.DeviceOrientationEvent === 'undefined') {
        orientationPerm = 'unsupported';
        resolve(false);
        return;
      }
      if (typeof window.DeviceOrientationEvent.requestPermission !== 'function') {
        orientationPerm = 'granted';
        resolve(true);
        return;
      }
      if (orientationPerm === 'granted') {
        resolve(true);
        return;
      }
      if (orientationPermPromise) {
        orientationPermPromise.then(resolve);
        return;
      }
      orientationPerm = 'asking';
      orientationPermPromise = window.DeviceOrientationEvent.requestPermission()
        .then((s) => {
          orientationPerm = s === 'granted' ? 'granted' : 'prompt';
          return orientationPerm === 'granted';
        })
        .catch(() => {
          orientationPerm = 'prompt';
          return false;
        })
        .finally(() => {
          orientationPermPromise = null;
        });
      orientationPermPromise.then(resolve);
    });
  }

  function phoneSfx(name) {
    try {
      if (window.Sfx && typeof window.Sfx[name] === 'function') {
        window.Sfx[name].apply(window.Sfx, Array.prototype.slice.call(arguments, 1));
      }
    } catch (_) {
      // ignore
    }
  }

  let vibrationPrimed = false;

  function phoneVibrate(pattern) {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
    if (typeof window.isSecureContext === 'boolean' && !window.isSecureContext) return false;
    try {
      const ok = navigator.vibrate(pattern);
      if (ok) vibrationPrimed = true;
      return ok;
    } catch (_) {
      return false;
    }
  }

  function primeVibration() {
    if (vibrationPrimed) return;
    vibrationPrimed = true;
    phoneVibrate(8);
  }

  function spawnTapRipple(x, y, color) {
    const el = document.createElement('span');
    el.className = 'tap-ripple';
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    if (color) el.style.borderColor = color;
    document.body.appendChild(el);
    el.addEventListener('animationend', () => el.remove(), { once: true });
  }

  function spawnPhoneFx(x, y, colors, count) {
    const n = count || 7;
    const palette = colors && colors.length ? colors : ['#93c5fd', '#ffffff'];
    for (let i = 0; i < n; i++) {
      const p = document.createElement('span');
      p.className = 'phone-fx-p';
      const ang = Math.random() * Math.PI * 2;
      const dist = 20 + Math.random() * 42;
      const col = palette[Math.floor(Math.random() * palette.length)];
      p.style.left = `${x}px`;
      p.style.top = `${y}px`;
      p.style.background = col;
      p.style.color = col;
      p.style.setProperty('--dx', `${(Math.cos(ang) * dist).toFixed(1)}px`);
      p.style.setProperty('--dy', `${(Math.sin(ang) * dist - 12).toFixed(1)}px`);
      p.style.width = p.style.height = `${5 + Math.random() * 5}px`;
      p.style.animationDelay = `${Math.random() * 0.05}s`;
      document.body.appendChild(p);
      p.addEventListener('animationend', () => p.remove(), { once: true });
    }
  }

  document.addEventListener(
    'pointerdown',
    (e) => {
      const t = e.target && e.target.closest ? e.target.closest('button, .tilt-pad, .joy-pad, .mash-btn, .tap-fx') : null;
      if (!t || t.disabled) return;
      const r = t.getBoundingClientRect();
      const x = Number.isFinite(e.clientX) && e.clientX ? e.clientX : r.left + r.width / 2;
      const y = Number.isFinite(e.clientY) && e.clientY ? e.clientY : r.top + r.height / 2;
      const id = t.id || '';
      const cls = String(t.className || '');
      let colors = ['#93c5fd', '#ffffff'];
      let sfxName = 'uiTap';
      let vib = 10;
      if (id === 'btn-star-yes') {
        colors = ['#ffd75e', '#fff3b0', '#ffb62e'];
        sfxName = 'coinBurst';
        vib = [12, 20, 18];
      } else if (id === 'btn-star-no' || id === 'btn-shop-skip') {
        colors = ['#94a3b8', '#e2e8f0'];
        sfxName = 'click';
        vib = 8;
      } else if (id === 'mash-btn') {
        colors = ['#ff6b81', '#fecdd3', '#ffffff'];
        sfxName = 'pop';
        vib = 0;
      } else if (/color|flag-color|heist|race|tug|rocket|relay|potato|mole|beat|reaction|timing|gesture/.test(cls) || /color|flag-btn|heist|race|tug|rocket|relay|potato|mole|beat|reaction|timing|gesture/.test(id)) {
        colors = ['#facc15', '#7dd3fc', '#ffffff'];
        sfxName = 'beep';
        vib = 14;
      } else if (/branch-btn|shop-item|my-item-use/.test(cls)) {
        colors = ['#a78bfa', '#34d399'];
        sfxName = 'whoosh';
        vib = 16;
      } else if (/bag-action|bulb|punch/.test(cls) || /bulb|punch/.test(id)) {
        colors = ['#f97316', '#fde047'];
        sfxName = 'pop';
        vib = 14;
      }
      spawnTapRipple(x, y, colors[0]);
      spawnPhoneFx(x, y, colors, id === 'btn-star-yes' ? 18 : 7);
      phoneSfx(sfxName);
      if (vib) phoneVibrate(vib);
    },
    { passive: true, capture: true }
  );

  function stopShakeSound() {
    if (shake.stopTimer) {
      clearTimeout(shake.stopTimer);
      shake.stopTimer = null;
    }
    if (shake.soundOn) {
      shake.soundOn = false;
      phoneSfx('shakeStop');
    }
  }

  function scheduleShakeSoundStop() {
    if (shake.stopTimer) clearTimeout(shake.stopTimer);
    shake.stopTimer = setTimeout(() => {
      shake.stopTimer = null;
      if (!shake.soundOn) return;
      if (performance.now() - shake.lastStrongAt > 170) stopShakeSound();
      else scheduleShakeSoundStop();
    }, 180);
  }

  function requestMotionPermission() {
    return new Promise((resolve) => {
      try {
        if (typeof window.DeviceMotionEvent === 'undefined') {
          resolve(false);
          return;
        }
        if (typeof window.DeviceMotionEvent.requestPermission === 'function') {
          window.DeviceMotionEvent.requestPermission()
            .then((s) => {
              shake.granted = s === 'granted';
              shake.denied = !shake.granted;
              if (!shake.granted) stopShakeSound();
              resolve(shake.granted);
            })
            .catch(() => {
              shake.denied = true;
              resolve(false);
            });
        } else {
          shake.granted = true;
          resolve(true);
        }
      } catch (_) {
        shake.denied = true;
        resolve(false);
      }
    });
  }

  window.addEventListener('devicemotion', (e) => {
    if (!shake.active || shake.locked) return;
    const a = e.accelerationIncludingGravity || e.acceleration;
    if (!a || typeof a.x !== 'number' || typeof a.y !== 'number' || typeof a.z !== 'number') return;
    const now = performance.now();
    const dt = shake.lastSampleAt ? Math.max(4, Math.min(80, now - shake.lastSampleAt)) : 16;
    shake.lastSampleAt = now;
    if (!shake.gravity) {
      shake.gravity = { x: a.x, y: a.y, z: a.z };
      shake.lastStrongAt = 0;
      return;
    }
    const alpha = 0.2;
    shake.gravity.x += (a.x - shake.gravity.x) * alpha;
    shake.gravity.y += (a.y - shake.gravity.y) * alpha;
    shake.gravity.z += (a.z - shake.gravity.z) * alpha;
    const dx = a.x - shake.gravity.x;
    const dy = a.y - shake.gravity.y;
    const dz = a.z - shake.gravity.z;
    const dyn = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dyn > SHAKE_THRESHOLD) {
      shake.lastStrongAt = now;
      impulseTurnDice(dx, dy, dz, now);
      shake.progress = Math.min(SHAKE_NEED_MS, shake.progress + dt * Math.min(1, 0.45 + dyn / 10));
      if (!shake.soundOn) {
        shake.soundOn = true;
        phoneSfx('shakeStart');
      }
      scheduleShakeSoundStop();
      if (navigator.vibrate && now - shake.lastVibAt > 220) {
        try {
          navigator.vibrate(8);
        } catch (_) {
          // ignore
        }
        shake.lastVibAt = now;
      }
      if (shake.progress >= SHAKE_NEED_MS && shakeSubmit) shakeSubmit();
    }
  });

  window.addEventListener(
    'pointerdown',
    () => {
      phoneSfx('unlock');
      primeVibration();
      if (!shake.asked && typeof window.DeviceMotionEvent !== 'undefined' && typeof window.DeviceMotionEvent.requestPermission === 'function') {
        shake.asked = true;
        requestMotionPermission();
      }
    },
    { passive: true }
  );
  window.addEventListener('keydown', () => phoneSfx('unlock'), { passive: true });

  function updateShakeMeter() {
    const fill = $('shake-fill');
    const lbl = $('shake-label');
    const enable = $('shake-enable');
    if (!fill || !lbl) return;
    const needsPermission =
      typeof window.DeviceMotionEvent !== 'undefined' &&
      typeof window.DeviceMotionEvent.requestPermission === 'function' &&
      !shake.granted;
    if (enable) enable.classList.toggle('hidden', !needsPermission);
    if (shake.locked) {
      fill.style.width = '100%';
      lbl.textContent = 'Dobás…';
      return;
    }
    const p = Math.max(0, Math.min(1, shake.progress / SHAKE_NEED_MS));
    fill.style.width = `${Math.round(p * 100)}%`;
    const secs = (shake.progress / 1000).toFixed(1);
    if (typeof window.DeviceMotionEvent === 'undefined' || (needsPermission && shake.denied)) {
      lbl.textContent = 'Húzd fel a kockát a dobáshoz.';
    } else if (shake.progress > 40) {
      lbl.textContent = `Rázd tovább… ${secs} / 0,5 mp`;
    } else {
      lbl.textContent = 'Rázd a telefont, vagy húzd fel a kockát';
    }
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
    wrap.innerHTML = COLORS.map((c, i) => {
      const taken = takenColors.has(i);
      return `<button type="button" class="color-swatch-btn ${i === selectedColor && !taken ? 'selected' : ''} ${taken ? 'taken' : ''}" data-color="${i}" style="background:${c};color:${c}" aria-label="${COLOR_NAMES[i]}${taken ? ' (foglalt)' : ''}" ${taken ? 'disabled' : ''}></button>`;
    }).join('');
  }
  buildColorPicker();

  $('color-picker').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-color]');
    if (!btn || btn.disabled || takenColors.has(Number(btn.dataset.color))) return;
    selectedColor = Number(btn.dataset.color);
    buildColorPicker();
  });

  let peekTimer = null;
  let peekCode = '';

  function applyTakenColors(list, full) {
    const next = new Set();
    for (const v of list || []) {
      const n = Number(v);
      if (Number.isInteger(n) && n >= 0 && n < COLORS.length) next.add(n);
    }
    if (full) {
      for (let i = 0; i < COLORS.length; i++) next.add(i);
    }
    takenColors = next;
    if (takenColors.has(selectedColor)) {
      const free = COLORS.findIndex((_, i) => !takenColors.has(i));
      if (free >= 0) selectedColor = free;
    }
    buildColorPicker();
  }

  function resetTakenColors() {
    if (!takenColors.size) return;
    takenColors = new Set();
    buildColorPicker();
  }

  function peekRoom(code) {
    const c = String(code || '').trim().toUpperCase();
    if (c.length !== 4) {
      peekCode = '';
      resetTakenColors();
      return;
    }
    socket.emit('room:peek', { code: c }, (res) => {
      if (codeInput.value.trim().toUpperCase() !== c) return;
      if (!res || !res.ok) {
        peekCode = '';
        resetTakenColors();
        return;
      }
      peekCode = c;
      applyTakenColors(res.takenColors || [], !!res.full);
    });
  }

  function schedulePeek() {
    clearTimeout(peekTimer);
    const c = codeInput.value.trim().toUpperCase();
    if (c.length !== 4) {
      peekCode = '';
      resetTakenColors();
      return;
    }
    peekTimer = setTimeout(() => peekRoom(c), 180);
  }

  const codeInput = $('inp-code');
  codeInput.addEventListener('input', () => {
    codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
    schedulePeek();
  });

  const queryCode = new URLSearchParams(location.search).get('code');
  if (queryCode) {
    codeInput.value = queryCode.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
    schedulePeek();
  }

  $('join-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const code = codeInput.value.trim().toUpperCase();
    const name = $('inp-name').value.trim();
    const err = $('join-error');
    err.textContent = '';
    if (code.length !== 4) {
      err.textContent = 'Adj meg egy 4 betűs szobakódot.';
      return;
    }
    if (!name) {
      err.textContent = 'Adj meg egy nevet.';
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
        if (res && Array.isArray(res.takenColors)) {
          applyTakenColors(res.takenColors, false);
        }
        return;
      }
      takenColors = new Set();
      buildColorPicker();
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
    schedulePeek();
  }

  /* ---------- socket lifecycle ---------- */

  socket.on('connect', () => {
    $('conn-overlay').classList.add('hidden');
    const code = sessionStorage.getItem('pm_room');
    const pid = sessionStorage.getItem('pm_player');
    if (!code || !pid) {
      if (!joined) schedulePeek();
      return;
    }
    socket.emit('player:join', { code, playerId: pid }, (res) => {
      if (res && res.ok) {
        joined = true;
        meId = res.playerId;
        selectedColor = res.colorIndex;
        if (state) render();
      } else {
        bailToJoin();
        $('join-error').textContent = 'Megszakadt a kapcsolat. Csatlakozz újra.';
      }
    });
  });

  socket.on('disconnect', () => $('conn-overlay').classList.remove('hidden'));
  socket.on('connect_error', () => $('conn-overlay').classList.remove('hidden'));
  socket.on('room:colors', (d) => {
    if (joined || !d || typeof d.code !== 'string') return;
    if (codeInput.value.trim().toUpperCase() !== d.code.toUpperCase()) return;
    if (d.closed) {
      resetTakenColors();
      return;
    }
    applyTakenColors(d.takenColors || [], !!d.full);
  });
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
  let lastTimingRound = null;
  let lastTimingReveal = null;
  let colorUi = null;
  let lastColorRound = null;
  let tiltSnapPhone = null;
  const towerBufPhone = window.PMInterp ? window.PMInterp.createBuffer({ delayMs: 110, maxExtrapMs: 140 }) : null;
  let towerSnapPhone = null;
  let reactionUi = null;
  let flagUi = null;
  let lastFlagRound = null;
  let lastFlagReveal = null;
  let potatoUi = null;
  let lastPotato = null;
  let lastTug = null;
  let lastRace = null;
  let lastHeist = null;
  let lastProgress = null;
  let bulbUi = null;
  let duelLocalPick = null;
  const DUEL_LABELS = { rock: 'Kő', paper: 'Papír', scissors: 'Olló' };

  function addCleanup(fn) {
    cleanupFns.push(fn);
  }

  function resetPlayUI() {
    const rollOverlay = document.getElementById('dice-roll-overlay');
    if (rollOverlay) rollOverlay.remove();
    stopTurnShakeStream();
    turnDice = null;
    shake.active = false;
    shake.locked = false;
    shake.progress = 0;
    shake.lastSampleAt = 0;
    shake.lastStrongAt = 0;
    shake.lastTickAt = 0;
    shake.gravity = null;
    stopShakeSound();
    shakeSubmit = null;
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
    lastTimingRound = null;
    lastTimingReveal = null;
    colorUi = null;
    lastColorRound = null;
    tiltSnapPhone = null;
    towerSnapPhone = null;
    if (towerBufPhone) towerBufPhone.reset();
    reactionUi = null;
    flagUi = null;
    lastFlagRound = null;
    lastFlagReveal = null;
    potatoUi = null;
    lastPotato = null;
    lastTug = null;
    lastRace = null;
    lastHeist = null;
    lastProgress = null;
    const gmReset = $('game-main');
    if (gmReset) gmReset.classList.remove('has-arena');
    bulbUi = null;
    playKey = null;
    const gm = $('game-main');
    gm.classList.remove('fixed');
    gm.innerHTML = '';
  }

  function showHeader(show) {
    $('game-head').classList.toggle('hidden', !show);
  }

  function renderHeader(st, me) {
    $('gh-round').textContent = st.round
      ? st.endMode === 'stars'
        ? `${st.round}. kör · ★ ${st.starGoal} cél`
        : `${st.round} / ${st.roundsTotal}. kör`
      : '';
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
    $('lob-rounds').textContent = st.endMode === 'stars'
      ? `★ ${st.starGoal} csillagcél`
      : `${st.roundsTotal} kör`;
    $('lob-players').innerHTML = st.players
      .map(
        (p) => `<div class="lob-player ${p.id === meId ? 'me' : ''}">
          <span class="dot" style="background:${COLORS[p.colorIndex] || '#888'}"></span>
          <span>${esc(p.name)}${p.id === meId ? ' (te)' : ''}</span>
        </div>`
      )
      .join('');
  }

  function triggerTurnFlash() {
    const app = $('app');
    if (!app) return;
    if (turnFlashTimer) clearTimeout(turnFlashTimer);
    app.classList.remove('turn-flash');
    void app.offsetWidth;
    app.classList.add('turn-flash');
    if (navigator.vibrate) {
      try {
        navigator.vibrate(25);
      } catch (_) {
        // ignore
      }
    }
    turnFlashTimer = setTimeout(() => {
      app.classList.remove('turn-flash');
      turnFlashTimer = null;
    }, 1250);
  }

  function renderBoardPhone(st, me) {
    const cur = st.players.find((p) => p.id === st.currentPlayerId);
    const logs = st.logs || [];
    let lastLog = '';
    for (let i = logs.length - 1; i >= 0; i--) {
      const txt = String(logs[i].text || '');
      if (/dobott \d+-t/.test(txt)) continue;
      lastLog = txt;
      break;
    }
    const pr = st.prompt || null;
    const itemDefs = st.itemDefs || {};
    const isMyTurn = st.step === 'awaitRoll' && st.currentPlayerId === me.id;
    const myTurnKey = isMyTurn ? `${st.round}:${st.currentPlayerId}` : null;
    if (isMyTurn && myTurnKey !== lastMyTurnKey) triggerTurnFlash();
    lastMyTurnKey = myTurnKey;
    const promptMine = (type) => !!(pr && pr.type === type && pr.playerId === me.id);
    const duelMe = !!(pr && pr.type === 'duel' && (pr.playerId === me.id || pr.opponentId === me.id));
    if (!pr || pr.type !== 'duel') duelLocalPick = null;
    else if (duelLocalPick && duelLocalPick.round !== pr.round) duelLocalPick = null;
    const duelOpp = duelMe ? st.players.find((p) => p.id === (pr.playerId === me.id ? pr.opponentId : pr.playerId)) : null;
    const waitPrompt = (text, extra) => `
        <div class="wait-card">
          <div class="wait-who">${text}</div>
          ${extra || ''}
        </div>`;

    let mainHtml = '';
    if (promptMine('star')) {
      mainHtml = `
        <div class="prompt-card">
          <div class="prompt-star">★</div>
          <h2>${pr.passed ? 'Elhaladtál a csillagmezőn' : 'Csillagmező'}</h2>
          <p>${pr.discount ? `Csillagkuponnal <b>${pr.cost} érme</b>.` : `Megveszed <b>${pr.cost} érméért</b>?`}</p>
          <button id="btn-star-yes" class="btn btn-gold btn-big">Megveszem</button>
          <button id="btn-star-no" class="btn btn-ghost btn-big">Nem</button>
        </div>`;
    } else if (promptMine('branch')) {
      mainHtml = `
        <div class="prompt-card branch-card">
          <h2>Merre tovább?</h2>
          <div class="branch-opts">
            ${(pr.options || [])
              .map(
                (o) =>
                  `<button class="btn btn-primary branch-btn" data-tile="${o.tile}"><span class="branch-arrow">${o.arrow}</span><span>${esc(o.label)}</span></button>`
              )
              .join('')}
          </div>
          <div class="prompt-count"><b data-until="${pr.endsAt}">18</b> mp</div>
        </div>`;
    } else if (promptMine('shop')) {
      const full = (me.items || []).length >= 3;
      mainHtml = `
        <div class="prompt-card shop-card">
          <h2>Bolt</h2>
          ${full ? '<p>Teli a tarsoly.</p>' : ''}
          <div class="shop-list">
            ${(pr.offers || [])
              .map(
                (o) => `<button class="shop-item" data-item="${o.id}" ${full || me.coins < o.price ? 'disabled' : ''}>
                  <span class="shop-item-name">${esc(o.name)} <b>${o.price} érme</b></span>
                  <span class="shop-item-desc">${esc(o.desc)}</span>
                </button>`
              )
              .join('')}
          </div>
          <div class="prompt-count"><b data-until="${pr.endsAt}">45</b> mp</div>
          <button id="btn-shop-skip" class="btn btn-ghost btn-big">Tovább</button>
        </div>`;
    } else if (promptMine('trap')) {
      const cost = pr.cost || 5;
      mainHtml = `
        <div class="prompt-card trap-card">
          <div class="prompt-star">⚠</div>
          <h2>Csapda</h2>
          <p>Fizetsz <b>${cost} érmét</b>, vagy kimarad a köröd?</p>
          <button id="btn-trap-pay" class="btn btn-gold btn-big" ${me.coins < cost ? 'disabled' : ''}>Fizetek (${cost})</button>
          <button id="btn-trap-skip" class="btn btn-ghost btn-big">Kihagyom</button>
          <div class="prompt-count"><b data-until="${pr.endsAt}">27</b> mp</div>
        </div>`;
    } else if (promptMine('modifier')) {
      mainHtml = `
        <div class="prompt-card modifier-card">
          <div class="prompt-star">✦</div>
          <h2>Eseménykártya</h2>
          <div class="mod-card-list">
            ${(pr.cards || [])
              .map(
                (c, i) => `
              <button class="mod-pick" data-card="${c.id}" style="--mc:${c.color || '#ffcb3d'};animation-delay:${i * 0.1}s">
                <span class="mod-pick-icon">${esc(c.icon || '✦')}</span>
                <span class="mod-pick-main"><b>${esc(c.name)}</b><small>${esc(c.desc)}</small></span>
              </button>`
              )
              .join('')}
          </div>
          <div class="prompt-count"><b data-until="${pr.endsAt}">36</b> mp</div>
        </div>`;
    } else if (duelMe) {
      const myWins = pr.wins[me.id] || 0;
      const oppWins = duelOpp ? pr.wins[duelOpp.id] || 0 : 0;
      const reveal = pr.phase === 'reveal' ? pr.reveal : null;
      if (reveal) {
        const myChoice = reveal.choices[me.id];
        const oppChoice = duelOpp ? reveal.choices[duelOpp.id] : null;
        let res = 'Döntetlen';
        if (reveal.winner === 'player') res = pr.playerId === me.id ? 'Megnyerted a kört' : 'Ellenfeled nyerte a kört';
        else if (reveal.winner === 'opponent') res = pr.playerId === me.id ? 'Ellenfeled nyerte a kört' : 'Megnyerted a kört';
        mainHtml = `
          <div class="prompt-card duel-card">
            <div class="duel-round">Párbaj · ${pr.round}/${pr.maxRounds}. kör</div>
            <h2>${esc(duelOpp ? duelOpp.name : 'Ellenfél')}</h2>
            <div class="duel-score">${myWins} : ${oppWins}</div>
            <div class="duel-reveal-row"><span>Te: <b>${DUEL_LABELS[myChoice] || '-'}</b></span><span>Ellenfél: <b>${DUEL_LABELS[oppChoice] || '-'}</b></span></div>
            <div class="duel-result">${res}</div>
          </div>`;
      } else {
        const picked = pr.hasPicked && pr.hasPicked[me.id];
        const localLabel = picked && duelLocalPick && duelLocalPick.round === pr.round ? DUEL_LABELS[duelLocalPick.choice] : null;
        mainHtml = `
          <div class="prompt-card duel-card">
            <div class="duel-round">Párbaj · ${pr.round}/${pr.maxRounds}. kör</div>
            <h2>${esc(duelOpp ? duelOpp.name : 'Ellenfél')}</h2>
            <div class="duel-score">${myWins} : ${oppWins}</div>
            <p class="duel-stake">Tét: ${pr.stake} érme</p>
            ${
              picked
                ? `<div class="duel-wait">Választottál${localLabel ? `: <b>${localLabel}</b>` : ''}</div>`
                : `<div class="duel-choices">
                    <button class="btn btn-primary duel-btn" data-choice="rock">KŐ</button>
                    <button class="btn btn-primary duel-btn" data-choice="paper">PAPÍR</button>
                    <button class="btn btn-primary duel-btn" data-choice="scissors">OLLÓ</button>
                  </div>`
            }
            <div class="prompt-count"><b data-until="${pr.deadline}">18</b> mp</div>
          </div>`;
      }
    } else if (pr && pr.type === 'duel') {
      const p1 = st.players.find((x) => x.id === pr.playerId);
      const p2 = st.players.find((x) => x.id === pr.opponentId);
      const reveal = pr.phase === 'reveal' ? pr.reveal : null;
      let info = 'Választás…';
      if (reveal) {
        const w = reveal.winner === 'player' ? (p1 ? p1.name : '?') : reveal.winner === 'opponent' ? (p2 ? p2.name : '?') : null;
        info = `${DUEL_LABELS[reveal.choices[pr.playerId]] || '-'} vs ${DUEL_LABELS[reveal.choices[pr.opponentId]] || '-'} · ${w ? `${w} nyert` : 'Döntetlen'}`;
      }
      mainHtml = waitPrompt(
        `Párbaj: ${esc(p1 ? p1.name : '?')} vs ${esc(p2 ? p2.name : '?')}`,
        `<div class="duel-score">${pr.wins[pr.playerId] || 0} : ${pr.wins[pr.opponentId] || 0}</div><div class="wait-log">${esc(info)}</div>${reveal ? '' : `<div class="prompt-count"><b data-until="${pr.deadline}">18</b> mp</div>`}`
      );
    } else if (pr && pr.type === 'star') {
      const who = st.players.find((p) => p.id === pr.playerId);
      mainHtml = waitPrompt(
        `<span class="dot" style="background:${COLORS[who?.colorIndex] || '#888'}"></span>${esc(who ? who.name : '?')} dönt…`
      );
    } else if (pr && pr.type === 'branch') {
      const who = st.players.find((p) => p.id === pr.playerId);
      mainHtml = waitPrompt(
        `<span class="dot" style="background:${COLORS[who?.colorIndex] || '#888'}"></span>${esc(who ? who.name : '?')} választ…`,
        `<div class="prompt-count"><b data-until="${pr.endsAt}">18</b> mp</div>`
      );
    } else if (pr && pr.type === 'shop') {
      const who = st.players.find((p) => p.id === pr.playerId);
      mainHtml = waitPrompt(
        `<span class="dot" style="background:${COLORS[who?.colorIndex] || '#888'}"></span>${esc(who ? who.name : '?')} vásárol…`,
        `<div class="prompt-count"><b data-until="${pr.endsAt}">45</b> mp</div>`
      );
    } else if (pr && pr.type === 'trap') {
      const who = st.players.find((p) => p.id === pr.playerId);
      mainHtml = waitPrompt(
        `<span class="dot" style="background:${COLORS[who?.colorIndex] || '#888'}"></span>${esc(who ? who.name : '?')} dönt…`,
        `<div class="prompt-count"><b data-until="${pr.endsAt}">27</b> mp</div>`
      );
    } else if (pr && pr.type === 'modifier') {
      const who = st.players.find((p) => p.id === pr.playerId);
      mainHtml = waitPrompt(
        `<span class="dot" style="background:${COLORS[who?.colorIndex] || '#888'}"></span>${esc(who ? who.name : '?')} választ…`,
        `<div class="prompt-count"><b data-until="${pr.endsAt}">36</b> mp</div>`
      );
    } else if (!pr && st.lastDuel) {
      const ld = st.lastDuel;
      const p1 = st.players.find((x) => x.id === ld.playerId);
      const p2 = st.players.find((x) => x.id === ld.opponentId);
      const winner = ld.winnerId ? st.players.find((x) => x.id === ld.winnerId) : null;
      const loser = ld.loserId ? st.players.find((x) => x.id === ld.loserId) : null;
      const iWon = ld.winnerId && ld.winnerId === me.id;
      const iLost = ld.loserId && ld.loserId === me.id;
      const delta = iWon && ld.take > 0 ? `<div class="duel-coins win">+${ld.take} érme</div>` : iLost && ld.take > 0 ? `<div class="duel-coins lose">-${ld.take} érme</div>` : '';
      mainHtml = `
        <div class="prompt-card duel-card duel-final ${iWon ? 'win' : iLost ? 'lose' : ''}">
          <div class="duel-round">Párbaj vége</div>
          <h2>${winner ? `${esc(winner.name)} nyert!` : 'Döntetlen'}</h2>
          <div class="duel-score"><span>${esc(p1 ? p1.name : '?')} ${ld.wins[ld.playerId] || 0}</span><span>${ld.wins[ld.opponentId] || 0} ${esc(p2 ? p2.name : '?')}</span></div>
          <div class="duel-result">${winner && loser && ld.take > 0 ? `${esc(winner.name)} elvett ${ld.take} érmét ${esc(loser.name)}-tól` : 'Nincs éremcsere.'}</div>
          ${delta}
        </div>`;
    } else if (isMyTurn) {
      mainHtml = `
        <div class="turn-card shake-turn">
          <div class="turn-label">Te jössz!</div>
          <div class="d10-turn-wrap" id="d10-turn-wrap">
            <canvas id="d10-turn" class="d10-canvas"></canvas>
          </div>
          <div class="shake-meter">
            <div class="shake-meter-fill" id="shake-fill"></div>
          </div>
          <div class="shake-label" id="shake-label">Rázd a telefont, vagy húzd fel a kockát</div>
          <div class="swipe-hint" id="swipe-hint"><span class="swipe-arrow">↑</span></div>
          ${me.bonusSteps ? `<div class="turn-hint">Bónusz: +${me.bonusSteps} lépés</div>` : ''}
          <button id="shake-enable" class="btn btn-ghost shake-enable hidden" type="button">Rázás engedélyezése</button>
        </div>`;
    } else {
      const lm = st.lastMove;
      let rollHtml = '';
      if (lm) {
        rollHtml = `<div class="roll-result">
          <div class="roll-result-die">${phoneDiceHtml()}</div>
          <div class="roll-result-text">Dobott: <b>${lm.dice}</b>${lm.bonus ? ` <small>+${lm.bonus} lépés</small>` : ''}</div>
        </div>`;
      }
      mainHtml = `
        <div class="wait-card">
          <div class="wait-who">${cur ? `<span class="dot" style="background:${COLORS[cur.colorIndex] || '#888'}"></span>${esc(cur.name)} következik` : 'Következik…'}</div>
          ${rollHtml}
        </div>`;
    }

    const myItems = me.items || [];
    const inventoryHtml = myItems.length
      ? `<div class="my-items">
          <div class="my-items-title">Tárgyaid</div>
          <div class="my-item-list">
            ${myItems
              .map((id) => {
                const def = itemDefs[id] || { name: id, desc: '', usable: false };
                const usable = isMyTurn && def.usable;
                return `<div class="my-item">
                  <div class="my-item-info"><b>${esc(def.name)}</b><small>${esc(def.desc || '')}</small></div>
                  ${usable ? `<button class="btn btn-ghost my-item-use" data-item="${id}">Használ</button>` : def.usable ? '' : `<span class="my-item-passive">passzív</span>`}
                </div>`;
              })
              .join('')}
          </div>
        </div>`
      : '';

    const standings = st.players
      .map(
        (p) => `<div class="standing-row ${p.id === st.currentPlayerId ? 'active' : ''} ${p.id === me.id ? 'me' : ''}">
          <span class="dot" style="background:${COLORS[p.colorIndex] || '#888'}"></span>
          <span class="standing-name">${esc(p.name)}</span>
          <span class="standing-stats"><span>★ ${p.stars}</span><span>${p.coins} érme</span></span>
        </div>`
      )
      .join('');

    const modBanner = st.modifier
      ? `<div class="modifier-banner" style="--mc:${st.modifier.color || '#ffcb3d'}"><b>${esc(st.modifier.icon || '✦')} ${esc(st.modifier.name)}</b><span>${esc(st.modifier.desc || '')}</span></div>`
      : '';
    const gm = $('game-main');
    gm.innerHTML = `<div class="board-status">${modBanner}${mainHtml}${inventoryHtml}<div class="standings">${standings}</div></div>`;

    const lmNow = st.lastMove;
    const turnCanvas = $('d10-turn');
    if (isMyTurn && turnCanvas && window.D10) {
      const renderer = window.D10.create(turnCanvas);
      turnDice = {
        renderer,
        q: window.D10.randomQuat(),
        omega: [0.12, 0.4, 0.06],
        lastT: performance.now(),
        lastImpulseAt: 0,
        lastStreamAt: 0,
        streaming: false,
        dragging: false,
        locked: false,
      };
      shake.active = true;
      shake.locked = false;
      shake.progress = 0;
      shake.lastSampleAt = 0;
      shake.lastStrongAt = 0;
      shake.lastTickAt = 0;
      shake.soundOn = false;
      shake.gravity = null;
      shakeSubmit = () => {
        if (shake.progress >= SHAKE_NEED_MS) startPhoneRoll('shake');
      };
      const card = gm.querySelector('.shake-turn');
      let drag = null;
      if (card) {
        card.addEventListener('pointerdown', (e) => {
          if (shake.locked || turnDice?.locked) return;
          if (e.target && e.target.closest && e.target.closest('button')) return;
          drag = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now() };
          try {
            card.setPointerCapture(e.pointerId);
          } catch (_) {
            // ignore
          }
          if (turnDice) {
            turnDice.dragging = true;
            turnDice.lastImpulseAt = performance.now();
            turnDice.streaming = true;
            startTurnShakeStream();
          }
          e.preventDefault();
        });
        card.addEventListener('pointermove', (e) => {
          if (!drag || e.pointerId !== drag.id || !turnDice || turnDice.locked) return;
          const dx = e.clientX - drag.lx;
          const dy = e.clientY - drag.ly;
          drag.lx = e.clientX;
          drag.ly = e.clientY;
          const qx = window.D10.qFromAxisAngle([1, 0, 0], dy * 0.012);
          const qy = window.D10.qFromAxisAngle([0, 1, 0], dx * 0.012);
          turnDice.q = window.D10.qNorm(window.D10.qMul(qy, window.D10.qMul(qx, turnDice.q)));
          turnDice.lastImpulseAt = performance.now();
          turnDice.streaming = true;
          startTurnShakeStream();
          const totalDy = e.clientY - drag.y;
          const hint = $('swipe-hint');
          if (hint) hint.classList.toggle('active', totalDy < -28);
        });
        const endDrag = (e) => {
          if (!drag || e.pointerId !== drag.id) return;
          const totalDy = e.clientY - drag.y;
          const totalDx = e.clientX - drag.x;
          const dt = performance.now() - drag.t;
          drag = null;
          if (turnDice) turnDice.dragging = false;
          const hint = $('swipe-hint');
          if (hint) hint.classList.remove('active');
          if (e.type === 'pointerup' && totalDy <= -50 && Math.abs(totalDy) > Math.abs(totalDx) * 0.75 && dt < 1000) {
            startPhoneRoll('swipe', totalDx / 70, totalDy / 70);
          }
        };
        card.addEventListener('pointerup', endDrag);
        card.addEventListener('pointercancel', endDrag);
      }
      const enableBtn = $('shake-enable');
      if (enableBtn) {
        enableBtn.addEventListener('click', () => {
          requestMotionPermission().then(() => updateShakeMeter());
        });
      }
      updateShakeMeter();
      tickFn = () => {
        const t = performance.now();
        if (turnDice && turnDice.renderer) {
          if (turnDice.locked && phoneRollSim && phoneRollSim.local) {
            turnDice.renderer.draw(phoneRollSim.sim.endQ, { value: phoneRollSim.value });
          } else if (!turnDice.locked) {
            const dt = Math.min(0.05, Math.max(0.004, (t - turnDice.lastT) / 1000));
            turnDice.lastT = t;
            if (!turnDice.dragging && t - turnDice.lastImpulseAt > 900) {
              const blend = Math.min(1, dt * 1.5);
              turnDice.omega[0] += (0.08 - turnDice.omega[0]) * blend;
              turnDice.omega[1] += (0.42 - turnDice.omega[1]) * blend;
              turnDice.omega[2] += (0.05 - turnDice.omega[2]) * blend;
            }
            turnDice.q = window.D10.integrate(turnDice.q, turnDice.omega, dt);
            const damp = Math.exp(-1.15 * dt);
            turnDice.omega = turnDice.omega.map((v) => v * damp);
            turnDice.renderer.draw(turnDice.q);
          }
        }
        if (shake.active && !shake.locked) {
          const dt = shake.lastTickAt ? Math.max(4, Math.min(60, t - shake.lastTickAt)) : 16;
          shake.lastTickAt = t;
          if (shake.lastStrongAt && t - shake.lastStrongAt > 300) {
            shake.progress = Math.max(0, shake.progress - dt * 1.8);
          }
          if (shake.soundOn && t - shake.lastStrongAt > 180) stopShakeSound();
        }
        updateShakeMeter();
        if (shake.active && shake.progress >= SHAKE_NEED_MS && shakeSubmit) shakeSubmit();
      };
    } else if (lmNow && !isMyTurn) {
      bindPhoneResultDie(lmNow);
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
    const branchBtns = gm.querySelectorAll('.branch-btn');
    branchBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        branchBtns.forEach((b) => {
          b.disabled = true;
        });
        socket.emit('player:branch', { tile: Number(btn.dataset.tile) });
      });
    });
    const shopItems = gm.querySelectorAll('.shop-item');
    shopItems.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        shopItems.forEach((b) => {
          b.disabled = true;
        });
        const skipBtn = $('btn-shop-skip');
        if (skipBtn) skipBtn.disabled = true;
        socket.emit('player:shopBuy', { itemId: btn.dataset.item });
      });
    });
    const skipBtn = $('btn-shop-skip');
    if (skipBtn) {
      skipBtn.addEventListener('click', () => {
        if (skipBtn.disabled) return;
        shopItems.forEach((b) => {
          b.disabled = true;
        });
        skipBtn.disabled = true;
        socket.emit('player:shopSkip');
      });
    }
    const duelBtns = gm.querySelectorAll('.duel-btn');
    duelBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        duelBtns.forEach((b) => {
          b.disabled = true;
        });
        const choice = btn.dataset.choice;
        if (pr && pr.type === 'duel') duelLocalPick = { round: pr.round, choice };
        socket.emit('player:duelChoice', { choice });
      });
    });
    const itemBtns = gm.querySelectorAll('.my-item-use');
    itemBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        itemBtns.forEach((b) => {
          b.disabled = true;
        });
        socket.emit('player:useItem', { itemId: btn.dataset.item });
      });
    });
    const trapPay = $('btn-trap-pay');
    const trapSkip = $('btn-trap-skip');
    if (trapPay || trapSkip) {
      const sendTrap = (pay) => {
        if (trapPay) trapPay.disabled = true;
        if (trapSkip) trapSkip.disabled = true;
        socket.emit('player:trapChoice', { pay });
      };
      if (trapPay) {
        trapPay.addEventListener('click', () => {
          if (!trapPay.disabled) sendTrap(true);
        });
      }
      if (trapSkip) {
        trapSkip.addEventListener('click', () => {
          if (!trapSkip.disabled) sendTrap(false);
        });
      }
    }
    const modBtns = gm.querySelectorAll('.mod-pick');
    modBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        modBtns.forEach((b) => {
          b.disabled = true;
        });
        socket.emit('player:modifierPick', { cardId: btn.dataset.card });
      });
    });
  }

  /* ---------- minigames ---------- */

  function renderMinigamePhone(st, me) {
    const mg = st.minigame;
    if (!mg) return;
    if (mg.intro) {
      resetPlayUI();
      const myTeam =
        mg.format === 'team' && mg.teams && (mg.teams[me.id] === 0 || mg.teams[me.id] === 1)
          ? mg.teams[me.id]
          : null;
      const teamName =
        myTeam !== null
          ? (mg.teamNames && mg.teamNames[myTeam]) || (myTeam === 0 ? 'Piros csapat' : 'Kék csapat')
          : '';
      const teamColor =
        myTeam !== null
          ? (mg.teamColors && mg.teamColors[myTeam]) || (myTeam === 0 ? '#b06a63' : '#4f78a8')
          : '';
      const fmtNote =
        myTeam !== null
          ? `<div class="mg-intro-team" style="--tc:${teamColor}">
              <span class="mg-intro-team-kicker">A csapatod</span>
              <span class="mg-intro-team-name"><span class="mg-intro-team-dot"></span>${esc(teamName)}</span>
            </div>`
          : mg.format === 'team'
            ? `<div class="mg-intro-format team">Csapat vs csapat</div>`
            : mg.format === 'solo'
              ? `<div class="mg-intro-format solo">1 mindenki ellen</div>`
              : '';
      $('game-main').innerHTML = `
        <div class="mg-intro-phone">
          <div class="mg-intro-kicker">Minijáték${mg.formatLabel && mg.format !== 'ffa' ? ` · ${esc(mg.formatLabel)}` : ''}</div>
          <h2 class="mg-p-name">${esc(mg.name)}</h2>
          ${fmtNote}
          <div class="mg-big-count" data-until="${mg.introEndsAt}">6</div>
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
    else if (mg.type === 'reaction') buildReactionPhone(mg, me);
    else if (mg.type === 'beat') buildBeatPhone(mg, me);
    else if (mg.type === 'mole') buildMolePhone(mg, me);
    else if (mg.type === 'gesture') buildGesturePhone(mg, me);
    else if (mg.type === 'catch') buildCatchPhone(mg, me);
    else if (mg.type === 'brawl') buildArenaPhone(mg, me, 'brawl');
    else if (mg.type === 'flag') buildFlagPhone(mg, me);
    else if (mg.type === 'potato') buildPotatoPhone(mg, me);
    else if (mg.type === 'tipsy') buildTipsyPhone(mg, me);
    else if (mg.type === 'bag') buildBagPhone(mg, me);
    else if (mg.type === 'tug') buildTugPhone(mg, me);
    else if (mg.type === 'bulb') buildBulbPhone(mg, me);
    else if (mg.type === 'rocket') buildRocketPhone(mg, me);
    else if (mg.type === 'relay') buildRelayPhone(mg, me);
    else if (mg.type === 'heist') buildHeistPhone(mg, me);
    else if (mg.type === 'tower') buildTowerPhone(mg, me);
    if (window.PMPhoneArena && window.PMPhoneArena.supports(mg.type)) {
      const gm = $('game-main');
      const view = document.createElement('div');
      view.className = 'phone-arena-view';
      const cvs = document.createElement('canvas');
      cvs.className = 'phone-arena-canvas';
      view.appendChild(cvs);
      gm.insertBefore(view, gm.firstChild);
      gm.classList.add('has-arena');
      const cleanup = window.PMPhoneArena.mount(cvs, mg, me, {
        getSnap: () => tiltSnapPhone,
        getTug: () => lastTug,
        getRace: () => lastRace,
        getHeist: () => lastHeist,
        getPotato: () => lastPotato,
        getProgress: () => lastProgress,
        getState: () => state,
        now: serverNow,
      });
      if (cleanup) addCleanup(cleanup);
    }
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
          sub.textContent = 'Nyomd!';
        }
      } else if (!ended) {
        ended = true;
        btn.disabled = true;
        sub.textContent = 'Vége';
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
    let currentRound = lastTimingRound;
    let stopped = false;
    let roundDone = false;
    let roundPerfStart = 0;
    let roundMs = 3000;

    const applyRound = (d) => {
      currentRound = d;
      stopped = false;
      roundDone = false;
      roundMs = Math.max(1, (d.endsAt || d.startsAt + 3000) - d.startsAt);
      roundPerfStart = performance.now() - Math.max(0, serverNow() - d.startsAt);
      stopBtn.disabled = false;
      stopBtn.textContent = 'MEGÁLLÍT!';
      result.textContent = '';
      result.className = 'pt-result';
      marker.style.left = '0%';
      headline.textContent = `${d.round}/${d.totalRounds}. kör`;
    };
    const applyReveal = (d) => {
      stopped = true;
      roundDone = true;
      stopBtn.disabled = true;
      stopBtn.textContent = 'Megállítva';
      const my = (d.results || []).find((r) => r.playerId === meId);
      if (my) {
        result.textContent = my.stopped ? `${my.accuracy}%` : '0%';
        result.className = `pt-result ${my.accuracy >= 80 ? 'good' : my.accuracy >= 50 ? 'ok' : 'bad'}`;
        headline.textContent = `${d.round} / ${d.totalRounds}. kör · ${my.stopped ? `${my.accuracy}%` : 'nem állítottad meg'}`;
      }
    };

    const stop = (e) => {
      if (e && e.preventDefault) e.preventDefault();
      if (stopped || !currentRound) return;
      const elapsed = performance.now() - roundPerfStart;
      if (elapsed < -50 || elapsed > roundMs + 250) return;
      stopped = true;
      stopBtn.disabled = true;
      stopBtn.textContent = 'Megállítva';
      const pos = triPos(Math.max(0, elapsed), currentRound.period || mg.period);
      marker.style.left = `${pos * 100}%`;
      headline.textContent = 'Következő kör…';
      socket.emit('mg:stop', { pos });
    };
    stopBtn.addEventListener('pointerdown', stop);

    timingUi = {
      onRound: applyRound,
      onReveal: applyReveal,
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
    if (lastTimingRound) {
      applyRound(lastTimingRound);
      if (lastTimingReveal && lastTimingReveal.round === lastTimingRound.round) applyReveal(lastTimingReveal);
    }

    tickFn = () => {
      const t = serverNow();
      if (!currentRound) {
        marker.style.left = '0%';
        headline.textContent = t < mg.startsAt ? `Készülj… ${((mg.startsAt - t) / 1000).toFixed(1)}` : 'Készülj…';
        return;
      }
      const elapsed = performance.now() - roundPerfStart;
      if (elapsed < 0) {
        marker.style.left = '0%';
        headline.textContent = `Készülj… ${(-elapsed / 1000).toFixed(1)}`;
        return;
      }
      if (elapsed <= roundMs) {
        if (!stopped) {
          const pos = triPos(elapsed, currentRound.period || mg.period);
          marker.style.left = `${pos * 100}%`;
          headline.textContent = `${currentRound.round}/${currentRound.totalRounds}. kör`;
        }
      } else if (!roundDone) {
        stopBtn.disabled = true;
        if (!stopped) headline.textContent = 'Lejárt az idő!';
      }
    };
  }

  function buildColorPhone(mg, me) {
    $('game-main').innerHTML = `
      <div class="play-wrap color-wrap">
        <div class="pc-prompt"><b id="pc-target">Készülj…</b></div>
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
      const choose = (ev) => {
        if (ev && ev.preventDefault) ev.preventDefault();
        if (!colorUi || colorUi.answered) return;
        colorUi.answered = true;
        colorUi.chosen = btn.dataset.id;
        btn.classList.add('chosen');
        grid.querySelectorAll('.pc-btn').forEach((b) => {
          if (b !== btn) b.classList.add('dim');
        });
        socket.emit('mg:color', { colorId: btn.dataset.id });
      };
      btn.addEventListener('pointerdown', choose);
      btn.addEventListener('click', (ev) => {
        if (ev.detail === 0) choose(ev);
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
      status.textContent = `Nem talált, helyes: ${d.target.name}`;
      status.className = 'pc-status bad';
    } else {
      status.textContent = `Elkéstél, helyes: ${d.target.name}`;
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
        <div class="tilt-pad" id="tilt-pad"><div class="tilt-knob" id="tilt-knob"></div></div>
        <div class="tilt-hint" id="tilt-hint">Döntsd a telefont, vagy használd az ujjad.</div>
        <button type="button" class="btn btn-ghost gyro-enable hidden" id="tilt-gyro-btn">Giroszkóp engedélyezése</button>
      </div>`;

    const pad = $('tilt-pad');
    const knob = $('tilt-knob');
    const dot = $('tilt-dot');
    const hint = $('tilt-hint');
    const livesEl = $('tilt-lives');
    const dodgedEl = $('tilt-dodged');
    const wrap = $('tilt-wrap');
    const gyroBtn = $('tilt-gyro-btn');
    const updateGyroBtn = () => {
      if (!gyroBtn) return;
      const needs = orientationNeedsPermission();
      gyroBtn.classList.toggle('hidden', !needs);
      gyroBtn.disabled = orientationPerm === 'asking';
    };
    if (gyroBtn) {
      gyroBtn.addEventListener('click', () => {
        requestOrientationPermission().then(updateGyroBtn);
      });
    }
    updateGyroBtn();
    if (orientationNeedsPermission()) requestOrientationPermission().then(updateGyroBtn);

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
    window.addEventListener('deviceorientationabsolute', onOrient);
    addCleanup(() => {
      window.removeEventListener('deviceorientation', onOrient);
      window.removeEventListener('deviceorientationabsolute', onOrient);
    });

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
      if (orientationNeedsPermission()) {
        requestOrientationPermission().then(updateGyroBtn);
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
            hint.textContent = 'Kiestél.';
          }
        }
      }

      if (now < mg.startsAt) {
        hint.textContent = 'Tartsd egyenesen a telefont…';
      } else if (now <= mg.startsAt + mg.duration) {
        if (!tiltSnapPhone) {
          if (!window.isSecureContext) {
            hint.textContent = 'HTTPS nélkül nincs giroszkóp, olvasd be a tanúsítvány QR-t.';
          } else if (gyroSeen) {
            hint.textContent = 'Döntsd a telefont!';
          } else if (orientationPerm === 'denied') {
            hint.textContent = 'Giroszkóp nélkül használd az ujjad.';
          } else if (orientationNeedsPermission()) {
            hint.textContent = 'Engedélyezd a giroszkópot, vagy használd az ujjad.';
          } else if (now > mg.startsAt + 1200) {
            hint.textContent = 'Nincs giroszkópjel, használd az ujjad.';
          } else {
            hint.textContent = 'Döntsd a telefont, vagy használd az ujjad.';
          }
        }
        if (now - lastSent >= 50) {
          lastSent = now;
          socket.emit('mg:tilt', { value: tilt });
        }
      }
    };
  }

  function buildReactionPhone(mg, me) {
    $('game-main').innerHTML = `
      <div class="reaction-phone" id="reaction-phone">
        <div class="react-round" id="react-round">1 / ${mg.totalRounds}</div>
        <div class="react-circle" id="react-circle"><span id="react-text">Készülj…</span></div>
        <div class="react-result" id="react-result"></div>
        <div class="react-hint" id="react-hint">Várj a zöldre.</div>
      </div>`;
    const root = $('reaction-phone');
    const circle = $('react-circle');
    const text = $('react-text');
    const resultEl = $('react-result');
    const hint = $('react-hint');
    const roundEl = $('react-round');
    let roundNum = 0;
    let localSignalPerf = 0;
    let actualSignalPerf = 0;
    let armed = false;
    let answered = false;
    let green = false;

    const onRound = (d) => {
      roundNum = d.round;
      localSignalPerf = performance.now() + Math.max(0, d.signalAt - serverNow());
      actualSignalPerf = 0;
      armed = true;
      answered = false;
      green = false;
      roundEl.textContent = `${d.round}/${d.total}`;
      circle.className = 'react-circle arm';
      text.textContent = 'VÁRJ…';
      resultEl.textContent = '';
      hint.textContent = 'Várj a zöldre.';
    };
    const onReveal = (d) => {
      const mine = d.results.find((r) => r.playerId === meId);
      if (!mine) return;
      armed = false;
      if (!answered) {
        circle.className = 'react-circle done';
        text.textContent = 'Kör vége';
        resultEl.textContent = 'Nem koppintottál';
      } else if (!mine.early) {
        resultEl.textContent = `${mine.ms} ms`;
      }
      hint.textContent = '';
    };
    reactionUi = { onRound, onReveal };

    root.addEventListener('pointerdown', (e) => {
      if (e && e.preventDefault) e.preventDefault();
      if (!armed || answered) return;
      const perf = performance.now();
      answered = true;
      if (perf < localSignalPerf || !green) {
        socket.emit('mg:event', { kind: 'react', round: roundNum, early: true });
        circle.className = 'react-circle early';
        text.textContent = 'KORÁN!';
        resultEl.textContent = 'Korai koppintás';
        hint.textContent = '';
        return;
      }
      const ms = Math.max(0, Math.round(perf - (actualSignalPerf || localSignalPerf)));
      socket.emit('mg:event', { kind: 'react', round: roundNum, ms });
      circle.className = 'react-circle go hit';
      text.textContent = `${ms} ms`;
      resultEl.textContent = '';
      hint.textContent = '';
    });

    tickFn = () => {
      if (!armed || answered || green) return;
      if (performance.now() >= localSignalPerf) {
        green = true;
        actualSignalPerf = performance.now();
        circle.className = 'react-circle go';
        text.textContent = 'MOST!';
        hint.textContent = '';
        if (navigator.vibrate) {
          try {
            navigator.vibrate(25);
          } catch (_) {
            // ignore
          }
        }
      }
    };
  }

  function buildBeatPhone(mg, me) {
    $('game-main').innerHTML = `
      <div class="beat-phone">
        <div class="beat-info"><span id="beat-progress">0 / ${mg.beats}</span><span id="beat-feedback" class="beat-feedback"></span></div>
        <button id="beat-btn" class="beat-btn">
          <span class="beat-pulse" id="beat-pulse"></span>
          <span class="beat-btn-label" id="beat-btn-label">KOPP!</span>
        </button>
        <div class="beat-hint">Koppints a ritmusra!</div>
      </div>`;
    const btn = $('beat-btn');
    const pulse = $('beat-pulse');
    const label = $('beat-btn-label');
    const progress = $('beat-progress');
    const feedback = $('beat-feedback');
    const localStartPerf = performance.now() + Math.max(0, mg.startsAt - serverNow());
    const hits = new Array(mg.beats).fill(false);
    let hitCount = 0;
    let fbTimer = null;
    let ended = false;

    btn.addEventListener('pointerdown', (e) => {
      if (e && e.preventDefault) e.preventDefault();
      if (ended) return;
      const perf = performance.now();
      const elapsed = perf - localStartPerf;
      if (elapsed < -mg.maxError || elapsed > mg.duration) return;
      const beat = Math.max(0, Math.min(mg.beats - 1, Math.round(elapsed / mg.interval)));
      const err = Math.abs(elapsed - beat * mg.interval);
      if (hits[beat]) return;
      if (err > mg.maxError) {
        pulse.classList.remove('miss');
        void pulse.offsetWidth;
        pulse.classList.add('miss');
        return;
      }
      hits[beat] = true;
      hitCount += 1;
      progress.textContent = `${hitCount} / ${mg.beats}`;
      socket.emit('mg:event', { kind: 'beat', beat, errorMs: Math.round(err) });
      feedback.textContent = `${Math.round(err)} ms`;
      feedback.className = `beat-feedback ${err <= 60 ? 'great' : err <= 140 ? 'ok' : 'off'}`;
      if (fbTimer) clearTimeout(fbTimer);
      fbTimer = setTimeout(() => {
        feedback.textContent = '';
      }, 650);
      if (hitCount >= mg.beats) {
        ended = true;
        label.textContent = 'KÉSZ!';
      }
    });

    tickFn = () => {
      const perf = performance.now();
      const elapsed = perf - localStartPerf;
      if (elapsed < 0) {
        label.textContent = String(Math.max(1, Math.ceil(-elapsed / 1000)));
        pulse.style.transform = 'scale(0.8)';
        pulse.style.opacity = '0.5';
        return;
      }
      if (elapsed > mg.duration) {
        if (!ended) {
          ended = true;
          label.textContent = 'VÉGE';
        }
        return;
      }
      if (ended) return;
      const phase = (elapsed % mg.interval) / mg.interval;
      const s = 1 + 0.55 * Math.pow(1 - phase, 3);
      pulse.style.transform = `scale(${s.toFixed(3)})`;
      pulse.style.opacity = '1';
      if (label.textContent !== 'KOPP!') label.textContent = 'KOPP!';
    };
  }

  function buildMolePhone(mg, me) {
    const holes = Array.from(
      { length: 9 },
      (_, i) => `<button class="hole" data-hole="${i}" aria-label="Vakond ${i + 1}"><span class="mole"></span></button>`
    ).join('');
    $('game-main').innerHTML = `
      <div class="mole-phone" id="mole-phone">
        <div class="mole-info"><span><b id="mole-count">0</b> találat</span><span id="mole-hint" class="mole-hint">Készülj…</span></div>
        <div class="mole-grid" id="mole-grid">${holes}</div>
      </div>`;
    const grid = $('mole-grid');
    const countEl = $('mole-count');
    const hint = $('mole-hint');
    const holeEls = Array.from(grid.querySelectorAll('.hole'));
    const localStartPerf = performance.now() + Math.max(0, mg.startsAt - serverNow());
    const endPerf = localStartPerf + mg.duration;
    let hits = 0;
    let activeHole = -1;
    let activeUntil = 0;
    let nextSpawn = localStartPerf + 250;
    let finalSent = false;
    let lastHole = -1;

    const clearActive = () => {
      if (activeHole >= 0) holeEls[activeHole].classList.remove('active');
      activeHole = -1;
    };
    grid.addEventListener('pointerdown', (e) => {
      const holeBtn = e.target && e.target.closest ? e.target.closest('.hole') : null;
      if (!holeBtn) return;
      if (e.preventDefault) e.preventDefault();
      const perf = performance.now();
      if (perf < localStartPerf || perf > endPerf) return;
      const idx = Number(holeBtn.dataset.hole);
      if (idx !== activeHole || perf > activeUntil) return;
      hits += 1;
      countEl.textContent = String(hits);
      clearActive();
      nextSpawn = perf + 240 + Math.random() * 260;
      socket.emit('mg:event', { kind: 'moleProgress', hits });
    });

    tickFn = () => {
      const perf = performance.now();
      if (perf < localStartPerf) {
        hint.textContent = `Készülj… ${((localStartPerf - perf) / 1000).toFixed(1)}`;
        return;
      }
      if (perf >= endPerf) {
        clearActive();
        if (!finalSent) {
          finalSent = true;
          socket.emit('mg:event', { kind: 'moleFinal', hits });
          hint.textContent = 'Vége! Várd az eredményt…';
        }
        return;
      }
      hint.textContent = 'Üss rá, amikor kibújik!';
      if (activeHole >= 0 && perf > activeUntil) {
        clearActive();
        nextSpawn = perf + 260 + Math.random() * 260;
      }
      if (activeHole < 0 && perf >= nextSpawn) {
        let idx = Math.floor(Math.random() * 9);
        if (idx === lastHole) idx = (idx + 1 + Math.floor(Math.random() * 8)) % 9;
        lastHole = idx;
        activeHole = idx;
        activeUntil = perf + 800 + Math.random() * 180;
        holeEls[idx].classList.add('active');
      }
    };
  }

  function buildGesturePhone(mg, me) {
    $('game-main').innerHTML = `
      <div class="gesture-phone" id="gesture-phone">
        <div class="gesture-top">
          <span id="gesture-progress">0 / ${mg.commands}</span>
          <span id="gesture-penalty" class="gesture-penalty"></span>
        </div>
        <div class="gesture-cmd dim" id="gesture-cmd">
          <span class="gesture-arrow" id="gesture-arrow">↑</span>
          <span class="gesture-word" id="gesture-word">FEL</span>
        </div>
        <div class="gesture-pad" id="gesture-pad"><span class="gesture-pad-label">Húzd az ujjad a nyíl irányába</span></div>
        <div class="gesture-hint" id="gesture-hint">Készülj…</div>
      </div>`;
    const cmds = ['up', 'down', 'left', 'right', 'tap'];
    const arrows = { up: '↑', down: '↓', left: '←', right: '→', tap: '●' };
    const words = { up: 'FEL', down: 'LE', left: 'BAL', right: 'JOBB', tap: 'KOPP' };
    const seq = [];
    for (let i = 0; i < mg.commands; i++) {
      let c = cmds[Math.floor(Math.random() * cmds.length)];
      if (i > 0 && c === seq[i - 1]) c = cmds[(cmds.indexOf(c) + 1) % cmds.length];
      seq.push(c);
    }
    const cmdEl = $('gesture-cmd');
    const arrowEl = $('gesture-arrow');
    const wordEl = $('gesture-word');
    const pad = $('gesture-pad');
    const progress = $('gesture-progress');
    const penaltyEl = $('gesture-penalty');
    const hint = $('gesture-hint');
    const localStartPerf = performance.now() + Math.max(0, mg.startsAt - serverNow());
    let idx = 0;
    let penalties = 0;
    let started = false;
    let done = false;
    let pointerId = null;
    let sx = 0;
    let sy = 0;

    const renderCmd = () => {
      const c = seq[idx];
      arrowEl.textContent = arrows[c];
      wordEl.textContent = words[c];
      progress.textContent = `${idx} / ${mg.commands}`;
    };
    const flash = (cls) => {
      cmdEl.classList.remove('good', 'bad');
      void cmdEl.offsetWidth;
      cmdEl.classList.add(cls);
    };
    const finish = () => {
      done = true;
      const total = Math.max(0, Math.round(performance.now() - localStartPerf + penalties));
      socket.emit('mg:event', { kind: 'gestureFinal', timeMs: total });
      arrowEl.textContent = '✓';
      wordEl.textContent = 'KÉSZ';
      progress.textContent = `${mg.commands} / ${mg.commands}`;
      hint.textContent = `${(total / 1000).toFixed(1)} mp, várd az eredményt…`;
    };

    pad.addEventListener('pointerdown', (e) => {
      if (done) return;
      if (performance.now() < localStartPerf) return;
      if (e.preventDefault) e.preventDefault();
      pointerId = e.pointerId;
      sx = e.clientX;
      sy = e.clientY;
      try {
        pad.setPointerCapture(e.pointerId);
      } catch (_) {
        // ignore
      }
    });
    const endSwipe = (e) => {
      if (done || pointerId === null || e.pointerId !== pointerId) return;
      pointerId = null;
      if (performance.now() < localStartPerf) return;
      const dx = e.clientX - sx;
      const dy = e.clientY - sy;
      const dist = Math.hypot(dx, dy);
      let cmd;
      if (dist < 26) cmd = 'tap';
      else if (Math.abs(dx) > Math.abs(dy)) cmd = dx > 0 ? 'right' : 'left';
      else cmd = dy > 0 ? 'down' : 'up';
      if (cmd === seq[idx]) {
        idx += 1;
        flash('good');
        if (idx >= mg.commands) finish();
        else {
          renderCmd();
          if (navigator.vibrate) {
            try {
              navigator.vibrate(15);
            } catch (_) {
              // ignore
            }
          }
        }
      } else {
        penalties += mg.wrongPenalty;
        penaltyEl.textContent = `Büntetés: +${penalties} ms`;
        flash('bad');
      }
    };
    pad.addEventListener('pointerup', endSwipe);
    pad.addEventListener('pointercancel', () => {
      pointerId = null;
    });

    renderCmd();
    tickFn = () => {
      const perf = performance.now();
      if (perf < localStartPerf) {
        hint.textContent = `Készülj… ${((localStartPerf - perf) / 1000).toFixed(1)}`;
        return;
      }
      if (!started) {
        started = true;
        cmdEl.classList.remove('dim');
        hint.textContent = 'Hajrá!';
      }
    };
  }

  function buildCatchPhone(mg, me) {
    $('game-main').innerHTML = `
      <div class="play-wrap tilt-wrap" id="catch-wrap">
        <div class="play-title">${esc(mg.name)}</div>
        <div class="tilt-info"><span>Csillagok: <b id="catch-caught">0</b></span><span id="catch-flash" class="catch-flash"></span></div>
        <div class="tilt-meter"><div class="tilt-meter-center"></div><div class="tilt-dot" id="catch-dot"></div></div>
        <div class="tilt-pad" id="catch-pad"><div class="tilt-knob" id="catch-knob"></div></div>
        <div class="tilt-hint" id="catch-hint">Döntsd a telefont, vagy használd az ujjad.</div>
        <button type="button" class="btn btn-ghost gyro-enable hidden" id="catch-gyro-btn">Giroszkóp engedélyezése</button>
      </div>`;
    const pad = $('catch-pad');
    const knob = $('catch-knob');
    const dot = $('catch-dot');
    const hint = $('catch-hint');
    const caughtEl = $('catch-caught');
    const flashEl = $('catch-flash');
    const gyroBtn = $('catch-gyro-btn');
    const updateGyroBtn = () => {
      if (!gyroBtn) return;
      const needs = orientationNeedsPermission();
      gyroBtn.classList.toggle('hidden', !needs);
      gyroBtn.disabled = orientationPerm === 'asking';
    };
    if (gyroBtn) {
      gyroBtn.addEventListener('click', () => {
        requestOrientationPermission().then(updateGyroBtn);
      });
    }
    updateGyroBtn();
    if (orientationNeedsPermission()) requestOrientationPermission().then(updateGyroBtn);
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
    window.addEventListener('deviceorientationabsolute', onOrient);
    addCleanup(() => {
      window.removeEventListener('deviceorientation', onOrient);
      window.removeEventListener('deviceorientationabsolute', onOrient);
    });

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
      if (orientationNeedsPermission()) {
        requestOrientationPermission().then(updateGyroBtn);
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
          caughtEl.textContent = String(lane.caught);
          if (lane.flash) {
            flashEl.textContent = lane.flash === 'bad' ? 'Bomba! -1' : 'Szép!';
            flashEl.className = `catch-flash ${lane.flash}`;
          } else {
            flashEl.textContent = '';
            flashEl.className = 'catch-flash';
          }
        }
      }
      if (now < mg.startsAt) hint.textContent = 'Tartsd egyenesen a telefont…';
      else if (now <= mg.startsAt + mg.duration) {
        if (!window.isSecureContext) {
          hint.textContent = 'HTTPS nélkül nincs giroszkóp, olvasd be a tanúsítvány QR-t.';
        } else if (gyroSeen) {
          hint.textContent = 'Döntsd a telefont!';
        } else if (orientationPerm === 'denied') {
          hint.textContent = 'Giroszkóp nélkül használd az ujjad.';
        } else if (orientationNeedsPermission()) {
          hint.textContent = 'Engedélyezd a giroszkópot, vagy használd az ujjad.';
        } else if (now > mg.startsAt + 1200) {
          hint.textContent = 'Nincs giroszkópjel, használd az ujjad.';
        }
        if (now - lastSent >= 50) {
          lastSent = now;
          socket.emit('mg:tilt', { value: tilt });
        }
      }
    };
  }

  /* ---------- arena minigames ---------- */

  function createJoystick(pad, knob) {
    let vec = { x: 0, y: 0 };
    let activeId = null;
    let lastNonZero = { x: 0, y: 0 };
    const update = (e) => {
      const rect = pad.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxR = Math.max(24, rect.width / 2 - 18);
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      const nx = dx / maxR;
      const ny = dy / maxR;
      const mag = Math.hypot(nx, ny);
      vec = mag > 1
        ? { x: +(nx / mag).toFixed(3), y: +(ny / mag).toFixed(3) }
        : { x: +nx.toFixed(3), y: +ny.toFixed(3) };
      if (vec.x !== 0 || vec.y !== 0) lastNonZero = { ...vec };
      knob.style.left = `${50 + nx * 50}%`;
      knob.style.top = `${50 + ny * 50}%`;
    };
    const down = (e) => {
      if (e.preventDefault) e.preventDefault();
      activeId = e.pointerId;
      try {
        pad.setPointerCapture(e.pointerId);
      } catch (_) {
        // ignore
      }
      update(e);
    };
    const move = (e) => {
      if (activeId !== e.pointerId) return;
      if (e.preventDefault) e.preventDefault();
      update(e);
    };
    const up = (e) => {
      if (activeId !== e.pointerId) return;
      activeId = null;
      vec = { x: 0, y: 0 };
      knob.style.left = '50%';
      knob.style.top = '50%';
    };
    pad.addEventListener('pointerdown', down);
    pad.addEventListener('pointermove', move);
    pad.addEventListener('pointerup', up);
    pad.addEventListener('pointercancel', up);
    return { get: () => vec, last: () => lastNonZero };
  }

  function makeMoveSender(mg, joy) {
    let lastSent = 0;
    return (now) => {
      if (now < mg.startsAt) return;
      if (now - lastSent < 50) return;
      lastSent = now;
      const v = joy.get();
      socket.emit('mg:event', { kind: 'move', x: v.x, y: v.y });
    };
  }

  function buildArenaPhone(mg, me, type) {
    const isBrawl = type === 'brawl';
    $('game-main').innerHTML = `
      <div class="arena-phone">
        <div class="arena-title">${esc(mg.name)}</div>
        <div class="arena-status" id="arena-status">Készülj…</div>
        <div class="joy-wrap"><div class="joy-pad" id="joy-pad"><div class="joy-knob" id="joy-knob"></div></div></div>
        ${isBrawl ? `
        <div class="charge-wrap">
          <div class="charge-bar"><div class="charge-fill" id="charge-fill"></div></div>
          <button id="charge-btn" class="btn btn-red charge-btn">TÖLTÉS</button>
        </div>` : ''}
      </div>`;
    const status = $('arena-status');
    const joy = createJoystick($('joy-pad'), $('joy-knob'));
    const sendMove = makeMoveSender(mg, joy);
    let eliminated = false;
    let chargeStart = 0;
    let charging = false;
    let cooldownUntil = 0;
    let chargeBtn = null;
    let chargeFill = null;
    if (isBrawl) {
      chargeBtn = $('charge-btn');
      chargeFill = $('charge-fill');
      const release = (e) => {
        if (e && e.preventDefault) e.preventDefault();
        if (!charging) return;
        charging = false;
        const held = performance.now() - chargeStart;
        const power = Math.max(0, Math.min(1, held / 1100));
        const v = joy.get();
        const dir = Math.hypot(v.x, v.y) >= 0.05 ? v : joy.last();
        socket.emit('mg:event', { kind: 'dash', power: Number(power.toFixed(2)), x: dir.x, y: dir.y });
        cooldownUntil = performance.now() + 1100;
        chargeBtn.classList.remove('charging');
      };
      chargeBtn.addEventListener('pointerdown', (e) => {
        if (eliminated) return;
        if (e && e.preventDefault) e.preventDefault();
        if (performance.now() < cooldownUntil || charging) return;
        charging = true;
        chargeStart = performance.now();
        chargeBtn.classList.add('charging');
      });
      chargeBtn.addEventListener('pointerup', release);
      chargeBtn.addEventListener('pointercancel', release);
    }
    tickFn = (now) => {
      sendMove(now);
      if (tiltSnapPhone && tiltSnapPhone.lanes) {
        const lane = tiltSnapPhone.lanes[me.id];
        if (lane) {
          if (!lane.alive && !eliminated) {
            eliminated = true;
            status.textContent = 'Kiestél.';
            if (chargeBtn) chargeBtn.disabled = true;
          } else if (lane.alive && now >= mg.startsAt) {
            status.textContent = lane.boost ? 'LÖKÉS!' : 'Maradj a ringben!';
          }
        }
      }
      if (now < mg.startsAt) status.textContent = 'Készülj…';
      if (isBrawl && chargeFill && chargeBtn) {
        if (charging) {
          chargeFill.style.width = `${Math.min(100, ((performance.now() - chargeStart) / 1100) * 100)}%`;
        } else {
          const cd = Math.max(0, cooldownUntil - performance.now());
          chargeFill.style.width = cd > 0 ? `${100 - (cd / 1100) * 100}%` : '0%';
          chargeBtn.disabled = eliminated || cd > 0;
        }
      }
    };
  }

  function buildTipsyPhone(mg, me) {
    $('game-main').innerHTML = `
      <div class="arena-phone">
        <div class="arena-title">${esc(mg.name)}</div>
        <div class="arena-status" id="arena-status">Készülj…</div>
        <div class="joy-wrap"><div class="joy-pad" id="joy-pad"><div class="joy-knob" id="joy-knob"></div></div></div>
      </div>`;
    const status = $('arena-status');
    const joy = createJoystick($('joy-pad'), $('joy-knob'));
    const sendMove = makeMoveSender(mg, joy);
    const total = (mg.grid || 5) * (mg.grid || 5);
    const laps = mg.laps || 4;
    let done = false;
    tickFn = (now) => {
      if (done) return;
      sendMove(now);
      if (now < mg.startsAt) {
        status.textContent = 'Készülj…';
        return;
      }
      if (tiltSnapPhone && tiltSnapPhone.lanes) {
        const lane = tiltSnapPhone.lanes[me.id];
        if (lane) {
          if (lane.done) {
            done = true;
            status.textContent = `KÉSZ! ${laps} kör · ${(lane.doneMs / 1000).toFixed(1)} mp`;
            return;
          }
          status.textContent = `${(lane.lap || 0) + 1}/${laps}. kör · ${lane.count} / ${total} felfedve`;
        }
      }
    };
  }

  function buildBagPhone(mg, me) {
    $('game-main').innerHTML = `
      <div class="arena-phone bag-phone">
        <div class="arena-title">${esc(mg.name)}</div>
        <div class="bag-stats"><span>Érméd: <b id="bag-coins">10</b></span><span id="bag-state" class="bag-state">Készülj…</span></div>
        <div class="joy-wrap"><div class="joy-pad" id="joy-pad"><div class="joy-knob" id="joy-knob"></div></div></div>
        <button id="bag-action" class="btn btn-red bag-action">MEGRAGAD!</button>
      </div>`;
    const joy = createJoystick($('joy-pad'), $('joy-knob'));
    const sendMove = makeMoveSender(mg, joy);
    const coinsEl = $('bag-coins');
    const stateEl = $('bag-state');
    const actionBtn = $('bag-action');
    const escapeNeed = (mg.constants && mg.constants.escapeNeed) || 3;
    let grabbedBy = null;
    let nearTarget = false;
    let done = false;
    const refreshAction = () => {
      if (done) return;
      if (grabbedBy) {
        actionBtn.textContent = 'SZABADULJ!';
        actionBtn.classList.add('escape-mode');
        actionBtn.classList.add('ready');
      } else {
        actionBtn.textContent = nearTarget ? 'MEGRAGAD!' : 'KÖZELÍTS!';
        actionBtn.classList.toggle('ready', nearTarget);
        actionBtn.classList.remove('escape-mode');
      }
    };
    actionBtn.addEventListener('pointerdown', (e) => {
      if (e && e.preventDefault) e.preventDefault();
      if (done || serverNow() < mg.startsAt) return;
      if (grabbedBy) socket.emit('mg:event', { kind: 'escape' });
      else socket.emit('mg:event', { kind: 'grab' });
    });
    tickFn = (now) => {
      sendMove(now);
      if (now < mg.startsAt) {
        stateEl.textContent = 'Készülj…';
        return;
      }
      if (now > mg.startsAt + mg.duration) {
        stateEl.textContent = 'Vége!';
        return;
      }
      if (!tiltSnapPhone || !tiltSnapPhone.lanes) return;
      const myLane = tiltSnapPhone.lanes[me.id];
      if (!myLane) return;
      coinsEl.textContent = String(myLane.coins);
      const prevGrabbed = grabbedBy;
      grabbedBy = myLane.grabbedBy || null;
      let near = false;
      for (const id of Object.keys(tiltSnapPhone.lanes)) {
        if (id === me.id) continue;
        const o = tiltSnapPhone.lanes[id];
        if (o.grabbedBy || o.grabId) continue;
        const d = Math.hypot(o.x - myLane.x, o.y - myLane.y);
        if (d < ((mg.constants && mg.constants.grabRange) || 0.26)) {
          near = true;
          break;
        }
      }
      nearTarget = near;
      if (grabbedBy) {
        stateEl.textContent = `Fogva vagy! Szabadulj (${myLane.escape || 0}/${escapeNeed})`;
      } else {
        stateEl.textContent = near ? 'Valaki a közelben!' : 'Keresd a többieket…';
      }
      if (prevGrabbed !== grabbedBy || actionBtn.classList.contains('ready') !== (near || !!grabbedBy)) {
        refreshAction();
      }
    };
    refreshAction();
  }

  function buildTugPhone(mg, me) {
    const team = mg.teams ? mg.teams[me.id] : 0;
    const teamName = (mg.teamNames && mg.teamNames[team]) || (team === 0 ? 'Piros csapat' : 'Kék csapat');
    const teamColor = (mg.teamColors && mg.teamColors[team]) || (team === 0 ? '#b06a63' : '#4f78a8');
    const teamNames = mg.teamNames || ['Piros csapat', 'Kék csapat'];
    const teamColors = mg.teamColors || ['#b06a63', '#4f78a8'];
    $('game-main').innerHTML = `
      <div class="tug-phone ${team === 0 ? 'team-left' : 'team-right'}" style="--tc:${teamColor}">
        <div class="tug-phone-team">${esc(teamName)}</div>
        <div class="tug-phone-sides"><span style="color:${teamColors[0]}">${esc(teamNames[0])}</span><span style="color:${teamColors[1]}">${esc(teamNames[1])}</span></div>
        <div class="tug-phone-meter"><div class="tug-phone-center"></div><div id="tug-phone-knot" class="tug-phone-knot"></div></div>
        <div class="tug-phone-status" id="tug-phone-status">Készülj…</div>
        <button id="tug-btn" class="btn tug-btn">HÚZD!</button>
        <div class="tug-phone-count"><b id="tug-count">0</b> húzás</div>
      </div>`;
    const btn = $('tug-btn');
    const countEl = $('tug-count');
    const knot = $('tug-phone-knot');
    const status = $('tug-phone-status');
    let pulls = 0;
    let ended = false;
    btn.addEventListener('pointerdown', (e) => {
      if (e && e.preventDefault) e.preventDefault();
      if (ended) return;
      const t = serverNow();
      if (t < mg.startsAt || t > mg.startsAt + mg.duration) return;
      pulls += 1;
      countEl.textContent = String(pulls);
      socket.emit('mg:event', { kind: 'tugPull' });
    });
    tickFn = (now) => {
      const d = lastTug;
      const pos = Math.max(-1, Math.min(1, d ? d.pos : 0));
      if (d && knot) knot.style.left = `${(50 - pos * 36).toFixed(2)}%`;
      if (now < mg.startsAt) {
        status.textContent = `Készülj… ${((mg.startsAt - now) / 1000).toFixed(1)}`;
      } else if (now > mg.startsAt + mg.duration) {
        status.textContent = 'Vége!';
        if (!ended) {
          ended = true;
          btn.disabled = true;
        }
      } else {
        const roundTxt = d && d.round ? `${d.round}/${d.rounds}. kör · ` : '';
        status.textContent =
          roundTxt +
          (d
            ? pos > 0.05
              ? `A ${teamNames[0]} húz!`
              : pos < -0.05
                ? `A ${teamNames[1]} húz!`
                : 'Félúton a kötél!'
            : 'Húzd! Húzd!');
      }
    };
  }

  function buildRocketPhone(mg, me) {
    const team = mg.teams ? mg.teams[me.id] : 0;
    const teamName = (mg.teamNames && mg.teamNames[team]) || (team === 0 ? 'Piros csapat' : 'Kék csapat');
    const teamColor = (mg.teamColors && mg.teamColors[team]) || (team === 0 ? '#b06a63' : '#4f78a8');
    const target = mg.target || 540;
    $('game-main').innerHTML = `
      <div class="race-phone rocket-phone" style="--tc:${teamColor}">
        <div class="race-phone-team">${esc(teamName)}</div>
        <div class="race-phone-bar"><div class="race-phone-fill" id="rocket-phone-fill"></div></div>
        <div class="race-phone-val" id="rocket-phone-val">0 / ${target}</div>
        <button id="rocket-btn" class="btn race-tap-btn" disabled>HAJTS!</button>
        <div class="race-phone-count" id="rocket-phone-count">0 nyomás</div>
      </div>`;
    const btn = $('rocket-btn');
    const fill = $('rocket-phone-fill');
    const valEl = $('rocket-phone-val');
    const countEl = $('rocket-phone-count');
    let presses = 0;
    let ended = false;
    btn.addEventListener('pointerdown', (e) => {
      if (e && e.preventDefault) e.preventDefault();
      if (ended) return;
      const t = serverNow();
      if (t < mg.startsAt || t > mg.startsAt + mg.duration) return;
      presses += 1;
      countEl.textContent = `${presses} nyomás`;
      socket.emit('mg:event', { kind: 'rocketTap' });
    });
    tickFn = (now) => {
      const d = lastRace && lastRace.game === 'rocket' ? lastRace : null;
      const val = d ? d.progress[team] || 0 : 0;
      const tgt = (d && d.target) || target;
      fill.style.width = `${Math.max(0, Math.min(100, (val / tgt) * 100))}%`;
      valEl.textContent = `${Math.round(val)} / ${tgt}`;
      if (now < mg.startsAt) {
        btn.disabled = true;
      } else if (now > mg.startsAt + mg.duration || val >= tgt - 0.01) {
        btn.disabled = true;
        if (!ended) ended = true;
      } else {
        btn.disabled = false;
      }
    };
  }

  function buildRelayPhone(mg, me) {
    const team = mg.teams ? mg.teams[me.id] : 0;
    const teamName = (mg.teamNames && mg.teamNames[team]) || (team === 0 ? 'Piros csapat' : 'Kék csapat');
    const teamColor = (mg.teamColors && mg.teamColors[team]) || (team === 0 ? '#b06a63' : '#4f78a8');
    const target = mg.target || 540;
    $('game-main').innerHTML = `
      <div class="race-phone relay-phone" style="--tc:${teamColor}">
        <div class="race-phone-team">${esc(teamName)}</div>
        <div class="relay-phone-status" id="relay-phone-status">Készülj…</div>
        <div class="race-phone-bar"><div class="race-phone-fill" id="relay-phone-fill"></div></div>
        <div class="race-phone-val" id="relay-phone-val">0 / ${target}</div>
        <button id="relay-btn" class="btn race-tap-btn" disabled>FUTOK!</button>
      </div>`;
    const btn = $('relay-btn');
    const fill = $('relay-phone-fill');
    const valEl = $('relay-phone-val');
    const statusEl = $('relay-phone-status');
    let ended = false;
    btn.addEventListener('pointerdown', (e) => {
      if (e && e.preventDefault) e.preventDefault();
      if (btn.disabled || ended) return;
      socket.emit('mg:event', { kind: 'relayTap' });
    });
    tickFn = (now) => {
      const d = lastRace && lastRace.game === 'relay' ? lastRace : null;
      const prog = d ? d.progress[team] || 0 : 0;
      const tgt = (d && d.target) || target;
      fill.style.width = `${Math.max(0, Math.min(100, (prog / tgt) * 100))}%`;
      valEl.textContent = `${prog} / ${tgt}`;
      const activeId = d && d.active ? d.active[team] : null;
      const activeP = activeId && state ? state.players.find((p) => p.id === activeId) : null;
      if (now < mg.startsAt) {
        statusEl.textContent = 'Készülj…';
        btn.disabled = true;
      } else if (prog >= tgt) {
        statusEl.textContent = 'Célba értetek!';
        btn.disabled = true;
      } else if (now > mg.startsAt + mg.duration || ended) {
        statusEl.textContent = 'Vége';
        btn.disabled = true;
        ended = ended || now > mg.startsAt + mg.duration;
      } else if (activeId === me.id) {
        btn.disabled = false;
        statusEl.textContent = 'Te futsz, nyomd!';
      } else {
        btn.disabled = true;
        statusEl.textContent = activeP ? `${activeP.name} fut…` : 'Várd a váltást…';
      }
    };
  }

  function buildHeistPhone(mg, me) {
    const solo = me.id === mg.soloId;
    const color = solo ? mg.soloColor || '#c99a5b' : mg.hunterColor || '#4f78a8';
    const target = mg.target || 560;
    $('game-main').innerHTML = `
      <div class="heist-phone ${solo ? 'solo' : 'hunter'}" style="--tc:${color}">
        <div class="heist-phone-role">${solo ? 'Tolvaj vagy' : 'Őr vagy'}</div>
        <div class="heist-phone-bars">
          <div class="heist-phone-bar-row">
            <span>Zsákmány</span>
            <div class="heist-phone-bar"><div id="heist-phone-solo"></div></div>
            <b id="heist-phone-solo-val">0</b>
          </div>
          <div class="heist-phone-bar-row">
            <span>Riasztás</span>
            <div class="heist-phone-bar alert"><div id="heist-phone-gang"></div></div>
            <b id="heist-phone-gang-val">0</b>
          </div>
        </div>
        <button id="heist-btn" class="btn race-tap-btn" disabled>${solo ? 'LOPAKODJ!' : 'RIASZTÁS!'}</button>
        <div class="race-phone-count" id="heist-phone-count">0 nyomás</div>
      </div>`;
    const btn = $('heist-btn');
    const soloFill = $('heist-phone-solo');
    const gangFill = $('heist-phone-gang');
    const soloVal = $('heist-phone-solo-val');
    const gangVal = $('heist-phone-gang-val');
    const countEl = $('heist-phone-count');
    let actions = 0;
    btn.addEventListener('pointerdown', (e) => {
      if (e && e.preventDefault) e.preventDefault();
      if (btn.disabled) return;
      const t = serverNow();
      if (t < mg.startsAt || t > mg.startsAt + mg.duration) return;
      actions += 1;
      countEl.textContent = `${actions} akció`;
      socket.emit('mg:event', { kind: 'heistTap' });
    });
    tickFn = (now) => {
      const d = lastHeist;
      const tgt = (d && d.target) || target;
      const s = d ? d.soloProgress : 0;
      const g = d ? d.gangProgress : 0;
      soloFill.style.width = `${Math.max(0, Math.min(100, (s / tgt) * 100))}%`;
      gangFill.style.width = `${Math.max(0, Math.min(100, (g / tgt) * 100))}%`;
      soloVal.textContent = String(Math.floor(s));
      gangVal.textContent = String(Math.floor(g));
      btn.disabled = now < mg.startsAt || now > mg.startsAt + mg.duration || s >= tgt || g >= tgt;
    };
  }

  function buildTowerPhone(mg, me) {
    $('game-main').innerHTML = `
      <div class="tower-phone" id="tower-phone">
        <div class="tower-phone-top"><span class="tower-turn" id="tower-turn">Készülj…</span><span class="tower-time" id="tower-time"></span></div>
        <canvas class="tower-phone-canvas" id="tower-phone-canvas"></canvas>
        <button id="tower-drop" class="btn btn-red tower-drop" type="button">LERAK!</button>
        <div class="tower-status" id="tower-status">Várd a köröd…</div>
      </div>`;
    const turnEl = $('tower-turn');
    const timeEl = $('tower-time');
    const statusEl = $('tower-status');
    const canvas = $('tower-phone-canvas');
    const ctx = canvas.getContext('2d');
    const dropBtn = $('tower-drop');
    if (towerBufPhone) towerBufPhone.reset();
    towerSnapPhone = null;
    let localTurnId = 0;
    let localX = null;
    let localDir = 1;
    let localDropped = false;
    let lastSendAt = 0;
    let lastPerf = 0;
    let flashUntil = 0;
    let flashOn = false;
    const solidSeen = new Set();
    const flashIds = new Set();
    const SIDE_SPEED = 3.0;

    const liveNow = () => {
      const t = serverNow();
      return t >= mg.startsAt && t <= mg.startsAt + mg.duration;
    };
    const canControl = () => {
      const s = towerSnapPhone;
      return !!(s && s.phase === 'aim' && s.active && s.active.playerId === meId && !localDropped && liveNow());
    };
    const placeLocal = (e) => {
      if (e && e.preventDefault) e.preventDefault();
      if (!canControl()) return;
      localDropped = true;
      socket.emit('mg:event', { kind: 'towerDrop', x: Math.round(localX * 1000) / 1000 });
    };
    dropBtn.addEventListener('pointerdown', placeLocal);

    const roundRectPath = (g, x, y, w, h, r) => {
      const rad = Math.min(r, w / 2, h / 2);
      g.beginPath();
      g.moveTo(x + rad, y);
      g.arcTo(x + w, y, x + w, y + h, rad);
      g.arcTo(x + w, y + h, x, y + h, rad);
      g.arcTo(x, y + h, x, y, rad);
      g.arcTo(x, y, x + w, y, rad);
      g.closePath();
    };

    const drawPillPhone = (g, text, x, y, opts) => {
      opts = opts || {};
      const font = opts.font || '800 13px system-ui, sans-serif';
      g.save();
      g.font = font;
      const padX = opts.padX == null ? 10 : opts.padX;
      const h = opts.h || 25;
      const w = g.measureText(text).width + padX * 2;
      const bx = opts.align === 'center' ? x - w / 2 : opts.align === 'right' ? x - w : x;
      g.fillStyle = opts.bg || 'rgba(5,8,22,0.72)';
      roundRectPath(g, bx, y - h / 2, w, h, h / 2);
      g.fill();
      if (opts.border) {
        g.strokeStyle = opts.border;
        g.lineWidth = 1.5;
        g.stroke();
      }
      g.fillStyle = opts.fg || '#f4f6ff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, bx + w / 2, y + 1);
      g.restore();
    };

    const drawPiece = (g, body, scale, cx, groundY, opts) => {
      opts = opts || {};
      const solid = !!body.solid;
      const px = cx + body.x * scale;
      const py = groundY - body.y * scale;
      const size = Math.max(4, scale - Math.max(1.6, scale * 0.045));
      const rad = Math.max(1.8, size * 0.12);
      g.save();
      g.translate(px, py);
      g.rotate(-(body.angle || 0));
      if (opts.glow || opts.flash) {
        let maxR = 0;
        for (const [bx, by] of body.boxes || []) maxR = Math.max(maxR, Math.hypot(bx, by) * scale + scale * 0.55);
        g.save();
        g.globalAlpha = opts.flash ? 0.55 + 0.35 * Math.sin(performance.now() / 70) : 0.35 + 0.2 * Math.sin(performance.now() / 220);
        g.strokeStyle = opts.flash ? '#fff7d6' : (body.color || '#fff');
        g.lineWidth = opts.flash ? 4 : 2.5;
        g.shadowColor = opts.flash ? '#fff7d6' : (body.color || '#fff');
        g.shadowBlur = 12;
        g.beginPath();
        g.arc(0, 0, maxR, 0, Math.PI * 2);
        g.stroke();
        g.restore();
      }
      for (const [bx, by] of body.boxes || []) {
        const sx = bx * scale - size / 2;
        const sy = -by * scale - size / 2;
        g.save();
        if (solid) {
          g.shadowColor = 'rgba(226,232,240,0.5)';
          g.shadowBlur = 4;
        }
        g.fillStyle = body.color;
        roundRectPath(g, sx, sy, size, size, rad);
        g.fill();
        g.shadowBlur = 0;
        g.lineWidth = solid ? Math.max(2, size * 0.08) : Math.max(1.1, scale * 0.045);
        g.strokeStyle = solid ? 'rgba(241,245,249,0.92)' : 'rgba(8,12,28,0.55)';
        g.stroke();
        g.fillStyle = solid ? 'rgba(255,255,255,0.34)' : 'rgba(255,255,255,0.24)';
        roundRectPath(g, sx + size * 0.1, sy + size * 0.08, size * 0.8, size * 0.22, rad * 0.6);
        g.fill();
        g.restore();
      }
      if (solid) {
        const lr = Math.max(4, Math.min(8.5, scale * 0.2));
        g.save();
        g.fillStyle = 'rgba(8,13,32,0.78)';
        g.beginPath();
        g.arc(0, 0, lr, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#e2e8f0';
        g.lineWidth = 1.2;
        g.stroke();
        g.strokeStyle = '#f8fafc';
        g.lineWidth = Math.max(1.2, lr * 0.22);
        g.beginPath();
        g.arc(0, -lr * 0.16, lr * 0.34, Math.PI, 0);
        g.stroke();
        g.fillStyle = '#f8fafc';
        roundRectPath(g, -lr * 0.46, -lr * 0.08, lr * 0.92, lr * 0.68, lr * 0.16);
        g.fill();
        g.restore();
      }
      g.restore();
    };

    const draw = (s, activeBody) => {
      const cssW = canvas.clientWidth || 360;
      const cssH = canvas.clientHeight || 360;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);
      const tower = (s && s.tower) || [];
      let maxTop = 6.2;
      for (const b of tower) {
        let r = 0.5;
        for (const [bx, by] of b.boxes || []) r = Math.max(r, Math.hypot(bx, by) + 0.65);
        maxTop = Math.max(maxTop, b.y + r);
      }
      if (activeBody) {
        let r = 0.5;
        for (const [bx, by] of activeBody.boxes || []) r = Math.max(r, Math.hypot(bx, by) + 0.65);
        maxTop = Math.max(maxTop, activeBody.y + r);
      }
      const half = (s && s.arena && s.arena.half) || (mg.arena && mg.arena.half) || 6.5;
      const padTop = 10;
      const groundY = cssH - 24;
      const availH = groundY - padTop;
      const scale = Math.max(9, Math.min((cssW - 16) / (half * 2 + 0.9), availH / (maxTop + 1.0)));
      const cx = cssW / 2;
      const bg = ctx.createRadialGradient(cx, groundY - Math.min(maxTop, 10) * scale * 0.4, 10, cx, groundY, Math.max(cssW, cssH) * 0.8);
      bg.addColorStop(0, 'rgba(255,183,77,0.14)');
      bg.addColorStop(1, 'rgba(5,8,22,0)');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, cssW, cssH);
      const platW = half * 2 * scale + 18;
      ctx.save();
      ctx.fillStyle = 'rgba(12,19,45,0.85)';
      ctx.strokeStyle = 'rgba(255,215,94,0.6)';
      ctx.lineWidth = 2;
      roundRectPath(ctx, cx - platW / 2, groundY + 1, platW, 11, 5);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      if (s) {
        if (activeBody) {
          ctx.save();
          ctx.strokeStyle = 'rgba(255,255,255,0.22)';
          ctx.setLineDash([4, 8]);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(cx + activeBody.x * scale, groundY - 3);
          ctx.lineTo(cx + activeBody.x * scale, groundY - activeBody.y * scale);
          ctx.stroke();
          ctx.restore();
        }
        for (const b of tower) {
          drawPiece(ctx, b, scale, cx, groundY, { flash: flashIds.has(b.id) });
        }
        if (activeBody) drawPiece(ctx, activeBody, scale, cx, groundY, { glow: true });
      }
      if (flashIds.size && flashOn) {
        drawPillPhone(ctx, 'Blokkok rögzítve!', cx, 16, {
          align: 'center',
          bg: 'rgba(226,232,240,0.2)',
          border: '#e2e8f0',
          font: '900 13px system-ui, sans-serif',
        });
      }
    };

    tickFn = (now) => {
      if (towerBufPhone) {
        const sampled = towerBufPhone.sample(now);
        if (sampled) towerSnapPhone = sampled;
      }
      const s = towerSnapPhone;
      const t = serverNow();
      const active = s && s.active;
      const live = t >= mg.startsAt && t <= mg.startsAt + mg.duration;
      const perf = performance.now();
      const dt = lastPerf ? Math.min(0.1, Math.max(0, (perf - lastPerf) / 1000)) : 0.016;
      lastPerf = perf;

      if (s && Array.isArray(s.tower)) {
        for (const b of s.tower) {
          if (b.solid && !solidSeen.has(b.id)) {
            solidSeen.add(b.id);
            flashIds.add(b.id);
            flashUntil = t + 1300;
          }
        }
      }
      if (t > flashUntil && flashIds.size) flashIds.clear();
      flashOn = flashIds.size > 0 && t < flashUntil;

      if (localTurnId) {
        const sameAim = active && active.turnId === localTurnId && s.phase === 'aim' && active.playerId === meId;
        if (!sameAim) {
          localTurnId = 0;
          localX = null;
          localDropped = false;
        }
      }
      if (active && s.phase === 'aim' && active.playerId === meId && !s.toppling && live && !localTurnId) {
        localTurnId = active.turnId;
        localX = active.x;
        localDir = Math.random() < 0.5 ? -1 : 1;
        localDropped = false;
        lastSendAt = 0;
      }
      if (active && s.phase === 'aim' && active.playerId === meId && localTurnId === active.turnId && !localDropped && live) {
        const half = (s.arena && s.arena.half) || (mg.arena && mg.arena.half) || 6.5;
        const minX = -half - (active.left || 0);
        const maxX = half - (active.right || 0);
        localX += localDir * SIDE_SPEED * dt;
        if (localX >= maxX) {
          localX = maxX;
          localDir = -1;
        } else if (localX <= minX) {
          localX = minX;
          localDir = 1;
        }
        if (perf - lastSendAt >= 50) {
          lastSendAt = perf;
          socket.emit('mg:event', { kind: 'towerMove', x: Math.round(localX * 1000) / 1000 });
        }
      }

      const mineAim = !!(active && s && s.phase === 'aim' && active.playerId === meId && live);
      let activeBody = null;
      if (active && s && !s.toppling) {
        if (mineAim && localTurnId === active.turnId && localX !== null) {
          activeBody = { ...active, x: localX, y: active.y, angle: 0 };
        } else {
          activeBody = active;
        }
      }
      const canAct = mineAim && !localDropped && localX !== null && localTurnId === active.turnId;

      if (now < mg.startsAt) {
        turnEl.textContent = 'Készülj…';
        timeEl.textContent = '';
        statusEl.textContent = '';
      } else if (s && s.toppling) {
        const loser = s.loserId === meId;
        turnEl.textContent = loser ? 'Ledöntötted a tornyot!' : 'A torony dőlt!';
        timeEl.textContent = '';
        statusEl.textContent = loser ? 'Most te veszítettél.' : 'Megúsztad!';
      } else if (!live) {
        turnEl.textContent = 'Vége';
        timeEl.textContent = '';
        statusEl.textContent = '';
      } else if (s && s.phase === 'falling') {
        turnEl.textContent = 'Zuhan…';
        timeEl.textContent = '';
        statusEl.textContent = 'A torony mozog…';
      } else if (active && s && s.phase === 'aim') {
        const cur = state && state.players.find((p) => p.id === active.playerId);
        if (mineAim) {
          turnEl.textContent = 'Te rakod le a blokkot';
          timeEl.textContent = `${Math.max(0, Math.ceil((active.turnEndsAt - t) / 1000))} mp`;
          statusEl.textContent = localDropped ? 'Zuhan…' : 'Nyomd meg a LERAK! gombot.';
        } else {
          turnEl.textContent = cur ? `${cur.name} rak` : 'Következő játékos';
          timeEl.textContent = '';
          statusEl.textContent = 'Várd a köröd…';
        }
      } else {
        turnEl.textContent = 'Következő blokk…';
        timeEl.textContent = '';
        statusEl.textContent = 'Várd a köröd…';
      }
      dropBtn.disabled = !canAct;
      draw(s, activeBody);
    };
  }

  function buildFlagPhone(mg, me) {
    $('game-main').innerHTML = `
      <div class="flag-phone">
        <div class="flag-phone-top"><span id="flag-lives-phone"></span><span id="flag-phone-status">Készülj…</span></div>
        <div class="flag-phone-timer"><div id="flag-phone-timer-fill"></div></div>
        <div class="flag-grid" id="flag-grid">
          ${FLAG_COLORS_PHONE.map(
            (c) => `<button class="flag-color-btn" data-color="${c.id}" style="background:${c.hex}" aria-label="${esc(c.name)}"></button>`
          ).join('')}
        </div>
        <div class="flag-phone-feedback" id="flag-phone-feedback"></div>
      </div>`;
    const grid = $('flag-grid');
    const statusEl = $('flag-phone-status');
    const livesEl = $('flag-lives-phone');
    const fb = $('flag-phone-feedback');
    const timerFill = $('flag-phone-timer-fill');
    const btns = Array.from(grid.querySelectorAll('.flag-color-btn'));
    let roundRecvPerf = 0;
    let activeRound = 0;
    let answered = false;
    let endsAt = 0;
    let myLives = mg.maxLives || 3;
    const renderLives = () => {
      const lv = Math.max(0, Math.min(mg.maxLives || 3, myLives));
      livesEl.textContent = `Élet: ${'●'.repeat(lv)}${'○'.repeat((mg.maxLives || 3) - lv)}`;
      livesEl.className = lv <= 0 ? 'flag-lives-out' : '';
    };
    renderLives();
    flagUi = {
      onRound(d) {
        activeRound = d.round;
        roundRecvPerf = performance.now();
        answered = false;
        endsAt = d.endsAt;
        myLives = d.lives && d.lives[meId] !== undefined ? d.lives[meId] : myLives;
        renderLives();
        if (myLives <= 0) {
          statusEl.textContent = 'Kiestél.';
          fb.textContent = '';
          fb.className = 'flag-phone-feedback bad';
          btns.forEach((b) => { b.disabled = true; });
          return;
        }
        btns.forEach((b) => {
          b.disabled = false;
          b.classList.remove('chosen');
        });
        statusEl.textContent = `${d.round}/${d.total}. kör`;
        fb.textContent = '';
        fb.className = 'flag-phone-feedback';
        if (navigator.vibrate) {
          try { navigator.vibrate(10); } catch (_) {}
        }
      },
      onReveal(d) {
        const mine = d.results.find((r) => r.playerId === meId);
        if (!mine) return;
        btns.forEach((b) => { b.disabled = true; });
        myLives = mine.lives;
        renderLives();
        const colorName = d.color.name;
        if (mine.status === 'ok') {
          fb.textContent = `Helyes! (${colorName})`;
          fb.className = 'flag-phone-feedback good';
        } else if (mine.status === 'wrong') {
          fb.textContent = `Rossz szín! A helyes: ${colorName}`;
          fb.className = 'flag-phone-feedback bad';
        } else if (mine.status === 'late') {
          fb.textContent = `Elkéstél! A helyes: ${colorName}`;
          fb.className = 'flag-phone-feedback bad';
        } else {
          fb.textContent = 'Kiestél!';
          fb.className = 'flag-phone-feedback bad';
        }
        if (myLives <= 0) {
          statusEl.textContent = 'Kiestél!';
          btns.forEach((b) => { b.disabled = true; });
        }
      },
    };
    btns.forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        if (e && e.preventDefault) e.preventDefault();
        if (answered || !activeRound || myLives <= 0) return;
        if (serverNow() > endsAt + 150) return;
        answered = true;
        btns.forEach((b) => { b.disabled = true; });
        btn.classList.add('chosen');
        const rt = Math.max(0, Math.round(performance.now() - roundRecvPerf));
        socket.emit('mg:event', { kind: 'flag', round: activeRound, colorId: btn.dataset.color, rtMs: rt });
      });
    });
    tickFn = (now) => {
      if (!activeRound) return;
      const total = Math.max(1, endsAt - (lastFlagRound ? lastFlagRound.serverNow : now));
      const left = Math.max(0, endsAt - now);
      timerFill.style.width = `${Math.max(0, Math.min(100, (left / total) * 100))}%`;
      timerFill.style.background = left < 450 ? '#ff5b6e' : '#ffd75e';
    };
  }

  function buildPotatoPhone(mg, me) {
    $('game-main').innerHTML = `
      <div class="potato-phone">
        <div class="arena-title">${esc(mg.name)}</div>
        <div class="potato-lives" id="potato-lives">Élet: ●●</div>
        <div class="potato-status" id="potato-status">Készülj…</div>
        <div class="potato-fuse"><div id="potato-fuse-fill"></div></div>
        <button id="potato-pass" class="btn btn-red potato-pass hidden">TOVÁBB!</button>
        <div class="potato-msg" id="potato-msg"></div>
      </div>`;
    const livesEl = $('potato-lives');
    const statusEl = $('potato-status');
    const fuseFill = $('potato-fuse-fill');
    const passBtn = $('potato-pass');
    const msgEl = $('potato-msg');
    let data = null;
    let myLives = mg.startLives || 5;
    let boomShownAt = 0;
    const updateUi = (d) => {
      data = d;
      const holder = d.holderId ? state.players.find((p) => p.id === d.holderId) : null;
      myLives = d.lives && d.lives[meId] !== undefined ? d.lives[meId] : myLives;
      const maxL = mg.startLives || 5;
      livesEl.textContent = `Élet: ${'●'.repeat(Math.max(0, myLives))}${'○'.repeat(Math.max(0, maxL - myLives))}`;
      if (myLives <= 0) {
        statusEl.textContent = 'Kiestél!';
        passBtn.classList.add('hidden');
      } else if (d.holderId === meId) {
        statusEl.textContent = 'Nálad a bomba!';
        passBtn.classList.remove('hidden');
      } else {
        passBtn.classList.add('hidden');
        statusEl.textContent = holder ? `${holder.name} tartja a bombát…` : 'Bomba készül…';
      }
      if (d.explosion) {
        boomShownAt = performance.now();
        const victim = state.players.find((p) => p.id === d.explosion.playerId);
        msgEl.textContent = `BUMM! ${victim ? victim.name : ''}`;
      }
    };
    passBtn.addEventListener('pointerdown', (e) => {
      if (e && e.preventDefault) e.preventDefault();
      const t = serverNow();
      if (t < mg.startsAt) return;
      if (!data || data.holderId !== meId) return;
      socket.emit('mg:event', { kind: 'potatoPass' });
    });
    potatoUi = { onData: updateUi };
    if (lastPotato) updateUi(lastPotato);
    tickFn = (now) => {
      if (boomShownAt && performance.now() - boomShownAt > 2400) {
        boomShownAt = 0;
        if (msgEl.textContent.startsWith('BUMM')) msgEl.textContent = '';
      }
      if (now < mg.startsAt) {
        statusEl.textContent = 'Készülj…';
        return;
      }
      if (!data) return;
      const fuseWrap = fuseFill.parentElement;
      if (data.holderId) {
        const total = Math.max(1, data.fuseEndsAt - data.fuseStartAt);
        const left = Math.max(0, data.fuseEndsAt - now);
        const frac = left / total;
        if (fuseWrap) fuseWrap.classList.toggle('hidden', frac <= 0.5);
        fuseFill.style.width = frac > 0.5 ? `${Math.min(100, frac * 100)}%` : '0%';
        fuseFill.style.background = left < 800 ? '#ff5b6e' : '#ffb347';
      } else {
        if (fuseWrap) fuseWrap.classList.add('hidden');
        fuseFill.style.width = '0%';
      }
    };
  }

  function buildBulbPhone(mg, me) {
    $('game-main').innerHTML = `
      <div class="bulb-phone" id="bulb-phone">
        <div class="bulb-top">
          <span id="bulb-progress-text">0%</span>
          <span id="bulb-punch-count">0 ütés</span>
        </div>
        <div class="bulb-track"><div class="bulb-track-fill" id="bulb-track-fill"></div><div class="bulb-runner-dot" id="bulb-runner-dot"></div></div>
        <div class="bulb-alert hidden" id="bulb-alert">
          <div class="bulb-alert-text">BOO TÁMAD! ÜSS!</div>
          <div class="bulb-alert-bar"><div id="bulb-alert-fill"></div></div>
        </div>
        <div class="bulb-actions">
          <button id="bulb-run" class="btn btn-primary bulb-run-btn">FUTÁS!</button>
          <button id="bulb-punch" class="btn btn-red bulb-punch-btn">ÜTÉS!</button>
        </div>
        <div class="bulb-hint" id="bulb-hint">Koppints a FUTÁS-ra az előrehaladáshoz, és üss, ha Boo támad!</div>
      </div>`;
    const progressEl = $('bulb-progress-text');
    const punchCountEl = $('bulb-punch-count');
    const runnerDot = $('bulb-runner-dot');
    const trackFill = $('bulb-track-fill');
    const alertEl = $('bulb-alert');
    const alertFill = $('bulb-alert-fill');
    const runBtn = $('bulb-run');
    const punchBtn = $('bulb-punch');
    const hint = $('bulb-hint');
    let currentAttack = null;
    let completed = false;
    const setProgress = (pos) => {
      progressEl.textContent = `${Math.round(pos)}%`;
      const pct = Math.max(0, Math.min(100, pos));
      runnerDot.style.left = `${pct}%`;
      trackFill.style.width = `${pct}%`;
    };
    const showAttack = (d) => {
      if (completed) return;
      currentAttack = {
        id: d.attackId,
        endsAtPerf: performance.now() + Math.max(0, d.endsAt - serverNow()),
      };
      alertEl.classList.remove('hidden');
      punchBtn.classList.add('ready');
      hint.textContent = 'BOO közeledik, nyomd meg az ÜTÉS-t időben!';
      if (navigator.vibrate) {
        try { navigator.vibrate([30, 40, 30]); } catch (_) {}
      }
    };
    const hideAttack = () => {
      currentAttack = null;
      alertEl.classList.add('hidden');
      punchBtn.classList.remove('ready');
    };
    bulbUi = {
      attack: showAttack,
      punch: (d) => {
        if (d.playerId === meId) {
          hideAttack();
          hint.textContent = 'Szép ütés!';
        }
      },
      stun: (d) => {
        if (d.playerId === meId) {
          hideAttack();
          hint.textContent = 'Kábult vagy! Várj egy kicsit…';
        }
      },
    };
    runBtn.addEventListener('pointerdown', (e) => {
      if (e && e.preventDefault) e.preventDefault();
      if (completed) return;
      const t = serverNow();
      if (t < mg.startsAt || t > mg.startsAt + mg.duration) return;
      socket.emit('mg:event', { kind: 'run' });
    });
    punchBtn.addEventListener('pointerdown', (e) => {
      if (e && e.preventDefault) e.preventDefault();
      if (!currentAttack || completed) return;
      socket.emit('mg:event', { kind: 'punch', attackId: currentAttack.id });
    });
    tickFn = (now) => {
      if (now < mg.startsAt) {
        hint.textContent = `Készülj… ${((mg.startsAt - now) / 1000).toFixed(1)}`;
      }
      if (currentAttack) {
        const left = Math.max(0, currentAttack.endsAtPerf - performance.now());
        const total = mg.attackWindowMs || 1200;
        alertFill.style.width = `${Math.max(0, Math.min(100, (left / total) * 100))}%`;
        if (left <= 0) hideAttack();
      }
      if (tiltSnapPhone && tiltSnapPhone.lanes) {
        const lane = tiltSnapPhone.lanes[me.id];
        if (lane) {
          setProgress(lane.pos);
          punchCountEl.textContent = `${lane.punches} ütés`;
          if (lane.finished) {
            completed = true;
            hideAttack();
            progressEl.textContent = 'CÉL!';
            runBtn.disabled = true;
            punchBtn.disabled = true;
            hint.textContent = `Célba értél ${(lane.finishMs / 1000).toFixed(1)} mp alatt!`;
          } else if (lane.stunned) {
            hint.textContent = 'Kábult vagy! Várj egy kicsit…';
          } else if (!currentAttack && now >= mg.startsAt) {
            hint.textContent = 'Koppints a FUTÁS-ra az előrehaladáshoz, és üss, ha Boo támad!';
          }
        }
      }
    };
  }

  /* ---------- results / gameover ---------- */

  function renderResultsPhone(st, me) {
    const r = st.results;
    const fmt = r.format && r.format !== 'ffa';
    const myRow = r.rows.find((x) => x.playerId === me.id) || { place: '-', detail: '', coinsAwarded: 0 };
    const items = r.rows
      .map((row) => {
        const p = st.players.find((x) => x.id === row.playerId);
        if (!p) return '';
        const tag = row.teamLabel
          ? `<span class="res-item-team" style="color:${row.teamColor || '#aaa'}">${esc(row.teamLabel)}</span>`
          : '';
        return `<div class="res-item ${p.id === me.id ? 'me' : ''} ${row.won ? 'won' : ''}">
          <div class="res-item-place">${fmt ? (row.won ? '★' : '·') : `${row.place}.`}</div>
          <div class="res-item-name"><span class="dot" style="background:${COLORS[p.colorIndex] || '#888'}"></span><span>${esc(p.name)}</span>${tag}</div>
          <div class="res-item-coins">+${row.coinsAwarded}</div>
        </div>`;
      })
      .join('');
    const big = fmt
      ? myRow.placeLabel === 'Döntetlen'
        ? 'DÖNTETLEN'
        : myRow.won
          ? 'GYŐZELEM!'
          : 'VERESÉG'
      : `${myRow.place}. hely`;
    $('game-main').innerHTML = `
      <div class="res-wrap">
        <div class="res-kicker">${esc(r.name)}, vége${r.formatLabel ? ` · ${esc(r.formatLabel)}` : ''}</div>
        <div class="res-place-big ${fmt ? (myRow.won ? 'win' : myRow.placeLabel === 'Döntetlen' ? 'tie' : 'lose') : ''}">${big}</div>
        <div class="res-detail-big">${esc(myRow.detail)}</div>
        ${r.outcomeText ? `<div class="res-outcome">${esc(r.outcomeText)}</div>` : ''}
        <div class="res-coins-big">+${myRow.coinsAwarded} érme</div>
        <div class="res-list">${items}</div>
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
    const endNote =
      st.endReason === 'stars'
        ? `Csillagcél: ★ ${st.starGoal}`
        : st.endReason === 'rounds'
          ? `${st.roundsTotal} kör vége`
          : '';
    $('game-main').innerHTML = `
      <div class="res-wrap">
        <div class="over-kicker">Játék vége!${endNote ? ` · ${endNote}` : ''}</div>
        <div class="over-winner-label">A győztes</div>
        <div class="over-winner">${esc(winner ? winner.name : '-')}</div>
        <div class="over-you">Te: ${myPlace}. hely · ★ ${me.stars} · ${me.coins} érme</div>
        <div class="res-list">${items}</div>
        <div class="res-next">Várj a házigazdára…</div>
      </div>`;
  }

  /* ---------- minigame socket events ---------- */

  socket.on('mg:timingRound', (d) => {
    syncClock(d.serverNow);
    lastTimingRound = d;
    lastTimingReveal = null;
    if (timingUi) timingUi.onRound(d);
  });

  socket.on('mg:timingReveal', (d) => {
    syncClock(d.serverNow);
    lastTimingReveal = d;
    if (timingUi) timingUi.onReveal(d);
  });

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
    if (d && (d.towerPhysics || Array.isArray(d.tower))) {
      if (towerBufPhone) towerBufPhone.push(d);
      else towerSnapPhone = d;
    } else {
      tiltSnapPhone = d;
    }
  });

  socket.on('mg:reactionRound', (d) => {
    syncClock(d.serverNow);
    if (reactionUi) reactionUi.onRound(d);
  });

  socket.on('mg:reactionReveal', (d) => {
    syncClock(d.serverNow);
    if (reactionUi) reactionUi.onReveal(d);
  });

  socket.on('mg:flagRound', (d) => {
    syncClock(d.serverNow);
    lastFlagRound = d;
    lastFlagReveal = null;
    if (flagUi) flagUi.onRound(d);
  });

  socket.on('mg:flagReveal', (d) => {
    syncClock(d.serverNow);
    lastFlagReveal = d;
    if (flagUi) flagUi.onReveal(d);
  });

  socket.on('mg:potato', (d) => {
    syncClock(d.serverNow);
    lastPotato = d;
    if (potatoUi) potatoUi.onData(d);
  });

  socket.on('mg:tug', (d) => {
    syncClock(d.serverNow);
    lastTug = d;
  });

  socket.on('mg:race', (d) => {
    syncClock(d.serverNow);
    lastRace = d;
  });

  socket.on('mg:progress', (d) => {
    if (!d) return;
    syncClock(d.serverNow);
    lastProgress = d;
  });

  socket.on('mg:heist', (d) => {
    syncClock(d.serverNow);
    lastHeist = d;
  });

  socket.on('mg:bulb', (d) => {
    syncClock(d.serverNow);
    if (!bulbUi) return;
    if (d.type === 'attack' && d.playerId === meId) bulbUi.attack(d);
    else if (d.type === 'punch') bulbUi.punch(d);
    else if (d.type === 'stun') bulbUi.stun(d);
  });

  /* ---------- frame loop ---------- */

  function frame() {
    requestAnimationFrame(frame);
    const now = serverNow();
    document.querySelectorAll('[data-until]').forEach((el) => {
      const until = Number(el.dataset.until);
      if (!Number.isFinite(until)) return;
      const cap = el.classList.contains('mg-big-count') ? 6 : 999;
      const left = Math.min(cap, Math.max(1, Math.ceil((until - now) / 1000)));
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
