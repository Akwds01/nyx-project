#!/usr/bin/env node
// NYX PROJECT — CLI modul ytm (YouTube Music)
// Author  : Akwila Dimas · https://github.com/Akwds01
// Telegram: https://t.me/nyx_projectss · WhatsApp: https://whatsapp.com/channel/0029VbEMMAQHbFUzKKOE5o0Y
// License : MIT (2026, Akwila Dimas)
//
// Perintah:
//   cari <kata>        cari lagu
//   tangga             tangga lagu dan daftar dari halaman charts
//   lagu <videoId>     detail satu lagu
//   bantuan            menu ini
//
// Flag: --json, --maks N

import { BRAND, creditLine } from './lib/brand.mjs';
import { cari, tangga, lagu, YtmError } from './lib/ytm.mjs';

const argv = process.argv.slice(2);
const ambilFlag = (nama, bawaan = null) => {
  const i = argv.findIndex((a) => a === `--${nama}` || a.startsWith(`--${nama}=`));
  if (i < 0) return bawaan;
  const a = argv[i];
  if (a.includes('=')) return a.split('=').slice(1).join('=');
  const next = argv[i + 1];
  return next && !next.startsWith('--') ? next : true;
};
const posisi = () => {
  const keluar = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      if (!a.includes('=') && argv[i + 1] && !argv[i + 1].startsWith('--')) i++;
      continue;
    }
    keluar.push(a);
  }
  return keluar;
};

const JSON_OUT = argv.includes('--json');
const MAKS = Number(ambilFlag('maks', 10)) || 10;
const W = Math.min(process.stdout.isTTY ? (process.stdout.columns || 76) : 76, 86);
const garis = (c = '─') => c.repeat(W);
const bingkai = (judul, baris) => [garis('─'), ` ${judul}`, garis('─'), ...baris, garis('─')].join('\n');

const bantuan = () => console.log(`
${BRAND.name} · ytm ${BRAND.tagline}
${garis('─')}

  cari <kata>        cari lagu di YouTube Music
  tangga             tangga lagu + daftar dari halaman charts
  lagu <videoId>     detail satu lagu
  --json             keluaran mentah
  --maks N           batas hasil (bawaan 10)

  Contoh:
    node cli-ytm.mjs cari "frieren opening"
    node cli-ytm.mjs tangga
    node cli-ytm.mjs lagu M4-XU0a2hf0

  ${creditLine()}
`);

const cmdCari = async (kata) => {
  const r = await cari(kata, { jumlah: MAKS });
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  if (!r.length) return console.log(`Tidak ada hasil untuk "${kata}".`);
  const baris = [];
  r.forEach((x, i) => {
    const kanan = [x.durasi, x.album, x.pemutaran].filter(Boolean).join(' · ');
    baris.push(` ${String(i + 1).padStart(2)}. ${x.judul.slice(0, 44)}`);
    baris.push(`     ${(x.artis || '—').slice(0, 40)}${kanan ? '  ·  ' + kanan : ''}`);
    if (x.videoId) baris.push(`     music.youtube.com/watch?v=${x.videoId}`);
  });
  console.log(bingkai(`Hasil "${kata}" — ${r.length} lagu`, baris));
};

const cmdTangga = async () => {
  const r = await tangga();
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  if (!r.length) return console.log('Halaman charts tidak mengembalikan daftar.');
  const baris = [];
  for (const rak of r.slice(0, 4)) {
    baris.push(` ${rak.judul}`);
    for (const it of rak.isi.slice(0, 8)) {
      const ket = it.sub || it.artis || '';
      baris.push(`   ${(it.judul || '').slice(0, 38).padEnd(38)} ${ket.slice(0, 26)}`);
    }
    baris.push('');
  }
  console.log(bingkai('Tangga lagu — YouTube Music ID', baris.slice(0, -1)));
};

const cmdLagu = async (id) => {
  const r = await lagu(id);
  if (JSON_OUT) return console.log(JSON.stringify(r, null, 1));
  const baris = [
    ` ${r.judul || '(tanpa judul)'}`,
    '',
    ` Artis   ${r.artis || '—'}`,
    ` Durasi  ${r.durasi || '—'}`,
    ` Tautan  ${r.url}`,
  ];
  if (r.album) baris.push('', ...String(r.album).split('\n').slice(0, 3).map((l) => ' ' + l.slice(0, W - 3)));
  console.log(bingkai('YouTube Music', baris));
};

const main = async () => {
  const cmd = (argv.find((a) => !a.startsWith('--')) || 'bantuan').toLowerCase();
  const sisa = posisi();
  try {
    if (cmd === 'cari' || cmd === 'search') return await cmdCari(sisa.slice(1).join(' '));
    if (cmd === 'tangga' || cmd === 'charts') return await cmdTangga();
    if (cmd === 'lagu' || cmd === 'song') return await cmdLagu(sisa[1]);
    if (cmd === 'bantuan' || cmd === 'help') return bantuan();
    return await cmdCari(sisa.join(' '));
  } catch (err) {
    console.error(`Gagal: ${err.message}`);
    process.exitCode = err instanceof YtmError ? 2 : 3;
  }
};

main();
