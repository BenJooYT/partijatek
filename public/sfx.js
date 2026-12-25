(() => {
  'use strict';
  const AC = window.AudioContext || window.webkitAudioContext;
  const noop = () => {};
  if (!AC) {
    window.Sfx = {
      unlock: noop,
      toggleMute: () => false,
      setMuted: noop,
      isMuted: () => false,
      click: noop,
      join: noop,
      beep: noop,
      countdown: noop,
      go: noop,
      tick: noop,
      step: noop,
      coin: noop,
      coinLoss: noop,
      chance: noop,
      star: noop,
      starFlash: noop,
      uiTap: noop,
      pop: noop,
      sparkle: noop,
      coinBurst: noop,
      landSoft: noop,
      landBad: noop,
      swap: noop,
      pipe: noop,
      trapSnap: noop,
      diceImpact: noop,
      diceBounce: noop,
      diceRollTick: noop,
      turnStart: noop,
      promptOpen: noop,
      firework: noop,
      whoosh: noop,
      diceRoll: noop,
      shakeStart: noop,
      shakeStop: noop,
      diceSettle: noop,
      boom: noop,
      punch: noop,
      warn: noop,
      stun: noop,
      results: noop,
      fanfare: noop,
    };
    return;
  }

  let ctx = null;
  let master = null;
  let noiseBuf = null;
  let muted = false;
  let shakeTimer = null;
  try {
    muted = localStorage.getItem('pm_muted') === '1';
  } catch (_) {
    // ignore
  }

  function ensure() {
    if (ctx) return ctx;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.32;
      master.connect(ctx.destination);
      const len = Math.floor(ctx.sampleRate * 1.2);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    } catch (_) {
      ctx = null;
    }
    return ctx;
  }

  function ready() {
    const c = ensure();
    if (!c) return null;
    if (c.state === 'suspended') {
      c.resume().catch(() => {});
      return null;
    }
    return c;
  }

  function tone({ freq = 440, to = null, dur = 0.15, type = 'sine', vol = 0.4, delay = 0 }) {
    const c = ready();
    if (!c) return;
    const t0 = c.currentTime + Math.max(0, delay);
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.04);
  }

  function noise({ dur = 0.4, vol = 0.4, freq = 800, q = 1, to = null, delay = 0 }) {
    const c = ready();
    if (!c || !noiseBuf) return;
    const t0 = c.currentTime + Math.max(0, delay);
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const flt = c.createBiquadFilter();
    flt.type = 'bandpass';
    flt.Q.value = q;
    flt.frequency.setValueAtTime(Math.max(30, freq), t0);
    if (to !== null) flt.frequency.exponentialRampToValueAtTime(Math.max(30, to), t0 + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.03);
  }

  const Sfx = {
    unlock() {
      const c = ensure();
      if (c && c.state === 'suspended') c.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      try {
        localStorage.setItem('pm_muted', muted ? '1' : '0');
      } catch (_) {
        // ignore
      }
      const c = ensure();
      if (c && master) master.gain.setValueAtTime(muted ? 0 : 0.32, c.currentTime);
      return muted;
    },
    setMuted(v) {
      muted = !!v;
      const c = ensure();
      if (c && master) master.gain.setValueAtTime(muted ? 0 : 0.32, c.currentTime);
    },
    isMuted() {
      return muted;
    },
    click() {
      tone({ freq: 660, dur: 0.06, type: 'triangle', vol: 0.22 });
    },
    join() {
      tone({ freq: 523, dur: 0.09, type: 'triangle', vol: 0.26 });
      tone({ freq: 784, dur: 0.12, type: 'triangle', vol: 0.26, delay: 0.08 });
    },
    beep() {
      tone({ freq: 520, dur: 0.1, type: 'square', vol: 0.16 });
    },
    countdown() {
      tone({ freq: 440, dur: 0.09, type: 'sine', vol: 0.24 });
    },
    go() {
      tone({ freq: 880, dur: 0.2, type: 'square', vol: 0.2 });
    },
    tick() {
      tone({ freq: 1100, dur: 0.035, type: 'triangle', vol: 0.2 });
    },
    step() {
      tone({ freq: 300 + Math.random() * 60, dur: 0.045, type: 'triangle', vol: 0.16 });
    },
    coin() {
      tone({ freq: 988, dur: 0.08, type: 'square', vol: 0.16 });
      tone({ freq: 1319, dur: 0.12, type: 'square', vol: 0.14, delay: 0.07 });
    },
    coinLoss() {
      tone({ freq: 330, to: 196, dur: 0.22, type: 'sawtooth', vol: 0.16 });
    },
    chance() {
      [660, 880, 1100, 1320].forEach((f, i) => tone({ freq: f, dur: 0.08, type: 'triangle', vol: 0.16, delay: i * 0.06 }));
    },
    star() {
      [523, 659, 784, 1047, 1319].forEach((f, i) => tone({ freq: f, dur: 0.16, type: 'triangle', vol: 0.22, delay: i * 0.09 }));
    },
    starFlash() {
      tone({ freq: 988, dur: 0.08, type: 'triangle', vol: 0.2 });
      tone({ freq: 1319, dur: 0.11, type: 'triangle', vol: 0.18, delay: 0.08 });
      tone({ freq: 1568, dur: 0.15, type: 'sine', vol: 0.12, delay: 0.16 });
      noise({ dur: 0.16, vol: 0.05, freq: 3400, q: 1.6, delay: 0.02 });
    },
    uiTap() {
      tone({ freq: 740, dur: 0.035, type: 'triangle', vol: 0.13 });
    },
    pop() {
      tone({ freq: 460, to: 900, dur: 0.065, type: 'sine', vol: 0.2 });
    },
    sparkle() {
      [1319, 1568, 1976, 2637].forEach((f, i) => tone({ freq: f, dur: 0.06, type: 'sine', vol: 0.11, delay: i * 0.045 }));
    },
    coinBurst() {
      [988, 1319, 1568].forEach((f, i) => tone({ freq: f, dur: 0.065, type: 'square', vol: 0.12, delay: i * 0.045 }));
    },
    landSoft() {
      tone({ freq: 392, dur: 0.08, type: 'triangle', vol: 0.15 });
      noise({ dur: 0.07, vol: 0.05, freq: 520, q: 1.4 });
    },
    landBad() {
      tone({ freq: 240, to: 140, dur: 0.17, type: 'sawtooth', vol: 0.15 });
    },
    swap() {
      tone({ freq: 440, to: 880, dur: 0.13, type: 'triangle', vol: 0.15 });
      tone({ freq: 880, to: 440, dur: 0.13, type: 'triangle', vol: 0.13, delay: 0.1 });
    },
    pipe() {
      tone({ freq: 300, to: 980, dur: 0.19, type: 'sine', vol: 0.15 });
      noise({ dur: 0.12, vol: 0.05, freq: 1900, q: 2 });
    },
    trapSnap() {
      noise({ dur: 0.1, vol: 0.22, freq: 560, to: 190, q: 1.1 });
      tone({ freq: 170, to: 85, dur: 0.12, type: 'square', vol: 0.16 });
    },
    diceImpact() {
      noise({ dur: 0.11, vol: 0.18, freq: 280, to: 120, q: 0.9 });
      tone({ freq: 155, to: 80, dur: 0.11, type: 'triangle', vol: 0.18 });
    },
    turnStart() {
      tone({ freq: 659, dur: 0.075, type: 'triangle', vol: 0.13 });
      tone({ freq: 880, dur: 0.1, type: 'triangle', vol: 0.13, delay: 0.07 });
    },
    promptOpen() {
      tone({ freq: 600, to: 920, dur: 0.1, type: 'sine', vol: 0.13 });
    },
    firework() {
      noise({ dur: 0.34, vol: 0.16, freq: 1200, to: 260, q: 1.5 });
      tone({ freq: 540, to: 180, dur: 0.24, type: 'triangle', vol: 0.12, delay: 0.03 });
    },
    whoosh() {
      noise({ dur: 0.18, vol: 0.12, freq: 420, to: 1500, q: 1.8 });
    },
    diceRoll(ms) {
      const sec = Math.max(0.4, (ms || 2400) / 1000);
      noise({ dur: sec, vol: 0.16, freq: 260, to: 520, q: 0.8 });
      const n = Math.floor(sec / 0.14);
      for (let i = 0; i < n; i++) {
        tone({
          freq: 120 + Math.random() * 70,
          dur: 0.05,
          type: 'square',
          vol: 0.09,
          delay: i * 0.14 + Math.random() * 0.03,
        });
      }
      tone({ freq: 200, to: 85, dur: 0.2, type: 'triangle', vol: 0.34, delay: sec - 0.06 });
      noise({ dur: 0.16, vol: 0.24, freq: 180, to: 90, q: 0.7, delay: sec - 0.08 });
    },
    diceBounce(strength) {
      const v = Math.max(0.45, Math.min(1, Number(strength) || 0.85));
      noise({ dur: 0.055, vol: 0.62 * v, freq: 3200, to: 1200, q: 2.4 });
      tone({ freq: 1500 + Math.random() * 500, to: 520, dur: 0.045, type: 'square', vol: 0.42 * v });
      noise({ dur: 0.035, vol: 0.34 * v, freq: 5200, to: 2400, q: 3.2, delay: 0.012 });
      tone({ freq: 260, to: 120, dur: 0.07, type: 'triangle', vol: 0.32 * v, delay: 0.006 });
    },
    diceRollTick(volScale) {
      const v = Math.max(0.3, Math.min(1, Number(volScale) || 1));
      noise({ dur: 0.028, vol: 0.36 * v, freq: 2800 + Math.random() * 1400, to: 1500, q: 2.8 });
      tone({ freq: 900 + Math.random() * 500, to: 420, dur: 0.022, type: 'square', vol: 0.22 * v });
    },
    shakeStart() {
      if (shakeTimer) return;
      const rattle = () => {
        noise({ dur: 0.075, vol: 0.16, freq: 520 + Math.random() * 360, q: 1.3 });
        tone({ freq: 145 + Math.random() * 105, dur: 0.045, type: 'square', vol: 0.075 });
      };
      rattle();
      shakeTimer = setInterval(rattle, 105);
    },
    shakeStop() {
      if (shakeTimer) {
        clearInterval(shakeTimer);
        shakeTimer = null;
      }
    },
    diceSettle() {
      noise({ dur: 0.3, vol: 0.17, freq: 430, to: 165, q: 1.1 });
      [0, 70, 148, 225].forEach((ms, i) => {
        tone({
          freq: 205 - i * 22 + Math.random() * 24,
          dur: 0.045,
          type: 'square',
          vol: 0.1 - i * 0.014,
          delay: ms / 1000,
        });
      });
      tone({ freq: 185, to: 85, dur: 0.17, type: 'triangle', vol: 0.27, delay: 0.28 });
    },
    boom() {
      noise({ dur: 0.55, vol: 0.55, freq: 190, to: 55, q: 0.7 });
      tone({ freq: 130, to: 42, dur: 0.45, type: 'sawtooth', vol: 0.32 });
    },
    punch() {
      noise({ dur: 0.12, vol: 0.34, freq: 420, to: 160, q: 1.2 });
      tone({ freq: 220, to: 90, dur: 0.1, type: 'square', vol: 0.2 });
    },
    warn() {
      tone({ freq: 740, dur: 0.08, type: 'square', vol: 0.14 });
      tone({ freq: 740, dur: 0.08, type: 'square', vol: 0.14, delay: 0.11 });
    },
    stun() {
      tone({ freq: 260, to: 120, dur: 0.22, type: 'sine', vol: 0.24 });
    },
    results() {
      [523, 659, 784].forEach((f, i) => tone({ freq: f, dur: 0.18, type: 'triangle', vol: 0.22, delay: i * 0.1 }));
    },
    fanfare() {
      [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) =>
        tone({ freq: f, dur: 0.22, type: 'triangle', vol: 0.24, delay: i * 0.12 })
      );
    },
  };

  ['pointerdown', 'touchstart', 'keydown'].forEach((ev) =>
    document.addEventListener(ev, () => Sfx.unlock(), { capture: true, passive: true })
  );

  window.Sfx = Sfx;
})();
