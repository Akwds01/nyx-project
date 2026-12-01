#!/usr/bin/env bash
# Pasang bima-cli: butuh Node 18+. Jalankan: bash install.sh
set -e
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js belum ada. Pasang dulu: https://nodejs.org (butuh v18+)" >&2
  exit 1
fi
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [ "$NODE_MAJOR" -lt 18 ]; then
  echo "Node.js v$NODE_MAJOR terlalu lama, butuh v18+." >&2
  exit 1
fi

chmod +x "$DIR/bin/bima"
BIN_DIR="${BIN_DIR:-$HOME/.local/bin}"
mkdir -p "$BIN_DIR"
ln -sf "$DIR/bin/bima" "$BIN_DIR/bima"

echo "✓ Terpasang: $BIN_DIR/bima -> $DIR/bin/bima"
case ":$PATH:" in
  *":$BIN_DIR:"*) ;;
  *) echo "  Tambahkan ke PATH:  echo 'export PATH=\"$BIN_DIR:\$PATH\"' >> ~/.bashrc" ;;
esac
echo
echo "Mulai:"
echo "  bima login 08xxxxxxxxxx"
echo "  bima verify <otp>"
echo "  bima status"
