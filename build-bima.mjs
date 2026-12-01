#!/usr/bin/env node
// Build NYX BIMA — gabungkan lib/{brand,bima,ui}.mjs + cli-bima.mjs jadi satu file.
// Hasil: dist/nyx-bima.mjs (mandiri, tanpa dependency, Node 18+). Modul tsel TIDAK ikut.
import fs from 'node:fs';
import path from 'node:path';

const root = path.dirname(new URL(import.meta.url).pathname);
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const strip = (src) => src
  .replace(/^#!.*\n/, '')
  .replace(/^import\s+.*?from\s*'node:[^']+';?\n/gm, '')
  .replace(/^import\s+\{[^}]*\}\s*from\s*'\.\/lib\/[^']+';?\n/gm, '')
  .replace(/^import\s+\w+\s+from\s*'\.\/lib\/[^']+';?\n/gm, '')
  .replace(/^export\s+default\s*\{[\s\S]*?\};?\s*$/gm, '')
  .replace(/^export\s+/gm, '');

const bundle = [
  `#!/usr/bin/env node
// NYX PROJECT — modul bima (Tri / IOH) · satu file
// Author  : Akwila Dimas  ·  https://github.com/Akwds01
// Telegram: https://t.me/nyx_projectss  ·  WhatsApp: https://whatsapp.com/channel/0029VbEMMAQHbFUzKKOE5o0Y
// Sumber  : vermaysha/bima-plus, 0xtbug/telbot, Najihh/EnQuota, gist myIM3 (ayashiiiyo)
// License : MIT (2026, Akwila Dimas) — bebas dipakai/diubah/dibagikan dengan notice
// Hasil build dari cli-bima.mjs + lib/{bima,ui,brand}.mjs — modul tsel TIDAK ikut di sini.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import readline from 'node:readline/promises';
import { spawnSync } from 'node:child_process';
`,
  '/* ========================== BRAND =========================== */',
  strip(read('lib/brand.mjs')),
  '\n/* =========================== BIMA =========================== */',
  strip(read('lib/bima.mjs')),
  '\n/* ============================ UI ============================ */',
  strip(read('lib/ui.mjs')),
  '\n/* ============================ CLI ============================ */',
  strip(read('cli-bima.mjs')),
].join('\n');

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const out = path.join(root, 'dist/nyx-bima.mjs');
fs.writeFileSync(out, bundle, { mode: 0o755 });
console.log(`OK ${out} — ${(bundle.length / 1024).toFixed(1)} KB, ${bundle.split('\n').length} baris`);
