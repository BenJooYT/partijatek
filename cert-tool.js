#!/usr/bin/env node
'use strict';
/*
 * Let's Encrypt (ACME v2, DNS-01) tanúsítvány segédeszköz a PartiMániához.
 *
 * Manuális mód (GoDaddy DNS-beállítás a böngészőben):
 *   node cert-tool.js --domain partijatek.edr-mc.com --begin
 *   ...TXT rekord felvétele a GoDaddy DNS-ben...
 *   node cert-tool.js --finish
 *
 * Automatikus mód GoDaddy API kulccsal (megújítás is):
 *   GODADDY_API_KEY=... GODADDY_API_SECRET=... \
 *     node cert-tool.js --domain partijatek.edr-mc.com --zone edr-mc.com --provider godaddy
 *   GODADDY_API_KEY=... GODADDY_API_SECRET=... node cert-tool.js --renew-if-due --provider godaddy
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const dns = require('dns').promises;
const forge = require('node-forge');

const CERT_DIR = path.join(__dirname, 'certs');
const ACCOUNT_KEY_PATH = path.join(CERT_DIR, 'acme-account-key.pem');
const STATE_PATH = path.join(CERT_DIR, 'acme-state.json');
const CERT_PATH = path.join(CERT_DIR, 'custom-cert.pem');
const KEY_PATH = path.join(CERT_DIR, 'custom-key.pem');
const META_PATH = path.join(CERT_DIR, 'custom-meta.json');

const argv = process.argv.slice(2);
function arg(name, fallback) {
  const i = argv.indexOf('--' + name);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : fallback;
}
function flag(name) {
  return argv.includes('--' + name);
}
function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
function b64url(data) {
  return Buffer.from(data).toString('base64url');
}

const DOMAIN = String(arg('domain', process.env.PUBLIC_HOST || 'partijatek.edr-mc.com')).toLowerCase();
const ZONE = String(arg('zone', process.env.GODADDY_ZONE || 'edr-mc.com')).toLowerCase();
const PROVIDER = arg('provider', process.env.GODADDY_API_KEY && process.env.GODADDY_API_SECRET ? 'godaddy' : 'manual');
const EMAIL = arg('email', process.env.ACME_EMAIL || '');
const STAGING = flag('staging');
const WAIT_SEC = Number(arg('wait', '600'));
const RENEW_DAYS = Number(arg('renew-days', '30'));
const GODADDY_BASE = (process.env.GODADDY_API_BASE || 'https://api.godaddy.com').replace(/\/+$/, '');
const DIR_PROD = 'https://acme-v02.api.letsencrypt.org/directory';
const DIR_STAGING = 'https://acme-staging-v02.api.letsencrypt.org/directory';

let accountKey = null;
let JWK = null;
let THUMBPRINT = null;
let nonce = null;

function loadAccountKey() {
  if (accountKey) return accountKey;
  fs.mkdirSync(CERT_DIR, { recursive: true });
  if (fs.existsSync(ACCOUNT_KEY_PATH)) {
    accountKey = crypto.createPrivateKey(fs.readFileSync(ACCOUNT_KEY_PATH, 'utf8'));
  } else {
    const pair = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    accountKey = pair.privateKey;
    fs.writeFileSync(ACCOUNT_KEY_PATH, accountKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
    try {
      fs.chmodSync(ACCOUNT_KEY_PATH, 0o600);
    } catch (_) {}
  }
  const jwk = crypto.createPublicKey(accountKey).export({ format: 'jwk' });
  JWK = { crv: jwk.crv, kty: jwk.kty, x: jwk.x, y: jwk.y };
  THUMBPRINT = b64url(crypto.createHash('sha256').update(JSON.stringify(JWK)).digest());
  return accountKey;
}

async function getDirectory() {
  const url = STAGING ? DIR_STAGING : DIR_PROD;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Nem érhető el az ACME könyvtár (${res.status})`);
  return res.json();
}

async function nextNonce(dir) {
  if (nonce) {
    const n = nonce;
    nonce = null;
    return n;
  }
  const res = await fetch(dir.newNonce, { method: 'HEAD' });
  const n = res.headers.get('replay-nonce');
  if (!n) throw new Error('Nem kaptunk ACME nonce-t.');
  return n;
}

async function acme(dir, url, payload, opts = {}) {
  loadAccountKey();
  const n = await nextNonce(dir);
  const protectedHeader = {
    alg: 'ES256',
    nonce: n,
    url,
    ...(opts.kid ? { kid: opts.kid } : { jwk: JWK }),
  };
  const p64 = b64url(JSON.stringify(protectedHeader));
  const payload64 = payload === null ? '' : b64url(JSON.stringify(payload));
  const sig = crypto.sign('sha256', Buffer.from(`${p64}.${payload64}`), {
    key: accountKey,
    dsaEncoding: 'ieee-p1363',
  });
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/jose+json', Accept: opts.accept || 'application/json' },
    body: JSON.stringify({ protected: p64, payload: payload64, signature: b64url(sig) }),
  });
  const rn = res.headers.get('replay-nonce');
  if (rn) nonce = rn;
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch (_) {}
  if (!res.ok) {
    const detail = json && (json.detail || json.type) ? `${json.type || ''}: ${json.detail || ''}` : text.slice(0, 300);
    throw new Error(`ACME hiba (${res.status}) ${url}: ${detail}`);
  }
  return { res, json, text };
}

async function getAccount(dir) {
  const { res } = await acme(dir, dir.newAccount, {
    termsOfServiceAgreed: true,
    ...(EMAIL ? { contact: ['mailto:' + EMAIL] } : {}),
  });
  const kid = res.headers.get('location');
  if (!kid) throw new Error('Az ACME fiók URL-je hiányzik.');
  return kid;
}

async function createOrder(dir, kid) {
  const { res, json: order } = await acme(
    dir,
    dir.newOrder,
    { identifiers: [{ type: 'dns', value: DOMAIN }] },
    { kid }
  );
  const orderUrl = res.headers.get('location');
  if (!orderUrl) throw new Error('Az ACME megrendelés URL-je hiányzik.');
  const authzs = [];
  for (const authzUrl of order.authorizations || []) {
    const { json: authz } = await acme(dir, authzUrl, null, { kid });
    const challenge = (authz.challenges || []).find((c) => c.type === 'dns-01');
    if (!challenge) throw new Error('A szerver nem kínál dns-01 kihívást.');
    const keyAuth = `${challenge.token}.${THUMBPRINT}`;
    const txtValue = b64url(crypto.createHash('sha256').update(keyAuth).digest());
    authzs.push({
      authzUrl,
      challengeUrl: challenge.url,
      status: authz.status,
      txtValue,
      recordName: `_acme-challenge.${DOMAIN}`,
    });
  }
  return {
    version: 1,
    directoryUrl: STAGING ? DIR_STAGING : DIR_PROD,
    staging: STAGING,
    domain: DOMAIN,
    kid,
    orderUrl,
    finalizeUrl: order.finalize,
    authzs,
  };
}

function writeState(state) {
  fs.mkdirSync(CERT_DIR, { recursive: true });
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2), { mode: 0o600 });
}
function readState() {
  if (!fs.existsSync(STATE_PATH)) {
    throw new Error('Nincs mentett ACME állapot. Először futtasd: node cert-tool.js --begin');
  }
  return JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
}

async function txtVisible(recordName, value) {
  try {
    const rows = await dns.resolveTxt(recordName);
    if (rows.some((parts) => parts.join('').includes(value))) return true;
  } catch (_) {}
  for (const url of [
    `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(recordName)}&type=TXT`,
    `https://dns.google/resolve?name=${encodeURIComponent(recordName)}&type=TXT`,
  ]) {
    try {
      const res = await fetch(url, { headers: { Accept: 'application/dns-json' }, signal: AbortSignal.timeout(8000) });
      if (!res.ok) continue;
      const json = await res.json();
      const answers = (json.Answer || []).map((a) =>
        String(a.data || '')
          .replace(/^"|"$/g, '')
          .replace(/\\"/g, '')
      );
      if (answers.some((a) => a.includes(value))) return true;
    } catch (_) {}
  }
  return false;
}

async function waitForTxt(recordName, value, maxSeconds) {
  const deadline = Date.now() + maxSeconds * 1000;
  let lastNotice = 0;
  for (;;) {
    if (await txtVisible(recordName, value)) return;
    if (Date.now() >= deadline) {
      throw new Error(
        `A TXT rekord (${recordName}) nem jelent meg ${maxSeconds} mp-en belül. Ellenőrizd a GoDaddy DNS-t, majd futtasd újra a --finish parancsot.`
      );
    }
    if (Date.now() - lastNotice > 15000) {
      lastNotice = Date.now();
      console.log(`  Várakozás a DNS TXT rekordra: ${recordName} ...`);
    }
    await sleep(4000);
  }
}

function makeCsr(domain) {
  const keys = forge.pki.rsa.generateKeyPair(2048);
  const csr = forge.pki.createCertificationRequest();
  csr.publicKey = keys.publicKey;
  csr.setSubject([{ name: 'commonName', value: domain }]);
  csr.sign(keys.privateKey, forge.md.sha256.create());
  const der = forge.asn1.toDer(forge.pki.certificationRequestToAsn1(csr)).getBytes();
  return { csrB64: Buffer.from(der, 'binary').toString('base64url'), keyPem: forge.pki.privateKeyToPem(keys.privateKey) };
}

async function finishState(state, opts = {}) {
  const dir = await fetch(state.directoryUrl).then((r) => r.json());
  const kid = state.kid || (await getAccount(dir));
  for (const authz of state.authzs) {
    if (authz.status === 'valid') continue;
    if (!opts.skipDnsWait) {
      await waitForTxt(authz.recordName, authz.txtValue, WAIT_SEC);
    }
    await acme(dir, authz.challengeUrl, {}, { kid });
    let current = null;
    const deadline = Date.now() + 60000;
    for (;;) {
      const { json } = await acme(dir, authz.authzUrl, null, { kid });
      current = json;
      if (current.status === 'valid') break;
      if (current.status === 'invalid') {
        const errs = (current.challenges || [])
          .flatMap((c) => (c.error ? [`${c.type}: ${c.error.detail || c.error.type}`] : []))
          .join('; ');
        throw new Error(`Az ACME ellenőrzés sikertelen: ${errs || 'ismeretlen hiba'}`);
      }
      if (Date.now() > deadline) throw new Error('Időtúllépés az ACME ellenőrzésre várva.');
      await sleep(2500);
    }
  }
  const { csrB64, keyPem } = makeCsr(state.domain);
  await acme(dir, state.finalizeUrl, { csr: csrB64 }, { kid });
  let order = null;
  const deadline = Date.now() + 60000;
  for (;;) {
    const { json } = await acme(dir, state.orderUrl, null, { kid });
    order = json;
    if (order.status === 'valid') break;
    if (order.status === 'invalid') {
      throw new Error(`A tanúsítvány kiállítása sikertelen: ${order.error ? order.error.detail || order.error.type : 'ismeretlen hiba'}`);
    }
    if (Date.now() > deadline) throw new Error('Időtúllépés a tanúsítvány kiállítására várva.');
    await sleep(2500);
  }
  const certRes = await acme(dir, order.certificate, null, {
    kid,
    accept: 'application/pem-certificate-chain',
  });
  const certPem = certRes.text;
  const leaf = new crypto.X509Certificate(certPem);
  fs.mkdirSync(CERT_DIR, { recursive: true });
  fs.writeFileSync(CERT_PATH, certPem, { mode: 0o644 });
  fs.writeFileSync(KEY_PATH, keyPem, { mode: 0o600 });
  try {
    fs.chmodSync(KEY_PATH, 0o600);
  } catch (_) {}
  const meta = {
    domain: state.domain,
    environment: state.staging ? 'staging' : 'production',
    issuedAt: new Date().toISOString(),
    validFrom: new Date(leaf.validFrom).toISOString(),
    validTo: new Date(leaf.validTo).toISOString(),
    subject: leaf.subject.replace(/\n/g, ' / '),
    san: leaf.subjectAltName,
  };
  fs.writeFileSync(META_PATH, JSON.stringify(meta, null, 2), { mode: 0o644 });
  try {
    fs.unlinkSync(STATE_PATH);
  } catch (_) {}
  console.log('');
  console.log(`Kész! A tanúsítvány elmentve: ${CERT_PATH}`);
  console.log(`Kulcs: ${KEY_PATH}`);
  console.log(`Tárgy: ${meta.subject}`);
  console.log(`SAN: ${meta.san}`);
  console.log(`Érvényes eddig: ${meta.validTo}`);
  console.log('');
  console.log('Indítsd a szervert így:');
  console.log(`  PUBLIC_URL=https://${state.domain}:${process.env.PORT || 3000} node server.js`);
}

function godaddyHeaders() {
  const key = process.env.GODADDY_API_KEY;
  const secret = process.env.GODADDY_API_SECRET;
  if (!key || !secret) throw new Error('Hiányzik a GODADDY_API_KEY / GODADDY_API_SECRET környezeti változó.');
  return { Authorization: `sso-key ${key}:${secret}`, 'Content-Type': 'application/json', Accept: 'application/json' };
}
function txtRecordPath(recordName) {
  const prefix = '_acme-challenge.';
  const hostPart = recordName.startsWith(prefix) ? recordName.slice(prefix.length) : recordName;
  const rel = hostPart === ZONE ? '@' : hostPart.endsWith('.' + ZONE) ? hostPart.slice(0, -(ZONE.length + 1)) : hostPart;
  return `${GODADDY_BASE}/v1/domains/${encodeURIComponent(ZONE)}/records/TXT/${encodeURIComponent(rel)}`;
}
async function godaddyGetTxt(url) {
  const res = await fetch(url, { headers: godaddyHeaders() });
  if (res.status === 404) return [];
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`GoDaddy API hiba (${res.status}): ${json && json.message ? json.message : 'ismeretlen'}`);
  return Array.isArray(json) ? json : [];
}
async function godaddyPutTxt(url, records) {
  const res = await fetch(url, { method: 'PUT', headers: godaddyHeaders(), body: JSON.stringify(records) });
  if (!res.ok) {
    const json = await res.json().catch(() => null);
    throw new Error(`GoDaddy API hiba (${res.status}): ${json && json.message ? json.message : 'ismeretlen'}`);
  }
}
async function godaddyDeleteTxt(url) {
  const res = await fetch(url, { method: 'DELETE', headers: godaddyHeaders() });
  if (!res.ok && res.status !== 404) {
    const json = await res.json().catch(() => null);
    throw new Error(`GoDaddy API hiba (${res.status}): ${json && json.message ? json.message : 'ismeretlen'}`);
  }
}

async function issueAuto() {
  if (PROVIDER !== 'godaddy') {
    throw new Error('Automatikus módhoz GoDaddy API kulcs kell (GODADDY_API_KEY, GODADDY_API_SECRET), vagy használd a --begin / --finish lépéseket.');
  }
  const dir = await getDirectory();
  const kid = await getAccount(dir);
  const state = await createOrder(dir, kid);
  writeState(state);
  const changed = [];
  try {
    for (const authz of state.authzs) {
      if (authz.status === 'valid') continue;
      const url = txtRecordPath(authz.recordName);
      const existing = await godaddyGetTxt(url);
      changed.push({ url, existing });
      await godaddyPutTxt(url, [...existing, { data: authz.txtValue, ttl: 600 }]);
      console.log(`GoDaddy TXT rekord beállítva: ${authz.recordName} = ${authz.txtValue}`);
    }
    await finishState(state);
  } finally {
    for (const ch of changed.reverse()) {
      try {
        if (ch.existing.length) await godaddyPutTxt(ch.url, ch.existing);
        else await godaddyDeleteTxt(ch.url);
      } catch (err) {
        console.error(`Figyelem: a TXT rekord takarítása nem sikerült: ${err.message}`);
      }
    }
  }
}

function certDaysLeft() {
  try {
    const leaf = new crypto.X509Certificate(fs.readFileSync(CERT_PATH));
    return Math.floor((new Date(leaf.validTo).getTime() - Date.now()) / 86400000);
  } catch (_) {
    return -1;
  }
}

async function main() {
  if (flag('check')) {
    const days = certDaysLeft();
    if (days < 0) console.log('Nincs érvényes egyéni tanúsítvány (certs/custom-cert.pem).');
    else console.log(`Az egyéni tanúsítvány még ${days} napig érvényes.`);
    return;
  }
  if (flag('finish')) {
    const state = readState();
    await finishState(state);
    return;
  }
  if (flag('begin')) {
    const dir = await getDirectory();
    const kid = await getAccount(dir);
    const state = await createOrder(dir, kid);
    writeState(state);
    console.log('');
    console.log('Add hozzá ezt a DNS TXT rekordot a GoDaddy DNS-kezelőjében:');
    for (const authz of state.authzs) {
      console.log(`  Típus: TXT`);
      console.log(`  Név / Host: ${authz.recordName.replace('.' + ZONE, '')}   (teljes név: ${authz.recordName})`);
      console.log(`  Érték: ${authz.txtValue}`);
      console.log(`  TTL: 600`);
    }
    console.log('');
    console.log('Ha kész, futtasd:');
    console.log(`  node cert-tool.js --finish${STAGING ? ' --staging' : ''}`);
    console.log('(A --finish megvárja, amíg a TXT rekord megjelenik a DNS-ben.)');
    return;
  }
  if (flag('renew-if-due')) {
    const days = certDaysLeft();
    if (days > RENEW_DAYS) {
      console.log(`A tanúsítvány még ${days} napig érvényes – nincs megújítás.`);
      return;
    }
    console.log(`A tanúsítvány ${days < 0 ? 'hiányzik' : `még csak ${days} napig érvényes`} – megújítás...`);
    await issueAuto();
    return;
  }
  if (PROVIDER === 'godaddy') {
    await issueAuto();
    return;
  }
  throw new Error(
    'Válassz módot: --begin (TXT rekord kiírása), --finish (befejezés a TXT rekord felvétele után), vagy --provider godaddy API kulccsal.'
  );
}

main().catch((err) => {
  console.error('Hiba:', err.message);
  process.exit(1);
});
