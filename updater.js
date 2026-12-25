'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { Readable } = require('stream');
const yauzl = require('yauzl');

const DEFAULT_API_URL = 'https://api.github.com/repos/BenJooYT/partijatek/releases/latest';
const META_TIMEOUT_MS = 5000;
const DOWNLOAD_TIMEOUT_MS = 180000;
const DEFAULT_CHECK_INTERVAL_MS = 5 * 60 * 1000;
const PROGRESS_INTERVAL_MS = 800;
const RESTART_RETRY_MS = 15000;

function log(message) {
  console.log(`  [frissítés] ${message}`);
}

function formatBytes(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n < 0) return '?';
  if (n < 1024) return `${Math.round(n)} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = n / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i += 1;
  }
  return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} ${units[i]}`;
}

function formatDuration(seconds) {
  const n = Number(seconds);
  if (!Number.isFinite(n) || n < 0) return '?';
  if (n < 60) return `${Math.max(1, Math.round(n))} mp`;
  const mins = Math.floor(n / 60);
  const secs = Math.round(n % 60);
  return `${mins} perc ${secs} mp`;
}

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

function fetchLatestRelease(apiUrl) {
  return fetch(apiUrl, {
    headers: { 'User-Agent': 'partijatek-updater', Accept: 'application/vnd.github+json' },
    signal: AbortSignal.timeout(META_TIMEOUT_MS),
  }).then((res) => {
    if (!res.ok) throw new Error('GitHub HTTP ' + res.status);
    return res.json();
  });
}

function extractZip(zipPath, destDir, onProgress) {
  return new Promise((resolve, reject) => {
    yauzl.open(zipPath, { lazyEntries: true }, (err, zipfile) => {
      if (err) {
        reject(err);
        return;
      }
      let pending = 0;
      let ended = false;
      let failed = false;
      let processed = 0;
      const total = zipfile.entryCount || 0;
      const bump = () => {
        processed += 1;
        if (typeof onProgress === 'function') onProgress(processed, total);
      };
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
        if (!parts.length || name.startsWith('/') || parts.includes('..') || name.endsWith('/')) {
          bump();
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
            bump();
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

function listUpdateFiles(srcDir, destDir) {
  const files = [];
  let skipped = 0;
  const stack = [''];
  while (stack.length) {
    const rel = stack.pop();
    const entries = fs.readdirSync(path.join(srcDir, rel), { withFileTypes: true });
    for (const ent of entries) {
      const relChild = rel ? path.join(rel, ent.name) : ent.name;
      if (ent.isDirectory()) {
        stack.push(relChild);
        continue;
      }
      if (!ent.isFile()) continue;
      const relNorm = relChild.split(path.sep).join('/');
      if (relNorm === 'certs' || relNorm.startsWith('certs/')) {
        skipped += 1;
        continue;
      }
      const target = path.join(destDir, relChild);
      if (relNorm.startsWith('runtime/') && fs.existsSync(target)) {
        skipped += 1;
        continue;
      }
      files.push({ src: path.join(srcDir, relChild), target });
    }
  }
  return { files, skipped };
}

function copyUpdateTree(srcDir, destDir, onProgress) {
  const { files, skipped } = listUpdateFiles(srcDir, destDir);
  let copied = 0;
  for (const file of files) {
    fs.mkdirSync(path.dirname(file.target), { recursive: true });
    const tmp = `${file.target}.pmnew`;
    fs.copyFileSync(file.src, tmp);
    try {
      const mode = fs.statSync(file.src).mode & 0o777;
      if (mode) fs.chmodSync(tmp, mode);
    } catch (_) {
      // ignore
    }
    try {
      fs.renameSync(tmp, file.target);
    } catch (e) {
      try {
        fs.unlinkSync(tmp);
      } catch (_) {
        // ignore
      }
      throw e;
    }
    copied += 1;
    if (typeof onProgress === 'function') onProgress(copied, files.length);
  }
  return { copied, skipped };
}

async function downloadFile(url, dest) {
  const started = Date.now();
  let res;
  try {
    res = await fetch(url, {
      redirect: 'follow',
      headers: { 'User-Agent': 'partijatek-updater' },
      signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
    });
  } catch (err) {
    const reason = err && (err.name === 'TimeoutError' || err.name === 'AbortError') ? 'letöltési időtúllépés (180 mp)' : (err && err.message) || 'hálózati hiba';
    throw new Error(reason);
  }
  if (!res.ok || !res.body) throw new Error('HTTP ' + res.status);
  const total = Number(res.headers.get('content-length')) || 0;
  const hash = crypto.createHash('sha256');
  const out = fs.createWriteStream(dest);
  let received = 0;
  let lastReport = 0;
  const report = (force) => {
    const now = Date.now();
    if (!force && now - lastReport < PROGRESS_INTERVAL_MS) return;
    lastReport = now;
    const elapsed = Math.max(0.001, (now - started) / 1000);
    const speed = received / elapsed;
    if (total > 0) {
      const pct = Math.min(100, (received / total) * 100);
      const eta = received > 0 ? Math.max(0, (total - received) / speed) : 0;
      log(`Letöltés: ${pct.toFixed(0)}% (${formatBytes(received)} / ${formatBytes(total)}) – ${formatBytes(speed)}/mp, még kb. ${formatDuration(eta)}`);
    } else {
      log(`Letöltés: ${formatBytes(received)} letöltve – ${formatBytes(speed)}/mp`);
    }
  };
  try {
    const body = Readable.fromWeb(res.body);
    for await (const chunk of body) {
      hash.update(chunk);
      received += chunk.length;
      if (!out.write(chunk)) {
        await new Promise((resolve, reject) => {
          const onDrain = () => {
            out.off('error', onError);
            resolve();
          };
          const onError = (err) => {
            out.off('drain', onDrain);
            reject(err);
          };
          out.once('drain', onDrain);
          out.once('error', onError);
        });
      }
      report(false);
    }
    await new Promise((resolve, reject) => {
      out.end((err) => (err ? reject(err) : resolve()));
    });
  } catch (err) {
    out.destroy();
    const reason = err && (err.name === 'TimeoutError' || err.name === 'AbortError') ? 'letöltési időtúllépés (180 mp)' : (err && err.message) || 'hiba';
    throw new Error(reason);
  }
  const elapsed = Math.max(0.001, (Date.now() - started) / 1000);
  const speed = received / elapsed;
  log(`Letöltés kész: ${formatBytes(received)}, ${formatBytes(speed)}/mp átlagsebességgel, ${formatDuration(elapsed)} alatt.`);
  return { sha256: hash.digest('hex'), bytes: received };
}

async function checkForUpdate({ version, apiUrl = DEFAULT_API_URL, platformTag = detectPlatformTag(), logCheck = true, quietUpToDate = false } = {}) {
  const local = parseVersion(version);
  if (!local) return { status: 'skip', reason: 'érvénytelen helyi verzió' };
  if (!platformTag) return { status: 'skip', reason: 'ismeretlen rendszer' };
  if (logCheck) log(`Ellenőrzés: jelenlegi v${version}, legfrissebb kiadás lekérése a GitHubról...`);
  let release;
  try {
    release = await fetchLatestRelease(apiUrl);
  } catch (err) {
    const reason = err && (err.name === 'TimeoutError' || err.name === 'AbortError') ? 'nincs válasz a GitHubtól (5 mp)' : (err && err.message) || 'hiba';
    log(`Ellenőrzés kihagyva: ${reason}.`);
    return { status: 'error', reason };
  }
  const tag = String((release && release.tag_name) || '').trim();
  const remote = parseVersion(tag);
  if (!remote) {
    if (logCheck) log('A legfrissebb kiadás verziószáma nem olvasható – ellenőrzés kihagyva.');
    return { status: 'skip', reason: 'nincs verzió' };
  }
  const releaseName = release.name ? ` – ${release.name}` : '';
  if (compareVersions(remote, local) <= 0) {
    if (!quietUpToDate) log(`Már a legfrissebb verzió fut (v${version}); legújabb kiadás: ${tag}.`);
    return { status: 'uptodate', tag, remote };
  }
  log(`Új verzió érhető el: v${version} → ${tag}${releaseName}`);
  if (release.html_url) log(`Kiadás: ${release.html_url}`);
  const assetName = `partijatek-host-${tag}-${platformTag}.zip`;
  const assets = Array.isArray(release.assets) ? release.assets : [];
  const asset = assets.find((a) => a && a.name === assetName);
  if (!asset || !asset.browser_download_url) {
    log(`Ehhez a rendszerhez (${platformTag}) nincs letölthető csomag (${assetName}) – kihagyva.`);
    return { status: 'skip', reason: 'nincs csomag', tag };
  }
  return { status: 'update', tag, remote, release, asset, assetName };
}

async function applyUpdate({ appDir, version, update }) {
  const { tag, remote, release, asset, assetName } = update;
  const sizeLabel = Number(asset.size) > 0 ? formatBytes(asset.size) : 'ismeretlen méret';
  log(`Csomag letöltése: ${assetName} (${sizeLabel})...`);
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'partijatek-update-'));
  try {
    const zipPath = path.join(workDir, assetName);
    const dl = await downloadFile(asset.browser_download_url, zipPath);
    if (typeof asset.digest === 'string' && asset.digest.startsWith('sha256:')) {
      const expected = asset.digest.slice(7).toLowerCase();
      if (expected !== dl.sha256.toLowerCase()) {
        throw new Error(`ellenőrző összeg eltérés (várt ${expected.slice(0, 12)}…, kapott ${dl.sha256.slice(0, 12)}…)`);
      }
      log(`Ellenőrző összeg: OK (sha256 ${dl.sha256.slice(0, 16)}…).`);
    } else {
      log('Ellenőrző összeg: a kiadás nem tartalmaz sha256 digestet – kihagyva.');
    }
    const stagingDir = path.join(workDir, 'stage');
    fs.mkdirSync(stagingDir, { recursive: true });
    log(`Kicsomagolás: ${assetName}...`);
    const extractStart = Date.now();
    let lastExtractLog = 0;
    let extractTotal = 0;
    await extractZip(zipPath, stagingDir, (done, total) => {
      extractTotal = total;
      const now = Date.now();
      if (now - lastExtractLog >= PROGRESS_INTERVAL_MS || done >= total) {
        lastExtractLog = now;
        const pct = total ? (done >= total ? 100 : Math.max(1, Math.round((done / total) * 100))) : 100;
        log(`Kicsomagolás: ${pct}% (${done}/${total} fájl)`);
      }
    });
    log(`Kicsomagolás kész: ${extractTotal} bejegyzés, ${formatDuration((Date.now() - extractStart) / 1000)}.`);
    let payloadDir = path.join(stagingDir, 'partijatek');
    if (!fs.existsSync(path.join(payloadDir, 'server.js'))) {
      if (fs.existsSync(path.join(stagingDir, 'server.js'))) {
        payloadDir = stagingDir;
        log('Figyelem: a csomag flat szerkezetű (nincs partijatek/ mappa) – kompatibilitási módban telepítve.');
      } else {
        throw new Error('hiányzó server.js a csomagban (partijatek/ mappa vagy flat gyökér szükséges)');
      }
    }
    const pkgPath = path.join(payloadDir, 'package.json');
    if (!fs.existsSync(pkgPath)) throw new Error('hiányzó package.json a csomagban');
    let newPkg;
    try {
      newPkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    } catch (e) {
      throw new Error('hibás package.json a csomagban');
    }
    const newVer = parseVersion(newPkg.version);
    if (!newVer || compareVersions(newVer, remote) !== 0) {
      throw new Error(`verzió eltérés a csomagban (csomag: v${newPkg.version || '?'}, kiadás: ${tag})`);
    }
    log(`Telepítés: ${tag} fájljainak átírása a szerver mappájába...`);
    const copyStart = Date.now();
    let lastCopyLog = 0;
    let copyStats = { copied: 0, skipped: 0 };
    copyStats = copyUpdateTree(payloadDir, appDir, (done, total) => {
      const now = Date.now();
      if (now - lastCopyLog >= PROGRESS_INTERVAL_MS || done >= total) {
        lastCopyLog = now;
        const pct = total ? (done >= total ? 100 : Math.max(1, Math.round((done / total) * 100))) : 100;
        log(`Telepítés: ${pct}% (${done}/${total} fájl)`);
      }
    });
    log(`Telepítés kész: ${copyStats.copied} fájl frissítve${copyStats.skipped ? `, ${copyStats.skipped} kihagyva (certs/runtime)` : ''}, ${formatDuration((Date.now() - copyStart) / 1000)} alatt.`);
    return {
      tag,
      fromVersion: version,
      toVersion: String(newPkg.version),
      releaseName: release && release.name ? release.name : tag,
    };
  } catch (err) {
    log(`A frissítés nem sikerült: ${(err && err.message) || err}`);
    return null;
  } finally {
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch (_) {
      // ignore
    }
  }
}

function spawnUpdatedServer({ appDir, fromVersion, toVersion }) {
  if (fromVersion && toVersion) log(`Újraindítás az új verzióval: v${fromVersion} → v${toVersion}...`);
  else log('Újraindítás az új verzióval...');
  const env = {
    ...process.env,
    PARTIJATEK_UPDATED: '1',
    PARTIJATEK_UPDATE_FROM: String(fromVersion || ''),
    PARTIJATEK_UPDATE_TO: String(toVersion || ''),
  };
  const child = spawn(process.execPath, [path.join(appDir, 'server.js')], {
    cwd: appDir,
    stdio: 'inherit',
    env,
  });
  child.on('error', (err) => {
    console.error(`  [frissítés] Az új szerver indítása nem sikerült: ${err.message}`);
    process.exit(1);
  });
  child.on('exit', (code, signal) => {
    if (signal) process.kill(process.pid, signal);
    else process.exit(code ?? 0);
  });
  return child;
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
  const update = await checkForUpdate({ version, apiUrl, platformTag, logCheck: true });
  if (update.status !== 'update') return 'continue';
  const applied = await applyUpdate({ appDir, version, update });
  if (!applied) {
    log('A jelenlegi verzióval indulunk tovább.');
    return 'continue';
  }
  spawnUpdatedServer({ appDir, fromVersion: version, toVersion: applied.toVersion });
  return 'restarting';
}

function startBackgroundUpdater({ appDir, version, apiUrl, intervalMs, getBusyReason, requestRestart }) {
  if (process.env.PARTIJATEK_NO_UPDATE === '1') return null;
  if (fs.existsSync(path.join(appDir, '.git'))) return null;
  const platformTag = detectPlatformTag();
  if (!platformTag || !parseVersion(version)) return null;
  let ms = intervalMs;
  if (ms === undefined || ms === null) {
    const raw = process.env.PARTIJATEK_UPDATE_INTERVAL_MS;
    ms = raw !== undefined && raw !== '' ? Number(raw) : DEFAULT_CHECK_INTERVAL_MS;
  }
  if (!Number.isFinite(ms) || ms <= 0) return null;
  ms = Math.max(250, ms);
  const effectiveApi = apiUrl || process.env.PARTIJATEK_UPDATE_API || DEFAULT_API_URL;
  let stopped = false;
  let checking = false;
  let pendingRestart = null;
  let nextTimer = null;
  let waitTimer = null;
  let waitLogged = false;

  log(`Automatikus frissítés bekapcsolva: ellenőrzés ${ms >= 60000 ? `${Math.round(ms / 60000)} percenként` : `${(ms / 1000).toFixed(1)} mp-enként`}; új verzió esetén letöltés és automatikus újraindítás.`);

  function scheduleNext() {
    if (stopped) return;
    nextTimer = setTimeout(runCheck, ms);
    if (nextTimer.unref) nextTimer.unref();
  }

  function beginRestartWait() {
    if (stopped || !pendingRestart) return;
    const busy = typeof getBusyReason === 'function' ? getBusyReason() : null;
    if (busy) {
      if (!waitLogged) {
        log(`Újraindítás vár: ${busy}. Amint a szerver szabad, automatikusan újraindul (${Math.round(RESTART_RETRY_MS / 1000)} mp-enként ellenőrzés).`);
        waitLogged = true;
      }
      waitTimer = setTimeout(beginRestartWait, RESTART_RETRY_MS);
      if (waitTimer.unref) waitTimer.unref();
      return;
    }
    stopped = true;
    log('Nincs aktív játék vagy nyitott szoba – újraindítás most.');
    try {
      requestRestart(pendingRestart);
    } catch (err) {
      log(`Az újraindítás nem sikerült: ${(err && err.message) || err}`);
      stopped = false;
      waitLogged = false;
      waitTimer = setTimeout(beginRestartWait, RESTART_RETRY_MS);
      if (waitTimer.unref) waitTimer.unref();
    }
  }

  async function runCheck() {
    nextTimer = null;
    if (stopped || checking) return;
    checking = true;
    try {
      const update = await checkForUpdate({ version, apiUrl: effectiveApi, platformTag, logCheck: false, quietUpToDate: true });
      if (update.status === 'update' && !stopped && !pendingRestart) {
        log('Háttér-frissítés: új verzió letöltése és telepítése a szerver futása közben...');
        const applied = await applyUpdate({ appDir, version, update });
        if (applied) {
          pendingRestart = applied;
          log('A frissített fájlok a lemezen vannak; a szerver tovább fut, amíg nincs szabad újraindítási pillanat.');
        }
      }
    } catch (err) {
      log(`Háttér-ellenőrzés hiba: ${(err && err.message) || err}`);
    }
    checking = false;
    if (pendingRestart) beginRestartWait();
    else scheduleNext();
  }

  nextTimer = setTimeout(runCheck, ms);
  if (nextTimer.unref) nextTimer.unref();

  return {
    stop() {
      stopped = true;
      if (nextTimer) clearTimeout(nextTimer);
      if (waitTimer) clearTimeout(waitTimer);
    },
    checkNow: runCheck,
  };
}

module.exports = {
  runStartupUpdate,
  spawnUpdatedServer,
  startBackgroundUpdater,
  checkForUpdate,
  applyUpdate,
  parseVersion,
  compareVersions,
  detectPlatformTag,
  log,
};
