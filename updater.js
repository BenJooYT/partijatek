'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');
const yauzl = require('yauzl');

const DEFAULT_API_URL = 'https://api.github.com/repos/BenJooYT/partijatek/releases/latest';
const META_TIMEOUT_MS = 5000;
const DOWNLOAD_TIMEOUT_MS = 180000;

function parseVersion(v) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(String(v || '').trim());
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function compareVersions(a, b) {
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  }
  return 0;
}

function detectPlatformTag() {
  if (process.env.PARTIJATEK_PLATFORM_TAG) return process.env.PARTIJATEK_PLATFORM_TAG;
  const p = process.platform;
  const a = process.arch;
  if (p === 'win32' && a === 'x64') return 'win-x64';
  if (p === 'linux' && a === 'x64') return 'linux-x64';
  if (p === 'linux' && a === 'arm64') return 'linux-arm64';
  if (p === 'darwin' && a === 'arm64') return 'macos-arm64';
  if (p === 'darwin' && a === 'x64') return 'macos-x64';
  return null;
}

function extractZip(zipPath, destDir) {
  return new Promise((resolve, reject) => {
    yauzl.open(zipPath, { lazyEntries: true }, (err, zipfile) => {
      if (err) {
        reject(err);
        return;
      }
      let pending = 0;
      let ended = false;
      let failed = false;
      const fail = (e) => {
        if (failed) return;
        failed = true;
        try {
          zipfile.close();
        } catch (_) {
          // ignore
        }
        reject(e);
      };
      const maybeDone = () => {
        if (ended && pending === 0 && !failed) resolve();
      };
      zipfile.on('error', fail);
      zipfile.on('end', () => {
        ended = true;
        maybeDone();
      });
      zipfile.on('entry', (entry) => {
        const name = entry.fileName.replace(/\\/g, '/');
        const parts = name.split('/').filter((p) => p && p !== '.');
        if (!parts.length || name.startsWith('/') || parts.includes('..')) {
          zipfile.readEntry();
          return;
        }
        if (name.endsWith('/')) {
          zipfile.readEntry();
          return;
        }
        const target = path.join(destDir, ...parts);
        try {
          fs.mkdirSync(path.dirname(target), { recursive: true });
        } catch (e) {
          fail(e);
          return;
        }
        zipfile.openReadStream(entry, (err2, stream) => {
          if (err2) {
            fail(err2);
            return;
          }
          pending += 1;
          const out = fs.createWriteStream(target);
          let done = false;
          const finish = (e) => {
            if (done) return;
            done = true;
            pending -= 1;
            if (e) {
              fail(e);
              return;
            }
            zipfile.readEntry();
            maybeDone();
          };
          stream.on('error', finish);
          out.on('error', finish);
          out.on('close', () => finish());
          stream.pipe(out);
        });
      });
      zipfile.readEntry();
    });
  });
}

function copyUpdateTree(srcDir, destDir) {
  const stack = [''];
  let copied = 0;
  while (stack.length) {
    const rel = stack.pop();
    const src = path.join(srcDir, rel);
    const entries = fs.readdirSync(src, { withFileTypes: true });
    for (const ent of entries) {
      const relChild = rel ? path.join(rel, ent.name) : ent.name;
      if (ent.isDirectory()) {
        stack.push(relChild);
        continue;
      }
      if (!ent.isFile()) continue;
      const relNorm = relChild.split(path.sep).join('/');
      if (relNorm === 'certs' || relNorm.startsWith('certs/')) continue;
      const target = path.join(destDir, relChild);
      if (relNorm.startsWith('runtime/') && fs.existsSync(target)) continue;
      fs.mkdirSync(path.dirname(target), { recursive: true });
      const tmp = `${target}.pmnew`;
      const srcFile = path.join(srcDir, relChild);
      fs.copyFileSync(srcFile, tmp);
      try {
        const mode = fs.statSync(srcFile).mode & 0o777;
        if (mode) fs.chmodSync(tmp, mode);
      } catch (_) {
        // ignore
      }
      try {
        fs.renameSync(tmp, target);
      } catch (e) {
        try {
          fs.unlinkSync(tmp);
        } catch (_) {
          // ignore
        }
        throw e;
      }
      copied += 1;
    }
  }
  return copied;
}

async function downloadFile(url, dest) {
  const res = await fetch(url, {
    redirect: 'follow',
    headers: { 'User-Agent': 'partijatek-updater' },
    signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
  });
  if (!res.ok || !res.body) throw new Error('HTTP ' + res.status);
  const hash = crypto.createHash('sha256');
  const body = Readable.fromWeb(res.body);
  body.on('data', (chunk) => hash.update(chunk));
  await pipeline(body, fs.createWriteStream(dest));
  return hash.digest('hex');
}

async function runStartupUpdate({ appDir, version }) {
  if (process.env.PARTIJATEK_UPDATED === '1') return 'continue';
  if (process.env.PARTIJATEK_NO_UPDATE === '1') return 'continue';
  if (fs.existsSync(path.join(appDir, '.git'))) return 'continue';
  const platformTag = detectPlatformTag();
  if (!platformTag) return 'continue';
  const local = parseVersion(version);
  if (!local) return 'continue';
  const apiUrl = process.env.PARTIJATEK_UPDATE_API || DEFAULT_API_URL;

  let release;
  try {
    const res = await fetch(apiUrl, {
      headers: { 'User-Agent': 'partijatek-updater', Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(META_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    release = await res.json();
  } catch (err) {
    const reason = err && err.name === 'TimeoutError' ? 'nincs válasz' : (err && err.message) || 'hiba';
    console.log(`  Frissítés-ellenőrzés kihagyva (${reason}).`);
    return 'continue';
  }

  const remote = parseVersion(release && release.tag_name);
  if (!remote) return 'continue';
  if (compareVersions(remote, local) <= 0) return 'continue';
  const tag = String(release.tag_name).trim();
  const assetName = `partijatek-host-${tag}-${platformTag}.zip`;
  const assets = Array.isArray(release.assets) ? release.assets : [];
  const asset = assets.find((a) => a && a.name === assetName);
  if (!asset || !asset.browser_download_url) {
    console.log(`  Új verzió érhető el (${tag}), de ehhez a rendszerhez nincs csomag – kihagyva.`);
    return 'continue';
  }

  console.log('');
  console.log(`  Új verzió érhető el: ${tag} (jelenlegi: v${version}) – automatikus frissítés...`);
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'partijatek-update-'));
  try {
    const zipPath = path.join(workDir, assetName);
    console.log('  Csomag letöltése...');
    const sha = await downloadFile(asset.browser_download_url, zipPath);
    if (typeof asset.digest === 'string' && asset.digest.startsWith('sha256:')) {
      const expected = asset.digest.slice(7).toLowerCase();
      if (expected !== sha.toLowerCase()) throw new Error('ellenőrző összeg eltérés');
    }
    const stagingDir = path.join(workDir, 'stage');
    fs.mkdirSync(stagingDir, { recursive: true });
    await extractZip(zipPath, stagingDir);
    const payloadDir = path.join(stagingDir, 'partijatek');
    if (!fs.existsSync(path.join(payloadDir, 'server.js'))) {
      throw new Error('hiányzó server.js a csomagban');
    }
    const newPkg = JSON.parse(fs.readFileSync(path.join(payloadDir, 'package.json'), 'utf8'));
    const newVer = parseVersion(newPkg.version);
    if (!newVer || compareVersions(newVer, remote) !== 0) {
      throw new Error('verzió eltérés a csomagban');
    }
    const copied = copyUpdateTree(payloadDir, appDir);
    console.log(`  Frissítés telepítve (${copied} fájl). Újraindulás...`);
    const child = spawn(process.execPath, [path.join(appDir, 'server.js')], {
      cwd: appDir,
      stdio: 'inherit',
      env: { ...process.env, PARTIJATEK_UPDATED: '1' },
    });
    child.on('exit', (code, signal) => {
      if (signal) process.kill(process.pid, signal);
      else process.exit(code ?? 0);
    });
    return 'restarting';
  } catch (err) {
    console.log(`  A frissítés nem sikerült (${err.message}); a jelenlegi verzió indul.`);
    return 'continue';
  } finally {
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch (_) {
      // ignore
    }
  }
}

module.exports = { runStartupUpdate, parseVersion, compareVersions, detectPlatformTag };
