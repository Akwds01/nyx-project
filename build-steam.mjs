#!/usr/bin/env node
// Build NYX STEAM — gabungkan lib/{brand,steam}.mjs + cli-steam.mjs jadi satu file.
// Hasil: dist/nyx-steam.mjs (mandiri, tanpa dependency, Node 18+).
import fs from 'node:fs';
import path from 'node:path';

const root = path.dirname(new URL(import.meta.url).pathname);
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const strip = (src) => src
  .replace(/^import\s+.*?from\s*'node:[^']+';?[ \t]*\n/gm, '')
  .replace(/^import\s+\{[^}]*\}\s*from\s*'\.\/lib\/[^']+';?[ \t]*\n/gm, '')
  .replace(/^import\s+\w+\s+from\s*'\.\/lib\/[^']+';?[ \t]*\n/gm, '')
  .replace(/^export\s+default\s*\{[\s\S]*?\};?\s*$/gm, '')
  .replace(/^export\s+/gm, '')
  .replace(/^#!\/usr\/bin\/env node\n/m, '');

const brand = strip(read('lib/brand.mjs'));
const steam = strip(read('lib/steam.mjs'));
const cli = strip(read('cli-steam.mjs'));

const HEADER = `#!/usr/bin/env node
// NYX PROJECT — modul steam · satu file
// Author  : Akwila Dimas  ·  https://github.com/Akwds01
// Telegram: https://t.me/nyx_projectss  ·  WhatsApp: https://whatsapp.com/channel/0029VbEMMAQHbFUzKKOE5o0Y
// Sumber  : toko publik Steam (store.steampowered.com), tanpa API key, tanpa login
// License : MIT (2026, Akwila Dimas) — bebas dipakai/diubah/dibagikan dengan notice
// Hasil build dari cli-steam.mjs + lib/{steam,brand}.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
`;

const bundle = [
  HEADER,
  '/* =========================== BRAND =========================== */',
  brand,
  '\n/* =========================== STEAM =========================== */',
  steam,
  '\n/* ============================ CLI ============================ */',
  cli,
].join('\n');

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const out = path.join(root, 'dist/nyx-steam.mjs');
fs.writeFileSync(out, bundle, { mode: 0o755 });
console.log(`OK ${out} — ${(bundle.length / 1024).toFixed(1)} KB, ${bundle.split('\n').length} baris`);
