#!/bin/sh
set -eu
DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
CA="$DIR/certs/ca.crt"
if [ ! -f "$CA" ]; then
  echo "Először indítsd el egyszer a szervert (start.sh), hogy létrejöjjön a certs/ca.crt fájl."
  exit 1
fi
OS=$(uname -s)
case "$OS" in
  Darwin)
    security add-trusted-cert -r trustRoot -k "$HOME/Library/Keychains/login.keychain-db" "$CA"
    echo "Kész: a PartiMania Local CA megbízható. Indítsd újra a böngészőt."
    ;;
  Linux)
    if command -v certutil >/dev/null 2>&1; then
      mkdir -p "$HOME/.pki/nssdb"
      if [ ! -f "$HOME/.pki/nssdb/cert9.db" ]; then
        certutil -d "sql:$HOME/.pki/nssdb" -N --empty-password
      fi
      certutil -d "sql:$HOME/.pki/nssdb" -A -t "C,," -n "PartiMania Local CA" -i "$CA"
      echo "Kész: a Chrome/Chromium megbízik a PartiMania Local CA-ban. Indítsd újra a böngészőt."
    else
      echo "A certutil (libnss3-tools) nem található, ezért a Chrome-hoz kézzel kell telepíteni."
      echo "Telepítés: sudo apt install libnss3-tools   (majd futtasd újra ezt a szkriptet)"
      echo "Androidon / iPhone-on nyisd meg a telefonon: http://<szerver-ip>:3001/trust"
    fi
    if command -v update-ca-certificates >/dev/null 2>&1 && [ "$(id -u)" -eq 0 ]; then
      cp "$CA" /usr/local/share/ca-certificates/partijatek-local-ca.crt
      update-ca-certificates
      echo "Kész: rendszerszintű tanúsítványtár frissítve."
    elif command -v update-ca-certificates >/dev/null 2>&1; then
      echo "Rendszerszintű telepítéshez (opcionális): sudo cp \"$CA\" /usr/local/share/ca-certificates/partijatek-local-ca.crt && sudo update-ca-certificates"
    fi
    ;;
  *)
    echo "Ismeretlen rendszer ($OS). Telepítsd kézzel: $CA"
    ;;
esac
