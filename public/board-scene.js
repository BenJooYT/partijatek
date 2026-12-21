(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PMScene = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DEG = Math.PI / 180;

  function f(n) {
    return Math.round(n * 10) / 10;
  }

  function makeRng(seed) {
    let s = (seed >>> 0) || 1;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function dist(ax, ay, bx, by) {
    return Math.hypot(ax - bx, ay - by);
  }

  function segDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const l2 = dx * dx + dy * dy;
    if (l2 === 0) return dist(px, py, ax, ay);
    let t = ((px - ax) * dx + (py - ay) * dy) / l2;
    t = Math.max(0, Math.min(1, t));
    return dist(px, py, ax + t * dx, ay + t * dy);
  }

  function buildLayout(board, opts) {
    opts = opts || {};
    const spacing = opts.spacing || 128;
    const pad = opts.pad != null ? opts.pad : Math.round(spacing * 4.0);
    const tiles = board.tiles;
    const links = board.links || [];
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const t of tiles) {
      if (t.x < minX) minX = t.x;
      if (t.x > maxX) maxX = t.x;
      if (t.y < minY) minY = t.y;
      if (t.y > maxY) maxY = t.y;
    }
    const width = Math.round((maxX - minX) * spacing + pad * 2);
    const height = Math.round((maxY - minY) * spacing + pad * 2);
    const centers = tiles.map((t) => ({
      x: pad + (t.x - minX) * spacing,
      y: pad + (t.y - minY) * spacing,
    }));
    const out = tiles.map(() => []);
    const inc = tiles.map(() => []);
    for (const [a, b] of links) {
      if (out[a] && out[b] !== undefined) {
        out[a].push(b);
        inc[b].push(a);
      }
    }
    const special = tiles.map((_, i) => out[i].length !== 1 || inc[i].length !== 1);
    const chains = [];
    for (let s = 0; s < tiles.length; s++) {
      if (!special[s]) continue;
      for (const nxt of out[s]) {
        const nodes = [s, nxt];
        let cur = nxt;
        while (!special[cur]) {
          const nn = out[cur] && out[cur][0];
          if (nn === undefined) break;
          nodes.push(nn);
          cur = nn;
        }
        chains.push({ nodes, branch: out[s].length > 1 });
      }
    }
    const junctionIds = [];
    for (let i = 0; i < tiles.length; i++) if (out[i].length > 1) junctionIds.push(i);
    const starHome = opts.starHome != null ? opts.starHome : 24;
    const pipeIds = [];
    for (let i = 0; i < tiles.length; i++) if (tiles[i].type === 'pipe') pipeIds.push(i);
    return {
      spacing, pad, width, height, scale: spacing / 128, minX, maxX, minY, maxY,
      centers, tiles, links, out, inc, special, chains, junctionIds, starHome, pipeIds,
    };
  }

  function curveD(points) {
    const n = points.length;
    if (!n) return '';
    if (n === 1) return `M ${f(points[0].x)} ${f(points[0].y)}`;
    let d = `M ${f(points[0].x)} ${f(points[0].y)}`;
    for (let i = 0; i < n - 1; i++) {
      const p0 = points[i - 1] || points[i];
      const p1 = points[i];
      const p2 = points[i + 1];
      const p3 = points[i + 2] || p2;
      const c1x = p1.x + (p2.x - p0.x) / 6;
      const c1y = p1.y + (p2.y - p0.y) / 6;
      const c2x = p2.x - (p3.x - p1.x) / 6;
      const c2y = p2.y - (p3.y - p1.y) / 6;
      d += ` C ${f(c1x)} ${f(c1y)}, ${f(c2x)} ${f(c2y)}, ${f(p2.x)} ${f(p2.y)}`;
    }
    return d;
  }

  function closedCurveD(points) {
    const n = points.length;
    if (!n) return '';
    let d = `M ${f(points[0].x)} ${f(points[0].y)}`;
    for (let i = 0; i < n; i++) {
      const p0 = points[(i - 1 + n) % n];
      const p1 = points[i];
      const p2 = points[(i + 1) % n];
      const p3 = points[(i + 2) % n];
      const c1x = p1.x + (p2.x - p0.x) / 6;
      const c1y = p1.y + (p2.y - p0.y) / 6;
      const c2x = p2.x - (p3.x - p1.x) / 6;
      const c2y = p2.y - (p3.y - p1.y) / 6;
      d += ` C ${f(c1x)} ${f(c1y)}, ${f(c2x)} ${f(c2y)}, ${f(p2.x)} ${f(p2.y)}`;
    }
    return d + ' Z';
  }

  /* ---------- winter icons (local coordinates, scale 1 = spacing 128) ---------- */

  function iconSnowPine(x, y, sc, delay, dur, animated) {
    const sw = animated ? ` class="sway" style="animation-delay:${delay}s;animation-duration:${dur}s"` : '';
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${sc.toFixed(3)})">
      <ellipse cx="0" cy="4" rx="32" ry="10" fill="rgba(10,22,38,.32)"/>
      <rect x="-5" y="-34" width="10" height="36" rx="4" fill="#4a3327"/>
      <g${sw}>
        <path d="M0 -114 L27 -72 L14 -72 L36 -36 L16 -36 L43 -6 L-43 -6 L-16 -36 L-36 -36 L-14 -72 L-27 -72 Z" fill="url(#pmPine)"/>
        <path d="M0 -114 L18 -86 L8 -86 L25 -60 L-25 -60 L-8 -86 L-18 -86 Z" fill="#2c665a"/>
        <path d="M0 -114 L12 -92 L4 -92 L15 -72 L-15 -72 L-4 -92 L-12 -92 Z" fill="#3e8473" opacity=".8"/>
        <path d="M0 -114 L17 -88 Q8 -95 -1 -90 Q-9 -85 -17 -88 Z" fill="#e8eff4"/>
        <path d="M-25 -60 Q-12 -69 0 -64 Q12 -69 25 -60 L21 -53 Q10 -60 0 -57 Q-10 -60 -21 -53 Z" fill="#e2ebf1" opacity=".95"/>
        <path d="M-36 -30 Q-17 -41 0 -35 Q17 -41 36 -30 L31 -23 Q16 -31 0 -28 Q-16 -31 -31 -23 Z" fill="#dde8ef" opacity=".92"/>
        <path d="M-41 -8 L41 -8 L35 2 L-35 2 Z" fill="#c7d6df" opacity=".8"/>
      </g>
    </g>`;
  }

  function iconSnowFir(x, y, sc, delay, dur, animated) {
    const sw = animated ? ` class="sway" style="animation-delay:${delay}s;animation-duration:${dur}s"` : '';
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${sc.toFixed(3)})">
      <ellipse cx="0" cy="4" rx="28" ry="9" fill="rgba(10,22,38,.3)"/>
      <rect x="-5" y="-38" width="10" height="40" rx="4" fill="#543b2c"/>
      <g${sw}>
        <circle cx="-19" cy="-58" r="23" fill="#23554d"/>
        <circle cx="19" cy="-60" r="24" fill="#1e4b45"/>
        <circle cx="0" cy="-78" r="27" fill="#2d695d"/>
        <path d="M-32 -66 Q-18 -82 0 -76 Q18 -84 32 -66 Q18 -66 8 -72 Q-6 -65 -18 -68 Q-26 -64 -32 -66 Z" fill="#e5eef3"/>
        <path d="M-18 -88 Q-4 -102 12 -92 Q22 -94 27 -84 Q12 -88 4 -82 Q-8 -86 -18 -88 Z" fill="#edf3f7" opacity=".95"/>
        <circle cx="14" cy="-50" r="4.5" fill="#b06f6f"/>
        <circle cx="-15" cy="-46" r="4" fill="#c9985a" opacity=".85"/>
      </g>
    </g>`;
  }

  function iconBushSnow(x, y, sc, delay) {
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${sc.toFixed(3)})">
      <ellipse cx="0" cy="2" rx="26" ry="7" fill="rgba(10,22,38,.25)"/>
      <g class="sway" style="animation-delay:-${delay}s;animation-duration:5.8s">
        <circle cx="-15" cy="-8" r="14" fill="#2b6257"/>
        <circle cx="15" cy="-7" r="13" fill="#24564c"/>
        <circle cx="0" cy="-15" r="16" fill="#346f61"/>
        <path d="M-27 -14 Q-19 -28 -5 -25 Q5 -31 16 -25 Q28 -21 28 -12 Q15 -19 3 -15 Q-10 -19 -27 -14 Z" fill="#e7eff4"/>
        <circle cx="-9" cy="-11" r="2.6" fill="#b06f6f"/>
        <circle cx="11" cy="-9" r="2.4" fill="#c9985a" opacity=".8"/>
      </g>
    </g>`;
  }

  function iconRockSnow(x, y, sc) {
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${sc.toFixed(3)})">
      <ellipse cx="0" cy="3" rx="28" ry="8" fill="rgba(10,22,38,.28)"/>
      <path d="M-27 2 L-21 -22 L-7 -36 L16 -32 L28 -10 L23 3 Z" fill="url(#pmRock)"/>
      <path d="M-21 -22 L-7 -36 L2 -22 L-12 -8 Z" fill="rgba(255,255,255,.1)"/>
      <path d="M16 -32 L28 -10 L10 -8 Z" fill="rgba(6,16,28,.2)"/>
      <path d="M-22 -23 Q-8 -35 8 -33 Q20 -33 27 -18 Q14 -24 2 -22 Q-10 -24 -22 -23 Z" fill="#e8eff4"/>
      <path d="M-27 -4 L-21 -12 L-10 -10 L-14 2 Z" fill="#bfd0da" opacity=".55"/>
    </g>`;
  }

  function iconCrystalIce(x, y, sc, delay) {
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${sc.toFixed(3)})">
      <ellipse cx="0" cy="-16" rx="32" ry="22" fill="url(#pmGlowCyan)" class="pulse" style="animation-delay:-${delay}s"/>
      <path d="M0 0 L-11 -44 L-2 -70 L8 -46 Z" fill="url(#pmCrystal)" stroke="#e9f4f9" stroke-width="1.2" opacity=".95"/>
      <path d="M-10 0 L-22 -28 L-13 -48 L-4 -28 Z" fill="#9cc0d1" opacity=".9"/>
      <path d="M9 0 L22 -24 L15 -42 L5 -24 Z" fill="#c5deea" opacity=".9"/>
      <path d="M-2 -68 L1 -40" stroke="rgba(255,255,255,.6)" stroke-width="2" fill="none"/>
      <ellipse cx="0" cy="2" rx="22" ry="6" fill="rgba(10,22,38,.24)"/>
    </g>`;
  }

  function iconSnowman(x, y, sc, scarf) {
    const scf = scarf || '#a86b64';
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${sc.toFixed(3)})">
      <ellipse cx="0" cy="3" rx="26" ry="7" fill="rgba(10,22,38,.26)"/>
      <circle cx="0" cy="-16" r="21" fill="url(#pmSnowBall)"/>
      <circle cx="0" cy="-47" r="15" fill="url(#pmSnowBall)"/>
      <circle cx="0" cy="-68" r="12" fill="url(#pmSnowBall)"/>
      <path d="M-14 -54 Q0 -49 14 -54 L15 -46 Q0 -41 -15 -46 Z" fill="${scf}"/>
      <path d="M9 -49 L23 -44 L12 -41 Z" fill="${scf}"/>
      <path d="M12 -68 L26 -64 L13 -62 Z" fill="#c08d57"/>
      <circle cx="-4" cy="-71" r="1.7" fill="#1c2a33"/>
      <circle cx="4" cy="-71" r="1.7" fill="#1c2a33"/>
      <circle cx="0" cy="-58" r="1.4" fill="#1c2a33"/>
      <circle cx="0" cy="-48" r="1.6" fill="#1c2a33"/>
      <circle cx="0" cy="-38" r="1.6" fill="#1c2a33"/>
      <path d="M-18 -46 L-31 -54 M-30 -52 L-36 -57 M-30 -52 L-35 -47" stroke="#4a3327" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <path d="M18 -46 L31 -54 M30 -52 L36 -57 M30 -52 L35 -47" stroke="#4a3327" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <path d="M-10 -78 L-10 -86 L10 -86 L10 -78 Z" fill="#3c4f5c"/>
      <rect x="-15" y="-80" width="30" height="4" rx="2" fill="#2d3c47"/>
    </g>`;
  }

  function iconGiantSnowman(x, y, sc) {
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${sc.toFixed(3)})">
      <ellipse cx="0" cy="6" rx="62" ry="17" fill="rgba(10,22,38,.28)"/>
      <circle cx="0" cy="-28" r="46" fill="url(#pmSnowBall)" stroke="rgba(120,148,166,.35)" stroke-width="2"/>
      <circle cx="0" cy="-92" r="34" fill="url(#pmSnowBall)" stroke="rgba(120,148,166,.35)" stroke-width="2"/>
      <circle cx="0" cy="-138" r="27" fill="url(#pmSnowBall)" stroke="rgba(120,148,166,.35)" stroke-width="2"/>
      <path d="M-33 -104 Q0 -94 33 -104 L36 -86 Q0 -75 -36 -86 Z" fill="#a86b64"/>
      <path d="M20 -94 L48 -82 L25 -77 Z" fill="#a86b64"/>
      <path d="M9 -147 L32 -140 L10 -136 Z" fill="#c08d57"/>
      <circle cx="-9" cy="-143" r="3.4" fill="#1b2831"/>
      <circle cx="9" cy="-143" r="3.4" fill="#1b2831"/>
      <circle cx="0" cy="-126" r="2.2" fill="#1b2831"/>
      <circle cx="0" cy="-110" r="2.2" fill="#1b2831"/>
      <circle cx="0" cy="-94" r="2.2" fill="#1b2831"/>
      <circle cx="0" cy="-62" r="3" fill="#1b2831"/>
      <circle cx="0" cy="-40" r="3" fill="#1b2831"/>
      <path d="M-36 -146 L-43 -150 L-46 -180 L-34 -180 L-31 -150 Z" fill="#33434f"/>
      <rect x="-47" y="-150" width="30" height="7" rx="3.5" fill="#26343f"/>
      <path d="M-44 -98 L-78 -116 M-74 -112 L-88 -121 M-76 -111 L-86 -102" stroke="#4a3327" stroke-width="4.5" fill="none" stroke-linecap="round"/>
      <path d="M44 -98 L76 -112 M74 -110 L88 -119 M74 -110 L85 -101" stroke="#4a3327" stroke-width="4.5" fill="none" stroke-linecap="round"/>
      <g transform="translate(84 -108)">
        <line x1="0" y1="0" x2="0" y2="24" stroke="#4a3327" stroke-width="3"/>
        <circle cx="0" cy="34" r="10" fill="#d9b26f" class="flicker"/>
        <circle cx="0" cy="34" r="30" fill="url(#pmGlowGold)" opacity=".42"/>
      </g>
    </g>`;
  }

  function iconIgloo(x, y, sc) {
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${sc.toFixed(3)})">
      <ellipse cx="0" cy="3" rx="36" ry="10" fill="rgba(10,22,38,.25)"/>
      <path d="M-32 2 Q-34 -32 0 -36 Q34 -32 32 2 Z" fill="#e7eef3" stroke="#b6c8d4" stroke-width="2"/>
      <path d="M-23 -12 Q0 -18 23 -12 M-29 -2 Q0 -8 29 -2 M-17 -26 Q0 -30 17 -26 M-14 2 L-14 -14 Q0 -22 14 -14 L14 2 Z" fill="none" stroke="#b1c5d1" stroke-width="2"/>
      <path d="M-12 2 L-12 -12 Q0 -20 12 -12 L12 2 Z" fill="#22313c"/>
      <path d="M-34 -30 Q-8 -42 18 -36 Q32 -34 34 -22 Q12 -30 -8 -26 Q-22 -24 -34 -30 Z" fill="#f1f6f9"/>
    </g>`;
  }

  function iconSled(x, y, sc) {
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${sc.toFixed(3)})">
      <ellipse cx="0" cy="2" rx="27" ry="6" fill="rgba(10,22,38,.24)"/>
      <path d="M-26 -8 Q-30 2 -22 6 L24 6 Q31 5 31 -3" fill="none" stroke="#6b4a33" stroke-width="4" stroke-linecap="round"/>
      <path d="M-24 -8 L-24 -17 L22 -17 L22 -6 M-12 -17 L-12 -6 M0 -17 L0 -6 M12 -17 L12 -6" fill="none" stroke="#8a664a" stroke-width="4" stroke-linecap="round"/>
      <path d="M-30 -7 Q-16 -12 -6 -8 Q4 -3 -2 2" fill="none" stroke="#dbe6ec" stroke-width="3.5" stroke-linecap="round" opacity=".85"/>
    </g>`;
  }

  function iconLantern(x, y, sc, delay) {
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${sc.toFixed(3)})">
      <ellipse cx="0" cy="2" rx="14" ry="5" fill="rgba(10,22,38,.24)"/>
      <rect x="-2.5" y="-58" width="5" height="60" rx="2.5" fill="#4a3327"/>
      <path d="M0 -56 Q11 -65 18 -55" stroke="#4a3327" stroke-width="4" fill="none" stroke-linecap="round"/>
      <line x1="18" y1="-55" x2="18" y2="-49" stroke="#4a3327" stroke-width="2"/>
      <circle cx="18" cy="-36" r="30" fill="url(#pmGlowGold)" class="flicker" style="animation-delay:-${delay}s"/>
      <path d="M10 -49 L26 -49 L24 -40 L12 -40 Z" fill="#5e4a3a"/>
      <rect x="11" y="-40" width="14" height="17" rx="4" fill="#d9b26f" stroke="#7c5c37" stroke-width="1.8"/>
      <path d="M12 -31 L24 -31 M18 -40 L18 -23" stroke="rgba(90,62,35,.55)" stroke-width="1.2"/>
      <circle cx="18" cy="-31" r="3" fill="#f0e0b5" opacity=".85"/>
      <path d="M-10 0 Q0 -5 10 0 L7 3 L-7 3 Z" fill="#e8eff4"/>
    </g>`;
  }

  function iconCabin(x, y, sc, accent, mirror) {
    const ac = accent || '#a86b64';
    const flip = mirror ? ' scale(-1 1)' : '';
    return `<g transform="translate(${f(x)} ${f(y)})${flip} scale(${sc.toFixed(3)})">
      <ellipse cx="0" cy="4" rx="62" ry="15" fill="rgba(10,22,38,.28)"/>
      <rect x="-46" y="-62" width="92" height="64" rx="6" fill="url(#pmWood)" stroke="#3f2c20" stroke-width="2"/>
      <path d="M-46 -48 L46 -48 M-46 -34 L46 -34 M-46 -20 L46 -20 M-46 -6 L46 -6" stroke="rgba(58,38,26,.45)" stroke-width="2"/>
      <rect x="20" y="-74" width="12" height="24" fill="#6d5a4c" stroke="#44362c" stroke-width="2"/>
      <path d="M16 -74 L36 -74 L36 -79 L16 -79 Z" fill="#e8eff4"/>
      <path d="M-58 -58 L0 -104 L58 -58 L52 -48 L-52 -48 Z" fill="url(#pmSnowRoof)" stroke="#93acbb" stroke-width="2"/>
      <path d="M-54 -58 Q-38 -48 -24 -54 Q-8 -60 6 -54 Q22 -47 36 -54 Q46 -58 55 -55 L51 -47 L-51 -47 Z" fill="#f1f6f9"/>
      <path d="M-52 -48 L-50 -34 M-34 -48 L-33 -37 M-16 -48 L-15 -33 M4 -48 L5 -37 M23 -48 L24 -34 M41 -48 L42 -33" stroke="#e3eef4" stroke-width="3" stroke-linecap="round"/>
      <rect x="-37" y="-42" width="22" height="42" rx="3" fill="#3a2a20"/>
      <rect x="-34" y="-38" width="16" height="16" rx="2" fill="#d9b26f" opacity=".35"/>
      <rect x="16" y="-42" width="22" height="20" rx="3" fill="url(#pmWindow)" stroke="#7c5c37" stroke-width="2" class="flicker" style="animation-delay:-1.2s"/>
      <path d="M27 -42 L27 -22 M16 -32 L38 -32" stroke="#7c5c37" stroke-width="2"/>
      <circle cx="27" cy="-41" r="21" fill="url(#pmGlowGold)" opacity=".35"/>
      <path d="M-56 -16 Q-44 -20 -34 -16 L-34 -4 L-56 -4 Z" fill="#e6eff4" opacity=".9"/>
      <path d="M0 -22 L0 -22" />
      <path d="M22 -58 L40 -58 L29 -72 Z" fill="${ac}" opacity=".9"/>
    </g>`;
  }

  function iconObservatory(x, y, sc) {
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${sc.toFixed(3)})">
      <ellipse cx="0" cy="5" rx="66" ry="19" fill="rgba(10,22,38,.28)"/>
      <path d="M-58 4 Q-52 -18 0 -22 Q52 -18 58 4 Z" fill="#d4e0e8"/>
      <path d="M-26 0 L-22 -74 L22 -74 L26 0 Z" fill="url(#pmStone)" stroke="#4e6370" stroke-width="2"/>
      <path d="M-20 -52 L20 -52 M-21 -34 L21 -34 M-23 -16 L23 -16" stroke="rgba(40,58,70,.35)" stroke-width="2"/>
      <rect x="-10" y="-34" width="20" height="34" rx="3" fill="#273a46"/>
      <rect x="-8" y="-28" width="16" height="12" rx="2" fill="#d9b26f" opacity=".85" class="flicker"/>
      <circle cx="0" cy="-28" r="18" fill="url(#pmGlowGold)" opacity=".34"/>
      <path d="M-40 -70 Q-38 -104 0 -110 Q38 -104 40 -70 Z" fill="url(#pmDome)" stroke="#768d9d" stroke-width="2"/>
      <path d="M-32 -88 Q0 -104 32 -88 Q16 -92 4 -90 Q-14 -94 -32 -88 Z" fill="#eef4f8"/>
      <path d="M28 -112 L28 -56" stroke="#5e7585" stroke-width="4"/>
      <rect x="26" y="-84" width="14" height="34" rx="2" fill="#3d5260"/>
      <g transform="translate(0 -96)"><g class="spin-slow">
        <rect x="-4" y="-56" width="8" height="58" rx="3" fill="#9db4c2" stroke="#5a7382" stroke-width="1.5"/>
        <rect x="-8" y="-66" width="16" height="12" rx="3" fill="#d9b26f" stroke="#7c5c37" stroke-width="1.5"/>
      </g></g>
      <path d="M-20 -4 L-20 -96 M-13 -14 L-13 -88" stroke="#5e4a3a" stroke-width="2.2" opacity=".8"/>
      <path d="M-46 -8 L-38 -8 M-40 -8 L-40 -14 M-32 -7 L-24 -7 M-28 -7 L-28 -13" stroke="#7c5c37" stroke-width="2"/>
      <path d="M-16 -94 L16 -94 L22 -102 L-10 -102 Z" fill="#eef4f8"/>
    </g>`;
  }

  function iconPenguin(x, y, sc, dur, delay) {
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${sc.toFixed(3)})">
      <g class="slide" style="--dur:${dur}s;--del:-${delay}s">
        <ellipse cx="0" cy="15" rx="13" ry="4" fill="rgba(10,22,38,.22)"/>
        <ellipse cx="0" cy="-4" rx="11" ry="15" fill="#22313d"/>
        <ellipse cx="0" cy="-1" rx="7.5" ry="11" fill="#eef3f6"/>
        <circle cx="0" cy="-21" r="8.5" fill="#22313d"/>
        <path d="M-5 -20 Q0 -16 5 -20 Q0 -10 -5 -20 Z" fill="#eef3f6"/>
        <path d="M-3 -23 L-9 -21 L-3 -19 Z" fill="#c08d57"/>
        <circle cx="-3" cy="-23" r="1.1" fill="#0d1620"/>
        <circle cx="3" cy="-23" r="1.1" fill="#0d1620"/>
        <path d="M-11 -6 L-18 -2 L-11 -1 Z M11 -6 L18 -2 L11 -1 Z" fill="#22313d"/>
        <path d="M-3 11 L-7 15 L0 15 Z M4 11 L8 15 L1 15 Z" fill="#c08d57"/>
      </g>
    </g>`;
  }

  function iconMountain(x, y, sc, flip) {
    const fl = flip ? ' scale(-1 1)' : '';
    return `<g transform="translate(${f(x)} ${f(y)})${fl} scale(${sc.toFixed(3)})">
      <path d="M-120 0 L-44 -86 L-12 -58 L24 -116 L92 -30 L122 0 Z" fill="url(#pmMountain)"/>
      <path d="M24 -116 L52 -80 L36 -74 L24 -88 L12 -74 L0 -82 Z" fill="#e6eef3"/>
      <path d="M-44 -86 L-24 -64 L-34 -60 L-44 -70 L-54 -58 L-64 -64 Z" fill="#dde8ee" opacity=".9"/>
      <path d="M24 -116 L12 -74 L-6 -52 L-30 -30 L-120 0 L0 0 L10 -44 L28 -62 L52 -80 Z" fill="rgba(10,24,40,.25)"/>
      <path d="M-90 -22 L-72 -42 L-58 -30 L-70 -14 Z" fill="rgba(230,240,246,.45)"/>
    </g>`;
  }

  function iconCloud(x, y, sc, dur, delay) {
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${sc.toFixed(3)})">
      <g class="cloud-drift" style="animation-duration:${dur}s;animation-delay:-${delay}s">
        <ellipse cx="-46" cy="6" rx="46" ry="20" fill="#b8c7d6" opacity=".13"/>
        <ellipse cx="0" cy="-6" rx="58" ry="28" fill="#c5d2de" opacity=".15"/>
        <ellipse cx="48" cy="8" rx="44" ry="18" fill="#b8c7d6" opacity=".12"/>
        <ellipse cx="8" cy="14" rx="70" ry="14" fill="#9fb2c5" opacity=".1"/>
      </g>
    </g>`;
  }

  function iconSmoke(x, y, sc, delay, dur) {
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${sc.toFixed(3)})">
      <circle cx="0" cy="0" r="10" fill="#b8c4cf" class="smoke" style="--dur:${dur}s;--del:-${delay}s"/>
      <circle cx="5" cy="-16" r="13" fill="#aebbc8" class="smoke" style="--dur:${(dur + 1.3).toFixed(1)}s;--del:-${(delay + 1.1).toFixed(1)}s"/>
      <circle cx="-4" cy="-34" r="16" fill="#a5b3c1" class="smoke" style="--dur:${(dur + 2.1).toFixed(1)}s;--del:-${(delay + 2.2).toFixed(1)}s"/>
    </g>`;
  }

  function iconCampfire(x, y, sc, delay) {
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${sc.toFixed(3)})">
      <ellipse cx="0" cy="2" rx="28" ry="8" fill="rgba(10,22,38,.26)"/>
      <ellipse cx="0" cy="-14" rx="38" ry="28" fill="url(#pmGlowGold)" class="pulse" style="animation-delay:-${delay}s"/>
      <circle cx="-20" cy="2" r="6" fill="#7d8f9c"/><circle cx="19" cy="2" r="6" fill="#6f818f"/><circle cx="-6" cy="6" r="5" fill="#8b9ca8"/><circle cx="9" cy="6" r="5" fill="#778996"/>
      <path d="M-20 -2 L20 -12 M-18 -12 L20 -2" stroke="#5b3f2c" stroke-width="5" stroke-linecap="round"/>
      <g class="flicker" style="animation-delay:-${delay}s">
        <path d="M0 -38 C12 -24 12 -10 0 -2 C-12 -10 -12 -24 0 -38 Z" fill="#c08d57"/>
        <path d="M0 -28 C6 -18 6 -8 0 -4 C-6 -8 -6 -18 0 -28 Z" fill="#e1c184"/>
      </g>
    </g>`;
  }

  function iconSparkle(x, y, sc, delay) {
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${sc.toFixed(3)})">
      <circle r="11" fill="url(#pmGlowCyan)" opacity=".45"/>
      <path d="M0 -8 L2 -2 L8 0 L2 2 L0 8 L-2 2 L-8 0 L-2 -2 Z" fill="#e6f0f5" class="twinkle" style="animation-delay:-${delay}s"/>
    </g>`;
  }

  function iconSnowdrift(x, y, sc) {
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${sc.toFixed(3)})">
      <path d="M-32 2 Q-20 -14 0 -12 Q22 -15 32 2 Z" fill="#e5eef3"/>
      <path d="M-25 2 Q-12 -8 4 -6 Q18 -8 27 2 Z" fill="#f1f6f9" opacity=".8"/>
      <path d="M-32 2 Q-8 5 32 2" stroke="#a6bac8" stroke-width="2" fill="none" opacity=".65"/>
    </g>`;
  }

  function iconDryGrass(x, y, sc, c) {
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${sc.toFixed(3)})">
      <path d="M-4 0 L-6 -9 M0 0 L0 -12 M4 0 L6 -9 M1 0 L3 -7" stroke="${c || '#8fa3b0'}" stroke-width="1.8" stroke-linecap="round" fill="none" opacity=".8"/>
    </g>`;
  }

  function iconFence(x1, y1, x2, y2, sc) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const n = Math.max(2, Math.round(len / (22 * sc)));
    const parts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const px = x1 + dx * t;
      const py = y1 + dy * t;
      parts.push(`<rect x="${f(px - 3 * sc)}" y="${f(py - 26 * sc)}" width="${f(6 * sc)}" height="${f(28 * sc)}" rx="${f(2 * sc)}" fill="#6d503c"/>`);
      parts.push(`<path d="M${f(px - 4 * sc)} ${f(py - 26 * sc)} Q${f(px)} ${f(py - 31 * sc)} ${f(px + 4 * sc)} ${f(py - 26 * sc)} Z" fill="#e8eff4"/>`);
    }
    parts.push(`<line x1="${f(x1)}" y1="${f(y1 - 18 * sc)}" x2="${f(x2)}" y2="${f(y2 - 18 * sc)}" stroke="#7b5b42" stroke-width="${f(4 * sc)}"/>`);
    parts.push(`<line x1="${f(x1)}" y1="${f(y1 - 9 * sc)}" x2="${f(x2)}" y2="${f(y2 - 9 * sc)}" stroke="#6d503c" stroke-width="${f(4 * sc)}"/>`);
    return parts.join('');
  }

  function iconBunting(x1, y1, x2, y2, sc, sag) {
    const cols = ['#a86b64', '#c8a55e', '#5c8a95', '#8f86a8', '#d9d2c0'];
    const parts = [];
    parts.push(`<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="#6d503c" stroke-width="${f(3 * sc)}"/>`);
    parts.push(`<rect x="${f(x1 - 2.5 * sc)}" y="${f(y1 - 6 * sc)}" width="${f(5 * sc)}" height="${f(70 * sc)}" rx="${f(2 * sc)}" fill="#5e4635"/>`);
    parts.push(`<rect x="${f(x2 - 2.5 * sc)}" y="${f(y2 - 6 * sc)}" width="${f(5 * sc)}" height="${f(70 * sc)}" rx="${f(2 * sc)}" fill="#5e4635"/>`);
    const n = Math.max(4, Math.round(Math.abs(x2 - x1) / (20 * sc)));
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const px = x1 + (x2 - x1) * t;
      const py = y1 + (y2 - y1) * t + Math.sin(Math.PI * t) * (sag || 22 * sc);
      const col = cols[i % cols.length];
      parts.push(`<path d="M${f(px - 6 * sc)} ${f(py)} L${f(px + 6 * sc)} ${f(py)} L${f(px)} ${f(py + 15 * sc)} Z" fill="${col}" class="flag-wave" style="--del:-${(i * 0.23).toFixed(2)}s;transform-origin:50% 0%"/>`);
    }
    return parts.join('');
  }

  function iconPortalRing(cx, cy, s, t1, t2) {
    const c = t1 ? '#a9d2df' : '#b6a9cb';
    return `<g transform="translate(${f(cx)} ${f(cy)})">
      <circle r="${f(62 * s)}" fill="url(#pmGlowCyan)" opacity=".22"/>
      <g class="portal-spin" style="animation-delay:-${t1}s"><circle r="${f(44 * s)}" fill="none" stroke="${c}" stroke-width="${f(4.6 * s)}" stroke-dasharray="${f(11 * s)} ${f(14 * s)}" opacity=".85"/></g>
      <g class="portal-spin-rev" style="animation-delay:-${t2}s"><circle r="${f(53 * s)}" fill="none" stroke="${c}" stroke-width="${f(2.4 * s)}" stroke-dasharray="${f(4 * s)} ${f(15 * s)}" opacity=".65"/></g>
    </g>`;
  }

  function iconSmokePuff(x, y, sc, delay) {
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${sc.toFixed(3)})">
      <circle r="9" fill="#b9c5d0" class="smoke" style="--dur:4.6s;--del:-${delay}s"/>
    </g>`;
  }

  function iconPortalArc(a, b, bow, s) {
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    let nx = -(b.y - a.y);
    let ny = b.x - a.x;
    const nl = Math.hypot(nx, ny) || 1;
    nx /= nl;
    ny /= nl;
    const cx = mx + nx * bow;
    const cy = my + ny * bow;
    return `<path class="portal-arc" d="M ${f(a.x)} ${f(a.y)} Q ${f(cx)} ${f(cy)} ${f(b.x)} ${f(b.y)}" stroke-width="${f(3.2 * s)}"/>`;
  }

  function iconSnowFlake(x, y, sc, dur, delay, op) {
    return `<g transform="translate(${f(x)} ${f(y)})"><g class="snow-fall" style="--dur:${dur}s;--del:-${delay}s;--op:${op}">
      <circle r="${f(sc)}" fill="#f0f6fa"/>
    </g></g>`;
  }

  /* ---------- scene assembly ---------- */

  function scene(L, opts) {
    opts = opts || {};
    const s = L.scale;
    const rnd = makeRng(opts.seed || 20261222);
    const P = (tx, ty) => ({
      x: L.pad + (tx - L.minX) * L.spacing,
      y: L.pad + (ty - L.minY) * L.spacing,
    });
    const starHome = opts.starHome != null ? opts.starHome : L.starHome;
    const ringC = P(0, 0);
    const sp = L.spacing;
    const chainDs = L.chains.map((ch) => curveD(ch.nodes.map((id) => L.centers[id])));
    const segs = [];
    for (const ch of L.chains) {
      for (let i = 0; i < ch.nodes.length - 1; i++) {
        const A = L.centers[ch.nodes[i]];
        const B = L.centers[ch.nodes[i + 1]];
        segs.push([A.x, A.y, B.x, B.y]);
      }
    }

    function insideSnow(x, y, marginPx) {
      const m = marginPx || 0;
      const em = 128 * 0; // placeholder
      const ecx = (x - ringC.x) / (8.2 * sp - m);
      const ecy = (y - ringC.y) / (6.8 * sp - m);
      if (ecx * ecx + ecy * ecy < 1) return true;
      for (const pad of pads) {
        const r = pad.r - m;
        if (r > 0 && dist(x, y, pad.x, pad.y) < r) return true;
      }
      for (const sg of segs) {
        if (segDist(x, y, sg[0], sg[1], sg[2], sg[3]) < snowHalf - m) return true;
      }
      return false;
    }

    function findSpot(midDeg, spanDeg, rMinU, rMaxU, clearanceU) {
      let best = null;
      for (let deg = midDeg - spanDeg; deg <= midDeg + spanDeg; deg += 3) {
        for (let r = rMinU; r <= rMaxU; r += 0.25) {
          const a = deg * DEG;
          const x = ringC.x + Math.cos(a) * r * sp;
          const y = ringC.y + Math.sin(a) * r * sp;
          if (x < L.pad * 0.5 || y < L.pad * 0.5 || x > L.width - L.pad * 0.5 || y > L.height - L.pad * 0.5) continue;
          let md = Infinity;
          for (const c of L.centers) {
            const d = dist(x, y, c.x, c.y);
            if (d < md) md = d;
          }
          if (md >= clearanceU * sp) {
            const score = md - Math.abs(r - (rMinU + rMaxU) / 2) * 0.04 * sp;
            if (!best || score > best.score) best = { x, y, score };
          }
        }
      }
      return best;
    }

    const snowHalf = 1.72 * sp;
    const lake = { x: ringC.x, y: ringC.y, rx: 3.05 * sp, ry: 2.3 * sp };
    const village = findSpot(150, 18, 10.4, 13.8, 3.65) || { x: ringC.x - 10.8 * sp, y: ringC.y + 6.2 * sp };
    const obs = findSpot(270, 14, 10.4, 13.8, 3.65) || { x: ringC.x, y: ringC.y - 11.8 * sp };
    const giant = findSpot(5, 16, 4.5, 5.8, 1.95) || { x: ringC.x + 5.2 * sp, y: ringC.y + 0.4 * sp };
    const pads = [
      { x: village.x, y: village.y, r: 3.4 * sp },
      { x: obs.x, y: obs.y, r: 3.4 * sp },
    ];
    const exclusions = [
      { x: village.x, y: village.y, r: 2.62 * sp },
      { x: obs.x, y: obs.y, r: 2.38 * sp },
      { x: giant.x, y: giant.y, r: 1.66 * sp },
    ];
    const placed = [];

    function clearFor(x, y, rad, tileMul, segMul) {
      if (x < 36 * s || y < 36 * s || x > L.width - 36 * s || y > L.height - 36 * s) return false;
      if (!insideSnow(x, y, (rad + 0.16) * sp)) return false;
      const tMin = (tileMul == null ? 0.58 : tileMul) * sp + rad * sp;
      for (const c of L.centers) if (dist(x, y, c.x, c.y) < tMin) return false;
      const sMin = (segMul == null ? 0.3 : segMul) * sp + rad * sp * 0.55;
      for (const sg of segs) if (segDist(x, y, sg[0], sg[1], sg[2], sg[3]) < sMin) return false;
      for (const e of exclusions) if (dist(x, y, e.x, e.y) < e.r) return false;
      const lx = (x - lake.x) / (lake.rx + (0.32 + rad) * sp);
      const ly = (y - lake.y) / (lake.ry + (0.32 + rad) * sp);
      if (lx * lx + ly * ly < 1) return false;
      for (const o of placed) if (dist(x, y, o.x, o.y) < (o.rad + rad) * 0.82 * sp) return false;
      return true;
    }

    function reserve(x, y, rad) {
      placed.push({ x, y, rad });
    }

    const bgDecor = [];
    const fxDecor = [];

    /* ----- landmark clearances registered first ----- */
    reserve(village.x, village.y, 2.55);
    reserve(obs.x, obs.y, 2.25);
    reserve(giant.x, giant.y, 1.65);

    /* ----- sky ----- */
    let sky = `<rect x="0" y="0" width="${L.width}" height="${L.height}" fill="#0a1124"/>`;
    const glowSpots = [
      [L.width * 0.16, L.height * 0.2, 0.36, 'pmAuroraA'],
      [L.width * 0.84, L.height * 0.16, 0.3, 'pmAuroraB'],
      [L.width * 0.12, L.height * 0.82, 0.28, 'pmAuroraA'],
      [L.width * 0.86, L.height * 0.84, 0.3, 'pmAuroraB'],
      [L.width * 0.5, L.height * 0.06, 0.22, 'pmAuroraC'],
      [L.width * 0.5, L.height * 0.95, 0.24, 'pmAuroraC'],
    ];
    for (const [gx, gy, gr, grad] of glowSpots) {
      sky += `<circle cx="${f(gx)}" cy="${f(gy)}" r="${f(gr * Math.min(L.width, L.height))}" fill="url(#${grad})"/>`;
    }
    // aurora ribbons in the sky corners/edges
    const auroraPaths = [
      `M ${f(L.width * 0.02)} ${f(L.height * 0.14)} Q ${f(L.width * 0.16)} ${f(L.height * 0.05)} ${f(L.width * 0.3)} ${f(L.height * 0.13)} T ${f(L.width * 0.42)} ${f(L.height * 0.07)}`,
      `M ${f(L.width * 0.58)} ${f(L.height * 0.93)} Q ${f(L.width * 0.72)} ${f(L.height * 0.86)} ${f(L.width * 0.86)} ${f(L.height * 0.94)} T ${f(L.width * 0.99)} ${f(L.height * 0.88)}`,
      `M ${f(L.width * 0.02)} ${f(L.height * 0.78)} Q ${f(L.width * 0.1)} ${f(L.height * 0.72)} ${f(L.width * 0.19)} ${f(L.height * 0.8)}`,
      `M ${f(L.width * 0.82)} ${f(L.height * 0.06)} Q ${f(L.width * 0.9)} ${f(L.height * 0.02)} ${f(L.width * 0.98)} ${f(L.height * 0.08)}`,
    ];
    auroraPaths.forEach((d, i) => {
      sky += `<path class="aurora" d="${d}" fill="none" stroke="url(#pmAuroraBand${(i % 3) + 1})" stroke-width="${f((i < 2 ? 54 : 34) * s)}" stroke-linecap="round" opacity="${i < 2 ? 0.34 : 0.24}" style="animation-delay:-${(i * 1.7).toFixed(1)}s"/>`;
    });
    // stars
    const starColors = ['#e8e2cf', '#c8d4e2', '#f0ead8'];
    for (let i = 0; i < 95; i++) {
      const x = rnd() * L.width;
      const y = rnd() * L.height;
      const r = (0.7 + rnd() * 1.5) * s;
      const col = starColors[i % starColors.length];
      const op = (0.18 + rnd() * 0.4).toFixed(2);
      const tw = i < 34 ? ` class="twinkle" style="animation-delay:-${(rnd() * 4).toFixed(1)}s;animation-duration:${(2.4 + rnd() * 3).toFixed(1)}s"` : '';
      sky += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${col}" opacity="${op}"${tw}/>`;
    }
    // moon
    const moon = P(-18.2, -14.6);
    sky += `<g transform="translate(${f(moon.x)} ${f(moon.y)})">
      <circle r="${f(130 * s)}" fill="url(#pmGlowMoon)" opacity=".55"/>
      <circle r="${f(56 * s)}" fill="url(#pmMoon)" stroke="rgba(240,232,210,.35)" stroke-width="${f(2 * s)}"/>
      <circle cx="${f(-18 * s)}" cy="${f(-14 * s)}" r="${f(10 * s)}" fill="#cbb98f" opacity=".45"/>
      <circle cx="${f(16 * s)}" cy="${f(10 * s)}" r="${f(14 * s)}" fill="#c2ae82" opacity=".38"/>
      <circle cx="${f(-8 * s)}" cy="${f(24 * s)}" r="${f(7 * s)}" fill="#c2ae82" opacity=".35"/>
    </g>`;
    // clouds
    const cloudSpots = [
      [0.03, 0.22, 1.15, 36, 2], [0.78, 0.05, 1.05, 42, 5], [0.9, 0.44, 0.9, 38, 1],
      [0.12, 0.74, 1.0, 44, 3], [0.62, 0.97, 0.95, 40, 4], [0.36, 0.04, 0.8, 34, 6],
    ];
    for (const [fx, fy, sc, dur, del] of cloudSpots) {
      sky += iconCloud(fx * L.width, fy * L.height, sc * s * 1.35, dur, del);
    }
    // distant mountain silhouettes in outer sky
    const mtnSpots = [
      [0.09, 0.52, 1.25, false], [0.2, 0.86, 1.05, true], [0.9, 0.56, 1.3, true],
      [0.74, 0.94, 1.1, false], [0.46, 0.035, 1.0, true], [0.05, 0.4, 0.9, false],
    ];
    for (const [fx, fy, sc, fl] of mtnSpots) {
      sky += iconMountain(fx * L.width, fy * L.height, sc * s * 1.45, fl);
    }

    /* ----- snow terrain silhouette ----- */
    const edgeGrad = '#6f8b9c';
    const snowGrad = '#d3dfe7';
    let snowEdge = '';
    let snowFill = '';
    let snowLight = '';
    for (const d of chainDs) {
      snowEdge += `<path d="${d}" class="pm-snow-edge" stroke-width="${f((snowHalf + 0.34 * sp) * 2)}"/>`;
      snowFill += `<path d="${d}" class="pm-snow-base" stroke-width="${f(snowHalf * 2)}"/>`;
      snowLight += `<path d="${d}" class="pm-snow-light" stroke-width="${f(snowHalf * 1.15)}"/>`;
    }
    snowEdge += `<ellipse cx="${f(ringC.x)}" cy="${f(ringC.y)}" rx="${f(8.52 * sp)}" ry="${f(7.12 * sp)}" fill="${edgeGrad}"/>`;
    snowFill += `<ellipse cx="${f(ringC.x)}" cy="${f(ringC.y)}" rx="${f(8.2 * sp)}" ry="${f(6.8 * sp)}" fill="${snowGrad}"/>`;
    snowLight += `<ellipse cx="${f(ringC.x)}" cy="${f(ringC.y)}" rx="${f(6.4 * sp)}" ry="${f(5.1 * sp)}" fill="#e3edf3" opacity=".45"/>`;
    for (const pad of pads) {
      snowEdge += `<circle cx="${f(pad.x)}" cy="${f(pad.y)}" r="${f(pad.r + 0.34 * sp)}" fill="${edgeGrad}"/>`;
      snowFill += `<circle cx="${f(pad.x)}" cy="${f(pad.y)}" r="${f(pad.r)}" fill="${snowGrad}"/>`;
      snowLight += `<circle cx="${f(pad.x)}" cy="${f(pad.y)}" r="${f(pad.r * 0.72)}" fill="#e6eff4" opacity=".4"/>`;
    }
    // snowfield texture blobs
    let snowTexture = '';
    for (let i = 0; i < 26; i++) {
      let x = 0, y = 0, ok = false;
      for (let t = 0; t < 30; t++) {
        x = L.width * (0.04 + rnd() * 0.92);
        y = L.height * (0.04 + rnd() * 0.92);
        if (insideSnow(x, y, 0)) { ok = true; break; }
      }
      if (!ok) continue;
      const rx = (0.35 + rnd() * 0.85) * sp;
      const ry = rx * (0.35 + rnd() * 0.3);
      const light = rnd() > 0.45;
      snowTexture += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${light ? '#eef4f8' : '#b9ccd8'}" opacity="${light ? 0.28 : 0.22}" transform="rotate(${Math.round(rnd() * 40 - 20)} ${f(x)} ${f(y)})"/>`;
    }

    /* ----- frozen lake ----- */
    let lakeSvg = '';
    const lakePts = [];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const wob = 1 + 0.06 * Math.sin(a * 3 + 0.5) + 0.04 * Math.cos(a * 5 + 1.2);
      lakePts.push({ x: lake.x + Math.cos(a) * lake.rx * wob, y: lake.y + Math.sin(a) * lake.ry * wob });
    }
    const lakeD = closedCurveD(lakePts);
    lakeSvg += `<path d="${lakeD}" fill="none" stroke="#8ba6b7" stroke-width="${f(0.34 * sp)}" opacity=".75"/>`;
    lakeSvg += `<path d="${lakeD}" fill="url(#pmIce)" stroke="#d7e7ef" stroke-width="${f(0.12 * sp)}" opacity=".98"/>`;
    lakeSvg += `<path d="${lakeD}" fill="none" stroke="rgba(238,247,251,.45)" stroke-width="${f(0.22 * sp)}" opacity=".5" transform="translate(0 ${f(-0.12 * sp)})" style="display:none"/>`;
    // inner sheen + cracks
    lakeSvg += `<ellipse cx="${f(lake.x - 0.5 * sp)}" cy="${f(lake.y - 0.35 * sp)}" rx="${f(lake.rx * 0.55)}" ry="${f(lake.ry * 0.45)}" fill="#d6eaf2" opacity=".2" class="shimmer"/>`;
    const cracks = [
      [[-2.1, 0.35], [-1.2, 0.05], [-0.4, 0.5], [0.3, 0.15], [1.2, 0.55], [2.0, 0.4]],
      [[-1.3, -0.9], [-0.6, -0.35], [-0.2, 0.1], [0.2, -0.7], [0.9, -1.0]],
      [[0.3, 0.15], [0.9, 1.0], [1.6, 1.25]],
    ];
    for (const path of cracks) {
      const pts = path.map(([ux, uy]) => `${f(lake.x + ux * sp)},${f(lake.y + uy * sp)}`).join(' L ');
      lakeSvg += `<path d="M ${pts}" fill="none" stroke="#e3f1f6" stroke-width="${f(1.5 * s)}" opacity=".5" stroke-linecap="round"/>`;
    }
    // snowbank on lake edge
    lakeSvg += `<path d="M ${f(lake.x - lake.rx * 0.9)} ${f(lake.y - lake.ry * 0.72)} Q ${f(lake.x - lake.rx * 0.3)} ${f(lake.y - lake.ry * 1.12)} ${f(lake.x + lake.rx * 0.45)} ${f(lake.y - lake.ry * 0.95)}" fill="none" stroke="#edf4f8" stroke-width="${f(0.22 * sp)}" stroke-linecap="round" opacity=".65"/>`;
    // penguins
    lakeSvg += iconPenguin(lake.x - 1.25 * sp, lake.y + 0.25 * sp, 1.22 * s, 6.8, 1.4);
    lakeSvg += iconPenguin(lake.x + 0.8 * sp, lake.y - 0.6 * sp, 1.02 * s, 7.8, 3.2);
    lakeSvg += iconPenguin(lake.x + 1.6 * sp, lake.y + 0.55 * sp, 0.9 * s, 8.6, 0.6);

    /* ----- landmarks ----- */
    const smokeAnchors = [];
    // village
    const vc1x = village.x - 1.5 * sp, vc1y = village.y - 0.45 * sp, vc1s = 1.05 * s;
    const vc2x = village.x + 1.45 * sp, vc2y = village.y - 0.72 * sp, vc2s = 0.95 * s;
    bgDecor.push(iconCabin(vc1x, vc1y, vc1s, '#a86b64', false));
    bgDecor.push(iconCabin(vc2x, vc2y, vc2s, '#5c8a95', true));
    smokeAnchors.push({ x: vc1x + 26 * vc1s, y: vc1y - 102 * vc1s, sc: 1.15 * s });
    smokeAnchors.push({ x: vc2x - 26 * vc2s, y: vc2y - 102 * vc2s, sc: 1.0 * s });
    const fireX = village.x - 0.1 * sp;
    const fireY = village.y + 0.95 * sp;
    bgDecor.push(iconCampfire(fireX, fireY, 1.05 * s, 1.1));
    fxDecor.push(iconSmoke(fireX + 4 * s, fireY - 46 * s, 0.82 * s, 1.2, 4.2));
    bgDecor.push(iconSnowman(village.x + 2.25 * sp, village.y + 0.72 * sp, 0.92 * s, '#5c8a95'));
    bgDecor.push(iconSled(village.x - 2.25 * sp, village.y + 0.95 * sp, 0.82 * s));
    bgDecor.push(iconBunting(village.x - 2.45 * sp, village.y - 1.38 * sp, village.x + 2.35 * sp, village.y - 1.52 * sp, 1.08 * s, 0.22 * sp));
    bgDecor.push(iconFence(village.x - 2.8 * sp, village.y + 1.72 * sp, village.x - 0.5 * sp, village.y + 1.88 * sp, 1.05 * s));
    bgDecor.push(iconFence(village.x + 0.6 * sp, village.y + 1.88 * sp, village.x + 2.8 * sp, village.y + 1.72 * sp, 1.05 * s));
    bgDecor.push(iconLantern(village.x - 2.65 * sp, village.y + 0.1 * sp, 1.02 * s, 0.7));
    bgDecor.push(iconLantern(village.x + 2.75 * sp, village.y - 0.05 * sp, 1.02 * s, 1.8));
    // observatory
    bgDecor.push(iconObservatory(obs.x, obs.y, 1.08 * s));
    bgDecor.push(iconSnowPine(obs.x - 2.15 * sp, obs.y + 0.3 * sp, 0.95 * s, 0.8, 5.2, true));
    bgDecor.push(iconSnowFir(obs.x + 2.05 * sp, obs.y + 0.6 * sp, 0.85 * s, 1.4, 5.8, true));
    bgDecor.push(iconLantern(obs.x + 1.65 * sp, obs.y - 0.65 * sp, 0.95 * s, 2.4));
    // giant snowman + igloo
    const dirx = (giant.x - ringC.x) / (Math.hypot(giant.x - ringC.x, giant.y - ringC.y) || 1);
    const diry = (giant.y - ringC.y) / (Math.hypot(giant.x - ringC.x, giant.y - ringC.y) || 1);
    bgDecor.push(iconGiantSnowman(giant.x, giant.y, 1.12 * s));
    bgDecor.push(iconIgloo(giant.x + dirx * 1.5 * sp - diry * 0.22 * sp, giant.y + diry * 1.5 * sp + dirx * 0.22 * sp, 0.72 * s));
    bgDecor.push(iconSnowman(giant.x - diry * 1.28 * sp, giant.y + dirx * 1.28 * sp + 0.22 * sp, 0.78 * s, '#c8a55e'));
    bgDecor.push(iconCrystalIce(giant.x - dirx * 1.4 * sp, giant.y - diry * 1.4 * sp + 0.22 * sp, 0.72 * s, 1.3));

    /* ----- scatter ----- */
    function scatter(count, rad, tileMul, segMul, triesMul, fn) {
      let made = 0;
      let tries = 0;
      const maxTries = count * (triesMul || 90);
      while (made < count && tries < maxTries) {
        tries++;
        const x = 30 * s + rnd() * (L.width - 60 * s);
        const y = 30 * s + rnd() * (L.height - 60 * s);
        if (!clearFor(x, y, rad, tileMul, segMul)) continue;
        placed.push({ x, y, rad });
        bgDecor.push(fn(x, y, rnd));
        made++;
      }
    }

    scatter(46, 0.27, 0.68, 0.34, 140, (x, y, r) => {
      const sc = (0.8 + r() * 0.46) * s;
      return iconSnowPine(x, y, sc, (r() * 4).toFixed(1), (4.6 + r() * 2).toFixed(1), r() > 0.4);
    });
    scatter(16, 0.25, 0.66, 0.34, 140, (x, y, r) => {
      const sc = (0.74 + r() * 0.4) * s;
      return iconSnowFir(x, y, sc, (r() * 4).toFixed(1), (4.8 + r() * 2).toFixed(1), r() > 0.45);
    });
    scatter(30, 0.16, 0.56, 0.3, 120, (x, y, r) => iconBushSnow(x, y, (0.78 + r() * 0.46) * s, (r() * 5).toFixed(1)));
    scatter(26, 0.2, 0.62, 0.34, 120, (x, y, r) => iconRockSnow(x, y, (0.72 + r() * 0.62) * s));
    scatter(16, 0.16, 0.58, 0.32, 120, (x, y, r) => iconCrystalIce(x, y, (0.64 + r() * 0.42) * s, (r() * 3).toFixed(1)));
    scatter(10, 0.15, 0.56, 0.3, 120, (x, y, r) => {
      const scarves = ['#a86b64', '#5c8a95', '#c8a55e', '#7f7696'];
      return iconSnowman(x, y, (0.6 + r() * 0.32) * s, scarves[Math.floor(r() * scarves.length)]);
    });
    scatter(4, 0.15, 0.58, 0.3, 120, (x, y, r) => iconSled(x, y, (0.6 + r() * 0.24) * s));
    scatter(30, 0.12, 0.54, 0.25, 100, (x, y, r) => iconSnowdrift(x, y, (0.78 + r() * 0.55) * s));
    scatter(52, 0.04, 0.46, 0.08, 70, (x, y, r) => {
      const cols = ['#8fa3b0', '#7f94a3', '#9aacb6'];
      return iconDryGrass(x, y, (0.72 + r() * 0.5) * s, cols[Math.floor(r() * cols.length)]);
    });
    // lane lanterns
    let lanterns = 0;
    for (let tries = 0; tries < 600 && lanterns < 20; tries++) {
      const ch = L.chains[Math.floor(rnd() * L.chains.length)];
      if (!ch || ch.nodes.length < 2) continue;
      const k = Math.floor(rnd() * (ch.nodes.length - 1));
      const A = L.centers[ch.nodes[k]];
      const B = L.centers[ch.nodes[k + 1]];
      const t = 0.25 + rnd() * 0.5;
      const mx = A.x + (B.x - A.x) * t;
      const my = A.y + (B.y - A.y) * t;
      const dx = B.x - A.x;
      const dy = B.y - A.y;
      const L2 = Math.hypot(dx, dy) || 1;
      const side = rnd() > 0.5 ? 1 : -1;
      const off = (0.55 + rnd() * 0.16) * sp;
      const x = mx - (dy / L2) * off * side;
      const y = my + (dx / L2) * off * side;
      if (!clearFor(x, y, 0.13, 0.52, 0.26)) continue;
      placed.push({ x, y, rad: 0.13 });
      bgDecor.push(iconLantern(x, y, 0.82 * s, (rnd() * 2.5).toFixed(1)));
      lanterns++;
    }

    /* ----- smoke anchors ----- */
    smokeAnchors.forEach((a, i) => {
      fxDecor.push(iconSmoke(a.x, a.y - 14 * s, a.sc, 0.6 + i * 1.3, 4.4 + i * 0.6));
    });

    /* ----- snow glints ----- */
    let glints = 0;
    for (let tries = 0; tries < 600 && glints < 30; tries++) {
      const x = 30 * s + rnd() * (L.width - 60 * s);
      const y = 30 * s + rnd() * (L.height - 60 * s);
      if (!insideSnow(x, y, 0.4 * sp)) continue;
      const lx = (x - lake.x) / lake.rx;
      const ly = (y - lake.y) / lake.ry;
      if (lx * lx + ly * ly < 1.1) continue;
      let tooNear = false;
      for (const c of L.centers) if (dist(x, y, c.x, c.y) < 0.42 * sp) { tooNear = true; break; }
      if (tooNear) continue;
      fxDecor.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f((1.1 + rnd() * 1.1) * s)}" fill="#f2f8fb" opacity=".65" class="twinkle" style="animation-delay:-${(rnd() * 3).toFixed(1)}s;animation-duration:${(2.6 + rnd() * 2.5).toFixed(1)}s"/>`);
      glints++;
    }

    /* ----- star-tile sparkle group (moved by host renderStar) ----- */
    const starC = L.centers[starHome];
    if (starC) {
      let sfx = `<g data-star-fx transform="translate(${f(starC.x)} ${f(starC.y)})">`;
      sfx += `<circle r="${f(48 * s)}" fill="url(#pmGlowGold)" opacity=".24"/>`;
      const spOffsets = [[-42, -32, 0.9, 0.2], [38, -38, 0.75, 1.1], [44, 30, 0.85, 2.0], [-38, 34, 0.7, 0.6], [2, -52, 0.65, 1.6]];
      for (const [dx, dy, sc, dl] of spOffsets) sfx += iconSparkle(starC.x + dx * s, starC.y + dy * s, sc * s, dl);
      sfx += '</g>';
      fxDecor.push(sfx);
    }

    /* ----- pipe portals ----- */
    const pipes = L.pipeIds || [];
    pipes.forEach((id, i) => {
      const c = L.centers[id];
      fxDecor.push(iconPortalRing(c.x, c.y, s, (i * 1.7).toFixed(1), (i * 2.1).toFixed(1)));
    });
    for (let i = 0; i + 1 < pipes.length; i += 2) {
      const A = L.centers[pipes[i]];
      const B = L.centers[pipes[i + 1]];
      const bow = (i === 0 ? 0.55 : -0.5) * dist(A.x, A.y, B.x, B.y) * 0.22;
      fxDecor.push(iconPortalArc(A, B, bow, s));
    }

    /* ----- snowfall ----- */
    for (let i = 0; i < 78; i++) {
      const x = rnd() * L.width;
      const y = rnd() * L.height;
      const r = (1.0 + rnd() * 2.0) * s;
      const dur = (7 + rnd() * 9).toFixed(1);
      const del = (rnd() * 16).toFixed(1);
      const op = (0.32 + rnd() * 0.42).toFixed(2);
      fxDecor.push(iconSnowFlake(x, y, r, dur, del, op));
    }

    /* ----- defs ----- */
    const defs = `<defs>
      <radialGradient id="pmAuroraA" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#3f7a78" stop-opacity=".26"/><stop offset="100%" stop-color="#3f7a78" stop-opacity="0"/></radialGradient>
      <radialGradient id="pmAuroraB" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#576f9e" stop-opacity=".22"/><stop offset="100%" stop-color="#576f9e" stop-opacity="0"/></radialGradient>
      <radialGradient id="pmAuroraC" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#7d6f9d" stop-opacity=".2"/><stop offset="100%" stop-color="#7d6f9d" stop-opacity="0"/></radialGradient>
      <linearGradient id="pmAuroraBand1" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5f9a94" stop-opacity="0"/><stop offset=".45" stop-color="#7fb3a7" stop-opacity=".55"/><stop offset="1" stop-color="#6d86b1" stop-opacity="0"/></linearGradient>
      <linearGradient id="pmAuroraBand2" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6d86b1" stop-opacity="0"/><stop offset=".5" stop-color="#8a9bc4" stop-opacity=".5"/><stop offset="1" stop-color="#9a88b6" stop-opacity="0"/></linearGradient>
      <linearGradient id="pmAuroraBand3" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9a88b6" stop-opacity="0"/><stop offset=".5" stop-color="#8ea6b8" stop-opacity=".45"/><stop offset="1" stop-color="#6d86b1" stop-opacity="0"/></linearGradient>
      <radialGradient id="pmGlowMoon" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#e8dfc6" stop-opacity=".35"/><stop offset="100%" stop-color="#e8dfc6" stop-opacity="0"/></radialGradient>
      <radialGradient id="pmMoon" cx="42%" cy="38%" r="65%"><stop offset="0%" stop-color="#f3ecd9"/><stop offset=".7" stop-color="#e2d5b4"/><stop offset="1" stop-color="#c8b68d"/></radialGradient>
      <radialGradient id="pmGlowGold" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#e8ce93" stop-opacity=".55"/><stop offset=".55" stop-color="#c9974f" stop-opacity=".22"/><stop offset="100%" stop-color="#c9974f" stop-opacity="0"/></radialGradient>
      <radialGradient id="pmGlowCyan" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#c2e0e8" stop-opacity=".5"/><stop offset=".55" stop-color="#7da7b7" stop-opacity=".2"/><stop offset="100%" stop-color="#7da7b7" stop-opacity="0"/></radialGradient>
      <linearGradient id="pmSnow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e6eef3"/><stop offset=".55" stop-color="#d2dfe7"/><stop offset="1" stop-color="#b8cbd7"/></linearGradient>
      <linearGradient id="pmSnowBall" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f2f6f9"/><stop offset=".65" stop-color="#dbe6ec"/><stop offset="1" stop-color="#bdced9"/></linearGradient>
      <linearGradient id="pmSnowRoof" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0f5f8"/><stop offset="1" stop-color="#cddbe4"/></linearGradient>
      <linearGradient id="pmPine" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f8170"/><stop offset=".6" stop-color="#2a6658"/><stop offset="1" stop-color="#1a4a42"/></linearGradient>
      <linearGradient id="pmIce" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b4d3df"/><stop offset=".5" stop-color="#86acbe"/><stop offset="1" stop-color="#5f8599"/></linearGradient>
      <linearGradient id="pmWood" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#856146"/><stop offset="1" stop-color="#5a3f2e"/></linearGradient>
      <linearGradient id="pmStone" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9fafb9"/><stop offset="1" stop-color="#667987"/></linearGradient>
      <linearGradient id="pmDome" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dbe6ed"/><stop offset="1" stop-color="#8fa4b4"/></linearGradient>
      <linearGradient id="pmMountain" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#667a8d"/><stop offset="1" stop-color="#3a4b60"/></linearGradient>
      <linearGradient id="pmRock" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8c9ca6"/><stop offset="1" stop-color="#586b78"/></linearGradient>
      <linearGradient id="pmCrystal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ecf5f9"/><stop offset=".6" stop-color="#abcddb"/><stop offset="1" stop-color="#6f98ac"/></linearGradient>
      <linearGradient id="pmWindow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ecd29a"/><stop offset="1" stop-color="#c79658"/></linearGradient>
    </defs>`;

    const pathEls = chainDs
      .map((d, i) => `<path class="pm-chain ${L.chains[i].branch ? 'pm-branch' : ''}" data-chain="${i}" stroke-width="${f((L.chains[i].branch ? 7.4 : 9.2) * s)}" d="${d}"/>`)
      .join('');

    const bg = [
      defs,
      sky,
      `<g>${snowEdge}${snowFill}${snowLight}${snowTexture}</g>`,
      lakeSvg,
      `<g>${bgDecor.join('')}</g>`,
      `<g>${pathEls}</g>`,
    ].join('\n');
    const fx = `<g>${fxDecor.join('')}</g>`;
    return { width: L.width, height: L.height, bg, fx, chains: L.chains };
  }

  return { buildLayout, scene };
});
