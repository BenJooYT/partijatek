'use strict';

const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn } = require('child_process');
const forge = require('node-forge');
const { Server } = require('socket.io');
const QRCode = require('qrcode');
const { Room } = require('./game');
const { runStartupUpdate, startBackgroundUpdater, spawnUpdatedServer } = require('./updater');
const pkg = require('./package.json');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/+$/, '');
const TRUST_PORT =
  process.env.TRUST_PORT === '0' ? 0 : Number(process.env.TRUST_PORT) || (PORT < 65535 ? PORT + 1 : 0);
const PUBLIC_DIR = path.join(__dirname, 'public');
const CERT_DIR = path.join(__dirname, 'certs');
const ROOM_KEEP_MS = 10 * 60 * 1000;
const CA_VERSION = 3;
const LEAF_DAYS = 397;
let certBundle = null;

function localIpScore(ip, iface) {
  const parts = String(ip).split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return -1;
  if (parts[0] === 169 && parts[1] === 254) return -1;
  let score = 0;
  if (parts[0] === 192 && parts[1] === 168) score += 100;
  else if (parts[0] === 10) score += 70;
  else if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) score += 60;
  else if (parts[0] === 127) score -= 100;
  else score += 10;
  const name = String(iface || '').toLowerCase();
  if (/^(wl|wlan|wifi|wi-fi|en|eth|eno|ens|enp)/.test(name)) score += 25;
  if (/^(rmnet|r_rmnet|ccmni|pdp|wwan|usb|rndis)/.test(name)) score -= 35;
  if (/(docker|veth|br-|virbr|vmnet|vboxnet|tun|tap|wg|tailscale|utun|zt|ppp|dummy|awdl|llw|bridge)/.test(name)) score -= 50;
  return score;
}

function getLocalIPs() {
  const candidates = [];
  const fallback = [];
  const ifs = os.networkInterfaces();
  for (const name of Object.keys(ifs)) {
    for (const info of ifs[name] || []) {
      if ((info.family === 'IPv4' || info.family === 4) && !info.internal) {
        fallback.push(info.address);
        const score = localIpScore(info.address, name);
        if (score >= 0) candidates.push({ ip: info.address, score });
      }
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  const out = [...new Set(candidates.map((c) => c.ip))];
  return out.length ? out : [...new Set(fallback)];
}

function isIP(s) {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(s);
}

function buildSans(ips) {
  const host = String(os.hostname() || '')
    .toLowerCase()
    .replace(/[^a-z0-9.-]/g, '');
  const sans = ['localhost', '127.0.0.1', 'partijatek.local'];
  if (host && host !== 'localhost' && !sans.includes(host)) sans.push(host);
  if (host && host !== 'localhost' && !host.endsWith('.local') && !sans.includes(host + '.local')) {
    sans.push(host + '.local');
  }
  for (const ip of [...ips].sort()) if (!sans.includes(ip)) sans.push(ip);
  return sans;
}

function writeCertFile(filePath, data, mode) {
  fs.writeFileSync(filePath, data, { mode });
  try {
    fs.chmodSync(filePath, mode);
  } catch (_) {
    // Windows may ignore POSIX modes
  }
}

function readTextFile(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch (_) {
    return '';
  }
}

function parseCert(pem) {
  try {
    return new crypto.X509Certificate(pem);
  } catch (_) {
    return null;
  }
}

function randomSerial() {
  return '01' + forge.util.bytesToHex(forge.random.getBytesSync(15));
}

function createCA() {
  const keys = forge.pki.rsa.generateKeyPair(2048);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = randomSerial();
  cert.validity.notBefore = new Date(Date.now() - 24 * 60 * 60 * 1000);
  cert.validity.notAfter = new Date();
  cert.validity.notAfter.setFullYear(cert.validity.notAfter.getFullYear() + 10);
  const attrs = [
    { name: 'commonName', value: 'PartiMania Local CA' },
    { name: 'organizationName', value: 'PartiMania' },
    { shortName: 'OU', value: 'Local LAN CA' },
  ];
  cert.setSubject(attrs);
  cert.setIssuer(attrs);
  cert.setExtensions([
    { name: 'basicConstraints', cA: true, critical: true, pathLenConstraint: 0 },
    { name: 'keyUsage', keyCertSign: true, cRLSign: true, digitalSignature: true, critical: true },
    { name: 'subjectKeyIdentifier' },
  ]);
  cert.sign(keys.privateKey, forge.md.sha256.create());
  return {
    certPem: forge.pki.certificateToPem(cert),
    keyPem: forge.pki.privateKeyToPem(keys.privateKey),
  };
}

function createLeaf(caCertPem, caKeyPem, sans) {
  const caCert = forge.pki.certificateFromPem(caCertPem);
  const caKey = forge.pki.privateKeyFromPem(caKeyPem);
  const keys = forge.pki.rsa.generateKeyPair(2048);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = randomSerial();
  const now = new Date();
  cert.validity.notBefore = new Date(now.getTime() - 60 * 60 * 1000);
  cert.validity.notAfter = new Date(now.getTime() + LEAF_DAYS * 24 * 60 * 60 * 1000);
  cert.setSubject([
    { name: 'commonName', value: 'PartiMania Local Server' },
    { name: 'organizationName', value: 'PartiMania' },
  ]);
  cert.setIssuer(caCert.subject.attributes);
  cert.setExtensions([
    { name: 'basicConstraints', cA: false, critical: true },
    { name: 'keyUsage', digitalSignature: true, keyEncipherment: true, critical: true },
    { name: 'extKeyUsage', serverAuth: true },
    {
      name: 'subjectAltName',
      altNames: sans.map((v) => (isIP(v) ? { type: 7, ip: v } : { type: 2, value: v })),
    },
    { name: 'subjectKeyIdentifier' },
  ]);
  cert.sign(caKey, forge.md.sha256.create());
  return {
    certPem: forge.pki.certificateToPem(cert),
    keyPem: forge.pki.privateKeyToPem(keys.privateKey),
  };
}

function leafIsUsable(certPem, caCertPem, minDays) {
  const leaf = parseCert(certPem);
  const ca = parseCert(caCertPem);
  if (!leaf || !ca) return false;
  try {
    if (!leaf.checkIssued(ca) || !leaf.verify(ca.publicKey)) return false;
  } catch (_) {
    return false;
  }
  const now = Date.now();
  if (new Date(leaf.validFrom).getTime() > now + 24 * 60 * 60 * 1000) return false;
  return new Date(leaf.validTo).getTime() > now + minDays * 24 * 60 * 60 * 1000;
}

function loadCustomCert() {
  const certPath = process.env.TLS_CERT || path.join(CERT_DIR, 'custom-cert.pem');
  const keyPath = process.env.TLS_KEY || path.join(CERT_DIR, 'custom-key.pem');
  if (!fs.existsSync(certPath) || !fs.existsSync(keyPath)) return null;
  const cert = fs.readFileSync(certPath, 'utf8');
  const key = fs.readFileSync(keyPath, 'utf8');
  const leaf = parseCert(cert);
  if (!leaf) throw new Error(`Érvénytelen egyéni tanúsítvány: ${certPath}`);
  let privateKey;
  try {
    privateKey = crypto.createPrivateKey(key);
  } catch (err) {
    throw new Error(`Érvénytelen egyéni kulcs (${keyPath}): ${err.message}`);
  }
  if (!leaf.checkPrivateKey(privateKey)) {
    throw new Error('Az egyéni tanúsítvány és a kulcs nem tartozik össze.');
  }
  const daysLeft = Math.floor((new Date(leaf.validTo).getTime() - Date.now()) / 86400000);
  return { cert, key, caCert: '', caFingerprint: '', custom: true, leaf, daysLeft };
}

function loadOrCreateCert(ips) {
  const sans = buildSans(ips);
  fs.mkdirSync(CERT_DIR, { recursive: true });
  const metaPath = path.join(CERT_DIR, 'meta.json');
  const caCertPath = path.join(CERT_DIR, 'ca.pem');
  const caCrtPath = path.join(CERT_DIR, 'ca.crt');
  const caKeyPath = path.join(CERT_DIR, 'ca-key.pem');
  const certPath = path.join(CERT_DIR, 'cert.pem');
  const keyPath = path.join(CERT_DIR, 'key.pem');

  let meta = {};
  try {
    meta = JSON.parse(readTextFile(metaPath) || '{}');
  } catch (_) {
    meta = {};
  }

  let caCertPem = readTextFile(caCertPath);
  let caKeyPem = readTextFile(caKeyPath);
  let caCert = caCertPem ? parseCert(caCertPem) : null;
  const caUsable =
    meta.caVersion === CA_VERSION &&
    caCert &&
    caCert.ca &&
    caCert.subject.includes('PartiMania Local CA') &&
    caKeyPem &&
    new Date(caCert.validTo).getTime() > Date.now() + 60 * 24 * 60 * 60 * 1000;
  if (!caUsable) {
    const ca = createCA();
    caCertPem = ca.certPem;
    caKeyPem = ca.keyPem;
    writeCertFile(caCertPath, caCertPem, 0o644);
    writeCertFile(caCrtPath, caCertPem, 0o644);
    writeCertFile(caKeyPath, caKeyPem, 0o600);
    meta = { caVersion: CA_VERSION };
  } else if (readTextFile(caCrtPath) !== caCertPem) {
    writeCertFile(caCrtPath, caCertPem, 0o644);
  }

  const caFingerprint = parseCert(caCertPem).fingerprint256;
  let certPem = readTextFile(certPath);
  let keyPem = readTextFile(keyPath);
  const leafUsable =
    meta.version === 2 &&
    meta.caFingerprint === caFingerprint &&
    JSON.stringify(meta.sans || []) === JSON.stringify(sans) &&
    certPem &&
    keyPem &&
    leafIsUsable(certPem, caCertPem, 14);
  if (!leafUsable) {
    const leaf = createLeaf(caCertPem, caKeyPem, sans);
    certPem = leaf.certPem;
    keyPem = leaf.keyPem;
    writeCertFile(certPath, certPem, 0o644);
    writeCertFile(keyPath, keyPem, 0o600);
  }

  const leafCert = parseCert(certPem);
  writeCertFile(
    metaPath,
    JSON.stringify(
      {
        version: 2,
        caVersion: CA_VERSION,
        caFingerprint,
        sans,
        leafExpiresAt: leafCert ? new Date(leafCert.validTo).toISOString() : null,
      },
      null,
      2
    ),
    0o644
  );
  return { cert: certPem, key: keyPem, caCert: caCertPem, caFingerprint };
}

function sendCaCert(req, res) {
  if (!certBundle.caCert) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Ez a szerver megbízható tanúsítványt használ, nincs szükség helyi CA telepítésére.');
    return;
  }
  const body = Buffer.from(certBundle.caCert, 'utf8');
  res.writeHead(200, {
    'Content-Type': 'application/x-x509-ca-cert',
    'Content-Disposition': 'attachment; filename="partijatek-ca.crt"',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
  });
  if (req.method === 'HEAD') res.end();
  else res.end(body);
}

function stableUuid(seed) {
  const h = crypto.createHash('sha256').update(seed).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

function xmlEsc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
}

function iosProfileXml() {
  const b64 = certBundle.caCert.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const fp = certBundle.caFingerprint;
  const caUuid = stableUuid('partijatek-ca-cert:' + fp);
  const profileUuid = stableUuid('partijatek-ca-profile:' + fp);
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>PayloadCertificateFileName</key>
      <string>PartiMania Local CA.crt</string>
      <key>PayloadDescription</key>
      <string>PartiMania helyi gyökér-tanúsítvány (csak helyi hálózat)</string>
      <key>PayloadDisplayName</key>
      <string>PartiMania Local CA</string>
      <key>PayloadIdentifier</key>
      <string>local.partijatek.ca.${xmlEsc(caUuid)}</string>
      <key>PayloadType</key>
      <string>com.apple.security.root</string>
      <key>PayloadUUID</key>
      <string>${caUuid}</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
      <key>PayloadContent</key>
      <data>${b64}</data>
    </dict>
  </array>
  <key>PayloadDescription</key>
  <string>PartiMania helyi tanúsítvány, a játék HTTPS oldalaihoz (csak a helyi hálózaton).</string>
  <key>PayloadDisplayName</key>
  <string>PartiMania Local CA</string>
  <key>PayloadIdentifier</key>
  <string>local.partijatek.profile.${xmlEsc(profileUuid)}</string>
  <key>PayloadOrganization</key>
  <string>PartiMania</string>
  <key>PayloadRemovalDisallowed</key>
  <false/>
  <key>PayloadType</key>
  <string>Configuration</string>
  <key>PayloadUUID</key>
  <string>${profileUuid}</string>
  <key>PayloadVersion</key>
  <integer>1</integer>
</dict>
</plist>
`;
}

function sendIosProfile(req, res) {
  const body = Buffer.from(iosProfileXml(), 'utf8');
  res.writeHead(200, {
    'Content-Type': 'application/x-apple-aspen-config; charset=utf-8',
    'Content-Disposition': 'attachment; filename="partijatek-ca.mobileconfig"',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
  });
  if (req.method === 'HEAD') res.end();
  else res.end(body);
}

function trustPageHtml(host, caFingerprint) {
  const safeHost = isIP(host) || /^[a-z0-9.-]+$/i.test(host) ? host : ips[0] || 'localhost';
  const playUrl = `${PUBLIC_URL || `https://${safeHost}:${PORT}`}/play`;
  const escHtml = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  return `<!DOCTYPE html>
<html lang="hu">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>PartiMánia, Tanúsítvány telepítése</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background: radial-gradient(ellipse at 50% 0%, #1a2350 0%, #0b1026 55%, #060916 100%); color: #f2f4ff; min-height: 100vh; padding: 24px 16px 40px; }
  main { max-width: 640px; margin: 0 auto; }
  h1 { font-size: clamp(26px, 6vw, 40px); margin: 0 0 6px; background: linear-gradient(100deg, #ffcb3d, #ff8a3d 45%, #ff4d8d); -webkit-background-clip: text; background-clip: text; color: transparent; }
  .sub { color: #a8b0d8; margin: 0 0 22px; line-height: 1.5; font-size: 16px; }
  .card { background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.14); border-radius: 18px; padding: 18px; margin-bottom: 16px; }
  .btn { display: block; text-align: center; text-decoration: none; font-weight: 800; font-size: 18px; padding: 15px 18px; border-radius: 14px; margin: 10px 0; }
  .btn-primary { background: linear-gradient(100deg, #ffcb3d, #ff8a3d); color: #241505; box-shadow: 0 8px 22px rgba(255,138,61,.3); }
  .btn-secondary { background: rgba(53,224,255,.12); border: 1px solid rgba(53,224,255,.45); color: #7fe9ff; }
  .tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
  .tab { background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.16); color: #dfe4ff; border-radius: 999px; padding: 8px 14px; font-weight: 700; font-size: 14px; cursor: pointer; }
  .tab.active { background: #ffcb3d; color: #241505; border-color: #ffcb3d; }
  .steps { display: none; margin: 0; padding-left: 22px; line-height: 1.6; font-size: 15px; }
  .steps.active { display: block; }
  .steps li { margin-bottom: 8px; }
  .steps code, .note code { background: rgba(0,0,0,.35); padding: 1px 5px; border-radius: 5px; font-size: 13px; }
  .note { color: #9aa3cc; font-size: 13px; line-height: 1.55; word-break: break-all; }
  .fp { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 11px; color: #7f89b8; }
  .links { text-align: center; color: #8e97c2; font-size: 13px; margin-top: 14px; }
  .links a { color: #7fe9ff; }
</style>
</head>
<body>
<main>
  <h1>PartiMánia</h1>
  <p class="sub">A játék HTTPS-t használ, hogy a telefonok giroszkópja és mozgásérzékelője működjön. Telepítsd egyszer ezt a helyi tanúsítványt az eszközön, utána a játék <b>figyelmeztetés nélkül</b> nyílik meg.</p>
  <div class="card">
    <a id="dl-btn" class="btn btn-primary" href="/ca.crt" download="partijatek-ca.crt">1. Tanúsítvány letöltése</a>
    <a class="btn btn-secondary" href="${escHtml(playUrl)}">2. Játék megnyitása</a>
    <div class="links">Játék címe: <a href="${escHtml(playUrl)}">${escHtml(playUrl)}</a></div>
  </div>
  <div class="card">
    <div class="tabs" id="tabs">
      <button class="tab" data-os="android">Android</button>
      <button class="tab" data-os="ios">iPhone / iPad</button>
      <button class="tab" data-os="windows">Windows</button>
      <button class="tab" data-os="macos">macOS</button>
      <button class="tab" data-os="linux">Linux / TV</button>
    </div>
    <ol class="steps" data-os="android">
      <li>Nyomd meg az <b>1. Tanúsítvány letöltése</b> gombot, a Chrome letölti a <code>partijatek-ca.crt</code> fájlt.</li>
      <li>Nyisd meg a Beállításokat: <b>Biztonság → Titkosítás és hitelesítő adatok → Tanúsítvány telepítése → CA-tanúsítvány</b> (gyártónként kicsit más a menü neve, pl. „CA certificate” / „Telepítés a tárolóból”).</li>
      <li>Válaszd ki a letöltött <code>partijatek-ca.crt</code> fájlt, és erősítsd meg a telepítést.</li>
      <li>Indítsd újra a Chrome-ot, majd nyomd meg a <b>2. Játék megnyitása</b> gombot.</li>
    </ol>
    <ol class="steps" data-os="ios">
      <li>Safari böngészőben nyomd meg az <b>1. Tanúsítvány telepítése</b> gombot, majd az „Engedélyezés” gombot a profil letöltéséhez.</li>
      <li>Beállítások → (felül) <b>Letöltött profil</b> → Telepítés → Telepítés (jelszó / Face ID).</li>
      <li>Beállítások → Általános → Névjegy → <b>Tanúsítványok megbízhatósági beállításai</b> → kapcsold be a teljes megbízhatóságot a „PartiMania Local CA” mellett. (Ezt az iOS csak kézzel engedi bekapcsolni.)</li>
      <li>Zárd be a Safarit, majd nyomd meg a <b>2. Játék megnyitása</b> gombot.</li>
    </ol>
    <ol class="steps" data-os="windows">
      <li>Töltsd le a tanúsítványt, vagy futtasd a csomagban lévő <code>trust-ca.bat</code> fájlt.</li>
      <li>Dupla klikk a <code>partijatek-ca.crt</code> fájlra → Tanúsítvány telepítése → <b>Helyi gép</b> → „A tanúsítvány tárolási helye” → <b>Megbízható legfelső szintű hitelesítésszolgáltatók</b> → Tovább → Befejezés.</li>
      <li>Indítsd újra a böngészőt, majd nyomd meg a <b>2. Játék megnyitása</b> gombot.</li>
    </ol>
    <ol class="steps" data-os="macos">
      <li>Töltsd le a tanúsítványt, majd nyisd meg a <code>partijatek-ca.crt</code> fájlt (Kulcsfőzés / hozzáférés).</li>
      <li>Kulcsfőzés → Rendszer → Tanúsítványok → dupla klikk a „PartiMania Local CA”-ra → <b>Mindig megbízható</b>.</li>
      <li>Indítsd újra a böngészőt, majd nyomd meg a <b>2. Játék megnyitása</b> gombot. (Parancssorból: <code>./trust-ca.sh</code>.)</li>
    </ol>
    <ol class="steps" data-os="linux">
      <li>Linuxon futtasd a csomagban lévő <code>./trust-ca.sh</code> szkriptet (Chrome-hoz <code>certutil</code> szükséges).</li>
      <li>Ha a TV / okostévé böngészője nem engedi a tanúsítvány telepítését, a gépeden futtasd a <code>trust-ca.bat</code> / <code>trust-ca.sh</code> fájlt, és onnan nyisd meg a játékot.</li>
      <li>Indítsd újra a böngészőt, majd nyomd meg a <b>2. Játék megnyitása</b> gombot.</li>
    </ol>
  </div>
  <p class="note">Ez a tanúsítvány csak a helyi hálózatra szól (a szerver IP-címei és a localhost), és a szerver gépén marad a <code>certs/</code> mappában. Csak a saját eszközeiden telepítsd.<br><span class="fp">CA SHA-256: ${escHtml(caFingerprint)}</span></p>
</main>
<script>
(function () {
  var ua = navigator.userAgent || '';
  var os = 'linux';
  if (/android/i.test(ua)) os = 'android';
  else if (/iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) os = 'ios';
  else if (/windows/i.test(ua)) os = 'windows';
  else if (/macintosh|mac os x/i.test(ua)) os = 'macos';
  function show(name) {
    document.querySelectorAll('.steps').forEach(function (el) { el.classList.toggle('active', el.dataset.os === name); });
    document.querySelectorAll('.tab').forEach(function (el) { el.classList.toggle('active', el.dataset.os === name); });
    var dl = document.getElementById('dl-btn');
    if (dl) {
      if (name === 'ios') {
        dl.setAttribute('href', '/ca.mobileconfig');
        dl.removeAttribute('download');
        dl.textContent = '1. Tanúsítvány telepítése';
      } else {
        dl.setAttribute('href', '/ca.crt');
        dl.setAttribute('download', 'partijatek-ca.crt');
        dl.textContent = '1. Tanúsítvány letöltése';
      }
    }
  }
  document.querySelectorAll('.tab').forEach(function (el) { el.addEventListener('click', function () { show(el.dataset.os); }); });
  show(os);
})();
</script>
</body>
</html>`;
}

function sendTrustPage(req, res) {
  if (!certBundle.caCert) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Ez a szerver megbízható tanúsítványt használ, nincs szükség helyi CA telepítésére.');
    return;
  }
  const hostHeader = String(req.headers.host || '').replace(/:\d+$/, '');
  const html = trustPageHtml(hostHeader, certBundle.caFingerprint);
  const body = Buffer.from(html, 'utf8');
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
  });
  if (req.method === 'HEAD') res.end();
  else res.end(body);
}

function handleTrustRequest(req, res) {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Nem támogatott metódus.');
      return;
    }
    if (url.pathname === '/ca.crt' || url.pathname === '/ca.pem') {
      sendCaCert(req, res);
      return;
    }
    if (url.pathname === '/ca.mobileconfig' || url.pathname === '/partijatek-ca.mobileconfig') {
      sendIosProfile(req, res);
      return;
    }
    if (url.pathname === '/trust' || url.pathname === '/trust/' || url.pathname === '/') {
      sendTrustPage(req, res);
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Nincs ilyen oldal.');
  } catch (err) {
    console.error('Trust request error:', err.message);
    try {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Szerverhiba');
    } catch (_) {
      // response already sent
    }
  }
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
  '/interp.js': ['interp.js', 'application/javascript; charset=utf-8'],
  '/d10.js': ['d10.js', 'application/javascript; charset=utf-8'],
  '/board-scene.js': ['board-scene.js', 'application/javascript; charset=utf-8'],
  '/board-scene.css': ['board-scene.css', 'text/css; charset=utf-8'],
  '/mg-scenes.js': ['mg-scenes.js', 'application/javascript; charset=utf-8'],
  '/mg-scenes.css': ['mg-scenes.css', 'text/css; charset=utf-8'],
  '/phone-arena.js': ['phone-arena.js', 'application/javascript; charset=utf-8'],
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

function renderHtmlPage(html) {
  const ver = encodeURIComponent(pkg.version);
  return html
    .replace(/__PM_VERSION__/g, pkg.version)
    .replace(/(<(?:script|link)\b[^>]*?(?:src|href)=")(\/(?:[a-z0-9-]+\.(?:js|css)))(?:\?[^"]*)?"/gi, (m, pre, asset) => `${pre}${asset}?v=${ver}"`);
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
    if (url.pathname === '/ca.crt' || url.pathname === '/ca.pem') {
      sendCaCert(req, res);
      return;
    }
    if (url.pathname === '/ca.mobileconfig' || url.pathname === '/partijatek-ca.mobileconfig') {
      sendIosProfile(req, res);
      return;
    }
    if (url.pathname === '/trust' || url.pathname === '/trust/') {
      sendTrustPage(req, res);
      return;
    }
    const entry = PUBLIC_FILES[url.pathname];
    if (!entry) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Nincs ilyen oldal.');
      return;
    }
    const isHtml = entry[0].endsWith('.html');
    let data = fs.readFileSync(path.join(PUBLIC_DIR, entry[0]));
    if (isHtml) data = Buffer.from(renderHtmlPage(data.toString('utf8')), 'utf8');
    res.writeHead(200, {
      'Content-Type': entry[1],
      'Cache-Control': 'no-store',
      'X-Partijatek-Version': pkg.version,
      'Permissions-Policy': 'accelerometer=(self), gyroscope=(self), magnetometer=(self)',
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
const customCert = loadCustomCert();
certBundle = customCert || loadOrCreateCert(ips);
const playUrl = PUBLIC_URL ? `${PUBLIC_URL}/play` : ips[0] ? `https://${ips[0]}:${PORT}/play` : '';
let trustUrl = '';
if (!certBundle.custom) {
  if (ips[0] && TRUST_PORT && TRUST_PORT !== PORT) trustUrl = `http://${ips[0]}:${TRUST_PORT}/trust`;
  else if (PUBLIC_URL) trustUrl = `${PUBLIC_URL}/trust`;
}
const server = https.createServer({ cert: certBundle.cert, key: certBundle.key }, handleRequest);
const trustServer = !certBundle.custom && TRUST_PORT && TRUST_PORT !== PORT ? http.createServer(handleTrustRequest) : null;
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

const WATCH_PREFIX = 'watch:';

function emitRoomColors(code) {
  const room = rooms.get(code);
  if (!room) return;
  io.to(WATCH_PREFIX + code).emit('room:colors', {
    code,
    takenColors: room.players.map((p) => p.colorIndex),
    full: room.players.length >= 12,
    phase: room.phase,
  });
}

function leaveWatchRooms(socket) {
  for (const rm of Array.from(socket.rooms || [])) {
    if (rm.startsWith(WATCH_PREFIX)) socket.leave(rm);
  }
}

io.on('connection', (socket) => {
  socket.emit('server:version', { version: pkg.version });
  socket.on('room:peek', (data = {}, ack) => {
    const code = String(data?.code || '').trim().toUpperCase();
    if (code.length !== 4) {
      leaveWatchRooms(socket);
      if (typeof ack === 'function') ack({ ok: false });
      return;
    }
    const room = rooms.get(code);
    if (!room) {
      leaveWatchRooms(socket);
      if (typeof ack === 'function') ack({ ok: false });
      return;
    }
    const watch = WATCH_PREFIX + code;
    for (const rm of Array.from(socket.rooms || [])) {
      if (rm.startsWith(WATCH_PREFIX) && rm !== watch) socket.leave(rm);
    }
    socket.join(watch);
    if (typeof ack === 'function') {
      ack({
        ok: true,
        code,
        takenColors: room.players.map((p) => p.colorIndex),
        full: room.players.length >= 12,
        phase: room.phase,
      });
    }
  });
  socket.on('host:create', (data = {}, ack) => {
    const code = makeCode();
    const hostToken = crypto.randomBytes(12).toString('hex');
    const room = new Room({ code, hostToken, io, rounds: data?.rounds, starGoal: data?.starGoal });
    rooms.set(code, room);
    socket.data.role = 'host';
    socket.data.code = code;
    socket.join(room.roomName);
    room.hostSocketId = socket.id;
    room.hostConnected = true;
    if (typeof ack === 'function') ack({ ok: true, code, hostToken, playUrl, trustUrl });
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
    if (typeof ack === 'function') ack({ ok: true, code, playUrl, trustUrl });
    room.onHostConnect(socket.id);
  });

  socket.on('host:setRounds', (data = {}) => {
    const room = hostRoom(socket);
    if (room) room.setRounds(data?.rounds);
  });

  socket.on('host:setStarGoal', (data = {}) => {
    const room = hostRoom(socket);
    if (room) room.setStarGoal(data?.starGoal);
  });

  socket.on('host:start', () => {
    const room = hostRoom(socket);
    if (room) room.startGame();
  });

  socket.on('host:again', () => {
    const room = hostRoom(socket);
    if (room) {
      room.backToLobby();
      emitRoomColors(room.code);
    }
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
    leaveWatchRooms(socket);
    if (typeof ack === 'function') {
      ack({
        ok: true,
        code,
        playerId: res.player.id,
        colorIndex: res.player.colorIndex,
      });
    }
    emitRoomColors(code);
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
          io.to(WATCH_PREFIX + room.code).emit('room:colors', { code: room.code, takenColors: [], full: false, closed: true });
          room.destroy();
          rooms.delete(room.code);
        }
      }, ROOM_KEEP_MS);
    } else if (socket.data.role === 'player') {
      const room = rooms.get(socket.data.code);
      if (room) {
        room.onPlayerDisconnect(socket.data.playerId, socket.id);
        emitRoomColors(room.code);
      }
    }
    leaveWatchRooms(socket);
  });
});

let updaterHandle = null;
let restartingForUpdate = false;

function openTvInBrowser(url) {
  if (process.env.PARTIJATEK_NO_OPEN === '1') return false;
  let cmd;
  let args;
  if (process.platform === 'win32') {
    cmd = 'cmd';
    args = ['/c', 'start', '', url];
  } else if (process.platform === 'darwin') {
    cmd = 'open';
    args = [url];
  } else {
    if (!process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) return false;
    cmd = 'xdg-open';
    args = [url];
  }
  let child;
  try {
    child = spawn(cmd, args, { stdio: 'ignore', detached: true, windowsHide: true });
  } catch (err) {
    console.log(`  A TV oldal automatikus megnyitása nem sikerült (${err.message}); nyisd meg kézzel: ${url}`);
    return false;
  }
  child.on('error', (err) => {
    console.log(`  A TV oldal automatikus megnyitása nem sikerült (${err.message}); nyisd meg kézzel: ${url}`);
  });
  child.unref();
  return true;
}

function shutdownForUpdate(info) {
  if (restartingForUpdate) return;
  restartingForUpdate = true;
  if (updaterHandle) {
    try {
      updaterHandle.stop();
    } catch (_) {
      // ignore
    }
    updaterHandle = null;
  }
  console.log('');
  console.log('  [frissítés] A szerver leállítása az újraindításhoz...');
  try {
    io.disconnectSockets(true);
  } catch (_) {
    // ignore
  }
  for (const room of rooms.values()) {
    try {
      room.destroy();
    } catch (_) {
      // ignore
    }
  }
  rooms.clear();
  const closeHttp = (srv) =>
    new Promise((resolve) => {
      if (!srv) {
        resolve();
        return;
      }
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolve();
      };
      try {
        srv.close(finish);
      } catch (_) {
        finish();
        return;
      }
      try {
        if (srv.closeAllConnections) srv.closeAllConnections();
      } catch (_) {
        // ignore
      }
      setTimeout(finish, 2000);
    });
  Promise.all([closeHttp(server), closeHttp(trustServer)]).then(() => {
    spawnUpdatedServer({
      appDir: __dirname,
      fromVersion: info && info.fromVersion ? info.fromVersion : pkg.version,
      toVersion: info && info.toVersion ? info.toVersion : pkg.version,
    });
  });
}

async function main() {
  const updateState = await runStartupUpdate({ appDir: __dirname, version: pkg.version });
  if (updateState === 'restarting') return;
  server.listen(PORT, '0.0.0.0', () => {
    if (trustServer) {
      trustServer.on('error', (err) => {
        console.error(`  Tanúsítvány-oldal nem indult a ${TRUST_PORT} porton: ${err.message}`);
      });
      trustServer.listen(TRUST_PORT, '0.0.0.0');
    }
    const first = ips[0] || 'localhost';
    const tvUrl = PUBLIC_URL ? `${PUBLIC_URL}/` : `https://${first}:${PORT}/`;
    console.log('');
    if (process.env.PARTIJATEK_UPDATED === '1' && process.env.PARTIJATEK_UPDATE_TO) {
      const fromVer = process.env.PARTIJATEK_UPDATE_FROM || '?';
      console.log(`  [frissítés] Frissítés alkalmazva: v${fromVer} → v${process.env.PARTIJATEK_UPDATE_TO}.`);
      console.log('  -------------------------------');
    }
    console.log(`  PartiMánia szerver fut! (v${pkg.version})`);
    console.log('  -------------------------------');
    if (PUBLIC_URL) {
      console.log(`  TV (házigazda):   ${PUBLIC_URL}/`);
      console.log(`  Telefonok:        ${playUrl}`);
    } else {
      console.log(`  TV (házigazda):   ${tvUrl}`);
      console.log(`  Telefonok:        https://${first}:${PORT}/play`);
      const others = ips.slice(1);
      if (others.length) {
        console.log(`  Egyéb címek:      ${others.map((ip) => `https://${ip}:${PORT}/play`).join('  ')}`);
      }
    }
    if (certBundle.custom) {
      const subj = certBundle.leaf.subject.replace(/\n/g, ' / ');
      const exp = new Date(certBundle.leaf.validTo).toISOString().slice(0, 10);
      console.log('  -------------------------------');
      console.log(`  Tanúsítvány: egyéni (${subj}), érvényes: ${exp} (${certBundle.daysLeft} nap)`);
    }
    if (trustUrl) {
      console.log('  -------------------------------');
      console.log(`  Tanúsítvány (első alkalom, egyszeri): ${trustUrl}`);
      console.log('  Nyisd meg ezt az oldalt a telefonon / TV-n, telepítsd a helyi CA-t,');
      console.log('  utána a játék figyelmeztetés nélkül nyílik meg. A TV-s lobbyban QR-kód is van hozzá.');
    }
    console.log('');
    if (openTvInBrowser(tvUrl)) {
      console.log(`  TV oldal megnyitása a böngészőben: ${tvUrl}`);
      console.log('');
    }
    updaterHandle = startBackgroundUpdater({
      appDir: __dirname,
      version: pkg.version,
      getBusyReason: () => {
        if (!rooms.size) return null;
        let active = 0;
        for (const room of rooms.values()) {
          if (room.phase && room.phase !== 'lobby') active += 1;
        }
        if (active) return `${active} aktív játék/szoba van folyamatban`;
        return `${rooms.size} nyitott szoba/lobby van még összekapcsolva`;
      },
      requestRestart: (info) => shutdownForUpdate(info),
    });
  });
}

main();
