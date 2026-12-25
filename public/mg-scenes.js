(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PMScenes = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function f(n) {
    return Math.round(n * 10) / 10;
  }
  function makeRng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }
  function svg(vb, cls, body) {
    return `<svg class="mgs-svg ${cls || ''}" viewBox="${vb}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${body}</svg>`;
  }
  function starField(n, seed, color, maxR) {
    const rnd = makeRng(seed);
    let out = '';
    for (let i = 0; i < n; i++) {
      const x = f(rnd() * 1280),
        y = f(rnd() * 800),
        r = f(0.7 + rnd() * (maxR || 1.9)),
        op = f(0.25 + rnd() * 0.65),
        d = f(rnd() * 4);
      out += `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" opacity="${op}" class="mgs-tw" style="animation-delay:-${d}s"/>`;
    }
    return out;
  }
  function cloudField(list) {
    return list
      .map(
        ([x, y, s, fill, op, dur]) =>
          `<g transform="translate(${x} ${y}) scale(${s})"><g class="mgs-cloud" style="--dur:${dur || 34}s" fill="${fill}" opacity="${op == null ? 0.5 : op}"><ellipse rx="66" ry="24"/><ellipse cx="-36" cy="5" rx="40" ry="20"/><ellipse cx="38" cy="6" rx="46" ry="22"/><ellipse cx="4" cy="-16" rx="36" ry="25"/></g></g>`
      )
      .join('');
  }
  function isoBlock(cx, cy, w, d, h, top, left, right) {
    const p = (pts) => pts.map((q) => `${f(q[0] + cx)},${f(q[1] + cy)}`).join(' ');
    return `<polygon points="${p([[-w, 0], [0, -d], [w, 0], [0, d]])}" fill="${top}"/><polygon points="${p([[-w, 0], [0, d], [0, d + h], [-w, h]])}" fill="${left}"/><polygon points="${p([[w, 0], [0, d], [0, d + h], [w, h]])}" fill="${right}"/><polygon points="${p([[-w, 0], [0, d], [w, 0], [0, -d]])}" fill="none" stroke="rgba(255,255,255,.16)" stroke-width="1.5"/>`;
  }
  function isoCyl(cx, cy, rx, ry, h, top, side, hi) {
    return `<ellipse cx="${cx}" cy="${f(cy + h)}" rx="${rx}" ry="${ry}" fill="rgba(0,0,0,.28)"/><path d="M ${f(cx - rx)} ${cy} L ${f(cx - rx)} ${f(cy + h)} A ${rx} ${ry} 0 0 0 ${f(cx + rx)} ${f(cy + h)} L ${f(cx + rx)} ${cy} Z" fill="${side}"/><ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${top}"/><ellipse cx="${f(cx - rx * 0.3)}" cy="${f(cy - ry * 0.25)}" rx="${f(rx * 0.45)}" ry="${f(ry * 0.34)}" fill="${hi || 'rgba(255,255,255,.22)'}"/>`;
  }
  function glow(x, y, r, color, op) {
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" opacity="${op}" filter="blur(22px)"/>`;
  }
  function particles(kind, count, colors, seed, opts) {
    opts = opts || {};
    const rnd = makeRng(seed || 1);
    const xmin = opts.xmin == null ? 2 : opts.xmin;
    const xmax = opts.xmax == null ? 98 : opts.xmax;
    const ymin = opts.ymin == null ? 4 : opts.ymin;
    const ymax = opts.ymax == null ? 92 : opts.ymax;
    const sMin = opts.sMin || 4;
    const sMax = opts.sMax || 10;
    const dMin = opts.dMin || 5;
    const dMax = opts.dMax || 12;
    let out = '';
    for (let i = 0; i < count; i++) {
      const x = f(xmin + rnd() * (xmax - xmin));
      const y = f(ymin + rnd() * (ymax - ymin));
      const sz = f(sMin + rnd() * (sMax - sMin));
      const dur = f(dMin + rnd() * (dMax - dMin));
      const c = colors[Math.floor(rnd() * colors.length)];
      out += `<span class="mgs-p ${kind}" style="--x:${x}%;--y:${y}%;--s:${sz}px;--dur:${dur}s;--d:${f(-rnd() * dur)}s;--c:${c};--r:${f(rnd() * 360)}deg"></span>`;
    }
    return out;
  }
  function flame(x, y, s, cls) {
    return `<g transform="translate(${x} ${y}) scale(${s})"><g class="${cls || 'mgs-flame'}"><path d="M0 0 C -20 -14 -24 -44 -8 -62 C -6 -42 4 -38 6 -54 C 14 -32 24 -20 18 -2 C 12 8 -10 10 0 0Z" fill="#ffb347"/><path d="M0 -2 C -11 -12 -12 -30 -3 -42 C -1 -28 5 -26 8 -18 C 10 -8 8 -2 0 -2Z" fill="#ffe27a"/></g></g>`;
  }
  function wavePath(y, amp, len, phase) {
    let d = `M 0 ${y}`;
    for (let x = 0; x <= 1300; x += len) {
      const nx = x + len;
      const dir = (Math.floor((x + phase) / len) % 2 ? 1 : -1) * amp;
      d += ` Q ${f(x + len / 2)} ${f(y + dir)} ${f(nx)} ${f(y)}`;
    }
    return d;
  }
  function flagsRow(count, x0, x1, y, colorA, colorB) {
    let out = `<path d="M ${x0} ${y} Q ${f((x0 + x1) / 2)} ${y + 34} ${x1} ${y}" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="2"/>`;
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const x = x0 + (x1 - x0) * t;
      const yy = y + Math.sin(t * Math.PI) * 16;
      const c = i % 2 ? colorA : colorB;
      out += `<g transform="translate(${f(x)} ${f(yy)})"><polygon class="mgs-pennant" style="animation-delay:-${f(i * 0.23)}s" points="0,0 26,7 2,26" fill="${c}"/></g>`;
    }
    return out;
  }
  function gearSvg(cx, cy, r, teeth, fill, cls) {
    let d = '';
    for (let i = 0; i < teeth * 2; i++) {
      const a = (i / (teeth * 2)) * Math.PI * 2;
      const rr = i % 2 ? r : r * 0.8;
      const x = cx + Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr;
      d += `${i ? 'L' : 'M'} ${f(x)} ${f(y)} `;
    }
    return `<g class="${cls || 'mgs-gear'}" style="transform-origin:${cx}px ${cy}px"><path d="${d}Z" fill="${fill}" stroke="rgba(255,255,255,.22)" stroke-width="2"/><circle cx="${cx}" cy="${cy}" r="${f(r * 0.58)}" fill="rgba(0,0,0,.25)"/><circle cx="${cx}" cy="${cy}" r="${f(r * 0.3)}" fill="${fill}" stroke="rgba(255,255,255,.25)" stroke-width="2"/><circle cx="${cx}" cy="${cy}" r="${f(r * 0.1)}" fill="rgba(0,0,0,.4)"/></g>`;
  }

  const scenes = {};

  scenes.mash = function () {
    const cabinets = [];
    const cols = ['#ff4d8d', '#35e0ff', '#ffcb3d', '#9b7bff', '#4ade80'];
    for (let i = 0; i < 5; i++) {
      const x = 128 + i * 256;
      cabinets.push(
        isoBlock(x, 468, 66, 24, 156, '#2e2a78', '#19174d', '#201d5e') +
          `<rect x="${x - 44}" y="348" width="88" height="56" rx="8" fill="${cols[i]}" opacity=".88" class="mgs-screen-glow"/>` +
          `<rect x="${x - 34}" y="422" width="68" height="24" rx="6" fill="#0c0a2b" stroke="${cols[i]}" stroke-width="2"/>` +
          `<circle cx="${x + 22}" cy="434" r="4" fill="${cols[i]}"/><circle cx="${x + 4}" cy="434" r="4" fill="#fff" opacity=".6"/>` +
          `<rect x="${x - 40}" y="464" width="80" height="12" rx="4" fill="#141238"/>` +
          `<circle cx="${x}" cy="322" r="8" fill="${cols[(i + 2) % 5]}" opacity=".8"/>`
      );
    }
    let bulbs = '';
    for (let i = 0; i < 16; i++) {
      bulbs += `<circle cx="${f(56 + i * 78)}" cy="${f(126 + Math.sin(i * 0.8) * 10)}" r="6" fill="#ffd166" class="mgs-bulb" style="animation-delay:-${f(i * 0.16)}s"/>`;
    }
    return `<div class="mgs mgs--mash">
      <div class="mgs-bg"></div>
      ${svg(
        '0 0 1280 800',
        'mgs-svg-far',
        `<path d="M0 0H1280V560H0Z" fill="url(#mashSky)"/><defs><linearGradient id="mashSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#10082c"/><stop offset=".6" stop-color="#24105c"/><stop offset="1" stop-color="#38167d"/></linearGradient><radialGradient id="mashGlow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ff4d8d" stop-opacity=".5"/><stop offset="1" stop-color="#ff4d8d" stop-opacity="0"/></radialGradient></defs>
        <circle cx="640" cy="420" r="420" fill="url(#mashGlow)"/>
        <path d="M0 560 L1280 560 L1280 800 L0 800Z" fill="#0d0a2e"/>
        <path d="M0 612 H1280 M0 676 H1280 M0 756 H1280 M140 560 L20 800 M380 560 L300 800 M640 560 L640 800 M900 560 L980 800 M1140 560 L1260 800" stroke="#6b3fd0" stroke-width="2" opacity=".35"/>
        ${cabinets.join('')}
        <path d="M60 126 Q640 36 1220 126" fill="none" stroke="#2a1b66" stroke-width="12"/>
        ${bulbs}
        ${starField(46, 11, '#ffe9a8', 2)}
        <circle cx="640" cy="300" r="130" fill="none" stroke="#35e0ff" stroke-width="3" opacity=".28" class="mgs-ring-pulse"/>
        <circle cx="640" cy="300" r="190" fill="none" stroke="#ff4d8d" stroke-width="2" opacity=".22" class="mgs-ring-pulse mgs-delay"/>`
      )}
      <div class="mgs-arcade-btn mgs-arcade-btn--l"><span class="mgs-btn-cap"></span><span class="mgs-btn-base"></span></div>
      <div class="mgs-arcade-btn mgs-arcade-btn--r"><span class="mgs-btn-cap"></span><span class="mgs-btn-base"></span></div>
      <div class="mgs-fx">${particles('confetti', 30, ['#ff4d8d', '#ffcb3d', '#35e0ff', '#9b7bff', '#4ade80'], 12, { ymin: -12, ymax: 45 })}${particles('twinkle', 16, ['#ffcb3d', '#35e0ff', '#ff4d8d'], 13, { ymin: 12, ymax: 80, sMin: 6, sMax: 13 })}</div>
      <div class="mgs-shade"></div>
    </div>`;
  };

  scenes.timing = function () {
    let ticks = '';
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      const r1 = i % 5 === 0 ? 150 : 168;
      const r2 = 188;
      ticks += `<line x1="${f(640 + Math.cos(a) * r1)}" y1="${f(330 + Math.sin(a) * r1)}" x2="${f(640 + Math.cos(a) * r2)}" y2="${f(330 + Math.sin(a) * r2)}" stroke="#e6c078" stroke-width="${i % 5 === 0 ? 4 : 2}" opacity=".5"/>`;
    }
    return `<div class="mgs mgs--timing">
      <div class="mgs-bg"></div>
      ${svg(
        '0 0 1280 800',
        'mgs-svg-far',
        `<defs><linearGradient id="timW" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1b28"/><stop offset="1" stop-color="#123240"/></linearGradient><radialGradient id="timGlow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#f0c97a" stop-opacity=".35"/><stop offset="1" stop-color="#f0c97a" stop-opacity="0"/></radialGradient></defs>
        <rect width="1280" height="800" fill="url(#timW)"/>
        <circle cx="640" cy="330" r="360" fill="url(#timGlow)"/>
        <rect x="0" y="560" width="1280" height="240" fill="#0b1e28"/>
        <path d="M0 560 H1280 M0 620 H1280 M0 700 H1280 M0 792 H1280" stroke="#285466" stroke-width="2" opacity=".65"/>
        <path d="M110 560 L30 800 M390 560 L350 800 M640 560 L640 800 M890 560 L930 800 M1170 560 L1250 800" stroke="#285466" stroke-width="2" opacity=".55"/>
        <circle cx="640" cy="330" r="238" fill="rgba(8,20,30,.62)" stroke="#c69a5a" stroke-width="10"/>
        <circle cx="640" cy="330" r="212" fill="none" stroke="#f0c97a" stroke-width="2" opacity=".4"/>
        ${ticks}
        <g class="mgs-clock-hand" style="transform-origin:640px 330px"><line x1="640" y1="330" x2="640" y2="152" stroke="#f4e1b0" stroke-width="8" stroke-linecap="round"/></g>
        <g class="mgs-clock-hand mgs-clock-hand--fast" style="transform-origin:640px 330px"><line x1="640" y1="330" x2="770" y2="294" stroke="#ff8a5c" stroke-width="5" stroke-linecap="round"/></g>
        <circle cx="640" cy="330" r="17" fill="#e6c078" stroke="#6e4a22" stroke-width="4"/>
        ${gearSvg(168, 458, 92, 12, '#b98546', 'mgs-gear mgs-gear--rev')}
        ${gearSvg(254, 532, 58, 9, '#d8a65e', 'mgs-gear')}
        ${gearSvg(1102, 468, 88, 12, '#8d6a44', 'mgs-gear')}
        ${gearSvg(1020, 548, 52, 8, '#b98546', 'mgs-gear mgs-gear--rev')}
        <path d="M0 56 H1280" stroke="#c69a5a" stroke-width="3" opacity=".25"/>`
      )}
      <div class="mgs-pendulum"><span class="mgs-pend-arm"></span><span class="mgs-pend-bob"></span></div>
      <div class="mgs-fx">${particles('twinkle', 18, ['#ffe2a8', '#f0c97a', '#8fd8df'], 21, { ymin: 10, ymax: 85, sMin: 5, sMax: 11 })}</div>
      <div class="mgs-shade"></div>
    </div>`;
  };

  scenes.color = function () {
    const splats = [
      ['#ff4d8d', 150, 230, 110],
      ['#35e0ff', 1090, 250, 120],
      ['#ffcb3d', 215, 600, 90],
      ['#9b7bff', 1065, 590, 105],
      ['#4ade80', 640, 118, 80],
    ];
    const splatSvg = splats
      .map(
        ([c, x, y, r]) =>
          `<g class="mgs-blob" style="animation-delay:-${f((x % 7) * 0.4)}s"><circle cx="${x}" cy="${y}" r="${r}" fill="${c}" opacity=".2"/><circle cx="${x - r * 0.35}" cy="${y - r * 0.4}" r="${f(r * 0.22)}" fill="#fff" opacity=".14"/><circle cx="${x + r * 0.5}" cy="${y + r * 0.45}" r="${f(r * 0.13)}" fill="${c}" opacity=".45"/></g>`
      )
      .join('');
    const jars = [];
    const colors = ['#ff4d8d', '#35e0ff', '#ffcb3d', '#4ade80', '#9b7bff', '#fb8c00'];
    for (let i = 0; i < 6; i++) {
      const x = 105 + i * 52;
      jars.push(
        `<path d="M ${x - 18} 570 L ${x - 18} 512 Q ${x - 18} 496 ${x} 496 Q ${x + 18} 496 ${x + 18} 512 L ${x + 18} 570 Z" fill="${colors[i]}" opacity=".7"/><ellipse cx="${x}" cy="497" rx="18" ry="6" fill="#16203d"/><rect x="${x - 16}" y="482" width="32" height="16" rx="4" fill="#d9e2f2" opacity=".7"/><path d="M ${x - 13} 510 L ${x - 13} 560" stroke="#fff" stroke-width="3" opacity=".3" stroke-linecap="round"/>`
      );
    }
    return `<div class="mgs mgs--color">
      <div class="mgs-bg"></div>
      ${svg(
        '0 0 1280 800',
        'mgs-svg-far',
        `<defs><linearGradient id="colW" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#160b2e"/><stop offset="1" stop-color="#2b1450"/></linearGradient></defs>
        <rect width="1280" height="800" fill="url(#colW)"/>
        <path d="M0 610 Q 320 560 640 606 T 1280 600 L 1280 800 L0 800Z" fill="#130a28" opacity=".85"/>
        <path d="M0 610 Q 320 560 640 606 T 1280 600" fill="none" stroke="#ff4d8d" stroke-width="4" opacity=".28"/>
        <path d="M0 650 Q 300 606 640 646 T 1280 640" fill="none" stroke="#35e0ff" stroke-width="3" opacity=".25"/>
        ${splatSvg}
        <g opacity=".8">${isoBlock(1100, 390, 70, 26, 120, '#3a2466', '#241746', '#2d1d55')}<rect x="1046" y="310" width="108" height="58" rx="8" fill="#f2e8ff" opacity=".75"/><rect x="1060" y="326" width="34" height="22" rx="4" fill="#ff4d8d"/><rect x="1102" y="326" width="38" height="22" rx="4" fill="#35e0ff"/></g>
        <path d="M90 468 L 340 468 L 340 486 L 90 486Z" fill="#2b1952"/>
        ${jars.join('')}
        <path d="M40 736 Q 300 690 620 730 T 1240 720" fill="none" stroke="#ffcb3d" stroke-width="8" opacity=".25" stroke-linecap="round"/>
        <path d="M10 770 Q 400 720 760 764 T 1270 756" fill="none" stroke="#9b7bff" stroke-width="7" opacity=".3" stroke-linecap="round"/>`
      )}
      <div class="mgs-paint-drop mgs-paint-drop--a"><span></span></div>
      <div class="mgs-paint-drop mgs-paint-drop--b"><span></span></div>
      <div class="mgs-paint-drop mgs-paint-drop--c"><span></span></div>
      <div class="mgs-fx">${particles('twinkle', 26, ['#ff4d8d', '#35e0ff', '#ffcb3d', '#4ade80', '#9b7bff'], 31, { ymin: 8, ymax: 86, sMin: 5, sMax: 12 })}${particles('bubble', 10, ['#ff4d8d', '#35e0ff', '#ffcb3d'], 32, { ymin: 30, ymax: 88, sMin: 10, sMax: 22 })}</div>
      <div class="mgs-shade"></div>
    </div>`;
  };

  scenes.tilt = function () {
    return `<div class="mgs mgs--tilt">
      <div class="mgs-bg"></div>
      ${svg(
        '0 0 1280 800',
        'mgs-svg-far',
        `<defs><linearGradient id="tiltSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050a24"/><stop offset=".55" stop-color="#111c52"/><stop offset="1" stop-color="#2c1a68"/></linearGradient><linearGradient id="tiltRoad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#17245c" stop-opacity="0"/><stop offset=".4" stop-color="#16245c" stop-opacity=".7"/><stop offset="1" stop-color="#0c1235"/></linearGradient></defs>
        <rect width="1280" height="800" fill="url(#tiltSky)"/>
        ${starField(120, 41, '#cfe0ff', 2.2)}
        <circle cx="1030" cy="170" r="118" fill="#ff8ad8" opacity=".22" filter="blur(12px)"/>
        <circle cx="1030" cy="170" r="78" fill="url(#tiltPlanet)" opacity=".85"/>
        <defs><radialGradient id="tiltPlanet" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffd6a8"/><stop offset=".55" stop-color="#ff6fb5"/><stop offset="1" stop-color="#6a2aa8"/></radialGradient></defs>
        <path d="M860 184 Q 1030 128 1200 168" fill="none" stroke="#ffd6a8" stroke-width="5" opacity=".55"/>
        <path d="M0 520 L0 470 L120 430 L220 465 L330 420 L450 470 L560 430 L680 478 L790 438 L900 470 L1020 424 L1140 468 L1280 428 L1280 520Z" fill="#0c1238"/>
        <path d="M0 520 L0 490 L140 458 L260 492 L400 452 L520 494 L640 460 L780 498 L920 462 L1060 496 L1180 464 L1280 490 L1280 520Z" fill="#151b4f" opacity=".85"/>
        <path d="M0 800 L 430 520 L 850 520 L 1280 800Z" fill="url(#tiltRoad)"/>
        <path d="M 430 520 L 850 520 M 360 568 L 920 568 M 250 634 L 1030 634 M 80 730 L 1200 730" stroke="#5eead4" stroke-width="2" opacity=".32"/>
        <path d="M 430 520 L 80 730 M 850 520 L 1200 730 M 640 520 L 640 800" stroke="#7c8cff" stroke-width="2" opacity=".4"/>
        <path d="M 520 520 L 440 800 M 760 520 L 840 800" stroke="#35e0ff" stroke-width="3" opacity=".22" stroke-dasharray="18 20" class="mgs-dash-flow"/>`
      )}
      <div class="mgs-speed-lines"></div>
      <div class="mgs-fx">${particles('streak', 14, ['#7fe9ff', '#c4b5fd', '#ff9ad8'], 42, { xmin: 4, xmax: 96, ymin: 8, ymax: 88, sMin: 2, sMax: 4 })}</div>
      <div class="mgs-shade"></div>
    </div>`;
  };

  scenes.reaction = function () {
    let rain = '';
    const rnd = makeRng(51);
    for (let i = 0; i < 46; i++) {
      rain += `<line x1="${f(rnd() * 1280)}" y1="${f(rnd() * 420)}" x2="${f(rnd() * 1280 - 28)}" y2="${f(rnd() * 420 + 90)}" stroke="#9fd8ff" stroke-width="2" opacity="${f(0.12 + rnd() * 0.3)}" class="mgs-rain" style="animation-delay:-${f(rnd() * 2)}s"/>`;
    }
    return `<div class="mgs mgs--reaction">
      <div class="mgs-bg"></div>
      ${svg(
        '0 0 1280 800',
        'mgs-svg-far',
        `<defs><linearGradient id="reSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#080b26"/><stop offset=".5" stop-color="#1b2050"/><stop offset="1" stop-color="#242a63"/></linearGradient></defs>
        <rect width="1280" height="800" fill="url(#reSky)"/>
        <circle cx="640" cy="430" r="430" fill="#6d7cff" opacity=".12" filter="blur(40px)"/>
        ${cloudField([[180, 120, 2.3, '#3a427a', 0.75, 26], [1010, 150, 2.6, '#313a70', 0.8, 32], [560, 96, 1.8, '#444d8a', 0.55, 22]])}
        <path d="M600 60 L560 230 L640 210 L610 370 L720 180 L650 195 L700 60Z" fill="#d9e6ff" opacity=".85" class="mgs-bolt"/>
        <path d="M240 40 L206 170 L268 158 L248 292 L328 140 L276 150 L312 40Z" fill="#9fd8ff" opacity=".55" class="mgs-bolt mgs-bolt--delay"/>
        <g class="mgs-tower">
          <path d="M560 560 L600 300 L680 300 L720 560Z" fill="#2a3163" stroke="#5967b8" stroke-width="3"/>
          <ellipse cx="640" cy="300" rx="64" ry="18" fill="#3a468a"/><ellipse cx="640" cy="352" rx="86" ry="22" fill="none" stroke="#9fd8ff" stroke-width="5" opacity=".75"/><ellipse cx="640" cy="404" rx="112" ry="28" fill="none" stroke="#9fd8ff" stroke-width="4" opacity=".55"/><ellipse cx="640" cy="458" rx="140" ry="34" fill="none" stroke="#9fd8ff" stroke-width="3" opacity=".4"/>
          <circle cx="640" cy="288" r="22" fill="#d9e6ff" class="mgs-spark-core"/>
          <path d="M600 300 Q560 250 520 230 M680 300 Q720 250 760 230" stroke="#9fd8ff" stroke-width="4" fill="none" opacity=".7" class="mgs-arc"/>
        </g>
        <path d="M0 610 H1280" stroke="#4b5aa8" stroke-width="3" opacity=".5"/>
        <path d="M0 610 H1280 V800 H0Z" fill="#0b1030"/>
        <path d="M140 610 L30 800 M400 610 L330 800 M640 610 L640 800 M880 610 L950 800 M1140 610 L1250 800" stroke="#4458b0" stroke-width="2" opacity=".45"/>
        ${isoBlock(230, 650, 54, 20, 90, '#3a478c', '#232d63', '#2c397a')}
        ${isoBlock(1040, 660, 60, 22, 100, '#3a478c', '#232d63', '#2c397a')}
        ${rain}`
      )}
      <div class="mgs-fx">${particles('twinkle', 16, ['#9fd8ff', '#ffe9a8'], 52, { ymin: 8, ymax: 84, sMin: 5, sMax: 11 })}</div>
      <div class="mgs-shade"></div>
    </div>`;
  };

  scenes.beat = function () {
    const bars = [];
    const rnd = makeRng(61);
    for (let i = 0; i < 26; i++) {
      const h = f(8 + rnd() * 28);
      bars.push(`<rect x="${f(30 + i * 47)}" y="${f(770 - h * 4)}" width="26" height="${f(h * 4)}" rx="6" fill="${i % 2 ? '#ff4d8d' : '#35e0ff'}" opacity=".55" class="mgs-eq" style="animation-delay:-${f(rnd() * 1.4)}s;--eh:${f(18 + rnd() * 44)}%"/>`);
    }
    return `<div class="mgs mgs--beat">
      <div class="mgs-bg"></div>
      ${svg(
        '0 0 1280 800',
        'mgs-svg-far',
        `<defs><linearGradient id="beatSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#180a33"/><stop offset=".55" stop-color="#34145e"/><stop offset="1" stop-color="#1a0d3c"/></linearGradient><linearGradient id="beatBeam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff4d8d" stop-opacity=".55"/><stop offset="1" stop-color="#ff4d8d" stop-opacity="0"/></linearGradient><linearGradient id="beatBeam2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#35e0ff" stop-opacity=".5"/><stop offset="1" stop-color="#35e0ff" stop-opacity="0"/></linearGradient></defs>
        <rect width="1280" height="800" fill="url(#beatSky)"/>
        <polygon points="210,0 290,0 570,560 330,560" fill="url(#beatBeam)" class="mgs-beam"/>
        <polygon points="1070,0 990,0 710,560 950,560" fill="url(#beatBeam2)" class="mgs-beam mgs-beam--rev"/>
        <polygon points="620,0 660,0 700,560 580,560" fill="url(#beatBeam)" opacity=".55" class="mgs-beam"/>
        <path d="M0 620 Q 640 560 1280 620 L 1280 800 L 0 800Z" fill="#10082a"/>
        <path d="M0 620 Q 640 560 1280 620" fill="none" stroke="#ff4d8d" stroke-width="5" opacity=".55" class="mgs-stage-edge"/>
        <g opacity=".9">${isoBlock(160, 470, 72, 28, 160, '#2b2258', '#171133', '#1f1842')}<circle cx="160" cy="372" r="34" fill="#0b071d" stroke="#ff4d8d" stroke-width="4"/><circle cx="160" cy="448" r="22" fill="#0b071d" stroke="#35e0ff" stroke-width="4"/><circle cx="160" cy="390" r="12" fill="#ff4d8d" opacity=".65" class="mgs-speaker"/></g>
        <g opacity=".9">${isoBlock(1120, 470, 72, 28, 160, '#2b2258', '#171133', '#1f1842')}<circle cx="1120" cy="372" r="34" fill="#0b071d" stroke="#35e0ff" stroke-width="4"/><circle cx="1120" cy="448" r="22" fill="#0b071d" stroke="#ff4d8d" stroke-width="4"/><circle cx="1120" cy="390" r="12" fill="#35e0ff" opacity=".65" class="mgs-speaker"/></g>
        <g class="mgs-music-notes"><g transform="translate(280 240)"><ellipse rx="15" ry="11" fill="#ffcb3d"/><rect x="11" y="-54" width="5" height="54" fill="#ffcb3d"/><path d="M16 -54 Q36 -44 30 -24" fill="none" stroke="#ffcb3d" stroke-width="5"/></g><g transform="translate(1010 210)"><ellipse rx="13" ry="10" fill="#35e0ff"/><rect x="9" y="-48" width="5" height="48" fill="#35e0ff"/><path d="M14 -48 Q32 -38 26 -20" fill="none" stroke="#35e0ff" stroke-width="5"/></g></g>
        ${bars.join('')}
        ${starField(40, 62, '#ffd6f2', 2)}`
      )}
      <div class="mgs-fx">${particles('twinkle', 22, ['#ffcb3d', '#ff4d8d', '#35e0ff'], 63, { ymin: 8, ymax: 84, sMin: 5, sMax: 12 })}</div>
      <div class="mgs-shade"></div>
    </div>`;
  };

  scenes.mole = function () {
    const flowers = [];
    const cols = ['#ff8fb3', '#ffd166', '#c4b5fd', '#7dd3fc'];
    const rnd = makeRng(71);
    for (let i = 0; i < 20; i++) {
      const x = f(30 + rnd() * 1220),
        y = f(610 + rnd() * 170);
      flowers.push(`<g transform="translate(${x} ${y}) scale(${f(0.7 + rnd() * 0.6)})"><path d="M0 18 Q4 4 0 -8" stroke="#2f7a4d" stroke-width="4" fill="none"/><circle cx="0" cy="-12" r="7" fill="${cols[i % cols.length]}"/><circle cx="-9" cy="-9" r="6" fill="${cols[i % cols.length]}"/><circle cx="9" cy="-9" r="6" fill="${cols[i % cols.length]}"/><circle cx="0" cy="-9" r="4" fill="#fff3b0"/></g>`);
    }
    return `<div class="mgs mgs--mole">
      <div class="mgs-bg"></div>
      ${svg(
        '0 0 1280 800',
        'mgs-svg-far',
        `<defs><linearGradient id="moleSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#175c8f"/><stop offset=".5" stop-color="#4aa3c7"/><stop offset="1" stop-color="#a7e0c2"/></linearGradient><linearGradient id="moleHill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#67c083"/><stop offset="1" stop-color="#2c7a53"/></linearGradient></defs>
        <rect width="1280" height="800" fill="url(#moleSky)"/>
        <circle cx="1080" cy="150" r="120" fill="#ffe9a8" opacity=".28" filter="blur(18px)"/>
        <circle cx="1080" cy="150" r="64" fill="#ffe9a8" opacity=".9"/>
        ${cloudField([[220, 150, 1.8, '#ffffff', 0.65, 40], [880, 110, 1.5, '#ffffff', 0.55, 46], [580, 200, 1.2, '#ffffff', 0.45, 34]])}
        <path d="M0 480 Q 220 360 480 460 T 900 440 T 1280 470 L1280 800 L0 800Z" fill="#7fc89b" opacity=".8"/>
        <path d="M0 560 Q 260 450 540 540 T 1000 520 T 1280 560 L1280 800 L0 800Z" fill="url(#moleHill)"/>
        <path d="M0 700 Q 320 610 640 690 T 1280 680 L1280 800 L0 800Z" fill="#235f45"/>
        <path d="M0 700 Q 320 610 640 690 T 1280 680" fill="none" stroke="#8ae0a8" stroke-width="4" opacity=".35"/>
        <g>${[0, 1, 2, 3, 4, 5].map((i) => `<g transform="translate(${f(100 + i * 216)} 610)"><rect x="-8" y="-74" width="16" height="84" rx="4" fill="#9a6b3f"/><polygon points="-8,-74 8,-74 3,-90 -3,-90" fill="#c48f58"/><rect x="-40" y="-44" width="80" height="10" rx="3" fill="#b07c4b" opacity=".85"/></g>`).join('')}</g>
        <g class="mgs-molehill"><ellipse cx="300" cy="730" rx="110" ry="38" fill="#5a3a27"/><ellipse cx="300" cy="714" rx="88" ry="28" fill="#8a5a37"/><ellipse cx="300" cy="714" rx="38" ry="13" fill="#1e130d"/></g>
        <g class="mgs-molehill mgs-delay"><ellipse cx="980" cy="740" rx="100" ry="34" fill="#5a3a27"/><ellipse cx="980" cy="726" rx="80" ry="25" fill="#8a5a37"/><ellipse cx="980" cy="726" rx="34" ry="12" fill="#1e130d"/></g>
        ${flowers.join('')}`
      )}
      <div class="mgs-fx">${particles('pill', 12, ['#fff8d6', '#ffe27a', '#ffb3d1'], 72, { ymin: 18, ymax: 80, sMin: 8, sMax: 16 })}${particles('twinkle', 12, ['#ffffff', '#ffe9a8'], 73, { ymin: 10, ymax: 70, sMin: 4, sMax: 8 })}</div>
      <div class="mgs-shade"></div>
    </div>`;
  };

  scenes.gesture = function () {
    return `<div class="mgs mgs--gesture">
      <div class="mgs-bg"></div>
      ${svg(
        '0 0 1280 800',
        'mgs-svg-far',
        `<defs><linearGradient id="gesSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1028"/><stop offset=".55" stop-color="#511a38"/><stop offset="1" stop-color="#22101f"/></linearGradient><linearGradient id="gesGate" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#c23d4c"/><stop offset="1" stop-color="#8a2636"/></linearGradient></defs>
        <rect width="1280" height="800" fill="url(#gesSky)"/>
        <circle cx="640" cy="350" r="300" fill="#ff8a5c" opacity=".14" filter="blur(36px)"/>
        <g class="mgs-torii">
          <rect x="230" y="150" width="48" height="480" rx="8" fill="url(#gesGate)"/><rect x="1002" y="150" width="48" height="480" rx="8" fill="url(#gesGate)"/>
          <path d="M160 150 Q 640 100 1120 150 L 1120 196 Q 640 146 160 196Z" fill="#d94c5c"/>
          <path d="M210 236 L 1070 236 L 1070 270 L 210 270Z" fill="#b13848"/>
          <path d="M160 150 Q 640 100 1120 150" fill="none" stroke="#ffd6a8" stroke-width="5" opacity=".4"/>
        </g>
        <path d="M0 640 H1280 V800 H0Z" fill="#160b19"/>
        <path d="M180 640 L 640 520 L 1100 640Z" fill="#3a1b2d" stroke="#7a3a4c" stroke-width="4"/>
        <path d="M 230 640 L 640 548 M 300 690 L 640 572 M 380 746 L 640 600 M 1030 640 L 640 548 M 960 690 L 640 572 M 880 746 L 640 600" stroke="#a85c6d" stroke-width="2" opacity=".4"/>
        <path d="M0 520 H 140 L 120 250 L 100 520 H 0Z" fill="#1b2f24" opacity=".85"/>
        <g stroke="#79c27a" stroke-width="12" opacity=".55"><path d="M 135 520 L 120 250" fill="none"/><path d="M 120 360 L 70 310" fill="none"/><path d="M 124 420 L 180 370" fill="none"/></g>
        <g class="mgs-lantern" style="transform-origin:300px 110px"><rect x="296" y="100" width="8" height="70" fill="#2a1420"/><ellipse cx="300" cy="210" rx="46" ry="54" fill="#ff7a59"/><ellipse cx="300" cy="210" rx="30" ry="38" fill="#ffd38a"/><rect x="272" y="156" width="56" height="10" rx="4" fill="#2a1420"/><rect x="272" y="252" width="56" height="10" rx="4" fill="#2a1420"/></g>
        <g class="mgs-lantern mgs-delay" style="transform-origin:980px 110px"><rect x="976" y="100" width="8" height="70" fill="#2a1420"/><ellipse cx="980" cy="210" rx="46" ry="54" fill="#ff7a59"/><ellipse cx="980" cy="210" rx="30" ry="38" fill="#ffd38a"/><rect x="952" y="156" width="56" height="10" rx="4" fill="#2a1420"/><rect x="952" y="252" width="56" height="10" rx="4" fill="#2a1420"/></g>
        <g opacity=".5" fill="#ffb7a8"><path d="M 760 330 l 26 0 l -8 -18 l 10 0 l -15 -22 l -15 22 l 10 0 z" class="mgs-arrow-float"/><path d="M 840 420 l 26 0 l -8 -18 l 10 0 l -15 -22 l -15 22 l 10 0 z" class="mgs-arrow-float mgs-delay"/></g>
        <g transform="translate(560 120)"><rect width="160" height="150" rx="6" fill="#f2e8d8" opacity=".85"/><rect x="14" y="16" width="132" height="14" rx="4" fill="#b13848"/><rect x="14" y="38" width="40" height="94" rx="3" fill="#2a1028"/><rect x="64" y="42" width="82" height="8" rx="3" fill="#6c4a4a"/><rect x="64" y="60" width="70" height="8" rx="3" fill="#6c4a4a"/><rect x="64" y="78" width="76" height="8" rx="3" fill="#6c4a4a"/><rect x="64" y="110" width="30" height="30" rx="4" fill="#b13848"/></g>`
      )}
      <div class="mgs-fx">${particles('petal', 22, ['#ffb3c1', '#ffd6a8', '#e8a0b8'], 81, { ymin: -6, ymax: 60 })}</div>
      <div class="mgs-shade"></div>
    </div>`;
  };

  scenes.catch = function () {
    let craters = '';
    const cr = [[610, 300, 28, 18], [670, 250, 16, 12], [590, 350, 14, 10], [700, 330, 18, 12]];
    craters = cr.map(([cx, cy, rx, ry]) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#c9b78a" opacity=".55"/>`).join('');
    const shooting = [
      `<g class="mgs-shoot"><line x1="150" y1="120" x2="330" y2="200" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/><line x1="150" y1="120" x2="250" y2="163" stroke="#ffffff" stroke-width="8" opacity=".25" stroke-linecap="round"/></g>`,
      `<g class="mgs-shoot mgs-delay2"><line x1="900" y1="80" x2="1060" y2="150" stroke="#bfe7ff" stroke-width="3" stroke-linecap="round"/><line x1="900" y1="80" x2="990" y2="119" stroke="#bfe7ff" stroke-width="8" opacity=".25" stroke-linecap="round"/></g>`,
    ].join('');
    return `<div class="mgs mgs--catch">
      <div class="mgs-bg"></div>
      ${svg(
        '0 0 1280 800',
        'mgs-svg-far',
        `<defs><linearGradient id="catSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050b2a"/><stop offset=".55" stop-color="#0f2458"/><stop offset="1" stop-color="#174068"/></linearGradient><radialGradient id="catMoon" cx=".42" cy=".35" r=".75"><stop offset="0" stop-color="#fff6d8"/><stop offset=".7" stop-color="#e9d09a"/><stop offset="1" stop-color="#b79862"/></radialGradient><radialGradient id="catAur" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#5eead4" stop-opacity=".35"/><stop offset="1" stop-color="#5eead4" stop-opacity="0"/></radialGradient></defs>
        <rect width="1280" height="800" fill="url(#catSky)"/>
        ${starField(150, 91, '#dbe7ff', 2.4)}
        <ellipse cx="240" cy="350" rx="470" ry="110" fill="url(#catAur)" transform="rotate(-14 240 350)"/>
        <ellipse cx="1040" cy="430" rx="430" ry="95" fill="url(#catAur)" opacity=".7" transform="rotate(10 1040 430)"/>
        <circle cx="640" cy="310" r="150" fill="#ffe9b0" opacity=".18" filter="blur(26px)"/>
        <circle cx="640" cy="310" r="102" fill="url(#catMoon)"/>
        ${craters}
        ${cloudField([[280, 300, 2.2, '#22386b', 0.65, 38], [1010, 260, 2.0, '#1d3263', 0.7, 44], [640, 470, 1.8, '#2c4b7a', 0.45, 34]])}
        <path d="M0 560 Q 240 420 470 560 Z" fill="#0c1738"/>
        <path d="M 1420 560 Q 960 420 760 560 Z" fill="#0c1738" transform="translate(-140 0)"/>
        <g class="mgs-observatory">
          <ellipse cx="250" cy="560" rx="120" ry="34" fill="#14224a"/>
          <path d="M150 560 A 100 96 0 0 1 350 560Z" fill="#c9d7ea"/>
          <path d="M250 464 L 250 560 L 350 560 Z" fill="#9fb4d0"/>
          <rect x="150" y="552" width="200" height="14" fill="#5b7396"/>
          <path d="M 300 520 L 386 440 L 404 456 L 320 540Z" fill="#e2cc98"/>
          <rect x="196" y="500" width="32" height="44" rx="4" fill="#18305d"/><circle cx="212" cy="520" r="8" fill="#ffd166" opacity=".7"/>
        </g>
        <path d="M0 620 Q 300 560 620 620 T 1280 600 L 1280 800 L0 800Z" fill="#0a142f"/>
        <path d="M0 680 Q 300 620 640 690 T 1280 670 L1280 800 L0 800Z" fill="#0b1a3d" stroke="#315084" stroke-width="3"/>
        ${shooting}`
      )}
      <div class="mgs-fx">${particles('sparkle', 18, ['#fff6d8', '#bfe7ff', '#ffe27a'], 92, { ymin: 6, ymax: 70, sMin: 7, sMax: 15 })}${particles('fallenstar', 7, ['#ffe9a8', '#ffd166', '#bfe7ff'], 93, { xmin: 8, xmax: 92, ymin: 12, ymax: 62, sMin: 10, sMax: 18 })}</div>
      <div class="mgs-shade"></div>
    </div>`;
  };

  scenes.bumper = function () {
    const rings = [150, 260, 380];
    return `<div class="mgs mgs--bumper">
      <div class="mgs-bg"></div>
      ${svg(
        '0 0 1280 800',
        'mgs-svg-far',
        `<defs><linearGradient id="bumSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#143a6b"/><stop offset=".45" stop-color="#3a6fa8"/><stop offset="1" stop-color="#89d3d6"/></linearGradient><radialGradient id="bumSun" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff3c4" stop-opacity=".7"/><stop offset="1" stop-color="#fff3c4" stop-opacity="0"/></radialGradient></defs>
        <rect width="1280" height="800" fill="url(#bumSky)"/>
        <circle cx="1000" cy="170" r="230" fill="url(#bumSun)"/>
        <circle cx="1000" cy="170" r="70" fill="#fff3c4" opacity=".6"/>
        ${cloudField([[220, 170, 2.0, '#ffffff', 0.5, 42], [760, 130, 1.6, '#ffffff', 0.4, 36]])}
        <path d="M0 520 Q 220 430 470 510 T 930 490 T 1280 520 L 1280 800 L0 800Z" fill="#8bd5d2" opacity=".55"/>
        <path d="${wavePath(610, 26, 140, 0)}" fill="none" stroke="#d8f8f4" stroke-width="5" opacity=".5" class="mgs-wave"/>
        <path d="${wavePath(660, 30, 160, 80)}" fill="none" stroke="#ffffff" stroke-width="4" opacity=".32" class="mgs-wave mgs-wave--rev"/>
        <path d="M0 700 Q 320 640 640 690 T 1280 680 L 1280 800 L 0 800Z" fill="#e7f8f4" opacity=".82"/>
        <g class="mgs-duck">
          <ellipse cx="960" cy="662" rx="78" ry="24" fill="#ffffff" opacity=".55"/>
          <path d="M 904 650 Q 900 610 944 602 Q 982 594 988 630 Q 1024 634 1016 656 Q 990 676 936 670 Q 910 666 904 650Z" fill="#ffd23f"/>
          <circle cx="946" cy="596" r="34" fill="#ffe17a"/>
          <circle cx="936" cy="588" r="5" fill="#2a1b10"/><path d="M 914 600 L 890 608 L 916 614Z" fill="#ff8a3d"/>
          <path d="M 930 618 Q 960 642 996 632" fill="none" stroke="#e0a91f" stroke-width="6" opacity=".6"/>
        </g>
        <g class="mgs-ripple"><ellipse cx="320" cy="700" rx="150" ry="44" fill="none" stroke="#ffffff" stroke-width="4" opacity=".5"/><ellipse cx="320" cy="700" rx="230" ry="68" fill="none" stroke="#ffffff" stroke-width="2" opacity=".3"/></g>`
      )}
      <div class="mgs-foam"></div>
      <div class="mgs-fx">${particles('bubble', 18, ['#ffffff', '#bfe9ff', '#e0d1ff', '#ffd1e8'], 102, { ymin: 10, ymax: 88, sMin: 10, sMax: 42 })}</div>
      <div class="mgs-shade"></div>
    </div>`;
  };

  scenes.brawl = function () {
    let segments = '';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      segments += `<line x1="${f(640 + Math.cos(a) * 310)}" y1="${f(520 + Math.sin(a) * 110)}" x2="${f(640 + Math.cos(a) * 344)}" y2="${f(520 + Math.sin(a) * 122)}" stroke="#ff4d8d" stroke-width="5" opacity=".35"/>`;
    }
    return `<div class="mgs mgs--brawl">
      <div class="mgs-bg"></div>
      ${svg(
        '0 0 1280 800',
        'mgs-svg-far',
        `<defs><linearGradient id="brSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#170a2c"/><stop offset=".55" stop-color="#31114f"/><stop offset="1" stop-color="#140b2c"/></linearGradient><radialGradient id="brCore" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ff4d8d" stop-opacity=".35"/><stop offset="1" stop-color="#ff4d8d" stop-opacity="0"/></radialGradient></defs>
        <rect width="1280" height="800" fill="url(#brSky)"/>
        <circle cx="640" cy="520" r="430" fill="url(#brCore)"/>
        <path d="M0 500 H1280 M0 500 V0 M1280 500 V0" stroke="none"/>
        <g opacity=".7"><path d="M 170 520 L 170 200 Q 170 130 240 130 L 360 130" fill="none" stroke="#35e0ff" stroke-width="6" opacity=".35"/><path d="M 1110 520 L 1110 200 Q 1110 130 1040 130 L 920 130" fill="none" stroke="#ff4d8d" stroke-width="6" opacity=".35"/></g>
        <g>${[0, 1, 2, 3, 4].map((i) => `<g transform="translate(${f(190 + i * 225)} ${f(150 + (i % 2) * 20)})"><circle r="7" fill="${i % 2 ? '#35e0ff' : '#ff4d8d'}" class="mgs-bulb" style="animation-delay:-${f(i * 0.3)}s"/><line x1="0" y1="0" x2="${f(-40 + i * 22)}" y2="270" stroke="${i % 2 ? '#35e0ff' : '#ff4d8d'}" stroke-width="3" opacity=".25"/></g>`).join('')}</g>
        <ellipse cx="640" cy="560" rx="360" ry="150" fill="rgba(10,6,26,.65)" stroke="#ff4d8d" stroke-width="6" opacity=".85"/>
        <ellipse cx="640" cy="548" rx="360" ry="140" fill="none" stroke="#ff9f6e" stroke-width="2" opacity=".4"/>
        ${segments}
        ${starField(44, 112, '#ffd6f2', 2)}
        <path d="M0 720 Q 640 650 1280 720 L1280 800 L0 800Z" fill="#0d0820"/>`
      )}
      <div class="mgs-speed-lines mgs-speed-lines--magenta"></div>
      <div class="mgs-fx">${particles('twinkle', 20, ['#ff4d8d', '#ffcb3d', '#35e0ff'], 113, { ymin: 8, ymax: 84, sMin: 5, sMax: 12 })}</div>
      <div class="mgs-shade"></div>
    </div>`;
  };

  scenes.flag = function () {
    return `<div class="mgs mgs--flag">
      <div class="mgs-bg"></div>
      ${svg(
        '0 0 1280 800',
        'mgs-svg-far',
        `<defs><linearGradient id="flSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#152a4a"/><stop offset=".45" stop-color="#b25a63"/><stop offset=".75" stop-color="#f2a65a"/><stop offset="1" stop-color="#2b4a66"/></linearGradient><linearGradient id="flSea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#224a63"/><stop offset="1" stop-color="#0d2238"/></linearGradient></defs>
        <rect width="1280" height="800" fill="url(#flSky)"/>
        <circle cx="860" cy="470" r="86" fill="#ffe1a1" opacity=".8"/>
        <circle cx="860" cy="470" r="150" fill="#ffd166" opacity=".2" filter="blur(22px)"/>
        ${cloudField([[240, 170, 2.0, '#ffe1d6', 0.5, 44], [1040, 140, 1.7, '#ffe1d6', 0.42, 38], [640, 250, 1.3, '#ffd6c2', 0.35, 30]])}
        <path d="M 880 600 H 1280 V 800 H 860Z" fill="url(#flSea)"/>
        <path d="${wavePath(620, 12, 110, 0)}" fill="none" stroke="#ffe1a1" stroke-width="3" opacity=".45"/>
        <path d="${wavePath(680, 15, 130, 60)}" fill="none" stroke="#9fd8ff" stroke-width="3" opacity=".35" class="mgs-wave"/>
        <g class="mgs-lighthouse">
          <path d="M 160 590 L 196 330 L 244 330 L 280 590Z" fill="#e9e2d0"/>
          <path d="M 174 500 L 266 500 L 258 450 L 182 450Z" fill="#c85a5a"/>
          <path d="M 186 410 L 254 410 L 248 370 L 192 370Z" fill="#c85a5a"/>
          <rect x="192" y="292" width="56" height="38" rx="4" fill="#2c3a55"/><rect x="200" y="298" width="40" height="26" rx="3" fill="#ffe9a8" class="mgs-lamp"/>
          <path d="M 190 292 L 220 260 L 250 292Z" fill="#c85a5a"/>
          <polygon points="224,305 660,200 660,330" fill="#ffe9a8" opacity=".18" class="mgs-beam mgs-beam--lighthouse"/>
        </g>
        <g class="mgs-ship"><path d="M 470 588 Q 560 630 660 588 L 640 624 Q 560 650 490 624Z" fill="#1b3350"/><rect x="556" y="430" width="8" height="164" fill="#6b4a36"/><path d="M 564 448 Q 640 470 600 520 Q 570 494 564 486Z" fill="#f5e6d0" opacity=".7" class="mgs-sail"/></g>
        <g class="mgs-gulls" fill="none" stroke="#fff3e0" stroke-width="3" stroke-linecap="round" opacity=".8"><path d="M 330 210 q 16 -18 30 0 q 14 -18 30 0"/><path d="M 1010 300 q 12 -14 24 0 q 12 -14 24 0"/></g>
        <path d="M0 650 H1280 V800 H0Z" fill="#102133"/>
        <path d="M0 650 H1280 M0 700 H1280 M0 760 H1280 M160 650 L 40 800 M420 650 L 350 800 M640 650 L 640 800 M860 650 L 930 800 M1120 650 L 1240 800" stroke="#3a5a74" stroke-width="2" opacity=".55"/>`
      )}
      <div class="mgs-flagpole mgs-flagpole--l"><span class="mgs-fcloth mgs-fcloth--red"></span></div>
      <div class="mgs-flagpole mgs-flagpole--r"><span class="mgs-fcloth mgs-fcloth--blue"></span></div>
      <div class="mgs-fx">${particles('twinkle', 14, ['#ffe9a8', '#9fd8ff'], 122, { ymin: 10, ymax: 80, sMin: 4, sMax: 8 })}</div>
      <div class="mgs-shade"></div>
    </div>`;
  };

  scenes.potato = function () {
    return `<div class="mgs mgs--potato">
      <div class="mgs-bg"></div>
      ${svg(
        '0 0 1280 800',
        'mgs-svg-far',
        `<defs><linearGradient id="potSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d1634"/><stop offset=".5" stop-color="#4b2a4e"/><stop offset="1" stop-color="#1c1829"/></linearGradient><radialGradient id="potFire" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffb347" stop-opacity=".6"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient></defs>
        <rect width="1280" height="800" fill="url(#potSky)"/>
        ${starField(70, 131, '#ffe9c4', 2)}
        <circle cx="1020" cy="170" r="68" fill="#ffe9c4" opacity=".8"/>
        <circle cx="1020" cy="170" r="130" fill="#ffe9c4" opacity=".14" filter="blur(18px)"/>
        <path d="M0 500 L 100 360 L 190 500 L 300 390 L 420 500 L 560 380 L 690 500 L 820 400 L 950 500 L 1080 370 L 1200 500 L 1280 440 L 1280 800 L0 800Z" fill="#121528"/>
        <path d="M0 560 L 120 470 L 240 560 L 390 460 L 520 560 L 700 480 L 840 560 L 1010 460 L 1160 560 L 1280 510 L 1280 800 L0 800Z" fill="#0f1f29"/>
        <ellipse cx="640" cy="680" rx="330" ry="90" fill="url(#potFire)"/>
        <ellipse cx="640" cy="672" rx="190" ry="54" fill="#2b1a16" stroke="#6c4430" stroke-width="6"/>
        <ellipse cx="640" cy="660" rx="150" ry="38" fill="#3f241d"/>
        <g transform="translate(540 650) rotate(-14)"><rect x="-90" y="-18" width="180" height="36" rx="16" fill="#6b3f2a"/><path d="M-80 -14 L 76 -14" stroke="#a86a44" stroke-width="5" opacity=".6"/><ellipse cx="-84" cy="0" rx="14" ry="18" fill="#8a5438"/></g>
        <g transform="translate(742 650) rotate(16)"><rect x="-90" y="-18" width="180" height="36" rx="16" fill="#58321f"/><path d="M-76 -14 L 80 -14" stroke="#8a5438" stroke-width="5" opacity=".5"/><ellipse cx="84" cy="0" rx="14" ry="18" fill="#74452e"/></g>
        ${flame(640, 646, 2.2, 'mgs-flame')}
        ${flame(600, 652, 1.3, 'mgs-flame mgs-flame--sm')}
        ${flame(686, 652, 1.4, 'mgs-flame mgs-flame--sm mgs-delay')}
        <g class="mgs-smoke"><circle cx="640" cy="470" r="20" fill="#b9a8b5" opacity=".28"/><circle cx="666" cy="420" r="28" fill="#b9a8b5" opacity=".2"/><circle cx="616" cy="382" r="34" fill="#b9a8b5" opacity=".14"/></g>
        <g transform="translate(260 700)"><path d="M -90 20 L 90 20 L 70 -80 L -70 -80Z" fill="#3a7a5c" opacity=".6"/><path d="M -70 -80 L -30 -150 L 30 -150 L 70 -80Z" fill="#2d634c" opacity=".6"/></g>
        <g transform="translate(1020 710)"><ellipse cx="0" cy="10" rx="90" ry="26" fill="#7a4b2c"/><ellipse cx="0" cy="0" rx="72" ry="20" fill="#b07845"/><ellipse cx="-34" cy="-4" rx="22" ry="10" fill="#d6a86a" opacity=".7"/><ellipse cx="22" cy="4" rx="26" ry="11" fill="#c28a54"/></g>`
      )}
      <div class="mgs-checkbeam"></div>
      <div class="mgs-fx">${particles('ember', 22, ['#ffb347', '#ffe27a', '#ff8a5c'], 132, { ymin: 32, ymax: 96, sMin: 4, sMax: 9 })}</div>
      <div class="mgs-shade"></div>
    </div>`;
  };

  scenes.tipsy = function () {
    let planks = '';
    for (let i = 0; i < 10; i++) {
      planks += `<path d="M 0 ${f(640 + i * 26)} H 1280" stroke="#6e4b2c" stroke-width="2" opacity=".55"/><path d="M ${f(i * 160 - 30)} 640 L ${f(i * 190 - 180)} 800" stroke="#5a3c22" stroke-width="2" opacity=".45"/>`;
    }
    return `<div class="mgs mgs--tipsy">
      <div class="mgs-bg"></div>
      ${svg(
        '0 0 1280 800',
        'mgs-svg-far',
        `<defs><linearGradient id="tipW" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#180f22"/><stop offset=".55" stop-color="#3a2430"/><stop offset="1" stop-color="#1a1224"/></linearGradient></defs>
        <rect width="1280" height="800" fill="url(#tipW)"/>
        <path d="M0 0 H1280 V 120 Q 640 70 0 120Z" fill="#2a1726"/>
        <path d="M 280 110 H 280 V 420 M 1000 110 V 420" stroke="#5c3a2a" stroke-width="18"/>
        <rect x="280" y="390" width="720" height="30" fill="#5c3a2a"/>
        <g class="mgs-porthole">
          <circle cx="640" cy="300" r="150" fill="#2b1a28" stroke="#c69a5c" stroke-width="18"/>
          <circle cx="640" cy="300" r="132" fill="#0f1c3a"/>
          ${starField(30, 141, '#ffe9a8', 1.8).replace(/cx="([^"]+)"/g, (m, v, i) => m)}
          <circle cx="696" cy="250" r="42" fill="#ffe9c4" opacity=".85"/>
          <path d="${wavePath(340, 12, 90, 0)}" fill="none" stroke="#7fd6e0" stroke-width="5" opacity=".65"/>
          <path d="${wavePath(380, 14, 100, 40)}" fill="none" stroke="#4f93b8" stroke-width="4" opacity=".55"/>
        </g>
        <path d="M0 560 H 1280 V800 H0Z" fill="#24141f"/>
        ${planks}
        <g class="mgs-barrel">${isoCyl(150, 520, 64, 22, 110, '#b98546', '#7a512c', '#d6a86a')}<path d="M 86 560 Q 150 590 214 560 M 86 600 Q 150 630 214 600" fill="none" stroke="#4a2e18" stroke-width="7"/></g>
        <g class="mgs-barrel mgs-delay">${isoCyl(1120, 530, 64, 22, 110, '#b98546', '#7a512c', '#d6a86a')}<path d="M 1056 570 Q 1120 600 1184 570 M 1056 610 Q 1120 640 1184 610" fill="none" stroke="#4a2e18" stroke-width="7"/></g>
        <g class="mgs-mug">${isoCyl(310, 700, 30, 10, 50, '#f2e8d8', '#c9b79b', '#ffffff')}</g>
        <g class="mgs-lantern mgs-lantern--warm" style="transform-origin:370px 400px"><rect x="366" y="400" width="8" height="36" fill="#2a1726"/><ellipse cx="370" cy="470" rx="34" ry="40" fill="#ffc46b"/><ellipse cx="370" cy="470" rx="20" ry="26" fill="#fff0b8"/></g>
        <g class="mgs-lantern mgs-lantern--warm mgs-delay" style="transform-origin:910px 400px"><rect x="906" y="400" width="8" height="36" fill="#2a1726"/><ellipse cx="910" cy="470" rx="34" ry="40" fill="#ffc46b"/><ellipse cx="910" cy="470" rx="20" ry="26" fill="#fff0b8"/></g>`
      )}
      <div class="mgs-fx">${particles('twinkle', 16, ['#ffe2a8', '#ffc46b', '#7fd6e0'], 142, { ymin: 12, ymax: 82, sMin: 5, sMax: 10 })}</div>
      <div class="mgs-shade"></div>
    </div>`;
  };

  scenes.bag = function () {
    let coins = '';
    const rnd = makeRng(151);
    for (let i = 0; i < 26; i++) {
      const x = f(880 + rnd() * 360),
        y = f(620 + rnd() * 150);
      coins += `<ellipse cx="${x}" cy="${y}" rx="16" ry="7" fill="${i % 3 ? '#ffd166' : '#f2a65a'}" stroke="#a26a1f" stroke-width="2"/><ellipse cx="${f(x - 3)}" cy="${f(y - 2)}" rx="9" ry="3" fill="#fff3c4" opacity=".35"/>`;
    }
    let stal = '';
    for (let i = 0; i < 9; i++) {
      const x = 60 + i * 145;
      stal += `<polygon points="${x - 24},0 ${x + 24},0 ${x + (i % 2 ? 6 : -5)},${f(70 + (i % 3) * 45)}" fill="#1b1a33" stroke="#3a3566" stroke-width="2"/>`;
    }
    const piles = [];
    for (let i = 0; i < 4; i++) {
      const x = 960 + (i % 2) * 120;
      const y = 690 - Math.floor(i / 2) * 44;
      piles.push(`<ellipse cx="${x}" cy="${y}" rx="80" ry="26" fill="#b88222"/><ellipse cx="${x}" cy="${y - 10}" rx="62" ry="20" fill="#ffd166"/><ellipse cx="${x - 12}" cy="${y - 16}" rx="24" ry="7" fill="#fff3c4" opacity=".45"/>`);
    }
    return `<div class="mgs mgs--bag">
      <div class="mgs-bg"></div>
      ${svg(
        '0 0 1280 800',
        'mgs-svg-far',
        `<defs><linearGradient id="bagBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1026"/><stop offset=".55" stop-color="#191a3a"/><stop offset="1" stop-color="#0e0a1f"/></linearGradient><radialGradient id="bagGold" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffd166" stop-opacity=".42"/><stop offset="1" stop-color="#ffd166" stop-opacity="0"/></radialGradient></defs>
        <rect width="1280" height="800" fill="url(#bagBg)"/>
        ${stal}
        <path d="M0 0 V620 H 1280 V 0" fill="#0d0c22" opacity=".55"/>
        <path d="M 40 180 L 90 620 L 150 620 L 130 180Z" fill="#1c1b3a" stroke="#3f3a6a" stroke-width="3"/>
        <path d="M 1240 160 L 1190 620 L 1130 620 L 1150 160Z" fill="#1c1b3a" stroke="#3f3a6a" stroke-width="3"/>
        <circle cx="310" cy="300" r="170" fill="url(#bagGold)"/>
        <g class="mgs-torch"><rect x="296" y="250" width="12" height="120" rx="4" fill="#5c3a22"/><path d="M 272 250 L 332 250 L 320 280 L 284 280Z" fill="#3a2a1a"/>${flame(302, 248, 1.2, 'mgs-flame mgs-flame--sm')}</g>
        <g class="mgs-torch mgs-delay"><rect x="976" y="260" width="12" height="120" rx="4" fill="#5c3a22"/><path d="M 952 260 L 1012 260 L 1000 290 L 964 290Z" fill="#3a2a1a"/>${flame(982, 258, 1.2, 'mgs-flame mgs-flame--sm')}</g>
        <ellipse cx="640" cy="620" rx="520" ry="120" fill="#0f0c22"/>
        <path d="M 0 620 Q 640 580 1280 620 L 1280 800 L 0 800Z" fill="#14102a" stroke="#4a3e6a" stroke-width="3"/>
        ${piles.join('')}
        ${coins}
        <g class="mgs-chest"><path d="M 860 720 L 860 660 Q 860 600 940 600 Q 1020 600 1020 660 L 1020 720Z" fill="#6b4324"/><path d="M 850 668 Q 940 620 1030 668 L 1020 700 Q 940 662 860 700Z" fill="#8a5a30"/><rect x="938" y="650" width="28" height="32" rx="4" fill="#ffd166" stroke="#8a5a1f" stroke-width="3"/><path d="M 860 668 V 720 M 1020 668 V 720" stroke="#c69a5c" stroke-width="8"/></g>
        <path d="M 520 620 Q 640 540 760 620 L 740 700 L 540 700Z" fill="#0d0b20" opacity=".65"/>`
      )}
      <div class="mgs-fx">${particles('sparkle', 20, ['#ffd166', '#fff3c4', '#f2a65a'], 152, { ymin: 20, ymax: 88, sMin: 6, sMax: 13 })}${particles('ember', 10, ['#ffb347', '#ff8a5c'], 153, { ymin: 30, ymax: 60, sMin: 4, sMax: 7 })}</div>
      <div class="mgs-shade"></div>
    </div>`;
  };

  scenes.tug = function () {
    let planks = '';
    for (let i = 0; i < 12; i++) {
      planks += `<path d="M ${f(360 + i * 52)} 600 L ${f(120 + i * 96)} 800" stroke="#5b3b26" stroke-width="2" opacity=".55"/>`;
    }
    return `<div class="mgs mgs--tug">
      <div class="mgs-bg"></div>
      ${svg(
        '0 0 1280 800',
        'mgs-svg-far',
        `<defs><linearGradient id="tugSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#10284a"/><stop offset=".42" stop-color="#5b4a7a"/><stop offset=".68" stop-color="#e2866e"/><stop offset="1" stop-color="#1d3654"/></linearGradient><linearGradient id="tugSea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#254c66"/><stop offset="1" stop-color="#0c2035"/></linearGradient></defs>
        <rect width="1280" height="800" fill="url(#tugSky)"/>
        <circle cx="640" cy="490" r="76" fill="#ffe1a1" opacity=".88"/>
        <circle cx="640" cy="490" r="160" fill="#ffb88a" opacity=".22" filter="blur(24px)"/>
        ${cloudField([[230, 160, 2.0, '#ffe1d6', 0.5, 40], [1030, 190, 1.8, '#ffe1d6', 0.45, 46]])}
        <path d="M0 570 H1280 V800 H0Z" fill="url(#tugSea)"/>
        <path d="${wavePath(610, 14, 120, 0)}" fill="none" stroke="#ffe9c4" stroke-width="3" opacity=".45"/>
        <path d="${wavePath(670, 18, 140, 60)}" fill="none" stroke="#8fd8e8" stroke-width="4" opacity=".4" class="mgs-wave"/>
        <g class="mgs-ship mgs-ship--tug">
          <path d="M 60 570 Q 160 610 280 570 L 250 604 Q 160 626 90 604Z" fill="#1a2a44"/>
          <rect x="158" y="360" width="10" height="212" fill="#6b4a36"/>
          <path d="M 168 380 Q 270 400 220 470 Q 188 442 168 430Z" fill="#f5e6d0" opacity=".65" class="mgs-sail"/>
          <path d="M 158 400 Q 90 420 110 470 Q 138 444 158 438Z" fill="#f5e6d0" opacity=".5"/>
        </g>
        <g class="mgs-gulls" fill="none" stroke="#ffe9d6" stroke-width="3" stroke-linecap="round" opacity=".8"><path d="M 360 250 q 14 -16 28 0 q 14 -16 28 0"/><path d="M 920 220 q 12 -14 24 0 q 12 -14 24 0"/></g>
        <path d="M 320 620 L 400 800 L 1180 800 L 960 620Z" fill="#5a3c28"/>
        <path d="M 320 620 L 960 620 L 1180 800 L 400 800Z" fill="#7a5236"/>
        <path d="M 320 620 L 960 620 L 1180 800 L 400 800Z" fill="none" stroke="#b07c4b" stroke-width="4"/>
        ${planks}
        <g>${[0, 1, 2, 3].map((i) => `<g transform="translate(${f(380 + i * 180)} 644)"><rect x="-8" y="-42" width="16" height="46" rx="4" fill="#6b4324"/><ellipse cx="0" cy="-42" rx="13" ry="6" fill="#b07c4b"/></g>`).join('')}</g>
        <g class="mgs-rope"><path d="M 340 650 Q 640 700 1000 650" fill="none" stroke="#e6c078" stroke-width="10" stroke-linecap="round"/><path d="M 340 650 Q 640 700 1000 650" fill="none" stroke="#8a6230" stroke-width="3" stroke-dasharray="14 12"/>`
      )}
      <div class="mgs-fx">${particles('twinkle', 14, ['#ffe9c4', '#8fd8e8'], 162, { ymin: 10, ymax: 78, sMin: 4, sMax: 9 })}</div>
      <div class="mgs-shade"></div>
    </div>`;
  };

  scenes.bulb = function () {
    const ghosts = [
      [190, 320, 1.0],
      [1070, 280, 1.2],
      [910, 380, 0.75],
    ];
    const ghostMarkup = ghosts
      .map(
        ([x, y, s], i) =>
          `<g transform="translate(${x} ${y}) scale(${s})"><g class="mgs-ghost" style="animation-delay:-${f(i * 1.3)}s"><path d="M -44 40 Q -48 -28 0 -44 Q 48 -28 44 40 L 32 30 L 22 42 L 10 30 L 0 42 L -12 30 L -24 42 L -36 30Z" fill="#d9f4ff" opacity=".55"/><ellipse cx="-14" cy="-10" rx="7" ry="10" fill="#12203c"/><ellipse cx="14" cy="-10" rx="7" ry="10" fill="#12203c"/><ellipse cx="0" cy="10" rx="10" ry="7" fill="#9fd8ff" opacity=".7"/></g></g>`
      )
      .join('');
    let candles = '';
    for (let i = 0; i < 6; i++) {
      const x = 110 + i * 212;
      candles += `<g class="mgs-candle" style="animation-delay:-${f(i * 0.4)}s"><rect x="${x - 5}" y="552" width="10" height="40" fill="#d9d2c0"/><ellipse cx="${x}" cy="550" rx="7" ry="12" fill="#ffd166"/><ellipse cx="${x}" cy="548" rx="3" ry="7" fill="#fff3c4"/></g>`;
    }
    let bats = '';
    const rnd = makeRng(171);
    for (let i = 0; i < 5; i++) {
      const x = f(180 + rnd() * 920),
        y = f(140 + rnd() * 240),
        s = f(0.6 + rnd() * 0.5);
      bats += `<g class="mgs-bat" transform="translate(${x} ${y}) scale(${s})" style="animation-delay:-${f(rnd() * 2.4)}s"><path d="M0 0 Q -18 -18 -36 -8 Q -24 -8 -22 4 Q -12 -2 0 8 Q 12 -2 22 4 Q 24 -8 36 -8 Q 18 -18 0 0Z" fill="#1b1733"/></g>`;
    }
    return `<div class="mgs mgs--bulb">
      <div class="mgs-bg"></div>
      ${svg(
        '0 0 1280 800',
        'mgs-svg-far',
        `<defs><linearGradient id="bulHb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c1228"/><stop offset=".55" stop-color="#1b2346"/><stop offset="1" stop-color="#0e152c"/></linearGradient><radialGradient id="bulLight" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#9fd8ff" stop-opacity=".35"/><stop offset="1" stop-color="#9fd8ff" stop-opacity="0"/></radialGradient></defs>
        <rect width="1280" height="800" fill="url(#bulHb)"/>
        <circle cx="640" cy="380" r="360" fill="url(#bulLight)"/>
        <path d="M 0 620 H 1280 V 800 H 0Z" fill="#0b1024"/>
        <path d="M0 620 H1280 M0 676 H1280 M0 752 H1280 M160 620 L 40 800 M420 620 L 360 800 M640 620 L 640 800 M860 620 L 920 800 M1120 620 L 1240 800" stroke="#3b4d80" stroke-width="2" opacity=".5"/>
        <path d="M 220 620 V 240 Q 220 140 320 140 L 380 140 M 1060 620 V 240 Q 1060 140 960 140 L 900 140" fill="none" stroke="#34466f" stroke-width="10"/>
        <g class="mgs-portrait"><rect x="300" y="250" width="128" height="158" rx="10" fill="#2b335a" stroke="#c69a5c" stroke-width="8"/><ellipse cx="364" cy="310" rx="34" ry="40" fill="#4b5a8a"/><ellipse cx="352" cy="304" rx="6" ry="7" fill="#ffd166"/><ellipse cx="376" cy="304" rx="6" ry="7" fill="#ffd166"/><path d="M 330 414 Q 364 370 398 414Z" fill="#4b5a8a"/></g>
        <g class="mgs-portrait mgs-delay"><rect x="850" y="250" width="128" height="158" rx="10" fill="#2b335a" stroke="#c69a5c" stroke-width="8"/><ellipse cx="914" cy="310" rx="34" ry="40" fill="#4b5a8a"/><ellipse cx="902" cy="304" rx="6" ry="7" fill="#ffd166"/><ellipse cx="926" cy="304" rx="6" ry="7" fill="#ffd166"/><path d="M 880 414 Q 914 370 948 414Z" fill="#4b5a8a"/></g>
        <g class="mgs-candlehold">${candles}</g>
        ${bats}
        <path d="M 600 80 L 570 200 L 630 186 L 608 330 L 690 170 L 640 182 L 680 80Z" fill="#d9f4ff" opacity=".7" class="mgs-bolt"/>
        ${ghostMarkup}
        <g stroke="#9fb4d8" stroke-width="2" opacity=".35"><path d="M 220 140 L 320 260 M 240 140 L 340 260 M 260 140 L 360 260"/></g>`
      )}
      <div class="mgs-fx">${particles('twinkle', 18, ['#9fd8ff', '#d9f4ff', '#ffe9a8'], 172, { ymin: 10, ymax: 82, sMin: 5, sMax: 11 })}</div>
      <div class="mgs-shade"></div>
    </div>`;
  };

  scenes.rocket = function () {
    return `<div class="mgs mgs--rocket">
      <div class="mgs-bg"></div>
      ${svg(
        '0 0 1280 800',
        'mgs-svg-far',
        `<defs><linearGradient id="rockSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#040817"/><stop offset=".6" stop-color="#111b46"/><stop offset="1" stop-color="#1b2a5c"/></linearGradient><radialGradient id="rockPlanet" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffd6a8"/><stop offset=".6" stop-color="#e8708d"/><stop offset="1" stop-color="#5b2a6e"/></radialGradient></defs>
        <rect width="1280" height="800" fill="url(#rockSky)"/>
        ${starField(150, 181, '#e6ecff', 2.3)}
        <g class="mgs-planet"><circle cx="180" cy="190" r="92" fill="url(#rockPlanet)"/><ellipse cx="180" cy="190" rx="150" ry="34" fill="none" stroke="#ffd6a8" stroke-width="8" opacity=".55" transform="rotate(-18 180 190)"/></g>
        <circle cx="1050" cy="160" r="54" fill="#dbe7ff" opacity=".8"/><circle cx="1072" cy="148" r="46" fill="#0a1230" opacity=".95"/>
        <path d="M0 580 Q 300 520 640 580 T 1280 560 L1280 800 L0 800Z" fill="#0b132e"/>
        <g class="mgs-gantry">
          <path d="M 340 580 L 390 250 M 400 580 L 390 250" stroke="#4b5b9c" stroke-width="8"/>
          <path d="M 340 500 L 400 460 M 345 420 L 397 390 M 350 340 L 394 315 M 390 250 L 650 250" stroke="#4b5b9c" stroke-width="5" opacity=".8"/>
          <path d="M 1000 580 L 950 270 M 940 580 L 950 270 M 950 270 L 700 270" stroke="#4b5b9c" stroke-width="8"/>
          <path d="M 1000 500 L 942 468 M 990 420 L 946 392 M 980 350 L 952 330" stroke="#4b5b9c" stroke-width="5" opacity=".8"/>
        </g>
        <g class="mgs-rocket-big">
          <ellipse cx="640" cy="586" rx="150" ry="34" fill="rgba(0,0,0,.35)"/>
          <path d="M 592 560 L 592 350 Q 592 250 640 205 Q 688 250 688 350 L 688 560Z" fill="#e9edf8"/>
          <path d="M 640 205 Q 688 250 688 350 L 688 560 L 640 560Z" fill="#bfc9e2"/>
          <path d="M 640 205 Q 612 250 608 322 L 640 310Z" fill="#e86a6a"/>
          <path d="M 592 470 L 540 560 L 592 560Z" fill="#e86a6a"/><path d="M 688 470 L 740 560 L 688 560Z" fill="#c95252"/>
          <circle cx="640" cy="378" r="28" fill="#1b2a5c" stroke="#8fb4d6" stroke-width="6"/><circle cx="632" cy="370" r="8" fill="#bfe7ff" opacity=".6"/>
          <rect x="602" y="520" width="76" height="40" rx="6" fill="#f2a65a" opacity=".8"/>
          <path d="M 612 568 L 640 640 L 668 568Z" fill="#ffb347" opacity=".85" class="mgs-exhaust"/><path d="M 626 568 L 640 610 L 654 568Z" fill="#fff3c4" class="mgs-exhaust"/>
        </g>
        <ellipse cx="640" cy="632" rx="280" ry="48" fill="#23346a" opacity=".55"/>
        ${isoBlock(870, 660, 76, 28, 90, '#23346a', '#141d44', '#1d2a5c')}
        <path d="M 900 590 Q 990 560 1070 590 Q 1000 616 900 606Z" fill="#c7d6ee" opacity=".2" class="mgs-beam"/>
        <path d="M0 700 H1280 M0 760 H1280 M160 700 L 60 800 M440 700 L 380 800 M640 700 L 640 800 M840 700 L 900 800 M1120 700 L 1220 800" stroke="#34457e" stroke-width="2" opacity=".5"/>`
      )}
      <div class="mgs-fx">${particles('sparkle', 20, ['#dbe7ff', '#ffd6a8', '#9fd8ff'], 182, { ymin: 6, ymax: 72, sMin: 5, sMax: 12 })}</div>
      <div class="mgs-shade"></div>
    </div>`;
  };

  scenes.relay = function () {
    let crowd = '';
    const rnd = makeRng(191);
    for (let i = 0; i < 48; i++) {
      const x = f(30 + i * 26 + rnd() * 10),
        y = f(170 + rnd() * 70),
        c = ['#ffcb3d', '#35e0ff', '#ff4d8d', '#9b7bff', '#4ade80'][i % 5];
      crowd += `<circle cx="${x}" cy="${y}" r="${f(5 + rnd() * 4)}" fill="${c}" opacity="${f(0.3 + rnd() * 0.5)}" class="mgs-crowd" style="animation-delay:-${f(rnd() * 2)}s"/>`;
    }
    return `<div class="mgs mgs--relay">
      <div class="mgs-bg"></div>
      ${svg(
        '0 0 1280 800',
        'mgs-svg-far',
        `<defs><linearGradient id="relSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#070c24"/><stop offset=".5" stop-color="#132052"/><stop offset="1" stop-color="#0e1735"/></linearGradient><linearGradient id="relTrack" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22346e"/><stop offset="1" stop-color="#7a3d52"/></linearGradient></defs>
        <rect width="1280" height="800" fill="url(#relSky)"/>
        ${starField(80, 192, '#dbe7ff', 2)}
        <g class="mgs-flood"><rect x="76" y="190" width="16" height="320" fill="#37477e"/><rect x="40" y="150" width="88" height="46" rx="8" fill="#4c5b9c"/><circle cx="64" cy="174" r="11" fill="#fff3c4"/><circle cx="104" cy="174" r="11" fill="#fff3c4"/><polygon points="110,174 470,520 300,560" fill="#ffe9a8" opacity=".14" class="mgs-beam"/></g>
        <g class="mgs-flood mgs-delay"><rect x="1188" y="190" width="16" height="320" fill="#37477e"/><rect x="1152" y="150" width="88" height="46" rx="8" fill="#4c5b9c"/><circle cx="1176" cy="174" r="11" fill="#fff3c4"/><circle cx="1216" cy="174" r="11" fill="#fff3c4"/><polygon points="1170,174 810,520 980,560" fill="#ffe9a8" opacity=".14" class="mgs-beam"/></g>
        <path d="M0 300 Q 320 250 640 292 T 1280 280 L 1280 360 Q 960 320 640 350 T 0 350Z" fill="#101b42"/>
        ${crowd}
        <path d="M0 600 Q 320 470 640 500 T 1280 600 L1280 800 L0 800Z" fill="url(#relTrack)"/>
        <path d="M0 600 Q 320 470 640 500 T 1280 600" fill="none" stroke="#ffd166" stroke-width="5" opacity=".55"/>
        <path d="M 0 660 Q 360 520 640 540 T 1280 660" fill="none" stroke="#ffffff" stroke-width="3" opacity=".45" stroke-dasharray="24 22" class="mgs-dash-flow"/>
        <path d="M 0 722 Q 380 580 640 600 T 1280 722" fill="none" stroke="#ffffff" stroke-width="3" opacity=".32" stroke-dasharray="24 22" class="mgs-dash-flow"/>
        <path d="M 0 782 Q 360 650 640 660 T 1280 782" fill="none" stroke="#ffffff" stroke-width="3" opacity=".25" stroke-dasharray="24 22" class="mgs-dash-flow"/>
        <g class="mgs-finish-arch"><path d="M 640 250 V 520 M 590 250 H 690" stroke="#ffcb3d" stroke-width="8"/><path d="M 600 250 Q 640 290 680 250" fill="none" stroke="#ffcb3d" stroke-width="5"/><rect x="570" y="250" width="140" height="26" rx="6" fill="#ffcb3d"/></g>`
      )}
      <div class="mgs-fx">${particles('confetti', 18, ['#ffcb3d', '#35e0ff', '#ff4d8d', '#ffffff'], 193, { ymin: -8, ymax: 45 })}</div>
      <div class="mgs-shade"></div>
    </div>`;
  };

  scenes.ghost = function () {
    let doorsL = '',
      doorsR = '';
    for (let i = 0; i < 3; i++) {
      const t = i / 3;
      const sL = 0.55 + t * 0.55;
      const xL = 80 + i * 100;
      const yL = 420 - i * 48;
      const wL = 74 * sL,
        hL = 156 * sL;
      doorsL += `<g transform="translate(${f(xL)} ${f(yL)}) scale(${f(sL)})"><rect width="88" height="176" rx="8" fill="#2c2352" stroke="#7a5c9c" stroke-width="5"/><rect x="10" y="10" width="68" height="156" rx="5" fill="#191433"/><circle cx="68" cy="92" r="6" fill="#f0c97a"/><text x="44" y="34" font-size="16" font-weight="900" fill="#b9a8d8" text-anchor="middle">?</text></g>`;
      const sR = 0.55 + t * 0.55;
      const xR = 1200 - i * 100 - 88 * sR;
      const yR = 420 - i * 48;
      doorsR += `<g transform="translate(${f(xR)} ${f(yR)}) scale(${f(sR)})"><rect width="88" height="176" rx="8" fill="#2c2352" stroke="#7a5c9c" stroke-width="5"/><rect x="10" y="10" width="68" height="156" rx="5" fill="#191433"/><circle cx="20" cy="92" r="6" fill="#f0c97a"/><text x="44" y="34" font-size="16" font-weight="900" fill="#b9a8d8" text-anchor="middle">?</text></g>`;
    }
    return `<div class="mgs mgs--ghost">
      <div class="mgs-bg"></div>
      ${svg(
        '0 0 1280 800',
        'mgs-svg-far',
        `<defs><linearGradient id="ghSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#080b22"/><stop offset=".55" stop-color="#181f47"/><stop offset="1" stop-color="#0e122a"/></linearGradient><radialGradient id="ghMist" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#9b7bff" stop-opacity=".28"/><stop offset="1" stop-color="#9b7bff" stop-opacity="0"/></radialGradient></defs>
        <rect width="1280" height="800" fill="url(#ghSky)"/>
        <circle cx="640" cy="360" r="430" fill="url(#ghMist)"/>
        ${starField(40, 201, '#b9a8e8', 1.8)}
        <path d="M0 540 L 260 380 L 640 320 L 1020 380 L 1280 540 L 1280 800 L0 800Z" fill="#0b0f26"/>
        <path d="M 640 320 L 640 800 M 100 560 L 640 320 L 1180 560 M 260 380 L 640 500 L 1020 380" stroke="#3a407a" stroke-width="2" opacity=".45"/>
        <path d="${wavePath(690, 22, 140, 0)}" fill="#9b7bff" opacity=".13" class="mgs-wave"/>
        <path d="${wavePath(730, 18, 130, 60)}" fill="#35e0ff" opacity=".1" class="mgs-wave mgs-wave--rev"/>
        ${doorsL}${doorsR}
        <g transform="translate(568 258)"><rect width="144" height="230" rx="8" fill="#171232" stroke="#8c6bb0" stroke-width="6"/><path d="M 10 40 H 134" stroke="#4a3b7a" stroke-width="3"/><rect x="46" y="84" width="52" height="70" rx="4" fill="#26203f"/><circle cx="88" cy="120" r="5" fill="#f0c97a"/></g>
        <g class="mgs-candle mgs-candle--ghost"><rect x="360" y="560" width="8" height="40" fill="#d9d2c0"/><ellipse cx="364" cy="556" rx="7" ry="12" fill="#ffe9a8"/></g>
        <g class="mgs-candle mgs-candle--ghost mgs-delay"><rect x="910" y="560" width="8" height="40" fill="#d9d2c0"/><ellipse cx="914" cy="556" rx="7" ry="12" fill="#ffe9a8"/></g>
        <g transform="translate(640 470) scale(1.5)"><g class="mgs-ghost mgs-ghost--far"><path d="M -44 40 Q -48 -28 0 -44 Q 48 -28 44 40 L 32 30 L 22 42 L 10 30 L 0 42 L -12 30 L -24 42 L -36 30Z" fill="#d9f4ff" opacity=".35"/><ellipse cx="-14" cy="-10" rx="7" ry="10" fill="#12203c"/><ellipse cx="14" cy="-10" rx="7" ry="10" fill="#12203c"/></g></g>
        <g class="mgs-bat" transform="translate(420 150) scale(0.8)"><path d="M0 0 Q -18 -18 -36 -8 Q -24 -8 -22 4 Q -12 -2 0 8 Q 12 -2 22 4 Q 24 -8 36 -8 Q 18 -18 0 0Z" fill="#2a2148"/></g>
        <g class="mgs-bat mgs-delay" transform="translate(880 190) scale(0.6)"><path d="M0 0 Q -18 -18 -36 -8 Q -24 -8 -22 4 Q -12 -2 0 8 Q 12 -2 22 4 Q 24 -8 36 -8 Q 18 -18 0 0Z" fill="#2a2148"/></g>`
      )}
      <div class="mgs-fx">${particles('fog', 10, ['#b9a8e8', '#7fe9ff', '#ffffff'], 202, { ymin: 55, ymax: 92, sMin: 26, sMax: 64 })}</div>
      <div class="mgs-shade"></div>
    </div>`;
  };

  scenes.heist = function () {
    let windows = '';
    const rnd = makeRng(211);
    for (let i = 0; i < 5; i++) {
      const x = i * 300 - 40;
      const h = 150 + (i % 3) * 48;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          if (rnd() > 0.45) windows += `<rect x="${f(x + 34 + c * 28)}" y="${f(560 - h + r * 30 + 18)}" width="14" height="18" fill="#ffd166" opacity="${f(0.3 + rnd() * 0.5)}"/>`;
        }
      }
    }
    let lasers = '';
    for (let i = 0; i < 4; i++) {
      lasers += `<line x1="${f(120 + i * 90)}" y1="560" x2="${f(980 + i * 46)}" y2="240" stroke="#ff4d6d" stroke-width="3" opacity=".45" class="mgs-laser" style="animation-delay:-${f(i * 0.5)}s"/><circle cx="${f(980 + i * 46)}" cy="240" r="4" fill="#ff9f6e" opacity=".8"/>`;
    }
    return `<div class="mgs mgs--heist">
      <div class="mgs-bg"></div>
      ${svg(
        '0 0 1280 800',
        'mgs-svg-far',
        `<defs><linearGradient id="heSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050b1a"/><stop offset=".55" stop-color="#10213a"/><stop offset="1" stop-color="#0b162a"/></linearGradient><radialGradient id="heGlow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#35e0ff" stop-opacity=".3"/><stop offset="1" stop-color="#35e0ff" stop-opacity="0"/></radialGradient></defs>
        <rect width="1280" height="800" fill="url(#heSky)"/>
        ${starField(50, 212, '#dfe8ff', 1.9)}
        <path d="M0 560 Q 320 480 640 540 T 1280 520 L1280 800 L0 800Z" fill="#0b162a"/>
        <g>${[0, 1, 2, 3, 4].map((i) => `<rect x="${f(i * 300 - 40)}" y="${f(560 - (150 + (i % 3) * 48))}" width="220" height="${f(150 + (i % 3) * 48)}" fill="#122238" stroke="#24405c" stroke-width="2"/>`).join('')}${windows}</g>
        <circle cx="1020" cy="330" r="250" fill="url(#heGlow)"/>
        <g class="mgs-vault">
          <circle cx="1020" cy="330" r="150" fill="#1a3550" stroke="#6fa8c4" stroke-width="16"/>
          <circle cx="1020" cy="330" r="118" fill="#0d2036" stroke="#35e0ff" stroke-width="4" opacity=".5"/>
          <circle cx="1020" cy="330" r="44" fill="#2a5578" stroke="#9fd8ff" stroke-width="6"/>
          <g stroke="#9fd8ff" stroke-width="10" stroke-linecap="round" opacity=".85"><line x1="1020" y1="220" x2="1020" y2="440"/><line x1="910" y1="330" x2="1130" y2="330"/><line x1="942" y1="252" x2="1098" y2="408"/><line x1="1098" y1="252" x2="942" y2="408"/></g>
          <circle cx="1020" cy="330" r="20" fill="#35e0ff" opacity=".7" class="mgs-spark-core"/>
        </g>
        ${lasers}
        <path d="M0 620 H1280 V800 H0Z" fill="#0c192e"/>
        <path d="M0 620 H1280 M0 676 H1280 M0 752 H1280 M160 620 L 40 800 M420 620 L 360 800 M640 620 L 640 800 M860 620 L 920 800 M1120 620 L 1240 800" stroke="#2b4d70" stroke-width="2" opacity=".55"/>
        <g class="mgs-money">
          <g transform="translate(230 250) rotate(-16)"><rect x="-38" y="-20" width="76" height="40" rx="6" fill="#8fd8a8" stroke="#e6ffe8" stroke-width="3"/><ellipse rx="14" ry="10" fill="#3a7a5c"/><text y="6" font-size="16" font-weight="900" fill="#e6ffe8" text-anchor="middle">$</text></g>
          <g transform="translate(420 190) rotate(12)"><rect x="-38" y="-20" width="76" height="40" rx="6" fill="#8fd8a8" stroke="#e6ffe8" stroke-width="3"/><ellipse rx="14" ry="10" fill="#3a7a5c"/><text y="6" font-size="16" font-weight="900" fill="#e6ffe8" text-anchor="middle">$</text></g>
        </g>
        <g class="mgs-goldbars">${isoBlock(250, 660, 42, 16, 34, '#ffd166', '#b88222', '#e0a232')}${isoBlock(250, 612, 42, 16, 34, '#ffe28a', '#c69028', '#f2b23c')}</g>`
      )}
      <div class="mgs-fx">${particles('twinkle', 16, ['#ffd166', '#35e0ff', '#ff9f6e'], 213, { ymin: 10, ymax: 82, sMin: 5, sMax: 10 })}</div>
      <div class="mgs-shade"></div>
    </div>`;
  };

  const tutorials = {
    mash: {
      accent: '#ff6b7a',
      tag: 'KOPPINTÁS',
      steps: ['Nyomkodd a nagy piros gombot, amilyen gyorsan csak tudod!', '25 másodpercig tart – a legtöbb nyomás nyeri a játékot.'],
      art: `<div class="mgt-art mgt-art--mash">
        <div class="mgt-phone"><div class="mgt-art-label">NYOMD!</div><div class="mgt-tapbtn">NYOMD!</div><div class="mgt-art-sub">25 mp • legtöbb nyomás</div></div>
        <span class="mgt-float f1">+1</span><span class="mgt-float f2">+1</span><span class="mgt-float f3">+1</span>
      </div>`,
    },
    timing: {
      accent: '#facc15',
      tag: 'IDŐZÍTÉS',
      steps: ['A jelző ide-oda csúszkál a sávon.', 'A zöld középső zónában koppints a megállításhoz – minél közelebb, annál több pont!'],
      art: `<div class="mgt-art mgt-art--timing">
        <div class="mgt-art-label">Állítsd meg középen!</div>
        <div class="mgt-slider"><div class="mgt-slider-zone"></div><div class="mgt-slider-marker"></div></div>
        <div class="mgt-smallbtn mgt-pulse">STOP</div>
      </div>`,
    },
    color: {
      accent: '#f472b6',
      tag: 'SZÍN',
      steps: ['A TV mutat egy színt.', 'Koppints a telefonon a hozzá tartozó színre – a gyors és pontos válasz nyer!'],
      art: `<div class="mgt-art mgt-art--color">
        <div class="mgt-color-prompt">PIROS</div>
        <div class="mgt-color-grid"><span class="cg c-red mgt-ring-pulse"></span><span class="cg c-blue"></span><span class="cg c-green"></span><span class="cg c-yellow"></span></div>
        <div class="mgt-art-sub">Koppints a megfelelő színre!</div>
      </div>`,
    },
    tilt: {
      accent: '#38bdf8',
      tag: 'DŐLÉS / HÚZÁS',
      steps: ['Döntsd a telefont balra-jobbra – vagy húzd az ujjad a sávon.', 'Kerüld el a lehulló akadályokat, ameddig csak tudod!'],
      art: `<div class="mgt-art mgt-art--tilt">
        <div class="mgt-tilt-phone"><span>TELEFON</span><i></i></div>
        <div class="mgt-fall-col"><b class="fb1"></b><b class="fb2"></b><b class="fb3"></b></div>
        <div class="mgt-dodge-runner"></div>
        <div class="mgt-art-sub">Döntsd balra-jobbra – kerüld az akadályokat!</div>
      </div>`,
    },
    reaction: {
      accent: '#22c55e',
      tag: 'REAKCIÓ',
      steps: ['Várd meg, amíg a kör zöldre vált.', 'Akkor koppints a leggyorsabban – a korai koppintás büntetést ad!'],
      art: `<div class="mgt-art mgt-art--reaction">
        <div class="mgt-react-circle"><span>KOPP!</span></div>
        <div class="mgt-art-sub">Várd meg a zöldet, aztán koppints!</div>
      </div>`,
    },
    beat: {
      accent: '#a78bfa',
      tag: 'RITMUS',
      steps: ['Koppints minden ütésre, amikor a kör összehúzódik.', 'A pontosság számít – 120 ütem vár rád!'],
      art: `<div class="mgt-art mgt-art--beat">
        <div class="mgt-beat-ring"><div class="mgt-beat-core">ÜSS!</div></div>
        <div class="mgt-beat-dots"><i></i><i></i><i></i><i></i><i></i></div>
        <div class="mgt-art-sub">A ritmusra koppints!</div>
      </div>`,
    },
    mole: {
      accent: '#fb923c',
      tag: 'KOPPINTÁS',
      steps: ['A vakondok véletlenszerű lyukakból bukkannak fel.', 'Üss rájuk gyorsan, amíg vissza nem bújnak!'],
      art: `<div class="mgt-art mgt-art--mole">
        <div class="mgt-mole-grid">
          <span class="hole"></span><span class="hole"><b>🐹</b></span><span class="hole"></span>
          <span class="hole"><b>🐹</b></span><span class="hole"></span><span class="hole"></span>
          <span class="hole"></span><span class="hole"><b>🐹</b></span><span class="hole"></span>
        </div>
        <div class="mgt-art-sub">Üss a felbukkanó vakondokra!</div>
      </div>`,
    },
    gesture: {
      accent: '#34d399',
      tag: 'HÚZÁS / KOPPINTÁS',
      steps: ['Kövesd a nyilakat: húzd az ujjad a jelzett irányba.', 'A ● jel koppintást jelent. 40 mozdulat – a hibaidő büntet!'],
      art: `<div class="mgt-art mgt-art--gesture">
        <div class="mgt-gesture-arrows"><span class="ga1">↑</span><span class="ga2">→</span><span class="ga3">●</span><span class="ga4">↓</span></div>
        <div class="mgt-swipe-line"></div>
        <div class="mgt-art-sub">Húzd az ujjad a nyíl irányába!</div>
      </div>`,
    },
    catch: {
      accent: '#fbbf24',
      tag: 'DŐLÉS / HÚZÁS',
      steps: ['Döntsd a telefont balra-jobbra – vagy húzd az ujjad a sávon.', 'Kapd el a hulló csillagokat, és kerüld el a bombákat!'],
      art: `<div class="mgt-art mgt-art--catch">
        <div class="mgt-falling-items"><span class="fi1">★</span><span class="fi2">💣</span><span class="fi3">★</span></div>
        <div class="mgt-catch-basket"></div>
        <div class="mgt-art-sub">Döntsd a telefont: kapd el a csillagokat!</div>
      </div>`,
    },
    bumper: {
      accent: '#60a5fa',
      tag: 'JOYSTICK',
      steps: ['Húzd az ujjad a joystickon, és lökd ki a többieket a ringből.', 'A ring folyamatosan szűkül – maradj utolsóként a porondon!'],
      art: `<div class="mgt-art mgt-art--bumper">
        <div class="mgt-arena-ring"><span class="mb1">●</span><span class="mb2">●</span><span class="mb3">●</span><span class="mgt-you">TE</span></div>
        <div class="mgt-joystick"><i></i></div>
        <div class="mgt-art-sub">Lökd ki a többieket a ringből!</div>
      </div>`,
    },
    brawl: {
      accent: '#f97316',
      tag: 'JOYSTICK + TÖLTÉS',
      steps: ['Tartsd nyomva a TÖLTÉS gombot, célozz a joystickkal.', 'Engedd el a lökést – a teli töltés nagyobbat lök!'],
      art: `<div class="mgt-art mgt-art--brawl">
        <div class="mgt-charge"><i></i><span>TÖLTÉS</span></div>
        <div class="mgt-dash-arrow">➜</div>
        <div class="mgt-smallbtn mgt-pulse">ELENGED</div>
        <div class="mgt-art-sub">Tartsd nyomva, célozz, engedd el!</div>
      </div>`,
    },
    flag: {
      accent: '#eab308',
      tag: 'REAKCIÓ',
      steps: ['Figyeld a TV-t: egy szín jelenik meg a zászlón.', 'Koppints a telefonon a megfelelő színre – aki hibázik, életet veszít!'],
      art: `<div class="mgt-art mgt-art--flag">
        <div class="mgt-flag-screen"><span>⚑</span><b>KÉK</b></div>
        <div class="mgt-color-grid"><span class="cg c-red"></span><span class="cg c-blue mgt-ring-pulse"></span><span class="cg c-green"></span><span class="cg c-yellow"></span></div>
        <div class="mgt-art-sub">Koppints a TV-n mutatott színre!</div>
      </div>`,
    },
    potato: {
      accent: '#ef4444',
      tag: 'KOPPINTÁS',
      steps: ['Akinél a bomba van, koppintson a TOVÁBB gombra.', 'Add gyorsan tovább, mielőtt felrobban – aki felrobban, életet veszít!'],
      art: `<div class="mgt-art mgt-art--potato">
        <div class="mgt-phone mgt-phone--mini"><div class="mgt-bomb">💣</div><div class="mgt-smallbtn mgt-pulse">TOVÁBB!</div></div>
        <div class="mgt-pass-arrow">➜</div>
        <div class="mgt-phone mgt-phone--mini mgt-dim"><div class="mgt-bomb">💣</div><div class="mgt-art-sub">Nálam van!</div></div>
      </div>`,
    },
    tipsy: {
      accent: '#f59e0b',
      tag: 'DŐLÉS / JOYSTICK',
      steps: ['Döntsd a telefont (vagy a joystickot), hogy gurítsd a teknőst.', 'Fedj fel minden lapot a 5×5-ös labirintusban, és kerüld a lyukakat!'],
      art: `<div class="mgt-art mgt-art--tipsy">
        <div class="mgt-maze"><div class="mgt-maze-path"></div><span class="mgt-maze-ball"></span><i class="hole h1"></i><i class="hole h2"></i><i class="hole h3"></i></div>
        <div class="mgt-art-sub">Döntsd a telefont – gurítsd végig a teknőst!</div>
      </div>`,
    },
    bag: {
      accent: '#84cc16',
      tag: 'JOYSTICK',
      steps: ['Joystickkal menj oda valakihez, és nyomd meg a MEGRAGAD gombot.', 'Lopd el az érméit; ha téged fognak meg, nyomkodd gyorsan a SZABADULJ gombot!'],
      art: `<div class="mgt-art mgt-art--bag">
        <div class="mgt-joystick"><i></i></div>
        <div class="mgt-bag">💰</div>
        <div class="mgt-escape-btn">SZABADULJ! <b>×3</b></div>
        <div class="mgt-art-sub">Menj oda, ragadj, és ha megfognak, nyomkodd gyorsan!</div>
      </div>`,
    },
    tug: {
      accent: '#f43f5e',
      tag: 'CSAPAT • KOPPINTÁS',
      steps: ['Csapat vs csapat: koppints gyorsan a HÚZD gombra.', 'Húzzátok át a kötelet a saját oldalatokra – 5 kör, 12 mp/kör!'],
      art: `<div class="mgt-art mgt-art--tug">
        <div class="mgt-tug-row"><span class="mgt-team red">PIROS</span><div class="mgt-rope"><i></i></div><span class="mgt-team blue">KÉK</span></div>
        <div class="mgt-smallbtn mgt-pulse">HÚZD!</div>
        <div class="mgt-art-sub">Koppints gyorsan – húzd a saját oldaladra!</div>
      </div>`,
    },
    bulb: {
      accent: '#fde047',
      tag: 'KOPPINTÁS + IDŐZÍTÉS',
      steps: ['Koppints a FUTÁS gombra, hogy közelebb juss a foglalathoz.', 'Ha Boo támad, nyomd meg időben az ÜTÉS gombot, különben kábult leszel!'],
      art: `<div class="mgt-art mgt-art--bulb">
        <div class="mgt-bulb-track"><span class="mgt-runner"></span><span class="mgt-bulb">💡</span></div>
        <div class="mgt-boo">👻 <b>TÁMAD!</b> <span class="mgt-punch">ÜTÉS!</span></div>
        <div class="mgt-smallbtn mgt-pulse">FUTÁS!</div>
        <div class="mgt-art-sub">Koppints a FUTÁS-ra, és üss, ha Boo megjelenik!</div>
      </div>`,
    },
    rocket: {
      accent: '#fb7185',
      tag: 'CSAPAT • KOPPINTÁS',
      steps: ['Csapat vs csapat: nyomkodd a HAJTS gombot amilyen gyorsan tudod.', 'Töltsétek fel a rakétát 540-ig elsőként – a csapat minden tagja számít!'],
      art: `<div class="mgt-art mgt-art--rocket">
        <div class="mgt-rocket-wrap"><span class="mgt-rocket">🚀</span><i class="mgt-flame"></i></div>
        <div class="mgt-progress"><i></i></div>
        <div class="mgt-smallbtn mgt-pulse">HAJTS!</div>
        <div class="mgt-art-sub">Koppints gyorsan – töltsétek fel a rakétát!</div>
      </div>`,
    },
    relay: {
      accent: '#22d3ee',
      tag: 'CSAPAT • KOPPINTÁS',
      steps: ['Csak az aktív futó nyomhat a FUTOK gombra – 45 nyomás után vált a staféta.', 'Érjétek el elsőként az 540 nyomást a 90 másodperc alatt!'],
      art: `<div class="mgt-art mgt-art--relay">
        <div class="mgt-runners"><span>1</span><span class="active">2</span><span>3</span><span>4</span></div>
        <div class="mgt-relay-baton">🏃</div>
        <div class="mgt-smallbtn mgt-pulse">FUTOK!</div>
        <div class="mgt-art-sub">Csak az aktív futó nyomhat – gyorsan vált a staféta!</div>
      </div>`,
    },
    ghost: {
      accent: '#c4b5fd',
      tag: 'REJTEK • TIPPELÉS',
      steps: ['A Szellem elbújik egy szobában, a Szellemvadászok keresik.', 'A vadászok szobát választanak – a Szellemnek meg kell úsznia, vagy lebukik!'],
      art: `<div class="mgt-art mgt-art--ghost">
        <div class="mgt-rooms"><span>1</span><span>2</span><span>3</span><span>4</span><span>5</span><span>6</span></div>
        <div class="mgt-ghosty">👻</div>
        <div class="mgt-magnifier">🔍</div>
        <div class="mgt-art-sub">Szellem: bújj el! Vadász: találd meg a szobáját!</div>
      </div>`,
    },
    heist: {
      accent: '#38bdf8',
      tag: 'KOPPINTÁS • 1 MINDENKI ELLEN',
      steps: ['Tolvaj: koppints a LOPAKODJ gombra, hogy megteljen a zsák.', 'Őrök: koppintsatok a RIASZTÁS gombra – aki előbb eléri az 560-at, nyer!'],
      art: `<div class="mgt-art mgt-art--heist">
        <div class="mgt-heist-vault">🏦</div>
        <div class="mgt-heist-bars"><div class="hb gold"><span>ZSÁKMÁNY</span><i></i></div><div class="hb red"><span>RIASZTÁS</span><i></i></div></div>
        <div class="mgt-heist-btns"><span class="thief">LOPAKODJ!</span><span class="guard">RIASZTÁS!</span></div>
      </div>`,
    },
  };

  function tutorial(type) {
    const t = tutorials[type];
    if (!t) return '';
    const steps = (t.steps || []).map((s, i) => `<li><span class="mgt-num">${i + 1}</span><span>${s}</span></li>`).join('');
    return `<div class="mgt mgt--${type}" style="--ta:${t.accent || '#ffcb3d'}">
      <div class="mgt-visual"><div class="mgt-screen">${t.art || ''}</div></div>
      <div class="mgt-side">
        <div class="mgt-kicker"><span>Hogyan játssz?</span><span class="mgt-tag">${t.tag || ''}</span></div>
        <ol class="mgt-steps">${steps}</ol>
        <div class="mgt-cta">Vedd kézbe a telefonod, és készülj!</div>
      </div>
    </div>`;
  }

  function html(type) {
    const fn = scenes[type];
    return fn ? fn() : '';
  }

  function mount(el, type) {
    if (!el) return;
    if (el.dataset.scene === type && el.firstChild) return;
    el.dataset.scene = type || '';
    el.innerHTML = html(type);
  }

  return { html, mount, tutorial, types: Object.keys(scenes) };
});
