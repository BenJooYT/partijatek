#!/usr/bin/env python3
import os, stat, zipfile, tarfile, subprocess, hashlib, shutil, json, time

ROOT = '/storage/emulated/0/projects/partijatek'
VERSION = json.load(open(os.path.join(ROOT, 'package.json')))['version']
OUT = f'/storage/emulated/0/projects/partijatek-release-v{VERSION}'
CACHE = '/storage/emulated/0/projects/partijatek-node-cache'
NODE_VER = 'v22.24.0'
APP_FILES = ['server.js', 'game.js', 'minigames.js', 'updater.js', 'package.json', 'package-lock.json',
             'README.md', 'start.sh', 'start.bat', 'trust-ca.sh', 'trust-ca.bat', 'cert-tool.js']
EXEC_FILES = {'start.sh', 'trust-ca.sh'}
PLATFORMS = [
    ('win-x64', f'node-{NODE_VER}-win-x64.zip', 'zip', '/node.exe', 'runtime/node.exe'),
    ('linux-x64', f'node-{NODE_VER}-linux-x64.tar.xz', 'tar', '/bin/node', 'runtime/node'),
    ('linux-arm64', f'node-{NODE_VER}-linux-arm64.tar.xz', 'tar', '/bin/node', 'runtime/node'),
    ('macos-arm64', f'node-{NODE_VER}-darwin-arm64.tar.xz', 'tar', '/bin/node', 'runtime/node'),
    ('macos-x64', f'node-{NODE_VER}-darwin-x64.tar.xz', 'tar', '/bin/node', 'runtime/node'),
]

def add_file(zf, src, arcname, mode=None):
    st = os.stat(src)
    m = mode if mode is not None else (st.st_mode & 0o777)
    zi = zipfile.ZipInfo(arcname, date_time=time.localtime(st.st_mtime)[:6])
    zi.compress_type = zipfile.ZIP_DEFLATED
    zi.external_attr = ((m | stat.S_IFREG) << 16)
    with open(src, 'rb') as fsrc, zf.open(zi, 'w', force_zip64=True) as fdst:
        shutil.copyfileobj(fsrc, fdst, 1024 * 1024)

def add_tree(zf, rel_dir, skip_dirs=()):
    base = os.path.join(ROOT, rel_dir)
    for dp, dns, fns in os.walk(base):
        dns[:] = sorted(d for d in dns if d not in skip_dirs)
        fns.sort()
        for fn in fns:
            src = os.path.join(dp, fn)
            rel = os.path.relpath(src, ROOT).replace(os.sep, '/')
            add_file(zf, src, rel, 0o644)

def add_app(zf):
    for rel in APP_FILES:
        src = os.path.join(ROOT, rel)
        if not os.path.isfile(src):
            raise SystemExit('missing app file: ' + rel)
        add_file(zf, src, rel, 0o755 if rel in EXEC_FILES else 0o644)
    add_tree(zf, 'public')
    add_tree(zf, 'docs')
    add_tree(zf, 'node_modules', skip_dirs=('.bin', '.cache'))

def download(url, dest):
    if os.path.isfile(dest) and os.path.getsize(dest) > 1000000:
        return
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    print('download', url, flush=True)
    subprocess.run(['curl', '-fL', '--retry', '3', '--retry-delay', '2', '-o', dest + '.part', url], check=True)
    os.replace(dest + '.part', dest)

def extract_node(archive, kind, suffix, dest):
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    if kind == 'zip':
        with zipfile.ZipFile(archive) as z:
            name = next(n for n in z.namelist() if n.endswith(suffix))
            with z.open(name) as src, open(dest, 'wb') as out:
                shutil.copyfileobj(src, out, 1024 * 1024)
    else:
        with tarfile.open(archive, 'r:xz') as t:
            m = next(m for m in t.getmembers() if m.name.endswith(suffix))
            src = t.extractfile(m)
            with open(dest, 'wb') as out:
                shutil.copyfileobj(src, out, 1024 * 1024)
    os.chmod(dest, 0o755)

def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b''):
            h.update(chunk)
    return h.hexdigest()

def main():
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(CACHE, exist_ok=True)
    results = []
    small = os.path.join(OUT, f'partijatek-host-v{VERSION}.zip')
    print('building', small, flush=True)
    with zipfile.ZipFile(small, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        add_app(zf)
    results.append((os.path.basename(small), os.path.getsize(small), sha256(small)))
    for tag, archive_name, kind, suffix, arc in PLATFORMS:
        archive = os.path.join(CACHE, archive_name)
        download(f'https://nodejs.org/dist/{NODE_VER}/{archive_name}', archive)
        tmp_node = os.path.join(CACHE, f'node-{tag}' + ('.exe' if tag.startswith('win') else ''))
        extract_node(archive, kind, suffix, tmp_node)
        out = os.path.join(OUT, f'partijatek-host-v{VERSION}-{tag}.zip')
        print('building', out, flush=True)
        with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
            add_app(zf)
            add_file(zf, tmp_node, arc, 0o755)
        results.append((os.path.basename(out), os.path.getsize(out), sha256(out)))
        os.remove(tmp_node)
    print('--- RESULTS ---')
    for name, size, h in results:
        print(f'{name}\t{size}\t{h}')

if __name__ == '__main__':
    main()
