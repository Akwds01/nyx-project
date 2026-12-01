#!/usr/bin/env node
// Build NYX TSEL — gabungkan lib/{brand,tsel}.mjs + cli-tsel.mjs jadi satu file.
// Hasil: dist/nyx-tsel.mjs (mandiri, tanpa dependency, Node 18+).
import fs from 'node:fs';
import path from 'node:path';

const root = path.dirname(new URL(import.meta.url).pathname);
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const strip = (src) => src
  .replace(/^import\s+.*?from\s*'node:[^']+';?\n/gm, '')
  .replace(/^import\s+\{[^}]*\}\s*from\s*'\.\/lib\/[^']+';?\n/gm, '')
  .replace(/^import\s+\w+\s+from\s*'\.\/lib\/[^']+';?\n/gm, '')
  .replace(/^export\s+default\s*\{[^}]*\};?\s*$/gm, '')
  .replace(/^export\s+/gm, '')
  .replace(/^#!\/usr\/bin\/env node\n/m, '');

const brand = strip(read('lib/brand.mjs'));
const tsel = strip(read('lib/tsel.mjs')).replace(/\bmsisdn62\b/g, 'tselMsisdn62');
const cli = strip(read('cli-tsel.mjs'));

const HEADER = `#!/usr/bin/env node
// NYX PROJECT — modul tsel (Telkomsel / MyTelkomsel) · satu file
// Author  : Akwila Dimas  ·  https://github.com/Akwds01
// Telegram: https://t.me/nyx_projectss  ·  WhatsApp: https://whatsapp.com/channel/0029VbEMMAQHbFUzKKOE5o0Y
// Sumber  : web app my.telkomsel.com + APK MyTelkomsel 9.4.1
// License : MIT (2026, Akwila Dimas) — bebas dipakai/diubah/dibagikan dengan notice
// Hasil build dari cli-tsel.mjs + lib/{tsel,brand}.mjs — modul bima TIDAK ikut di sini.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import readline from 'node:readline/promises';
`;

const bundle = [
  HEADER,
  '/* =========================== BRAND =========================== */',
  brand,
  '\n/* =========================== TSEL ============================ */',
  tsel,
  '\n/* ============================ CLI ============================ */',
  cli,
].join('\n');

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const outPath = path.join(root, 'dist/nyx-tsel.mjs');
fs.writeFileSync(outPath, bundle, { mode: 0o755 });
console.log(`OK ${outPath} — ${(bundle.length / 1024).toFixed(1)} KB, ${bundle.split('\n').length} baris`);
