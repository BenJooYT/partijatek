(function (root) {
  'use strict';

  const COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#a855f7', '#f97316', '#ec4899', '#14b8a6', '#84cc16', '#06b6d4', '#a16207', '#cbd5e1'];
  const FONT = 'system-ui, -apple-system, sans-serif';

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function rr(ctx, x, y, w, h, r) {
    const rad = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function pill(ctx, text, x, y, opts) {
    opts = opts || {};
    ctx.save();
    ctx.font = opts.font || `800 12px ${FONT}`;
    const h = opts.h || 22;
    const w = opts.w || ctx.measureText(String(text)).width + 16;
    const bx = opts.align === 'center' ? x - w / 2 : opts.align === 'right' ? x - w : x;
    ctx.fillStyle = opts.bg || 'rgba(5,8,22,0.72)';
    rr(ctx, bx, y - h / 2, w, h, h / 2);
    ctx.fill();
    if (opts.border) {
      ctx.strokeStyle = opts.border;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    ctx.fillStyle = opts.fg || '#f4f6ff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(text), bx + w / 2, y + 1);
    ctx.restore();
    return w;
  }

  function heart(ctx, x, y, r, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y + r * 0.9);
    ctx.bezierCurveTo(x - r * 1.5, y - r * 0.2, x - r * 0.7, y - r * 1.2, x, y - r * 0.35);
    ctx.bezierCurveTo(x + r * 0.7, y - r * 1.2, x + r * 1.5, y - r * 0.2, x, y + r * 0.9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function starPath(ctx, x, y, r, color) {
    ctx.save();
    ctx.fillStyle = color || '#ffd75e';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 ? r * 0.45 : r;
      const px = x + Math.cos(a) * rad;
      const py = y + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function bean(ctx, x, y, r, color, o) {
    o = o || {};
    const phase = o.phase || 0;
    const look = o.look == null ? 0 : o.look;
    ctx.save();
    ctx.translate(x, y + (o.bob || 0));
    ctx.fillStyle = 'rgba(2,6,23,0.32)';
    ctx.beginPath();
    ctx.ellipse(0, r * 1.08, r * 0.8, r * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    if (!o.noLegs) {
      ctx.strokeStyle = o.legColor || '#dbe4ff';
      ctx.lineWidth = Math.max(2, r * 0.18);
      ctx.lineCap = 'round';
      const swing = Math.sin(phase) * r * 0.34;
      ctx.beginPath();
      ctx.moveTo(-r * 0.32, r * 0.68);
      ctx.lineTo(-r * 0.32 + swing, r * 1.02);
      ctx.moveTo(r * 0.32, r * 0.68);
      ctx.lineTo(r * 0.32 - swing, r * 1.02);
      ctx.stroke();
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    const shade = ctx.createLinearGradient(0, -r, 0, r);
    shade.addColorStop(0.45, 'rgba(255,255,255,0)');
    shade.addColorStop(1, 'rgba(2,6,23,0.36)');
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = o.outline || 'rgba(255,255,255,0.85)';
    ctx.lineWidth = Math.max(1.6, r * 0.1);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    if (o.mask) {
      ctx.fillStyle = '#0f172a';
      rr(ctx, -r * 0.86, -r * 0.34, r * 1.72, r * 0.48, r * 0.22);
      ctx.fill();
    }
    const er = r * 0.21;
    for (const side of [-1, 1]) {
      const cx = side * r * 0.33 + look * r * 0.07;
      const ey = -r * 0.12;
      if (o.dizzy) {
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = Math.max(1.8, r * 0.09);
        ctx.beginPath();
        ctx.moveTo(cx - er * 0.7, ey - er * 0.7);
        ctx.lineTo(cx + er * 0.7, ey + er * 0.7);
        ctx.moveTo(cx + er * 0.7, ey - er * 0.7);
        ctx.lineTo(cx - er * 0.7, ey + er * 0.7);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.ellipse(cx, ey, er, er * 1.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(cx + look * er * 0.35, ey + er * 0.15, er * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = Math.max(1.5, r * 0.075);
    ctx.lineCap = 'round';
    if (o.panic) {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.4, r * 0.16, r * 0.21, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, r * 0.2, r * 0.24, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
    if (o.hat) {
      ctx.fillStyle = o.hat;
      rr(ctx, -r * 0.7, -r * 1.05, r * 1.4, r * 0.36, r * 0.16);
      ctx.fill();
      rr(ctx, -r * 0.84, -r * 0.8, r * 1.68, r * 0.18, r * 0.09);
      ctx.fill();
    }
    if (o.crown) {
      ctx.fillStyle = '#ffd75e';
      ctx.beginPath();
      ctx.moveTo(-r * 0.5, -r * 0.95);
      ctx.lineTo(-r * 0.55, -r * 1.45);
      ctx.lineTo(-r * 0.25, -r * 1.16);
      ctx.lineTo(0, -r * 1.55);
      ctx.lineTo(r * 0.25, -r * 1.16);
      ctx.lineTo(r * 0.55, -r * 1.45);
      ctx.lineTo(r * 0.5, -r * 0.95);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function turtle(ctx, x, y, r, color, tilt) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt || 0);
    ctx.fillStyle = 'rgba(2,6,23,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.5, r * 1.1, r * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#86efac';
    for (const [fx, fy] of [[-r * 0.7, -r * 0.1], [-r * 0.55, r * 0.42], [r * 0.7, -r * 0.1], [r * 0.55, r * 0.42]]) {
      ctx.beginPath();
      ctx.ellipse(fx, fy, r * 0.27, r * 0.15, fx < 0 ? 0.5 : -0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = Math.max(1.6, r * 0.1);
    ctx.stroke();
    ctx.fillStyle = '#86efac';
    ctx.beginPath();
    ctx.arc(r * 1.02, -r * 0.12, r * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(r * 1.12, -r * 0.2, r * 0.07, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function playerOf(api, id) {
    const st = api.getState && api.getState();
    return st && st.players ? st.players.find((p) => p.id === id) || null : null;
  }

  function colorOf(api, id) {
    const p = playerOf(api, id);
    return (p && COLORS[p.colorIndex]) || '#94a3b8';
  }

  function waiting(ctx, W, H, text) {
    ctx.save();
    ctx.fillStyle = '#9aa7d0';
    ctx.font = `800 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text || 'Készülj…', W / 2, H / 2);
    ctx.restore();
  }

  function drawSpiky(ctx, x, y, r, now) {
    ctx.save();
    ctx.fillStyle = '#ff8a5c';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + now / 480;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.72);
      ctx.lineTo(x + Math.cos(a + 0.22) * r * 1.15, y + Math.sin(a + 0.22) * r * 1.15);
      ctx.lineTo(x + Math.cos(a + 0.44) * r * 0.72, y + Math.sin(a + 0.44) * r * 0.72);
      ctx.closePath();
      ctx.fill();
    }
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 2, x, y, r * 0.8);
    g.addColorStop(0, '#ffd0a8');
    g.addColorStop(0.45, '#ff6b4a');
    g.addColorStop(1, '#7f1d1d');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.78, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x - r * 0.26, y - r * 0.08, r * 0.15, 0, Math.PI * 2);
    ctx.arc(x + r * 0.26, y - r * 0.08, r * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1b1233';
    ctx.beginPath();
    ctx.arc(x - r * 0.26, y - r * 0.04, r * 0.07, 0, Math.PI * 2);
    ctx.arc(x + r * 0.26, y - r * 0.04, r * 0.07, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawRocket(ctx, x, y, s, color, flame) {
    ctx.save();
    ctx.translate(x, y);
    const f = 0.75 + Math.sin(flame) * 0.25;
    const fl = ctx.createLinearGradient(0, s * 0.95, 0, s * 1.95 * f);
    fl.addColorStop(0, 'rgba(255,240,170,0.98)');
    fl.addColorStop(0.5, 'rgba(255,145,60,0.9)');
    fl.addColorStop(1, 'rgba(255,80,120,0)');
    ctx.fillStyle = fl;
    ctx.beginPath();
    ctx.moveTo(-s * 0.34, s * 0.9);
    ctx.quadraticCurveTo(-s * 0.08, s * 1.55 * f, 0, s * 1.95 * f);
    ctx.quadraticCurveTo(s * 0.08, s * 1.55 * f, s * 0.34, s * 0.9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-s * 0.28, s * 0.4);
    ctx.lineTo(-s * 0.68, s * 1.02);
    ctx.lineTo(-s * 0.28, s * 0.9);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(s * 0.28, s * 0.4);
    ctx.lineTo(s * 0.68, s * 1.02);
    ctx.lineTo(s * 0.28, s * 0.9);
    ctx.closePath();
    ctx.fill();
    const body = ctx.createLinearGradient(-s * 0.4, 0, s * 0.4, 0);
    body.addColorStop(0, '#dbe4ff');
    body.addColorStop(0.55, '#ffffff');
    body.addColorStop(1, '#aebbe8');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.15);
    ctx.quadraticCurveTo(s * 0.5, -s * 0.45, s * 0.35, s * 0.92);
    ctx.lineTo(-s * 0.35, s * 0.92);
    ctx.quadraticCurveTo(-s * 0.5, -s * 0.45, 0, -s * 1.15);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.15);
    ctx.quadraticCurveTo(s * 0.28, -s * 0.75, s * 0.18, -s * 0.55);
    ctx.lineTo(-s * 0.18, -s * 0.55);
    ctx.quadraticCurveTo(-s * 0.28, -s * 0.75, 0, -s * 1.15);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1b2a57';
    ctx.beginPath();
    ctx.arc(0, -s * 0.12, s * 0.19, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8be9ff';
    ctx.beginPath();
    ctx.arc(-s * 0.05, -s * 0.17, s * 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBoo(ctx, x, y, r, now) {
    ctx.save();
    ctx.translate(x, y + Math.sin(now / 180) * 2);
    ctx.fillStyle = '#f4f6ff';
    ctx.strokeStyle = '#a78bfa';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r, Math.PI, 0);
    ctx.lineTo(r, r * 0.9);
    for (let i = 0; i < 3; i++) {
      const x0 = r - ((i * 2 + 1) * r) / 3;
      ctx.quadraticCurveTo(x0, r * 1.25, x0 - r / 3, r * 0.9);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1b1233';
    ctx.beginPath();
    ctx.ellipse(-r * 0.32, -r * 0.05, r * 0.16, r * 0.26, 0, 0, Math.PI * 2);
    ctx.ellipse(r * 0.32, -r * 0.05, r * 0.16, r * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, r * 0.4, r * 0.22, r * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBomb(ctx, x, y, r, now) {
    ctx.save();
    ctx.fillStyle = '#1b2145';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f1330';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.32, y - r * 0.34, r * 0.26, r * 0.16, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c99a5b';
    ctx.lineWidth = Math.max(2, r * 0.12);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + r * 0.18, y - r * 0.86);
    ctx.quadraticCurveTo(x + r * 0.62, y - r * 1.25, x + r * 0.86, y - r * 0.8);
    ctx.stroke();
    const sp = r * (0.34 + 0.14 * Math.sin(now / 70));
    ctx.fillStyle = '#ffe27a';
    ctx.beginPath();
    ctx.arc(x + r * 0.9, y - r * 0.78, sp, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff8a3d';
    ctx.beginPath();
    ctx.arc(x + r * 0.9, y - r * 0.78, sp * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const drawers = {};

  drawers.mash = function (ctx, W, H, mg, meId, api) {
    const counts = (api.getProgress() && api.getProgress().counts) || {};
    const own = counts[meId] || 0;
    const max = Math.max(own, ...Object.values(counts), 1);
    const pct = clamp(own / Math.max(80, max * 1.08), 0, 1);
    const color = colorOf(api, meId);
    const y = H * 0.52;
    const now = performance.now();
    ctx.fillStyle = 'rgba(8,13,32,0.72)';
    rr(ctx, 12, 14, W - 24, H - 28, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    rr(ctx, 22, y - 22, W - 44, 44, 22);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.setLineDash([5, 8]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(30, y);
    ctx.lineTo(W - 46, y);
    ctx.stroke();
    ctx.setLineDash([]);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? '#f4f6ff' : '#1b2145';
      ctx.fillRect(W - 42, y - 20 + i * 6.6, 7, 6.6);
      ctx.fillRect(W - 32, y - 20 + i * 6.6, 7, 6.6);
    }
    ctx.fillStyle = '#ffd75e';
    ctx.fillRect(W - 46, y - 44, 3, 52);
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.moveTo(W - 46, y - 44);
    ctx.lineTo(W - 24, y - 37);
    ctx.lineTo(W - 46, y - 30);
    ctx.closePath();
    ctx.fill();
    const r = Math.min(22, H * 0.15);
    const x = 44 + pct * (W - 108);
    const phase = now / (65 + (1 - pct) * 35);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(x - r * 1.2 - i * 9, y - 7 + i * 7);
      ctx.lineTo(x - r * 1.9 - i * 10, y - 7 + i * 7);
      ctx.stroke();
    }
    bean(ctx, x, y - 2, r, color, { phase, look: 1, bob: -Math.abs(Math.sin(phase)) * 3, arms: 'run' });
    pill(ctx, String(own), x, y - r - 18, { align: 'center', font: `900 14px ${FONT}`, bg: 'rgba(5,8,22,0.82)', border: color, h: 24 });
    const p = playerOf(api, meId);
    pill(ctx, `${p ? p.name : 'Te'} nyomásai`, 22, 30, { font: `800 12px ${FONT}`, bg: 'rgba(255,255,255,0.08)' });
    if (pct >= 1) starPath(ctx, W - 70, 34, 11, '#ffd75e');
  };

  drawers.tilt = function (ctx, W, H, mg, meId, api) {
    const snap = api.getSnap();
    const lane = snap && snap.lanes ? snap.lanes[meId] : null;
    const c = mg.constants || { maxLives: 3, obsW: 0.18, obsH: 0.22, speed: 0.85, dotR: 0.09 };
    const now = performance.now();
    ctx.fillStyle = 'rgba(8,13,32,0.78)';
    rr(ctx, 10, 10, W - 20, H - 20, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(53,224,255,0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (!lane) {
      waiting(ctx, W, H);
      return;
    }
    const innerL = 28;
    const innerR = W - 28;
    const innerW = innerR - innerL;
    const padTop = 42;
    const padBot = 14;
    const laneH = H - padTop - padBot;
    const maxLives = c.maxLives || 3;
    for (let i = 0; i < maxLives; i++) heart(ctx, 26 + i * 20, 27, 7, i < lane.lives ? '#ff5b6e' : 'rgba(255,255,255,0.18)');
    pill(ctx, `✦ ${lane.dodged || 0}`, W - 16, 27, { align: 'right', fg: '#ffd75e', bg: 'rgba(255,255,255,0.08)', h: 22 });
    const obsH = Math.max(30, c.obsH * laneH * 0.95);
    const obsW = Math.max(26, c.obsW * innerW * 0.9);
    const invuln = (snap.invuln && snap.invuln[meId]) || 0;
    for (const o of lane.obstacles || []) {
      const cy = padTop + o.y * laneH + obsH / 2;
      const cx = innerL + o.x * innerW;
      ctx.save();
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = '#ff705c';
      ctx.beginPath();
      ctx.moveTo(cx - obsW * 0.2, cy - obsH * 0.25);
      ctx.lineTo(cx, cy - obsH * 1.5);
      ctx.lineTo(cx + obsW * 0.2, cy - obsH * 0.25);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      drawSpiky(ctx, cx, cy, Math.min(obsW, obsH) * 0.46, now);
    }
    const color = colorOf(api, meId);
    if (!lane.alive) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      bean(ctx, innerL + lane.x * innerW, H - 40, 18, color, { dizzy: true, look: 0 });
      ctx.restore();
      pill(ctx, 'Kiesett', W / 2, H / 2, { align: 'center', bg: 'rgba(5,8,22,0.82)', border: '#ff5b6e', h: 28 });
      return;
    }
    const px = innerL + lane.x * innerW;
    const py = H - 42;
    const blink = invuln > 0 ? 0.45 + 0.45 * Math.sin(now / 45) : 1;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate((lane.x - 0.5) * 0.32);
    const fl = 0.7 + 0.3 * Math.sin(now / 45);
    const flame = ctx.createLinearGradient(0, 12, 0, 42 * fl);
    flame.addColorStop(0, 'rgba(255,215,94,0.95)');
    flame.addColorStop(0.5, 'rgba(255,122,168,0.8)');
    flame.addColorStop(1, 'rgba(53,224,255,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-7, 10);
    ctx.quadraticCurveTo(-2, 26 * fl, 0, 40 * fl);
    ctx.quadraticCurveTo(2, 26 * fl, 7, 10);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = blink;
    bean(ctx, 0, 0, 17, color, { phase: now / 90, look: 0, panic: true, outline: invuln > 0 ? '#ffd75e' : undefined });
    ctx.restore();
  };

  drawers.catch = function (ctx, W, H, mg, meId, api) {
    const snap = api.getSnap();
    const lane = snap && snap.lanes ? snap.lanes[meId] : null;
    const c = mg.constants || { catchHalf: 0.16, itemR: 0.06 };
    const now = performance.now();
    ctx.fillStyle = 'rgba(8,13,32,0.78)';
    rr(ctx, 10, 10, W - 20, H - 20, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,215,94,0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (!lane) {
      waiting(ctx, W, H);
      return;
    }
    const color = colorOf(api, meId);
    const playerY = H - 34;
    const innerW = W - 44;
    const xAt = (v) => 22 + clamp(v, 0, 1) * innerW;
    for (let i = 0; i < 14; i++) {
      const sx = 24 + ((i * 73.7) % innerW);
      const sy = 18 + ((i * 41.3) % (H * 0.42));
      ctx.fillStyle = `rgba(255,255,255,${0.2 + 0.3 * Math.abs(Math.sin(now / 700 + i))})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const it of lane.items || []) {
      const cy = 22 + it.y * (playerY - 52);
      const cx = xAt(it.x);
      if (it.kind === 'star') {
        const gl = ctx.createRadialGradient(cx, cy, 1, cx, cy, 18);
        gl.addColorStop(0, 'rgba(255,231,122,0.55)');
        gl.addColorStop(1, 'rgba(255,231,122,0)');
        ctx.fillStyle = gl;
        ctx.beginPath();
        ctx.arc(cx, cy, 18, 0, Math.PI * 2);
        ctx.fill();
        starPath(ctx, cx, cy, 12 + Math.sin(now / 220 + it.x * 9) * 1.5, '#ffd75e');
      } else {
        drawBomb(ctx, cx, cy, 13, now);
      }
    }
    const px = xAt(lane.x);
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.ellipse(px, playerY + 6, 26, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 1.5;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(px + i * 9, playerY - 8);
      ctx.lineTo(px + i * 8, playerY + 20);
      ctx.stroke();
    }
    bean(ctx, px, playerY - 34, 15, color, { phase: now / 110, look: (lane.x - 0.5) * 2, arms: 'up', panic: lane.flash === 'bad' });
    pill(ctx, `★ ${lane.caught || 0}`, 22, 27, { fg: '#ffd75e', bg: 'rgba(255,255,255,0.08)', h: 23 });
    if (lane.flash) {
      pill(ctx, lane.flash === 'bad' ? 'Bomba! -1' : 'Szép!', W - 18, 27, { align: 'right', bg: lane.flash === 'bad' ? 'rgba(255,91,110,0.85)' : 'rgba(125,255,160,0.85)', fg: '#0b1220', h: 23 });
    }
  };

  drawers.tipsy = function (ctx, W, H, mg, meId, api) {
    const snap = api.getSnap();
    const lane = snap && snap.lanes ? snap.lanes[meId] : null;
    const N = mg.grid || 5;
    const laps = mg.laps || 4;
    const side = Math.min(H - 22, 190);
    const x0 = (W - side) / 2;
    const y0 = (H - side) / 2;
    const gap = 4;
    const tile = side / N;
    ctx.fillStyle = 'rgba(14,50,72,0.72)';
    rr(ctx, x0 - 5, y0 - 5, side + 10, side + 10, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(125,211,252,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    for (let tr = 0; tr < N; tr++) {
      for (let tc = 0; tc < N; tc++) {
        const idx = tr * N + tc;
        const uncovered = lane && (lane.mask & (1 << idx));
        const tx = x0 + tc * tile + gap / 2;
        const ty = y0 + tr * tile + gap / 2;
        ctx.fillStyle = uncovered ? 'rgba(255,215,94,0.92)' : 'rgba(22,54,92,0.92)';
        rr(ctx, tx, ty, tile - gap, tile - gap, 7);
        ctx.fill();
        ctx.strokeStyle = uncovered ? 'rgba(255,255,255,0.55)' : 'rgba(125,211,252,0.18)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        if (uncovered) starPath(ctx, tx + (tile - gap) / 2, ty + (tile - gap) / 2, tile * 0.24, '#fff7d0');
      }
    }
    if (lane) {
      const lx = clamp(lane.x + (lane.vx || 0) * 0.06, -1, 1);
      const ly = clamp(lane.y + (lane.vy || 0) * 0.06, -1, 1);
      const tx = x0 + ((lx + 1) / 2) * side;
      const ty = y0 + ((ly + 1) / 2) * side;
      turtle(ctx, tx, ty, Math.max(12, Math.min(22, tile * 0.62)), colorOf(api, meId), clamp((lane.vx || 0) * 0.6 + Math.sin(performance.now() / 320) * 0.06, -0.3, 0.3));
      pill(ctx, `${(lane.lap || 0) + 1}/${laps}. kör · ${lane.count || 0}/${N * N}`, 16, 24, { font: `800 11px ${FONT}`, h: 21, bg: 'rgba(255,255,255,0.08)' });
      if (lane.done) pill(ctx, 'KÉSZ!', W - 16, 24, { align: 'right', bg: 'rgba(125,255,160,0.9)', fg: '#052e1b', h: 22 });
    } else {
      waiting(ctx, W, H);
    }
  };

  drawers.bag = function (ctx, W, H, mg, meId, api) {
    const snap = api.getSnap();
    const lanes = snap && snap.lanes;
    const lane = lanes ? lanes[meId] : null;
    const c = mg.constants || { arenaR: 0.9, escapeNeed: 3 };
    const now = performance.now();
    if (!lane) {
      waiting(ctx, W, H);
      return;
    }
    const st = api.getState();
    const players = (st && st.players) || [];
    const arenaR = c.arenaR || 0.9;
    const cx = W / 2;
    const cy = H / 2 + 3;
    const rx = Math.min(W * 0.43, 160);
    const ry = Math.min(H * 0.4, 98);
    const Zx = rx / arenaR;
    const Zy = ry / arenaR;
    const many = players.length > 6;
    ctx.fillStyle = 'rgba(10,16,40,0.78)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(192,132,252,0.55)';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 8]);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * 0.55, ry * 0.55, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    const posOf = (l) => {
      let x = l.x + (l.vx || 0) * 0.05;
      let y = l.y + (l.vy || 0) * 0.05;
      const m = Math.hypot(x, y);
      const lim = arenaR * 0.94;
      if (m > lim) {
        x = (x / m) * lim;
        y = (y / m) * lim;
      }
      return { x, y };
    };
    for (const id of Object.keys(lanes)) {
      const l = lanes[id];
      const t = l && l.grabId ? lanes[l.grabId] : null;
      if (!l || !t) continue;
      const a = posOf(l);
      const b = posOf(t);
      ctx.strokeStyle = 'rgba(255,91,110,0.9)';
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(cx + a.x * Zx, cy + a.y * Zy);
      ctx.lineTo(cx + b.x * Zx, cy + b.y * Zy);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    for (const p of players) {
      const l = lanes[p.id];
      if (!l) continue;
      const pos = posOf(l);
      const x = cx + pos.x * Zx;
      const y = cy + pos.y * Zy;
      const mine = p.id === meId;
      const r = mine ? (many ? 12 : 16) : many ? 8 : Math.min(13, Math.max(9, rx * 0.105));
      if (l.flash) {
        ctx.fillStyle = 'rgba(255,215,94,0.28)';
        ctx.beginPath();
        ctx.arc(x, y, r + 8, 0, Math.PI * 2);
        ctx.fill();
      }
      if (mine) {
        ctx.strokeStyle = 'rgba(255,215,94,0.95)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, r + 5.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (l.grabbedBy) {
        ctx.strokeStyle = '#ff5b6e';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, r + 4, 0, Math.PI * 2);
        ctx.stroke();
      }
      const sackR = (many ? 4 : 5) + Math.min(many ? 5 : 8, (l.coins || 0) * (many ? 0.35 : 0.45));
      ctx.fillStyle = '#b9854d';
      ctx.beginPath();
      ctx.arc(x + r + sackR * 0.6, y + r * 0.25, sackR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f5d08e';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      bean(ctx, x, y, r, colorOf(api, p.id), {
        mask: true,
        look: 0,
        noLegs: true,
        phase: now / 130 + p.id.length,
        outline: mine ? '#ffd75e' : l.grabbedBy ? '#ff5b6e' : 'rgba(255,255,255,0.85)',
      });
      const useBelow = y < cy + 4;
      let ny = useBelow ? y + r + 11 : y - r - 12;
      if (ny < 15) ny = y + r + 11;
      else if (ny > H - 14) ny = y - r - 11;
      pill(ctx, mine ? `${p.name} · TE` : p.name, x, ny, {
        align: 'center',
        font: `800 ${mine ? 10 : many ? 8 : 9}px ${FONT}`,
        h: mine ? 18 : many ? 15 : 16,
        padX: many ? 4 : 6,
        bg: mine ? 'rgba(255,215,94,0.92)' : 'rgba(5,8,22,0.62)',
        fg: mine ? '#1b1233' : '#f4f6ff',
      });
    }
    pill(ctx, `Érme: ${lane.coins || 0}`, 16, 24, { fg: '#ffd75e', bg: 'rgba(255,255,255,0.08)', h: 21, font: `800 11px ${FONT}` });
    if (lane.grabbedBy) {
      const need = c.escapeNeed || 3;
      for (let k = 0; k < need; k++) {
        ctx.fillStyle = k < (lane.escape || 0) ? '#ff8a96' : 'rgba(255,255,255,0.25)';
        ctx.beginPath();
        ctx.arc(W - 20 - k * 13, 24, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  drawers.tug = function (ctx, W, H, mg, meId, api) {
    const d = api.getTug() || {};
    const st = api.getState();
    const players = (st && st.players) || [];
    const team = mg.teams ? mg.teams[meId] : 0;
    const colors = mg.teamColors || ['#b06a63', '#4f78a8'];
    const names = mg.teamNames || ['Piros csapat', 'Kék csapat'];
    const pos = clamp(d.pos || 0, -1, 1);
    const ropeY = H * 0.63;
    const now = performance.now();
    ctx.fillStyle = 'rgba(8,13,32,0.72)';
    rr(ctx, 10, 10, W - 20, H - 20, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.stroke();
    ctx.fillStyle = 'rgba(110,72,44,0.55)';
    rr(ctx, 18, ropeY + 22, W - 36, H - ropeY - 34, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1.5;
    for (let x = 36; x < W - 30; x += 46) {
      ctx.beginPath();
      ctx.moveTo(x, ropeY + 24);
      ctx.lineTo(x - 14, H - 18);
      ctx.stroke();
    }
    const ropeShift = -pos * W * 0.14;
    ctx.strokeStyle = '#d9a05b';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(18, ropeY + 6);
    ctx.quadraticCurveTo(W / 2 + ropeShift, ropeY - 4 + Math.sin(now / 160) * 3, W - 18, ropeY + 6);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([8, 9]);
    ctx.beginPath();
    ctx.moveTo(22, ropeY + 6);
    ctx.quadraticCurveTo(W / 2 + ropeShift, ropeY - 4, W - 22, ropeY + 6);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(W / 2, ropeY - 28);
    ctx.lineTo(W / 2, ropeY + 34);
    ctx.stroke();
    const knotX = W / 2 + ropeShift;
    ctx.fillStyle = '#ffd75e';
    ctx.beginPath();
    ctx.arc(knotX, ropeY, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff7d0';
    ctx.lineWidth = 2;
    ctx.stroke();
    const drawTeam = (t) => {
      const ids = players.filter((p) => mg.teams && mg.teams[p.id] === t).map((p) => p.id);
      if (!ids.length) return;
      const own = t === team;
      const side = t === 0 ? -1 : 1;
      const r = own ? (ids.length > 4 ? 11 : 17) : 12;
      const spacing = r * 2.1;
      const base = own ? (t === 0 ? r + 26 : W - r - 26) : t === 0 ? W * 0.34 : W * 0.66;
      const dir = t === 0 ? -1 : 1;
      let ownXs = null;
      if (own) {
        ownXs = ids.map((_, i) => base + dir * i * spacing + ropeShift * 0.32);
        const minX = t === 0 ? r + 26 : W * 0.54;
        const maxX = t === 0 ? W * 0.46 : W - r - 26;
        const mn = Math.min(...ownXs);
        const mx = Math.max(...ownXs);
        let dx = 0;
        if (mn < minX) dx = minX - mn;
        if (mx + dx > maxX) dx -= mx + dx - maxX;
        ownXs = ownXs.map((x) => x + dx);
      }
      const ownLabels = [];
      ids.forEach((id, i) => {
        const rawX = own ? ownXs[i] : base + dir * i * (r * 2.05) + ropeShift * 0.3;
        const x = own ? rawX : clamp(rawX, r + 8, W - r - 8);
        const y = ropeY - r * 1.02;
        ctx.save();
        ctx.translate(x, y + r * 1.02);
        ctx.rotate(side * (0.12 + 0.04 * Math.sin(now / 150 + i)));
        ctx.translate(-x, -(y + r * 1.02));
        if (!own) ctx.globalAlpha = 0.45;
        bean(ctx, x, y, r, colorOf(api, id), { arms: 'wide', phase: now / 140 + i, look: side, noLegs: false, sweat: own, outline: id === meId ? '#ffd75e' : 'rgba(255,255,255,0.85)' });
        ctx.restore();
        if (own) ownLabels.push({ id, x });
      });
      ownLabels.forEach(({ id, x }, i) => {
        const p = playerOf(api, id);
        if (p) pill(ctx, p.name, x, ropeY - r * 2.25 - (i % 2 ? 16 : 0), { align: 'center', font: `800 ${ids.length > 4 ? 9 : 10}px ${FONT}`, h: 16, padX: 5, bg: id === meId ? 'rgba(255,215,94,0.85)' : 'rgba(5,8,22,0.62)', fg: id === meId ? '#1b1233' : '#f4f6ff' });
        if (id === meId) pill(ctx, 'TE', x, ropeY + 15, { align: 'center', font: `900 9px ${FONT}`, h: 15, padX: 5, bg: 'rgba(255,215,94,0.95)', fg: '#1b1233' });
      });
    };
    drawTeam(0);
    drawTeam(1);
    const lead = pos > 0.05;
    const pulls = d.teamPulls || [0, 0];
    pill(ctx, `${names[team]}`, 18, 26, { bg: colors[team] || '#333', fg: '#fff', border: 'rgba(255,255,255,0.4)', h: 24, font: `900 12px ${FONT}` });
    pill(ctx, `${pulls[team] || 0} húzás`, W - 18, 26, { align: 'right', fg: '#f4f6ff', bg: 'rgba(255,255,255,0.08)', h: 23, font: `800 11px ${FONT}` });
    const roundTxt = d.round ? `${d.round}/${d.rounds || mg.rounds || 5}. kör` : 'Kötélhúzás';
    pill(ctx, roundTxt, W / 2, 26, { align: 'center', h: 22, font: `800 11px ${FONT}`, bg: 'rgba(5,8,22,0.7)' });
    if (d && d.roundWins) pill(ctx, `${d.roundWins[0] || 0} : ${d.roundWins[1] || 0}`, W / 2, H - 20, { align: 'center', h: 22, font: `900 12px ${FONT}`, fg: '#ffd75e', bg: 'rgba(5,8,22,0.7)' });
    if (Math.abs(pos) > 0.85) pill(ctx, 'HÚZD!', W / 2, H * 0.38, { align: 'center', bg: 'rgba(255,91,110,0.85)', fg: '#fff', h: 24, font: `900 12px ${FONT}` });
    void lead;
  };

  drawers.bulb = function (ctx, W, H, mg, meId, api) {
    const snap = api.getSnap();
    const lanes = snap && snap.lanes;
    const lane = lanes ? lanes[meId] : null;
    const now = performance.now();
    if (!lane || !lanes) {
      waiting(ctx, W, H);
      return;
    }
    const st = api.getState();
    const players = ((st && st.players) || []).filter((p) => lanes[p.id]);
    ctx.fillStyle = 'rgba(8,13,32,0.78)';
    rr(ctx, 10, 10, W - 20, H - 20, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,215,94,0.22)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    const n = Math.max(1, players.length);
    const cols = n > 8 ? 2 : 1;
    const rows = Math.ceil(n / cols);
    const top = 44;
    const bottom = H - 16;
    const laneH = (bottom - top) / rows;
    const colGap = 10;
    const colTotalW = (W - 24 - colGap * (cols - 1)) / cols;
    players.forEach((p, i) => {
      const l = lanes[p.id];
      if (!l) return;
      const mine = p.id === meId;
      const ci = cols === 1 ? 0 : i < rows ? 0 : 1;
      const ri = cols === 1 ? i : i % rows;
      const laneX = 12 + ci * (colTotalW + colGap);
      const labelW = cols === 1 ? 70 : 50;
      const trackL = laneX + labelW + 6;
      const trackR = laneX + colTotalW - 8;
      const labelX = laneX + 4;
      const y = top + (ri + 0.5) * laneH;
      const col = colorOf(api, p.id);
      const r = Math.max(5.5, Math.min(cols === 1 ? (mine ? 13 : 11) : mine ? 10 : 8.5, laneH * 0.31));
      const px = trackL + (clamp(l.pos || 0, 0, 100) / 100) * (trackR - trackL);
      if (mine) {
        ctx.fillStyle = 'rgba(255,215,94,0.1)';
        rr(ctx, laneX, y - laneH / 2 + 2, colTotalW, laneH - 4, 10);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,215,94,0.4)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.13)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([3, 7]);
      ctx.beginPath();
      ctx.moveTo(trackL, y + 5);
      ctx.lineTo(trackR, y + 5);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(trackL, y + 5);
      ctx.lineTo(px, y + 5);
      ctx.stroke();
      ctx.globalAlpha = 1;
      const gl = ctx.createRadialGradient(trackR, y - 2, 1, trackR, y - 2, 11);
      gl.addColorStop(0, 'rgba(255,231,122,0.75)');
      gl.addColorStop(1, 'rgba(255,231,122,0)');
      ctx.fillStyle = gl;
      ctx.beginPath();
      ctx.arc(trackR, y - 2, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd75e';
      ctx.beginPath();
      ctx.arc(trackR, y - 2, 3, 0, Math.PI * 2);
      ctx.fill();
      if (l.stunned) drawBoo(ctx, px + 22, y - r - 16, Math.min(11, r), now);
      const bx = px + r * 0.95;
      const by = y - r * 0.45;
      const bg = ctx.createRadialGradient(bx, by, 1, bx, by, r * 1.3);
      bg.addColorStop(0, 'rgba(255,243,196,0.95)');
      bg.addColorStop(0.45, 'rgba(255,215,94,0.45)');
      bg.addColorStop(1, 'rgba(255,215,94,0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(bx, by, r * 1.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd75e';
      ctx.beginPath();
      ctx.arc(bx, by, Math.max(2.5, r * 0.34), 0, Math.PI * 2);
      ctx.fill();
      bean(ctx, px, y - 2, r, col, {
        phase: now / 90 + i,
        look: 1,
        happy: l.finished,
        dizzy: l.stunned,
        panic: !l.finished && !l.stunned,
        crown: l.finished,
        outline: mine ? '#ffd75e' : l.stunned ? '#b08cff' : 'rgba(255,255,255,0.88)',
      });
      if (cols === 2 || laneH >= 24) {
        const maxLen = cols === 2 ? (mine ? 5 : 7) : 8;
        const nm = p.name.length > maxLen ? `${p.name.slice(0, maxLen - 1)}…` : p.name;
        pill(ctx, mine ? `${nm} · TE` : nm, labelX, y - 1, {
          align: 'left',
          font: `800 ${cols === 2 ? 8 : mine ? 10 : 9}px ${FONT}`,
          h: cols === 2 ? 15 : mine ? 18 : 16,
          padX: cols === 2 ? 4 : 6,
          bg: mine ? 'rgba(255,215,94,0.92)' : 'rgba(5,8,22,0.62)',
          fg: mine ? '#1b1233' : '#f4f6ff',
        });
      } else if (mine) {
        pill(ctx, 'TE', labelX, y - 1, { align: 'left', font: `900 9px ${FONT}`, h: 15, padX: 5, bg: 'rgba(255,215,94,0.92)', fg: '#1b1233' });
      }
      if (l.finished) {
        ctx.fillStyle = '#ffd75e';
        ctx.font = `900 ${Math.max(9, Math.round(r * 0.9))}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('★', Math.min(W - 14, px + r + 8), y - r - 5);
      }
    });
    pill(ctx, `${Math.round(lane.pos || 0)}% · ${lane.punches || 0} ütés`, W - 16, 23, { align: 'right', font: `800 11px ${FONT}`, h: 21, bg: 'rgba(255,255,255,0.08)' });
    if (lane.stunned) pill(ctx, 'Kábult!', 16, 23, { bg: 'rgba(167,139,250,0.85)', fg: '#1b1233', h: 21, font: `900 11px ${FONT}` });
  };

  drawers.rocket = function (ctx, W, H, mg, meId, api) {
    const d = api.getRace();
    const team = mg.teams ? mg.teams[meId] : 0;
    const color = (mg.teamColors && mg.teamColors[team]) || '#4f78a8';
    const target = (d && d.target) || mg.target || 540;
    const val = d && d.game === 'rocket' && d.progress ? d.progress[team] || 0 : 0;
    const pct = clamp(val / target, 0, 1);
    const now = performance.now();
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#0b1230');
    sky.addColorStop(0.55, '#16235a');
    sky.addColorStop(1, '#26306b');
    ctx.fillStyle = sky;
    rr(ctx, 10, 10, W - 20, H - 20, 18);
    ctx.fill();
    for (let i = 0; i < 18; i++) {
      const sx = 18 + ((i * 67.3) % (W - 36));
      const sy = 16 + ((i * 39.7) % (H - 32));
      ctx.fillStyle = `rgba(255,255,255,${0.25 + 0.45 * Math.abs(Math.sin(now / 600 + i))})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,215,94,0.7)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.moveTo(24, 38);
    ctx.lineTo(W - 24, 38);
    ctx.stroke();
    ctx.setLineDash([]);
    const baseY = H - 34;
    const topY = 64;
    const ry = baseY - pct * (baseY - topY);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    rr(ctx, W / 2 - 30, H - 30, 60, 8, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,200,120,0.25)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const ty = ry + 30 + i * 16;
      if (ty < H - 30) {
        ctx.beginPath();
        ctx.moveTo(W / 2 - 9 - i * 2, ty);
        ctx.lineTo(W / 2, ty + 9);
        ctx.lineTo(W / 2 + 9 + i * 2, ty);
        ctx.stroke();
      }
    }
    drawRocket(ctx, W / 2, ry, 24, color, now / 60);
    pill(ctx, (mg.teamNames && mg.teamNames[team]) || 'Csapat', 18, 24, { bg: color, fg: '#fff', border: 'rgba(255,255,255,0.4)', h: 23, font: `900 12px ${FONT}` });
    pill(ctx, `${Math.round(val)} / ${target}`, W - 18, 24, { align: 'right', fg: '#f4f6ff', bg: 'rgba(255,255,255,0.08)', h: 23, font: `800 11px ${FONT}` });
  };

  drawers.relay = function (ctx, W, H, mg, meId, api) {
    const d = api.getRace();
    const team = mg.teams ? mg.teams[meId] : 0;
    const color = (mg.teamColors && mg.teamColors[team]) || '#4f78a8';
    const target = (d && d.target) || mg.target || 540;
    const prog = d && d.game === 'relay' && d.progress ? d.progress[team] || 0 : 0;
    const pct = clamp(prog / target, 0, 1);
    const now = performance.now();
    const y = H * 0.55;
    ctx.fillStyle = 'rgba(8,13,32,0.78)';
    rr(ctx, 10, 10, W - 20, H - 20, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.24;
    rr(ctx, 26, y - 27, W - 52, 54, 27);
    ctx.fill();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = color;
    rr(ctx, 26, y - 27, Math.max(10, (W - 52) * pct), 54, 27);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 9]);
    ctx.beginPath();
    ctx.moveTo(36, y + 10);
    ctx.lineTo(W - 36, y + 10);
    ctx.stroke();
    ctx.setLineDash([]);
    const leg = mg.legTaps || 45;
    for (let v = leg; v < target; v += leg) {
      const mx = 36 + (v / target) * (W - 82);
      ctx.fillStyle = '#ffd75e';
      ctx.save();
      ctx.translate(mx, y + 10);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-4, -4, 8, 8);
      ctx.restore();
    }
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? '#f4f6ff' : '#1b2145';
      ctx.fillRect(W - 42, y - 24 + i * 9, 7, 9);
      ctx.fillRect(W - 32, y - 24 + i * 9, 7, 9);
    }
    const rx = 44 + pct * (W - 96);
    const activeArr = d && d.active ? (Array.isArray(d.active) ? d.active : [d.active[0], d.active[1]]) : [];
    const activeId = activeArr[team];
    const activeP = activeId ? playerOf(api, activeId) : null;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 7]);
    ctx.beginPath();
    ctx.moveTo(40, y);
    ctx.lineTo(rx, y);
    ctx.stroke();
    ctx.setLineDash([]);
    if (activeId === meId) {
      const gl = ctx.createRadialGradient(rx, y - 4, 4, rx, y - 4, 34);
      gl.addColorStop(0, 'rgba(255,215,94,0.55)');
      gl.addColorStop(1, 'rgba(255,215,94,0)');
      ctx.fillStyle = gl;
      ctx.beginPath();
      ctx.arc(rx, y - 4, 34, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#ffd75e';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(rx + 12, y - 16);
    ctx.lineTo(rx + 26, y - 25);
    ctx.stroke();
    bean(ctx, rx, y - 12, 17, color, { phase: now / 75, look: 1, bob: -Math.abs(Math.sin(now / 75)) * 3, outline: activeId === meId ? '#ffd75e' : 'rgba(255,255,255,0.9)' });
    pill(ctx, (mg.teamNames && mg.teamNames[team]) || 'Csapat', 18, 24, { bg: color, fg: '#fff', border: 'rgba(255,255,255,0.4)', h: 23, font: `900 12px ${FONT}` });
    pill(ctx, `${Math.round(prog)} / ${target}`, W - 18, 24, { align: 'right', fg: '#f4f6ff', bg: 'rgba(255,255,255,0.08)', h: 23, font: `800 11px ${FONT}` });
    pill(ctx, activeId === meId ? 'Te futsz!' : activeP ? `${activeP.name} fut` : 'Váltás…', W / 2, H - 22, { align: 'center', h: 22, font: `800 11px ${FONT}`, bg: activeId === meId ? 'rgba(255,215,94,0.88)' : 'rgba(5,8,22,0.7)', fg: activeId === meId ? '#1b1233' : '#f4f6ff' });
  };

  drawers.heist = function (ctx, W, H, mg, meId, api) {
    const d = api.getHeist();
    const target = (d && d.target) || mg.target || 560;
    const solo = meId === mg.soloId;
    const color = solo ? mg.soloColor || '#c99a5b' : mg.hunterColor || '#4f78a8';
    const now = performance.now();
    const soloPct = clamp(((d && d.soloProgress) || 0) / target, 0, 1);
    const gangPct = clamp(((d && d.gangProgress) || 0) / target, 0, 1);
    ctx.fillStyle = 'rgba(8,13,32,0.78)';
    rr(ctx, 10, 10, W - 20, H - 20, 18);
    ctx.fill();
    ctx.strokeStyle = solo ? 'rgba(201,154,91,0.4)' : 'rgba(255,91,110,0.4)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    const floorY = H - 34;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(18, floorY, W - 36, 3);
    if (solo) {
      const vx = W * 0.72;
      const vy = floorY - 58;
      ctx.fillStyle = 'rgba(201,154,91,0.16)';
      ctx.beginPath();
      ctx.arc(vx, vy, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(vx, vy, 30, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#f5d08e';
      ctx.lineWidth = 3;
      const spin = now / 900 + soloPct * 3;
      for (let i = 0; i < 4; i++) {
        const a = spin + (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(vx + Math.cos(a) * 9, vy + Math.sin(a) * 9);
        ctx.lineTo(vx + Math.cos(a) * 25, vy + Math.sin(a) * 25);
        ctx.stroke();
      }
      const tx = 44 + soloPct * (W * 0.5 - 44);
      const sackR = 10 + soloPct * 12;
      ctx.fillStyle = '#b9854d';
      ctx.beginPath();
      ctx.arc(tx - 22, floorY - sackR + 2, sackR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f5d08e';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#ffe27a';
      ctx.font = `900 ${Math.round(sackR)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$', tx - 22, floorY - sackR + 4);
      bean(ctx, tx, floorY - 22, 19, color, { mask: true, phase: now / 110, look: 1, arms: 'run', outline: 'rgba(255,255,255,0.9)' });
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = `rgba(255,226,122,${0.5 + 0.4 * Math.sin(now / 200 + i)})`;
        ctx.beginPath();
        ctx.arc(tx - 36 - i * 12, floorY - 8 - i * 5, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      pill(ctx, 'Tolvaj vagy', 18, 25, { bg: 'rgba(201,154,91,0.9)', fg: '#1b1233', h: 23, font: `900 12px ${FONT}` });
      pill(ctx, `${Math.floor((d && d.soloProgress) || 0)} / ${target}`, W - 18, 25, { align: 'right', fg: '#ffd75e', bg: 'rgba(255,255,255,0.08)', h: 23, font: `800 11px ${FONT}` });
    } else {
      const bx = 70 + gangPct * (W - 150);
      const by = 52;
      const beamA = now / 320 + gangPct * 6;
      ctx.save();
      ctx.globalAlpha = 0.28 + gangPct * 0.25;
      ctx.fillStyle = '#ff5b6e';
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(beamA) * 150, by + Math.sin(beamA) * 70 + 26);
      ctx.lineTo(bx + Math.cos(beamA + 0.35) * 150, by + Math.sin(beamA + 0.35) * 70 + 26);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#ff5b6e';
      ctx.beginPath();
      ctx.arc(bx, by, 13 + Math.sin(now / 90) * 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 2;
      ctx.stroke();
      const gx = W * 0.72 - gangPct * (W * 0.18) + Math.sin(now / 90) * 2;
      bean(ctx, gx, floorY - 22, 19, color, { hat: '#1d4ed8', phase: now / 85, look: -1, panic: true, outline: 'rgba(255,255,255,0.9)' });
      bean(ctx, gx + 36, floorY - 18, 14, color, { hat: '#1d4ed8', phase: now / 85 + 1, look: -1, outline: 'rgba(255,255,255,0.8)' });
      pill(ctx, 'Őr vagy', 18, 25, { bg: 'rgba(79,120,168,0.95)', fg: '#fff', h: 23, font: `900 12px ${FONT}` });
      pill(ctx, `${Math.floor((d && d.gangProgress) || 0)} / ${target}`, W - 18, 25, { align: 'right', fg: '#ffb3ba', bg: 'rgba(255,255,255,0.08)', h: 23, font: `800 11px ${FONT}` });
    }
  };

  drawers.potato = function (ctx, W, H, mg, meId, api) {
    const d = api.getPotato();
    const now = performance.now();
    const st = api.getState();
    const players = (st && st.players) || [];
    const holderId = d && d.holderId;
    const mine = holderId === meId;
    const maxLives = mg.startLives || 5;
    const lives = (d && d.lives) || {};
    const myLives = lives[meId] !== undefined ? lives[meId] : maxLives;
    const holder = holderId ? playerOf(api, holderId) : null;
    ctx.fillStyle = 'rgba(8,13,32,0.78)';
    rr(ctx, 10, 10, W - 20, H - 20, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,145,60,0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    const cx = W / 2;
    const cy = H * 0.54;
    const rx = Math.min(W * 0.34, 138);
    const ry = Math.min(H * 0.27, 58);
    const fx = cx;
    const fy = cy + 16;
    const fgl = ctx.createRadialGradient(fx, fy - 8, 4, fx, fy - 8, 56);
    fgl.addColorStop(0, 'rgba(255,170,70,0.5)');
    fgl.addColorStop(1, 'rgba(255,170,70,0)');
    ctx.fillStyle = fgl;
    ctx.beginPath();
    ctx.arc(fx, fy - 8, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7a4a26';
    ctx.save();
    ctx.translate(fx, fy + 8);
    ctx.rotate(-0.35);
    rr(ctx, -24, -4, 48, 8, 4);
    ctx.fill();
    ctx.rotate(0.7);
    rr(ctx, -24, -4, 48, 8, 4);
    ctx.fill();
    ctx.restore();
    for (let i = 0; i < 3; i++) {
      const fl = 0.75 + Math.sin(now / 90 + i) * 0.25;
      const gx = fx + (i - 1) * 8;
      ctx.fillStyle = i === 1 ? '#ffd75e' : '#ff8a3d';
      ctx.beginPath();
      ctx.moveTo(gx - 6, fy + 4);
      ctx.quadraticCurveTo(gx - 8, fy - 13 * fl, gx, fy - 24 * fl);
      ctx.quadraticCurveTo(gx + 8, fy - 13 * fl, gx + 6, fy + 4);
      ctx.closePath();
      ctx.fill();
    }
    const n = Math.max(1, players.length);
    const big = n > 8 ? 11 : 15;
    players.forEach((p, i) => {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / n;
      const x = cx + Math.cos(a) * rx;
      const y = cy + Math.sin(a) * ry;
      const isMe = p.id === meId;
      const isHolder = p.id === holderId;
      const r = isMe ? big + 2 : big;
      if (isMe) {
        ctx.fillStyle = 'rgba(255,215,94,0.16)';
        ctx.beginPath();
        ctx.arc(x, y, r + 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,215,94,0.95)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, r + 5.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (isHolder) {
        ctx.strokeStyle = 'rgba(255,91,110,0.9)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, r + 4.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      bean(ctx, x, y, r, colorOf(api, p.id), {
        panic: isHolder,
        look: 0,
        phase: now / (isHolder ? 90 : 200) + i,
        happy: !isHolder && !mine && !!holder,
        outline: isMe ? '#ffd75e' : isHolder ? '#ff5b6e' : 'rgba(255,255,255,0.85)',
      });
      if (isHolder) {
        const bx = x + (cx - x) * 0.34;
        const by = y + (cy - y) * 0.34 + 3;
        drawBomb(ctx, bx, by, n > 8 ? 10 : 13, now);
      }
      const nm = p.name.length > 8 ? `${p.name.slice(0, 7)}…` : p.name;
      const putAbove = Math.sin(a) <= 0.35;
      const ny = putAbove ? y - r - 12 : y + r + 12;
      const jitter = Math.cos(a) * (isMe ? 0 : 0);
      pill(ctx, isMe ? `${nm} · TE` : nm, x + jitter, ny, {
        align: 'center',
        font: `800 ${isMe ? 10 : 9}px ${FONT}`,
        h: isMe ? 18 : 16,
        padX: 5,
        bg: isMe ? 'rgba(255,215,94,0.92)' : isHolder ? 'rgba(255,91,110,0.8)' : 'rgba(5,8,22,0.62)',
        fg: isMe ? '#1b1233' : '#f4f6ff',
      });
    });
    for (let i = 0; i < maxLives; i++) heart(ctx, 22 + i * 17, 25, 6, i < myLives ? '#ff5b6e' : 'rgba(255,255,255,0.18)');
    if (mine) pill(ctx, 'Nálad a bomba!', W - 16, 25, { align: 'right', bg: 'rgba(255,91,110,0.9)', fg: '#fff', h: 22, font: `900 11px ${FONT}` });
    else if (holder) pill(ctx, `${holder.name} tartja`, W - 16, 25, { align: 'right', bg: 'rgba(5,8,22,0.75)', h: 21, font: `800 11px ${FONT}` });
    if (d && d.explosion) pill(ctx, 'BUMM!', fx, cy - 56, { align: 'center', bg: 'rgba(255,91,110,0.92)', fg: '#fff', h: 26, font: `900 14px ${FONT}` });
  };

  function mount(canvas, mg, meId, api) {
    const draw = drawers[mg.type];
    if (!draw) return null;
    const ctx = canvas.getContext('2d');
    let alive = true;
    let raf = 0;
    function frame() {
      if (!alive) return;
      raf = requestAnimationFrame(frame);
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.round(rect.width * dpr);
      const h = Math.round(rect.height * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, rect.width, rect.height);
      try {
        draw(ctx, rect.width, rect.height, mg, meId, api);
      } catch (_) {
        // keep the arena view safe
      }
    }
    raf = requestAnimationFrame(frame);
    return function () {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }

  root.PMPhoneArena = {
    mount,
    supports: function (type) {
      return !!drawers[type];
    },
  };
})(window);
