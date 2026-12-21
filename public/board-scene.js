(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PMScene = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DEG = Math.PI / 180;

  function f(n) {
    return Math.round(n * 100) / 100;
  }
  function dist(ax, ay, bx, by) {
    return Math.hypot(ax - bx, ay - by);
  }
  function segDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax,
      dy = by - ay;
    const l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }
  function makeRng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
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
      const c1x = p1.x + (p2.x - p0.x) / 6,
        c1y = p1.y + (p2.y - p0.y) / 6;
      const c2x = p2.x - (p3.x - p1.x) / 6,
        c2y = p2.y - (p3.y - p1.y) / 6;
      d += ` C ${f(c1x)} ${f(c1y)}, ${f(c2x)} ${f(c2y)}, ${f(p2.x)} ${f(p2.y)}`;
    }
    return d;
  }
  function closedCurveD(points) {
    const n = points.length;
    let d = `M ${f(points[0].x)} ${f(points[0].y)}`;
    for (let i = 0; i < n; i++) {
      const p0 = points[(i - 1 + n) % n],
        p1 = points[i],
        p2 = points[(i + 1) % n],
        p3 = points[(i + 2) % n];
      const c1x = p1.x + (p2.x - p0.x) / 6,
        c1y = p1.y + (p2.y - p0.y) / 6;
      const c2x = p2.x - (p3.x - p1.x) / 6,
        c2y = p2.y - (p3.y - p1.y) / 6;
      d += ` C ${f(c1x)} ${f(c1y)}, ${f(c2x)} ${f(c2y)}, ${f(p2.x)} ${f(p2.y)}`;
    }
    return d + ' Z';
  }

  function buildLayout(board, opts) {
    opts = opts || {};
    const spacing = opts.spacing || 128;
    const pad = opts.pad != null ? opts.pad : Math.round(spacing * 4);
    const tiles = board.tiles,
      links = board.links;
    let minX = 1e9,
      maxX = -1e9,
      minY = 1e9,
      maxY = -1e9;
    for (const t of tiles) {
      minX = Math.min(minX, t.x);
      maxX = Math.max(maxX, t.x);
      minY = Math.min(minY, t.y);
      maxY = Math.max(maxY, t.y);
    }
    const width = Math.round((maxX - minX) * spacing + pad * 2);
    const height = Math.round((maxY - minY) * spacing + pad * 2);
    const centers = tiles.map((t) => ({ x: pad + (t.x - minX) * spacing, y: pad + (t.y - minY) * spacing }));
    const out = tiles.map(() => []),
      inc = tiles.map(() => []);
    for (const [a, b] of links) {
      if (out[a] && out[b]) {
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
    const pipeIds = [];
    for (let i = 0; i < tiles.length; i++) if (tiles[i].type === 'pipe') pipeIds.push(i);
    return {
      spacing,
      pad,
      width,
      height,
      scale: spacing / 128,
      minX,
      maxX,
      minY,
      maxY,
      centers,
      tiles,
      links,
      out,
      inc,
      special,
      chains,
      junctionIds,
      starHome: opts.starHome != null ? opts.starHome : 24,
      pipeIds,
    };
  }

  function g(x, y, sc, inner) {
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${sc.toFixed(3)})">${inner}</g>`;
  }

  /* ---------------- FOREST ICONS ---------------- */
  function fPine(x, y, sc, delay, dur, sway) {
    const sw = sway !== false;
    return g(x, y, sc, `<ellipse cx="0" cy="4" rx="28" ry="8" fill="rgba(0,0,0,.28)"/><rect x="-4.5" y="-34" width="9" height="35" rx="4" fill="#4a3327"/><g class="${sw ? 'sway' : ''}" style="${sw ? `animation-delay:${f(delay)}s;animation-duration:${f(dur)}s;` : ''}"><path d="M0 -112 L28 -68 L15 -68 L37 -30 L-37 -30 L-15 -68 L-28 -68 Z" fill="url(#pmPine)"/><path d="M0 -112 L15 -86 L6 -86 L22 -58 L-22 -58 L-6 -86 L-15 -86 Z" fill="rgba(190,235,215,.13)"/><path d="M-37 -30 L37 -30 L31 -20 L-31 -20 Z" fill="#0b2a23" opacity=".5"/></g>`);
  }
  function fTree(x, y, sc, delay, dur, sway) {
    const sw = sway !== false;
    return g(x, y, sc, `<ellipse cx="0" cy="4" rx="26" ry="8" fill="rgba(0,0,0,.28)"/><rect x="-5" y="-40" width="10" height="41" rx="4" fill="#563a2c"/><g class="${sw ? 'sway' : ''}" style="${sw ? `animation-delay:${f(delay)}s;animation-duration:${f(dur)}s;` : ''}"><circle cx="-20" cy="-56" r="24" fill="#2a624c"/><circle cx="20" cy="-58" r="25" fill="#245643"/><circle cx="0" cy="-76" r="28" fill="url(#pmTreeRound)"/><circle cx="-11" cy="-84" r="13" fill="rgba(205,235,220,.11)"/><circle cx="13" cy="-50" r="4" fill="#c998aa" opacity=".7"/><circle cx="-15" cy="-47" r="3.5" fill="#d3ad6b" opacity=".75"/></g>`);
  }
  function fBush(x, y, sc, delay) {
    return g(x, y, sc, `<ellipse cx="0" cy="2" rx="24" ry="6" fill="rgba(0,0,0,.24)"/><g class="sway" style="animation-delay:-${f(delay)}s;animation-duration:5.6s"><circle cx="-15" cy="-7" r="14" fill="#2c6c52"/><circle cx="14" cy="-6" r="13" fill="#285f4b"/><circle cx="0" cy="-15" r="16" fill="#397b5f"/><circle cx="-4" cy="-19" r="6" fill="rgba(205,235,220,.1)"/><circle cx="9" cy="-11" r="2.5" fill="#d3ad6b" opacity=".75"/><circle cx="-9" cy="-9" r="2.2" fill="#c998aa" opacity=".75"/></g>`);
  }
  function fRock(x, y, sc) {
    return g(x, y, sc, `<ellipse cx="0" cy="3" rx="27" ry="8" fill="rgba(0,0,0,.26)"/><path d="M-25 2 L-19 -23 L-6 -35 L15 -31 L26 -10 L21 3 Z" fill="url(#pmRock)"/><path d="M-19 -23 L-6 -35 L2 -20 L-11 -7 Z" fill="rgba(255,255,255,.08)"/><path d="M15 -31 L26 -10 L10 -8 Z" fill="rgba(0,0,0,.16)"/><path d="M-20 -4 Q-8 -13 4 -7 Q12 -9 19 -5" stroke="#3a755d" stroke-width="3" fill="none" opacity=".5" stroke-linecap="round"/>`);
  }
  function fMush(x, y, sc, cyan) {
    const grad = cyan ? 'pmShroomC' : 'pmShroomP';
    const glow = cyan ? 'pmGlowCyan' : 'pmGlowPink';
    return g(x, y, sc, `<ellipse cx="0" cy="2" rx="12" ry="4" fill="rgba(0,0,0,.22)"/><ellipse cx="0" cy="-18" rx="30" ry="21" fill="url(#${glow})" opacity=".24" class="pulse"/><path d="M-5 0 C-4 -12 -4 -18 0 -22 C4 -18 4 -12 5 0 Z" fill="#d3c8b4"/><path d="M-18 -20 C-18 -36 18 -36 18 -20 C11 -15 -11 -15 -18 -20 Z" fill="url(#${grad})"/><circle cx="-7" cy="-23" r="3" fill="rgba(255,255,255,.5)"/><circle cx="6" cy="-26" r="2.4" fill="rgba(255,255,255,.45)"/><circle cx="1" cy="-19" r="2" fill="rgba(255,255,255,.4)"/>`);
  }
  function fCrystal(x, y, sc, cyan) {
    const grad = cyan ? 'pmCrystalC' : 'pmCrystal';
    return g(x, y, sc, `<ellipse cx="0" cy="3" rx="20" ry="6" fill="rgba(0,0,0,.24)"/><ellipse cx="0" cy="-26" rx="30" ry="27" fill="url(#pmGlowCyan)" opacity=".2" class="pulse"/><path d="M0 -8 L-8 -48 L0 -72 L8 -48 Z" fill="url(#${grad})"/><path d="M-9 -4 L-19 -36 L-10 -56 L-4 -34 Z" fill="url(#${grad})" opacity=".9"/><path d="M9 -4 L19 -32 L10 -52 L4 -32 Z" fill="url(#${grad})" opacity=".86"/><path d="M0 -70 L0 -16" stroke="rgba(255,255,255,.3)" stroke-width="1.6"/>`);
  }
  function lantern(x, y, sc, delay) {
    return g(x, y, sc, `<ellipse cx="0" cy="3" rx="13" ry="5" fill="rgba(0,0,0,.24)"/><rect x="-2.4" y="-56" width="4.8" height="58" rx="2.4" fill="#3f2d24"/><path d="M0 -54 Q10 -62 16 -52" stroke="#3f2d24" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="16" cy="-44" r="28" fill="url(#pmGlowGold)" opacity=".3" class="flicker" style="animation-delay:-${f(delay)}s"/><rect x="9" y="-51" width="14" height="16" rx="4" fill="#d3ad6b" stroke="#8a4c1f" stroke-width="2"/><rect x="11" y="-55" width="10" height="4" rx="2" fill="#6f3b17"/><circle cx="16" cy="-43" r="2.4" fill="#efe3bd"/>`);
  }
  function fTent(x, y, sc, variant, delay) {
    const a = variant ? '#6b98ad' : '#b0768d';
    const b = variant ? '#39586b' : '#74405a';
    return g(x, y, sc, `<ellipse cx="0" cy="2" rx="30" ry="8" fill="rgba(0,0,0,.27)"/><path d="M-28 0 L0 -58 L28 0 Z" fill="${a}"/><path d="M-16 0 L0 -34 L16 0 Z" fill="#17242a"/><path d="M-28 0 L-14 -29 L-4 -8 L-18 0 Z" fill="${b}" opacity=".65"/><path d="M28 0 L14 -29 L4 -8 L18 0 Z" fill="${b}" opacity=".55"/><path d="M-28 0 L0 -58 L28 0" fill="none" stroke="#2f241d" stroke-width="2.4"/><path class="flag-wave" style="--del:-${f(delay)}s" d="M0 -58 L0 -78 L17 -72 L0 -66 Z" fill="#d3ad6b"/><circle cx="-14" cy="-8" r="2" fill="rgba(239,227,189,.55)"/><circle cx="14" cy="-8" r="2" fill="rgba(239,227,189,.55)"/>`);
  }
  function windmill(x, y, sc) {
    return g(x, y, sc, `<ellipse cx="0" cy="4" rx="34" ry="10" fill="rgba(0,0,0,.25)"/><path d="M-17 2 L-11 -68 L11 -68 L17 2 Z" fill="#d0c5b0"/><path d="M-11 -68 L0 -86 L11 -68 Z" fill="#8a4c1f"/><rect x="-4" y="-22" width="8" height="20" rx="2" fill="#3f2d24"/><rect x="-3" y="-48" width="6" height="8" rx="1.5" fill="#d3ad6b"/><g transform="translate(0 -64)"><g class="spin"><g><rect x="-3" y="-46" width="6" height="42" rx="2" fill="#d8cbb2" stroke="#6b4a30" stroke-width="1.6"/><rect x="-3" y="4" width="6" height="42" rx="2" fill="#d8cbb2" stroke="#6b4a30" stroke-width="1.6"/><rect x="-46" y="-3" width="42" height="6" rx="2" fill="#d8cbb2" stroke="#6b4a30" stroke-width="1.6"/><rect x="4" y="-3" width="42" height="6" rx="2" fill="#d8cbb2" stroke="#6b4a30" stroke-width="1.6"/></g></g><circle r="5.5" fill="#5b3b2c"/><circle r="2.4" fill="#d3ad6b"/></g>`);
  }
  function ruins(x, y, sc) {
    return g(x, y, sc, `<ellipse cx="0" cy="3" rx="34" ry="9" fill="rgba(0,0,0,.25)"/><path d="M-31 2 L-25 -46 L-13 -46 L-12 2 Z" fill="url(#pmRock)"/><path d="M12 2 L13 -46 L25 -46 L31 2 Z" fill="url(#pmRock)"/><path d="M-35 -46 L35 -46 L30 -60 L-30 -60 Z" fill="url(#pmRock)"/><path d="M-8 -46 L-2 -54 L8 -50 L12 -60" fill="none" stroke="rgba(20,30,30,.45)" stroke-width="2"/><circle cx="0" cy="-27" r="10" fill="none" stroke="#8fb8b0" stroke-width="2.4" class="pulse"/><path d="M0 -34 L0 -20 M-6 -27 L6 -27" stroke="#abc6bf" stroke-width="2" opacity=".7"/><path d="M-25 -4 Q-20 -16 -17 -22 M24 -8 Q22 -20 19 -28" stroke="#3d725b" stroke-width="4" fill="none" stroke-linecap="round" opacity=".8"/>`);
  }
  function greatTree(x, y, sc) {
    return g(x, y, sc, `<ellipse cx="0" cy="8" rx="66" ry="18" fill="rgba(0,0,0,.32)"/><ellipse cx="0" cy="-48" rx="104" ry="76" fill="url(#pmGlowCyan)" opacity=".1"/><path d="M-14 6 C-11 -28 -15 -54 -8 -78 L10 -78 C15 -54 11 -28 15 6 Z" fill="#4a3327"/><g class="sway" style="animation-duration:6.4s"><circle cx="-50" cy="-86" r="37" fill="#245643"/><circle cx="52" cy="-92" r="39" fill="#21513f"/><circle cx="-10" cy="-110" r="44" fill="#2a624c"/><circle cx="28" cy="-122" r="37" fill="#3c7c62"/><circle cx="-34" cy="-122" r="31" fill="#36735a"/><circle cx="-6" cy="-140" r="29" fill="url(#pmTreeRound)"/><circle cx="-26" cy="-110" r="12" fill="rgba(205,235,220,.09)"/><circle cx="34" cy="-104" r="4.4" fill="#d3ad6b"/><circle cx="-46" cy="-78" r="4" fill="#d3ad6b"/><circle cx="14" cy="-82" r="3.8" fill="#c998aa"/></g><line x1="-36" y1="-68" x2="-36" y2="-54" stroke="#3f2d24" stroke-width="2"/><circle cx="-36" cy="-50" r="5.6" fill="#d3ad6b" class="flicker"/><circle cx="-36" cy="-50" r="17" fill="url(#pmGlowGold)" opacity=".24"/><line x1="38" y1="-76" x2="38" y2="-60" stroke="#3f2d24" stroke-width="2"/><circle cx="38" cy="-56" r="5.6" fill="#d3ad6b" class="flicker" style="animation-delay:-.9s"/><circle cx="38" cy="-56" r="17" fill="url(#pmGlowGold)" opacity=".24"/><path d="M0 2 Q-40 14 -56 38" fill="none" stroke="#775b3c" stroke-width="3"/><rect x="-64" y="36" width="20" height="5" rx="2.5" fill="#9c7445" transform="rotate(10 -54 38)"/>`);
  }
  function campfire(x, y, sc, delay) {
    return g(x, y, sc, `<ellipse cx="0" cy="3" rx="22" ry="7" fill="rgba(0,0,0,.26)"/><ellipse cx="0" cy="-12" rx="36" ry="28" fill="url(#pmGlowGold)" opacity=".22" class="flicker" style="animation-delay:-${f(delay)}s"/><path d="M-14 0 L12 -8 M-12 -8 L14 0" stroke="#4a3327" stroke-width="5" stroke-linecap="round"/><g class="flicker" style="animation-delay:-${f(delay)}s"><path d="M0 -4 C10 -14 8 -26 0 -36 C-8 -26 -10 -14 0 -4 Z" fill="#b97f4a"/><path d="M0 -6 C5 -13 5 -21 0 -27 C-5 -21 -5 -13 0 -6 Z" fill="#e6ce9a"/></g><circle cx="-18" cy="-4" r="3" fill="#6b6a72"/><circle cx="18" cy="-4" r="3" fill="#6b6a72"/>`);
  }
  function bunting(p1, p2, s, sag) {
    const mx = (p1.x + p2.x) / 2,
      my = (p1.y + p2.y) / 2 + sag * s;
    const cols = ['#ad747b', '#c8a55e', '#6f9f86', '#8f82a8', '#b0768d', '#6b98ad', '#c8a55e', '#6f9f86'];
    let flags = '';
    for (let i = 0; i <= 7; i++) {
      const t = 0.1 + (i * 0.8) / 7,
        u = 1 - t;
      const x = u * u * p1.x + 2 * u * t * mx + t * t * p2.x;
      const y = u * u * p1.y + 2 * u * t * my + t * t * p2.y;
      flags += `<path class="flag-wave" style="--del:-${f(i * 0.27)}s;transform-origin:50% 0%" d="M${f(x - 6 * s)} ${f(y)} L${f(x + 6 * s)} ${f(y)} L${f(x)} ${f(y + 13 * s)} Z" fill="${cols[i % cols.length]}"/>`;
    }
    return `<line x1="${f(p1.x)}" y1="${f(p1.y)}" x2="${f(p1.x)}" y2="${f(p1.y - 70 * s)}" stroke="#3f2d24" stroke-width="${f(3.4 * s)}"/><line x1="${f(p2.x)}" y1="${f(p2.y)}" x2="${f(p2.x)}" y2="${f(p2.y - 70 * s)}" stroke="#3f2d24" stroke-width="${f(3.4 * s)}"/><path d="M${f(p1.x)} ${f(p1.y - 70 * s)} Q ${f(mx)} ${f(my * 2 - (p1.y + p2.y) / 2 - 70 * s)} ${f(p2.x)} ${f(p2.y - 70 * s)}" fill="none" stroke="#5e4a35" stroke-width="${f(2.4 * s)}"/>${flags}`;
  }
  function fGrass(x, y, sc, c) {
    return g(x, y, sc, `<path d="M-5 0 L-7 -8 M0 0 L0 -11 M5 0 L7 -9" stroke="${c}" stroke-width="2" stroke-linecap="round" fill="none"/>`);
  }
  function flower(x, y, sc, c1, c2) {
    return g(x, y, sc, `<path d="M0 0 L0 -12 M0 -4 L-3 -8 M0 -5 L3 -9" stroke="#3a7b5f" stroke-width="2" stroke-linecap="round"/><circle cx="0" cy="-13" r="3.2" fill="${c1}"/><circle cx="-4" cy="-11" r="2.2" fill="${c2}"/><circle cx="4" cy="-11" r="2.2" fill="${c2}"/>`);
  }
  function lilyPad(x, y, sc, fl) {
    return g(x, y, sc, `<path d="M0 0 L12 -5 A13 9 0 1 0 8 6 Z" fill="#3a755d"/><path d="M-6 -2 Q0 -6 6 -3" stroke="rgba(205,235,220,.2)" stroke-width="1.5" fill="none"/>${fl ? `<circle cx="2" cy="-2" r="3.6" fill="#cfa3b8"/><circle cx="-2" cy="-3" r="3" fill="#dcc4cc"/><circle cx="0" cy="-1" r="1.8" fill="#ddcaa0"/>` : ''}`);
  }
  function reeds(x, y, sc, n) {
    let s = '';
    for (let i = 0; i < n; i++) {
      const dx = (i - (n - 1) / 2) * 6;
      s += `<path d="M${dx} 0 Q${dx + (i % 2 ? 3 : -3)} -18 ${dx + (i % 2 ? 4 : -4)} -32" stroke="#3f7d64" stroke-width="3" fill="none" stroke-linecap="round"/><rect x="${dx + (i % 2 ? 2.5 : -5.5)}" y="-38" width="5" height="10" rx="2.4" fill="#5e4a35"/>`;
    }
    return g(x, y, sc, s);
  }
  function firefly(x, y, sc, dur, del) {
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${sc.toFixed(3)})"><g class="firefly" style="--dur:${f(dur)}s;--del:${f(del)}s"><circle r="9" fill="url(#pmGlowGold)" opacity=".35"/><circle r="2.2" fill="#e3d8b2"/></g></g>`;
  }
  function fish(x, y, sc, c1, dur, del) {
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${sc.toFixed(3)})"><g class="swim" style="--dur:${f(dur)}s;--del:${f(del)}s"><path d="M-12 0 C-5 -8 7 -7 12 0 C7 7 -5 8 -12 0 Z" fill="${c1}"/><path d="M-10 0 L-19 -6 L-16 0 L-19 6 Z" fill="${c1}" opacity=".8"/><circle cx="6" cy="-2" r="1.4" fill="#101820"/></g></g>`;
  }
  function skyLantern(x, y, sc, dur, del) {
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${sc.toFixed(3)})"><g class="floaty" style="--dur:${f(dur)}s;--del:${f(del)}s"><circle cx="0" cy="-8" r="30" fill="url(#pmGlowGold)" opacity=".16"/><path d="M-8 -4 C-10 -18 10 -18 8 -4 L5 6 L-5 6 Z" fill="#c08d57" stroke="#8a4c1f" stroke-width="1.6"/><ellipse cx="0" cy="0" rx="3.6" ry="5" fill="#e6dab6" opacity=".75" class="flicker"/><line x1="0" y1="6" x2="0" y2="14" stroke="#6f3b17" stroke-width="1.5"/></g></g>`;
  }
  function cloud(x, y, sc, dur, del) {
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${sc.toFixed(3)})"><g class="cloud-drift" style="animation-duration:${f(dur)}s;animation-delay:-${f(del)}s"><ellipse cx="-44" cy="6" rx="38" ry="16" fill="#b9c6dc" opacity=".07"/><ellipse cx="0" cy="-4" rx="46" ry="22" fill="#c4d0e2" opacity=".09"/><ellipse cx="44" cy="7" rx="36" ry="15" fill="#b9c6dc" opacity=".06"/><ellipse cx="8" cy="10" rx="58" ry="14" fill="#aebbd0" opacity=".05"/></g></g>`;
  }
  function smokePuff(x, y, sc, del, dur) {
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${sc.toFixed(3)})"><circle r="10" fill="url(#pmSmokeG)" class="smoke" style="--del:${f(del)}s;--dur:${f(dur)}s"/></g>`;
  }
  function sparkle(x, y, sc, del) {
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${sc.toFixed(3)})"><g class="twinkle" style="animation-delay:-${f(del)}s"><path d="M0 -10 L2.4 -2.4 L10 0 L2.4 2.4 L0 10 L-2.4 2.4 L-10 0 L-2.4 -2.4 Z" fill="#e3d8b2"/></g></g>`;
  }

  /* ---------------- WINTER ICONS ---------------- */
  function wPine(x, y, sc, delay, dur, sway) {
    const sw = sway !== false;
    return g(x, y, sc, `<ellipse cx="0" cy="4" rx="28" ry="8" fill="rgba(10,22,34,.25)"/><rect x="-4.5" y="-34" width="9" height="35" rx="4" fill="#4a3327"/><g class="${sw ? 'sway' : ''}" style="${sw ? `animation-delay:${f(delay)}s;animation-duration:${f(dur)}s;` : ''}"><path d="M0 -112 L26 -72 L14 -72 L34 -38 L16 -38 L42 -8 L-42 -8 L-16 -38 L-34 -38 L-14 -72 L-26 -72 Z" fill="url(#pmPineSnow)"/><path d="M0 -112 L16 -88 Q6 -94 -2 -89 Q-10 -84 -16 -88 Z" fill="#e8eff4"/><path d="M-25 -58 Q-12 -66 0 -62 Q12 -66 25 -58 L21 -52 Q10 -58 0 -55 Q-10 -58 -21 -52 Z" fill="#e2ecf2" opacity=".95"/><path d="M-34 -30 Q-16 -40 0 -35 Q16 -40 34 -30 L30 -24 Q15 -31 0 -28 Q-15 -31 -30 -24 Z" fill="#dce7ee" opacity=".9"/></g>`);
  }
  function wSnowman(x, y, sc, scarf) {
    const scf = scarf || '#a86b64';
    return g(x, y, sc, `<ellipse cx="0" cy="3" rx="20" ry="6" fill="rgba(10,22,34,.22)"/><circle cx="0" cy="-12" r="15" fill="#e6edf2"/><circle cx="0" cy="-34" r="12" fill="#eef4f7"/><circle cx="0" cy="-52" r="9" fill="#f2f6f8"/><path d="M-11 -42 Q0 -37 11 -42 L11 -38 Q0 -33 -11 -38 Z" fill="${scf}"/><path d="M9 -40 L17 -32 L13 -30 L8 -37 Z" fill="${scf}"/><circle cx="-3.2" cy="-54" r="1.4" fill="#26313a"/><circle cx="3.2" cy="-54" r="1.4" fill="#26313a"/><path d="M0 -51 L9 -48 L0 -46 Z" fill="#c7844f"/><circle cx="0" cy="-36" r="1.4" fill="#3a444d"/><circle cx="0" cy="-29" r="1.4" fill="#3a444d"/><path d="M-18 -36 L-27 -42 M18 -36 L27 -42" stroke="#4f3b2e" stroke-width="2" stroke-linecap="round"/><rect x="-9" y="-64" width="18" height="4" rx="1.5" fill="#3a3f47"/><rect x="-6" y="-73" width="12" height="10" rx="1.5" fill="#3a3f47"/>`);
  }
  function wCabin(x, y, sc, accent, mirror) {
    const mx = mirror ? -1 : 1;
    return g(x, y, sc, `<g transform="scale(${mx} 1)"><ellipse cx="0" cy="4" rx="46" ry="11" fill="rgba(10,20,30,.26)"/><rect x="-34" y="-46" width="68" height="48" rx="3" fill="#6d503c"/><rect x="-34" y="-46" width="68" height="8" fill="#7d5c45"/><path d="M-40 -44 L0 -80 L40 -44 Z" fill="#4a3228"/><path d="M-42 -44 L0 -82 L42 -44 L36 -38 L0 -70 L-36 -38 Z" fill="#e2ebf0"/><path d="M-36 -38 L-30 -34 M-20 -32 L-14 -28 M14 -28 L20 -32 M30 -34 L36 -38" stroke="#c9d8e2" stroke-width="3" stroke-linecap="round"/><rect x="-9" y="-36" width="18" height="36" rx="2" fill="#3a2a20"/><circle cx="5" cy="-18" r="1.4" fill="#d3ad6b"/><rect x="-27" y="-34" width="15" height="14" rx="2" fill="#d3ad6b" class="flicker"/><path d="M-27 -27 L-12 -27 M-19.5 -34 L-19.5 -20" stroke="#5a3a25" stroke-width="1.6"/><rect x="14" y="-34" width="15" height="14" rx="2" fill="#d3ad6b" class="flicker" style="animation-delay:-.8s"/><path d="M14 -27 L29 -27 M21.5 -34 L21.5 -20" stroke="#5a3a25" stroke-width="1.6"/><rect x="18" y="-72" width="12" height="26" fill="#6f6360"/><rect x="16" y="-76" width="16" height="6" rx="2" fill="#d6e1e8"/><path d="M-42 -11 Q-20 -17 0 -13 Q24 -18 44 -10 L40 -4 Q18 -10 0 -7 Q-20 -10 -40 -4 Z" fill="#e1ebf1" opacity=".9"/></g>`);
  }
  function wObservatory(x, y, sc) {
    return g(x, y, sc, `<ellipse cx="0" cy="4" rx="40" ry="11" fill="rgba(10,20,30,.25)"/><path d="M-30 4 L-24 -56 L24 -56 L30 4 Z" fill="url(#pmStone)"/><path d="M-34 -54 A34 32 0 0 1 34 -54 Z" fill="url(#pmDome)"/><path d="M-35 -54 A35 25 0 0 1 35 -54 L28 -50 A28 23 0 0 0 -28 -50 Z" fill="#e6eef3" opacity=".85"/><path d="M0 -84 L0 -70 L22 -64 L0 -58 Z" fill="#a86b64"/><rect x="-9" y="-30" width="18" height="34" rx="2" fill="#3f3a36"/><circle cx="4" cy="-13" r="1.4" fill="#d3ad6b"/><g transform="translate(2 -63)"><g class="spin-slow"><rect x="0" y="-4.5" width="54" height="9" rx="4" fill="#9fb2bf" stroke="#5a6b78" stroke-width="2"/><rect x="46" y="-6" width="10" height="12" rx="2" fill="#d3ad6b"/></g></g><circle cx="2" cy="-63" r="5" fill="#5a6b78"/><circle cx="-18" cy="-42" r="5" fill="#d3ad6b" class="flicker" style="animation-delay:-.5s"/><path d="M-44 -4 Q-20 -12 0 -8 Q22 -13 46 -3 L42 4 L-42 4 Z" fill="#e0eaf0" opacity=".9"/>`);
  }
  function wSled(x, y, sc) {
    return g(x, y, sc, `<ellipse cx="0" cy="4" rx="24" ry="6" fill="rgba(10,20,30,.2)"/><path d="M-22 8 Q-28 2 -20 -2 L22 -2 Q30 0 26 8" fill="none" stroke="#5e4534" stroke-width="4" stroke-linecap="round"/><path d="M-16 -2 L-13 -14 M16 -2 L13 -14" stroke="#5e4534" stroke-width="3"/><rect x="-20" y="-15" width="40" height="7" rx="3" fill="#a86b64"/><rect x="-20" y="-7" width="40" height="5" rx="2" fill="#8d5a4c"/>`);
  }
  function wCrystal(x, y, sc) {
    return g(x, y, sc, `<ellipse cx="0" cy="3" rx="18" ry="5" fill="rgba(10,20,30,.2)"/><ellipse cx="0" cy="-22" rx="26" ry="22" fill="url(#pmGlowCyan)" opacity=".2" class="pulse"/><path d="M0 -6 L-7 -40 L0 -64 L7 -40 Z" fill="url(#pmCrystalIce)"/><path d="M-8 -3 L-16 -30 L-8 -48 L-3 -28 Z" fill="url(#pmCrystalIce)" opacity=".9"/><path d="M8 -3 L16 -26 L8 -44 L3 -26 Z" fill="url(#pmCrystalIce)" opacity=".85"/>`);
  }
  function wDrift(x, y, sc) {
    return g(x, y, sc, `<path d="M-26 4 Q-14 -12 2 -8 Q16 -14 28 4 Z" fill="#e2ecf2"/><path d="M-26 4 Q-10 0 0 3 Q14 -1 28 4 Z" fill="#9fb4c2" opacity=".45"/>`);
  }

  /* ---------------- DESERT ICONS ---------------- */
  function dPalm(x, y, sc, delay, dur) {
    return g(x, y, sc, `<ellipse cx="0" cy="4" rx="24" ry="7" fill="rgba(60,40,20,.2)"/><path d="M-4 4 C-3 -18 -8 -36 -2 -54 L5 -54 C3 -36 5 -18 6 4 Z" fill="#6d5238"/><path d="M-2 -30 L3 -32 M-3 -16 L4 -18 M-2 -44 L3 -45" stroke="#4d3a27" stroke-width="1.6"/><g class="sway" style="animation-delay:${f(delay)}s;animation-duration:${f(dur)}s"><path d="M0 -54 C-22 -68 -42 -62 -52 -46 C-36 -54 -20 -54 -2 -46 Z" fill="#3e7d62"/><path d="M0 -54 C22 -70 44 -64 54 -46 C38 -54 20 -54 2 -46 Z" fill="#3a745b"/><path d="M0 -54 C-10 -76 -28 -84 -44 -82 C-28 -72 -14 -62 0 -50 Z" fill="#4a8a6c"/><path d="M0 -54 C10 -78 28 -86 44 -84 C28 -72 14 -62 0 -50 Z" fill="#427d63"/><circle cx="0" cy="-50" r="4" fill="#7a5a38"/></g>`);
  }
  function dCactus(x, y, sc) {
    return g(x, y, sc, `<ellipse cx="0" cy="3" rx="16" ry="5" fill="rgba(60,40,20,.2)"/><rect x="-7" y="-42" width="14" height="46" rx="7" fill="#5d7d5f"/><path d="M-7 -22 Q-18 -22 -18 -34 Q-18 -40 -13 -40" fill="none" stroke="#5d7d5f" stroke-width="7" stroke-linecap="round"/><path d="M7 -16 Q16 -16 16 -27 Q16 -33 12 -33" fill="none" stroke="#5d7d5f" stroke-width="6" stroke-linecap="round"/><path d="M0 -38 L0 2" stroke="#4d6b50" stroke-width="1.5"/><circle cx="0" cy="-44" r="3" fill="#c998aa"/>`);
  }
  function dPyramid(x, y, sc) {
    return g(x, y, sc, `<ellipse cx="0" cy="4" rx="66" ry="15" fill="rgba(50,30,12,.25)"/><path d="M-62 2 L0 -86 L62 2 Z" fill="url(#pmSand)"/><path d="M0 -86 L62 2 L12 2 Z" fill="rgba(80,50,20,.26)"/><path d="M0 -86 L8 -72 L-8 -72 Z" fill="rgba(255,240,200,.16)"/><path d="M0 -86 L-22 2 M0 -86 L22 2" stroke="rgba(80,50,20,.22)" stroke-width="1.6"/><path d="M-7 2 L-4 -16 L4 -16 L7 2 Z" fill="#3c2b1a"/><path d="M-22 -14 L22 -14" stroke="rgba(80,50,20,.28)" stroke-width="1.5"/>`);
  }
  function dTent(x, y, sc) {
    return g(x, y, sc, `<ellipse cx="0" cy="3" rx="34" ry="8" fill="rgba(60,40,20,.2)"/><path d="M-30 0 Q-32 -26 0 -34 Q32 -26 30 0 Z" fill="#c8b08a"/><path d="M-30 0 Q-30 -20 -8 -30 L-8 0 Z" fill="#b06f5c"/><path d="M30 0 Q30 -20 8 -30 L8 0 Z" fill="#b06f5c"/><path d="M-27 0 L-27 -30 M27 0 L27 -30" stroke="#6d5238" stroke-width="3"/><path d="M-27 -26 Q0 -38 27 -26" fill="none" stroke="#7d5c45" stroke-width="2"/><path d="M-22 -20 Q0 -27 22 -20 L22 -15 Q0 -22 -22 -15 Z" fill="#7a8f86"/><rect x="-5" y="-10" width="10" height="10" fill="#4a3424"/><circle cx="0" cy="-36" r="3" fill="#d3ad6b"/>`);
  }
  function dObelisk(x, y, sc) {
    return g(x, y, sc, `<ellipse cx="0" cy="3" rx="16" ry="5" fill="rgba(60,40,20,.2)"/><path d="M-9 2 L-6 -66 L0 -78 L6 -66 L9 2 Z" fill="url(#pmSand)"/><path d="M0 -70 L4 -62 L0 -56 L-4 -62 Z" fill="#d3ad6b" opacity=".8"/><path d="M-5 -40 L5 -40 M-4 -28 L4 -28 M-3 -16 L3 -16" stroke="rgba(80,50,20,.35)" stroke-width="2"/>`);
  }
  function dRock(x, y, sc) {
    return g(x, y, sc, `<ellipse cx="0" cy="3" rx="24" ry="7" fill="rgba(60,40,20,.2)"/><path d="M-22 2 L-16 -16 L-2 -24 L15 -18 L24 -4 L18 4 Z" fill="url(#pmSandRock)"/><path d="M-16 -16 L-2 -24 L0 -12 L-12 -4 Z" fill="rgba(255,240,200,.16)"/><path d="M15 -18 L24 -4 L8 -3 Z" fill="rgba(50,30,10,.18)"/>`);
  }
  function dPot(x, y, sc) {
    return g(x, y, sc, `<ellipse cx="0" cy="2" rx="11" ry="4" fill="rgba(60,40,20,.2)"/><path d="M-9 -22 L-11 -10 Q-9 0 0 0 Q9 0 11 -10 L9 -22 Z" fill="#b0765a"/><path d="M-11 -20 L11 -20 L8 -14 L-8 -14 Z" fill="#8d5a44"/><path d="M-8 -8 Q0 -5 8 -8" stroke="rgba(255,220,180,.25)" stroke-width="2" fill="none"/>`);
  }
  function dDune(x, y, sc) {
    return g(x, y, sc, `<path d="M-30 4 Q-12 -10 6 -2 Q20 4 32 -2" fill="none" stroke="#b99c6d" stroke-width="3" stroke-linecap="round" opacity=".5"/><path d="M-22 11 Q-6 3 12 9" fill="none" stroke="#b99c6d" stroke-width="2.2" stroke-linecap="round" opacity=".32"/>`);
  }
  function dCamel(x, y, sc, delay) {
    return g(x, y, sc, `<ellipse cx="0" cy="4" rx="34" ry="8" fill="rgba(60,40,20,.2)"/><g class="sway" style="animation-delay:-${f(delay)}s;animation-duration:6s;transform-origin:50% 100%"><path d="M-26 -20 Q-22 -42 -8 -38 Q0 -54 10 -38 Q22 -44 26 -24 L22 -6 L14 -6 L12 -18 L2 -14 L-6 -6 L-14 -6 L-16 -20 L-22 -14 Z" fill="#b39066"/><path d="M22 -24 Q26 -44 32 -46 Q38 -44 36 -38 L32 -36 Q28 -30 26 -20 Z" fill="#a5835a"/><circle cx="34" cy="-42" r="1.6" fill="#2c2218"/></g>`);
  }

  /* ---------------- VOLCANIC ICONS ---------------- */
  function vDeadTree(x, y, sc, delay) {
    return g(x, y, sc, `<ellipse cx="0" cy="3" rx="18" ry="5" fill="rgba(0,0,0,.35)"/><g class="sway" style="animation-delay:-${f(delay)}s;animation-duration:5.4s"><path d="M-4 2 C-4 -16 -7 -32 -2 -48 L3 -48 C6 -32 4 -16 5 2 Z" fill="#3a3438"/><path d="M0 -34 C-10 -42 -16 -48 -20 -58 M1 -40 C10 -46 16 -52 20 -62 M0 -48 C-5 -56 -8 -64 -8 -72" stroke="#3a3438" stroke-width="3.4" fill="none" stroke-linecap="round"/><circle cx="-20" cy="-58" r="2.2" fill="#b9794f" opacity=".75"/><circle cx="20" cy="-62" r="2" fill="#b9794f" opacity=".65"/></g>`);
  }
  function vBasalt(x, y, sc) {
    return g(x, y, sc, `<ellipse cx="0" cy="3" rx="24" ry="7" fill="rgba(0,0,0,.35)"/><path d="M-22 2 L-18 -20 L-5 -30 L14 -24 L23 -6 L17 4 Z" fill="#3d3b46"/><path d="M-18 -20 L-5 -30 L1 -16 L-12 -6 Z" fill="rgba(255,255,255,.06)"/><path d="M14 -24 L23 -6 L8 -5 Z" fill="rgba(0,0,0,.2)"/><path d="M-8 -4 L-2 0 L3 -3" stroke="#9c6246" stroke-width="1.8" fill="none" opacity=".6"/>`);
  }
  function vObsidian(x, y, sc) {
    return g(x, y, sc, `<ellipse cx="0" cy="3" rx="18" ry="5" fill="rgba(0,0,0,.35)"/><ellipse cx="0" cy="-22" rx="24" ry="20" fill="url(#pmGlowEmber)" opacity=".16" class="pulse"/><path d="M0 -6 L-8 -42 L0 -68 L8 -42 Z" fill="url(#pmObsidian)"/><path d="M-8 -3 L-17 -32 L-9 -50 L-3 -30 Z" fill="url(#pmObsidian)" opacity=".95"/><path d="M8 -3 L17 -28 L9 -46 L3 -28 Z" fill="url(#pmObsidian)" opacity=".9"/><path d="M0 -64 L0 -14" stroke="rgba(190,150,130,.25)" stroke-width="1.4"/>`);
  }
  function vCrack(x, y, sc, delay) {
    return g(x, y, sc, `<ellipse cx="0" cy="-2" rx="22" ry="12" fill="url(#pmGlowEmber)" opacity=".14" class="flicker" style="animation-delay:-${f(delay)}s"/><path d="M-18 2 L-7 -5 L0 3 L8 -5 L18 2 M-7 -5 L-3 -12 M8 -5 L12 -10 M0 3 L3 10" fill="none" stroke="#a8603e" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity=".7"/><path d="M-14 1 L-7 -3 L0 1 L7 -3 L14 1" fill="none" stroke="#d39a66" stroke-width="1.3" stroke-linecap="round" opacity=".55"/>`);
  }
  function vCrater(x, y, sc) {
    return g(x, y, sc, `<ellipse cx="0" cy="6" rx="72" ry="24" fill="rgba(0,0,0,.35)"/><path d="M-64 2 Q-58 -24 -30 -30 Q-4 -40 24 -32 Q56 -26 64 2 Q48 20 0 22 Q-48 20 -64 2 Z" fill="#33323c"/><path d="M-44 0 Q-40 -18 -20 -22 Q0 -28 20 -22 Q44 -16 46 0 Q32 13 0 14 Q-32 13 -44 0 Z" fill="#181720"/><ellipse cx="0" cy="2" rx="34" ry="13" fill="url(#pmLava)" class="flicker"/><ellipse cx="0" cy="1" rx="20" ry="7" fill="#c99660" opacity=".45"/><path d="M-52 -6 L-36 -16 M52 -4 L36 -16 M-22 14 L-28 24 M24 12 L32 22" stroke="#9c6246" stroke-width="3" stroke-linecap="round" opacity=".6"/><path d="M-72 8 Q-88 2 -82 -10 M72 6 Q90 2 86 -8" stroke="#3d3b46" stroke-width="6" fill="none" stroke-linecap="round"/>`);
  }
  function vVent(x, y, sc, delay) {
    return g(x, y, sc, `<ellipse cx="0" cy="3" rx="18" ry="6" fill="rgba(0,0,0,.3)"/><path d="M-14 2 L-8 -14 L0 -18 L9 -13 L14 2 Z" fill="#3d3b46"/><ellipse cx="0" cy="-14" rx="6" ry="3" fill="#17161d"/><ellipse cx="0" cy="-16" rx="14" ry="10" fill="url(#pmGlowEmber)" opacity=".2" class="flicker" style="animation-delay:-${f(delay)}s"/>`);
  }

  /* ---------------- PORTALS / COMMON ---------------- */
  function portalRing(cx, cy, s, t1, t2) {
    return `<g transform="translate(${f(cx)} ${f(cy)})"><circle r="${f(46 * s)}" fill="url(#pmGlowCyan)" opacity=".12"/><g class="portal-spin" style="animation-delay:-${f(t1)}s;animation-duration:11s"><circle r="${f(42 * s)}" fill="none" stroke="#8fb8b0" stroke-width="${f(4.2 * s)}" stroke-dasharray="${f(10 * s)} ${f(13 * s)}" opacity=".72"/></g><g class="portal-spin-rev" style="animation-delay:-${f(t2)}s;animation-duration:15s"><circle r="${f(51 * s)}" fill="none" stroke="#a6b6c9" stroke-width="${f(2.4 * s)}" stroke-dasharray="${f(4 * s)} ${f(14 * s)}" opacity=".5"/></g></g>`;
  }
  function portalArc(a, b, bow, s) {
    const mx = (a.x + b.x) / 2,
      my = (a.y + b.y) / 2;
    const dx = b.x - a.x,
      dy = b.y - a.y,
      l = Math.hypot(dx, dy) || 1;
    const cx = mx - (dy / l) * bow,
      cy = my + (dx / l) * bow;
    return `<path class="portal-arc" d="M ${f(a.x)} ${f(a.y)} Q ${f(cx)} ${f(cy)} ${f(b.x)} ${f(b.y)}" stroke-width="${f(3.4 * s)}"/>`;
  }
  function snowflakeDot(x, y, sc, dur, del, op) {
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${sc.toFixed(3)})"><circle r="1.7" fill="#eef4f8" class="snow-fall" style="--dur:${f(dur)}s;--del:${f(del)}s;--op:${f(op)}"/></g>`;
  }
  function dustDot(x, y, sc, dur, del) {
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${sc.toFixed(3)})"><circle r="1.8" fill="#d8c293" class="dust" style="--dur:${f(dur)}s;--del:${f(del)}s"/></g>`;
  }
  function emberDot(x, y, sc, dur, del) {
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${sc.toFixed(3)})"><circle r="2" fill="#c7895a" class="ember" style="--dur:${f(dur)}s;--del:${f(del)}s"/></g>`;
  }

  const DEFS = `<defs>
    <radialGradient id="pmAuroraA" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#3a5f9e" stop-opacity=".10"/><stop offset="100%" stop-color="#3a5f9e" stop-opacity="0"/></radialGradient>
    <radialGradient id="pmAuroraB" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#7e5f9c" stop-opacity=".08"/><stop offset="100%" stop-color="#7e5f9c" stop-opacity="0"/></radialGradient>
    <radialGradient id="pmAuroraC" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#4f8f86" stop-opacity=".08"/><stop offset="100%" stop-color="#4f8f86" stop-opacity="0"/></radialGradient>
    <radialGradient id="pmMoon" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#f2ead6"/><stop offset="62%" stop-color="#e6d2a4"/><stop offset="100%" stop-color="#c3a676"/></radialGradient>
    <radialGradient id="pmGlowGold" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#e6ce9a" stop-opacity=".55"/><stop offset="55%" stop-color="#c99a58" stop-opacity=".2"/><stop offset="100%" stop-color="#c99a58" stop-opacity="0"/></radialGradient>
    <radialGradient id="pmGlowCyan" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#9dc9bf" stop-opacity=".42"/><stop offset="55%" stop-color="#6f9f96" stop-opacity=".16"/><stop offset="100%" stop-color="#6f9f96" stop-opacity="0"/></radialGradient>
    <radialGradient id="pmGlowPink" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#cfa3b8" stop-opacity=".42"/><stop offset="55%" stop-color="#a68cbd" stop-opacity=".16"/><stop offset="100%" stop-color="#a68cbd" stop-opacity="0"/></radialGradient>
    <radialGradient id="pmGlowEmber" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#c98a57" stop-opacity=".46"/><stop offset="60%" stop-color="#9c6246" stop-opacity=".16"/><stop offset="100%" stop-color="#9c6246" stop-opacity="0"/></radialGradient>
    <radialGradient id="pmSmokeG" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#aeb7c4" stop-opacity=".5"/><stop offset="100%" stop-color="#aeb7c4" stop-opacity="0"/></radialGradient>
    <linearGradient id="pmIsland" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d4038"/><stop offset=".55" stop-color="#173630"/><stop offset="1" stop-color="#112a2b"/></linearGradient>
    <radialGradient id="pmClearing" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#3c7261" stop-opacity=".26"/><stop offset="100%" stop-color="#35675a" stop-opacity="0"/></radialGradient>
    <linearGradient id="pmWater" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f6a77"/><stop offset=".5" stop-color="#28586a"/><stop offset="1" stop-color="#264659"/></linearGradient>
    <linearGradient id="pmPine" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4d9a77"/><stop offset="1" stop-color="#2a604a"/></linearGradient>
    <linearGradient id="pmTreeRound" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#438b6b"/><stop offset="1" stop-color="#1f5640"/></linearGradient>
    <linearGradient id="pmPineSnow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3d6f68"/><stop offset="1" stop-color="#1c443f"/></linearGradient>
    <linearGradient id="pmRock" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7d8f96"/><stop offset="1" stop-color="#465b64"/></linearGradient>
    <linearGradient id="pmStone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a8b3bb"/><stop offset="1" stop-color="#697884"/></linearGradient>
    <linearGradient id="pmDome" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d7e2ea"/><stop offset="1" stop-color="#8ea2b3"/></linearGradient>
    <linearGradient id="pmCrystal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9c7e2"/><stop offset=".5" stop-color="#a68cbd"/><stop offset="1" stop-color="#5d477a"/></linearGradient>
    <linearGradient id="pmCrystalC" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c0d4cd"/><stop offset=".5" stop-color="#7fa9a1"/><stop offset="1" stop-color="#395f5b"/></linearGradient>
    <linearGradient id="pmCrystalIce" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e7f1f5"/><stop offset=".5" stop-color="#a7c7d6"/><stop offset="1" stop-color="#6e96ab"/></linearGradient>
    <linearGradient id="pmShroomP" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfa3b8"/><stop offset="1" stop-color="#88455e"/></linearGradient>
    <linearGradient id="pmShroomC" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#abc6bf"/><stop offset="1" stop-color="#395f5b"/></linearGradient>
    <linearGradient id="pmSand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dfcda2"/><stop offset="1" stop-color="#a98a5d"/></linearGradient>
    <linearGradient id="pmSandRock" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c7ad7c"/><stop offset="1" stop-color="#8c6e47"/></linearGradient>
    <linearGradient id="pmObsidian" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b5f7a"/><stop offset=".5" stop-color="#423c50"/><stop offset="1" stop-color="#252230"/></linearGradient>
    <radialGradient id="pmLava" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#d39a66"/><stop offset="55%" stop-color="#ac6342"/><stop offset="100%" stop-color="#5c3227"/></radialGradient>
    <linearGradient id="pmCliff" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2d5a50"/><stop offset=".5" stop-color="#16363a"/><stop offset="1" stop-color="#06131b"/></linearGradient>
    <linearGradient id="pmCliffWinter" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9dbe5"/><stop offset=".5" stop-color="#89a9bd"/><stop offset="1" stop-color="#4c6c85"/></linearGradient>
    <linearGradient id="pmCliffDesert" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d3ba88"/><stop offset=".5" stop-color="#9d7c50"/><stop offset="1" stop-color="#5c452d"/></linearGradient>
    <linearGradient id="pmCliffVolcano" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4b4756"/><stop offset=".5" stop-color="#282632"/><stop offset="1" stop-color="#0e0d15"/></linearGradient>
    <linearGradient id="pmSurfaceShade" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity=".17"/><stop offset=".42" stop-color="#ffffff" stop-opacity="0"/><stop offset=".72" stop-color="#000000" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity=".32"/></linearGradient>
    <radialGradient id="pmSkyVignette" cx="50%" cy="48%" r="76%"><stop offset="0" stop-color="#1a2a55" stop-opacity=".18"/><stop offset=".55" stop-color="#050914" stop-opacity="0"/><stop offset="1" stop-color="#01030b" stop-opacity=".68"/></radialGradient>
    <filter id="pmLiftShadow" x="-18%" y="-25%" width="136%" height="165%"><feDropShadow dx="0" dy="30" stdDeviation="18" flood-color="#02050f" flood-opacity=".6"/></filter>
    <filter id="pmSoftShadow" x="-25%" y="-30%" width="150%" height="175%"><feDropShadow dx="9" dy="15" stdDeviation="8" flood-color="#02050f" flood-opacity=".5"/></filter>
  </defs>`;

  function scene(L, opts) {
    opts = opts || {};
    const s = L.scale,
      sp = L.spacing;
    const rnd = makeRng(opts.seed || 7731);
    const P = (tx, ty) => ({ x: L.pad + (tx - L.minX) * sp, y: L.pad + (ty - L.minY) * sp });
    const ringC = P(0, 0);
    const starHome = opts.starHome != null ? opts.starHome : L.starHome;
    const chainDs = L.chains.map((ch) => curveD(ch.nodes.map((id) => L.centers[id])));
    const chainSegs = L.chains.map((ch) =>
      ch.nodes.slice(0, -1).map((id, i) => {
        const A = L.centers[id],
          B = L.centers[ch.nodes[i + 1]];
        return [A.x, A.y, B.x, B.y];
      })
    );
    const allSegs = chainSegs.flat();
    const FORK_THEME = { 8: 'volcano', 22: 'winter', 32: 'desert' };
    const THEMES = {
      winter: { edge: '#718d9f', base: '#d4e0e8', light: '#e9f1f5', accent: '#c9a86a' },
      desert: { edge: '#a98a5b', base: '#d8c293', light: '#e7d6ad', accent: '#b0766d' },
      volcano: { edge: '#221f29', base: '#46434f', light: '#57535f', accent: '#b9794f' },
    };
    const forks = [];
    L.chains.forEach((ch, ci) => {
      if (!ch.branch || ch.nodes.length <= 10) return;
      const pts = ch.nodes.map((i) => L.centers[i]);
      const inner = pts.slice(1, -1);
      const cx = inner.reduce((a, p) => a + p.x, 0) / inner.length;
      const cy = inner.reduce((a, p) => a + p.y, 0) / inner.length;
      const theme = FORK_THEME[ch.nodes[0]] || 'winter';
      const pr = theme === 'winter' ? [4.15, 3.85] : theme === 'desert' ? [3.15, 2.85] : [3.05, 2.75];
      forks.push({
        ch,
        ci,
        nodes: ch.nodes,
        pts,
        segs: chainSegs[ci],
        cx,
        cy,
        theme,
        bandHalf: 1.82 * sp,
        padRx: pr[0] * sp,
        padRy: pr[1] * sp,
      });
    });
    const forkByCi = new Map(forks.map((f) => [f.ci, f]));

    function distPoly(x, y, segs) {
      let m = 1e9;
      for (const sg of segs) {
        const d = segDist(x, y, sg[0], sg[1], sg[2], sg[3]);
        if (d < m) m = d;
      }
      return m;
    }
    function forkZone(fk, x, y, marginPx) {
      if (distPoly(x, y, fk.segs) < fk.bandHalf - marginPx) return true;
      const rx = fk.padRx - marginPx,
        ry = fk.padRy - marginPx;
      if (rx <= 0 || ry <= 0) return false;
      const dx = (x - fk.cx) / rx,
        dy = (y - fk.cy) / ry;
      return dx * dx + dy * dy < 1;
    }
    function forkAt(x, y, marginPx) {
      for (const fk of forks) if (forkZone(fk, x, y, marginPx)) return fk;
      return null;
    }
    const islandRx = 11.95 * sp,
      islandRy = 9.85 * sp;
    function forestZone(x, y, marginPx) {
      const dx = (x - ringC.x) / (islandRx - marginPx),
        dy = (y - ringC.y) / (islandRy - marginPx);
      if (dx * dx + dy * dy >= 1) return false;
      for (const fk of forks) if (forkZone(fk, x, y, 0.1 * sp)) return false;
      return true;
    }

    // main forest landmarks positions
    const polar = (deg, rUnits) => ({
      x: ringC.x + Math.cos(deg * DEG) * rUnits * sp,
      y: ringC.y + Math.sin(deg * DEG) * rUnits * sp,
    });
    const campPos = polar(150, 5.05);
    const ruinsPos = polar(225, 5.05);
    const greatPos = polar(310, 5.05);
    const windPos = polar(45, 5.05);
    const lakeRx = 2.05 * sp,
      lakeRy = 1.42 * sp;
    const avoid = [
      { x: ringC.x, y: ringC.y, rx: lakeRx + 0.42 * sp, ry: lakeRy + 0.42 * sp },
      { x: campPos.x, y: campPos.y, r: 1.95 * sp },
      { x: ruinsPos.x, y: ruinsPos.y, r: 1.45 * sp },
      { x: greatPos.x, y: greatPos.y, r: 1.35 * sp },
      { x: windPos.x, y: windPos.y, r: 1.35 * sp },
    ];
    for (const fk of forks) {
      avoid.push({ x: fk.cx, y: fk.cy, r: (fk.theme === 'winter' ? 2.05 : fk.theme === 'desert' ? 1.7 : 1.55) * sp });
    }
    function inAvoid(x, y, extra) {
      for (const a of avoid) {
        if (a.r != null) {
          if (dist(x, y, a.x, a.y) < a.r + extra) return true;
        } else {
          const ax = a.rx + extra,
            ay = a.ry + extra;
          const dx = (x - a.x) / ax,
            dy = (y - a.y) / ay;
          if (dx * dx + dy * dy < 1) return true;
        }
      }
      return false;
    }

    const placed = [];
    const grid = new Map();
    const cell = sp * 0.95;
    const gkey = (x, y) => Math.floor(x / cell) + ',' + Math.floor(y / cell);
    function addPlaced(x, y, rad) {
      const o = { x, y, rad };
      placed.push(o);
      const k = gkey(x, y);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(o);
    }
    function nearPlaced(x, y, rad) {
      const gx = Math.floor(x / cell),
        gy = Math.floor(y / cell);
      for (let ix = gx - 1; ix <= gx + 1; ix++)
        for (let iy = gy - 1; iy <= gy + 1; iy++) {
          const arr = grid.get(ix + ',' + iy);
          if (!arr) continue;
          for (const o of arr) if (dist(x, y, o.x, o.y) < (o.rad + rad) * 0.82 * sp) return true;
        }
      return false;
    }
    function canPlace(x, y, rad, zoneFn, tileMul, segMul) {
      if (x < 24 * s || y < 24 * s || x > L.width - 24 * s || y > L.height - 24 * s) return false;
      if (!zoneFn(x, y, (rad + 0.15) * sp)) return false;
      const tmin = (tileMul == null ? 0.58 : tileMul) * sp + rad * sp;
      for (const c of L.centers) if (dist(x, y, c.x, c.y) < tmin) return false;
      const smin = (segMul == null ? 0.26 : segMul) * sp + rad * sp * 0.45;
      for (const sg of allSegs) if (segDist(x, y, sg[0], sg[1], sg[2], sg[3]) < smin) return false;
      if (inAvoid(x, y, rad * sp)) return false;
      if (nearPlaced(x, y, rad)) return false;
      return true;
    }
    function scatter(count, rad, zoneFn, tileMul, segMul, cb) {
      let placedN = 0,
        tries = 0;
      while (placedN < count && tries < count * 90) {
        tries++;
        const x = L.width * (0.05 + rnd() * 0.9),
          y = L.height * (0.05 + rnd() * 0.9);
        if (!canPlace(x, y, rad, zoneFn, tileMul, segMul)) continue;
        addPlaced(x, y, rad);
        cb(x, y, rnd);
        placedN++;
      }
    }
    function sampleFork(fk) {
      if (rnd() < 0.55) {
        const a = rnd() * Math.PI * 2,
          rr = Math.sqrt(rnd()) * 0.85;
        return { x: fk.cx + Math.cos(a) * fk.padRx * rr, y: fk.cy + Math.sin(a) * fk.padRy * rr };
      }
      const p = fk.pts[1 + Math.floor(rnd() * (fk.pts.length - 2))];
      const a = rnd() * Math.PI * 2,
        d = rnd() * fk.bandHalf * 0.9;
      return { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d };
    }

    const bg = [],
      fx = [];
    // sky defs
    const sky = [];
    sky.push(`<rect x="0" y="0" width="${L.width}" height="${L.height}" fill="#070b1c"/>`);
    sky.push(
      `<circle cx="${f(L.width * 0.14)}" cy="${f(L.height * 0.18)}" r="${f(sp * 7)}" fill="url(#pmAuroraA)"/><circle cx="${f(L.width * 0.86)}" cy="${f(L.height * 0.24)}" r="${f(sp * 6.5)}" fill="url(#pmAuroraB)"/><circle cx="${f(L.width * 0.52)}" cy="${f(L.height * 0.92)}" r="${f(sp * 7)}" fill="url(#pmAuroraC)"/>`
    );
    for (let i = 0; i < 72; i++) {
      const x = rnd() * L.width,
        y = rnd() * L.height,
        r = (0.6 + rnd() * 1.5) * s,
        op = 0.18 + rnd() * 0.38;
      const colors = ['#d8c79c', '#9fb0c2', '#d8dbe0'];
      const col = colors[Math.floor(rnd() * 3)];
      sky.push(
        i < 32
          ? `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${col}" opacity="${f(op)}" class="twinkle" style="animation-delay:-${f(rnd() * 4)}s"/>`
          : `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${col}" opacity="${f(op)}"/>`
      );
    }
    const moon = P(-16.8, -12.4);
    sky.push(
      `<circle cx="${f(moon.x)}" cy="${f(moon.y)}" r="${f(2.2 * sp)}" fill="url(#pmGlowGold)" opacity=".14"/><circle cx="${f(moon.x)}" cy="${f(moon.y)}" r="${f(1.02 * sp)}" fill="url(#pmMoon)"/><circle cx="${f(moon.x - 0.25 * sp)}" cy="${f(moon.y - 0.2 * sp)}" r="${f(0.2 * sp)}" fill="#c6aa77" opacity=".35"/><circle cx="${f(moon.x + 0.28 * sp)}" cy="${f(moon.y + 0.22 * sp)}" r="${f(0.15 * sp)}" fill="#c6aa77" opacity=".3"/><circle cx="${f(moon.x + 0.1 * sp)}" cy="${f(moon.y - 0.3 * sp)}" r="${f(0.11 * sp)}" fill="#c6aa77" opacity=".28"/>`
    );
    for (const [fx0, fy0, sc0, dur] of [
      [0.06, 0.42, 1.15, 42],
      [0.9, 0.12, 1.05, 50],
      [0.93, 0.78, 1.0, 46],
      [0.16, 0.86, 0.95, 38],
      [0.52, 0.96, 0.9, 54],
      [0.06, 0.08, 0.85, 44],
    ])
      sky.push(cloud(L.width * fx0, L.height * fy0, sc0 * s, dur, rnd() * 12));
    bg.push(...sky);
    bg.push(`<rect x="0" y="0" width="${L.width}" height="${L.height}" fill="url(#pmSkyVignette)"/>`);

    // main forest island blob – raised/extruded 3D landmass
    const islandPts = [];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const wob = 1 + 0.04 * Math.sin(3 * a + 0.7) + 0.026 * Math.cos(5 * a + 2.1);
      islandPts.push({ x: ringC.x + Math.cos(a) * islandRx * wob, y: ringC.y + Math.sin(a) * islandRy * wob });
    }
    const islandD = closedCurveD(islandPts);
    const cliffDepth = 46 * s;
    let island3d = `<g filter="url(#pmLiftShadow)">`;
    for (const k of [1, 0.82, 0.64, 0.46, 0.28, 0.1]) {
      island3d += `<path d="${islandD}" transform="translate(0 ${f(cliffDepth * k)})" fill="url(#pmCliff)" stroke="#06141b" stroke-width="${f(2.2 * s)}"/>`;
    }
    island3d += `<path d="${islandD}" fill="url(#pmIsland)" stroke="#3c7d6e" stroke-width="${f(4.6 * s)}"/>`;
    island3d += `<path d="${islandD}" fill="url(#pmSurfaceShade)"/>`;
    island3d += `<path d="${islandD}" fill="none" stroke="rgba(214,247,227,.18)" stroke-width="${f(2.4 * s)}" transform="translate(0 ${f(-2.4 * s)})"/>`;
    island3d += `</g>`;
    bg.push(island3d);
    // clearing patches on forest island
    for (const [cx0, cy0, rx0, ry0] of [
      [campPos.x, campPos.y, 2.6, 1.9],
      [greatPos.x, greatPos.y, 2.1, 1.8],
      [windPos.x, windPos.y, 1.8, 1.7],
      [ruinsPos.x, ruinsPos.y, 1.7, 1.5],
      [ringC.x, ringC.y, 4.0, 3.1],
    ]) {
      bg.push(`<ellipse cx="${f(cx0)}" cy="${f(cy0)}" rx="${f(rx0 * sp)}" ry="${f(ry0 * sp)}" fill="url(#pmClearing)"/>`);
    }

    // fork themed terrains
    const forkTerrain = [];
    for (const fk of forks) {
      const th = THEMES[fk.theme];
      const padPts = [];
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const w = 1 + 0.05 * Math.sin(3 * a + fk.ci) + 0.03 * Math.cos(5 * a + 1.1);
        padPts.push({ x: fk.cx + Math.cos(a) * fk.padRx * w, y: fk.cy + Math.sin(a) * fk.padRy * w });
      }
      const padD = closedCurveD(padPts);
      const ew = fk.bandHalf * 2 + 0.56 * sp,
        bw = fk.bandHalf * 2,
        lw = fk.bandHalf * 1.15;
      const cliffGrad =
        fk.theme === 'winter' ? 'url(#pmCliffWinter)' : fk.theme === 'desert' ? 'url(#pmCliffDesert)' : 'url(#pmCliffVolcano)';
      const depth = (fk.theme === 'winter' ? 38 : 33) * s;
      forkTerrain.push(`<g filter="url(#pmLiftShadow)">`);
      for (const k of [1, 0.8, 0.6, 0.4, 0.2]) {
        forkTerrain.push(
          `<path d="${chainDs[fk.ci]}" transform="translate(0 ${f(depth * k)})" fill="none" stroke="${cliffGrad}" stroke-width="${f(ew)}" stroke-linecap="round" stroke-linejoin="round"/><path d="${padD}" transform="translate(0 ${f(depth * k)})" fill="${cliffGrad}" stroke="#07141a" stroke-width="${f(2 * s)}"/>`
        );
      }
      forkTerrain.push(`<path d="${chainDs[fk.ci]}" fill="none" stroke="${th.edge}" stroke-width="${f(ew)}" stroke-linecap="round" stroke-linejoin="round" opacity=".92"/><path d="${padD}" fill="${th.edge}" opacity=".92" stroke="#09161b" stroke-width="${f(2.4 * s)}"/>`);
      forkTerrain.push(`<path d="${chainDs[fk.ci]}" fill="none" stroke="${th.base}" stroke-width="${f(bw)}" stroke-linecap="round" stroke-linejoin="round"/><path d="${padD}" fill="${th.base}"/>`);
      forkTerrain.push(`<path d="${padD}" fill="url(#pmSurfaceShade)"/>`);
      forkTerrain.push(`<path d="${chainDs[fk.ci]}" fill="none" stroke="${th.light}" stroke-width="${f(lw)}" stroke-linecap="round" stroke-linejoin="round" opacity=".42"/><path d="${chainDs[fk.ci]}" fill="none" stroke="rgba(255,255,255,.16)" stroke-width="${f(2.2 * s)}" stroke-linecap="round" stroke-linejoin="round" transform="translate(0 ${f(-3 * s)})"/>`);
      forkTerrain.push(`</g>`);
    }
    bg.push(...forkTerrain);

    // forest lake
    const lakePts = [];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const w = 1 + 0.06 * Math.sin(3 * a + 1.4) + 0.03 * Math.cos(4 * a);
      lakePts.push({ x: ringC.x + Math.cos(a) * lakeRx * w, y: ringC.y + Math.sin(a) * lakeRy * w });
    }
    const lakeD = closedCurveD(lakePts);
    bg.push(
      `<path d="${lakeD}" fill="none" stroke="#05161a" stroke-width="${f(18 * s)}" opacity=".55" transform="translate(0 ${f(7 * s)})"/><path d="${lakeD}" fill="none" stroke="#1b4b45" stroke-width="${f(16 * s)}" opacity=".8"/><path d="${lakeD}" fill="url(#pmWater)" stroke="#4b8575" stroke-width="${f(4.2 * s)}" opacity=".96"/><path d="${lakeD}" fill="url(#pmSurfaceShade)" opacity=".65"/><path d="${lakeD}" fill="none" stroke="rgba(213,240,234,.3)" stroke-width="${f(2.4 * s)}" transform="translate(0 ${f(-3 * s)})"/><ellipse cx="${f(ringC.x - lakeRx * 0.2)}" cy="${f(ringC.y - lakeRy * 0.25)}" rx="${f(lakeRx * 0.55)}" ry="${f(lakeRy * 0.42)}" fill="#8fb6bf" opacity=".14"/>`
    );
    for (let i = 0; i < 4; i++) {
      const a = rnd() * Math.PI * 2,
        rr = rnd() * 0.45;
      const x = ringC.x + Math.cos(a) * lakeRx * rr,
        y = ringC.y + Math.sin(a) * lakeRy * rr;
      bg.push(`<path class="shimmer" style="--del:-${f(rnd() * 3)}s" d="M${f(x - 22 * s)} ${f(y)} Q${f(x)} ${f(y - 9 * s)} ${f(x + 22 * s)} ${f(y)}" fill="none" stroke="#b7d3d8" stroke-width="${f(2.6 * s)}" opacity=".3" stroke-linecap="round"/>`);
    }
    for (const [lx, ly, fl] of [
      [-0.62, -0.2, true],
      [0.5, 0.35, false],
      [0.25, -0.5, false],
      [-0.28, 0.42, false],
      [0.7, -0.1, true],
    ])
      bg.push(lilyPad(ringC.x + lx * lakeRx, ringC.y + ly * lakeRy, 0.95 * s, fl));
    for (const [rx, ry, n] of [
      [-1.02, 0.15, 4],
      [0.96, -0.42, 3],
      [0.1, 1.02, 4],
      [0.35, -1.02, 3],
    ])
      bg.push(reeds(ringC.x + rx * lakeRx, ringC.y + ry * lakeRy, 0.85 * s, n));
    // forest landmarks
    bg.push(greatTree(greatPos.x, greatPos.y, 1.28 * s));
    bg.push(windmill(windPos.x, windPos.y, 1.08 * s));
    bg.push(ruins(ruinsPos.x, ruinsPos.y, 1.05 * s));
    bg.push(fTent(campPos.x - 0.92 * sp, campPos.y - 0.1 * sp, 1.0 * s, 0, 0.4));
    bg.push(fTent(campPos.x + 0.88 * sp, campPos.y - 0.15 * sp, 0.95 * s, 1, 0.9));
    bg.push(campfire(campPos.x, campPos.y + 0.62 * sp, 0.82 * s, 0.3));
    bg.push(
      bunting(
        { x: campPos.x - 1.6 * sp, y: campPos.y - 0.15 * sp },
        { x: campPos.x + 1.55 * sp, y: campPos.y - 0.3 * sp },
        0.9 * s,
        0.5
      )
    );
    addPlaced(campPos.x, campPos.y, 1.5);
    addPlaced(ruinsPos.x, ruinsPos.y, 1.0);
    addPlaced(greatPos.x, greatPos.y, 1.0);
    addPlaced(windPos.x, windPos.y, 1.0);

    // forest scatter decor
    const forestPines = [];
    scatter(32, 0.27, forestZone, 0.67, 0.34, (x, y, r) => bg.push(fPine(x, y, (0.78 + r() * 0.4) * s, r() * 4, 4.6 + r() * 1.6, r() > 0.45)));
    scatter(20, 0.26, forestZone, 0.65, 0.32, (x, y, r) => bg.push(fTree(x, y, (0.76 + r() * 0.36) * s, r() * 4, 4.6 + r() * 1.4, r() > 0.4)));
    scatter(30, 0.16, forestZone, 0.54, 0.27, (x, y, r) => bg.push(fBush(x, y, (0.76 + r() * 0.42) * s, r() * 4)));
    scatter(20, 0.22, forestZone, 0.64, 0.32, (x, y, r) => bg.push(fRock(x, y, (0.66 + r() * 0.55) * s)));
    scatter(17, 0.14, forestZone, 0.5, 0.25, (x, y, r) => bg.push(fMush(x, y, (0.72 + r() * 0.36) * s, r() > 0.6)));
    scatter(11, 0.16, forestZone, 0.56, 0.28, (x, y, r) => bg.push(fCrystal(x, y, (0.58 + r() * 0.36) * s, r() > 0.5)));
    const fcols = [
      ['#d59ca4', '#e3cdd3'],
      ['#d9ba7a', '#e8ddba'],
      ['#aaa1c4', '#d5cee3'],
      ['#8fb3bd', '#cfe0e2'],
    ];
    scatter(32, 0.05, forestZone, 0.42, 0.08, (x, y, r) => {
      const c = fcols[Math.floor(r() * fcols.length)];
      bg.push(flower(x, y, (0.7 + r() * 0.45) * s, c[0], c[1]));
    });
    scatter(40, 0.03, forestZone, 0.38, 0.05, (x, y, r) => bg.push(fGrass(x, y, (0.7 + r() * 0.4) * s, r() > 0.5 ? '#3a7b5f' : '#4a8a6d')));
    // lanterns along forest chains (non-fork)
    let lanternsPlaced = 0;
    for (let tries = 0; tries < 400 && lanternsPlaced < 16; tries++) {
      const ciCandidates = [];
      for (let i = 0; i < L.chains.length; i++) if (!forkByCi.has(i)) ciCandidates.push(i);
      const ci = ciCandidates[Math.floor(rnd() * ciCandidates.length)];
      const segs = chainSegs[ci];
      const sg = segs[Math.floor(rnd() * segs.length)];
      const t = 0.2 + rnd() * 0.6;
      const ax = sg[0] + (sg[2] - sg[0]) * t,
        ay = sg[1] + (sg[3] - sg[1]) * t;
      const dx = sg[2] - sg[0],
        dy = sg[3] - sg[1],
        l = Math.hypot(dx, dy) || 1;
      const side = rnd() > 0.5 ? 1 : -1;
      const x = ax + (-dy / l) * side * 0.46 * sp,
        y = ay + (dx / l) * side * 0.46 * sp;
      if (!canPlace(x, y, 0.12, forestZone, 0.4, 0.36)) continue;
      addPlaced(x, y, 0.12);
      bg.push(lantern(x, y, 0.86 * s, rnd() * 2));
      lanternsPlaced++;
    }

    // fork biome landmarks & scatter
    let volcanoCraterPos = null;
    for (const fk of forks) {
      const th = THEMES[fk.theme];
      const zf = (x, y, m) => forkZone(fk, x, y, m);
      if (fk.theme === 'winter') {
        const cx = fk.cx,
          cy = fk.cy;
        const iceD = closedCurveD(
          Array.from({ length: 14 }, (_, i) => {
            const a = (i / 14) * Math.PI * 2,
              w = 1 + 0.06 * Math.sin(3 * a + 1) + 0.03 * Math.cos(4 * a);
            return { x: cx + 1.3 * sp + Math.cos(a) * 1.02 * sp * w, y: cy + 0.75 * sp + Math.sin(a) * 0.6 * sp * w };
          })
        );
        bg.push(
          wObservatory(cx - 0.65 * sp, cy - 0.18 * sp, 1.38 * s),
          wCabin(cx + 1.42 * sp, cy - 0.35 * sp, 1.12 * s, '#a86b64', true),
          `<path d="${iceD}" fill="url(#pmCrystalIce)" stroke="#8fb4c6" stroke-width="${f(3.2 * s)}" opacity=".9"/>`,
          wSled(cx - 1.35 * sp, cy + 1.12 * sp, 0.9 * s),
          wSnowman(cx + 1.05 * sp, cy + 1.5 * sp, 0.95 * s, '#5c8a95')
        );
        scatterInZone(fk, 20, 0.24, (x, y, r) => bg.push(wPine(x, y, (0.74 + r() * 0.4) * s, r() * 4, 4.6 + r() * 1.4, r() > 0.45)));
        scatterInZone(fk, 6, 0.16, (x, y, r) => bg.push(wSnowman(x, y, (0.6 + r() * 0.28) * s, r() > 0.5 ? '#5c8a95' : '#a86b64')));
        scatterInZone(fk, 8, 0.14, (x, y, r) => bg.push(wCrystal(x, y, (0.58 + r() * 0.38) * s)));
        scatterInZone(fk, 12, 0.14, (x, y, r) => bg.push(wDrift(x, y, (0.74 + r() * 0.5) * s)));
        // winter ambient fx
        for (let i = 0; i < 55; i++) {
          const p = sampleFork(fk);
          fx.push(snowflakeDot(p.x, p.y, 0.75 + rnd() * 0.85, 7 + rnd() * 8, rnd() * 12, f(0.35 + rnd() * 0.4)));
        }
        for (const [dx, sc0, del] of [
          [0.0, 0.62, 0],
          [0.1, 0.52, 1.4],
          [0.2, 0.44, 2.8],
        ])
          fx.push(smokePuff(cx + (1.1 + dx) * sp, cy - 1.0 * sp, sc0 * s, del, 5.5));
      } else if (fk.theme === 'desert') {
        const cx = fk.cx,
          cy = fk.cy;
        bg.push(dPyramid(cx - 0.55 * sp, cy - 0.3 * sp, 1.32 * s));
        bg.push(
          `<ellipse cx="${f(cx + 1.35 * sp)}" cy="${f(cy + 0.72 * sp)}" rx="${f(1.0 * sp)}" ry="${f(0.62 * sp)}" fill="#5c8a8a" stroke="#8a9a72" stroke-width="${f(3 * s)}" opacity=".85"/>`
        );
        bg.push(dPalm(cx + 0.55 * sp, cy + 0.48 * sp, 0.96 * s, 0.4, 5.2));
        bg.push(dPalm(cx + 1.78 * sp, cy + 0.58 * sp, 0.86 * s, 1.1, 5.7));
        bg.push(dTent(cx + 0.25 * sp, cy - 1.3 * sp, 0.95 * s));
        bg.push(dObelisk(cx + 1.95 * sp, cy - 0.78 * sp, 0.9 * s));
        bg.push(dCamel(cx - 1.85 * sp, cy + 0.78 * sp, 0.92 * s, 0.5));
        scatterInZone(fk, 13, 0.23, (x, y, r) => bg.push(dPalm(x, y, (0.68 + r() * 0.36) * s, r() * 4, 4.8 + r() * 1.2)));
        scatterInZone(fk, 10, 0.14, (x, y, r) => bg.push(dCactus(x, y, (0.66 + r() * 0.36) * s)));
        scatterInZone(fk, 11, 0.2, (x, y, r) => bg.push(dRock(x, y, (0.66 + r() * 0.52) * s)));
        scatterInZone(fk, 6, 0.09, (x, y, r) => bg.push(dPot(x, y, (0.6 + r() * 0.32) * s)));
        scatterInZone(fk, 14, 0.04, (x, y, r) => bg.push(fGrass(x, y, (0.65 + r() * 0.4) * s, '#9c8a5f')));
        scatterInZone(fk, 12, 0.12, (x, y, r) => bg.push(dDune(x, y, (0.7 + r() * 0.5) * s)));
        for (let i = 0; i < 26; i++) {
          const p = sampleFork(fk);
          fx.push(dustDot(p.x, p.y, 0.8 + rnd() * 0.9, 5 + rnd() * 5, rnd() * 8));
        }
      } else {
        const cx = fk.cx,
          cy = fk.cy;
        volcanoCraterPos = { x: cx, y: cy };
        bg.push(vCrater(cx, cy + 0.12 * sp, 1.28 * s));
        bg.push(vVent(cx - 1.75 * sp, cy - 0.55 * sp, 0.92 * s, 0.3));
        bg.push(vVent(cx + 1.65 * sp, cy + 0.65 * sp, 0.88 * s, 1.1));
        bg.push(vObsidian(cx - 1.35 * sp, cy + 1.05 * sp, 0.98 * s));
        bg.push(vObsidian(cx + 1.3 * sp, cy - 0.85 * sp, 0.9 * s));
        scatterInZone(fk, 14, 0.2, (x, y, r) => bg.push(vDeadTree(x, y, (0.64 + r() * 0.36) * s, r() * 4)));
        scatterInZone(fk, 18, 0.2, (x, y, r) => bg.push(vBasalt(x, y, (0.64 + r() * 0.54) * s)));
        scatterInZone(fk, 10, 0.15, (x, y, r) => bg.push(vObsidian(x, y, (0.55 + r() * 0.38) * s)));
        scatterInZone(fk, 12, 0.08, (x, y, r) => bg.push(vCrack(x, y, (0.66 + r() * 0.42) * s, r() * 2)));
        for (let i = 0; i < 34; i++) {
          const p = sampleFork(fk);
          fx.push(emberDot(p.x, p.y, 0.75 + rnd() * 0.9, 3.4 + rnd() * 3.4, rnd() * 8));
        }
        for (const [dx, dy, sc0, del, dur] of [
          [0, -0.5, 0.85, 0, 5.5],
          [0.25, -0.62, 0.7, 1.3, 6],
          [-0.25, -0.55, 0.7, 2.5, 6.5],
        ])
          fx.push(smokePuff(cx + dx * sp, cy + dy * sp, sc0 * s, del, dur));
        fx.push(smokePuff(cx - 1.55 * sp, cy - 1.0 * sp, 0.45 * s, 0.6, 5));
        fx.push(smokePuff(cx + 1.45 * sp, cy + 0.1 * sp, 0.42 * s, 1.8, 5.5));
      }
    }

    function scatterInZone(fk, count, rad, cb) {
      scatter(count, rad, (x, y, m) => forkZone(fk, x, y, m), 0.58, 0.28, cb);
    }

    // lane paths – dark extruded shadow under the raised track
    const pathShadow = L.chains
      .map((ch, i) => `<path class="pm-chain-shadow" d="${chainDs[i]}" stroke-width="${f((ch.branch ? 7.4 : 9.2) * s)}" transform="translate(0 ${f(8 * s)})"/>`)
      .join('');
    const pathMarkup = L.chains
      .map((ch, i) => {
        const fk = forkByCi.get(i);
        const theme = fk ? fk.theme : 'forest';
        return `<path class="pm-chain ${ch.branch ? 'pm-branch' : ''} pm-theme-${theme}" data-chain="${i}" d="${chainDs[i]}" stroke-width="${f((ch.branch ? 7.4 : 9.2) * s)}"/>`;
      })
      .join('');
    bg.push(pathShadow, pathMarkup);

    // ------- FX -------
    // portal rings & arcs
    const pipes = L.pipeIds;
    for (let i = 0; i < pipes.length; i++) {
      const c = L.centers[pipes[i]];
      fx.push(portalRing(c.x, c.y, s, i * 1.7, i * 2.1));
    }
    for (let i = 0; i + 1 < pipes.length; i += 2) {
      const A = L.centers[pipes[i]],
        B = L.centers[pipes[i + 1]];
      fx.push(portalArc(A, B, 0.32 * sp, s));
    }
    // star sparkle group
    const starC = L.centers[starHome];
    if (starC) {
      const stars = [
        [-52, -34, 0.9, 0],
        [50, -26, 0.75, 0.8],
        [38, 42, 0.8, 1.6],
        [-42, 38, 0.65, 2.2],
        [4, -58, 0.6, 2.9],
      ];
      fx.push(
        `<g class="pm-star-fx" data-star-fx transform="translate(${f(starC.x)} ${f(starC.y)})"><circle r="${f(54 * s)}" fill="url(#pmGlowGold)" opacity=".14"/>${stars
          .map(([dx, dy, sc0, d]) => `<g transform="translate(${f(dx * s)} ${f(dy * s)})">${sparkle(0, 0, sc0 * s, d)}</g>`)
          .join('')}</g>`
      );
    }
    // lake fish
    for (const [lx, ly, c1, dur, del] of [
      [-0.55, 0.1, '#a77171', 6, 0],
      [0.45, -0.2, '#c8985a', 7, 1.2],
      [0.1, 0.45, '#9f8f7a', 6.5, 2.1],
    ])
      fx.push(fish(ringC.x + lx * lakeRx, ringC.y + ly * lakeRy, 0.55 * s, c1, dur, -del));
    // forest fireflies
    let ff = 0;
    for (let tries = 0; tries < 500 && ff < 26; tries++) {
      const x = L.width * (0.05 + rnd() * 0.9),
        y = L.height * (0.05 + rnd() * 0.9);
      if (!forestZone(x, y, 0.25 * sp)) continue;
      if (inAvoid(x, y, 0)) continue;
      fx.push(firefly(x, y, (0.75 + rnd() * 0.85) * s, 4.5 + rnd() * 4, rnd() * 6));
      ff++;
    }
    // sky lanterns floating around
    for (const [tx, ty, sc0, dur, del] of [
      [-14.2, -11.5, 0.85, 6, 0.4],
      [12.8, -12.2, 0.8, 7, 1.6],
      [-15.2, 6.5, 0.8, 6.5, 2.4],
      [14.4, 8.2, 0.75, 7.5, 0.9],
    ]) {
      const p = P(tx, ty);
      fx.push(skyLantern(p.x, p.y, sc0 * s, dur, -del));
    }
    // campfire smoke
    for (const [dx, dy, sc0, del, dur] of [
      [0, 0.18, 0.55, 0, 5],
      [0.12, 0.1, 0.45, 1.4, 5.5],
      [-0.1, 0.05, 0.4, 2.6, 6],
    ])
      fx.push(smokePuff(campPos.x + dx * sp, campPos.y + dy * sp, sc0 * s, del, dur));
    // snow glints in winter pad
    const winterFork = forks.find((f) => f.theme === 'winter');
    if (winterFork) {
      for (let i = 0; i < 10; i++) {
        const p = sampleFork(winterFork);
        fx.push(sparkle(p.x, p.y, (0.35 + rnd() * 0.3) * s, rnd() * 3));
      }
    }
    // stars in sky already twinkle.

    return { width: L.width, height: L.height, bg: DEFS + bg.join('\n'), fx: fx.join('\n'), chains: L.chains };
  }

  return { buildLayout, scene };
});
