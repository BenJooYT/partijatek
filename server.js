'use strict';

const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { Server } = require('socket.io');
const selfsigned = require('selfsigned');
const QRCode = require('qrcode');
const { Room } = require('./game');
const { runStartupUpdate } = require('./updater');
const pkg = require('./package.json');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const CERT_DIR = path.join(__dirname, 'certs');
const ROOM_KEEP_MS = 10 * 60 * 1000;

function getLocalIPs() {
  const out = [];
  const ifs = os.networkInterfaces();
  for (const name of Object.keys(ifs)) {
    for (const info of ifs[name] || []) {
      if ((info.family === 'IPv4' || info.family === 4) && !info.internal) {
        out.push(info.address);
      }
    }
  }
  return [...new Set(out)];
}

function isIP(s) {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(s);
}

function loadOrCreateCert(ips) {
  const sans = ['localhost', '127.0.0.1', ...ips];
  const metaPath = path.join(CERT_DIR, 'meta.json');
  const certPath = path.join(CERT_DIR, 'cert.pem');
  const keyPath = path.join(CERT_DIR, 'key.pem');
  try {
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    if (
      JSON.stringify(meta.sans) === JSON.stringify(sans) &&
      fs.existsSync(certPath) &&
      fs.existsSync(keyPath)
    ) {
      return {
        cert: fs.readFileSync(certPath),
        key: fs.readFileSync(keyPath),
      };
    }
  } catch (_) {
    // regenerate below
  }
  fs.mkdirSync(CERT_DIR, { recursive: true });
  const pems = selfsigned.generate(
    [{ name: 'commonName', value: 'partijatek.local' }],
    {
      days: 3650,
      keySize: 2048,
      algorithm: 'sha256',
      extensions: [
        {
          name: 'subjectAltName',
          altNames: sans.map((v) => (isIP(v) ? { type: 7, ip: v } : { type: 2, value: v })),
        },
      ],
    }
  );
  fs.writeFileSync(certPath, pems.cert);
  fs.writeFileSync(keyPath, pems.private);
  fs.writeFileSync(metaPath, JSON.stringify({ sans }));
  return { cert: pems.cert, key: pems.private };
}

const PUBLIC_FILES = {
  '/': ['host.html', 'text/html; charset=utf-8'],
  '/host.html': ['host.html', 'text/html; charset=utf-8'],
  '/play': ['play.html', 'text/html; charset=utf-8'],
  '/play/': ['play.html', 'text/html; charset=utf-8'],
  '/play.html': ['play.html', 'text/html; charset=utf-8'],
  '/common.css': ['common.css', 'text/css; charset=utf-8'],
  '/host.css': ['host.css', 'text/css; charset=utf-8'],
  '/host.js': ['host.js', 'application/javascript; charset=utf-8'],
  '/sfx.js': ['sfx.js', 'application/javascript; charset=utf-8'],
  '/board-scene.js': ['board-scene.js', 'application/javascript; charset=utf-8'],
  '/board-scene.css': ['board-scene.css', 'text/css; charset=utf-8'],
  '/player.css': ['player.css', 'text/css; charset=utf-8'],
  '/player.js': ['player.js', 'application/javascript; charset=utf-8'],
  '/fullscreen.js': ['fullscreen.js', 'application/javascript; charset=utf-8'],
};

const qrCache = new Map();

async function handleQrRequest(req, res, url) {
  const text = String(url.searchParams.get('text') || '').trim();
  if (!text || text.length > 300) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Hibás QR kérés.');
    return;
  }
  let svg = qrCache.get(text);
  if (!svg) {
    svg = await QRCode.toString(text, {
      type: 'svg',
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 360,
      color: { dark: '#0b1026', light: '#ffffff' },
    });
    if (qrCache.size > 100) qrCache.clear();
    qrCache.set(text, svg);
  }
  res.writeHead(200, {
    'Content-Type': 'image/svg+xml; charset=utf-8',
    'Cache-Control': 'public, max-age=3600',
  });
  res.end(svg);
}

function handleRequest(req, res) {
  try {
    const url = new URL(req.url, 'https://localhost');
    if (url.pathname.startsWith('/socket.io/')) return;
    if (url.pathname === '/qr.svg') {
      handleQrRequest(req, res, url).catch((err) => {
        console.error('QR error:', err.message);
        try {
          res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('QR hiba');
        } catch (_) {
          // response already sent
        }
      });
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Nem támogatott metódus.');
      return;
    }
    if (url.pathname === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }
    const entry = PUBLIC_FILES[url.pathname];
    if (!entry) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Nincs ilyen oldal.');
      return;
    }
    const data = fs.readFileSync(path.join(PUBLIC_DIR, entry[0]));
    res.writeHead(200, {
      'Content-Type': entry[1],
      'Cache-Control': 'no-store',
    });
    if (req.method === 'HEAD') res.end();
    else res.end(data);
  } catch (err) {
    console.error('Request error:', err.message);
    try {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Szerverhiba');
    } catch (_) {
      // response already sent
    }
  }
}

const ips = getLocalIPs();
const playUrl = ips[0] ? `https://${ips[0]}:${PORT}/play` : '';
const { cert, key } = loadOrCreateCert(ips);
const server = https.createServer({ cert, key }, handleRequest);
const ioOptions = {
  serveClient: true,
  maxHttpBufferSize: 100000,
};
if (process.env.IO_PING_INTERVAL) ioOptions.pingInterval = Number(process.env.IO_PING_INTERVAL);
if (process.env.IO_PING_TIMEOUT) ioOptions.pingTimeout = Number(process.env.IO_PING_TIMEOUT);
const io = new Server(server, ioOptions);

const rooms = new Map();
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

function makeCode() {
  let code;
  do {
    code = Array.from({ length: 4 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');
  } while (rooms.has(code));
  return code;
}

function hostRoom(socket) {
  if (socket.data.role !== 'host') return null;
  const room = rooms.get(socket.data.code);
  if (!room || room.hostSocketId !== socket.id) return null;
  return room;
}

function playerContext(socket) {
  if (socket.data.role !== 'player') return null;
  const room = rooms.get(socket.data.code);
  if (!room) return null;
  return { room, playerId: socket.data.playerId };
}

io.on('connection', (socket) => {
  socket.on('host:create', (data = {}, ack) => {
    const code = makeCode();
    const hostToken = crypto.randomBytes(12).toString('hex');
    const room = new Room({ code, hostToken, io, rounds: data?.rounds });
    rooms.set(code, room);
    socket.data.role = 'host';
    socket.data.code = code;
    socket.join(room.roomName);
    room.hostSocketId = socket.id;
    room.hostConnected = true;
    if (typeof ack === 'function') ack({ ok: true, code, hostToken, playUrl });
    room.broadcast();
  });

  socket.on('host:resume', (data = {}, ack) => {
    const code = String(data?.code || '').toUpperCase();
    const room = rooms.get(code);
    if (!room || !data?.hostToken || room.hostToken !== data.hostToken) {
      if (typeof ack === 'function') ack({ ok: false });
      return;
    }
    socket.data.role = 'host';
    socket.data.code = code;
    socket.join(room.roomName);
    if (typeof ack === 'function') ack({ ok: true, code, playUrl });
    room.onHostConnect(socket.id);
  });

  socket.on('host:setRounds', (data = {}) => {
    const room = hostRoom(socket);
    if (room) room.setRounds(data?.rounds);
  });

  socket.on('host:start', () => {
    const room = hostRoom(socket);
    if (room) room.startGame();
  });

  socket.on('host:again', () => {
    const room = hostRoom(socket);
    if (room) room.backToLobby();
  });

  socket.on('player:join', (data = {}, ack) => {
    const code = String(data?.code || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      if (typeof ack === 'function') {
        ack({ ok: false, error: 'Nincs ilyen szobakód. Ellenőrizd a tévén látható kódot!' });
      }
      return;
    }
    const res = room.addPlayer({
      name: data?.name,
      colorIndex: data?.colorIndex,
      playerId: data?.playerId,
      socketId: socket.id,
    });
    if (!res.ok) {
      if (typeof ack === 'function') {
        const payload = { ok: false, error: res.error };
        if (res.code) payload.code = res.code;
        if (Array.isArray(res.takenColors)) payload.takenColors = res.takenColors;
        ack(payload);
      }
      return;
    }
    socket.data.role = 'player';
    socket.data.code = code;
    socket.data.playerId = res.player.id;
    socket.join(room.roomName);
    if (typeof ack === 'function') {
      ack({
        ok: true,
        code,
        playerId: res.player.id,
        colorIndex: res.player.colorIndex,
      });
    }
    room.broadcast();
  });

  socket.on('player:roll', (data = {}) => {
    const c = playerContext(socket);
    if (c) c.room.roll(c.playerId, data?.value);
  });

  socket.on('player:diceState', (data = {}) => {
    const c = playerContext(socket);
    if (c) c.room.relayDiceState(c.playerId, data);
  });

  socket.on('player:starChoice', (data = {}) => {
    const c = playerContext(socket);
    if (c) c.room.handleStarChoice(c.playerId, !!data?.buy);
  });

  socket.on('player:branch', (data = {}) => {
    const c = playerContext(socket);
    if (c) c.room.handleBranchChoice(c.playerId, data?.tile);
  });

  socket.on('player:shopBuy', (data = {}) => {
    const c = playerContext(socket);
    if (c) c.room.handleShopBuy(c.playerId, String(data?.itemId || ''));
  });

  socket.on('player:shopSkip', () => {
    const c = playerContext(socket);
    if (c) c.room.handleShopSkip(c.playerId);
  });

  socket.on('player:duelChoice', (data = {}) => {
    const c = playerContext(socket);
    if (c) c.room.handleDuelChoice(c.playerId, String(data?.choice || ''));
  });

  socket.on('player:useItem', (data = {}) => {
    const c = playerContext(socket);
    if (c) c.room.handleUseItem(c.playerId, String(data?.itemId || ''));
  });

  socket.on('player:trapChoice', (data = {}) => {
    const c = playerContext(socket);
    if (c) c.room.handleTrapChoice(c.playerId, !!data?.pay);
  });

  socket.on('player:modifierPick', (data = {}) => {
    const c = playerContext(socket);
    if (c) c.room.handleModifierPick(c.playerId, String(data?.cardId || ''));
  });

  socket.on('mg:tap', () => {
    const c = playerContext(socket);
    if (c) c.room.handleMgEvent(c.playerId, 'tap');
  });

  socket.on('mg:stop', (data = {}) => {
    const c = playerContext(socket);
    if (c) c.room.handleMgEvent(c.playerId, 'stop', data);
  });

  socket.on('mg:color', (data = {}) => {
    const c = playerContext(socket);
    if (c) c.room.handleMgEvent(c.playerId, 'color', data?.colorId);
  });

socket.on('mg:tilt', (data = {}) => {
  const c = playerContext(socket);
  if (c) c.room.handleMgEvent(c.playerId, 'tilt', data.value);
});
socket.on('mg:event', (data = {}) => {
  const c = playerContext(socket);
  if (c) c.room.handleMgEvent(c.playerId, String(data.kind || ''), data);
});

  socket.on('disconnect', () => {
    if (socket.data.role === 'host') {
      const room = rooms.get(socket.data.code);
      if (!room) return;
      room.onHostDisconnect(socket.id);
      if (room.cleanupTimer) clearTimeout(room.cleanupTimer);
      room.cleanupTimer = setTimeout(() => {
        if (!room.hostConnected) {
          room.destroy();
          rooms.delete(room.code);
        }
      }, ROOM_KEEP_MS);
    } else if (socket.data.role === 'player') {
      const room = rooms.get(socket.data.code);
      if (room) room.onPlayerDisconnect(socket.data.playerId, socket.id);
    }
  });
});

async function main() {
  const updateState = await runStartupUpdate({ appDir: __dirname, version: pkg.version });
  if (updateState === 'restarting') return;
  server.listen(PORT, '0.0.0.0', () => {
    const first = ips[0] || 'localhost';
    console.log('');
    console.log(`  PartiMánia szerver fut! (v${pkg.version})`);
    console.log('  -------------------------------');
    console.log(`  TV (házigazda):   https://${first}:${PORT}/`);
    ips.forEach((ip) => {
      console.log(`  Telefonok:        https://${ip}:${PORT}/play`);
    });
    console.log('  -------------------------------');
    console.log('  A telefonokon egyszer engedélyezd a tanúsítvány figyelmeztetést:');
    console.log('  Speciális / Haladó → Tovább a(z) oldalra (nem biztonságos)');
    console.log('');
  });
}

main();
