// License: MIT (2026, Akwila Dimas)
// Build: gabungkan lib + cli menjadi satu file (dist/nyx.mjs), lalu bungkus jadi installer 1-baris.
import fs from 'node:fs';
import path from 'node:path';

const root = path.dirname(new URL(import.meta.url).pathname);
const lib = fs.readFileSync(path.join(root, 'lib/bima.mjs'), 'utf8');
const ui = fs.readFileSync(path.join(root, 'lib/ui.mjs'), 'utf8');
const tsel = fs.readFileSync(path.join(root, 'lib/tsel.mjs'), 'utf8');
const brand = fs.readFileSync(path.join(root, 'lib/brand.mjs'), 'utf8');
const cli = fs.readFileSync(path.join(root, 'cli.mjs'), 'utf8');

// Buang shebang & blok import dari cli (semua nama sudah ada di scope lib)
const cliBody = cli
  .replace(/^#!.*\n/, '')
  .replace(/^import\s*\{[\s\S]*?\}\s*from\s*'\.\/lib\/bima\.mjs';\n/m, '')
  .replace(/^import\s*\{[\s\S]*?\}\s*from\s*'\.\/lib\/ui\.mjs';\n/m, '')
  .replace(/^import\s*\{[\s\S]*?\}\s*from\s*'\.\/lib\/brand\.mjs';\n/m, '')
  .replace(/^import\s*\{[^}]*\}\s*from\s*'node:child_process';\n/m, '')
  .replace(/^import\s*\{[^}]*\}\s*from\s*'\.\/lib\/tsel\.mjs';\n/m, '')
  .replace(/^import\s+fs\s+from\s*'node:fs';\n/m, '');

// ui.mjs: buang import & kata kunci export, biarkan jadi fungsi biasa di scope yang sama
const brandBody = brand.replace(/^export\s+/gm, '');
const tselBody = tsel
  .replace(/^import\s+.*?from\s*'node:[^']+';\n/gm, '')
  .replace(/^export\s+/gm, '')
  .replace(/\bmsisdn62\b/g, 'tselMsisdn62')      // hindari bentrok dengan modul bima
  .replace(/^default\s*\{[^}]*\};?\s*$/gm, '');  // sisa `export default` setelah export dibuang

const uiBody = ui
  .replace(/^import\s+readline\s+from\s*'node:readline\/promises';\n/m, '')
  .replace(/^export\s+/m, '');

// Buang export default di lib? tidak perlu — biarkan, modul tetap valid.
const bundle = `#!/usr/bin/env node
// NYX PROJECT — terminal toolkit · modul bima (Tri/IOH)
// Author: Akwila Dimas · https://github.com/Akwds01
// Telegram: https://t.me/nyx_projectss · WhatsApp: https://whatsapp.com/channel/0029VbEMMAQHbFUzKKOE5o0Y
// Sumber: vermaysha/bima-plus · 0xtbug/telbot · Najihh/EnQuota · gist myIM3 (ayashiiiyo)
// License: MIT (2026, Akwila Dimas) — bebas dipakai/diubah/dibagikan dengan notice
// File tunggal hasil build dari cli.mjs + lib/{bima,ui,brand}.mjs
import readline from 'node:readline/promises';
${lib.replace(/^\/\/ Bima\+ \(Tri \/ IOH\) API client.*\n/, '')}

/* ========================== BRAND =========================== */
${brandBody}

/* =========================== TSEL =========================== */
${tselBody}

/* ============================ UI ============================ */
${uiBody}

/* ============================ CLI ============================ */
${cliBody}`;

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/nyx.mjs'), bundle, { mode: 0o755 });

const b64 = Buffer.from(bundle, 'utf8').toString('base64');
const installer = `#!/usr/bin/env bash
# bima-cli installer — curl -fsSL <url> | bash
# Butuh Node.js 18+. Tidak perlu root.
set -euo pipefail

APP_DIR="\${NYX_HOME:-\${BIMA_HOME:-$HOME/.nyx}}"
BIN_DIR="\${BIN_DIR:-$HOME/.local/bin}"
TARGET="$APP_DIR/nyx.mjs"

command -v node >/dev/null 2>&1 || { echo "✖ Node.js belum terpasang. Install dulu: https://nodejs.org (v18+)" >&2; exit 1; }
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 18 ] || { echo "✖ Node.js v$NODE_MAJOR terlalu lama (butuh 18+)" >&2; exit 1; }

mkdir -p "$APP_DIR" "$BIN_DIR"
chmod 700 "$APP_DIR"

echo "→ Menulis $TARGET"
base64 -d > "$TARGET" <<'BIMA_PAYLOAD_EOF'
${b64.match(/.{1,76}/g).join('\n')}
BIMA_PAYLOAD_EOF
chmod 755 "$TARGET"

for NAME in nyx nusa bima tri; do
  cat > "$BIN_DIR/$NAME" <<WRAPPER_EOF
#!/usr/bin/env bash
exec node "$TARGET" "\\$@"
WRAPPER_EOF
  chmod 755 "$BIN_DIR/$NAME"
done

echo "✓ Terpasang: $BIN_DIR/nyx  (alias: nusa, bima, tri)"
case ":$PATH:" in
  *":$BIN_DIR:"*) ;;
  *) echo "  Tambahkan ke PATH: echo 'export PATH=\\"$BIN_DIR:\\$PATH\\"' >> ~/.bashrc && source ~/.bashrc" ;;
esac
echo
echo "Mulai:"
echo "  nyx login 08xxxxxxxxxx"
echo "  nyx verify <kode-otp>"
echo "  nyx status"
`;

fs.writeFileSync(path.join(root, 'dist/install.sh'), installer, { mode: 0o755 });


// ---- installer PowerShell (Windows) ----
const psPayload = b64.match(/.{1,120}/g).join('\n');
const psInstaller = [
  '# NYX PROJECT installer (Windows) - jalankan: irm <url> | iex',
  '# Butuh Node.js 18+. Tidak perlu admin.',
  "$ErrorActionPreference = 'Stop'",
  '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
  '',
  '$node = Get-Command node -ErrorAction SilentlyContinue',
  'if (-not $node) {',
  '  Write-Host "X Node.js belum terpasang." -ForegroundColor Red',
  '  Write-Host "  Pasang dulu:  winget install OpenJS.NodeJS.LTS"',
  '  Write-Host "  atau unduh:   https://nodejs.org"',
  '  exit 1',
  '}',
  '$major = [int](& node -p "process.versions.node.split(\'.\')[0]")',
  'if ($major -lt 18) { Write-Host "X Node.js v$major terlalu lama (butuh 18+)" -ForegroundColor Red; exit 1 }',
  '',
  "$root = Join-Path $env:LOCALAPPDATA 'NYX'",
  "$bin  = Join-Path $root 'bin'",
  'New-Item -ItemType Directory -Force -Path $bin | Out-Null',
  "$target = Join-Path $root 'nyx.mjs'",
  '',
  'Write-Host "-> Menulis $target"',
  "$b64 = @'",
  psPayload,
  "'@ -replace '\\s', ''",
  '[IO.File]::WriteAllBytes($target, [Convert]::FromBase64String($b64))',
  '',
  "foreach ($n in @('nyx', 'nusa', 'bima', 'tri')) {",
  '  $cmd = Join-Path $bin ($n + ".cmd")',
  "  $lines = @('@echo off', 'chcp 65001 >nul', ('node \"' + $target + '\" %*'))",
  '  [IO.File]::WriteAllLines($cmd, $lines)',
  '}',
  '',
  "$userPath = [Environment]::GetEnvironmentVariable('Path', 'User')",
  'if ($userPath -notlike "*$bin*") {',
  "  [Environment]::SetEnvironmentVariable('Path', \"$userPath;$bin\", 'User')",
  '  Write-Host "! Folder $bin ditambahkan ke PATH (buka terminal baru agar berlaku)" -ForegroundColor Yellow',
  '}',
  '',
  'Write-Host "OK Terpasang: $bin\\nyx.cmd  (alias: nusa, bima, tri)" -ForegroundColor Green',
  'Write-Host ""',
  'Write-Host "Mulai (di jendela baru):"',
  'Write-Host "  nyx login 08xxxxxxxxxx"',
  'Write-Host "  nyx verify <kode-otp>"',
  'Write-Host "  nyx status"',
  ''
].join('\n');
fs.writeFileSync(path.join(root, 'dist/install.ps1'), psInstaller, { mode: 0o755 });
const kb = (n) => (n / 1024).toFixed(1) + ' KB';
console.log('dist/nyx.mjs    ', kb(Buffer.byteLength(bundle)));
console.log('dist/install.sh ', kb(Buffer.byteLength(installer)));
