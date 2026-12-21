(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PMScene = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function f(n) {
    return Math.round(n * 10) / 10;
  }

  function dist(ax, ay, bx, by) {
    return Math.hypot(ax - bx, ay - by);
  }

  function segDist(px, py, ax, ay, bx, by) {
    const vx = bx - ax;
    const vy = by - ay;
    const len2 = vx * vx + vy * vy || 1;
    let t = ((px - ax) * vx + (py - ay) * vy) / len2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
  }

  function makeRng(seed) {
    let s = (seed >>> 0) || 1;
    return function () {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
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

  function buildLayout(board, opts) {
    opts = opts || {};
    const spacing = opts.spacing || 128;
    const pad = opts.pad != null ? opts.pad : Math.round(spacing * 3.2);
    const tiles = board.tiles;
    const links = board.links;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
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
      pipeIds,
      starHome: opts.starHome != null ? opts.starHome : 24,
    };
  }

  /* ---------- icon builders (base unit: spacing 128 => 1) ---------- */

  function iconPine(px, py, sc, delay, dur) {
    return `<g transform="translate(${f(px)} ${f(py)}) scale(${sc.toFixed(3)})">
      <ellipse cx="0" cy="4" rx="30" ry="9" fill="rgba(0,0,0,.3)"/>
      <rect x="-5" y="-36" width="10" height="38" rx="4" fill="#4a3327"/>
      <g class="sway" style="animation-delay:${delay.toFixed(2)}s;animation-duration:${dur.toFixed(2)}s">
        <path d="M0 -118 L30 -68 L18 -68 L42 -26 L-42 -26 L-18 -68 L-30 -68 Z" fill="url(#pmTreeA)"/>
        <path d="M0 -118 L15 -92 L7 -92 L25 -62 L-25 -62 L-7 -92 L-15 -92 Z" fill="rgba(214,232,218,.11)"/>
        <path d="M-42 -26 L42 -26 L35 -14 L-35 -14 Z" fill="#0f2a22" opacity=".5"/>
      </g>
    </g>`;
  }

  function iconRoundTree(px, py, sc, delay, dur) {
    return `<g transform="translate(${f(px)} ${f(py)}) scale(${sc.toFixed(3)})">
      <ellipse cx="0" cy="4" rx="30" ry="9" fill="rgba(0,0,0,.28)"/>
      <path d="M-5 2 C-6 -14 -4 -28 -7 -44 L7 -44 C4 -28 6 -14 5 2 Z" fill="#563a2c"/>
      <path d="M0 -20 L12 -34" stroke="#4a3327" stroke-width="4" stroke-linecap="round"/>
      <g class="sway" style="animation-delay:${delay.toFixed(2)}s;animation-duration:${dur.toFixed(2)}s">
        <circle cx="-22" cy="-58" r="24" fill="#2a624c"/>
        <circle cx="22" cy="-60" r="25" fill="#245643"/>
        <circle cx="0" cy="-80" r="29" fill="url(#pmTreeB)"/>
        <circle cx="-10" cy="-90" r="13" fill="rgba(214,232,218,.1)"/>
        <circle cx="20" cy="-48" r="4.2" fill="#d3ad6b" opacity=".75"/>
        <circle cx="-22" cy="-44" r="3.6" fill="#d3ad6b" opacity=".55"/>
        <circle cx="2" cy="-64" r="3.2" fill="#c998aa" opacity=".7"/>
      </g>
    </g>`;
  }

  function iconBush(px, py, sc, delay) {
    return `<g transform="translate(${f(px)} ${f(py)}) scale(${sc.toFixed(3)})">
      <ellipse cx="0" cy="2" rx="27" ry="7" fill="rgba(0,0,0,.25)"/>
      <g class="sway" style="animation-delay:${delay.toFixed(2)}s;animation-duration:5.6s">
        <circle cx="-17" cy="-8" r="15" fill="#2c6c52"/>
        <circle cx="16" cy="-7" r="14" fill="#285f4b"/>
        <circle cx="0" cy="-17" r="17" fill="#397b5f"/>
        <circle cx="-4" cy="-21" r="7" fill="rgba(214,232,218,.1)"/>
        <circle cx="11" cy="-12" r="3" fill="#d3ad6b" opacity=".65"/>
        <circle cx="-10" cy="-9" r="2.6" fill="#c998aa" opacity=".65"/>
      </g>
    </g>`;
  }

  function iconRock(px, py, sc) {
    return `<g transform="translate(${f(px)} ${f(py)}) scale(${sc.toFixed(3)})">
      <ellipse cx="0" cy="4" rx="29" ry="8" fill="rgba(0,0,0,.26)"/>
      <path d="M-27 3 L-21 -24 L-7 -38 L16 -33 L28 -11 L22 4 Z" fill="url(#pmRock)"/>
      <path d="M-21 -24 L-7 -38 L2 -21 L-12 -7 Z" fill="rgba(255,255,255,.09)"/>
      <path d="M16 -33 L28 -11 L10 -9 Z" fill="rgba(0,0,0,.16)"/>
      <path d="M-4 -8 L8 -14 L13 -2 L0 1 Z" fill="#6f878e" opacity=".5"/>
    </g>`;
  }

  function iconMushroom(px, py, sc, cyan) {
    const g = cyan ? 'url(#pmShroomCyan)' : 'url(#pmShroomPink)';
    const glow = cyan ? 'pmGlowCyan' : 'pmGlowPink';
    return `<g transform="translate(${f(px)} ${f(py)}) scale(${sc.toFixed(3)})">
      <ellipse cx="0" cy="2" rx="18" ry="5" fill="rgba(0,0,0,.25)"/>
      <ellipse cx="0" cy="-24" rx="34" ry="25" fill="url(#${glow})" class="pulse" opacity=".4"/>
      <path d="M-5 2 C-4 -12 -4 -19 0 -23 C4 -19 4 -12 5 2 Z" fill="#d3c8b4"/>
      <path d="M-21 -21 C-21 -42 21 -42 21 -21 C12 -15 -12 -15 -21 -21 Z" fill="${g}"/>
      <circle cx="-9" cy="-29" r="3.4" fill="rgba(255,255,255,.55)"/>
      <circle cx="8" cy="-32" r="4" fill="rgba(255,255,255,.5)"/>
      <circle cx="14" cy="-24" r="2.4" fill="rgba(255,255,255,.45)"/>
      <circle cx="-15" cy="-23" r="2.2" fill="rgba(255,255,255,.4)"/>
    </g>`;
  }

  function iconCrystal(px, py, sc, cyan) {
    const g = cyan ? 'url(#pmCrystalCyan)' : 'url(#pmCrystal)';
    const glow = cyan ? 'pmGlowCyan' : 'pmGlowPink';
    return `<g transform="translate(${f(px)} ${f(py)}) scale(${sc.toFixed(3)})">
      <ellipse cx="0" cy="3" rx="24" ry="7" fill="rgba(0,0,0,.25)"/>
      <ellipse cx="0" cy="-34" rx="36" ry="32" fill="url(#${glow})" class="pulse" opacity=".34"/>
      <ellipse cx="0" cy="0" rx="19" ry="5" fill="#221b33" opacity=".55"/>
      <path d="M0 -8 L-11 -54 L0 -84 L11 -54 Z" fill="${g}"/>
      <path d="M-12 -6 L-24 -40 L-14 -62 L-6 -38 Z" fill="${g}" opacity=".88"/>
      <path d="M12 -6 L24 -34 L15 -56 L7 -36 Z" fill="${g}" opacity=".8"/>
      <path d="M0 -84 L0 -8" stroke="rgba(255,255,255,.25)" stroke-width="1.6"/>
      <path d="M0 -60 L-7 -48" stroke="rgba(255,255,255,.2)" stroke-width="1.4"/>
      <path d="M15 -56 L19 -44" stroke="rgba(255,255,255,.16)" stroke-width="1.2"/>
    </g>`;
  }

  function iconLantern(px, py, sc, delay) {
    return `<g transform="translate(${f(px)} ${f(py)}) scale(${sc.toFixed(3)})">
      <ellipse cx="0" cy="3" rx="12" ry="4" fill="rgba(0,0,0,.26)"/>
      <rect x="-2.6" y="-64" width="5.2" height="66" rx="2.6" fill="#33261f"/>
      <path d="M0 -61 Q12 -70 18 -58" fill="none" stroke="#33261f" stroke-width="4" stroke-linecap="round"/>
      <circle cx="18" cy="-48" r="30" fill="url(#pmGlowGold)" opacity=".26"/>
      <g class="flicker" style="animation-delay:${delay.toFixed(2)}s">
        <rect x="10" y="-55" width="16" height="18" rx="5" fill="#d3ad6b" stroke="#8a4c1f" stroke-width="2"/>
        <path d="M9 -55 L18 -62 L27 -55 Z" fill="#6f3b17"/>
        <path d="M12 -37 L18 -32 L24 -37 Z" fill="#6f3b17"/>
        <circle cx="18" cy="-46" r="4.2" fill="#e6dab6"/>
      </g>
    </g>`;
  }

  function iconTent(px, py, sc, variant, delay) {
    const main = variant === 'a' ? '#b0768d' : '#6b98ad';
    const dark = variant === 'a' ? '#74405a' : '#39586b';
    return `<g transform="translate(${f(px)} ${f(py)}) scale(${sc.toFixed(3)})">
      <ellipse cx="0" cy="4" rx="44" ry="10" fill="rgba(0,0,0,.28)"/>
      <path d="M-36 2 L0 -70 L36 2 Z" fill="${main}"/>
      <path d="M-36 2 L0 -70 L-10 2 Z" fill="${dark}" opacity=".58"/>
      <path d="M0 -70 L0 2" stroke="rgba(255,255,255,.2)" stroke-width="2"/>
      <path d="M-11 2 L0 -36 L11 2 Z" fill="#17242a"/>
      <path d="M-24 -20 L24 -20" stroke="rgba(255,255,255,.16)" stroke-width="2"/>
      <path d="M0 -70 L0 -86" stroke="#4a3327" stroke-width="3" stroke-linecap="round"/>
      <g class="flag-wave" style="animation-delay:${delay.toFixed(2)}s">
        <path d="M0 -86 L19 -79 L0 -72 Z" fill="#d3ad6b"/>
      </g>
      <circle cx="-13" cy="-30" r="2.2" fill="#d3ad6b"/>
      <circle cx="13" cy="-30" r="2.2" fill="#d3ad6b"/>
    </g>`;
  }

  function iconWindmill(px, py, sc) {
    return `<g transform="translate(${f(px)} ${f(py)}) scale(${sc.toFixed(3)})">
      <ellipse cx="0" cy="6" rx="58" ry="16" fill="#16362d" opacity=".9"/>
      <ellipse cx="0" cy="4" rx="52" ry="13" fill="rgba(0,0,0,.28)"/>
      <path d="M-20 2 L-13 -84 L13 -84 L20 2 Z" fill="#d0c5b0"/>
      <path d="M-19 -10 L19 -10 M-17 -34 L17 -34 M-15 -58 L15 -58" stroke="#a6906f" stroke-width="3" opacity=".65"/>
      <path d="M-15 -82 L0 -104 L15 -82 Z" fill="#8a4c1f"/>
      <rect x="-7" y="-26" width="14" height="28" rx="5" fill="#33261f"/>
      <rect x="-6" y="-68" width="12" height="14" rx="3" fill="#d3ad6b" opacity=".8"/>
      <g transform="translate(0 -76)">
        <g class="spin" style="animation-duration:16s">
          <path d="M0 -8 L-7 -52 L0 -58 L7 -52 Z" fill="#d8cbb2" stroke="#6b4a30" stroke-width="2"/>
          <path d="M8 0 L52 -7 L58 0 L52 7 Z" fill="#d8cbb2" stroke="#6b4a30" stroke-width="2"/>
          <path d="M0 8 L7 52 L0 58 L-7 52 Z" fill="#d8cbb2" stroke="#6b4a30" stroke-width="2"/>
          <path d="M-8 0 L-52 7 L-58 0 L-52 -7 Z" fill="#d8cbb2" stroke="#6b4a30" stroke-width="2"/>
        </g>
        <circle r="7" fill="#4a3327"/>
        <circle r="2.6" fill="#d3ad6b"/>
      </g>
      <ellipse cx="0" cy="-98" rx="42" ry="16" fill="url(#pmGlowGold)" opacity=".1"/>
    </g>`;
  }

  function iconRuins(px, py, sc) {
    return `<g transform="translate(${f(px)} ${f(py)}) scale(${sc.toFixed(3)})">
      <ellipse cx="0" cy="4" rx="48" ry="12" fill="rgba(0,0,0,.26)"/>
      <path d="M-36 2 L-30 -48 L-15 -48 L-12 2 Z" fill="url(#pmRock)"/>
      <path d="M36 2 L30 -48 L15 -48 L12 2 Z" fill="url(#pmRock)"/>
      <path d="M-40 -48 L-30 -68 L30 -68 L40 -48 Z" fill="#71898f"/>
      <path d="M-40 -48 L40 -48 L36 -56 L-36 -56 Z" fill="rgba(0,0,0,.18)"/>
      <path d="M-26 -2 L-21 -16 L-12 -12 L-14 -2 Z" fill="#3d725b" opacity=".75"/>
      <path d="M16 -10 L28 -8 L30 -2 L14 -2 Z" fill="#3d725b" opacity=".65"/>
      <circle cx="0" cy="-34" r="13" fill="none" stroke="#8fb8b0" stroke-width="2.2" class="pulse"/>
      <path d="M-4 -38 L4 -38 L0 -30 L4 -28 L-4 -28 L0 -35 Z" fill="#abc6bf" opacity=".65" class="twinkle"/>
      <circle cx="0" cy="-34" r="24" fill="url(#pmGlowCyan)" opacity=".14"/>
    </g>`;
  }

  function iconSignpost(px, py, sc) {
    return `<g transform="translate(${f(px)} ${f(py)}) scale(${sc.toFixed(3)})">
      <ellipse cx="0" cy="2" rx="15" ry="5" fill="rgba(0,0,0,.26)"/>
      <rect x="-3" y="-58" width="6" height="60" rx="3" fill="#3f2d21"/>
      <path d="M-25 -54 L16 -54 L30 -44 L16 -34 L-25 -34 Z" fill="#9c7445" stroke="#5e3f26" stroke-width="2.4"/>
      <path d="M-14 -44 L4 -44 M-2 -50 L5 -44 L-2 -38" stroke="#33221a" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    </g>`;
  }

  function iconBunting(p1, p2, s) {
    const top1 = { x: p1.x, y: p1.y - 78 * s };
    const top2 = { x: p2.x, y: p2.y - 78 * s };
    const mx = (top1.x + top2.x) / 2;
    const my = (top1.y + top2.y) / 2 + 46 * s;
    const cols = ['#ad747b', '#c8a55e', '#6f9f86', '#8f82a8', '#b0768d', '#6b98ad', '#c8a55e', '#6f9f86', '#ad747b', '#b0768d'];
    let flags = '';
    const n = 10;
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1);
      const x = (1 - t) * (1 - t) * top1.x + 2 * (1 - t) * t * mx + t * t * top2.x;
      const y = (1 - t) * (1 - t) * top1.y + 2 * (1 - t) * t * my + t * t * top2.y;
      const ang = (i % 2 ? 1 : -1) * 7;
      flags += `<g transform="translate(${f(x)} ${f(y)})"><path d="M-6 0 L6 0 L0 16 Z" fill="${cols[i % cols.length]}" class="flag-wave" style="--del:-${(i * 0.23).toFixed(2)}s;transform-origin:50% 0%"/></g>`;
      void ang;
    }
    const poles = `<g transform="translate(${f(p1.x)} ${f(p1.y)}) scale(${s.toFixed(3)})">
        <ellipse cx="0" cy="2" rx="9" ry="3" fill="rgba(0,0,0,.26)"/>
        <rect x="-2.6" y="-80" width="5.2" height="82" rx="2.6" fill="#33261f"/>
        <circle cx="0" cy="-82" r="5" fill="#d3ad6b"/>
        <circle cx="0" cy="-82" r="16" fill="url(#pmGlowGold)" opacity=".2"/>
      </g><g transform="translate(${f(p2.x)} ${f(p2.y)}) scale(${s.toFixed(3)})">
        <ellipse cx="0" cy="2" rx="9" ry="3" fill="rgba(0,0,0,.26)"/>
        <rect x="-2.6" y="-80" width="5.2" height="82" rx="2.6" fill="#33261f"/>
        <circle cx="0" cy="-82" r="5" fill="#d3ad6b"/>
        <circle cx="0" cy="-82" r="16" fill="url(#pmGlowGold)" opacity=".2"/>
      </g>`;
    return `<g>${poles}<path d="M ${f(top1.x)} ${f(top1.y)} Q ${f(mx)} ${f(my)} ${f(top2.x)} ${f(top2.y)}" fill="none" stroke="#b3a082" stroke-width="2.4"/>${flags}</g>`;
  }

  function iconCampfire(px, py, sc) {
    return `<g transform="translate(${f(px)} ${f(py)}) scale(${sc.toFixed(3)})">
      <ellipse cx="0" cy="5" rx="34" ry="10" fill="rgba(0,0,0,.26)"/>
      <circle cx="0" cy="-12" r="46" fill="url(#pmGlowGold)" opacity=".2" class="pulse"/>
      <path d="M-20 2 L20 -8 M-20 -8 L20 2" stroke="#4a3327" stroke-width="6" stroke-linecap="round"/>
      <g class="flicker">
        <path d="M0 -46 C14 -32 16 -16 0 -4 C-16 -16 -12 -30 0 -46 Z" fill="#b97f4a"/>
        <path d="M0 -34 C8 -24 8 -14 0 -8 C-8 -14 -7 -24 0 -34 Z" fill="#e6ce9a"/>
      </g>
      <circle cx="-14" cy="-4" r="2.2" fill="#d3ad6b" opacity=".65" class="twinkle"/>
      <circle cx="16" cy="-6" r="2" fill="#b97f4a" opacity=".65" class="twinkle" style="animation-delay:-1s"/>
    </g>`;
  }

  function iconLilyPad(px, py, sc, flower) {
    return `<g transform="translate(${f(px)} ${f(py)}) scale(${sc.toFixed(3)})">
      <path d="M0 0 A18 10 0 1 1 6 8 L0 0 Z" fill="#3a755d" opacity=".95"/>
      <path d="M-2 -8 A10 5 0 0 1 6 -4" fill="none" stroke="rgba(214,232,218,.2)" stroke-width="1.6"/>
      ${
        flower
          ? `<g class="sway" style="animation-duration:6s;transform-origin:50% 100%">
               <ellipse cx="-5" cy="-7" rx="5" ry="7" fill="#cfa3b8" transform="rotate(-24 -5 -7)"/>
               <ellipse cx="5" cy="-7" rx="5" ry="7" fill="#b0768d" transform="rotate(24 5 -7)"/>
               <ellipse cx="0" cy="-11" rx="5" ry="8" fill="#dcc4cc"/>
               <circle cx="0" cy="-7" r="3" fill="#ddcaa0"/>
             </g>`
          : ''
      }
    </g>`;
  }

  function iconReeds(px, py, sc, n) {
    let r = `<g transform="translate(${f(px)} ${f(py)}) scale(${sc.toFixed(3)})">`;
    for (let i = 0; i < n; i++) {
      const dx = (i - (n - 1) / 2) * 7;
      const h = 22 + ((i * 7) % 13);
      r += `<path d="M${dx} 0 Q ${dx + 3} ${-h / 2} ${dx + 5} ${-h}" fill="none" stroke="#3f7d64" stroke-width="2.4" stroke-linecap="round" class="sway" style="animation-delay:-${(i * 0.4).toFixed(2)}s;transform-origin:50% 100%"/>`;
      if (i % 2 === 0) r += `<rect x="${dx + 3}" y="${-h - 3}" width="4.6" height="11" rx="2.3" fill="#5e3f26"/>`;
    }
    return r + '</g>';
  }

  function iconFlower(px, py, sc, c1, c2) {
    return `<g transform="translate(${f(px)} ${f(py)}) scale(${sc.toFixed(3)})">
      <path d="M0 0 L-4 -12 M0 0 L1 -15 M0 0 L6 -10" stroke="#3a7b5f" stroke-width="2" stroke-linecap="round" fill="none"/>
      <circle cx="-4" cy="-12" r="2.6" fill="${c1}"/>
      <circle cx="1" cy="-15" r="2.7" fill="${c2}"/>
      <circle cx="6" cy="-10" r="2.2" fill="${c1}"/>
    </g>`;
  }

  function iconCloud(px, py, sc, delay, dur) {
    return `<g transform="translate(${f(px)} ${f(py)}) scale(${sc.toFixed(3)})">
      <g class="cloud-drift" style="animation-delay:-${delay.toFixed(1)}s;animation-duration:${dur.toFixed(0)}s">
        <ellipse cx="-34" cy="8" rx="34" ry="15" fill="#b9c6dc" opacity=".09"/>
        <ellipse cx="10" cy="0" rx="46" ry="20" fill="#b9c6dc" opacity=".11"/>
        <ellipse cx="48" cy="10" rx="30" ry="13" fill="#b9c6dc" opacity=".08"/>
        <ellipse cx="4" cy="14" rx="68" ry="13" fill="#b9c6dc" opacity=".06"/>
      </g>
    </g>`;
  }

  function iconSkyLantern(px, py, sc, delay, dur) {
    return `<g transform="translate(${f(px)} ${f(py)}) scale(${sc.toFixed(3)})">
      <g class="floaty" style="--del:-${delay.toFixed(2)}s;--dur:${dur.toFixed(1)}s">
        <circle cx="0" cy="-18" r="36" fill="url(#pmGlowGold)" opacity=".18"/>
        <path d="M-10 -6 C-13 -24 13 -24 10 -6 L7 8 L-7 8 Z" fill="#c08d57" stroke="#8a4c1f" stroke-width="2"/>
        <path d="M-7 8 L0 16 L7 8" fill="none" stroke="#8a4c1f" stroke-width="2"/>
        <path d="M-5 -3 C-5 -14 5 -14 5 -3" fill="#e8ddba" opacity=".72" class="flicker"/>
      </g>
    </g>`;
  }

  function iconFirefly(px, py, sc, dur, del) {
    return `<g transform="translate(${f(px)} ${f(py)}) scale(${sc.toFixed(3)})">
      <g class="firefly" style="--dur:${dur.toFixed(1)}s;--del:-${del.toFixed(1)}s">
        <circle r="12" fill="url(#pmGlowGold)" opacity=".34"/>
        <circle r="2.6" fill="#e6dab6"/>
      </g>
    </g>`;
  }

  function iconSparkle(px, py, sc, del) {
    return `<g transform="translate(${f(px)} ${f(py)}) scale(${sc.toFixed(3)})">
      <g class="twinkle" style="animation-delay:-${del.toFixed(2)}s;animation-duration:2.6s">
        <path d="M0 -9 L2.3 -2.3 L9 0 L2.3 2.3 L0 9 L-2.3 2.3 L-9 0 L-2.3 -2.3 Z" fill="#e3d8b2"/>
        <circle r="3" fill="url(#pmGlowGold)" opacity=".32"/>
      </g>
    </g>`;
  }

  function iconFish(px, py, sc, c1, dur, del) {
    return `<g transform="translate(${f(px)} ${f(py)}) scale(${sc.toFixed(3)})">
      <g class="swim" style="--dur:${dur.toFixed(1)}s;--del:-${del.toFixed(1)}s">
        <path d="M-13 0 C-8 -7 4 -7 12 0 C4 7 -8 7 -13 0 Z" fill="${c1}"/>
        <path d="M12 0 L21 -7 L19 0 L21 7 Z" fill="${c1}" opacity=".85"/>
        <circle cx="-7" cy="-1.4" r="1.5" fill="#0b1026"/>
        <path d="M-2 -5 C1 -2 1 2 -2 5" stroke="rgba(255,255,255,.35)" stroke-width="2" fill="none"/>
      </g>
    </g>`;
  }

  function iconPortalRing(px, py, s, delay, cyan) {
    const c = cyan ? '#8fb8b0' : '#b3a0c4';
    const glow = cyan ? 'pmGlowCyan' : 'pmGlowPink';
    return `<g transform="translate(${f(px)} ${f(py)})">
      <circle r="${f(60 * s)}" fill="url(#${glow})" opacity=".14"/>
      <g class="portal-spin" style="animation-delay:-${delay.toFixed(1)}s">
        <circle r="${f(44 * s)}" fill="none" stroke="${c}" stroke-width="${f(4.2 * s)}" stroke-dasharray="${f(10 * s)} ${f(15 * s)}" stroke-linecap="round" opacity=".7"/>
      </g>
      <g class="portal-spin-rev" style="animation-delay:-${delay.toFixed(1)}s">
        <circle r="${f(53 * s)}" fill="none" stroke="${c}" stroke-width="${f(2.4 * s)}" stroke-dasharray="${f(4 * s)} ${f(16 * s)}" stroke-linecap="round" opacity=".5"/>
      </g>
    </g>`;
  }

  function iconSmoke(px, py, sc, del, dur) {
    return `<g transform="translate(${f(px)} ${f(py)}) scale(${sc.toFixed(3)})">
      <g class="smoke" style="--del:-${del.toFixed(2)}s;--dur:${dur.toFixed(1)}s">
        <circle cx="0" cy="0" r="7" fill="#aeb7c4" opacity=".35"/>
      </g>
    </g>`;
  }

  function iconGreatTree(px, py, sc) {
    return `<g transform="translate(${f(px)} ${f(py)}) scale(${sc.toFixed(3)})">
      <ellipse cx="0" cy="8" rx="78" ry="21" fill="rgba(0,0,0,.32)"/>
      <ellipse cx="0" cy="-58" rx="126" ry="92" fill="url(#pmGlowCyan)" opacity=".08"/>
      <path d="M-15 6 C-12 -30 -16 -58 -9 -84 L11 -84 C16 -58 12 -30 16 6 Z" fill="#4a3327"/>
      <path d="M-8 -40 C-28 -48 -36 -62 -42 -76 M4 -46 C22 -50 34 -62 42 -78" stroke="#4a3327" stroke-width="7" fill="none" stroke-linecap="round"/>
      <g class="sway" style="animation-duration:6.5s">
        <circle cx="-58" cy="-94" r="42" fill="#245643"/>
        <circle cx="60" cy="-100" r="44" fill="#21513f"/>
        <circle cx="-12" cy="-122" r="50" fill="#2a624c"/>
        <circle cx="32" cy="-136" r="42" fill="#3c7c62"/>
        <circle cx="-38" cy="-136" r="36" fill="#36735a"/>
        <circle cx="-8" cy="-158" r="34" fill="url(#pmTreeB)"/>
        <circle cx="-32" cy="-124" r="15" fill="rgba(214,232,218,.1)"/>
        <circle cx="40" cy="-116" r="5" fill="#d3ad6b"/>
        <circle cx="-54" cy="-86" r="4.6" fill="#d3ad6b"/>
        <circle cx="18" cy="-92" r="4.2" fill="#c998aa"/>
        <circle cx="-18" cy="-104" r="4.4" fill="#e6dab6" class="twinkle"/>
      </g>
      <g transform="translate(-42 -74)"><line x1="0" y1="0" x2="0" y2="14" stroke="#33261f" stroke-width="2.4"/><circle cx="0" cy="18" r="7" fill="#d3ad6b" class="flicker"/><circle cx="0" cy="18" r="20" fill="url(#pmGlowGold)" opacity=".22"/></g>
      <g transform="translate(44 -82)"><line x1="0" y1="0" x2="0" y2="16" stroke="#33261f" stroke-width="2.4"/><circle cx="0" cy="20" r="7" fill="#d3ad6b" class="flicker" style="animation-delay:-.9s"/><circle cx="0" cy="20" r="20" fill="url(#pmGlowGold)" opacity=".22"/></g>
      <path d="M0 2 Q -46 16 -66 44" fill="none" stroke="#775b3c" stroke-width="3.2"/>
      <rect x="-76" y="42" width="24" height="5.5" rx="2.7" fill="#9c7445" transform="rotate(10 -64 44)"/>
      <g transform="translate(60 2)"><path d="M-14 0 L14 0 L9 18 L-9 18 Z" fill="#9c7445" stroke="#5e3f26" stroke-width="2"/><circle cx="0" cy="-6" r="5.2" fill="#cfae6c"/><circle cx="0" cy="-13" r="3" fill="#c78f97"/></g>
    </g>`;
  }

  function iconBalloon(px, py, sc, delay, dur) {
    return `<g transform="translate(${f(px)} ${f(py)}) scale(${sc.toFixed(3)})">
      <g class="floaty" style="--del:-${delay.toFixed(1)}s;--dur:${dur.toFixed(1)}s">
        <circle cx="0" cy="-48" r="58" fill="url(#pmGlowGold)" opacity=".08"/>
        <path d="M-32 -20 C-46 -64 -22 -96 0 -96 C22 -96 46 -64 32 -20 L0 -5 Z" fill="#ad747b" stroke="#6b3320" stroke-width="2.6"/>
        <path d="M-17 -20 C-25 -58 -10 -94 0 -96 C10 -94 25 -58 17 -20 L0 -5 Z" fill="#ddcaa0" opacity=".9"/>
        <path d="M-32 -20 C-20 -13 20 -13 32 -20" fill="none" stroke="#6b3320" stroke-width="2.2"/>
        <path d="M-19 -13 L-13 16 M19 -13 L13 16" stroke="#5e3f26" stroke-width="2"/>
        <rect x="-14" y="14" width="28" height="19" rx="4" fill="#9c7445" stroke="#5e3f26" stroke-width="2"/>
        <g class="flicker"><path d="M0 -2 C6 4 6 10 0 14 C-6 10 -6 4 0 -2 Z" fill="#c08d57"/></g>
      </g>
    </g>`;
  }

  function iconGrass(px, py, sc, col) {
    return `<g transform="translate(${f(px)} ${f(py)}) scale(${sc.toFixed(3)})">
      <path d="M-5 0 L-7 -8 M0 0 L0 -11 M5 0 L7 -9" stroke="${col}" stroke-width="2" stroke-linecap="round" fill="none" opacity=".55"/>
    </g>`;
  }

  /* ---------- scene assembly ---------- */

  function scene(L, opts) {
    opts = opts || {};
    const s = L.scale;
    const rnd = makeRng(opts.seed || 7741);
    const P = (tx, ty) => ({
      x: L.pad + (tx - L.minX) * L.spacing,
      y: L.pad + (ty - L.minY) * L.spacing,
    });
    const cx = L.pad + ((L.maxX - L.minX) * L.spacing) / 2;
    const cy = L.pad + ((L.maxY - L.minY) * L.spacing) / 2;
    const starHome = opts.starHome != null ? opts.starHome : L.starHome;

    const defs = `<defs>
      <radialGradient id="pmGlowGold" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#e6ce9a" stop-opacity=".52"/><stop offset="55%" stop-color="#c99a58" stop-opacity=".2"/><stop offset="100%" stop-color="#c99a58" stop-opacity="0"/></radialGradient>
      <radialGradient id="pmGlowCyan" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#9dc9bf" stop-opacity=".46"/><stop offset="55%" stop-color="#6f9f96" stop-opacity=".18"/><stop offset="100%" stop-color="#6f9f96" stop-opacity="0"/></radialGradient>
      <radialGradient id="pmGlowPink" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#cfa3b8" stop-opacity=".42"/><stop offset="55%" stop-color="#a68cbd" stop-opacity=".17"/><stop offset="100%" stop-color="#a68cbd" stop-opacity="0"/></radialGradient>
      <radialGradient id="pmAuroraA" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#3a5f9e" stop-opacity=".1"/><stop offset="100%" stop-color="#3a5f9e" stop-opacity="0"/></radialGradient>
      <radialGradient id="pmAuroraB" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#7e5f9c" stop-opacity=".08"/><stop offset="100%" stop-color="#7e5f9c" stop-opacity="0"/></radialGradient>
      <radialGradient id="pmAuroraC" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#4f8f86" stop-opacity=".07"/><stop offset="100%" stop-color="#4f8f86" stop-opacity="0"/></radialGradient>
      <radialGradient id="pmMoon" cx="42%" cy="38%" r="65%"><stop offset="0%" stop-color="#f4ecd8"/><stop offset="55%" stop-color="#e8d3a3"/><stop offset="100%" stop-color="#c6aa77"/></radialGradient>
      <linearGradient id="pmIsland" x1="0" y1="0" x2="0.2" y2="1"><stop offset="0%" stop-color="#1d4038"/><stop offset="55%" stop-color="#173630"/><stop offset="100%" stop-color="#112a2b"/></linearGradient>
      <radialGradient id="pmClearing" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#3c7261" stop-opacity=".26"/><stop offset="100%" stop-color="#35675a" stop-opacity="0"/></radialGradient>
      <linearGradient id="pmWater" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#2f6a77"/><stop offset="55%" stop-color="#28586a"/><stop offset="100%" stop-color="#264659"/></linearGradient>
      <linearGradient id="pmTreeA" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#4d9a77"/><stop offset="100%" stop-color="#2a604a"/></linearGradient>
      <linearGradient id="pmTreeB" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0%" stop-color="#438b6b"/><stop offset="100%" stop-color="#1f5640"/></linearGradient>
      <linearGradient id="pmRock" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#7d8f96"/><stop offset="100%" stop-color="#465b64"/></linearGradient>
      <linearGradient id="pmCrystal" x1="0" y1="0" x2="0.6" y2="1"><stop offset="0%" stop-color="#d9c7e2"/><stop offset="45%" stop-color="#a68cbd"/><stop offset="100%" stop-color="#5d477a"/></linearGradient>
      <linearGradient id="pmCrystalCyan" x1="0" y1="0" x2="0.6" y2="1"><stop offset="0%" stop-color="#c0d4cd"/><stop offset="45%" stop-color="#7fa9a1"/><stop offset="100%" stop-color="#395f5b"/></linearGradient>
      <linearGradient id="pmShroomPink" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#cfa3b8"/><stop offset="100%" stop-color="#88455e"/></linearGradient>
      <linearGradient id="pmShroomCyan" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#abc6bf"/><stop offset="100%" stop-color="#395f5b"/></linearGradient>
    </defs>`;

    /* ---------- SKY ---------- */
    let sky = `<rect x="0" y="0" width="${L.width}" height="${L.height}" fill="#080c1b"/>`;
    sky += `<circle cx="${f(cx * 0.28)}" cy="${f(cy * 0.35)}" r="${f(L.width * 0.34)}" fill="url(#pmAuroraA)"/>`;
    sky += `<circle cx="${f(L.width * 0.85)}" cy="${f(L.height * 0.22)}" r="${f(L.width * 0.28)}" fill="url(#pmAuroraB)"/>`;
    sky += `<circle cx="${f(L.width * 0.72)}" cy="${f(L.height * 0.86)}" r="${f(L.width * 0.3)}" fill="url(#pmAuroraC)"/>`;
    sky += `<circle cx="${f(L.width * 0.16)}" cy="${f(L.height * 0.78)}" r="${f(L.width * 0.24)}" fill="url(#pmAuroraB)" opacity=".6"/>`;
    let stars = '';
    for (let i = 0; i < 85; i++) {
      const x = rnd() * L.width;
      const y = rnd() * L.height;
      const r = (0.7 + rnd() * 1.5) * s;
      const col = rnd() < 0.18 ? '#d8c79c' : rnd() < 0.35 ? '#9fb0c2' : '#cfd2d6';
      const op = (0.25 + rnd() * 0.55).toFixed(2);
      if (i < 46) {
        stars += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${col}" opacity="${op}" class="twinkle" style="animation-delay:-${(rnd() * 4).toFixed(2)}s;animation-duration:${(2.4 + rnd() * 3).toFixed(1)}s"/>`;
      } else {
        stars += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${col}" opacity="${op}"/>`;
      }
    }
    sky += stars;

    // moon
    const moonP = P(4.0, 0.1);
    const moonR = 40 * s;
    sky += `<g transform="translate(${f(moonP.x)} ${f(moonP.y)})">
      <circle r="${f(moonR * 2.5)}" fill="url(#pmGlowGold)" opacity=".32"/>
      <circle r="${f(moonR)}" fill="url(#pmMoon)"/>
      <circle cx="${f(-moonR * 0.3)}" cy="${f(-moonR * 0.15)}" r="${f(moonR * 0.2)}" fill="#e6c274" opacity=".5"/>
      <circle cx="${f(moonR * 0.25)}" cy="${f(moonR * 0.3)}" r="${f(moonR * 0.14)}" fill="#e6c274" opacity=".45"/>
      <circle cx="${f(moonR * 0.2)}" cy="${f(-moonR * 0.35)}" r="${f(moonR * 0.1)}" fill="#e6c274" opacity=".4"/>
    </g>`;

    // clouds (sky corners)
    const cloudDefs = [
      [0.3, 1.7, 1.1, -2, 34],
      [24.7, 1.6, 1.0, -7, 42],
      [24.4, 12.6, 0.95, -3, 38],
      [0.2, 10.6, 0.9, -5, 46],
      [12.0, 16.7, 0.85, -4, 40],
      [24.0, 15.1, 0.75, -9, 36],
    ];
    let clouds = '';
    for (const [tx, ty, sc, del, dur] of cloudDefs) {
      const p = P(tx, ty);
      clouds += iconCloud(p.x, p.y, sc * s, del, dur);
    }

    /* ---------- ISLAND ---------- */
    const islRx = 13.65 * L.spacing;
    const islRy = 8.85 * L.spacing;
    const islPts = [];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const wob = 1 + 0.045 * Math.sin(a * 3 + 0.7) + 0.028 * Math.cos(a * 5 + 2.1);
      islPts.push({ x: cx + Math.cos(a) * islRx * wob, y: cy + Math.sin(a) * islRy * wob });
    }
    const islandD = closedCurveD(islPts);
    let island = `<path d="${islandD}" fill="none" stroke="#060a16" stroke-width="${f(36 * s)}" opacity=".6"/>`;
    island += `<path d="${islandD}" fill="url(#pmIsland)" stroke="#2f6559" stroke-width="${f(4.5 * s)}" opacity=".9"/>`;
    // soft clearings / texture
    const clearingSpots = [
      [15.0, 8.7, 3.3, 2.3],
      [18.2, 5.6, 2.2, 1.6],
      [7.4, 8.3, 2.3, 1.7],
      [10.8, 10.8, 2.3, 1.6],
      [10.6, 15.35, 2.9, 1.5],
      [12.0, 4.6, 2.1, 1.4],
      [9.0, 12.0, 2.0, 1.4],
      [5.3, 2.8, 2.5, 1.7],
      [16.2, 6.6, 1.7, 1.2],
      [7.2, 11.2, 1.6, 1.1],
      [19.8, 8.8, 1.7, 1.2],
      [4.0, 7.0, 1.6, 1.1],
    ];
    for (const [tx, ty, rx, ry] of clearingSpots) {
      const p = P(tx, ty);
      island += `<ellipse cx="${f(p.x)}" cy="${f(p.y)}" rx="${f(rx * L.spacing)}" ry="${f(ry * L.spacing)}" fill="url(#pmClearing)"/>`;
    }
    // darker forest shadows
    for (let i = 0; i < 12; i++) {
      const a = rnd() * Math.PI * 2;
      const rr = Math.sqrt(rnd());
      const x = cx + Math.cos(a) * islRx * 0.72 * rr;
      const y = cy + Math.sin(a) * islRy * 0.72 * rr;
      island += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f((0.9 + rnd() * 1.3) * L.spacing)}" ry="${f((0.5 + rnd() * 0.7) * L.spacing)}" fill="#082229" opacity="${(0.12 + rnd() * 0.12).toFixed(2)}"/>`;
    }

    /* ---------- LAGOON ---------- */
    const lagP = P(15.0, 8.7);
    const lagRx = 2.25 * L.spacing;
    const lagRy = 1.4 * L.spacing;
    const lagPts = [];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const wob = 1 + 0.07 * Math.sin(a * 3 + 1.2) + 0.04 * Math.cos(a * 5 + 0.4);
      lagPts.push({ x: lagP.x + Math.cos(a) * lagRx * wob, y: lagP.y + Math.sin(a) * lagRy * wob });
    }
    const lagD = closedCurveD(lagPts);
    let lagoon = `<path d="${lagD}" fill="none" stroke="#0f2424" stroke-width="${f(22 * s)}" opacity=".65"/>`;
    lagoon += `<path d="${lagD}" fill="none" stroke="#3a7465" stroke-width="${f(10 * s)}" opacity=".7"/>`;
    lagoon += `<path d="${lagD}" fill="url(#pmWater)" stroke="#7f9fa5" stroke-width="${f(3.5 * s)}" stroke-opacity=".45"/>`;
    lagoon += `<ellipse cx="${f(lagP.x - lagRx * 0.22)}" cy="${f(lagP.y - lagRy * 0.25)}" rx="${f(lagRx * 0.55)}" ry="${f(lagRy * 0.42)}" fill="#8aa9b3" opacity=".09"/>`;
    const rippleOffsets = [
      [-0.45, -0.18, 0.5],
      [0.2, 0.22, 0.42],
      [-0.05, -0.42, 0.34],
      [0.55, -0.12, 0.3],
      [-0.62, 0.26, 0.28],
    ];
    for (let i = 0; i < rippleOffsets.length; i++) {
      const [ox, oy, w] = rippleOffsets[i];
      const rx0 = lagP.x + ox * lagRx;
      const ry0 = lagP.y + oy * lagRy;
      lagoon += `<path d="M ${f(rx0 - w * L.spacing)} ${f(ry0)} Q ${f(rx0)} ${f(ry0 - 7 * s)} ${f(rx0 + w * L.spacing)} ${f(ry0)}" fill="none" stroke="#a3bcc0" stroke-width="${f(2.4 * s)}" stroke-linecap="round" opacity=".3" class="shimmer" style="--del:-${(i * 0.8).toFixed(2)}s"/>`;
    }
    // lily pads
    const padOffsets = [
      [-0.62, -0.32, 0.9, true],
      [0.18, 0.3, 0.78, false],
      [0.68, -0.28, 0.82, true],
      [-0.18, 0.42, 0.7, false],
      [0.3, -0.44, 0.72, false],
      [-0.55, 0.18, 0.68, false],
      [0.02, -0.02, 0.6, false],
    ];
    for (const [ox, oy, sc, fl] of padOffsets) {
      lagoon += iconLilyPad(lagP.x + ox * lagRx, lagP.y + oy * lagRy, sc * s, fl);
    }
    // reeds around shore
    const reedAngles = [2.4, 3.3, 3.9, 5.2, 5.9, 0.6, 1.15];
    for (let i = 0; i < reedAngles.length; i++) {
      const a = reedAngles[i];
      const x = lagP.x + Math.cos(a) * lagRx * 1.04;
      const y = lagP.y + Math.sin(a) * lagRy * 1.04;
      lagoon += iconReeds(x, y, (0.78 + (i % 3) * 0.08) * s, 3 + (i % 2));
    }

    /* ---------- TERRAIN RIBBONS + PATHS ---------- */
    const chainDs = L.chains.map((ch) => curveD(ch.nodes.map((id) => L.centers[id])));
    const landEdge = chainDs.map((d) => `<path class="pm-land-edge" stroke-width="${f(112 * s)}" d="${d}"/>`).join('');
    const landMid = chainDs.map((d) => `<path class="pm-land-mid" stroke-width="${f(94 * s)}" d="${d}"/>`).join('');
    const landInner = chainDs.map((d) => `<path class="pm-land-inner" stroke-width="${f(72 * s)}" d="${d}"/>`).join('');
    const chainPaths = chainDs
      .map(
        (d, i) =>
          `<path class="pm-chain ${L.chains[i].branch ? 'pm-branch' : ''}" data-chain="${i}" stroke-width="${f(
            (L.chains[i].branch ? 7.5 : 9.5) * s
          )}" d="${d}"/>`
      )
      .join('');

    /* ---------- DECOR PLACEMENT HELPERS ---------- */
    const placed = [];
    const segs = [];
    for (const ch of L.chains) {
      for (let i = 0; i < ch.nodes.length - 1; i++) {
        const A = L.centers[ch.nodes[i]];
        const B = L.centers[ch.nodes[i + 1]];
        segs.push([A.x, A.y, B.x, B.y]);
      }
    }
    const exclusions = [
      [P(18.2, 5.6), 1.65 * L.spacing],
      [P(10.55, 15.4), 2.95 * L.spacing],
      [P(7.4, 8.3), 1.65 * L.spacing],
      [P(5.3, 2.75), 1.85 * L.spacing],
    ];
    function inIsland(x, y, mul) {
      const m = mul == null ? 0.96 : mul;
      const dx = (x - cx) / (islRx * m);
      const dy = (y - cy) / (islRy * m);
      return dx * dx + dy * dy < 1;
    }
    function canPlace(x, y, rad, tileMin, segMin, allowLag) {
      if (x < 40 * s || y < 40 * s || x > L.width - 40 * s || y > L.height - 40 * s) return false;
      if (!inIsland(x, y, 0.95)) return false;
      for (const c of L.centers) {
        if (dist(x, y, c.x, c.y) < tileMin * L.spacing) return false;
      }
      for (const sg of segs) {
        if (segDist(x, y, sg[0], sg[1], sg[2], sg[3]) < segMin * L.spacing) return false;
      }
      if (!allowLag) {
        const dx = (x - lagP.x) / (lagRx * 1.06);
        const dy = (y - lagP.y) / (lagRy * 1.06);
        if (dx * dx + dy * dy < 1) return false;
      }
      for (const ex of exclusions) {
        if (dist(x, y, ex[0].x, ex[0].y) < ex[1]) return false;
      }
      for (const p of placed) {
        if (dist(x, y, p.x, p.y) < (p.rad + rad) * L.spacing * 0.86) return false;
      }
      return true;
    }
    function scatter(count, rad, tileMin, segMin, allowLag, fn) {
      let done = 0;
      let tries = 0;
      while (done < count && tries < count * 140) {
        tries++;
        const x = 60 * s + rnd() * (L.width - 120 * s);
        const y = 60 * s + rnd() * (L.height - 120 * s);
        if (!canPlace(x, y, rad, tileMin, segMin, allowLag)) continue;
        placed.push({ x, y, rad });
        bgDecor.push(fn(x, y));
        done++;
      }
    }

    const bgDecor = [];
    const fxDecor = [];

    // Landmarks
    const greatP = P(5.3, 2.75);
    bgDecor.push(iconGreatTree(greatP.x, greatP.y, 1.22 * s));
    const windP = P(18.2, 5.6);
    bgDecor.push(iconWindmill(windP.x, windP.y, 1.14 * s));
    const ruinP = P(7.4, 8.3);
    bgDecor.push(iconRuins(ruinP.x, ruinP.y, 1.08 * s));
    const tent1 = P(9.05, 15.55);
    const tent2 = P(12.1, 15.62);
    bgDecor.push(iconTent(tent1.x, tent1.y, 1.04 * s, 'a', -0.6));
    bgDecor.push(iconTent(tent2.x, tent2.y, 1.07 * s, 'b', -1.4));
    const fireP = P(10.55, 15.3);
    bgDecor.push(iconCampfire(fireP.x, fireP.y, 1.04 * s));
    bgDecor.push(iconBunting(P(8.1, 15.5), P(13.15, 15.62), s));
    // signs near junctions
    const signs = [P(12.4, 0.95), P(18.0, 14.95), P(0.95, 9.35)];
    for (const sp of signs) bgDecor.push(iconSignpost(sp.x, sp.y, 0.84 * s));
    // crystal cluster
    const cP = P(13.9, 11.15);
    bgDecor.push(iconCrystal(cP.x - 18 * s, cP.y + 8 * s, 0.86 * s, false));
    bgDecor.push(iconCrystal(cP.x + 24 * s, cP.y + 12 * s, 0.76 * s, true));
    bgDecor.push(iconCrystal(cP.x + 2 * s, cP.y - 6 * s, 1.14 * s, false));
    bgDecor.push(iconCrystal(cP.x - 32 * s, cP.y + 14 * s, 0.62 * s, true));
    // grass texture
    scatter(90, 0.012, 0.38, 0.07, false, (x, y) =>
      iconGrass(x, y, (0.7 + rnd() * 0.5) * s, rnd() < 0.5 ? '#3a7b63' : '#4a8a71')
    );
    // scatter trees & flora
    scatter(17, 0.3, 0.76, 0.46, false, (x, y) =>
      iconPine(x, y, (0.78 + rnd() * 0.45) * s, -rnd() * 4, 4.6 + rnd() * 1.6)
    );
    scatter(16, 0.28, 0.74, 0.44, false, (x, y) =>
      iconRoundTree(x, y, (0.76 + rnd() * 0.42) * s, -rnd() * 4, 4.4 + rnd() * 1.8)
    );
    scatter(32, 0.17, 0.56, 0.3, false, (x, y) => iconBush(x, y, (0.82 + rnd() * 0.5) * s, -rnd() * 4));
    scatter(20, 0.2, 0.62, 0.34, false, (x, y) => iconRock(x, y, (0.72 + rnd() * 0.65) * s));
    scatter(24, 0.14, 0.52, 0.27, false, (x, y) => iconMushroom(x, y, (0.78 + rnd() * 0.5) * s, rnd() < 0.42));
    scatter(11, 0.17, 0.58, 0.32, false, (x, y) => iconCrystal(x, y, (0.66 + rnd() * 0.42) * s, rnd() < 0.45));
    scatter(55, 0.05, 0.42, 0.14, false, (x, y) =>
      iconFlower(x, y, (0.75 + rnd() * 0.5) * s, rnd() < 0.5 ? '#c78f97' : '#cfae6c', rnd() < 0.5 ? '#aaa1c4' : '#8aa9b3')
    );
    // lanterns along lanes
    let lanternCount = 0;
    let lanternTries = 0;
    while (lanternCount < 16 && lanternTries < 900) {
      lanternTries++;
      const ch = L.chains[Math.floor(rnd() * L.chains.length)];
      const ei = Math.floor(rnd() * (ch.nodes.length - 1));
      const A = L.centers[ch.nodes[ei]];
      const B = L.centers[ch.nodes[ei + 1]];
      if (dist(A.x, A.y, B.x, B.y) < 12) continue;
      const t = 0.25 + rnd() * 0.5;
      const x0 = A.x + (B.x - A.x) * t;
      const y0 = A.y + (B.y - A.y) * t;
      const dx = B.x - A.x;
      const dy = B.y - A.y;
      const len = Math.hypot(dx, dy) || 1;
      const side = rnd() < 0.5 ? 1 : -1;
      const off = (0.5 + rnd() * 0.14) * L.spacing * side;
      const x = x0 + (-dy / len) * off;
      const y = y0 + (dx / len) * off;
      if (!canPlace(x, y, 0.11, 0.56, 0.3, false)) continue;
      placed.push({ x, y, rad: 0.11 });
      bgDecor.push(iconLantern(x, y, 0.98 * s, -rnd() * 3));
      lanternCount++;
    }

    // fx: smoke, fish, fireflies, sparkles, sky lanterns, portals
    for (let i = 0; i < 5; i++) {
      fxDecor.push(iconSmoke(fireP.x + (i - 2) * 3 * s, fireP.y - 44 * s, s, i * 0.8, 4.6));
    }
    const fishCols = ['#b57f55', '#a77171', '#c8a55e', '#d8ccb2'];
    const fishPos = [
      [-0.35, -0.1],
      [0.25, 0.2],
      [0.45, -0.32],
      [-0.1, 0.32],
    ];
    for (let i = 0; i < fishPos.length; i++) {
      const [ox, oy] = fishPos[i];
      fxDecor.push(
        iconFish(
          lagP.x + ox * lagRx,
          lagP.y + oy * lagRy,
          (0.95 + (i % 2) * 0.22) * s,
          fishCols[i],
          5.5 + i * 1.1,
          i * 1.4
        )
      );
    }
    // fireflies
    let ffCount = 0;
    let ffTries = 0;
    while (ffCount < 44 && ffTries < 900) {
      ffTries++;
      const x = 80 * s + rnd() * (L.width - 160 * s);
      const y = 80 * s + rnd() * (L.height - 160 * s);
      if (!inIsland(x, y, 0.94)) continue;
      let nearTile = false;
      for (const c of L.centers) {
        if (dist(x, y, c.x, c.y) < 0.45 * L.spacing) {
          nearTile = true;
          break;
        }
      }
      if (nearTile) continue;
      fxDecor.push(iconFirefly(x, y, (0.9 + rnd() * 0.8) * s, 3.6 + rnd() * 3.6, rnd() * 6));
      ffCount++;
    }
    // star sparkles (movable group so live game can follow the star tile)
    const starC = L.centers[starHome];
    if (starC) {
      const sp = [
        [-52, -44, 0.8, 0],
        [54, -38, 0.7, 0.8],
        [-44, 50, 0.62, 1.5],
        [58, 44, 0.72, 2.1],
        [0, -66, 0.58, 1.1],
      ];
      let starFx = `<g class="pm-star-fx" data-star-fx transform="translate(${f(starC.x)} ${f(starC.y)})">`;
      starFx += `<circle r="${f(58 * s)}" fill="url(#pmGlowGold)" opacity=".22" class="pulse"/>`;
      for (const [dx, dy, sc, dl] of sp) {
        starFx += iconSparkle(dx * s, dy * s, sc * s, dl);
      }
      starFx += '</g>';
      fxDecor.push(starFx);
    }
    // ruin sparkles
    for (const [dx, dy, dl] of [
      [-34, -42, 0.4],
      [30, -30, 1.3],
      [6, -70, 2],
    ]) {
      fxDecor.push(iconSparkle(ruinP.x + dx * s, ruinP.y + dy * s, 0.55 * s, dl));
    }
    // sky lanterns + hot air balloon
    const skyLanterns = [
      [5.2, 0.3, 0.85, 0.4, 6.2],
      [-0.2, 4.5, 0.8, 1.8, 7.1],
      [24.7, 2.9, 0.9, 0.9, 6.7],
      [25.0, 13.1, 0.8, 2.4, 7.4],
      [10.6, 16.6, 0.78, 1.2, 6.5],
      [19.0, 16.3, 0.82, 2.9, 7.0],
    ];
    for (const [tx, ty, sc, del, dur] of skyLanterns) {
      const p = P(tx, ty);
      fxDecor.push(iconSkyLantern(p.x, p.y, sc * s, del, dur));
    }
    const ballP = P(23.7, 1.35);
    fxDecor.push(iconBalloon(ballP.x, ballP.y, 1.12 * s, 0.6, 7.2));
    // pipes portals + arcs
    const pipeCenters = L.pipeIds.map((id) => L.centers[id]);
    for (let i = 0; i < pipeCenters.length; i++) {
      const pc = pipeCenters[i];
      fxDecor.push(iconPortalRing(pc.x, pc.y, s, i * 1.7, i % 2 === 0));
    }
    for (let i = 0; i + 1 < pipeCenters.length; i += 2) {
      const A = pipeCenters[i];
      const B = pipeCenters[i + 1];
      const mx = (A.x + B.x) / 2;
      const my = (A.y + B.y) / 2;
      const dx = B.x - A.x;
      const dy = B.y - A.y;
      const len = Math.hypot(dx, dy) || 1;
      let px = -dy / len;
      let py = dx / len;
      if (py < 0) {
        px = -px;
        py = -py;
      }
      const off = 150 * s;
      const d = `M ${f(A.x)} ${f(A.y)} Q ${f(mx + px * off)} ${f(my + py * off)} ${f(B.x)} ${f(B.y)}`;
      fxDecor.push(
        `<path class="portal-arc" stroke-width="${f(3.4 * s)}" d="${d}" style="animation-delay:-${i * 1.3}s"/>`
      );
    }

    const ribbons = `${landEdge}${landMid}${landInner}`;
    const bg = [defs, sky, clouds, island, lagoon, ribbons, ...bgDecor, chainPaths].join('\n');
    const fx = fxDecor.join('\n');
    return { width: L.width, height: L.height, bg, fx, chains: L.chains };
  }

  return { buildLayout, scene, curveD };
});
