#!/usr/bin/env node
// Build NYX YTM — gabungkan lib/{brand,ytm}.mjs + cli-ytm.mjs jadi satu file.
// Hasil: dist/nyx-ytm.mjs (mandiri, tanpa dependency, Node 18+).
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
const ytm = strip(read("lib/ytm.mjs"));
const cli = strip(read('cli-ytm.mjs'));

const HEADER = `#!/usr/bin/env node
// NYX PROJECT — modul ytm (YouTube Music) · satu file
// Author  : Akwila Dimas  ·  https://github.com/Akwds01
// Telegram: https://t.me/nyx_projectss  ·  WhatsApp: https://whatsapp.com/channel/0029VbEMMAQHbFUzKKOE5o0Y
// Sumber  : music.youtube.com/youtubei/v1 (WEB_REMIX), kunci dari halaman publik
// License : MIT (2026, Akwila Dimas) — bebas dipakai/diubah/dibagikan dengan notice
// Hasil build dari cli-ytm.mjs + lib/{ytm,brand}.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
`;

const bundle = [
  HEADER,
  '/* =========================== BRAND =========================== */',
  brand,
  '\n/* =========================== EPIC =========================== */',
  ytm,
  '\n/* ============================ CLI ============================ */',
  cli,
].join('\n');

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const out = path.join(root, 'dist/nyx-ytm.mjs');
fs.writeFileSync(out, bundle, { mode: 0o755 });
console.log(`OK ${out} — ${(bundle.length / 1024).toFixed(1)} KB, ${bundle.split('\n').length} baris`);
